/**
 * Postgres integration tests. Skipped unless TEST_DB_URL is set, e.g.
 *   TEST_DB_URL=postgresql://… npm test
 * Each run works in its own throwaway schema, which is dropped afterwards, so it never touches real data.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import pg from 'pg'
import { PaymentClaimRepository, ReserveTransferRepository } from '../src/repositories/claimRepositories.ts'
import { openDatabase, SCHEMA_VERSION, type Database } from '../src/repositories/database.ts'
import { OrderRepository, type OrderData } from '../src/repositories/orderRepository.ts'

const url = process.env.TEST_DB_URL

async function withSchema(run: (db: Database, schema: string) => Promise<void>) {
  const schema = `paywise_test_${randomUUID().replaceAll('-', '')}`
  const admin = new pg.Client({ connectionString: url })
  await admin.connect()
  await admin.query(`CREATE SCHEMA ${schema}`)
  const scoped = new URL(url!)
  scoped.searchParams.set('options', `-c search_path=${schema}`)
  const db = openDatabase({ url: scoped.toString(), path: '' })
  try {
    await run(db, schema)
  } finally {
    await db.close()
    await admin.query(`DROP SCHEMA ${schema} CASCADE`)
    await admin.end()
  }
}

const order: OrderData = {
  owner: 'o',
  mint: 'm',
  amount: '1',
  minimum: '1',
  transaction: 't',
  requestId: 'r',
  expires: 1,
}

test('postgres: migrations run once and are tracked', { skip: !url && 'TEST_DB_URL not set' }, async () => {
  await withSchema(async (db, schema) => {
    const { rows } = await db.query<{ v: number }>('SELECT MAX(version)::int AS v FROM schema_migrations')
    assert.equal(rows[0]!.v, SCHEMA_VERSION)
    const tables = await db.query<{ t: string }>(
      'SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ? ORDER BY 1',
      [schema],
    )
    assert.deepEqual(
      tables.rows.map((r) => r.t),
      ['orders', 'payments', 'reserve_transfers', 'schema_migrations'],
    )
  })
})

test('postgres: order transitions are compare-and-set', { skip: !url && 'TEST_DB_URL not set' }, async () => {
  await withSchema(async (db) => {
    const orders = new OrderRepository(db)
    await orders.create('a', order)
    const racers = await Promise.all([orders.beginSubmission('a', null), orders.beginSubmission('a', null)])
    assert.deepEqual(racers.sort(), [false, true])
    await orders.markSubmitted('a', 'sig')
    assert.equal(await orders.findIdBySignature('sig'), 'a')
    await orders.failIfInFlight('a')
    assert.equal((await orders.find('a'))!.state, 'failed')
    assert.equal(await orders.find('missing'), undefined)
  })
})

test('postgres: concurrent claims keep exactly one winner', { skip: !url && 'TEST_DB_URL not set' }, async () => {
  await withSchema(async (db) => {
    const claims = new PaymentClaimRepository<{ n: number }>(db)
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, n) => claims.claim('sig', 'owner', 'mint', `hash${n}`, { n })),
    )
    assert.equal(new Set(results.map((r) => r.claimHash)).size, 1)
    assert.equal(await claims.isClaimed('sig', 'owner', 'mint'), true)

    const transfers = new ReserveTransferRepository<string>(db)
    await transfers.record('t', 'terms-1', 'first')
    assert.deepEqual(await transfers.record('t', 'terms-2', 'second'), { terms: 'terms-1', result: 'first' })
  })
})

test('postgres: recovery transitions only touch in-flight orders and never overwrite a signature', { skip: !url && 'TEST_DB_URL not set' }, async () => {
  await withSchema(async (db) => {
    const orders = new OrderRepository(db)
    const id = randomUUID()
    await orders.create(id, { ...order, lastValidBlockHeight: 1000 })
    assert.equal((await orders.find(id))?.data.lastValidBlockHeight, 1000)
    assert.equal(await orders.attachSignature(id, 'too-early'), false) // still `ready`
    assert.equal(await orders.beginSubmission(id, null), true)
    assert.equal(await orders.attachSignature(id, 'landed'), true)
    assert.equal(await orders.attachSignature(id, 'other'), false) // a signature is never overwritten
    assert.deepEqual(
      { state: (await orders.find(id))?.state, signature: (await orders.find(id))?.signature },
      { state: 'submitted', signature: 'landed' },
    )
    await orders.expireIfInFlight(id)
    assert.equal((await orders.find(id))?.state, 'expired')
    await orders.markFinalized(id, 'landed')
    const done = randomUUID()
    await orders.create(done, order)
    await orders.markFinalized(done, 'final')
    await orders.expireIfInFlight(done)
    assert.equal((await orders.find(done))?.state, 'finalized') // finished orders are never expired
  })
})
