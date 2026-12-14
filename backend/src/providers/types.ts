/**
 * Ports: what the services need from the outside world. Services depend on these narrow interfaces, never on
 * CoinGecko/Jupiter/RPC clients directly, so tests pass small fakes and a provider can be swapped in one place.
 */
import type { ParsedTransaction } from '../chain/verification.ts'
import type { IntelligenceReport, MarketSnapshot, SwapQuote } from '../domain/types.ts'

export interface MarketDataProvider {
  market(mint: string): Promise<MarketSnapshot>
  intelligence(mint: string): Promise<IntelligenceReport>
  walletBalances(owner: string): Promise<{ data: unknown[]; source: string; fetchedAt: number }>
}

export interface SwapProvider {
  /** Quote selling `amount` of `mint` for USDC. With `taker`, includes an unsigned transaction to sign. */
  order(mint: string, amount: string, taker?: string): Promise<SwapQuote>
  /** Submits a signed order. Ambiguous outcomes must surface as a thrown error or a missing signature. */
  execute(order: { requestId: string }, signedTransaction: string): Promise<{ signature?: string }>
}

export interface SignatureInfo {
  signature: string
  blockTime?: number | null
  err?: unknown
}

export interface ChainProvider {
  transaction(signature: string): Promise<ParsedTransaction | null>
  rawTransaction(signature: string): Promise<{ transaction?: [string, string] } | null>
  signaturesForAddress(address: string, limit: number): Promise<SignatureInfo[]>
  usdcBalance(owner: string): Promise<{ amount: string; slot?: number }>
  /** Current finalized block height. */
  blockHeight(): Promise<number>
  /** Network status of a signature (history included); null when the network has no record of it. */
  signatureStatus(signature: string): Promise<SignatureStatus | null>
}

export interface SignatureStatus {
  err: unknown
  confirmationStatus?: string | null
}

export interface SeekerProvider {
  seekerTokens(owner: string): Promise<{ mint: string; memberNumber: string }[]>
}

export type Providers = MarketDataProvider & SwapProvider & ChainProvider & SeekerProvider
