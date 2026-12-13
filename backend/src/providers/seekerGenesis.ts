/**
 * Seeker Genesis Token lookup through Solana Mobile's official package.
 * The SDK is imported lazily so the rest of the API runs (and tests) without loading it.
 */
import { fail, HttpStatus } from '../domain/errors.ts'
import { SingleFlight, TtlCache } from './cache.ts'
import type { SeekerProvider } from './types.ts'
import type { UpstreamClient } from './upstream.ts'

type SeekerToken = { mint: string; memberNumber: string }

/** getTokenAccountsByOwner + getMultipleAccounts at minimum. */
const LOOKUP_COST = 2
const LOOKUP_TIMEOUT_MS = 15_000

async function lookup(rpcUrl: string, owner: string, abortSignal: AbortSignal): Promise<SeekerToken[]> {
  const [{ getSeekerGenesisTokens }, kit] = await Promise.all([
    import('@solana-mobile/skr-genesis-token'),
    import('@solana/kit'),
  ])
  const tokens = await getSeekerGenesisTokens(kit.createSolanaRpc(rpcUrl), kit.address(owner), {
    commitment: 'finalized',
    abortSignal,
  })
  return tokens.map((t) => ({ mint: String(t.mint), memberNumber: t.memberNumber.toString() }))
}

export function createSeekerGenesisClient(rpcUrl: string, upstream: UpstreamClient): SeekerProvider {
  const cache = new TtlCache<string, SeekerToken[]>(10 * 60_000, 1000)
  const flight = new SingleFlight<string, SeekerToken[]>(4)

  return {
    async seekerTokens(owner) {
      const cached = cache.get(owner)
      if (cached) return cached
      return flight.run(
        owner,
        async () => {
          const tokens = await upstream.guarded(
            LOOKUP_COST,
            (signal) => lookup(rpcUrl, owner, signal),
            'Seeker Genesis Token lookup failed',
            LOOKUP_TIMEOUT_MS,
          )
          cache.set(owner, tokens)
          return tokens
        },
        () => fail('UPSTREAM_BUSY', 'Service busy; retry shortly', HttpStatus.Unavailable),
      )
    },
  }
}
