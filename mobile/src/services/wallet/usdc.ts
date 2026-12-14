/** Legacy SPL Token only. Keep the reserve path restricted to the canonical USDC mint (per network) and six decimals. */
import { PublicKey, SystemProgram, TransactionInstruction } from '@solana/web3.js'
import { Buffer } from 'buffer'
import { env } from '../../config/env'
import { USDC_DECIMALS, usdcMintOn } from '../../shared/constants'

const token = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const associated = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
const mint = new PublicKey(usdcMintOn(env.network))
const key = (pubkey: PublicKey, isWritable = false, isSigner = false) => ({ pubkey, isWritable, isSigner })

function account(owner: PublicKey) {
  if (!PublicKey.isOnCurve(owner.toBytes())) throw new Error('Expected a wallet address.')
  return PublicKey.findProgramAddressSync([owner.toBuffer(), token.toBuffer(), mint.toBuffer()], associated)[0]
}

export function reserveInstructions(sender: PublicKey, destination: PublicKey, micros: bigint) {
  if (sender.equals(destination) || micros <= 0n || micros > 0xffffffffffffffffn)
    throw new Error('Invalid reserve transfer.')
  const sourceAta = account(sender)
  const dest = account(destination)
  const create = new TransactionInstruction({
    programId: associated,
    keys: [key(sender, true, true), key(dest, true), key(destination), key(mint), key(SystemProgram.programId), key(token)],
    data: Buffer.from([1]), // CreateIdempotent
  })
  const data = Buffer.alloc(10)
  data[0] = 12 // TransferChecked
  for (let i = 0; i < 8; i++) data[i + 1] = Number((micros >> BigInt(i * 8)) & 255n)
  data[9] = USDC_DECIMALS
  const transfer = new TransactionInstruction({
    programId: token,
    keys: [key(sourceAta, true), key(mint), key(dest, true), key(sender, false, true)],
    data,
  })
  return { sourceAta, instructions: [create, transfer] }
}
