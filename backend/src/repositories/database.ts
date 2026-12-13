/**
 * SQLite (Node's built-in driver) with numbered migrations tracked in PRAGMA user_version.
 * Add a migration by appending to MIGRATIONS; never edit one that has shipped.
 */
import { DatabaseSync } from 'node:sqlite'

const MIGRATIONS: readonly string[] = [
  // 1: v0.6 schema (orders and payment claims).
  `CREATE TABLE IF NOT EXISTS orders(
     id TEXT PRIMARY KEY,
     data TEXT NOT NULL,
     state TEXT NOT NULL,
     signature TEXT UNIQUE
   );
   CREATE TABLE IF NOT EXISTS payments(
     signature TEXT NOT NULL,
     owner TEXT NOT NULL,
     mint TEXT NOT NULL,
     claim_hash TEXT NOT NULL,
     data TEXT NOT NULL,
     PRIMARY KEY(signature, owner, mint)
   );`,
  // 2: reserve transfers are recorded so one transfer cannot be presented as two.
  `CREATE TABLE IF NOT EXISTS reserve_transfers(
     signature TEXT PRIMARY KEY,
     terms TEXT NOT NULL,
     data TEXT NOT NULL
   );`,
]

export type Database = DatabaseSync

export function openDatabase(path: string): Database {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;')
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (let version = current; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[version]!)
      db.exec(`PRAGMA user_version = ${version + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return db
}
