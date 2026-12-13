/**
 * What the app asks of a wallet. Picks the signer for the connected session (Seeker Connect or Mobile Wallet
 * Adapter) and checks everything the wallet hands back before it is used.
 */
import { PublicKey, VersionedTransaction } from '@solana/web3.js'
import { encodeBase58 } from '../../shared/base58'
import { bytesEqual, fromBase64, fromUtf8, toBase64 } from './bytes'
import { connectWithMobileWalletAdapter, mobileWalletAdapterSigner } from './mobileWalletAdapter'
import { clearSeekerSession, connectWithSeeker, isSeekerSession, seekerConnectSigner } from './seekerConnect'
import type { WalletSigner } from './types'

const SIGNATURE_BYTES = 64

const signerFor = (owner: string): WalletSigner =>
  isSeekerSession(owner) ? seekerConnectSigner : mobileWalletAdapterSigner

export async function connectWallet(): Promise<string> {
  clearSeekerSession()
  return connectWithMobileWalletAdapter()
}

export { connectWithSeeker }

const sameMessage = (a: VersionedTransaction, b: VersionedTransaction) =>
  bytesEqual(new Uint8Array(a.message.serialize()), new Uint8Array(b.message.serialize()))

/** Signs `tx` and requires the wallet to return exactly the message it was given. */
export async function signTransactionExactly(owner: string, tx: VersionedTransaction, changedError: string) {
  const signed = await signerFor(owner).signTransaction(owner, tx)
  if (!sameMessage(signed, tx)) throw new Error(changedError)
  return signed
}

/** Signs a backend-issued (Jupiter) order. Returns the signed transaction as base64. */
export async function signOrder(owner: string, encodedTransaction: string): Promise<string> {
  const tx = VersionedTransaction.deserialize(fromBase64(encodedTransaction))
  const wallet = new PublicKey(owner)
  const signers = tx.message.staticAccountKeys.slice(0, tx.message.header.numRequiredSignatures)
  if (!signers.some((k) => k.equals(wallet))) throw new Error('Order does not require your wallet signature.')
  const signed = await signTransactionExactly(owner, tx, 'Wallet returned different transaction message.')
  return toBase64(signed.serialize())
}

/**
 * Signs UTF-8 text and returns the base58 detached signature. Wallets may return either the 64-byte signature or
 * the message followed by the signature; anything else is rejected.
 */
export async function signText(owner: string, message: string): Promise<string> {
  const payload = fromUtf8(message)
  const raw = new Uint8Array(await signerFor(owner).signMessage(owner, payload))
  if (raw.length === SIGNATURE_BYTES) return encodeBase58(raw)
  if (raw.length !== payload.length + SIGNATURE_BYTES || !bytesEqual(raw.subarray(0, payload.length), payload))
    throw new Error('Wallet returned an unexpected signed message format.')
  return encodeBase58(raw.subarray(-SIGNATURE_BYTES))
}
