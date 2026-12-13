/** CoinGecko on-chain API (Pro). Docs: https://docs.coingecko.com/ */
import { ensure, fail, HttpStatus } from '../domain/errors.ts'
import { summarizeIntelligence, type RawIntelligenceParts } from '../domain/intelligence.ts'
import type { IntelligenceReport, MarketSnapshot } from '../domain/types.ts'
import { solanaAddress } from '../domain/validation.ts'
import { SingleFlight, TtlCache } from './cache.ts'
import type { MarketDataProvider } from './types.ts'
import type { UpstreamClient } from './upstream.ts'

const BASE_URL = 'https://pro-api.coingecko.com/api/v3'
const SOURCE = 'CoinGecko API'

interface RawTokenAttributes {
  address?: string
  name?: string
  symbol?: string
  decimals?: unknown
  price_usd?: unknown
  total_reserve_in_usd?: string | number | null
  volume_usd?: { h24?: string | null }
  last_trade_timestamp?: string | number | null
}

export function createCoinGeckoClient(apiKey: string | undefined, upstream: UpstreamClient): MarketDataProvider {
  const marketCache = new TtlCache<string, MarketSnapshot>(10_000, 500)
  const intelCache = new TtlCache<string, IntelligenceReport>(60_000, 300)
  const intelFlight = new SingleFlight<string, IntelligenceReport>(4)

  function get<T>(path: string): Promise<T> {
    ensure(apiKey, 'CONFIG', 'CoinGecko key not configured', HttpStatus.Unavailable)
    return upstream.json<T>(BASE_URL + path, { headers: { 'x-cg-pro-api-key': apiKey, accept: 'application/json' } })
  }

  const tokenPath = (mint: string) => `/onchain/networks/solana/tokens/${mint}`

  async function market(mint: string): Promise<MarketSnapshot> {
    solanaAddress(mint)
    const cached = marketCache.get(mint)
    if (cached) return cached
    const response = await get<{ data?: { attributes?: RawTokenAttributes } }>(tokenPath(mint))
    const a = response?.data?.attributes
    ensure(a && a.address === mint, 'MARKET_MISSING', 'Exact mint not covered', HttpStatus.Unprocessable)
    const decimals = Number(a.decimals)
    ensure(
      Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 && typeof a.price_usd === 'string',
      'MARKET_MISSING',
      'Market evidence unavailable',
      HttpStatus.Unprocessable,
    )
    const snapshot: MarketSnapshot = {
      mint,
      name: String(a.name || mint).slice(0, 80),
      symbol: String(a.symbol || '?').slice(0, 20),
      decimals,
      priceUsd: a.price_usd,
      liquidityUsd: a.total_reserve_in_usd == null ? null : Number(a.total_reserve_in_usd),
      volume24h: a.volume_usd?.h24 ?? null,
      lastTradeAt: a.last_trade_timestamp ? Number(a.last_trade_timestamp) * 1000 : null,
      fetchedAt: Date.now(),
      source: SOURCE,
    }
    marketCache.set(mint, snapshot)
    return snapshot
  }

  async function intelligence(mint: string): Promise<IntelligenceReport> {
    solanaAddress(mint)
    const cached = intelCache.get(mint)
    if (cached) return cached
    return intelFlight.run(
      mint,
      async () => {
        // Each part is optional evidence: a failed endpoint becomes "unavailable", not an error.
        const optional = <T>(suffix: string) => get<T>(tokenPath(mint) + suffix).catch(() => null)
        const [pools, info, ohlcv, trades] = await Promise.all([
          optional<RawIntelligenceParts['pools']>('/pools'),
          optional<RawIntelligenceParts['info']>('/info'),
          optional<RawIntelligenceParts['ohlcv']>('/ohlcv/hour?aggregate=1&limit=26&currency=usd'),
          optional<RawIntelligenceParts['trades']>('/trades?trading_period=1d&per_page=100'),
        ])
        const report = summarizeIntelligence(mint, { pools, info, ohlcv, trades })
        intelCache.set(mint, report)
        return report
      },
      () => fail('UPSTREAM_BUSY', 'Intelligence busy; retry shortly', HttpStatus.Unavailable),
    )
  }

  async function walletBalances(owner: string) {
    solanaAddress(owner)
    const response = await get<{ data?: unknown }>(`/onchain/wallets/${owner}/balances?networks=solana`)
    ensure(Array.isArray(response.data), 'UPSTREAM', 'Unexpected wallet response', HttpStatus.BadGateway)
    return { data: response.data.slice(0, 100), source: SOURCE, fetchedAt: Date.now() }
  }

  return { market, intelligence, walletBalances }
}
