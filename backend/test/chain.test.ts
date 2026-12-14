import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyIncome, verifyReserveTransfer, verifySwapSettlement, type ParsedTransaction } from '../src/chain/verification.ts'
import { SOL, USDC } from './helpers.ts'

const owner = '11111111111111111111111111111111'
const sender = SOL
const reserve = 'SysvarRent111111111111111111111111111111111'

const balance = (who: string, amount: string) => ({
  owner: who,
  mint: USDC,
  accountIndex: who === sender ? 2 : 3,
  uiTokenAmount: { amount },
})

const tx: ParsedTransaction = {
  slot: 1,
  blockTime: 1800000000,
  transaction: {
    message: {
      accountKeys: [
        { pubkey: sender, signer: true },
        { pubkey: owner, signer: false },
        { pubkey: 'sourceATA' },
        { pubkey: 'destATA' },
      ],
      instructions: [
        {
          program: 'spl-token',
          parsed: {
            type: 'transferChecked',
            info: { source: 'sourceATA', destination: 'destATA', authority: sender, mint: USDC, tokenAmount: { amount: '50' } },
          },
        },
      ],
    },
  },
  meta: {
    err: null,
    preTokenBalances: [balance(sender, '100'), balance(owner, '0')],
    postTokenBalances: [balance(sender, '50'), balance(owner, '50')],
  },
}

test('verify income with expected payer and exact delta', () =>
  assert.equal(verifyIncome(tx, { owner, sender, mint: USDC, amount: '50' }).amount, '50'))

test('reject incorrect payment amount', () =>
  assert.throws(() => verifyIncome(tx, { owner, sender, mint: USDC, amount: '49' })))

test('reject wrong payer', () =>
  assert.throws(() => verifyIncome(tx, { owner, sender: reserve, mint: USDC, amount: '50' })))

test('reject failed payment', () =>
  assert.throws(() =>
    verifyIncome({ ...tx, meta: { ...tx.meta!, err: 'failed' } }, { owner, sender, mint: USDC, amount: '50' }),
  ))

test('reserve proof requires exact source and destination', () =>
  assert.equal(verifyReserveTransfer(tx, { owner: sender, reserve: owner, amount: '50' }).amount, '50'))

test('reserve refuses wrong destination', () =>
  assert.throws(() => verifyReserveTransfer(tx, { owner: sender, reserve, amount: '50' })))

test('reserve refuses self transfer', () =>
  assert.throws(() => verifyReserveTransfer(tx, { owner: sender, reserve: sender, amount: '50' })))

test('swap requires signer and minimum output', () =>
  assert.throws(() => verifySwapSettlement(tx, { owner, mint: SOL, amount: '1', minimum: '51' })))

test('reject coincidental balance changes without direct transfer', () =>
  assert.throws(
    () =>
      verifyIncome(
        { ...tx, transaction: { message: { ...tx.transaction!.message!, instructions: [] } } },
        { owner, sender, mint: USDC, amount: '50' },
      ),
    /direct transfer/,
  ))

test('SOL reconciliation rejects unexpected excess debit and accepts bounded overhead', () => {
  const native: ParsedTransaction = {
    slot: 2,
    transaction: { message: { accountKeys: [{ pubkey: owner, signer: true }] } },
    meta: {
      err: null,
      preBalances: [1000000000],
      postBalances: [899995000],
      preTokenBalances: [],
      postTokenBalances: [{ owner, mint: USDC, uiTokenAmount: { amount: '50' } }],
    },
  }
  const order = { owner, mint: SOL, amount: '100000000', minimum: '50', maxSolOverhead: '10000000' }
  assert.equal(verifySwapSettlement(native, order).amount, '50')
  assert.throws(
    () => verifySwapSettlement({ ...native, meta: { ...native.meta!, postBalances: [800000000] } }, order),
    /overhead/,
  )
})

test('RPC signature status: only an explicit single null counts as "no record"; malformed replies are not evidence', async () => {
  const { createSolanaRpcClient } = await import('../src/providers/solanaRpc.ts')
  const rpc = (result: unknown) =>
    createSolanaRpcClient('https://rpc.invalid', { json: async () => ({ result }) } as never)
  const sig = '1'.repeat(64)
  assert.equal(await rpc({ value: [null] }).signatureStatus(sig), null)
  assert.deepEqual(await rpc({ value: [{ err: null, confirmationStatus: 'finalized' }] }).signatureStatus(sig), {
    err: null,
    confirmationStatus: 'finalized',
  })
  for (const malformed of [{ value: [] }, { value: [null, null] }, { value: [{}] }, { value: ['x'] }, {}, null])
    await assert.rejects(rpc(malformed).signatureStatus(sig), /Signature status unavailable/)
  await assert.rejects(rpc('12').blockHeight(), /Block height unavailable/)
  await assert.rejects(rpc([{ nope: 1 }]).signaturesForAddress(sig, 5), /Signature history unavailable/)
})
