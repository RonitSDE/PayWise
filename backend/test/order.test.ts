import assert from 'node:assert/strict'
import test from 'node:test'
import { createWallet, SOL, startApp, unsignedOrderFor, USDC } from './helpers.ts'

/** A fake Jupiter + RPC whose `execute` either succeeds or times out after a short delay. */
function scenario(executeOutcome: 'success' | 'timeout') {
  const wallet = createWallet()
  const order = unsignedOrderFor(wallet)
  let submissions = 0
  const providers = {
    market: async () => ({
      mint: SOL,
      name: 'Solana',
      decimals: 9,
      priceUsd: '100',
      liquidityUsd: 1e6,
      lastTradeAt: Date.now(),
      fetchedAt: Date.now(),
      symbol: 'SOL',
    }),
    order: async () => ({
      outAmount: '99000000',
      minOutAmount: '98000000',
      fetchedAt: Date.now(),
      router: 'test',
      transaction: order.unsigned,
      requestId: 'test-order',
    }),
    execute: async () => {
      submissions++
      await new Promise((r) => setTimeout(r, 20))
      if (executeOutcome === 'timeout') throw new Error('simulated upstream timeout')
      return { signature: order.signature }
    },
    rawTransaction: async () => ({ transaction: [order.signed, 'base64'] as [string, string] }),
    transaction: async () => ({
      slot: 5,
      blockTime: 1800000000,
      transaction: { message: { accountKeys: [{ pubkey: wallet.address, signer: true }] } },
      meta: {
        err: null,
        preBalances: [2000000000],
        postBalances: [999995000],
        preTokenBalances: [],
        postTokenBalances: [{ owner: wallet.address, mint: USDC, uiTokenAmount: { amount: '99000000' } }],
      },
    }),
  }
  return { wallet, order, providers, submissions: () => submissions }
}

const orderRequest = (owner: string) => ({ owner, mint: SOL, quantity: '1', approvedMinimum: '98000000' })

test('order lifecycle: exact-message signature, concurrent duplicate submission, finalized receipt, manual recovery', async () => {
  const s = scenario('success')
  const app = await startApp(s.providers)
  try {
    const created = await app.post('/v1/order', orderRequest(s.wallet.address))
    assert.equal(created.status, 200)
    const id = created.body.id
    assert.equal((await app.post('/v1/execute', { id, signedTransaction: s.order.unsigned })).status, 400)
    const submitted = await Promise.all([
      app.post('/v1/execute', { id, signedTransaction: s.order.signed }),
      app.post('/v1/execute', { id, signedTransaction: s.order.signed }),
    ])
    assert.equal(s.submissions(), 1)
    assert.ok(submitted.some((r) => r.body.signature === s.order.signature))

    const receipt = await app.post('/v1/swap/verify', { id })
    assert.equal(receipt.status, 200)
    assert.equal(receipt.body.amount, '99000000')
    assert.equal(receipt.body.finality, 'finalized')

    const second = await app.post('/v1/order', orderRequest(s.wallet.address))
    const reused = await app.post('/v1/swap/verify', { id: second.body.id, signature: s.order.signature })
    assert.equal(reused.status, 409) // A signature cannot finalize two orders.
  } finally {
    await app.close()
  }
})

test('timeout preserves signed signature and prevents repeat submission', async () => {
  const s = scenario('timeout')
  const app = await startApp(s.providers)
  try {
    const created = await app.post('/v1/order', orderRequest(s.wallet.address))
    assert.equal(created.status, 200)
    const id = created.body.id
    assert.equal((await app.post('/v1/execute', { id, signedTransaction: s.order.unsigned })).status, 400)
    const submitted = await Promise.all([
      app.post('/v1/execute', { id, signedTransaction: s.order.signed }),
      app.post('/v1/execute', { id, signedTransaction: s.order.signed }),
    ])
    assert.equal(s.submissions(), 1)
    assert.ok(submitted.some((r) => r.body.signature === s.order.signature && r.body.status === 'uncertain'))

    const state = await app.post('/v1/order/status', { id })
    assert.equal(state.body.status, 'uncertain')
    assert.equal(state.body.signature, s.order.signature)
    assert.equal((await app.post('/v1/execute', { id, signedTransaction: s.order.signed })).body.status, 'uncertain')
    assert.equal(s.submissions(), 1)

    const receipt = await app.post('/v1/swap/verify', { id })
    assert.equal(receipt.status, 200)
    assert.equal(receipt.body.amount, '99000000')
    assert.equal(receipt.body.finality, 'finalized')

    const second = await app.post('/v1/order', orderRequest(s.wallet.address))
    const reused = await app.post('/v1/swap/verify', { id: second.body.id, signature: s.order.signature })
    assert.equal(reused.status, 409)
  } finally {
    await app.close()
  }
})
