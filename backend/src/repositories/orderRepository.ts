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
  /**
   * Block height after which the transaction can no longer land: Jupiter's value, or a conservative bound taken
   * when the order was issued. Absent on orders created before v0.7.1 (those are never auto-closed).
   */
  lastValidBlockHeight?: number | undefined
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

  async create(id: string, data: OrderData): Promise<void> {
    await this.#db.query("INSERT INTO orders(id, data, state, signature) VALUES(?, ?, 'ready', NULL)", [
      id,
      JSON.stringify(data),
    ])
  }

  async find(id: string): Promise<OrderRecord | undefined> {
    const { rows } = await this.#db.query<OrderRow>('SELECT id, data, state, signature FROM orders WHERE id = ?', [id])
    const row = rows[0]
    return row && { ...row, data: JSON.parse(row.data) as OrderData }
  }

  async findIdBySignature(signature: string): Promise<string | undefined> {
    const { rows } = await this.#db.query<{ id: string }>('SELECT id FROM orders WHERE signature = ?', [signature])
    return rows[0]?.id
  }

  /** Claims the right to submit. Returns false when another request got there first. */
  async beginSubmission(id: string, knownSignature: string | null): Promise<boolean> {
    const { changes } = await this.#db.query(
      "UPDATE orders SET state = 'submitting', signature = ? WHERE id = ? AND state = 'ready'",
      [knownSignature, id],
    )
    return changes === 1
  }

  async markSubmitted(id: string, signature: string): Promise<void> {
    await this.#db.query("UPDATE orders SET state = 'submitted', signature = ? WHERE id = ? AND state = 'submitting'", [
      signature,
      id,
    ])
  }

  async markUncertain(id: string): Promise<void> {
    await this.#db.query("UPDATE orders SET state = 'uncertain' WHERE id = ? AND state = 'submitting'", [id])
  }

  async expireIfReady(id: string): Promise<void> {
    await this.#db.query("UPDATE orders SET state = 'expired' WHERE id = ? AND state = 'ready'", [id])
  }

  async failIfInFlight(id: string): Promise<void> {
    const placeholders = IN_FLIGHT.map(() => '?').join(', ')
    await this.#db.query(`UPDATE orders SET state = 'failed' WHERE id = ? AND state IN (${placeholders})`, [
      id,
      ...IN_FLIGHT,
    ])
  }

  /** Records the signature of an in-flight order's transaction once it is found on chain. */
  async attachSignature(id: string, signature: string): Promise<boolean> {
    const placeholders = IN_FLIGHT.map(() => '?').join(', ')
    const { changes } = await this.#db.query(
      `UPDATE orders SET state = 'submitted', signature = ? WHERE id = ? AND signature IS NULL AND state IN (${placeholders})`,
      [signature, id, ...IN_FLIGHT],
    )
    return changes === 1
  }

  /** Closes an in-flight order whose transaction is proven unable to land. */
  async expireIfInFlight(id: string): Promise<void> {
    const placeholders = IN_FLIGHT.map(() => '?').join(', ')
    await this.#db.query(`UPDATE orders SET state = 'expired' WHERE id = ? AND state IN (${placeholders})`, [
      id,
      ...IN_FLIGHT,
    ])
  }

  async markFinalized(id: string, signature: string): Promise<void> {
    await this.#db.query("UPDATE orders SET state = 'finalized', signature = ? WHERE id = ?", [signature, id])
  }

  static isInFlight(state: OrderState): boolean {
    return IN_FLIGHT.includes(state)
  }
}
