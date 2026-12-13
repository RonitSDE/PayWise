import assert from 'node:assert/strict'
import test from 'node:test'
import { SOL_MINT, USDC_MINT } from '../src/shared/constants'
import { initialState, type AppState } from '../src/state/appState'
import { coverage, isLocked, journeySteps, policyOf, projectedShortfall, remainingPayday, settledProceeds } from '../src/state/selectors'

const receipt = (amount: string) => ({ amount, signature: 'S', finality: 'finalized', slot: 1 })
const live = (patch: Partial<AppState> = {}): AppState => ({ ...initialState, mode: 'live', ready: true, ...patch })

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

test('coverage is unknown until the reserve is checked, then capped at the bill total', () => {
  const bills = [{ id: 'a', name: 'A', amount: '100', due: '2026-12-20' }]
  assert.equal(coverage(live({ bills })).covered, null)
  const checked = coverage(live({ bills, reserveBalance: '250' }))
  assert.equal(checked.covered, 100n)
  assert.equal(checked.percent, 100)
})

test('demo coverage uses the demo reserve before and after settlement', () => {
  assert.equal(coverage({ ...initialState, demoStage: 0 }).percent, 40)
  assert.equal(coverage({ ...initialState, demoStage: 3 }).percent, 100)
})

test('shortfall and remaining funds never go negative', () => {
  const bills = [{ id: 'a', name: 'A', amount: '100', due: '2026-12-20' }]
  const quote = { assessment: { minimum: '30' } } as AppState['quote']
  assert.equal(projectedShortfall(live({ bills, quote, reserveBalance: '20' })), 50n)
  assert.equal(projectedShortfall(live({ bills, quote, reserveBalance: '500' })), 0n)
  assert.equal(remainingPayday(live({ mint: USDC_MINT, payment: receipt('50'), receipt: receipt('80') })), '0')
})
