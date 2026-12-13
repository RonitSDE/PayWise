/**
 * Records of verified on-chain events, so the same transfer can never be counted twice.
 * Both use INSERT OR IGNORE + re-read: whichever request inserts first wins, the rest see the winner.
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

  find(signature: string, owner: string, mint: string): PaymentClaim<T> | undefined {
    const row = this.#db
      .prepare('SELECT claim_hash, data FROM payments WHERE signature = ? AND owner = ? AND mint = ?')
      .get(signature, owner, mint) as { claim_hash: string; data: string } | undefined
    return row && { claimHash: row.claim_hash, result: JSON.parse(row.data) as T }
  }

  isClaimed(signature: string, owner: string, mint: string): boolean {
    return this.find(signature, owner, mint) !== undefined
  }

  /** Stores the claim unless one exists, then returns whichever claim is stored. */
  claim(signature: string, owner: string, mint: string, claimHash: string, result: T): PaymentClaim<T> {
    this.#db
      .prepare('INSERT OR IGNORE INTO payments VALUES(?, ?, ?, ?, ?)')
      .run(signature, owner, mint, claimHash, JSON.stringify(result))
    return this.find(signature, owner, mint)!
  }
}

export class ReserveTransferRepository<T = unknown> {
  readonly #db: Database

  constructor(db: Database) {
    this.#db = db
  }

  find(signature: string): { terms: string; result: T } | undefined {
    const row = this.#db.prepare('SELECT terms, data FROM reserve_transfers WHERE signature = ?').get(signature) as
      | { terms: string; data: string }
      | undefined
    return row && { terms: row.terms, result: JSON.parse(row.data) as T }
  }

  record(signature: string, terms: string, result: T): { terms: string; result: T } {
    this.#db
      .prepare('INSERT OR IGNORE INTO reserve_transfers VALUES(?, ?, ?)')
      .run(signature, terms, JSON.stringify(result))
    return this.find(signature)!
  }
}
