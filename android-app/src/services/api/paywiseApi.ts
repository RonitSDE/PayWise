/** Typed PAYWISE backend API. The only module that knows endpoint paths and request shapes. */
import type {
  Acceptance,
  Bill,
  Intelligence,
  OrderResponse,
  OrderStatus,
  Plan,
  Quote,
  RadarResult,
  RadarWatch,
  Receipt,
  ReserveProof,
  SeekerProof,
} from '../../domain/types'
import { post } from './client'

export interface Policy {
  maxLossBps: number
  minLiquidity: number
}

const RADAR_TIMEOUT_MS = 45_000

export const paywiseApi = {
  assess: (mint: string, quantity: string, policy: Policy) => post<Quote>('/v1/assess', { mint, quantity, policy }),

  intelligence: (mint: string) => post<Intelligence>('/v1/intelligence', { mint }),

  walletEvidence: (owner: string) => post<{ data: unknown[]; source: string }>('/v1/wallet', { owner }),

  acceptOffer: (terms: {
    owner: string
    payer?: string
    mint: string
    amount: string
    minimum: string
    at: number
    authorization: string
  }) => post<Omit<Acceptance, 'message' | 'authorization'>>('/v1/offer/accept', terms),

  radar: (watch: RadarWatch) => post<RadarResult>('/v1/radar', watch, RADAR_TIMEOUT_MS),

  verifyPayment: (claim: {
    owner: string
    sender: string
    mint: string
    amount: string
    signature: string
    claim: string
    authorization: string
  }) => post<Receipt>('/v1/payment/verify', claim),

  createOrder: (request: { owner: string; mint: string; quantity: string; policy: Policy; approvedMinimum: string }) =>
    post<OrderResponse>('/v1/order', request),

  execute: (id: string, signedTransaction: string) => post<OrderStatus>('/v1/execute', { id, signedTransaction }),

  orderStatus: (id: string) => post<OrderStatus>('/v1/order/status', { id }),

  verifySwap: (id: string, signature?: string) => post<Receipt>('/v1/swap/verify', { id, signature }),

  reserveBalance: (owner: string) => post<{ amount: string }>('/v1/reserve-balance', { owner }),

  plan: (proceeds: string, reserve: string, bills: Bill[]) => post<Plan>('/v1/plan', { proceeds, reserve, bills }),

  proveReserve: (proof: { owner: string; reserve: string; at: number; authorization: string }) =>
    post<ReserveProof>('/v1/reserve/proof', proof),

  verifyReserve: (transfer: { owner: string; reserve: string; amount: string; signature: string }) =>
    post<Receipt>('/v1/reserve/verify', transfer),

  seekerChallenge: (owner: string) =>
    post<{ nonce: string; message: string; expires: number }>('/v1/seeker/challenge', { owner }),

  seekerVerify: (owner: string, nonce: string, authorization: string) =>
    post<SeekerProof>('/v1/seeker/verify', { owner, nonce, authorization }),
}
