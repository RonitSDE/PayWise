/**
 * Payday Radar: scans the payer's latest finalized transactions for an exact direct transfer to the recipient.
 * Bounded by design (latest 12 transactions, last 24 hours) and honest about it: `limited` is set whenever the
 * scan could have missed something. Results are cached briefly and concurrent identical scans share one job.
 */
import { settlementMint, type SolanaNetwork } from '../../../shared/constants.ts'
import { verifyIncome } from '../chain/verification.ts'
import { AppError, ensure, fail, HttpStatus } from '../domain/errors.ts'
import { atomicAmount, solanaAddress, signature as validSignature } from '../domain/validation.ts'
import { SingleFlight, TtlCache } from '../providers/cache.ts'
import type { ChainProvider } from '../providers/types.ts'

export interface RadarQuery {
  owner: string
  sender: string
  mint: string
  amount: string
  since: unknown
}

interface Match {
  amount: string
  slot?: number
  blockTime?: number | null
  kind: string
  signature: string
  finality: 'finalized'
}

interface ScanResult {
  matches: Match[]
  checkedAt: number
  scanned: number
  limited: boolean
}

const SCAN_LIMIT = 12
const BATCH_SIZE = 6
const MAX_LOOKBACK_MS = 24 * 60 * 60 * 1000
const CLOCK_SKEW_MS = 60_000
const RESULT_TTL_MS = 30_000
export const RADAR_SCOPE = 'Latest 12 finalized payer transactions; last 24 hours maximum'

export function createRadarService({
  chain,
  isClaimed = async () => false,
  clock = Date.now,
  network = 'mainnet-beta',
}: {
  chain: Pick<ChainProvider, 'signaturesForAddress' | 'transaction'>
  isClaimed?: (signature: string, owner: string, mint: string) => boolean | Promise<boolean>
  clock?: () => number
  network?: SolanaNetwork
}) {
  const cache = new TtlCache<string, ScanResult>(RESULT_TTL_MS, 300, clock)
  const flight = new SingleFlight<string, ScanResult>(8)

  const withinWindow = (blockTime: number | null | undefined, since: number, now: number) =>
    Number.isSafeInteger(blockTime) && blockTime! * 1000 >= since && blockTime! * 1000 <= now + CLOCK_SKEW_MS

  async function scan(q: Required<RadarQuery> & { since: number }, now: number): Promise<ScanResult> {
    const rows = await chain.signaturesForAddress(q.sender, SCAN_LIMIT)
    const candidates = rows.slice(0, SCAN_LIMIT).filter((r) => r && !r.err && withinWindow(r.blockTime, q.since, now))
    let incomplete = false

    const check = async (signature: string): Promise<Match | null> => {
      try {
        validSignature(signature)
        const tx = await chain.transaction(signature)
        if (!tx) {
          incomplete = true
          return null
        }
        if (!withinWindow(tx.blockTime, q.since, now)) return null
        // The query names the offer's mint; on devnet a USDC offer settles in devnet USDC, as in paymentService.
        return { ...verifyIncome(tx, { ...q, mint: settlementMint(network, q.mint) }), signature, finality: 'finalized' }
      } catch (error) {
        // A transfer that does not match is expected; an RPC failure means we might have missed one.
        if (!(error instanceof AppError) || error.status >= 500) incomplete = true
        return null
      }
    }

    const matches: Match[] = []
    for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
      const batch = await Promise.all(candidates.slice(i, i + BATCH_SIZE).map((r) => check(r.signature)))
      matches.push(...batch.filter((m): m is Match => m !== null))
    }
    const result = { matches, checkedAt: clock(), scanned: candidates.length, limited: rows.length >= SCAN_LIMIT || incomplete }
    cache.set(JSON.stringify([q.owner, q.sender, q.mint, q.amount, q.since]), result)
    return result
  }

  async function watch(query: RadarQuery) {
    const now = clock()
    solanaAddress(query.owner)
    solanaAddress(query.sender)
    solanaAddress(query.mint)
    atomicAmount(query.amount)
    ensure(query.owner !== query.sender, 'RADAR', 'Payer and recipient must differ')
    ensure(
      Number.isSafeInteger(query.since) &&
        (query.since as number) >= now - MAX_LOOKBACK_MS &&
        (query.since as number) <= now + CLOCK_SKEW_MS,
      'RADAR',
      'Choose a watch start within the last 24 hours',
    )
    const q = { ...query, since: query.since as number }
    const key = JSON.stringify([q.owner, q.sender, q.mint, q.amount, q.since])
    const result =
      cache.get(key) ??
      (await flight.run(
        key,
        () => scan(q, now),
        () => fail('RADAR_BUSY', 'Radar busy; retry shortly', HttpStatus.Unavailable),
      ))
    const claimed = await Promise.all(result.matches.map((m) => isClaimed(m.signature, q.owner, q.mint)))
    return {
      ...result,
      matches: result.matches.filter((_, i) => !claimed[i]),
      scope: RADAR_SCOPE,
    }
  }

  return { watch }
}

export type RadarService = ReturnType<typeof createRadarService>
