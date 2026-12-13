/**
 * Request rate limiting.
 *
 * v0.6 keyed limits on the TCP socket address. Behind a hosting proxy (Render, Fly, Railway, Cloud Run) every
 * request arrives from the proxy, so all users shared one 60/min bucket. The client address now comes from
 * X-Forwarded-For when — and only when — TRUST_PROXY_HOPS says how many proxies to trust, so a client cannot
 * spoof it by sending its own header.
 */
import type { IncomingMessage } from 'node:http'

const WINDOW_MS = 60_000

/** Fixed-window counter per key, with a bounded number of tracked keys. */
export class FixedWindowLimiter {
  readonly #limit: number
  readonly #maxKeys: number
  readonly #clock: () => number
  readonly #windows = new Map<string, { start: number; count: number }>()

  constructor(limit: number, { maxKeys = 10_000, clock = Date.now }: { maxKeys?: number; clock?: () => number } = {}) {
    this.#limit = limit
    this.#maxKeys = maxKeys
    this.#clock = clock
  }

  /** Counts one request for `key`; false when the key is over its limit for the current window. */
  take(key: string): boolean {
    const now = this.#clock()
    let window = this.#windows.get(key)
    if (!window || now - window.start >= WINDOW_MS) {
      if (!window && this.#windows.size >= this.#maxKeys) this.#evictExpired(now)
      window = { start: now, count: 0 }
      this.#windows.set(key, window)
    }
    window.count++
    return window.count <= this.#limit
  }

  #evictExpired(now: number) {
    for (const [key, w] of this.#windows) if (now - w.start >= WINDOW_MS) this.#windows.delete(key)
    // Still full of live windows: start over rather than grow without bound.
    if (this.#windows.size >= this.#maxKeys) this.#windows.clear()
  }
}

/**
 * The client's address. With `trustedHops` proxies in front, the last `trustedHops` entries of X-Forwarded-For
 * were appended by our own proxies; the entry just before them is the client as seen by the outermost proxy.
 */
export function clientAddress(req: IncomingMessage, trustedHops: number): string {
  const socket = req.socket.remoteAddress ?? 'unknown'
  if (trustedHops <= 0) return socket
  const header = req.headers['x-forwarded-for']
  const chain = (Array.isArray(header) ? header.join(',') : header ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  // The socket peer is the nearest proxy; X-Forwarded-For holds everything before it.
  const index = chain.length - trustedHops
  return index >= 0 ? chain[index]! : (chain[0] ?? socket)
}
