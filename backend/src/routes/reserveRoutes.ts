import { atomicAmount, freshTimestamp, signature, solanaAddress } from '../domain/validation.ts'
import type { Route } from '../http/server.ts'
import type { ReserveService } from '../services/reserveService.ts'

export function reserveRoutes(reserve: ReserveService): Route[] {
  return [
    {
      method: 'POST',
      path: '/v1/reserve/proof',
      handler: (b) =>
        reserve.proveOwnership({
          owner: solanaAddress(b.owner),
          reserve: solanaAddress(b.reserve),
          at: freshTimestamp(b.at, 'RESERVE_PROOF', 'Proof expired'),
          authorization: b.authorization,
        }),
    },
    {
      method: 'POST',
      path: '/v1/reserve-balance',
      handler: (b) => reserve.balance(solanaAddress(b.owner)),
    },
    {
      method: 'POST',
      path: '/v1/plan',
      handler: (b) => reserve.plan(b.proceeds, b.reserve, b.bills),
    },
    {
      method: 'POST',
      path: '/v1/reserve/verify',
      handler: (b) =>
        reserve.verifyTransfer({
          signature: signature(b.signature),
          owner: solanaAddress(b.owner),
          reserve: solanaAddress(b.reserve),
          amount: atomicAmount(b.amount).toString(),
        }),
    },
  ]
}
