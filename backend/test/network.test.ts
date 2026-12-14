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
