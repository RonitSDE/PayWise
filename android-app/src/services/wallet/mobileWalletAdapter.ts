/** Mobile Wallet Adapter: works with any installed Solana wallet (Phantom, Solflare, Fake Wallet, ...). */
import { PublicKey } from '@solana/web3.js'
import { transact, type Web3MobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js'
import { env } from '../../config/env'
import { deviceSummary, watchAppState } from '../deviceDiagnostics'
import { describeError, logEvent, walletHint } from '../diagnostics'
import { fromBase64, toBase64 } from './bytes'
import type { WalletSigner } from './types'

/** Wallets such as Phantom show the dapp's name and domain in the connect prompt; without a uri some never show it. */
const IDENTITY = { name: 'PayWise', uri: env.dappUrl || env.apiUrl || undefined }
const CHAIN = env.isDevnet ? 'solana:devnet' : 'solana:mainnet'

/** Authorizes the session and, when `expected` is given, refuses to continue if the wallet switched accounts. */
async function authorize(wallet: Web3MobileWallet, expected?: string): Promise<PublicKey> {
  logEvent(`wallet: session open, authorize chain=${CHAIN} uri=${IDENTITY.uri ?? 'none'}`)
  const auth = await wallet.authorize({ chain: CHAIN, identity: IDENTITY })
  logEvent(`wallet: authorized, accounts=${auth.accounts.length} wallet=${auth.wallet_uri_base ?? 'unknown'}`)
  const account = auth.accounts[0]
  if (!account) throw new Error("Your wallet didn't share an account. Try again.")
  const publicKey = new PublicKey(fromBase64(account.address))
  if (expected && publicKey.toBase58() !== expected)
    throw new Error('Your wallet account changed. Reconnect and try again.')
  return publicKey
}

/** Runs one wallet session and records where it failed, with the wallet's raw error. */
async function session<T>(label: string, task: (wallet: Web3MobileWallet) => Promise<T>): Promise<T> {
  watchAppState()
  const started = Date.now()
  const elapsed = () => `${Date.now() - started} ms`
  logEvent(`wallet: ${label}: ${deviceSummary({ network: env.network, chain: CHAIN, identity: IDENTITY.uri ?? 'none' })}`)
  logEvent(`wallet: ${label}: opening wallet app`)
  try {
    const result = await transact(async (wallet) => {
      logEvent(`wallet: ${label}: wallet connected back after ${elapsed()}`)
      return await task(wallet)
    })
    logEvent(`wallet: ${label}: done after ${elapsed()}`)
    return result
  } catch (error) {
    logEvent(`wallet: ${label}: failed after ${elapsed()} ${describeError(error)}`)
    const hint = walletHint(error)
    if (hint) logEvent(`hint: ${hint}`)
    throw error
  }
}

export async function connectWithMobileWalletAdapter(): Promise<string> {
  return await session('connect', async (wallet) => (await authorize(wallet)).toBase58())
}

export const mobileWalletAdapterSigner: WalletSigner = {
  // transact() is typed as Promise<ReturnType<callback>>; awaiting flattens the nested promise.
  signTransaction: async (owner, tx) =>
    await session('sign transaction', async (wallet) => {
      await authorize(wallet, owner)
      const [signed] = await wallet.signTransactions({ transactions: [tx] })
      if (!signed) throw new Error("Your wallet didn't sign. Try again.")
      return signed
    }),

  signMessage: async (owner, payload) =>
    await session('sign message', async (wallet) => {
      const publicKey = await authorize(wallet, owner)
      const [signed] = await wallet.signMessages({ addresses: [toBase64(publicKey.toBytes())], payloads: [payload] })
      if (!signed) throw new Error("Your wallet didn't sign. Try again.")
      return signed
    }),
}
