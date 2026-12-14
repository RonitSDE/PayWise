/**
 * Reads finalized `jsonParsed` transactions and proves what happened: who paid whom, which token, how much.
 * A payment only counts when there is exactly one direct transfer instruction AND the net balances agree,
 * so coincidental balance changes inside an unrelated transaction are never mistaken for income.
 */
import { SOL_MINT, USDC_MINT } from '../../../shared/constants.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import { atomicAmount, solanaAddress } from '../domain/validation.ts'

// jsonParsed RPC shapes: only the fields we read.
interface AccountKey {
  pubkey: string
  signer?: boolean
}
interface TokenBalance {
  accountIndex?: number
  owner?: string
  mint?: string
  uiTokenAmount: { amount: string }
}
interface ParsedInstruction {
  program?: string
  parsed?: { type?: string; info?: Record<string, unknown> & { tokenAmount?: { amount?: string } } }
}
export interface ParsedTransaction {
  slot?: number
  blockTime?: number | null
  transaction?: { message?: { accountKeys: AccountKey[]; instructions?: ParsedInstruction[] } }
  meta?: {
    err: unknown
    preBalances?: number[]
    postBalances?: number[]
    preTokenBalances?: TokenBalance[]
    postTokenBalances?: TokenBalance[]
    innerInstructions?: { instructions?: ParsedInstruction[] }[]
  } | null
}
type SettledTransaction = ParsedTransaction & {
  transaction: { message: { accountKeys: AccountKey[]; instructions?: ParsedInstruction[] } }
  meta: NonNullable<ParsedTransaction['meta']>
}

export interface ChainProof {
  amount: string
  slot?: number
  blockTime?: number | null
}

/** Upper bound on extra SOL a SOL→USDC swap may debit (fees, rent), in lamports. */
export const DEFAULT_MAX_SOL_OVERHEAD = '10000000'

function requireSuccess(tx: ParsedTransaction | null | undefined): asserts tx is SettledTransaction {
  ensure(
    tx?.meta && !tx.meta.err && tx.transaction?.message,
    'TX_PENDING',
    'Transaction not finalized successfully',
    HttpStatus.Conflict,
  )
}

const accountKeys = (tx: SettledTransaction) => tx.transaction.message.accountKeys
const isSigner = (tx: SettledTransaction, wallet: string) =>
  accountKeys(tx).some((k) => k.pubkey === wallet && k.signer === true)

/** Net change of `owner`'s balance of `mint` (lamports for SOL, base units otherwise). */
export function balanceDelta(tx: ParsedTransaction, owner: string, mint: string): bigint {
  requireSuccess(tx)
  solanaAddress(owner)
  if (mint === SOL_MINT) {
    const index = accountKeys(tx).findIndex((k) => k.pubkey === owner)
    ensure(index >= 0, 'TX_OWNER', 'Wallet missing from transaction')
    const pre = tx.meta.preBalances?.[index]
    const post = tx.meta.postBalances?.[index]
    ensure(Number.isSafeInteger(pre) && Number.isSafeInteger(post), 'TX_PRECISION', 'RPC balance precision unsupported')
    return BigInt(post!) - BigInt(pre!)
  }
  const total = (balances: TokenBalance[] = []) =>
    balances
      .filter((b) => b.owner === owner && b.mint === mint)
      .reduce((sum, b) => sum + atomicAmount(b.uiTokenAmount.amount, { allowZero: true }), 0n)
  return total(tx.meta.postTokenBalances) - total(tx.meta.preTokenBalances)
}

/** Requires exactly one direct transfer of `amount` from `source` to `destination` (top-level or inner). */
export function requireDirectTransfer(
  tx: SettledTransaction,
  source: string,
  destination: string,
  mint: string,
  amount: string,
): void {
  const expected = atomicAmount(amount)
  const keys = accountKeys(tx)
  const instructions = [
    ...(tx.transaction.message.instructions ?? []),
    ...(tx.meta.innerInstructions ?? []).flatMap((x) => x.instructions ?? []),
  ]
  const tokenBalances = [...(tx.meta.preTokenBalances ?? []), ...(tx.meta.postTokenBalances ?? [])]
  const tokenAccountOwnedBy = (account: unknown, owner: string) =>
    tokenBalances.some(
      (b) => b.accountIndex !== undefined && keys[b.accountIndex]?.pubkey === account && b.owner === owner && b.mint === mint,
    )

  const isMatch = (ix: ParsedInstruction): boolean => {
    const info = ix.parsed?.info
    const type = ix.parsed?.type
    if (!info) return false
    if (mint === SOL_MINT)
      return (
        ix.program === 'system' &&
        type === 'transfer' &&
        info.source === source &&
        info.destination === destination &&
        Number.isSafeInteger(info.lamports) &&
        BigInt(info.lamports as number) === expected
      )
    return (
      (ix.program === 'spl-token' || ix.program === 'spl-token-2022') &&
      (type === 'transfer' || type === 'transferChecked') &&
      info.authority === source &&
      tokenAccountOwnedBy(info.source, source) &&
      tokenAccountOwnedBy(info.destination, destination) &&
      (!info.mint || info.mint === mint) &&
      String(info.tokenAmount?.amount ?? info.amount) === expected.toString()
    )
  }

  ensure(
    instructions.filter(isMatch).length === 1,
    'TRANSFER_EVIDENCE',
    'Exact direct transfer instruction not found',
    HttpStatus.Conflict,
  )
}

const proof = (tx: SettledTransaction, amount: string): ChainProof => ({
  amount,
  slot: tx.slot,
  blockTime: tx.blockTime,
})

export function verifyIncome(
  tx: ParsedTransaction | null | undefined,
  { owner, sender, mint, amount }: { owner: string; sender: string; mint: string; amount: string },
): ChainProof & { kind: string } {
  requireSuccess(tx)
  solanaAddress(sender)
  const expected = atomicAmount(amount)
  ensure(sender !== owner && isSigner(tx, sender), 'PAYMENT_SENDER', 'Expected payer must sign transaction')
  ensure(balanceDelta(tx, owner, mint) === expected, 'PAYMENT_AMOUNT', 'Net received amount does not match offer')
  ensure(balanceDelta(tx, sender, mint) <= -expected, 'PAYMENT_SOURCE', 'Expected payer did not fund this payment')
  requireDirectTransfer(tx, sender, owner, mint, amount)
  return { ...proof(tx, amount), kind: 'verified direct transfer and net balance change' }
}

export function verifyReserveTransfer(
  tx: ParsedTransaction | null | undefined,
  { owner, reserve, amount, usdcMint = USDC_MINT }: { owner: string; reserve: string; amount: string; usdcMint?: string },
): ChainProof {
  requireSuccess(tx)
  ensure(owner !== reserve && isSigner(tx, owner), 'RESERVE_SIGNER', 'Source wallet must sign')
  const expected = atomicAmount(amount)
  ensure(
    balanceDelta(tx, reserve, usdcMint) === expected && balanceDelta(tx, owner, usdcMint) === -expected,
    'RESERVE_AMOUNT',
    'USDC balance changes do not match transfer',
  )
  requireDirectTransfer(tx, owner, reserve, usdcMint, amount)
  return proof(tx, amount)
}

export function verifySwapSettlement(
  tx: ParsedTransaction | null | undefined,
  {
    owner,
    mint,
    amount,
    minimum,
    maxSolOverhead = DEFAULT_MAX_SOL_OVERHEAD,
  }: { owner: string; mint: string; amount: string; minimum: string; maxSolOverhead?: string | undefined },
): ChainProof {
  requireSuccess(tx)
  ensure(isSigner(tx, owner), 'SWAP_SIGNER', 'Wallet did not sign')
  const received = balanceDelta(tx, owner, USDC_MINT)
  ensure(received >= atomicAmount(minimum), 'SWAP_OUTPUT', 'Finalized USDC below approved minimum')
  const input = atomicAmount(amount)
  if (mint === SOL_MINT) {
    const debit = -balanceDelta(tx, owner, SOL_MINT)
    ensure(
      debit >= input && debit <= input + atomicAmount(maxSolOverhead, { allowZero: true }),
      'SWAP_INPUT',
      'SOL debit outside input plus approved overhead bound',
    )
  } else {
    ensure(balanceDelta(tx, owner, mint) === -input, 'SWAP_INPUT', 'Input balance change differs from order')
  }
  return proof(tx, String(received))
}
