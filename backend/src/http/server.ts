/**
 * Framework-free HTTP adapter: JSON in, JSON out, a route table, rate limits and one error policy.
 * It knows nothing about PAYWISE; routes are injected (open for extension, closed for modification).
 */
import { randomUUID } from 'node:crypto'
import http, { type IncomingMessage } from 'node:http'
import { AppError, ensure, HttpStatus } from '../domain/errors.ts'
import { isRecord } from '../domain/validation.ts'
import { clientAddress, FixedWindowLimiter } from './rateLimit.ts'

export type JsonBody = Record<string, unknown>
export type RouteHandler = (body: JsonBody) => unknown
/** A route may set its own HTTP status (e.g. a 503 health check) by returning this. */
export class Reply {
  readonly status: number
  readonly body: unknown
  constructor(status: number, body: unknown) {
    this.status = status
    this.body = body
  }
}
export interface Route {
  method: 'GET' | 'POST'
  path: string
  handler: RouteHandler
  /** Exempt from the whole-service budget (health checks). */
  unmetered?: boolean
}

export interface HttpServerOptions {
  routes: Route[]
  perClientRequestsPerMinute: number
  serviceRequestsPerMinute: number
  trustProxyHops: number
  maxBodyBytes?: number
  log?: (event: Record<string, unknown>) => void
}

/** JSON-only API: no page may frame it, run scripts from it, or cache its answers. */
const SECURITY_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cross-origin-resource-policy': 'same-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
} as const

/** Accept a caller's request id only if it is short and plain, so it cannot inject into logs or headers. */
const REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/

async function readJson(req: IncomingMessage, maxBytes: number): Promise<JsonBody> {
  if (req.method === 'GET') return {}
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    ensure(size <= maxBytes, 'SIZE', 'Request too large', HttpStatus.PayloadTooLarge)
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString()
  let parsed: unknown
  try {
    parsed = text ? JSON.parse(text) : {}
  } catch {
    throw new AppError('INVALID_JSON', 'Invalid JSON')
  }
  ensure(isRecord(parsed), 'BODY', 'Expected JSON object')
  return parsed
}

function toErrorResponse(error: unknown, log: HttpServerOptions['log'], requestId: string) {
  if (error instanceof AppError) return { status: error.status, body: { code: error.code, message: error.message } }
  log?.({ level: 'error', msg: 'unhandled', requestId, error: error instanceof Error ? error.stack : String(error) })
  // The request id lets support find the server log for this failure without exposing any detail to the client.
  return { status: 500, body: { code: 'INTERNAL', message: 'Unexpected error', requestId } }
}

export function createHttpServer({
  routes,
  perClientRequestsPerMinute,
  serviceRequestsPerMinute,
  trustProxyHops,
  maxBodyBytes = 20_000,
  log,
}: HttpServerOptions): http.Server {
  const table = new Map(routes.map((r) => [`${r.method} ${r.path}`, r]))
  const methodsByPath = new Map<string, string[]>()
  for (const r of routes) methodsByPath.set(r.path, [...(methodsByPath.get(r.path) ?? []), r.method])
  const perClient = new FixedWindowLimiter(perClientRequestsPerMinute)
  const service = new FixedWindowLimiter(serviceRequestsPerMinute)

  const server = http.createServer(async (req, res) => {
    const started = performance.now()
    const incoming = req.headers['x-request-id']
    const requestId = typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID()
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value)
    res.setHeader('x-request-id', requestId)
    let path = '?'
    try {
      path = new URL(req.url ?? '/', 'http://localhost').pathname
      ensure(perClient.take(clientAddress(req, trustProxyHops)), 'RATE', 'Too many requests', HttpStatus.TooManyRequests)
      const route = table.get(`${req.method} ${path}`)
      if (!route) {
        const allowed = methodsByPath.get(path)
        if (allowed) res.setHeader('allow', allowed.join(', '))
        throw allowed
          ? new AppError('METHOD', 'Method not allowed', HttpStatus.MethodNotAllowed)
          : new AppError('ROUTE', 'Unknown route', HttpStatus.NotFound)
      }
      if (!route.unmetered)
        ensure(service.take('*'), 'RATE', 'Service request budget exhausted', HttpStatus.TooManyRequests)
      const result = await route.handler(await readJson(req, maxBodyBytes))
      if (result instanceof Reply) {
        res.statusCode = result.status
        res.end(JSON.stringify(result.body))
      } else res.end(JSON.stringify(result))
    } catch (error) {
      const { status, body } = toErrorResponse(error, log, requestId)
      res.statusCode = status
      // The rest of an oversized upload was never read; reusing this connection would desync the next request.
      if (status === HttpStatus.PayloadTooLarge) res.setHeader('connection', 'close')
      res.end(JSON.stringify(body))
    } finally {
      // Access log: method, path and outcome only. Bodies, headers and client addresses are never logged.
      if (path !== '/health')
        log?.({
          level: res.statusCode >= 500 ? 'error' : 'info',
          msg: 'request',
          requestId,
          method: req.method,
          path,
          status: res.statusCode,
          ms: Math.round(performance.now() - started),
        })
    }
  })
  server.requestTimeout = 25_000
  server.headersTimeout = 10_000
  return server
}
