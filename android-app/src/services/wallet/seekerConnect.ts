/**
 * Seeker Connect: an optional, Android-only native module. Mobile Wallet Adapter stays the default for every other
 * wallet, so a missing module or an unavailable certified wallet never blocks the app.
 */
import { Platform } from 'react-native'
import { VersionedTransaction } from '@solana/web3.js'
import type * as SeekerSdk from '@solana-mobile/seeker-connect-react-native'
import { env } from '../../config/env'
import type { WalletSigner } from './types'

type Sdk = typeof SeekerSdk

function loadSdk(): Sdk | null {
  if (Platform.OS !== 'android') return null
  try {
    return require('@solana-mobile/seeker-connect-react-native') as Sdk
  } catch {
    return null
  }
}

const sdk = loadSdk()

/** The native "Connect with Seeker" button, when this build includes the module. */
export const SeekerConnectButton = sdk?.SeekerConnectButton ?? null

/** Device badge only. The docs warn this check is spoofable, so it never gates a feature. */
export const isSeekerDevice = () => Platform.OS === 'android' && Platform.constants.Model === 'Seeker'

/** Seeker Connect needs an https dapp URI: EXPO_PUBLIC_DAPP_URL, else the public https backend URL. */
const identityUri = () => {
  const uri = env.dappUrl || env.apiUrl
  return /^https:\/\//.test(uri) ? uri : ''
}

let configured = false
/** The address connected through Seeker Connect in this session, or ''. */
let activeAddress = ''

function requireSdk(): Sdk {
  if (!sdk) throw new Error('Seeker Connect is not available in this build.')
  return sdk
}

async function configure(): Promise<Sdk> {
  const seeker = requireSdk()
  if (configured) return seeker
  const uri = identityUri()
  if (!uri) throw new Error("Seeker sign-in isn't set up in this version. Use “Use another wallet”.")
  await seeker.SeekerConnect.configure({ identity: { name: 'PayWise', uri } })
  configured = true
  return seeker
}

/** True only when this build has the module and the device reports a certified (Seeker) wallet. */
export async function isSeekerConnectAvailable(): Promise<boolean> {
  try {
    if (!env.seekerConnectEnabled || !sdk || !identityUri()) return false
    const seeker = await configure()
    return (await seeker.SeekerConnect.walletAvailability()) === 'certified'
  } catch {
    return false
  }
}

export async function connectWithSeeker(): Promise<string> {
  const seeker = await configure()
  const auth = await seeker.SeekerConnect.connect()
  const address = auth.accounts[0]?.address
  if (!address) throw new Error("Your Seeker wallet didn't share an account. Try again.")
  activeAddress = address
  return address
}

/** Picks up a cached Seeker authorization on launch without opening the wallet. */
export async function restoreSeekerSession(): Promise<string> {
  try {
    const seeker = await configure()
    const auth = await seeker.SeekerConnect.restore()
    activeAddress = auth?.accounts[0]?.address ?? ''
  } catch {
    activeAddress = ''
  }
  return activeAddress
}

export const isSeekerSession = (address: string) => activeAddress !== '' && activeAddress === address
export const clearSeekerSession = () => {
  activeAddress = ''
}

async function assertAccount(address: string): Promise<Sdk> {
  const seeker = requireSdk()
  const auth = await seeker.SeekerConnect.restore()
  if (!auth || auth.accounts[0]?.address !== address)
    throw new Error('Your wallet account changed. Reconnect and try again.')
  return seeker
}

export const seekerConnectSigner: WalletSigner = {
  async signTransaction(owner, tx) {
    const seeker = await assertAccount(owner)
    const [signed] = await seeker.SeekerConnect.signTransactions([tx.serialize()])
    if (!signed) throw new Error("Your wallet didn't sign. Try again.")
    return VersionedTransaction.deserialize(signed)
  },
  async signMessage(owner, payload) {
    const seeker = await assertAccount(owner)
    const [signed] = await seeker.SeekerConnect.signMessages([owner], [payload])
    if (!signed) throw new Error("Your wallet didn't sign. Try again.")
    return signed
  },
}
