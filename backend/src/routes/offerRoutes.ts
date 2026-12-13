import type { Route } from '../http/server.ts'
import { atomicAmount, freshTimestamp, riskPolicy, solanaAddress } from '../domain/validation.ts'
import type { OfferService } from '../services/offerService.ts'

export function offerRoutes(offers: OfferService): Route[] {
  return [
    {
      method: 'POST',
      path: '/v1/assess',
      handler: (b) => offers.evaluate({ mint: solanaAddress(b.mint), quantity: b.quantity, policy: riskPolicy(b.policy) }),
    },
    {
      method: 'POST',
      path: '/v1/intelligence',
      handler: (b) => offers.intelligence(solanaAddress(b.mint)),
    },
    {
      method: 'POST',
      path: '/v1/wallet',
      handler: (b) => offers.walletBalances(solanaAddress(b.owner)),
    },
    {
      method: 'POST',
      path: '/v1/offer/accept',
      handler: (b) =>
        offers.acceptTerms({
          owner: solanaAddress(b.owner),
          payer: b.payer ? solanaAddress(b.payer) : undefined,
          mint: solanaAddress(b.mint),
          amount: atomicAmount(b.amount).toString(),
          minimum: atomicAmount(b.minimum).toString(),
          at: freshTimestamp(b.at, 'OFFER_EXPIRED', 'Acceptance expired; sign again'),
          authorization: b.authorization,
        }),
    },
  ]
}
