/** Small in-process caching primitives shared by the provider clients. */

/** Time-bounded cache. When full it is cleared rather than tracking LRU order: cheap and bounded. */
export class TtlCache<K, V> {
  readonly #entries = new Map<K, { at: number; value: V }>()
  readonly #ttlMs: number
  readonly #maxSize: number
  readonly #clock: () => number

  constructor(ttlMs: number, maxSize: number, clock: () => number = Date.now) {
    this.#ttlMs = ttlMs
    this.#maxSize = maxSize
    this.#clock = clock
  }

  get(key: K): V | undefined {
    const hit = this.#entries.get(key)
    return hit && this.#clock() - hit.at < this.#ttlMs ? hit.value : undefined
  }

  set(key: K, value: V): void {
    if (this.#entries.size >= this.#maxSize) this.#entries.clear()
    this.#entries.set(key, { at: this.#clock(), value })
  }
}

/**
 * Collapses concurrent calls for the same key into one in-flight promise ("single flight"),
 * and refuses new keys beyond `maxPending` so a burst cannot fan out unbounded upstream work.
 */
export class SingleFlight<K, V> {
  readonly #pending = new Map<K, Promise<V>>()
  readonly #maxPending: number

  constructor(maxPending: number) {
    this.#maxPending = maxPending
  }

  get size(): number {
    return this.#pending.size
  }

  run(key: K, work: () => Promise<V>, onBusy: () => never): Promise<V> {
    const existing = this.#pending.get(key)
    if (existing) return existing
    if (this.#pending.size >= this.#maxPending) onBusy()
    const job = work().finally(() => this.#pending.delete(key))
    this.#pending.set(key, job)
    return job
  }
}
