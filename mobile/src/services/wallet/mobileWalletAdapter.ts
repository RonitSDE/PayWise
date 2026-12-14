/** Mobile Wallet Adapter: works with any installed Solana wallet (Phantom, Solflare, Fake Wallet, ...). */
import { PublicKey } from '@solana/web3.js'
import { transact, type Web3MobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js'
import { env } from '../../config/env'
import { fromBase64, toBase64 } from './bytes'
import type { WalletSigner } from './types'

/** Wallets such as Phantom show the dapp's name and domain in the connect prompt; without a uri some never show it. */
const IDENTITY = { name: 'PayWise', uri: env.dappUrl || env.apiUrl || undefined }
const CHAIN = 'solana:mainnet'

/** Authorizes the session and, when `expected` is given, refuses to continue if the wallet switched accounts. */
async function authorize(wallet: Web3MobileWallet, expected?: string): Promise<PublicKey> {
  const auth = await wallet.authorize({ chain: CHAIN, identity: IDENTITY })
  const account = auth.accounts[0]
  if (!account) throw new Error("Your wallet didn't share an account. Try again.")
  const publicKey = new PublicKey(fromBase64(account.address))
  if (expected && publicKey.toBase58() !== expected)
    throw new Error('Your wallet account changed. Reconnect and try again.')
  return publicKey
}

export async function connectWithMobileWalletAdapter(): Promise<string> {
  return await transact(async (wallet) => (await authorize(wallet)).toBase58())
}

export const mobileWalletAdapterSigner: WalletSigner = {
  // transact() is typed as Promise<ReturnType<callback>>; awaiting flattens the nested promise.
  signTransaction: async (owner, tx) =>
    await transact(async (wallet) => {
      await authorize(wallet, owner)
      const [signed] = await wallet.signTransactions({ transactions: [tx] })
      if (!signed) throw new Error("Your wallet didn't sign. Try again.")
      return signed
    }),

  signMessage: async (owner, payload) =>
    await transact(async (wallet) => {
      const publicKey = await authorize(wallet, owner)
      const [signed] = await wallet.signMessages({ addresses: [toBase64(publicKey.toBytes())], payloads: [payload] })
      if (!signed) throw new Error("Your wallet didn't sign. Try again.")
      return signed
    }),
}
