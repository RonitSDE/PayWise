/**
 * Swap orders and their lifecycle. Every transition is a conditional UPDATE (compare-and-set on `state`), so two
 * concurrent requests can never both move an order forward.
 *
 *   ready ──execute──▶ submitting ──▶ submitted ──verify──▶ finalized
 *     │                    └──(ambiguous)──▶ uncertain ──verify──▶ finalized
 *     └──(timeout)──▶ expired          submitted/uncertain/submitting ──(chain error)──▶ failed
 */
import type { Database } from './database.ts'

export type OrderState = 'ready' | 'submitting' | 'submitted' | 'uncertain' | 'expired' | 'failed' | 'finalized'

export interface OrderData {
  owner: string
  mint: string
  amount: string
  minimum: string
  maxSolOverhead?: string | undefined
  transaction: string
  requestId: string
  expires: number
}

export interface OrderRecord {
  id: string
  data: OrderData
  state: OrderState
  signature: string | null
}

interface OrderRow {
  id: string
  data: string
  state: OrderState
  signature: string | null
}

const IN_FLIGHT: readonly OrderState[] = ['submitting', 'submitted', 'uncertain']

export class OrderRepository {
  readonly #db: Database

  constructor(db: Database) {
    this.#db = db
  }

  create(id: string, data: OrderData): void {
    this.#db.prepare("INSERT INTO orders VALUES(?, ?, 'ready', NULL)").run(id, JSON.stringify(data))
  }

  find(id: string): OrderRecord | undefined {
    const row = this.#db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as OrderRow | undefined
    return row && { ...row, data: JSON.parse(row.data) as OrderData }
  }

  findIdBySignature(signature: string): string | undefined {
    const row = this.#db.prepare('SELECT id FROM orders WHERE signature = ?').get(signature) as { id: string } | undefined
    return row?.id
  }

  /** Claims the right to submit. Returns false when another request got there first. */
  beginSubmission(id: string, knownSignature: string | null): boolean {
    return (
      this.#db
        .prepare("UPDATE orders SET state = 'submitting', signature = ? WHERE id = ? AND state = 'ready'")
        .run(knownSignature, id).changes === 1
    )
  }

  markSubmitted(id: string, signature: string): void {
    this.#db
      .prepare("UPDATE orders SET state = 'submitted', signature = ? WHERE id = ? AND state = 'submitting'")
      .run(signature, id)
  }

  markUncertain(id: string): void {
    this.#db.prepare("UPDATE orders SET state = 'uncertain' WHERE id = ? AND state = 'submitting'").run(id)
  }

  expireIfReady(id: string): void {
    this.#db.prepare("UPDATE orders SET state = 'expired' WHERE id = ? AND state = 'ready'").run(id)
  }

  failIfInFlight(id: string): void {
    const placeholders = IN_FLIGHT.map(() => '?').join(', ')
    this.#db
      .prepare(`UPDATE orders SET state = 'failed' WHERE id = ? AND state IN (${placeholders})`)
      .run(id, ...IN_FLIGHT)
  }

  markFinalized(id: string, signature: string): void {
    this.#db.prepare("UPDATE orders SET state = 'finalized', signature = ? WHERE id = ?").run(signature, id)
  }

  static isInFlight(state: OrderState): boolean {
    return IN_FLIGHT.includes(state)
  }
}
