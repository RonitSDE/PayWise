import assert from 'node:assert/strict'
import type { IncomingMessage } from 'node:http'
import test from 'node:test'
import { clientAddress, FixedWindowLimiter } from '../src/http/rateLimit.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, SCHEMA_VERSION } from '../src/repositories/database.ts'
import { encodeBase58, SOL, startApp, USDC } from './helpers.ts'

const request = (socket: string, forwarded?: string) =>
  ({ socket: { remoteAddress: socket }, headers: forwarded ? { 'x-forwarded-for': forwarded } : {} }) as unknown as IncomingMessage

test('client address: socket by default, forwarded client behind trusted proxies, spoofed prefixes ignored', () => {
  assert.equal(clientAddress(request('10.0.0.1', '1.2.3.4'), 0), '10.0.0.1')
  assert.equal(clientAddress(request('10.0.0.1', '1.2.3.4'), 1), '1.2.3.4')
  // Client sent its own X-Forwarded-For: the proxy appends the real address, which is what we use.
  assert.equal(clientAddress(request('10.0.0.1', '6.6.6.6, 1.2.3.4'), 1), '1.2.3.4')
  assert.equal(clientAddress(request('10.0.0.1', '1.2.3.4, 10.0.0.9'), 2), '1.2.3.4')
  assert.equal(clientAddress(request('10.0.0.1'), 1), '10.0.0.1')
})

test('fixed window limiter resets each window and bounds tracked keys', () => {
  let now = 0
  const limiter = new FixedWindowLimiter(2, { maxKeys: 2, clock: () => now })
  assert.deepEqual([limiter.take('a'), limiter.take('a'), limiter.take('a')], [true, true, false])
  now = 60_000
  assert.equal(limiter.take('a'), true)
  for (const key of ['b', 'c', 'd']) assert.equal(limiter.take(key), true)
})

test('per-client limit applies to the forwarded client, not the shared proxy address', async () => {
  const app = await startApp({}, { env: { TRUST_PROXY_HOPS: '1', API_REQUESTS_PER_IP_PER_MINUTE: '2' } })
  const from = async (client: string) =>
    (await fetch(`http://127.0.0.1:${(app.server.address() as { port: number }).port}/health`, { headers: { 'x-forwarded-for': client } })).status
  try {
    assert.deepEqual([await from('1.1.1.1'), await from('1.1.1.1'), await from('1.1.1.1')], [200, 200, 429])
    // Same proxy socket, different user: unaffected (v0.6 would have returned 429 here).
    assert.equal(await from('2.2.2.2'), 200)
  } finally {
    await app.close()
  }
})

test('unexpected errors return a generic 500 without internal details', async () => {
  const app = await startApp({
    market: async () => {
      throw new Error('secret internal detail')
    },
  })
  try {
    const r = await app.post('/v1/assess', { mint: SOL, quantity: '1' })
    assert.equal(r.status, 500)
    assert.equal(r.body.code, 'INTERNAL')
    assert.equal(r.body.message, 'Unexpected error')
    assert.match(r.body.requestId, /^[0-9a-f-]{36}$/)
    assert.doesNotMatch(JSON.stringify(r.body), /secret internal detail/)
    assert.equal((await app.post('/v1/unknown', {})).status, 404)
    assert.equal((await app.post('/v1/plan', [])).status, 400)
  } finally {
    await app.close()
  }
})

test('a reserve transfer cannot be recorded twice under different terms', async () => {
  const owner = SOL
  const reserve = '11111111111111111111111111111111'
  const bal = (who: string, amount: string) => ({ owner: who, mint: USDC, accountIndex: who === owner ? 2 : 3, uiTokenAmount: { amount } })
  let reads = 0
  const app = await startApp({
    transaction: async () => {
      reads++
      return {
        slot: 3,
        transaction: {
          message: {
            accountKeys: [{ pubkey: owner, signer: true }, { pubkey: reserve }, { pubkey: 'src' }, { pubkey: 'dst' }],
            instructions: [
              { program: 'spl-token', parsed: { type: 'transfer', info: { source: 'src', destination: 'dst', authority: owner, amount: '40' } } },
            ],
          },
        },
        meta: { err: null, preTokenBalances: [bal(owner, '100'), bal(reserve, '0')], postTokenBalances: [bal(owner, '60'), bal(reserve, '40')] },
      }
    },
  })
  const body = { owner, reserve, amount: '40', signature: encodeBase58(Buffer.alloc(64, 3)) }
  try {
    assert.equal((await app.post('/v1/reserve/verify', body)).status, 200)
    assert.equal((await app.post('/v1/reserve/verify', body)).status, 200) // exact retry is idempotent
    assert.equal(reads, 1)
    assert.equal((await app.post('/v1/reserve/verify', { ...body, amount: '41' })).status, 409)
  } finally {
    await app.close()
  }
})

test('database migrations are versioned and re-runnable', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'paywise-db-'))
  const path = join(dir, 'db')
  try {
    for (let run = 0; run < 2; run++) {
      const db = openDatabase({ path })
      const { rows: versions } = await db.query<{ v: number }>('SELECT MAX(version) AS v FROM schema_migrations')
      assert.equal(versions[0]!.v, SCHEMA_VERSION)
      const { rows } = await db.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      assert.deepEqual(rows.map((t) => t.name), ['orders', 'payments', 'reserve_transfers', 'schema_migrations'])
      await db.close()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('every response carries security headers and a request id; caller ids are accepted only when safe', async () => {
  const app = await startApp()
  try {
    const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`
    const ok = await fetch(`${base}/health`, { headers: { 'x-request-id': 'trace-123' } })
    assert.equal(ok.status, 200)
    assert.equal(ok.headers.get('x-request-id'), 'trace-123')
    for (const [name, value] of [
      ['x-content-type-options', 'nosniff'],
      ['x-frame-options', 'DENY'],
      ['cache-control', 'no-store'],
      ['referrer-policy', 'no-referrer'],
    ])
      assert.equal(ok.headers.get(name!), value)
    assert.match(ok.headers.get('content-security-policy')!, /default-src 'none'/)
    assert.match(ok.headers.get('strict-transport-security')!, /max-age=\d+/)

    const injected = await fetch(`${base}/health`, { headers: { 'x-request-id': 'a b<script>' } })
    assert.match(injected.headers.get('x-request-id')!, /^[0-9a-f-]{36}$/)
  } finally {
    await app.close()
  }
})

test('a known path with the wrong method is 405 with Allow; an unknown path is 404', async () => {
  const app = await startApp()
  try {
    const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`
    const wrong = await fetch(`${base}/v1/assess`)
    assert.equal(wrong.status, 405)
    assert.equal(wrong.headers.get('allow'), 'POST')
    assert.equal(((await wrong.json()) as { code: string }).code, 'METHOD')
    assert.equal((await fetch(`${base}/v1/nothing`)).status, 404)
  } finally {
    await app.close()
  }
})

test('health reports the database and turns 503 when it cannot answer', async () => {
  const app = await startApp()
  try {
    const healthy = await app.get('/health')
    assert.equal(healthy.status, 200)
    assert.equal(healthy.body.database, 'ok')
  } finally {
    await app.close()
  }
  const broken = {
    query: async () => {
      throw new Error('connection refused')
    },
    close: async () => {},
  }
  const down = await startApp({}, { db: broken })
  try {
    const r = await down.get('/health')
    assert.equal(r.status, 503)
    assert.deepEqual([r.body.ok, r.body.database], [false, 'unavailable'])
    assert.doesNotMatch(JSON.stringify(r.body), /connection refused/)
  } finally {
    await down.close()
  }
})

test('malformed and hostile bodies are rejected before reaching a service', async () => {
  const app = await startApp()
  try {
    const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`
    const send = (body: string) => fetch(`${base}/v1/assess`, { method: 'POST', body })
    assert.equal((await send('{bad')).status, 400)
    assert.equal((await send('[]')).status, 400)
    assert.equal((await send('null')).status, 400)
    const tooLarge = await send('x'.repeat(25_000))
    assert.equal(tooLarge.status, 413)
    assert.equal(tooLarge.headers.get('connection'), 'close')
    assert.equal((await fetch(`${base}/health`)).status, 200) // the next request still works
    const polluted = await send('{"__proto__":{"admin":true},"mint":"x"}')
    assert.equal(polluted.status, 400)
    assert.equal(({} as Record<string, unknown>).admin, undefined)
    for (const owner of ["' OR 1=1--", '../../etc/passwd', '<script>', 'A'.repeat(200)]) {
      const r = await app.post('/v1/wallet', { owner })
      assert.equal(r.status, 400)
      assert.equal(r.body.code, 'ADDRESS')
    }
  } finally {
    await app.close()
  }
})
