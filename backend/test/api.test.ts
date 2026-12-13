import assert from 'node:assert/strict'
import test from 'node:test'
import { loadConfig } from '../src/config/config.ts'
import { createProviders } from '../src/providers/index.ts'
import { SOL, startApp, USDC } from './helpers.ts'

const market = {
  mint: SOL,
  name: 'Solana',
  decimals: 9,
  priceUsd: '100',
  liquidityUsd: 1e6,
  lastTradeAt: Date.now(),
  fetchedAt: Date.now(),
  symbol: 'SOL',
}
const providers = {
  market: async () => market,
  order: async () => ({ outAmount: '99000000', minOutAmount: '98000000', fetchedAt: Date.now(), router: 'test' }),
  transaction: async () => null,
}

test('HTTP contract: assess, plan, refuse invalid and missing data', async () => {
  const app = await startApp(providers)
  try {
    assert.equal((await app.get('/health')).body.configured, false)
    const assessed = await app.post('/v1/assess', { mint: SOL, quantity: '1' })
    assert.equal(assessed.status, 200)
    assert.equal(assessed.body.assessment.marketValue, '100000000')
    assert.equal(assessed.body.assessment.allowed, true)
    assert.equal((await app.post('/v1/assess', { mint: 'invalid', quantity: '1' })).status, 400)
    assert.equal((await app.post('/v1/plan', { proceeds: '100', bills: [] })).body.remaining, '100')
    assert.equal((await app.post('/v1/execute', { id: 'unknown' })).status, 404)
    assert.equal(
      (await app.post('/v1/order', { mint: SOL, owner: USDC, quantity: '1', approvedMinimum: '100000000' })).status,
      409,
    )
    const noClaim = { signature: '1'.repeat(64), owner: USDC, sender: SOL, mint: USDC, amount: '1' }
    assert.equal((await app.post('/v1/payment/verify', noClaim)).status, 400)
  } finally {
    await app.close()
  }
})

test('provider maps exact documented data and never exposes keys', async () => {
  const calls: [string, RequestInit | undefined][] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push([url, init])
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          attributes: {
            address: SOL,
            decimals: 9,
            price_usd: '100',
            total_reserve_in_usd: '100000',
            last_trade_timestamp: String(Math.floor(Date.now() / 1000)),
            name: 'Solana',
            symbol: 'SOL',
          },
        },
      }),
    }
  }
  const p = createProviders(loadConfig({ COINGECKO_API_KEY: 'secret' }), fetcher)
  const snapshot = await p.market(SOL)
  assert.equal(snapshot.priceUsd, '100')
  assert.equal(snapshot.liquidityUsd, 100000)
  assert.equal((calls[0]![1]!.headers as Record<string, string>)['x-cg-pro-api-key'], 'secret')
  assert.ok(!JSON.stringify(snapshot).includes('secret'))
  await p.market(SOL)
  assert.equal(calls.length, 1)
})

test('missing keys fail closed', async () => {
  const p = createProviders(loadConfig({}))
  await assert.rejects(() => p.market(SOL), /not configured/)
  await assert.rejects(() => p.order(SOL, '1'), /not configured/)
})
