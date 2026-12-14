import assert from 'node:assert/strict'
import test from 'node:test'
import { balanceDelta, type ParsedTransaction } from '../src/chain/verification.ts'
import { parseWireTransaction } from '../src/chain/wire.ts'
import { assessOffer } from '../src/domain/assessment.ts'
import { planReserve } from '../src/domain/reservePlan.ts'
import { atomicAmount, solanaAddress, toBaseUnits } from '../src/domain/validation.ts'
import { SOL, USDC } from './helpers.ts'

// ── Validation ────────────────────────────────────────────────────────────────

test('valid mints', () => {
  assert.equal(solanaAddress(USDC), USDC)
  assert.equal(solanaAddress(SOL), SOL)
})

test('invalid addresses', () => {
  for (const x of ['', 'abc', '0OIl', null]) assert.throws(() => solanaAddress(x))
})

test('integer amount boundaries', () => {
  for (const x of ['0', '-1', '1.2', '1e3', '18446744073709551616', 5]) assert.throws(() => atomicAmount(x))
  assert.equal(atomicAmount('18446744073709551615'), 18446744073709551615n)
})

test('quantity conversion is exact', () => assert.equal(toBaseUnits('0.123456789', 9), '123456789'))
test('reject excess token precision', () => assert.throws(() => toBaseUnits('0.0000000001', 9)))
test('reject zero quantity', () => assert.throws(() => toBaseUnits('0', 9)))
test('accept zero only explicitly', () => {
  assert.throws(() => atomicAmount('0'))
  assert.equal(atomicAmount('0', { allowZero: true }), 0n)
})

// ── Assessment ────────────────────────────────────────────────────────────────

const market = { mint: SOL, name: 'x', symbol: 'X', priceUsd: '100', decimals: 9, liquidityUsd: 1000000, lastTradeAt: null, fetchedAt: Date.now() }
const quote = { outAmount: '99000000', minOutAmount: '98000000', fetchedAt: Date.now() }

test('market evidence drives minimum loss policy', () => {
  const a = assessOffer(market, quote, '1000000000')
  assert.equal(a.marketValue, '100000000')
  assert.equal(a.lossBps, 200)
  assert.equal(a.allowed, true)
})
test('refuse insufficient liquidity', () =>
  assert.equal(assessOffer({ ...market, liquidityUsd: 5 }, quote, '1000000000').allowed, false))
test('refuse missing liquidity', () =>
  assert.equal(assessOffer({ ...market, liquidityUsd: null }, quote, '1000000000').allowed, false))
test('refuse stale market evidence', () =>
  assert.equal(assessOffer({ ...market, fetchedAt: 0 }, quote, '1000000000').allowed, false))
test('refuse stale quote', () => assert.equal(assessOffer(market, { ...quote, fetchedAt: 0 }, '1000000000').allowed, false))
test('refuse future-dated or invalid evidence timestamps', () => {
  const now = Date.now()
  const future = now + 5 * 60_000
  const check = (m: object, q: object) => assessOffer({ ...market, ...m }, { ...quote, ...q }, '1000000000', undefined, now)
  assert.deepEqual(check({ fetchedAt: future }, { fetchedAt: now }).reasons, ['Stale evidence'])
  assert.deepEqual(check({ fetchedAt: now }, { fetchedAt: future }).reasons, ['Stale evidence'])
  assert.deepEqual(check({ fetchedAt: Number.NaN }, { fetchedAt: now }).reasons, ['Stale evidence'])
  // Normal clock skew is tolerated.
  assert.equal(check({ fetchedAt: now + 30_000 }, { fetchedAt: now + 30_000 }).allowed, true)
})
test('refuse user loss threshold breach', () =>
  assert.equal(assessOffer(market, quote, '1000000000', { maxLossBps: 100 }).allowed, false))
test('reject invalid policy', () => assert.throws(() => assessOffer(market, quote, '1000000000', { maxLossBps: NaN })))
test('decimal valuation does not round through floating point', () =>
  assert.equal(
    assessOffer({ ...market, priceUsd: '0.123456789', decimals: 9 }, quote, '1000000000000000000').marketValue,
    '123456789000000',
  ))
test('old trade evidence fails policy', () =>
  assert.equal(assessOffer({ ...market, lastTradeAt: Date.now() - 90000000 }, quote, '1000000000').allowed, false))

// ── Reserve plan ──────────────────────────────────────────────────────────────

test('existing reserve counted once and income allocated by deadline', () => {
  const p = planReserve('780000000', '200000000', [
    { id: 'rent', amount: '350000000', due: '2026-12-15' },
    { id: 'internet', amount: '50000000', due: '2026-12-09' },
    { id: 'utility', amount: '100000000', due: '2026-12-11' },
  ])
  assert.equal(p.allocation, '300000000')
  assert.equal(p.remaining, '480000000')
  assert.equal(p.unfunded, '0')
  assert.equal(p.rows[0]!.id, 'internet')
})
test('deadline allocation never double counts', () => {
  const p = planReserve('150', '0', [
    { id: 'b', due: '2026-12-10', amount: '100' },
    { id: 'a', due: '2026-12-08', amount: '100' },
  ])
  assert.deepEqual(
    p.rows.map((r) => [r.id, r.allocate, r.unfunded]),
    [
      ['a', '100', '0'],
      ['b', '50', '50'],
    ],
  )
})
test('insufficient funds report real shortfall', () => {
  const p = planReserve('10', '5', [{ id: 'a', amount: '20', due: '2026-12-09' }])
  assert.equal(p.unfunded, '5')
  assert.equal(p.remaining, '0')
})
test('reserve already covers obligations', () => {
  const p = planReserve('100', '50', [{ id: 'a', amount: '20', due: '2026-12-09' }])
  assert.equal(p.allocation, '0')
  assert.equal(p.unusedReserve, '30')
})
test('invalid calendar day rejected', () =>
  assert.throws(() => planReserve('1', '0', [{ id: 'a', amount: '1', due: '2026-02-31' }])))
test('duplicate ids rejected by plan', () =>
  assert.throws(() =>
    planReserve('1', '0', [
      { id: 'a', amount: '1', due: '2026-12-01' },
      { id: 'a', amount: '1', due: '2026-12-02' },
    ]),
  ))
test('duplicate obligation with identical fields rejected', () =>
  assert.throws(() =>
    planReserve('10', '0', [
      { id: 'a', due: '2026-12-08', amount: '1' },
      { id: 'a', due: '2026-12-08', amount: '1' },
    ]),
  ))

// ── Chain primitives ──────────────────────────────────────────────────────────

const holder = '11111111111111111111111111111111'
const other = 'SysvarRent111111111111111111111111111111111'
const tokenBalance = (who: string, mint: string, amount: string) => ({ owner: who, mint, uiTokenAmount: { amount } })
const settled = (meta: NonNullable<ParsedTransaction['meta']>): ParsedTransaction => ({
  transaction: { message: { accountKeys: [] } },
  meta,
})

test('balance delta only counts matching owner and mint', () =>
  assert.equal(
    balanceDelta(
      settled({
        err: null,
        preTokenBalances: [tokenBalance(holder, USDC, '5')],
        postTokenBalances: [tokenBalance(holder, USDC, '15'), tokenBalance(other, USDC, '100'), tokenBalance(holder, SOL, '9')],
      }),
      holder,
      USDC,
    ),
    10n,
  ))
test('failed transaction refused', () => assert.throws(() => balanceDelta(settled({ err: 'failed' }), holder, USDC)))
test('truncated wire transaction refused', () => assert.throws(() => parseWireTransaction('AA==')))
