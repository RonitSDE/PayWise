import assert from 'node:assert/strict'
import test from 'node:test'
import { settlementMint, USDC_MINT, USDC_MINT_DEVNET, usdcMintOn } from '../../shared/constants.ts'
import { loadConfig } from '../src/config/config.ts'
import { createWallet, startApp } from './helpers.ts'

test('the network defaults to mainnet and picks a matching public RPC', () => {
  assert.equal(loadConfig({}).solanaNetwork, 'mainnet-beta')
  assert.equal(loadConfig({}).solanaRpcUrl, 'https://api.mainnet-beta.solana.com')
  const devnet = loadConfig({ SOLANA_NETWORK: 'devnet' })
  assert.equal(devnet.solanaNetwork, 'devnet')
  assert.equal(devnet.solanaRpcUrl, 'https://api.devnet.solana.com')
  assert.equal(loadConfig({ SOLANA_NETWORK: 'devnet', SOLANA_RPC_URL: 'https://rpc.example' }).solanaRpcUrl, 'https://rpc.example')
  assert.throws(() => loadConfig({ SOLANA_NETWORK: 'testnet' }), /SOLANA_NETWORK/)
})

test('only USDC settles in a different mint on devnet', () => {
  assert.equal(usdcMintOn('mainnet-beta'), USDC_MINT)
  assert.equal(usdcMintOn('devnet'), USDC_MINT_DEVNET)
  assert.equal(settlementMint('devnet', USDC_MINT), USDC_MINT_DEVNET)
  assert.equal(settlementMint('mainnet-beta', USDC_MINT), USDC_MINT)
  const sol = 'So11111111111111111111111111111111111111112'
  assert.equal(settlementMint('devnet', sol), sol)
})

test('a devnet server reports its network and refuses Jupiter conversion with a clear reason', async () => {
  const app = await startApp({}, { env: { SOLANA_NETWORK: 'devnet' } })
  try {
    assert.equal((await app.get('/health')).body.network, 'devnet')
    const created = await app.post('/v1/order', {
      owner: createWallet().address,
      mint: 'So11111111111111111111111111111111111111112',
      quantity: '1',
      approvedMinimum: '1',
    })
    assert.equal(created.status, 409)
    assert.equal(created.body.code, 'NETWORK')
    assert.match(created.body.message, /mainnet only/)
  } finally {
    await app.close()
  }
})

test('assetlinks.json links the release app to this domain so wallets can verify it', async () => {
  const app = await startApp()
  try {
    const res = await app.get('/.well-known/assetlinks.json')
    assert.equal(res.status, 200)
    const [link] = res.body
    assert.ok(link.relation.includes('delegate_permission/common.handle_all_urls'))
    assert.equal(link.target.namespace, 'android_app')
    assert.equal(link.target.package_name, 'app.paywise.mobile')
    assert.deepEqual(link.target.sha256_cert_fingerprints, [
      '87:CB:5F:00:99:E1:35:09:B6:93:2B:BD:74:FA:76:99:DC:F6:24:93:7D:3A:F7:B2:47:1A:4E:F6:71:8D:6F:A0',
    ])
  } finally {
    await app.close()
  }
  assert.throws(() => loadConfig({ ANDROID_CERT_SHA256: 'not-a-fingerprint' }), /ANDROID_CERT_SHA256/)
})
