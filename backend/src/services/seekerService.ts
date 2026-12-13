/**
 * Seeker Genesis Token check: the wallet signs a one-time, expiring challenge (proving control), then the backend
 * checks mainnet for a Genesis Token. Informational only: nothing in PAYWISE is gated on it.
 */
import { SIGNED_PROOF_TTL_MS, SignedMessage } from '../../../shared/messages.ts'
import { requireWalletSignature } from '../crypto/signatures.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import type { SeekerProvider } from '../providers/types.ts'
import { ChallengeStore } from '../repositories/challengeStore.ts'

export function createSeekerService({
  seeker,
  challenges = new ChallengeStore({ ttlMs: SIGNED_PROOF_TTL_MS, capacity: 5000 }),
}: {
  seeker: Partial<SeekerProvider>
  challenges?: ChallengeStore
}) {
  function challenge(owner: string) {
    const issued = challenges.issue(owner)
    ensure(issued, 'UPSTREAM_BUSY', 'Too many pending verifications; retry shortly', HttpStatus.Unavailable)
    return { nonce: issued.nonce, expires: issued.expires, message: SignedMessage.seekerChallenge(issued) }
  }

  async function verify({ owner, nonce, authorization }: { owner: string; nonce: unknown; authorization: unknown }) {
    const issued = challenges.consume(String(nonce ?? ''), owner)
    ensure(issued, 'SEEKER_NONCE', 'Challenge expired; try again')
    requireWalletSignature(owner, SignedMessage.seekerChallenge(issued), authorization, {
      code: 'SEEKER_AUTH',
      reason: 'Wallet signature required',
    })
    ensure(seeker.seekerTokens, 'CONFIG', 'Seeker verification unavailable', HttpStatus.Unavailable)
    const tokens = await seeker.seekerTokens(owner)
    return {
      owner,
      verified: tokens.length > 0,
      memberNumber: tokens[0]?.memberNumber ?? null,
      checkedAt: Date.now(),
      source: 'Solana mainnet (Seeker Genesis Token group membership)',
    }
  }

  return { challenge, verify }
}

export type SeekerService = ReturnType<typeof createSeekerService>
