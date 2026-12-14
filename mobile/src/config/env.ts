/**
 * Build-time public configuration (EXPO_PUBLIC_*). Never put a secret here: these values ship inside the APK.
 */
import type { SolanaNetwork } from '../shared/constants'

const trimSlash = (url: string) => url.replace(/\/$/, '')

/** devnet is a test build only; anything else means mainnet. Must match the backend's SOLANA_NETWORK. */
const network: SolanaNetwork = process.env.EXPO_PUBLIC_SOLANA_NETWORK === 'devnet' ? 'devnet' : 'mainnet-beta'
const DEFAULT_RPC: Record<SolanaNetwork, string> = {
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
}

export const env = {
  network,
  isDevnet: network === 'devnet',
  /** PAYWISE backend base URL. Must be https in release builds. */
  apiUrl: trimSlash(process.env.EXPO_PUBLIC_API_URL || ''),
  /** Public Solana RPC used for client-side reads, simulation and sending the reserve transfer. */
  rpcUrl: process.env.EXPO_PUBLIC_SOLANA_RPC_URL || DEFAULT_RPC[network],
  /** Dapp identity URI for Seeker Connect; falls back to the API URL. */
  dappUrl: trimSlash(process.env.EXPO_PUBLIC_DAPP_URL || ''),
  /** Kill switch: set to 0 to hide Seeker Connect and use only Mobile Wallet Adapter. */
  seekerConnectEnabled: process.env.EXPO_PUBLIC_ENABLE_SEEKER_CONNECT !== '0',
} as const

const LOCAL_DEV_URL = /^http:\/\/(10\.0\.2\.2|localhost|127\.0\.0\.1)(:|$)/

/** Release builds require https; development builds may use the emulator/localhost over http. */
export const isApiUrlAllowed = (url: string) => url.startsWith('https://') || (__DEV__ && LOCAL_DEV_URL.test(url))

export const explorerTxUrl = (signature: string) =>
  `https://solscan.io/tx/${signature}${network === 'devnet' ? '?cluster=devnet' : ''}`
