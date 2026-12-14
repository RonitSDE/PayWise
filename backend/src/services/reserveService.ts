/** Reserve wallet: ownership proof, USDC balance, deadline plan and verified (non-replayable) transfers. */
import { USDC_MINT } from '../../../shared/constants.ts'
import { SignedMessage } from '../../../shared/messages.ts'
import { SIGNED_PROOF_TTL_MS } from '../../../shared/messages.ts'
import { verifyReserveTransfer } from '../chain/verification.ts'
import { requireWalletSignature } from '../crypto/signatures.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import { planReserve } from '../domain/reservePlan.ts'
import type { ChainReceipt } from '../domain/types.ts'
import type { ChainProvider } from '../providers/types.ts'
import type { ReserveTransferRepository } from '../repositories/claimRepositories.ts'

export function createReserveService({
  chain,
  transfers,
  usdcMint = USDC_MINT,
}: {
  chain: Pick<ChainProvider, 'transaction' | 'usdcBalance'>
  transfers: ReserveTransferRepository<ChainReceipt>
  /** The USDC that exists on the configured network. */
  usdcMint?: string
}) {
  /** The reserve wallet signs a statement naming the income wallet, proving the user controls both. */
  function proveOwnership({ owner, reserve, at, authorization }: { owner: string; reserve: string; at: number; authorization: unknown }) {
    ensure(owner !== reserve, 'RESERVE', 'Reserve must be separate')
    requireWalletSignature(reserve, SignedMessage.reserveOwnership({ owner, reserve, at }), authorization, {
      code: 'RESERVE_PROOF',
      reason: 'Reserve wallet signature required',
    })
    return { verified: true, owner, reserve, expires: at + SIGNED_PROOF_TTL_MS }
  }

  /** Proves a finalized USDC transfer from `owner` to `reserve`. Each transfer can back one set of terms only. */
  async function verifyTransfer(input: { signature: string; owner: string; reserve: string; amount: string }) {
    const terms = JSON.stringify([input.owner, input.reserve, input.amount])
    const recorded = await transfers.find(input.signature)
    if (!recorded) {
      const proof = verifyReserveTransfer(await chain.transaction(input.signature), { ...input, usdcMint })
      const receipt: ChainReceipt = { ...proof, signature: input.signature, finality: 'finalized' }
      const stored = await transfers.record(input.signature, terms, receipt)
      ensure(stored.terms === terms, 'RESERVE_REPLAY', 'Transfer already recorded with other terms', HttpStatus.Conflict)
      return stored.result
    }
    ensure(recorded.terms === terms, 'RESERVE_REPLAY', 'Transfer already recorded with other terms', HttpStatus.Conflict)
    return recorded.result
  }

  return {
    proveOwnership,
    verifyTransfer,
    balance: (owner: string) => chain.usdcBalance(owner),
    plan: planReserve,
  }
}

export type ReserveService = ReturnType<typeof createReserveService>
