/** Builds, simulates, signs and sends the USDC transfer into the user's reserve wallet. */
import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { env } from '../../config/env'
import { transferOutcome, type TransferOutcome } from '../../domain/transferOutcome'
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
 * `beforeSend` receives the signature and the transaction's last valid block height before broadcast so the caller
 * can persist them: if the app dies mid-send, the transfer can still be recovered and verified instead of being sent
 * twice, and if it never lands the app can prove that and let the user start again.
 */
export async function transferToReserve(
  owner: string,
  reserve: string,
  amount: string,
  beforeSend: (signature: string, lastValidBlockHeight: number) => Promise<void>,
): Promise<string> {
  if (!isSeparateUserWallet(owner, reserve)) throw new Error('Use a different wallet that you own.')
  const micros = BigInt(amount)
  if (micros <= 0n) throw new Error('Nothing to move right now.')

  const sender = new PublicKey(owner)
  const destination = new PublicKey(reserve)
  const mint = new PublicKey(USDC_MINT)
  const sourceAta = getAssociatedTokenAddressSync(mint, sender)
  const destinationAta = getAssociatedTokenAddressSync(mint, destination)

  const balance = await connection.getTokenAccountBalance(sourceAta, 'confirmed')
  if (BigInt(balance.value.amount) < micros) throw new Error('Not enough USDC in your main wallet.')

  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash()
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
  if (simulation.value.err)
    throw new Error('This transfer would fail. Make sure you have a little SOL for network fees.')

  const signed = await signTransactionExactly(owner, tx, 'Wallet changed reserve transaction.')
  const first = signed.signatures[0]
  if (!first?.some((b) => b !== 0)) throw new Error("Your wallet didn't sign the transfer.")
  const signature = encodeBase58(first)

  await beforeSend(signature, lastValidBlockHeight)
  const submitted = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 2 })
  if (submitted !== signature) throw new Error('Unexpected RPC signature; recover using saved signature.')
  return signature
}

/**
 * On-chain outcome of a sent reserve transfer (see `transferOutcome`). The finalized height is read before the
 * signature status; that order is what makes an `expired` answer safe.
 */
export async function finalizedOutcome(signature: string, validUntil = 0): Promise<TransferOutcome> {
  const height = validUntil > 0 ? await connection.getBlockHeight('finalized') : 0
  const reply = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true })
  return transferOutcome(reply?.value, height, validUntil)
}
