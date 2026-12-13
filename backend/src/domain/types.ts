/** Domain model. Amounts are decimal strings of base units (token atoms or USDC micro-units) to keep u64 precision. */

export interface MarketSnapshot {
  mint: string
  name: string
  symbol: string
  decimals: number
  priceUsd: string
  liquidityUsd: number | null
  volume24h?: string | number | null
  lastTradeAt: number | null
  fetchedAt: number
  source?: string
}

export interface SwapQuote {
  outAmount: string
  /** Worst-case output after slippage (Jupiter's otherAmountThreshold). */
  minOutAmount: string
  router: string
  fetchedAt: number
  feeBps?: number | null
  signatureFeeLamports?: number | null
  prioritizationFeeLamports?: number | null
  rentFeeLamports?: number | null
  /** Unsigned base64 transaction; present only when a taker was given. */
  transaction?: string | null
  requestId?: string | null
  expireAt?: string | null
  lastValidBlockHeight?: number | null
}

export interface RiskPolicy {
  /** Largest acceptable gap between market value and minimum proceeds, in basis points. */
  maxLossBps?: number
  /** Minimum tracked liquidity in USD. */
  minLiquidity?: number
}

export interface Assessment {
  marketValue: string
  minimum: string
  expected: string
  allowed: boolean
  lossBps: number
  reasons: string[]
}

export interface Bill {
  id: string
  due: string
  amount: string
  name?: string
}

export type { ReservePlan, ReservePlanRow } from '../../../shared/reservePlan.ts'

export type AuthorityStatus = 'reported' | 'none reported' | 'unknown'

export interface IntelligenceReport {
  mint: string
  source: string
  fetchedAt: number
  signals: {
    topPoolSharePct: number | null
    poolsSampled: number
    top10HolderPct: number | null
    holderUpdatedAt: number | null
    hourlyRangePct: number | null
    candlesSampled: number
    sellVolumeSharePct: number | null
    tradesSampled: number
    mintAuthority: AuthorityStatus
    freezeAuthority: AuthorityStatus
  }
  warnings: string[]
  missing: string[]
}

export interface ChainReceipt {
  amount: string
  slot?: number
  blockTime?: number | null
  signature: string
  finality: 'finalized'
}
