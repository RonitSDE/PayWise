import assert from 'node:assert/strict'
import test from 'node:test'
import { encodeBase58 } from '../../shared/base58.ts'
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

/** A timed-out submission whose transaction never lands; the chain's height and signature status are scripted. */
async function droppedOrder(chain: { height: number; status: unknown; quotedLastValid?: number }) {
  const s = scenario('timeout')
  const providers = {
    ...s.providers,
    order: async () => ({ ...(await s.providers.order()), lastValidBlockHeight: chain.quotedLastValid ?? 1000 }),
    transaction: async () => null,
    blockHeight: async () => chain.height,
    signatureStatus: async () => chain.status as null,
  }
  const app = await startApp(providers)
  const created = await app.post('/v1/order', orderRequest(s.wallet.address))
  assert.equal(created.status, 200)
  const id = created.body.id
  const sent = await app.post('/v1/execute', { id, signedTransaction: s.order.signed })
  assert.equal(sent.body.status, 'uncertain')
  return { app, id, s }
}

test('dropped swap: stays open while its blockhash can still land, closes once the chain proves it cannot', async () => {
  const chain = { height: 900, status: null as unknown }
  const { app, id, s } = await droppedOrder(chain)
  try {
    // Still within the last valid block height: never written off, even though nothing is visible yet.
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'uncertain')
    chain.height = 1000
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'uncertain')
    // Past it, and the network has no record of the signature: provably dropped, so the user can start again.
    chain.height = 1001
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'expired')
    assert.equal((await app.post('/v1/execute', { id, signedTransaction: s.order.signed })).body.status, 'expired')
    assert.equal(s.submissions(), 1) // Closing an order never resubmits it.
    assert.equal((await app.post('/v1/order', orderRequest(s.wallet.address))).status, 200)
  } finally {
    await app.close()
  }
})

test('dropped swap: a signature the network knows about is never written off', async () => {
  const chain = { height: 5000, status: { err: null, confirmationStatus: 'confirmed' } as unknown }
  const { app, id } = await droppedOrder(chain)
  try {
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'uncertain')
  } finally {
    await app.close()
  }
})

test('dropped swap: without a quoted height the bound is taken conservatively from the chain', async () => {
  const s = scenario('timeout')
  let height = 2000
  const app = await startApp({
    ...s.providers,
    transaction: async () => null,
    blockHeight: async () => height,
    signatureStatus: async () => null,
  })
  try {
    const id = (await app.post('/v1/order', orderRequest(s.wallet.address))).body.id
    await app.post('/v1/execute', { id, signedTransaction: s.order.signed })
    height = 2000 + 450
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'uncertain')
    height = 2000 + 451
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'expired')
  } finally {
    await app.close()
  }
})

/** A sponsored route: the fee payer signs first, so the owner's signature alone leaves the transaction id unknown. */
function sponsoredOrderFor(owner: ReturnType<typeof createWallet>) {
  const sponsor = createWallet()
  const message = Buffer.concat([
    Buffer.from([128, 2, 0, 0, 2]),
    sponsor.publicKey,
    owner.publicKey,
    Buffer.alloc(32),
    Buffer.from([0, 0]),
  ])
  const ownerSig = Buffer.from(owner.signRaw(message))
  const sponsorSig = Buffer.from(sponsor.signRaw(message))
  const wire = (first: Buffer, second: Buffer) => Buffer.concat([Buffer.from([2]), first, second, message]).toString('base64')
  return {
    sponsor,
    unsigned: wire(Buffer.alloc(64), Buffer.alloc(64)),
    ownerSigned: wire(Buffer.alloc(64), ownerSig),
    landed: wire(sponsorSig, ownerSig),
    landedSignature: encodeBase58(sponsorSig),
  }
}

async function sponsoredScenario(chain: { height: number; history: { signature: string; blockTime?: number | null; err?: unknown }[]; raw: Record<string, string> }) {
  const s = scenario('timeout')
  const tx = sponsoredOrderFor(s.wallet)
  const app = await startApp({
    ...s.providers,
    order: async () => ({ ...(await s.providers.order()), transaction: tx.unsigned, lastValidBlockHeight: 1000 }),
    transaction: async () => null,
    blockHeight: async () => chain.height,
    signatureStatus: async () => null,
    signaturesForAddress: async () => chain.history,
    rawTransaction: async (sig: string) => (chain.raw[sig] ? { transaction: [chain.raw[sig]!, 'base64'] as [string, string] } : null),
  })
  const created = await app.post('/v1/order', orderRequest(s.wallet.address))
  assert.equal(created.status, 200)
  assert.equal(created.body.feePayer, tx.sponsor.address) // The app can say the route pays the network fee.
  const sent = await app.post('/v1/execute', { id: created.body.id, signedTransaction: tx.ownerSigned })
  assert.equal(sent.body.status, 'uncertain')
  assert.equal(sent.body.signature, null)
  return { app, id: created.body.id as string, tx, s }
}

const now = () => Math.floor(Date.now() / 1000)

test('sponsored swap with unknown id: a landed transaction is found by its exact message and attached', async () => {
  const chain = { height: 900, history: [] as { signature: string; blockTime?: number | null; err?: unknown }[], raw: {} as Record<string, string> }
  const { app, id, tx, s } = await sponsoredScenario(chain)
  try {
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'uncertain') // Still able to land.
    const other = createWallet().sign('unrelated')
    chain.height = 1001
    chain.history = [
      { signature: other, blockTime: now() },
      { signature: tx.landedSignature, blockTime: now() },
    ]
    chain.raw = { [other]: unsignedOrderFor(s.wallet).signed, [tx.landedSignature]: tx.landed }
    const found = await app.post('/v1/order/status', { id })
    assert.deepEqual(found.body, { status: 'submitted', signature: tx.landedSignature })
  } finally {
    await app.close()
  }
})

test('sponsored swap with unknown id: a complete history without it proves it never landed', async () => {
  const chain = { height: 1001, history: [{ signature: createWallet().sign('old'), blockTime: now() - 3600 }], raw: {} }
  const { app, id, s } = await sponsoredScenario(chain)
  try {
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'expired')
    assert.equal(s.submissions(), 1)
  } finally {
    await app.close()
  }
})

test('sponsored swap with unknown id: inconclusive evidence keeps it pending', async () => {
  // A full page of recent, unreadable history: cannot prove absence.
  const recent = Array.from({ length: 100 }, (_, i) => ({ signature: createWallet().sign(`x${i}`), blockTime: now() }))
  const chain = { height: 1001, history: recent, raw: {} }
  const { app, id } = await sponsoredScenario(chain)
  try {
    assert.equal((await app.post('/v1/order/status', { id })).body.status, 'uncertain')
  } finally {
    await app.close()
  }
})

test('an unreadable transaction from the route provider is refused before any order is stored', async () => {
  const { wallet, providers } = scenario('success')
  const app = await startApp({
    ...providers,
    order: async () => ({ ...(await providers.order()), transaction: 'bm90IGEgdHJhbnNhY3Rpb24=' }),
  })
  try {
    const r = await app.post('/v1/order', orderRequest(wallet.address))
    assert.equal(r.status, 502)
    assert.equal(r.body.code, 'ROUTE')
    assert.equal(r.body.id, undefined) // no order id: nothing stored, nothing left dangling
  } finally {
    await app.close()
  }
})
