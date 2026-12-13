/**
 * Records of verified on-chain events, so the same transfer can never be counted twice.
 * Both insert with ON CONFLICT DO NOTHING, then re-read: whichever request inserts first wins, the rest see the winner.
 */
import type { Database } from './database.ts'

export interface PaymentClaim<T> {
  claimHash: string
  result: T
}

export class PaymentClaimRepository<T = unknown> {
  readonly #db: Database

  constructor(db: Database) {
    this.#db = db
  }

  async find(signature: string, owner: string, mint: string): Promise<PaymentClaim<T> | undefined> {
    const { rows } = await this.#db.query<{ claim_hash: string; data: string }>(
      'SELECT claim_hash, data FROM payments WHERE signature = ? AND owner = ? AND mint = ?',
      [signature, owner, mint],
    )
    const row = rows[0]
    return row && { claimHash: row.claim_hash, result: JSON.parse(row.data) as T }
  }

  async isClaimed(signature: string, owner: string, mint: string): Promise<boolean> {
    return (await this.find(signature, owner, mint)) !== undefined
  }

  /** Stores the claim unless one exists, then returns whichever claim is stored. */
  async claim(signature: string, owner: string, mint: string, claimHash: string, result: T): Promise<PaymentClaim<T>> {
    await this.#db.query(
      'INSERT INTO payments(signature, owner, mint, claim_hash, data) VALUES(?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
      [signature, owner, mint, claimHash, JSON.stringify(result)],
    )
    return (await this.find(signature, owner, mint))!
  }
}

export class ReserveTransferRepository<T = unknown> {
  readonly #db: Database

  constructor(db: Database) {
    this.#db = db
  }

  async find(signature: string): Promise<{ terms: string; result: T } | undefined> {
    const { rows } = await this.#db.query<{ terms: string; data: string }>(
      'SELECT terms, data FROM reserve_transfers WHERE signature = ?',
      [signature],
    )
    const row = rows[0]
    return row && { terms: row.terms, result: JSON.parse(row.data) as T }
  }

  async record(signature: string, terms: string, result: T): Promise<{ terms: string; result: T }> {
    await this.#db.query(
      'INSERT INTO reserve_transfers(signature, terms, data) VALUES(?, ?, ?) ON CONFLICT DO NOTHING',
      [signature, terms, JSON.stringify(result)],
    )
    return (await this.find(signature))!
  }
}
