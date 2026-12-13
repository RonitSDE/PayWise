




import { SOL_MINT, USDC_MINT } from '../../shared/constants.ts'
import { loadConfig } from '../src/config/config.ts'
import { solanaAddress } from '../src/domain/validation.ts'
import { createProviders } from '../src/providers/index.ts'
import type { Fetcher } from '../src/providers/upstream.ts'

type Status = 'pass' | 'partial' | 'fail' | 'skipped'
const report = { mode: 'live-read-only', checkedAt: new Date().toISOString(), checks: [] as Record<string, unknown>[] }
const add = (name: string, status: Status, evidence: Record<string, unknown> = {}) => report.checks.push({ name, status, ...evidence })

const env = process.env
const config = loadConfig(env)
let observed: { endpoint: string; httpStatus?: number; networkError?: boolean }[] = []

const ENDPOINTS = new Set(['trades', 'info', 'pools', 'hour', 'balances'])
const label = (url: URL) =>
  ENDPOINTS.has(url.pathname.split('/').at(-1) ?? '')
    ? url.pathname.split('/').at(-1)!
    : url.hostname === 'pro-api.coingecko.com' ? 'market' : url.hostname === 'api.jup.ag' ? 'jupiter' : 'rpc'

const recordingFetch: Fetcher = async (url, init) => {
  try {
    const response = await fetch(url, init)
    observed.push({ endpoint: label(new URL(url)), httpStatus: response.status })
    return response
  } catch (error) {
    observed.push({ endpoint: 'provider', networkError: true })
    throw error
  }
}

async function check(name: string, run: () => Promise<{ status: Status; evidence?: Record<string, unknown> }>) {
  observed = []
  try {
    const { status, evidence } = await run()
    add(name, status, { ...evidence, requests: observed })
  } catch {
    add(name, 'fail', { requests: observed })
  }
}

async function main() {
  if (!config.coingeckoApiKey) return add('CoinGecko configuration', 'fail', { reason: 'Missing server environment secret' })
  try {
    const ping = await fetch('https://pro-api.coingecko.com/api/v3/ping', {
      headers: { 'x-cg-pro-api-key': config.coingeckoApiKey },
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    })
    add('CoinGecko ping', ping.ok ? 'pass' : 'fail', { httpStatus: ping.status })
    if (!ping.ok) return
  } catch {
    return add('CoinGecko ping', 'fail', { reason: 'Network/DNS/TLS/timeout; authentication not verified' })
  }

  const p = createProviders(config, recordingFetch)
  const tokens: [string, string][] = [['SOL', SOL_MINT], ['USDC', USDC_MINT]]
  if (env.PAYWISE_TEST_MINT) {
    try {
      tokens.push(['Custom token', solanaAddress(env.PAYWISE_TEST_MINT)])
    } catch {
      add('Custom mint', 'fail', { reason: 'Invalid mint' })
    }
  }
  for (const [name, mint] of tokens) {
    await check(`${name} market`, async () => {
      const m = await p.market(mint)
      const valid = Number.isFinite(Number(m.priceUsd)) && Number(m.priceUsd) > 0
      return { status: valid ? 'pass' : 'fail', evidence: { priceUsd: m.priceUsd, decimals: m.decimals, liquidityUsd: m.liquidityUsd } }
    })
    await check(`${name} intelligence`, async () => {
      const i = await p.intelligence(mint)
      const failed = observed.some((x) => x.networkError || (x.httpStatus ?? 0) >= 400)
      return { status: failed ? 'fail' : i.missing.length ? 'partial' : 'pass', evidence: { signals: i.signals, missing: i.missing } }
    })
  }

  if (env.PAYWISE_TEST_WALLET)
    await check('Wallet evidence', async () => ({
      status: 'pass',
      evidence: { records: (await p.walletBalances(solanaAddress(env.PAYWISE_TEST_WALLET))).data.length },
    }))
  else add('Wallet evidence', 'skipped', { reason: 'Set PAYWISE_TEST_WALLET to a public wallet address' })

  if (config.jupiterApiKey)
    await check('Jupiter read-only quote', async () => {
      const q = await p.order(SOL_MINT, '10000000')
      return { status: 'pass', evidence: { outAmount: q.outAmount, minOutAmount: q.minOutAmount } }
    })
  else add('Jupiter read-only quote', 'skipped', { reason: 'Missing server environment secret' })

  await check('Solana finalized RPC', async () => {
    const balance = await p.usdcBalance(USDC_MINT)
    return { status: 'pass', evidence: { slot: balance.slot } }
  })
}



try {
  await main()
} catch {
  add('Validation runtime', 'fail', { reason: 'Unexpected configuration or response' })
}



console.log(JSON.stringify(report, null, 2))
if (report.checks.some((c) => c.status === 'fail')) process.exitCode = 1


