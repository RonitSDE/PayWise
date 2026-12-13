/** Jupiter swap API (order + execute). Quotes always sell into USDC. */
import { USDC_MINT } from '../../../shared/constants.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import type { SwapQuote } from '../domain/types.ts'
import { atomicAmount, solanaAddress } from '../domain/validation.ts'
import type { SwapProvider } from './types.ts'
import type { UpstreamClient } from './upstream.ts'

const BASE_URL = 'https://api.jup.ag/swap/v2'

interface RawOrder {
  inputMint?: string
  outputMint?: string
  inAmount?: string
  outAmount?: string
  otherAmountThreshold?: string
  router?: string
  feeBps?: number
  signatureFeeLamports?: number
  prioritizationFeeLamports?: number
  rentFeeLamports?: number
  transaction?: string | null
  requestId?: string
  expireAt?: string
  lastValidBlockHeight?: number
}

export function createJupiterClient(apiKey: string | undefined, upstream: UpstreamClient): SwapProvider {
  const requireKey = () => {
    ensure(apiKey, 'CONFIG', 'Jupiter key not configured', HttpStatus.Unavailable)
    return apiKey
  }

  async function order(mint: string, amount: string, taker?: string): Promise<SwapQuote> {
    solanaAddress(mint)
    ensure(mint !== USDC_MINT, 'SAME_ASSET', 'USDC needs no conversion')
    atomicAmount(amount)
    const key = requireKey()
    const query = new URLSearchParams({
      inputMint: mint,
      outputMint: USDC_MINT,
      amount,
      maxSupportedTransactionVersion: '0',
    })
    if (taker) query.set('taker', solanaAddress(taker))

    const r = await upstream.json<RawOrder>(`${BASE_URL}/order?${query}`, { headers: { 'x-api-key': key } })
    ensure(
      r.inputMint === mint && r.outputMint === USDC_MINT && r.inAmount === amount,
      'QUOTE_INVALID',
      'Quote mismatch',
      HttpStatus.BadGateway,
    )
    const out = atomicAmount(r.outAmount)
    const threshold = atomicAmount(r.otherAmountThreshold)
    ensure(threshold <= out, 'QUOTE_INVALID', 'Invalid threshold', HttpStatus.BadGateway)
    if (taker)
      ensure(
        typeof r.transaction === 'string' && r.transaction.length > 0 && typeof r.requestId === 'string',
        'NO_ROUTE',
        'No signable route',
        HttpStatus.Unprocessable,
      )

    return {
      outAmount: String(out),
      minOutAmount: String(threshold),
      router: r.router ?? 'unknown',
      fetchedAt: Date.now(),
      feeBps: r.feeBps ?? null,
      signatureFeeLamports: r.signatureFeeLamports ?? null,
      prioritizationFeeLamports: r.prioritizationFeeLamports ?? null,
      rentFeeLamports: r.rentFeeLamports ?? null,
      transaction: r.transaction ?? null,
      requestId: r.requestId ?? null,
      expireAt: r.expireAt ?? null,
      lastValidBlockHeight: r.lastValidBlockHeight ?? null,
    }
  }

  async function execute(order: { requestId: string }, signedTransaction: string) {
    return upstream.json<{ signature?: string }>(`${BASE_URL}/execute`, {
      method: 'POST',
      headers: { 'x-api-key': requireKey(), 'content-type': 'application/json' },
      body: JSON.stringify({ requestId: order.requestId, signedTransaction }),
    })
  }

  return { order, execute }
}
