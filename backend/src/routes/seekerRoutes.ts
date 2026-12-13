import { solanaAddress } from '../domain/validation.ts'
import type { Route } from '../http/server.ts'
import type { SeekerService } from '../services/seekerService.ts'

export function seekerRoutes(seeker: SeekerService): Route[] {
  return [
    { method: 'POST', path: '/v1/seeker/challenge', handler: (b) => seeker.challenge(solanaAddress(b.owner)) },
    {
      method: 'POST',
      path: '/v1/seeker/verify',
      handler: (b) => seeker.verify({ owner: solanaAddress(b.owner), nonce: b.nonce, authorization: b.authorization }),
    },
  ]
}
