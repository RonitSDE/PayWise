/**
 * The offer verdict: compares CoinGecko's market value with Jupiter's worst-case proceeds.
 * Pure and deterministic given `now`, using integer math only (no floating-point rounding of money).
 */
import { U64_MAX, USDC_DECIMALS } from '../../../shared/constants.ts'
import { ensure, HttpStatus } from './errors.ts'
import type { Assessment, MarketSnapshot, RiskPolicy, SwapQuote } from './types.ts'
import { atomicAmount } from './validation.ts'

export const DEFAULT_POLICY = { maxLossBps: 1000, minLiquidity: 10_000 } as const
const MAX_LOSS_BPS = 5000
const MIN_LIQUIDITY_FLOOR = 1000
const EVIDENCE_MAX_AGE_MS = 30_000
const LAST_TRADE_MAX_AGE_MS = 24 * 60 * 60 * 1000
const CLOCK_SKEW_MS = 60_000

export const Reason = {
  Liquidity: 'Insufficient liquidity evidence',
  Stale: 'Stale evidence',
  LastTrade: 'Last trade evidence is stale or invalid',
  LossLimit: 'Minimum proceeds breach loss limit',
} as const

/** Evidence counts only if it is recent and not dated in the future (beyond normal clock skew). */
const isFresh = (at: number, now: number) =>
  Number.isFinite(at) && now - at <= EVIDENCE_MAX_AGE_MS && at <= now + CLOCK_SKEW_MS

function resolvePolicy(policy: RiskPolicy = {}) {
  const maxLossBps = policy.maxLossBps ?? DEFAULT_POLICY.maxLossBps
  const minLiquidity = policy.minLiquidity ?? DEFAULT_POLICY.minLiquidity
  ensure(
    Number.isInteger(maxLossBps) &&
      maxLossBps >= 0 &&
      maxLossBps <= MAX_LOSS_BPS &&
      Number.isFinite(minLiquidity) &&
      minLiquidity >= MIN_LIQUIDITY_FLOOR,
    'POLICY',
    'Invalid policy',
  )
  return { maxLossBps, minLiquidity }
}

/** USD value of `amount` base units at `priceUsd`, in USDC micro-units, computed exactly from the decimal string. */
export function marketValueMicros(market: Pick<MarketSnapshot, 'priceUsd' | 'decimals'>, amount: string): bigint {
  const match = /^(\d{1,30})(?:\.(\d{1,30}))?(?:[eE]([+-]?\d{1,3}))?$/.exec(String(market.priceUsd))
  ensure(match, 'PRICE', 'Missing or unsupported price', HttpStatus.Unprocessable)
  const [, whole = '', fraction = '', exp] = match
  const exponent = Number(exp ?? 0)
  ensure(
    Math.abs(exponent) <= 60 && Number.isInteger(market.decimals) && market.decimals >= 0 && market.decimals <= 18,
    'PRICE',
    'Unsupported price precision',
    HttpStatus.Unprocessable,
  )
  const digits = BigInt(whole + fraction)
  const scale = exponent + USDC_DECIMALS - market.decimals - fraction.length
  const numerator = atomicAmount(amount) * digits
  const value = scale >= 0 ? numerator * 10n ** BigInt(scale) : numerator / 10n ** BigInt(-scale)
  ensure(value > 0n && value <= U64_MAX, 'PRICE', 'Unsupported market value', HttpStatus.Unprocessable)
  return value
}

export function assessOffer(
  market: MarketSnapshot,
  quote: Pick<SwapQuote, 'outAmount' | 'minOutAmount' | 'fetchedAt'>,
  amount: string,
  policy?: RiskPolicy,
  now = Date.now(),
): Assessment {
  const { maxLossBps, minLiquidity } = resolvePolicy(policy)
  const value = marketValueMicros(market, amount)
  const minimum = atomicAmount(quote.minOutAmount)
  const expected = atomicAmount(quote.outAmount)
  ensure(minimum <= expected, 'QUOTE_INVALID', 'Minimum exceeds expected output', HttpStatus.Unprocessable)

  const shortfall = value > minimum ? value - minimum : 0n
  const reasons: string[] = []
  if (market.liquidityUsd == null || !Number.isFinite(market.liquidityUsd) || market.liquidityUsd < minLiquidity)
    reasons.push(Reason.Liquidity)
  if (!isFresh(market.fetchedAt, now) || !isFresh(quote.fetchedAt, now)) reasons.push(Reason.Stale)
  if (
    market.lastTradeAt != null &&
    (!Number.isFinite(market.lastTradeAt) ||
      market.lastTradeAt > now + CLOCK_SKEW_MS ||
      now - market.lastTradeAt > LAST_TRADE_MAX_AGE_MS)
  )
    reasons.push(Reason.LastTrade)
  if (shortfall * 10_000n > BigInt(maxLossBps) * value) reasons.push(Reason.LossLimit)

  return {
    marketValue: String(value),
    minimum: String(minimum),
    expected: String(expected),
    allowed: reasons.length === 0,
    lossBps: Number((shortfall * 10_000n) / value),
    reasons,
  }
}
