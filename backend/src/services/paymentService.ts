/**
 * Verified income. The recipient signs a claim that binds the transfer to a device-held secret; the first valid
 * claim for (signature, owner, mint) wins and later different claims get 409, so one payment is counted once.
 */
import { settlementMint, type SolanaNetwork } from '../../../shared/constants.ts'
import { SignedMessage } from '../../../shared/messages.ts'
import { verifyIncome } from '../chain/verification.ts'
import { requireWalletSignature, sha256Hex } from '../crypto/signatures.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import type { ChainReceipt } from '../domain/types.ts'
import type { ChainProvider } from '../providers/types.ts'
import type { PaymentClaimRepository } from '../repositories/claimRepositories.ts'

export interface PaymentClaimInput {
  signature: string
  owner: string
  sender: string
  mint: string
  amount: string
  claim: string
  authorization: unknown
}

export type IncomeReceipt = ChainReceipt & { kind: string }

export function createPaymentService({
  chain,
  claims,
  network = 'mainnet-beta',
}: {
  chain: Pick<ChainProvider, 'transaction'>
  claims: PaymentClaimRepository<IncomeReceipt>
  network?: SolanaNetwork
}) {
  async function verifyClaim(input: PaymentClaimInput): Promise<IncomeReceipt> {
    const message = SignedMessage.paymentClaim(input)
    requireWalletSignature(input.owner, message, input.authorization, {
      code: 'CLAIM_AUTH',
      reason: 'Recipient wallet authorization required',
    })
    const claimHash = sha256Hex(message)
    const owned = (stored: { claimHash: string; result: IncomeReceipt }) => {
      ensure(stored.claimHash === claimHash, 'PAYMENT_REPLAY', 'Payment already claimed by another journey', HttpStatus.Conflict)
      return stored.result
    }

    // An exact retry of an accepted claim returns the stored receipt without touching the chain again.
    const existing = await claims.find(input.signature, input.owner, input.mint)
    if (existing) return owned(existing)

    const tx = await chain.transaction(input.signature)
    const receipt: IncomeReceipt = {
      // The claim names the offer's mint; on devnet a USDC offer settles in devnet USDC.
      ...verifyIncome(tx, { ...input, mint: settlementMint(network, input.mint) }),
      signature: input.signature,
      finality: 'finalized',
    }
    return owned(await claims.claim(input.signature, input.owner, input.mint, claimHash, receipt))
  }

  return { verifyClaim }
}

export type PaymentService = ReturnType<typeof createPaymentService>
