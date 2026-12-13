import assert from 'node:assert/strict'
import test from 'node:test'
import { sha256Hex } from '../src/crypto/signatures.ts'
import { SignedMessage, UNKNOWN_PAYER } from '../../shared/messages.ts'
import { createWallet, SOL, startApp, USDC } from './helpers.ts'

test('offer acceptance verifies the recipient signature over exact terms', async () => {
  const recipient = createWallet()
  const app = await startApp()
  const accept = (at: number, terms: { payer?: string } = {}) => {
    const t = { owner: recipient.address, payer: SOL, mint: USDC, amount: '250000000', minimum: '250000000', at, ...terms }
    const message = SignedMessage.offerAcceptance(t)
    return { body: { ...t, authorization: recipient.sign(message) }, message }
  }
  try {
    const { body, message } = accept(Date.now())
    const accepted = await app.post('/v1/offer/accept', body)
    assert.equal(accepted.status, 200)
    assert.equal(accepted.body.verified, true)
    assert.equal(accepted.body.digest, sha256Hex(message))

    // Any change to the signed terms invalidates the signature.
    assert.equal((await app.post('/v1/offer/accept', { ...body, amount: '250000001' })).status, 403)
    assert.equal((await app.post('/v1/offer/accept', { ...body, minimum: '1' })).status, 403)
    assert.equal((await app.post('/v1/offer/accept', { ...body, mint: SOL })).status, 403)

    // Stale acceptances and self-payment are refused.
    assert.equal((await app.post('/v1/offer/accept', accept(Date.now() - 600000).body)).status, 400)
    assert.equal((await app.post('/v1/offer/accept', accept(Date.now(), { payer: recipient.address }).body)).status, 400)

    // Unknown payer: the client signs '-' and omits payer from the request.
    const unknownPayer = accept(Date.now(), { payer: UNKNOWN_PAYER }).body
    const result = await app.post('/v1/offer/accept', { ...unknownPayer, payer: undefined })
    assert.equal(result.status, 200)
    assert.equal(result.body.payer, UNKNOWN_PAYER)
  } finally {
    await app.close()
  }
})
