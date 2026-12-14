/** Solana JSON-RPC reads. Everything uses `finalized` commitment: PAYWISE never acts on reversible state. */
import { USDC_MINT } from '../../../shared/constants.ts'
import type { ParsedTransaction } from '../chain/verification.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import { atomicAmount, solanaAddress } from '../domain/validation.ts'
import type { ChainProvider, SignatureInfo, SignatureStatus } from './types.ts'
import type { UpstreamClient } from './upstream.ts'

interface RawTokenAccount {
  account?: { data?: { parsed?: { info?: { owner?: string; mint?: string; tokenAmount?: { amount?: string } } } } }
}

/** `usdcMint` is the USDC that exists on the RPC's network (mainnet or devnet). */
export function createSolanaRpcClient(url: string, upstream: UpstreamClient, usdcMint = USDC_MINT): ChainProvider {
  async function call<T>(method: string, params: unknown[]): Promise<T> {
    const response = await upstream.json<{ result?: T; error?: unknown }>(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
    ensure(!response.error, 'RPC', 'RPC request failed', HttpStatus.BadGateway)
    return response.result as T
  }

  const getTransaction = <T>(signature: string, encoding: 'jsonParsed' | 'base64') =>
    call<T | null>('getTransaction', [
      signature,
      { encoding, commitment: 'finalized', maxSupportedTransactionVersion: 0 },
    ])

  async function signaturesForAddress(address: string, limit: number): Promise<SignatureInfo[]> {
    const rows = await call<unknown>('getSignaturesForAddress', [address, { limit, commitment: 'finalized' }])
    ensure(
      Array.isArray(rows) &&
        rows.every((r) => r !== null && typeof r === 'object' && typeof (r as SignatureInfo).signature === 'string'),
      'RPC',
      'Signature history unavailable',
      HttpStatus.BadGateway,
    )
    return rows as SignatureInfo[]
  }

  async function usdcBalance(owner: string) {
    solanaAddress(owner)
    const result = await call<{ value?: RawTokenAccount[]; context?: { slot?: number } }>('getTokenAccountsByOwner', [
      owner,
      { mint: usdcMint },
      { encoding: 'jsonParsed', commitment: 'finalized' },
    ])
    ensure(Array.isArray(result?.value), 'RPC', 'Balance unavailable', HttpStatus.BadGateway)
    const amount = result.value.reduce((sum, row) => {
      const info = row.account?.data?.parsed?.info
      ensure(info?.owner === owner && info.mint === usdcMint, 'RPC', 'Unexpected token account', HttpStatus.BadGateway)
      return sum + atomicAmount(info.tokenAmount?.amount, { allowZero: true })
    }, 0n)
    return { amount: String(amount), slot: result.context?.slot }
  }

  async function blockHeight(): Promise<number> {
    const height = await call<unknown>('getBlockHeight', [{ commitment: 'finalized' }])
    ensure(Number.isSafeInteger(height), 'RPC', 'Block height unavailable', HttpStatus.BadGateway)
    return height as number
  }

  async function signatureStatus(signature: string): Promise<SignatureStatus | null> {
    const result = await call<{ value?: (SignatureStatus | null)[] }>('getSignatureStatuses', [
      [signature],
      { searchTransactionHistory: true },
    ])
    // Exactly one entry for one signature: an explicit null means "no record"; anything else is not evidence.
    const entries = result?.value
    ensure(Array.isArray(entries) && entries.length === 1, 'RPC', 'Signature status unavailable', HttpStatus.BadGateway)
    const entry: unknown = entries[0]
    ensure(
      entry === null || (typeof entry === 'object' && entry !== undefined && 'err' in entry),
      'RPC',
      'Signature status unavailable',
      HttpStatus.BadGateway,
    )
    return entry as SignatureStatus | null
  }

  return {
    blockHeight,
    signatureStatus,
    transaction: (signature) => getTransaction<ParsedTransaction>(signature, 'jsonParsed'),
    rawTransaction: (signature) => getTransaction<{ transaction?: [string, string] }>(signature, 'base64'),
    signaturesForAddress,
    usdcBalance,
  }
}
