import assert from 'node:assert/strict'
import test from 'node:test'
import { allocateByDeadline } from '../src/shared/reservePlan'
import { formatUsd, isoDateFromNow, isCalendarDate, isTokenQuantity, parseUsdToMicros, shorten } from '../src/domain/format'
import { parseOfferQr } from '../src/domain/offerQr'
import { receiptsText, signedTermsText, solanaPayUri } from '../src/domain/shareText'
import { SOL_MINT, USDC_MINT } from '../src/shared/constants'

test('USD input parses to exact micro-units and rejects bad input', () => {
  assert.equal(parseUsdToMicros('12.5'), '12500000')
  assert.equal(parseUsdToMicros('0.000001'), '1')
  for (const bad of ['0', '-1', '1.1234567', 'abc', '01']) assert.throws(() => parseUsdToMicros(bad))
})

test('formatUsd groups thousands, truncates sub-cent amounts and handles unknown', () => {
  assert.equal(formatUsd('1234567890'), '$1,234.56')
  assert.equal(formatUsd(-5_000_000n), '−$5.00')
  assert.equal(formatUsd(undefined), '—')
})

test('calendar dates and token quantities are strict', () => {
  assert.equal(isCalendarDate('2026-12-31'), true)
  assert.equal(isCalendarDate('2026-02-31'), false)
  assert.equal(isCalendarDate('31/12/2026'), false)
  assert.equal(isTokenQuantity('0.123456789012345678'), true)
  assert.equal(isTokenQuantity('1.'), false)
  assert.equal(shorten(SOL_MINT), 'So1111…11112')
})

test('offer QR accepts only the PAYWISE format with valid addresses and amount', () => {
  const valid = { type: 'paywise-offer', mint: USDC_MINT, quantity: '250', sender: SOL_MINT }
  assert.deepEqual(parseOfferQr(JSON.stringify(valid)), { mint: USDC_MINT, quantity: '250', sender: SOL_MINT })
  for (const bad of ['not json', JSON.stringify({ ...valid, type: 'other' }), JSON.stringify({ ...valid, mint: 'x' }), JSON.stringify({ ...valid, quantity: '-1' })])
    assert.throws(() => parseOfferQr(bad))
})

test('reserve plan funds bills by due date: $300 new reserve, $480 left', () => {
  const bills = [
    { id: 'rent', name: 'Rent', amount: '350000000', due: isoDateFromNow(7) },
    { id: 'internet', name: 'Internet', amount: '50000000', due: isoDateFromNow(2) },
    { id: 'utilities', name: 'Utilities', amount: '100000000', due: isoDateFromNow(4) },
  ]
  const plan = allocateByDeadline(780000000n, 200000000n, bills)
  assert.equal(plan.allocation, '300000000')
  assert.equal(plan.remaining, '480000000')
  assert.equal(plan.rows[0]!.id, 'internet')
})

test('share text: Solana Pay URI and receipts', () => {
  assert.equal(solanaPayUri('R', '1.5', SOL_MINT), 'solana:R?amount=1.5&label=PAYWISE')
  assert.match(solanaPayUri('R', '2', USDC_MINT), new RegExp(`spl-token=${USDC_MINT}`))
  const text = receiptsText([['Incoming payment', { amount: '1', signature: 'SIG', finality: 'finalized', slot: 7 }]])
  assert.match(text, /slot 7\nhttps:\/\/solscan.io\/tx\/SIG/)
})

test('signed terms only mention the Seeker token when the proof belongs to the signer', () => {
  const acceptance = { verified: true, owner: 'A', payer: '-', mint: 'M', amount: '1', minimum: '1', at: 0, digest: 'd', message: 'm', authorization: 's' }
  const proof = { owner: 'A', verified: true, memberNumber: '42', checkedAt: 0 }
  assert.match(signedTermsText(acceptance, proof), /Genesis Token #42/)
  assert.doesNotMatch(signedTermsText(acceptance, { ...proof, owner: 'B' }), /Genesis Token/)
  assert.doesNotMatch(signedTermsText(acceptance, null), /Genesis Token/)
})

test('reserve transfer recovery: only a provably dropped transfer is written off', async () => {
  const { transferOutcome } = await import('../src/domain/transferOutcome')
  // Network has a record: never expired, whatever the height.
  assert.equal(transferOutcome([{ err: null, confirmationStatus: 'confirmed' }], 999_999, 100), 'unknown')
  assert.equal(transferOutcome([{ err: { InstructionError: [] }, confirmationStatus: 'finalized' }], 50, 100), 'failed')
  assert.equal(transferOutcome([{ err: { InstructionError: [] }, confirmationStatus: 'confirmed' }], 50, 100), 'unknown')
  // Explicitly no record: wait while it can still land, write off once the finalized chain is past it.
  assert.equal(transferOutcome([null], 100, 100), 'unknown')
  assert.equal(transferOutcome([null], 101, 100), 'expired')
  // Transfers saved before the height was recorded are never auto-closed.
  assert.equal(transferOutcome([null], 999_999, 0), 'unknown')
  // Malformed or incomplete replies are never evidence that a transfer was dropped.
  for (const reply of [[], [null, null], [undefined], [{}], ['x'], null, undefined, {}])
    assert.equal(transferOutcome(reply, 999_999, 100), 'unknown')
  assert.equal(transferOutcome([null], Number.NaN, 100), 'unknown')
  assert.equal(transferOutcome([null], '999999', 100), 'unknown')
})

test('network fee estimate sums the quoted SOL costs exactly and is absent when the quote has none', async () => {
  const { networkFeeSol } = await import('../src/domain/format')
  assert.equal(networkFeeSol({ signatureFeeLamports: 5000, prioritizationFeeLamports: 100000, rentFeeLamports: 2039280 }), '0.00214428')
  assert.equal(networkFeeSol({ signatureFeeLamports: 5000, prioritizationFeeLamports: null }), '0.000005')
  assert.equal(networkFeeSol({ rentFeeLamports: 1_500_000_000 }), '1.5')
  assert.equal(networkFeeSol({}), null)
  assert.equal(networkFeeSol({ signatureFeeLamports: -1 }), null)
})
