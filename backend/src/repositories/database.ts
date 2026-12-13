/**
 * Storage behind one small async interface.
 *   DB_URL set   → Postgres (Neon in production), through a connection pool.
 *   DB_URL unset → SQLite (Node's built-in driver) at DB_PATH; used by tests and local runs.
 * Queries use `?` placeholders and SQL both engines accept (ON CONFLICT DO NOTHING, not INSERT OR IGNORE).
 * Migrations are numbered and tracked in schema_migrations. Append to MIGRATIONS; never edit one that has shipped.
 */
import type { DatabaseSync as SqliteDatabase } from 'node:sqlite'
import pg from 'pg'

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

export const SCHEMA_VERSION = MIGRATIONS.length

type Param = string | number | null

export interface Database {
  /** Runs one statement. `changes` is the number of rows inserted, updated or deleted. */
  query<T = Record<string, unknown>>(sql: string, params?: readonly Param[]): Promise<{ rows: T[]; changes: number }>
  close(): Promise<void>
}

export function openDatabase({ url, path }: { url?: string | undefined; path: string }): Database {
  return url ? openPostgres(url) : openSqlite(path)
}

const TRACKING = 'CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY)'

function openSqlite(path: string): Database {
  // Loaded only when used, so a Postgres deployment never loads (or warns about) the experimental SQLite module.
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
  const db: SqliteDatabase = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;')
  db.exec(TRACKING)
  const { v } = db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations').get() as { v: number }
  for (let version = v; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[version]!)
      db.prepare('INSERT INTO schema_migrations VALUES(?)').run(version + 1)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return {
    async query<T>(sql: string, params: readonly Param[] = []) {
      const statement = db.prepare(sql)
      if (/^\s*(SELECT|WITH)\b/i.test(sql)) return { rows: statement.all(...params) as T[], changes: 0 }
      return { rows: [], changes: Number(statement.run(...params).changes) }
    },
    async close() {
      db.close()
    },
  }
}

/** `?` → `$1, $2, …` (the SQL here never contains a literal question mark). */
const numbered = (sql: string) => {
  let n = 0
  return sql.replace(/\?/g, () => `$${++n}`)
}

function openPostgres(url: string): Database {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    idleTimeoutMillis: 30_000,
    // Neon can take a few seconds to wake from idle; past that, fail the request instead of hanging it.
    connectionTimeoutMillis: 10_000,
    // A stuck query must not hold a connection forever (server-side limit, then client-side backstop).
    statement_timeout: 10_000,
    query_timeout: 12_000,
  })
  // An idle connection dropped by the server (Neon scales to zero) must not crash the process.
  pool.on('error', (error) => console.error(JSON.stringify({ level: 'error', msg: 'postgres pool error', error: error.message })))

  const ready = (async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(727729)') // one migrator at a time across instances
      await client.query(TRACKING)
      const { rows } = await client.query<{ v: number }>('SELECT COALESCE(MAX(version), 0)::int AS v FROM schema_migrations')
      for (let version = rows[0]!.v; version < MIGRATIONS.length; version++) {
        await client.query(MIGRATIONS[version]!)
        await client.query('INSERT INTO schema_migrations VALUES($1)', [version + 1])
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  })()

  return {
    async query<T>(sql: string, params: readonly Param[] = []) {
      await ready
      const result = await pool.query(numbered(sql), params as Param[])
      return { rows: result.rows as T[], changes: result.rowCount ?? 0 }
    },
    async close() {
      await ready.catch(() => {})
      await pool.end()
    },
  }
}

/** Resolves once migrations have run; rejects (so startup can fail fast) if the database is unreachable. */
export async function checkDatabase(db: Database, timeoutMs = 15_000): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`database did not answer within ${timeoutMs} ms`)), timeoutMs)
  })
  try {
    await Promise.race([db.query('SELECT 1 AS ok'), timeout])
  } finally {
    clearTimeout(timer)
  }
}
