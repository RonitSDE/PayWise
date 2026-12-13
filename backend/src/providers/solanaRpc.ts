/** Solana JSON-RPC reads. Everything uses `finalized` commitment: PAYWISE never acts on reversible state. */
import { USDC_MINT } from '../../../shared/constants.ts'
import type { ParsedTransaction } from '../chain/verification.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import { atomicAmount, solanaAddress } from '../domain/validation.ts'
import type { ChainProvider, SignatureInfo } from './types.ts'
import type { UpstreamClient } from './upstream.ts'

interface RawTokenAccount {
  account?: { data?: { parsed?: { info?: { owner?: string; mint?: string; tokenAmount?: { amount?: string } } } } }
}

export function createSolanaRpcClient(url: string, upstream: UpstreamClient): ChainProvider {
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
    ensure(Array.isArray(rows), 'RPC', 'Signature history unavailable', HttpStatus.BadGateway)
    return rows as SignatureInfo[]
  }

  async function usdcBalance(owner: string) {
    solanaAddress(owner)
    const result = await call<{ value?: RawTokenAccount[]; context?: { slot?: number } }>('getTokenAccountsByOwner', [
      owner,
      { mint: USDC_MINT },
      { encoding: 'jsonParsed', commitment: 'finalized' },
    ])
    ensure(Array.isArray(result?.value), 'RPC', 'Balance unavailable', HttpStatus.BadGateway)
    const amount = result.value.reduce((sum, row) => {
      const info = row.account?.data?.parsed?.info
      ensure(info?.owner === owner && info.mint === USDC_MINT, 'RPC', 'Unexpected token account', HttpStatus.BadGateway)
      return sum + atomicAmount(info.tokenAmount?.amount, { allowZero: true })
    }, 0n)
    return { amount: String(amount), slot: result.context?.slot }
  }

  return {
    transaction: (signature) => getTransaction<ParsedTransaction>(signature, 'jsonParsed'),
    rawTransaction: (signature) => getTransaction<{ transaction?: [string, string] }>(signature, 'base64'),
    signaturesForAddress,
    usdcBalance,
  }
}
