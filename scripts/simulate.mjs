/** Local HTTP exercise with temporary Ed25519 wallets and deterministic provider fixtures. */
import assert from 'node:assert/strict'
import { createWallet, unsignedOrderFor, startApp, encodeBase58, SOL, USDC } from '../backend/test/helpers.ts'
import { SignedMessage } from '../shared/messages.ts'
import { allocateByDeadline } from '../shared/reservePlan.ts'
import { stress } from '../mobile/src/domain/payday.ts'

const recipient = createWallet()
const reserveWallet = createWallet()
const owner = recipient.address
const sender = createWallet().address
const reserve = reserveWallet.address
const wire = unsignedOrderFor(recipient)
const incoming = encodeBase58(Buffer.alloc(64, 1))
const outgoing = encodeBase58(Buffer.alloc(64, 2))
const token = (owner, accountIndex, amount) => ({ owner, accountIndex, mint: USDC, uiTokenAmount: { amount } })
const transactions = new Map([
  [incoming, {
    slot: 1,
    transaction: { message: {
      accountKeys: [{ pubkey: sender, signer: true }, { pubkey: owner }],
      instructions: [{ program: 'system', parsed: { type: 'transfer', info: { source: sender, destination: owner, lamports: 1000000000 } } }],
    } },
    meta: { err: null, preBalances: [2000005000, 1000000000], postBalances: [1000000000, 2000000000] },
  }],
  [wire.signature, {
    slot: 2,
    transaction: { message: { accountKeys: [{ pubkey: owner, signer: true }] } },
    meta: { err: null, preBalances: [2000000000], postBalances: [999995000], preTokenBalances: [], postTokenBalances: [token(owner, 1, '99000000')] },
  }],
  [outgoing, {
    slot: 3,
    transaction: { message: {
      accountKeys: [{ pubkey: owner, signer: true }, { pubkey: 'sourceATA' }, { pubkey: 'reserveATA' }],
      instructions: [{ program: 'spl-token', parsed: { type: 'transfer', info: { authority: owner, source: 'sourceATA', destination: 'reserveATA', amount: '60000000' } } }],
    } },
    meta: { err: null, preTokenBalances: [token(owner, 1, '99000000'), token(reserve, 2, '20000000')],
      postTokenBalances: [token(owner, 1, '39000000'), token(reserve, 2, '80000000')] },
  }],
])
const app = await startApp({
  market: async () => ({ mint: SOL, decimals: 9, symbol: 'SOL', name: 'Solana', priceUsd: '100', liquidityUsd: 1e6, fetchedAt: Date.now(), lastTradeAt: Date.now() }),
  order: async () => ({ outAmount: '99000000', minOutAmount: '98000000', fetchedAt: Date.now(), router: 'simulation', transaction: wire.unsigned, requestId: 'fixture' }),
  transaction: async signature => transactions.get(signature),
  rawTransaction: async () => ({ transaction: [wire.signed, 'base64'] }),
  execute: async () => ({ signature: wire.signature }),
})
async function post(path, body) {
  const result = await app.post('/v1/' + path, body)
  assert.equal(result.status, 200, path + ' ' + JSON.stringify(result.body))
  console.log('PASS', path)
  return result.body
}
try {
  const offer = { mint: SOL, quantity: '1' }
  const quote = await post('assess', offer)
  assert(quote.assessment.allowed)
  const terms = { owner, payer: sender, mint: SOL, amount: quote.amount, minimum: quote.assessment.minimum, at: Date.now() - 35000 }
  const accepted = await post('offer/accept', { ...terms, authorization: recipient.sign(SignedMessage.offerAcceptance(terms)) })
  assert(accepted.verified)
  const claim = { owner, sender, mint: SOL, amount: quote.amount, signature: incoming, claim: 'a'.repeat(64) }
  await post('payment/verify', { ...claim, authorization: recipient.sign(SignedMessage.paymentClaim(claim)) })
  const { id } = await post('order', { ...offer, owner, approvedMinimum: terms.minimum })
  await post('execute', { id, signedTransaction: wire.signed })
  const swap = await post('swap/verify', { id })
  assert.equal(swap.amount, '99000000')
  const proof = { owner, reserve, at: Date.now() }
  await post('reserve/proof', { ...proof, authorization: reserveWallet.sign(SignedMessage.reserveOwnership(proof)) })
  const plan = await post('plan', { proceeds: swap.amount, reserve: '20000000', bills: [{ id: 'rent', amount: '80000000', due: '2027-01-01' }] })
  assert.equal(plan.remaining, '39000000')
  const receipt = await post('reserve/verify', { owner, reserve, signature: outgoing, amount: plan.allocation })
  assert.equal(receipt.amount, '60000000')
} finally { await app.close() }

let seed = 74
function sample(max) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed % max
}
for (let i = 0; i < 50000; i++) {
  const income = sample(1000000000)
  const reserve = sample(500000000)
  const drop = sample(10001)
  const bills = Array.from({ length: sample(10) }, (_, j) => ({ id: String(j), due: '2027-01-0' + (9-j), amount: String(1 + sample(200000000)) }))
  const total = bills.reduce((sum, bill) => sum + Number(bill.amount), 0)
  const net = Math.floor(income * (10000 - drop) / 10000)
  const margin = net - Math.max(0, total - reserve)
  const scenario = stress(BigInt(income), BigInt(total), BigInt(reserve), drop)
  assert.equal(scenario.margin, BigInt(margin))
  const plan = allocateByDeadline(scenario.proceeds, BigInt(reserve), bills)
  assert.equal(Number(plan.remaining), Math.max(0, margin))
  assert.equal(Number(plan.unfunded), Math.max(0, -margin))
  assert.equal(Number(plan.allocation) + Number(plan.remaining), net)
}
console.log('PASS 50000 reserve and stress scenarios')
