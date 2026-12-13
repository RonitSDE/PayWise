/**
 * Turns raw CoinGecko on-chain responses into risk signals.
 * Rule: missing or untrustworthy evidence becomes `null`/"unknown" and is listed in `missing`; it is never estimated.
 */
import type { AuthorityStatus, IntelligenceReport } from './types.ts'

// Raw CoinGecko shapes: only the fields we read, all optional because the API may omit any of them.
interface RawPool {
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } } }
  attributes?: { reserve_in_usd?: unknown }
}
interface RawTokenInfo {
  address?: string
  holders?: { distribution_percentage?: { top_10?: unknown }; last_updated?: string }
  mint_authority?: unknown
  freeze_authority?: unknown
}
interface RawTrade {
  kind?: string
  from_token_address?: string
  to_token_address?: string
  volume_in_usd?: unknown
  block_timestamp?: string
}
export interface RawIntelligenceParts {
  pools: { data?: RawPool[] } | null
  info: { data?: { attributes?: RawTokenInfo } } | null
  ohlcv: { data?: { attributes?: { ohlcv_list?: unknown[] } } } | null
  trades: { data?: { attributes?: RawTrade }[] } | null
}

type Candle = [time: number, open: number, high: number, low: number, close: number, volume: number]

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000
const MAX_POOLS = 20
const MAX_TRADES = 100
const MIN_CANDLES = 12
const HOLDER_DATA_MAX_AGE_MS = 7 * DAY_MS

const Threshold = {
  poolConcentrationPct: 80,
  holderConcentrationPct: 50,
  hourlyRangePct: 20,
  sellSharePct: 70,
  minTradesForSellSignal: 10,
} as const

function nonNegative(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function percent(value: unknown): number | null {
  const n = nonNegative(value)
  return n !== null && n <= 100 ? n : null
}

/** CoinGecko documents yes/no; null and unfamiliar values are not evidence of absence. */
function authority(value: unknown): AuthorityStatus {
  if (value === 'no') return 'none reported'
  if (value === 'yes') return 'reported'
  return 'unknown'
}

function isValidCandle(x: unknown, now: number): x is Candle {
  if (!Array.isArray(x) || x.length < 6) return false
  const head = x.slice(0, 6)
  if (!head.every((v) => typeof v === 'number' && Number.isFinite(v))) return false
  const [t, open, high, low, close] = head as Candle
  return (
    t > 0 &&
    t * 1000 <= now &&
    open > 0 &&
    close > 0 &&
    high >= Math.max(open, close) &&
    low > 0 &&
    low <= Math.min(open, close)
  )
}

function poolConcentration(mint: string, pools: RawIntelligenceParts['pools']) {
  const reserves = (Array.isArray(pools?.data) ? pools.data : [])
    .slice(0, MAX_POOLS)
    .filter((p) =>
      [p.relationships?.base_token?.data?.id, p.relationships?.quote_token?.data?.id].includes(`solana_${mint}`),
    )
    .map((p) => nonNegative(p.attributes?.reserve_in_usd))
    .filter((x): x is number => x !== null)
  const total = reserves.reduce((a, b) => a + b, 0)
  return { largestPct: total > 0 ? (Math.max(...reserves) / total) * 100 : null, sampled: reserves.length }
}

/** Observed high/low spread over completed hourly candles in the last day. Not a forecast. */
function hourlyRange(ohlcv: RawIntelligenceParts['ohlcv'], now: number) {
  const list = ohlcv?.data?.attributes?.ohlcv_list
  const completed = (Array.isArray(list) ? list : [])
    .filter((x): x is Candle => isValidCandle(x, now))
    .filter(([t]) => t * 1000 <= now - HOUR_MS && t * 1000 >= now - 25 * HOUR_MS)
  const unique = [...new Map(completed.map((c) => [c[0], c])).values()]
  const range =
    unique.length >= MIN_CANDLES
      ? (Math.max(...unique.map((c) => c[2])) / Math.min(...unique.map((c) => c[3])) - 1) * 100
      : null
  return { rangePct: range !== null && Number.isFinite(range) ? range : null, sampled: unique.length }
}

/** Share of recent USD volume that sold this token, from trades whose direction is consistent with the mint. */
function sellPressure(mint: string, trades: RawIntelligenceParts['trades'], now: number) {
  const sample = (Array.isArray(trades?.data) ? trades.data : [])
    .map((x) => x.attributes)
    .filter((x): x is RawTrade => {
      if (!x || (x.kind !== 'buy' && x.kind !== 'sell')) return false
      const directionMatches = x.kind === 'sell' ? x.from_token_address === mint : x.to_token_address === mint
      const at = Date.parse(x.block_timestamp ?? '')
      return directionMatches && nonNegative(x.volume_in_usd) !== null && at >= now - DAY_MS && at <= now
    })
    .slice(0, MAX_TRADES)
  const volume = (kind: string) =>
    sample.filter((x) => x.kind === kind).reduce((s, x) => s + (nonNegative(x.volume_in_usd) ?? 0), 0)
  const buy = volume('buy')
  const sell = volume('sell')
  return { sellPct: buy + sell > 0 ? (sell / (buy + sell)) * 100 : null, sampled: sample.length }
}

export function summarizeIntelligence(mint: string, parts: RawIntelligenceParts, now = Date.now()): IntelligenceReport {
  const attrs = parts.info?.data?.attributes
  const token = attrs?.address === mint ? attrs : null

  const pools = poolConcentration(mint, parts.pools)
  const range = hourlyRange(parts.ohlcv, now)
  const trades = sellPressure(mint, parts.trades, now)

  const holderPct = percent(token?.holders?.distribution_percentage?.top_10)
  const holderAt = Date.parse(token?.holders?.last_updated ?? '')
  const holderFresh =
    holderPct !== null && Number.isFinite(holderAt) && holderAt <= now && now - holderAt <= HOLDER_DATA_MAX_AGE_MS

  const signals: IntelligenceReport['signals'] = {
    topPoolSharePct: pools.largestPct,
    poolsSampled: pools.sampled,
    top10HolderPct: holderFresh ? holderPct : null,
    holderUpdatedAt: Number.isFinite(holderAt) ? holderAt : null,
    hourlyRangePct: range.rangePct,
    candlesSampled: range.sampled,
    sellVolumeSharePct: trades.sellPct,
    tradesSampled: trades.sampled,
    mintAuthority: authority(token?.mint_authority),
    freezeAuthority: authority(token?.freeze_authority),
  }

  const warnings: string[] = []
  if (signals.topPoolSharePct !== null && signals.topPoolSharePct >= Threshold.poolConcentrationPct)
    warnings.push('Liquidity concentrated in one sampled pool')
  if (signals.top10HolderPct !== null && signals.top10HolderPct >= Threshold.holderConcentrationPct)
    warnings.push('Top 10 holders account for at least half of reported supply')
  if (signals.hourlyRangePct !== null && signals.hourlyRangePct >= Threshold.hourlyRangePct)
    warnings.push('Large observed price range; proceeds can change')
  if (
    signals.sellVolumeSharePct !== null &&
    signals.sellVolumeSharePct >= Threshold.sellSharePct &&
    trades.sampled >= Threshold.minTradesForSellSignal
  )
    warnings.push('Sell-heavy recent trade sample')
  if (signals.mintAuthority === 'reported' || signals.freezeAuthority === 'reported')
    warnings.push('Token authority reported; review issuer controls')

  const missing: string[] = []
  if (signals.topPoolSharePct === null) missing.push('Pool distribution')
  if (!holderFresh) missing.push('Fresh holder distribution')
  if (signals.hourlyRangePct === null) missing.push('Hourly price range')
  if (signals.sellVolumeSharePct === null) missing.push('Recent trades')
  if (signals.mintAuthority === 'unknown' || signals.freezeAuthority === 'unknown') missing.push('Authority information')

  return { mint, source: 'CoinGecko API', fetchedAt: now, signals, warnings, missing }
}
