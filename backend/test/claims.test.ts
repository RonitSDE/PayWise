import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { SignedMessage } from '../../shared/messages.ts'
import { createWallet, encodeBase58, SOL, startApp, USDC, type RunningApp } from './helpers.ts'

test('authenticated payment claims: concurrent replay, restart, wrong signer and altered claim', async () => {
  const recipient = createWallet()
  const owner = recipient.address
  const sender = SOL
  const signature = encodeBase58(Buffer.alloc(64, 7))
  const base = { owner, sender, mint: USDC, signature, amount: '50' }
  const claim = (secret: string, signer = recipient) => ({
    ...base,
    claim: secret,
    authorization: signer.sign(SignedMessage.paymentClaim({ ...base, claim: secret })),
  })
  const bal = (who: string, amount: string) => ({ owner: who, mint: USDC, accountIndex: who === sender ? 1 : 2, uiTokenAmount: { amount } })

  let chainReads = 0
  const providers = {
    transaction: async () => {
      chainReads++
      return {
        slot: 1,
        transaction: {
          message: {
            accountKeys: [{ pubkey: sender, signer: true }, { pubkey: 'sourceATA' }, { pubkey: 'destATA' }],
            instructions: [
              {
                program: 'spl-token',
                parsed: { type: 'transfer', info: { source: 'sourceATA', destination: 'destATA', authority: sender, amount: '50' } },
              },
            ],
          },
        },
        meta: { err: null, preTokenBalances: [bal(sender, '100')], postTokenBalances: [bal(sender, '50'), bal(owner, '50')] },
      }
    },
  }

  const dir = mkdtempSync(join(tmpdir(), 'paywise-'))
  const dbPath = join(dir, 'db')
  let app: RunningApp | undefined
  try {
    app = await startApp(providers, { dbPath })
    const a = claim('a'.repeat(64))
    const b = claim('b'.repeat(64))
    assert.equal((await app.post('/v1/payment/verify', claim('c'.repeat(64), createWallet()))).status, 403)

    const results = await Promise.all([app.post('/v1/payment/verify', a), app.post('/v1/payment/verify', b)])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
    const winner = results[0]!.status === 200 ? a : b
    const loser = winner === a ? b : a

    // Survives a restart: the claim is durable.
    await app.close()
    app = await startApp(providers, { dbPath })
    const before = chainReads
    assert.equal((await app.post('/v1/payment/verify', winner)).status, 200)
    assert.equal((await app.post('/v1/payment/verify', loser)).status, 409)
    assert.equal(chainReads, before)
    assert.equal((await app.post('/v1/payment/verify', { ...winner, amount: '51' })).status, 403)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
