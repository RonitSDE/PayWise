import assert from 'node:assert/strict'
import test from 'node:test'
import { PublicKey } from '@solana/web3.js'
import { exactUsdc, requireCurrent, secondsLeft, stress } from '../src/domain/payday'
import { parseOfferQr } from '../src/domain/offerQr'
import { reserveInstructions } from '../src/services/wallet/usdc'
import { SOL_MINT } from '../src/shared/constants'
import type { Quote } from '../src/domain/types'

test('oldest evidence expires at 30 seconds including invalid and future dates', () => {
  const q = { market: { fetchedAt: 50000 }, quote: { fetchedAt: 60000 } } as Quote
  assert.equal(secondsLeft(q, 79999), 1)
  assert.equal(secondsLeft(q, 80000), 0)
  assert.equal(secondsLeft(q, 50000), 0)
  q.market.fetchedAt = NaN
  assert.equal(secondsLeft(q, 70000), 0)
  assert.throws(() => requireCurrent(q))
})
test('outside policy can request USDC but cannot accept token', () => {
  const q = { market: { fetchedAt: Date.now() }, quote: { fetchedAt: Date.now() }, assessment: { allowed: false } } as Quote
  requireCurrent(q)
  assert.throws(() => requireCurrent(q, true))
})
test('stress deducts only uncovered bills and never credits excess reserve as income', () => {
  assert.deepEqual(stress(100n,120n,20n,1000), { needed:100n, proceeds:90n, margin:-10n, coverage:90 })
  assert.equal(stress(25n,10n,20n,0).margin,25n)
  assert.equal(stress(100n,100n,0n,0).margin,0n)
  assert.throws(() => stress(1n,0n,0n,10001))
})
test('fractional micros round down, large balances stay exact', () => {
  assert.equal(stress(1n,1n,0n,1).margin,-1n)
  assert.equal(exactUsdc(10000000000000000001n),'10000000000000.000001')
  assert.equal(exactUsdc(1000000n),'1')
})
test('zero QR offers are refused', () => {
  assert.throws(() => parseOfferQr(JSON.stringify({ type:'paywise-offer', mint:SOL_MINT, quantity:'0.000', sender:SOL_MINT })))
})
test('reserve uses checked transfer, exact u64, distinct wallets and six decimals', () => {
  const a = new PublicKey(new Uint8Array(32).fill(1)), b = PublicKey.default
  const { instructions } = reserveInstructions(a,b,0x0102030405060708n)
  assert.deepEqual([...instructions[0]!.data],[1])
  assert.deepEqual([...instructions[1]!.data],[12,8,7,6,5,4,3,2,1,6])
  assert.throws(() => reserveInstructions(a,a,1n))
  assert.throws(() => reserveInstructions(a,b,2n**64n))
})

test('signing terms needs time left before the wallet opens', async () => {
  const { requireCurrent, canStartSigning } = await import('../src/domain/payday')
  const now = Date.now()
  const q = (age: number, allowed = true) => ({ market: { fetchedAt: now - age }, quote: { fetchedAt: now - age }, assessment: { allowed } }) as never
  assert.equal(canStartSigning(q(20_000), now), true)
  assert.equal(canStartSigning(q(20_001), now), false)
  assert.doesNotThrow(() => requireCurrent(q(5_000), true, 10))
  assert.throws(() => requireCurrent(q(25_000), true, 10), /about to expire/)
  assert.throws(() => requireCurrent(q(31_000), true, 10), /expired/)
  assert.doesNotThrow(() => requireCurrent(q(25_000))) // sharing only needs a current quote
  assert.throws(() => requireCurrent(q(5_000, false), true, 10), /outside your limits/)
})

test('negotiation uses the exact whole-basis-point boundary and rounds extra tokens up', async () => {
  const { negotiation, tokenUnits } = await import('../src/domain/payday')
  const r = negotiation(114243736n, 110000000n, 102819362n, 2000000000n)
  assert.equal(r.buffer, 371n)
  assert.equal(stress(114243736n,110000000n,0n,371).margin >= 0n, true)
  assert.equal(stress(114243736n,110000000n,0n,372).margin < 0n, true)
  assert.equal(negotiation(3n,5n,3n,10n).extra,7n)
  assert.equal(negotiation(0n,1n,0n,10n).extra,null)
  assert.equal(tokenUnits(1n,9),'0.000000001')
  assert.equal(tokenUnits(100n,0),'100')
})

test('counteroffer respects listed value and required minimum, with no bill metadata', async () => {
  const { proposal } = await import('../src/domain/payday')
  assert.equal(proposal(115146379n,110000000n), 'Could we settle this invoice for 115.15 USDC on Solana? Please confirm the amount before sending.')
  assert.match(proposal(1n,110000001n), /110.01 USDC/)
})
