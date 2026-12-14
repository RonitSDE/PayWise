/** API data shapes as the app receives them. Amounts are decimal strings of base units / USDC micro-units. */
import type { ReservePlan } from '../shared/reservePlan'

export type { ReservePlan as Plan } from '../shared/reservePlan'

export interface Bill {
  id: string
  name: string
  /** USDC micro-units. */
  amount: string
  /** YYYY-MM-DD */
  due: string
}

export interface Quote {
  market: {
    symbol: string
    name: string
    priceUsd: string
    liquidityUsd: number | null
    lastTradeAt: number | null
    fetchedAt: number
    decimals: number
  }
  amount: string
  quote: {
    router: string
    fetchedAt: number
    minOutAmount: string
    outAmount: string
    feeBps?: number | null
    signatureFeeLamports?: number | null
    prioritizationFeeLamports?: number | null
    rentFeeLamports?: number | null
  }
  assessment: {
    marketValue: string
    minimum: string
    expected: string
    allowed: boolean
    lossBps: number
    reasons: string[]
  }
}

export interface OrderResponse extends Quote {
  id: string
  maxSolOverhead?: string
  /** First required signer, who pays the network fee; not the owner on sponsored routes. */
  feePayer?: string
  quote: Quote['quote'] & { transaction: string }
}

export interface Receipt {
  amount: string
  signature: string
  finality: string
  slot: number
}

export interface Acceptance {
  verified: boolean
  owner: string
  payer: string
  mint: string
  amount: string
  minimum: string
  at: number
  digest: string
  /** The exact text the wallet signed. */
  message: string
  authorization: string
}

export interface Intelligence {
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
    mintAuthority: string
    freezeAuthority: string
  }
  warnings: string[]
  missing: string[]
}

export interface RadarResult {
  matches: Receipt[]
  checkedAt: number
  scanned: number
  limited: boolean
  scope: string
}

export interface ReserveProof {
  verified: boolean
  owner: string
  reserve: string
  expires: number
}

export interface SeekerProof {
  owner: string
  verified: boolean
  memberNumber: string | null
  checkedAt: number
}

export interface OrderStatus {
  status: string
  signature: string | null
}

export interface RadarWatch {
  owner: string
  sender: string
  mint: string
  amount: string
  since: number
}

export interface ArchivedReceipt {
  title: string
  signature: string
  amount: string
}

export type { ReservePlan }
