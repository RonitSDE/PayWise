/**
 * Typed, validated configuration. Read once at startup; a bad value stops the process instead of misbehaving later.
 * Secrets stay here and in the provider clients: they are never part of a response.
 */
import { AppError } from '../domain/errors.ts'

export interface AppConfig {
  port: number
  coingeckoApiKey: string | undefined
  jupiterApiKey: string | undefined
  solanaRpcUrl: string
  /** Postgres connection string (Neon). When unset, SQLite at dbPath is used. */
  dbUrl: string | undefined
  dbPath: string
  /** Whole-service request budget per minute (protects the upstream API budget). */
  apiRequestsPerMinute: number
  /** Per-client request budget per minute. */
  perClientRequestsPerMinute: number
  /** Upstream (CoinGecko, Jupiter, RPC) request budget per minute. */
  upstreamRequestsPerMinute: number
  /** Reverse proxies in front of the API; 0 means use the socket address. */
  trustProxyHops: number
}

type Env = Record<string, string | undefined>

function integer(env: Env, name: string, fallback: number, { min = 1 } = {}): number {
  const raw = env[name]
  const value = raw === undefined || raw === '' ? fallback : Number(raw)
  if (!Number.isSafeInteger(value) || value < min)
    throw new AppError('CONFIG', `${name} must be an integer >= ${min}`, 500)
  return value
}

const optional = (value: string | undefined) => (value && value.trim() ? value.trim() : undefined)

export function loadConfig(env: Env = process.env): AppConfig {
  return {
    port: integer(env, 'PORT', 8787, { min: 0 }),
    coingeckoApiKey: optional(env.COINGECKO_API_KEY),
    jupiterApiKey: optional(env.JUPITER_API_KEY),
    solanaRpcUrl: optional(env.SOLANA_RPC_URL) ?? 'https://api.mainnet-beta.solana.com',
    dbUrl: optional(env.DB_URL),
    dbPath: optional(env.DB_PATH) ?? 'paywise.sqlite',
    apiRequestsPerMinute: integer(env, 'API_REQUESTS_PER_MINUTE', 600),
    perClientRequestsPerMinute: integer(env, 'API_REQUESTS_PER_IP_PER_MINUTE', 60),
    upstreamRequestsPerMinute: integer(env, 'UPSTREAM_REQUESTS_PER_MINUTE', 240),
    trustProxyHops: integer(env, 'TRUST_PROXY_HOPS', 0, { min: 0 }),
  }
}
