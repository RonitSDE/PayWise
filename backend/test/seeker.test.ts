import assert from 'node:assert/strict'
import test from 'node:test'
import { loadConfig } from '../src/config/config.ts'
import { AppError } from '../src/domain/errors.ts'
import { createProviders } from '../src/providers/index.ts'
import { createWallet, startApp, type RunningApp, type TestWallet } from './helpers.ts'

test('Seeker verification needs a fresh signed challenge and reports onchain SGT ownership', async () => {
  const holder = createWallet()
  const other = createWallet()
  const app = await startApp({
    seekerTokens: async (o) => (o === holder.address ? [{ mint: 'x', memberNumber: '1234' }] : []),
  })
  const prove = async (wallet: TestWallet, signer = wallet, client: RunningApp = app) => {
    const { body: challenge } = await client.post('/v1/seeker/challenge', { owner: wallet.address })
    return { owner: wallet.address, nonce: challenge.nonce, authorization: signer.sign(challenge.message) }
  }
  try {
    const good = await prove(holder)
    const verified = await app.post('/v1/seeker/verify', good)
    assert.equal(verified.status, 200)
    assert.equal(verified.body.verified, true)
    assert.equal(verified.body.memberNumber, '1234')
    // A nonce works once.
    assert.equal((await app.post('/v1/seeker/verify', good)).status, 400)
    // A wallet without an SGT is reported as not verified.
    assert.equal((await app.post('/v1/seeker/verify', await prove(other))).body.verified, false)
    // Someone else's signature is refused.
    assert.equal((await app.post('/v1/seeker/verify', await prove(holder, other))).status, 403)
    // Unknown nonce is refused.
    assert.equal((await app.post('/v1/seeker/verify', { ...(await prove(holder)), nonce: 'nope' })).status, 400)
  } finally {
    await app.close()
  }
})

test('real provider wiring loads the official SDK and rejects a lookup it cannot complete', async () => {
  // Unreachable RPC: the SDK must load, and the call must fail fast as an upstream error, not crash.
  const p = createProviders(loadConfig({ SOLANA_RPC_URL: 'http://127.0.0.1:9' }))
  await assert.rejects(p.seekerTokens('11111111111111111111111111111111'), (e) => e instanceof AppError && e.code === 'UPSTREAM')
})
