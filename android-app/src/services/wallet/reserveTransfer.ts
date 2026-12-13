/** Builds, simulates, signs and sends the USDC transfer into the user's reserve wallet. */
import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { env } from '../../config/env'
import { encodeBase58 } from '../../shared/base58'
import { USDC_DECIMALS, USDC_MINT } from '../../shared/constants'
import { signTransactionExactly } from './walletService'

export const connection = new Connection(env.rpcUrl, 'confirmed')

/** A user-controlled wallet address (on the ed25519 curve), different from `owner`. */
export function isSeparateUserWallet(owner: string, candidate: string): boolean {
  try {
    const key = new PublicKey(candidate)
    return candidate !== owner && PublicKey.isOnCurve(key.toBytes())
  } catch {
    return false
  }
}

/**
 * `beforeSend` receives the signature before broadcast so the caller can persist it: if the app dies mid-send,
 * the transfer can still be recovered and verified instead of being sent twice.
 */
export async function transferToReserve(
  owner: string,
  reserve: string,
  amount: string,
  beforeSend: (signature: string) => Promise<void>,
): Promise<string> {
  if (!isSeparateUserWallet(owner, reserve)) throw new Error('Choose a separate user-controlled wallet address.')
  const micros = BigInt(amount)
  if (micros <= 0n) throw new Error('No transfer needed.')

  const sender = new PublicKey(owner)
  const destination = new PublicKey(reserve)
  const mint = new PublicKey(USDC_MINT)
  const sourceAta = getAssociatedTokenAddressSync(mint, sender)
  const destinationAta = getAssociatedTokenAddressSync(mint, destination)

  const balance = await connection.getTokenAccountBalance(sourceAta, 'confirmed')
  if (BigInt(balance.value.amount) < micros) throw new Error('Insufficient USDC in your primary token account.')

  const { blockhash } = await connection.getLatestBlockhash()
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: sender,
      recentBlockhash: blockhash,
      instructions: [
        createAssociatedTokenAccountIdempotentInstruction(sender, destinationAta, destination, mint),
        createTransferCheckedInstruction(sourceAta, mint, destinationAta, sender, micros, USDC_DECIMALS),
      ],
    }).compileToV0Message(),
  )
  const simulation = await connection.simulateTransaction(tx, { sigVerify: false })
  if (simulation.value.err) throw new Error('Reserve transfer simulation failed. Check SOL for network fees.')

  const signed = await signTransactionExactly(owner, tx, 'Wallet changed reserve transaction.')
  const first = signed.signatures[0]
  if (!first?.some((b) => b !== 0)) throw new Error('Wallet did not sign reserve transfer.')
  const signature = encodeBase58(first)

  await beforeSend(signature)
  const submitted = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 2 })
  if (submitted !== signature) throw new Error('Unexpected RPC signature; recover using saved signature.')
  return signature
}

/** Finalized status of a signature: 'failed' only when the chain says so; otherwise unknown/pending. */
export async function finalizedOutcome(signature: string): Promise<'failed' | 'unknown'> {
  const { value } = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true })
  const status = value[0]
  return status?.confirmationStatus === 'finalized' && status.err ? 'failed' : 'unknown'
}
