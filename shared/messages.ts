/**
 * Exact text of every message a PAYWISE wallet signs.
 *
 * The backend verifies signatures over these strings and the app asks the wallet to sign them, so both sides import
 * this one module. Changing a format is a protocol change: bump its version line and keep the old one while clients
 * that use it are still in the field.
 *
 * Keep this file dependency-free: the Android app copies it verbatim (see scripts/bootstrap-android.sh).
 */

/** How long a signed, timestamped proof stays acceptable. */
export const SIGNED_PROOF_TTL_MS = 5 * 60 * 1000

/** Allowed clock skew for a timestamp that is slightly ahead of the server. */
export const SIGNED_PROOF_FUTURE_SKEW_MS = 5 * 1000

/** Placeholder payer in signed terms when the recipient does not know the payer's wallet. */
export const UNKNOWN_PAYER = '-'

export interface OfferAcceptanceTerms {
  owner: string
  payer: string
  mint: string
  /** Token base units. */
  amount: string
  /** USDC micro-units. */
  minimum: string
  at: number
}

export interface PaymentClaimTerms {
  signature: string
  owner: string
  sender: string
  mint: string
  amount: string
  /** 64-char hex secret kept on the device, binding the claim to one journey. */
  claim: string
}

export interface ReserveOwnershipTerms {
  owner: string
  reserve: string
  at: number
}

export interface SeekerChallengeTerms {
  owner: string
  nonce: string
  expires: number
}

export const SignedMessage = {
  offerAcceptance: (t: OfferAcceptanceTerms): string =>
    ['PAYWISE offer acceptance v1', t.owner, t.payer, t.mint, t.amount, t.minimum, t.at].join('\n'),

  paymentClaim: (t: PaymentClaimTerms): string =>
    ['PAYWISE payment claim v1', t.signature, t.owner, t.sender, t.mint, t.amount, t.claim].join('\n'),

  reserveOwnership: (t: ReserveOwnershipTerms): string =>
    ['PAYWISE reserve ownership v1', t.owner, t.reserve, t.at].join('\n'),

  seekerChallenge: (t: SeekerChallengeTerms): string =>
    [
      'PAYWISE Seeker verification v1',
      `Wallet: ${t.owner}`,
      `Nonce: ${t.nonce}`,
      `Expires: ${t.expires}`,
      'Signing proves you control this wallet. No funds move.',
    ].join('\n'),
} as const
