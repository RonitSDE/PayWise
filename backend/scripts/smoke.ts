/**
 * Post-deploy smoke and security check against a running API. Read-only: it never signs, pays or writes data.
 *   npm run smoke -- https://your-api.example.com
 * Exits non-zero if any check fails, so it can gate a deploy.
 */
const base = (process.argv[2] ?? process.env.SMOKE_URL ?? '').replace(/\/$/, '')
if (!/^https?:\/\//.test(base)) {
  console.error('Usage: npm run smoke -- https://your-api.example.com')
  process.exit(2)
}

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const SOL = 'So11111111111111111111111111111111111111112'

interface Check {
  name: string
  method?: 'GET' | 'POST' | 'DELETE'
  path: string
  body?: string
  status: number
  code?: string
  headers?: Record<string, RegExp>
}

const json = (value: unknown) => JSON.stringify(value)
const checks: Check[] = [
  {
    name: 'health is up with the database connected',
    path: '/health',
    status: 200,
    headers: {
      'x-content-type-options': /^nosniff$/,
      'x-frame-options': /^DENY$/,
      'content-security-policy': /default-src 'none'/,
      'strict-transport-security': /max-age=\d+/,
      'cache-control': /no-store/,
      'x-request-id': /.+/,
    },
  },
  { name: 'unknown route is 404', path: '/nope', status: 404, code: 'ROUTE' },
  { name: 'wrong method is 405', method: 'DELETE', path: '/health', status: 405, code: 'METHOD' },
  { name: 'invalid JSON is 400', method: 'POST', path: '/v1/assess', body: '{bad', status: 400, code: 'INVALID_JSON' },
  { name: 'non-object body is 400', method: 'POST', path: '/v1/assess', body: '[]', status: 400, code: 'BODY' },
  { name: 'oversized body is 413', method: 'POST', path: '/v1/assess', body: 'a'.repeat(50_000), status: 413, code: 'SIZE' },
  {
    name: 'injection-shaped address is rejected',
    method: 'POST',
    path: '/v1/wallet',
    body: json({ owner: "' OR 1=1--" }),
    status: 400,
    code: 'ADDRESS',
  },
  {
    name: 'forged wallet signature is 403',
    method: 'POST',
    path: '/v1/reserve/proof',
    body: json({ owner: SOL, reserve: USDC, at: Date.now(), authorization: '1'.repeat(64) }),
    status: 403,
    code: 'RESERVE_PROOF',
  },
  {
    name: 'unknown order is 404',
    method: 'POST',
    path: '/v1/order/status',
    body: json({ id: '00000000-0000-0000-0000-000000000000' }),
    status: 404,
    code: 'ORDER',
  },
  {
    name: 'live price check works (CoinGecko + Jupiter)',
    method: 'POST',
    path: '/v1/assess',
    body: json({ mint: USDC, quantity: '10' }),
    status: 200,
  },
]

let failed = 0
for (const check of checks) {
  const problems: string[] = []
  try {
    const res = await fetch(base + check.path, {
      method: check.method ?? 'GET',
      headers: check.body ? { 'content-type': 'application/json' } : {},
      body: check.body,
      signal: AbortSignal.timeout(60_000), // a free-tier service may be waking up
    })
    const text = await res.text()
    if (res.status !== check.status) problems.push(`status ${res.status}, expected ${check.status}`)
    if (check.code && !text.includes(`"code":"${check.code}"`)) problems.push(`expected code ${check.code}`)
    for (const [name, pattern] of Object.entries(check.headers ?? {}))
      if (!pattern.test(res.headers.get(name) ?? '')) problems.push(`header ${name} missing or wrong`)
    if (/at .*\.ts:\d+|stack|ECONNREFUSED|password/i.test(text)) problems.push('response leaks internal details')
  } catch (error) {
    problems.push((error as Error).message)
  }
  failed += problems.length ? 1 : 0
  console.log(`${problems.length ? 'FAIL' : 'ok  '}  ${check.name}${problems.length ? ` (${problems.join('; ')})` : ''}`)
}

console.log(`\n${checks.length - failed}/${checks.length} checks passed against ${base}`)
process.exit(failed ? 1 : 0)
