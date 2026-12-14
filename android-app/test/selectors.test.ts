import assert from 'node:assert/strict'
import test from 'node:test'
import { SOL_MINT, USDC_MINT } from '../src/shared/constants'
import { initialState, type AppState } from '../src/state/appState'
import { acceptanceMatchesQuote, coverage, signedMinimumAbove, isLocked, journeySteps, policyOf, projectedShortfall, remainingPayday, settledProceeds } from '../src/state/selectors'

const receipt = (amount: string) => ({ amount, signature: 'S', finality: 'finalized', slot: 1 })
const live = (patch: Partial<AppState> = {}): AppState => ({ ...initialState, ready: true, ...patch })

test('policy converts the haircut percent to basis points', () => {
  assert.equal(policyOf(live({ maxLoss: '2.5' })).maxLossBps, 250)
})

test('proceeds: a USDC payment settles itself; other tokens need the swap', () => {
  assert.equal(settledProceeds(live({ mint: USDC_MINT, payment: receipt('5') })), '5')
  assert.equal(settledProceeds(live({ mint: SOL_MINT, payment: receipt('5') })), undefined)
  assert.equal(settledProceeds(live({ mint: SOL_MINT, payment: receipt('5'), swap: receipt('4') })), '4')
})

test('journey locks once money is in flight', () => {
  assert.equal(isLocked(live()), false)
  assert.equal(isLocked(live({ orderId: 'x' })), true)
  assert.equal(isLocked(live({ reservePending: true })), true)
})

test('journey steps track progress', () => {
  const steps = journeySteps(live({ mint: USDC_MINT, payment: receipt('5') }))
  assert.deepEqual(steps.map((s) => s.done), [false, false, true, true, false])
})

test('signing stays done after a payment even when a later refresh lowers the quote', () => {
  const owner = 'Owner1111111111111111111111111111111111111'
  const acceptance = { verified: true, owner, payer: 'P', mint: SOL_MINT, amount: '1000', minimum: '900', at: 1, digest: 'd', message: 'm', authorization: 'a' } as unknown as AppState['acceptance']
  const lower = { amount: '1000', assessment: { minimum: '850' } } as unknown as AppState['quote']
  const before = live({ owner, mint: SOL_MINT, quote: lower, acceptance })
  assert.equal(journeySteps(before)[1]!.done, false)
  assert.equal(journeySteps({ ...before, payment: receipt('1000') })[1]!.done, true)
})

test('coverage is unknown until the reserve is checked, then capped at the bill total', () => {
  const bills = [{ id: 'a', name: 'A', amount: '100', due: '2026-12-20' }]
  assert.equal(coverage(live({ bills })).covered, null)
  const checked = coverage(live({ bills, reserveBalance: '250' }))
  assert.equal(checked.covered, 100n)
  assert.equal(checked.percent, 100)
})

test('shortfall and remaining funds never go negative', () => {
  const bills = [{ id: 'a', name: 'A', amount: '100', due: '2026-12-20' }]
  const quote = { assessment: { minimum: '30' } } as AppState['quote']
  assert.equal(projectedShortfall(live({ bills, quote, reserveBalance: '20' })), 50n)
  assert.equal(projectedShortfall(live({ bills, quote, reserveBalance: '500' })), 0n)
  assert.equal(remainingPayday(live({ mint: USDC_MINT, payment: receipt('50'), receipt: receipt('80') })), '0')
})

test('signed terms stay valid only for the wallet, payer and quote they name', () => {
  const owner = 'Owner1111111111111111111111111111111111111'
  const payer = 'Payer1111111111111111111111111111111111111'
  const quote = { amount: '1000', assessment: { minimum: '900' } } as unknown as AppState['quote']
  const signed = (p: string) =>
    ({ verified: true, owner, payer: p, mint: SOL_MINT, amount: '1000', minimum: '900', at: 1, digest: 'd', message: 'm', authorization: 'a' })
  const base = { owner, mint: SOL_MINT, quote, sender: payer }
  assert.equal(acceptanceMatchesQuote(live({ ...base, acceptance: signed(payer) })), true)
  assert.equal(acceptanceMatchesQuote(live({ ...base, acceptance: signed('-') })), true) // "any payer" covers this one
  assert.equal(acceptanceMatchesQuote(live({ ...base, sender: 'Other111111111111111111111111111111111111', acceptance: signed(payer) })), false)
  assert.equal(acceptanceMatchesQuote(live({ ...base, owner: 'Switched11111111111111111111111111111111111', acceptance: signed(payer) })), false)
  // A refreshed quote at or above the signed minimum is still covered; below it is not.
  assert.equal(acceptanceMatchesQuote(live({ ...base, acceptance: { ...signed(payer), minimum: '899' } })), true)
  assert.equal(acceptanceMatchesQuote(live({ ...base, acceptance: { ...signed(payer), minimum: '901' } })), false)
  assert.equal(acceptanceMatchesQuote(live({ ...base, acceptance: { ...signed(payer), minimum: 'junk' } })), false)
  assert.equal(acceptanceMatchesQuote(live({ ...base, acceptance: { ...signed(payer), amount: '999' } })), false)
})

test('a conversion below the signed minimum needs explicit approval; other offers are unaffected', () => {
  const owner = 'Owner1111111111111111111111111111111111111'
  const acceptance = { verified: true, owner, payer: '-', mint: SOL_MINT, amount: '1000', minimum: '900', at: 1, digest: 'd', message: 'm', authorization: 'a' }
  const s = live({ owner, mint: SOL_MINT, acceptance })
  assert.equal(signedMinimumAbove(s, { mint: SOL_MINT, amount: '1000', minimum: '899' }), '900')
  assert.equal(signedMinimumAbove(s, { mint: SOL_MINT, amount: '1000', minimum: '900' }), null)
  assert.equal(signedMinimumAbove(s, { mint: SOL_MINT, amount: '2000', minimum: '1' }), null) // different quantity
  assert.equal(signedMinimumAbove(live({ owner, mint: SOL_MINT }), { mint: SOL_MINT, amount: '1000', minimum: '1' }), null)
})

test('signed terms survive a restart as part of the journey and are cleared with it', async () => {
  const { PERSISTED_KEYS } = await import('../src/state/journey')
  const { CLEARED_JOURNEY } = await import('../src/state/appState')
  assert.ok(PERSISTED_KEYS.includes('acceptance'))
  assert.equal(CLEARED_JOURNEY.acceptance, null)
})
