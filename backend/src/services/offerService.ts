/** Offer check (the verdict), market intelligence, wallet evidence and signed acceptance of terms. */
import { USDC_MINT } from '../../../shared/constants.ts'
import { SignedMessage, UNKNOWN_PAYER } from '../../../shared/messages.ts'
import { requireWalletSignature, sha256Hex } from '../crypto/signatures.ts'
import { assessOffer } from '../domain/assessment.ts'
import { ensure } from '../domain/errors.ts'
import type { Assessment, MarketSnapshot, RiskPolicy, SwapQuote } from '../domain/types.ts'
import { toBaseUnits } from '../domain/validation.ts'
import type { MarketDataProvider, SwapProvider } from '../providers/types.ts'

export interface OfferInput {
  mint: string
  quantity: unknown
  policy?: RiskPolicy
}

export interface Evaluation {
  market: MarketSnapshot
  amount: string
  quote: SwapQuote
  assessment: Assessment
}

export interface AcceptanceInput {
  owner: string
  payer: string | undefined
  mint: string
  amount: string
  minimum: string
  at: number
  authorization: unknown
}

export function createOfferService({ market, swaps }: { market: MarketDataProvider; swaps: SwapProvider }) {
  /** Values `quantity` of `mint` at market and against a live USDC quote. With `taker`, the quote is signable. */
  async function evaluate({ mint, quantity, policy }: OfferInput, taker?: string): Promise<Evaluation> {
    const snapshot = await market.market(mint)
    const amount = toBaseUnits(quantity, snapshot.decimals)
    const quote: SwapQuote =
      mint === USDC_MINT
        ? { outAmount: amount, minOutAmount: amount, router: 'Direct USDC', fetchedAt: Date.now() }
        : await swaps.order(mint, amount, taker)
    return { market: snapshot, amount, quote, assessment: assessOffer(snapshot, quote, amount, policy) }
  }

  /** The recipient signs the exact terms they accept. Needs no funds, so any MWA wallet can complete it. */
  function acceptTerms(input: AcceptanceInput) {
    const payer = input.payer ?? UNKNOWN_PAYER
    ensure(payer !== input.owner, 'OFFER', 'Payer and recipient must differ')
    const terms = { owner: input.owner, payer, mint: input.mint, amount: input.amount, minimum: input.minimum, at: input.at }
    const message = SignedMessage.offerAcceptance(terms)
    requireWalletSignature(input.owner, message, input.authorization, {
      code: 'OFFER_AUTH',
      reason: 'Recipient wallet signature required',
    })
    return { verified: true, ...terms, digest: sha256Hex(message) }
  }

  return {
    evaluate,
    acceptTerms,
    intelligence: (mint: string) => market.intelligence(mint),
    walletBalances: (owner: string) => market.walletBalances(owner),
  }
}

export type OfferService = ReturnType<typeof createOfferService>
