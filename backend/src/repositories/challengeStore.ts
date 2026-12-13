/**
 * One-time, expiring challenges (nonces). In memory: correct for a single instance. To run several instances,
 * move this behind the same interface onto shared storage (SQLite on a shared volume, Redis).
 */
import { randomUUID } from 'node:crypto'

export interface Challenge {
  nonce: string
  owner: string
  expires: number
}

export class ChallengeStore {
  readonly #challenges = new Map<string, Challenge>()
  readonly #ttlMs: number
  readonly #capacity: number
  readonly #clock: () => number

  constructor({ ttlMs, capacity, clock = Date.now }: { ttlMs: number; capacity: number; clock?: () => number }) {
    this.#ttlMs = ttlMs
    this.#capacity = capacity
    this.#clock = clock
  }

  /** Issues a challenge, or returns undefined when the store is full of live challenges. */
  issue(owner: string): Challenge | undefined {
    this.#sweep()
    if (this.#challenges.size >= this.#capacity) return undefined
    const challenge = { nonce: randomUUID(), owner, expires: this.#clock() + this.#ttlMs }
    this.#challenges.set(challenge.nonce, challenge)
    return challenge
  }

  /** Removes and returns a live challenge for `owner`. A nonce can be consumed at most once. */
  consume(nonce: string, owner: string): Challenge | undefined {
    const challenge = this.#challenges.get(nonce)
    if (!challenge || challenge.owner !== owner || challenge.expires < this.#clock()) return undefined
    this.#challenges.delete(nonce)
    return challenge
  }

  #sweep() {
    const now = this.#clock()
    for (const [nonce, c] of this.#challenges) if (c.expires < now) this.#challenges.delete(nonce)
  }
}
