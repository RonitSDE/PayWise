import type { VersionedTransaction } from '@solana/web3.js'

/**
 * A way to get signatures from the user's wallet. Mobile Wallet Adapter and Seeker Connect both implement it, so
 * the rest of the app never needs to know which one is in use (Strategy pattern, Liskov-substitutable).
 */
export interface WalletSigner {
  /** Returns the wallet's version of `tx` (the caller verifies the message did not change). */
  signTransaction(owner: string, tx: VersionedTransaction): Promise<VersionedTransaction>
  /** Returns either the 64-byte detached signature or message‖signature, depending on the wallet. */
  signMessage(owner: string, payload: Uint8Array): Promise<Uint8Array>
}
