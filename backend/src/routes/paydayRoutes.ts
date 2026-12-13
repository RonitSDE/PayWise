/** Getting paid: Payday Radar, verified income claims and the USDC conversion lifecycle. */
import { ensure } from '../domain/errors.ts'
import { atomicAmount, riskPolicy, signature, solanaAddress } from '../domain/validation.ts'
import type { Route } from '../http/server.ts'
import type { PaymentService } from '../services/paymentService.ts'
import type { RadarService } from '../services/radarService.ts'
import type { SwapService } from '../services/swapService.ts'

const CLAIM_SECRET = /^[a-f0-9]{64}$/

export function paydayRoutes({
  radar,
  payments,
  swaps,
}: {
  radar: RadarService
  payments: PaymentService
  swaps: SwapService
}): Route[] {
  return [
    {
      method: 'POST',
      path: '/v1/radar',
      handler: (b) =>
        radar.watch({
          owner: solanaAddress(b.owner),
          sender: solanaAddress(b.sender),
          mint: solanaAddress(b.mint),
          amount: atomicAmount(b.amount).toString(),
          since: b.since,
        }),
    },
    {
      method: 'POST',
      path: '/v1/payment/verify',
      handler: (b) => {
        ensure(typeof b.claim === 'string' && CLAIM_SECRET.test(b.claim), 'CLAIM', 'Payment claim secret required')
        return payments.verifyClaim({
          signature: signature(b.signature),
          owner: solanaAddress(b.owner),
          sender: solanaAddress(b.sender),
          mint: solanaAddress(b.mint),
          amount: atomicAmount(b.amount).toString(),
          claim: b.claim,
          authorization: b.authorization,
        })
      },
    },
    {
      method: 'POST',
      path: '/v1/order',
      handler: (b) =>
        swaps.createOrder({
          owner: solanaAddress(b.owner),
          mint: solanaAddress(b.mint),
          quantity: b.quantity,
          policy: riskPolicy(b.policy),
          approvedMinimum: b.approvedMinimum,
        }),
    },
    { method: 'POST', path: '/v1/execute', handler: (b) => swaps.execute(b.id, b.signedTransaction) },
    { method: 'POST', path: '/v1/order/status', handler: (b) => swaps.status(b.id) },
    { method: 'POST', path: '/v1/swap/verify', handler: (b) => swaps.verify(b.id, b.signature) },
  ]
}
