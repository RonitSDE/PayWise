/** Derived values. Pure functions of state, so screens never re-implement business rules. */
import { MIN_LIQUIDITY_USD } from '../config/tokens'
import { bigMin } from '../domain/format'
import { USDC_MINT } from '../shared/constants'
import { UNKNOWN_PAYER } from '../shared/messages'
import type { Step } from '../components/Stepper'
import type { Policy } from '../services/api/paywiseApi'
import type { AppState } from './appState'

export const SEEKER_PROOF_TTL_MS = 10 * 60 * 1000

/** A journey step is in flight: offer inputs and bills must not change under it. */
export const isLocked = (s: AppState) => !!s.payment || !!s.orderId || s.reservePending || !!s.receipt

/** Inputs that a Payday Radar watch depends on are frozen while it runs. */
export const isFrozen = (s: AppState) => isLocked(s) || !!s.loading || !!s.watch

export const policyOf = (s: AppState): Policy => ({
  maxLossBps: Math.round(Number(s.maxLoss) * 100),
  minLiquidity: MIN_LIQUIDITY_USD,
})

export const isUsdcOffer = (s: AppState) => s.mint === USDC_MINT

/** USDC proceeds once settled: the payment itself for USDC, otherwise the finalized swap. */
export const settledProceeds = (s: AppState): string | undefined =>
  s.payment ? (isUsdcOffer(s) ? s.payment.amount : s.swap?.amount) : undefined

/** `a >= b` for base-unit strings; false for anything that is not a whole number. */
const atLeast = (a: string, b: string) => {
  try {
    return BigInt(a) >= BigInt(b)
  } catch {
    return false
  }
}

/**
 * The signed terms still cover this offer: same recipient wallet, token and quantity, a quoted minimum at or above
 * the one signed, and a payer they cover (terms for "any payer" cover whoever pays; terms naming one cover only it).
 */
export const acceptanceMatchesQuote = (s: AppState) => {
  const a = s.acceptance
  if (!a || !s.quote) return false
  const payer = s.sender.trim()
  return (
    a.owner === s.owner &&
    a.mint === s.mint &&
    a.amount === s.quote.amount &&
    atLeast(s.quote.assessment.minimum, a.minimum) &&
    (a.payer === UNKNOWN_PAYER || a.payer === payer)
  )
}

export const journeySteps = (s: AppState): Step[] => [
  { label: 'Check', done: !!s.quote },
  // Once a payment is claimed under signed terms, signing stays done even if a later refresh moves the quote.
  { label: 'Sign', done: acceptanceMatchesQuote(s) || (!!s.acceptance && !!s.payment) },
  { label: 'Get paid', done: !!s.payment },
  { label: 'Convert', done: !!s.payment && (isUsdcOffer(s) || !!s.swap) },
  { label: 'Set aside', done: !!s.receipt },
]

export const isSeekerProofFresh = (s: AppState, now: number) =>
  !!s.seekerProof && s.seekerProof.owner === s.owner && now - s.seekerProof.checkedAt < SEEKER_PROOF_TTL_MS

export const isReserveProven = (s: AppState, now = Date.now()) =>
  !!s.reserveProof?.verified &&
  s.reserveProof.owner === s.owner &&
  s.reserveProof.reserve === s.reserve &&
  s.reserveProof.expires > now

/** How much of the recorded bills the reserve already covers. `covered` is null until the reserve is checked. */
export function coverage(s: AppState) {
  const bills = s.bills
  const total = bills.reduce((sum, b) => sum + BigInt(b.amount), 0n)
  const reserve = s.reserveBalance == null ? null : BigInt(s.reserveBalance)
  const covered = reserve == null ? null : bigMin(reserve, total)
  const percent = covered == null || total === 0n ? 0 : Number((covered * 100n) / total)
  return { bills, total, reserve, covered, percent }
}

/** Shortfall if the offer settles at its minimum, after the last checked reserve. */
export function projectedShortfall(s: AppState): bigint {
  const { total, reserve } = coverage(s)
  const minimum = s.quote ? BigInt(s.quote.assessment.minimum) : 0n
  const available = minimum + (reserve ?? 0n)
  return total > available ? total - available : 0n
}

/** Payday funds left after the reserve transfer (or after the projected plan). */
export function remainingPayday(s: AppState): string | undefined {
  const proceeds = settledProceeds(s)
  if (proceeds && s.receipt) {
    const left = BigInt(proceeds) - BigInt(s.receipt.amount)
    return String(left > 0n ? left : 0n)
  }
  return s.plan?.remaining
}

/**
 * Signed terms whose minimum is above a fresh conversion minimum, for the same wallet, token and quantity: the user
 * must explicitly accept the lower amount. Null when no signed terms apply or the conversion meets them.
 */
export function signedMinimumAbove(s: AppState, conversion: { mint: string; amount: string; minimum: string }) {
  const a = s.acceptance
  if (!a || a.owner !== s.owner || a.mint !== conversion.mint || a.amount !== conversion.amount) return null
  return atLeast(conversion.minimum, a.minimum) ? null : a.minimum
}
