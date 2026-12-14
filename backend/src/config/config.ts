/**
 * Typed, validated configuration. Read once at startup; a bad value stops the process instead of misbehaving later.
 * Secrets stay here and in the provider clients: they are never part of a response.
 */
import { SOLANA_NETWORKS, type SolanaNetwork } from '../../../shared/constants.ts'
import { AppError } from '../domain/errors.ts'

export interface AppConfig {
  port: number
  coingeckoApiKey: string | undefined
  jupiterApiKey: string | undefined
  /** Network that settles payments. devnet is for testing only: Jupiter conversion runs on mainnet only. */
  solanaNetwork: SolanaNetwork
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
  /** Android app linked to this domain in /.well-known/assetlinks.json, so wallets can verify the app's identity. */
  androidPackage: string
  /** SHA-256 fingerprints of the release signing certificate (public values printed by apksigner). */
  androidCertSha256: string[]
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

/** The PAYWISE release key. Public: it is printed in every signed APK. */
const RELEASE_CERT_SHA256 = '87cb5f0099e13509b6932bbd74fa7699dcf624937d3af7b2471a4ef6718d6fa0'

/** Accepts hex with or without colons and returns the colon-separated upper-case form Digital Asset Links uses. */
function fingerprints(raw: string | undefined): string[] {
  return (optional(raw) ?? RELEASE_CERT_SHA256).split(',').map((value) => {
    const hex = value.trim().replace(/:/g, '').toUpperCase()
    if (!/^[0-9A-F]{64}$/.test(hex)) throw new AppError('CONFIG', 'ANDROID_CERT_SHA256 must be SHA-256 hex', 500)
    return hex.match(/../g)!.join(':')
  })
}

function network(env: Env): SolanaNetwork {
  const value = optional(env.SOLANA_NETWORK) ?? 'mainnet-beta'
  if (!(SOLANA_NETWORKS as readonly string[]).includes(value))
    throw new AppError('CONFIG', `SOLANA_NETWORK must be one of ${SOLANA_NETWORKS.join(', ')}`, 500)
  return value as SolanaNetwork
}

const DEFAULT_RPC: Record<SolanaNetwork, string> = {
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
}

export function loadConfig(env: Env = process.env): AppConfig {
  const solanaNetwork = network(env)
  return {
    port: integer(env, 'PORT', 8787, { min: 0 }),
    coingeckoApiKey: optional(env.COINGECKO_API_KEY),
    jupiterApiKey: optional(env.JUPITER_API_KEY),
    solanaNetwork,
    solanaRpcUrl: optional(env.SOLANA_RPC_URL) ?? DEFAULT_RPC[solanaNetwork],
    dbUrl: optional(env.DB_URL),
    dbPath: optional(env.DB_PATH) ?? 'paywise.sqlite',
    apiRequestsPerMinute: integer(env, 'API_REQUESTS_PER_MINUTE', 600),
    perClientRequestsPerMinute: integer(env, 'API_REQUESTS_PER_IP_PER_MINUTE', 60),
    upstreamRequestsPerMinute: integer(env, 'UPSTREAM_REQUESTS_PER_MINUTE', 240),
    trustProxyHops: integer(env, 'TRUST_PROXY_HOPS', 0, { min: 0 }),
    androidPackage: optional(env.ANDROID_PACKAGE) ?? 'app.paywise.mobile',
    androidCertSha256: fingerprints(env.ANDROID_CERT_SHA256),
  }
}
