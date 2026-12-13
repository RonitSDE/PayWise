/**
 * Every outbound call (CoinGecko, Jupiter, Solana RPC, Seeker lookup) shares one budget, one concurrency cap and
 * one timeout policy, so a burst of users cannot exhaust a paid API plan or pile up hanging requests.
 */
import { AppError, ensure, HttpStatus } from '../domain/errors.ts'

export type Fetcher = (url: string, init?: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>

export interface UpstreamOptions {
  fetcher?: Fetcher
  requestsPerMinute: number
  maxConcurrent?: number
  timeoutMs?: number
  clock?: () => number
}

export interface UpstreamClient {
  /** Fetches JSON within budget; any failure becomes a 502 AppError without upstream details. */
  json<T = unknown>(url: string, init?: RequestInit): Promise<T>
  /** Runs custom upstream work (e.g. an SDK call) under the same budget and concurrency cap. */
  guarded<T>(cost: number, work: (signal: AbortSignal) => Promise<T>, failure: string, timeoutMs?: number): Promise<T>
}

const WINDOW_MS = 60_000

export function createUpstreamClient({
  fetcher = fetch,
  requestsPerMinute,
  maxConcurrent = 12,
  timeoutMs = 12_000,
  clock = Date.now,
}: UpstreamOptions): UpstreamClient {
  let windowStart = 0
  let used = 0
  let active = 0

  function admit(cost: number) {
    if (clock() - windowStart >= WINDOW_MS) {
      windowStart = clock()
      used = 0
    }
    used += cost
    ensure(used <= requestsPerMinute, 'UPSTREAM_BUDGET', 'Provider budget exhausted; retry shortly', 429)
    ensure(active < maxConcurrent, 'UPSTREAM_BUSY', 'Service busy; retry shortly', HttpStatus.Unavailable)
  }

  async function guarded<T>(
    cost: number,
    work: (signal: AbortSignal) => Promise<T>,
    failure: string,
    timeout = timeoutMs,
  ): Promise<T> {
    admit(cost)
    active++
    try {
      return await work(AbortSignal.timeout(timeout))
    } catch (error) {
      if (error instanceof AppError) throw error
      throw new AppError('UPSTREAM', failure, HttpStatus.BadGateway)
    } finally {
      active--
    }
  }

  return {
    guarded,
    json: <T>(url: string, init: RequestInit = {}) =>
      guarded(
        1,
        async (signal) => {
          const response = await fetcher(url, { ...init, signal, redirect: 'error' })
          if (!response.ok)
            throw new AppError('UPSTREAM', `Provider unavailable (${response.status})`, HttpStatus.BadGateway)
          return (await response.json()) as T
        },
        'Provider request failed',
      ),
  }
}
