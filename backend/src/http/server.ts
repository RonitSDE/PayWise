/**
 * Framework-free HTTP adapter: JSON in, JSON out, a route table, rate limits and one error policy.
 * It knows nothing about PAYWISE; routes are injected (open for extension, closed for modification).
 */
import http, { type IncomingMessage } from 'node:http'
import { AppError, ensure, HttpStatus } from '../domain/errors.ts'
import { isRecord } from '../domain/validation.ts'
import { clientAddress, FixedWindowLimiter } from './rateLimit.ts'

export type JsonBody = Record<string, unknown>
export type RouteHandler = (body: JsonBody) => unknown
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

const SECURITY_HEADERS = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
} as const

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

function toErrorResponse(error: unknown, log: HttpServerOptions['log']) {
  if (error instanceof AppError) return { status: error.status, body: { code: error.code, message: error.message } }
  log?.({ level: 'error', msg: 'unhandled', error: error instanceof Error ? error.stack : String(error) })
  return { status: 500, body: { code: 'INTERNAL', message: 'Unexpected error' } }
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
  const perClient = new FixedWindowLimiter(perClientRequestsPerMinute)
  const service = new FixedWindowLimiter(serviceRequestsPerMinute)

  const server = http.createServer(async (req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value)
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname
      ensure(perClient.take(clientAddress(req, trustProxyHops)), 'RATE', 'Too many requests', HttpStatus.TooManyRequests)
      const route = table.get(`${req.method} ${path}`)
      ensure(route, 'ROUTE', 'Unknown route', HttpStatus.NotFound)
      if (!route.unmetered)
        ensure(service.take('*'), 'RATE', 'Service request budget exhausted', HttpStatus.TooManyRequests)
      const result = await route.handler(await readJson(req, maxBodyBytes))
      res.end(JSON.stringify(result))
    } catch (error) {
      const { status, body } = toErrorResponse(error, log)
      res.statusCode = status
      res.end(JSON.stringify(body))
    }
  })
  server.requestTimeout = 25_000
  server.headersTimeout = 10_000
  return server
}
