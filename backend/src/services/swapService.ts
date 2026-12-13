/**
 * Convert to USDC: issue a Jupiter order, accept the wallet-signed transaction, submit it once, then prove it
 * settled. An ambiguous submission is never retried automatically: the order goes to `uncertain` and the client
 * recovers it by signature.
 */
import { randomUUID } from 'node:crypto'
import { SOL_MINT } from '../../../shared/constants.ts'
import { encodeBase58 } from '../../../shared/base58.ts'
import { DEFAULT_MAX_SOL_OVERHEAD, verifySwapSettlement } from '../chain/verification.ts'
import { assertSignedBy, parseWireTransaction } from '../chain/wire.ts'
import { ensure, HttpStatus } from '../domain/errors.ts'
import { atomicAmount, signature as validSignature } from '../domain/validation.ts'
import type { ChainProvider, SwapProvider } from '../providers/types.ts'
import { OrderRepository, type OrderRecord } from '../repositories/orderRepository.ts'
import type { OfferInput, OfferService } from './offerService.ts'

const ORDER_TTL_MS = 45_000

export function createSwapService({
  offers,
  swaps,
  chain,
  orders,
}: {
  offers: Pick<OfferService, 'evaluate'>
  swaps: Pick<SwapProvider, 'execute'>
  chain: Pick<ChainProvider, 'transaction' | 'rawTransaction'>
  orders: OrderRepository
}) {
  async function requireOrder(id: unknown): Promise<OrderRecord> {
    const order = typeof id === 'string' ? await orders.find(id) : undefined
    ensure(order, 'ORDER', 'Order missing', HttpStatus.NotFound)
    return order
  }

  async function createOrder(input: OfferInput & { owner: string; approvedMinimum: unknown }) {
    const evaluation = await offers.evaluate(input, input.owner)
    ensure(
      evaluation.assessment.allowed &&
        BigInt(evaluation.assessment.minimum) >= atomicAmount(input.approvedMinimum),
      'POLICY',
      'Quote outside approved limits',
      HttpStatus.Conflict,
    )
    const { transaction, requestId } = evaluation.quote
    ensure(transaction && requestId, 'ROUTE', 'No executable order', HttpStatus.Unprocessable)

    const maxSolOverhead = input.mint === SOL_MINT ? DEFAULT_MAX_SOL_OVERHEAD : undefined
    const id = randomUUID()
    await orders.create(id, {
      owner: input.owner,
      mint: input.mint,
      amount: evaluation.amount,
      minimum: evaluation.assessment.minimum,
      maxSolOverhead,
      transaction,
      requestId,
      expires: Date.now() + ORDER_TTL_MS,
    })
    return { ...evaluation, id, maxSolOverhead }
  }

  async function execute(id: unknown, signedTransaction: unknown) {
    const order = await requireOrder(id)
    // Idempotent: a repeat call reports the current state instead of submitting again.
    if (order.state !== 'ready') return { status: order.state, signature: order.signature }
    ensure(Date.now() < order.data.expires, 'EXPIRED', 'Order expired', HttpStatus.Conflict)

    const signed = assertSignedBy(order.data.transaction, signedTransaction, order.data.owner)
    const firstSignature = signed.signatures[0]!
    const known = firstSignature.some((b) => b !== 0) ? encodeBase58(firstSignature) : null
    ensure(await orders.beginSubmission(order.id, known), 'ORDER', 'Already submitted', HttpStatus.Conflict)

    try {
      const result = await swaps.execute(order.data, signedTransaction as string)
      if (result.signature) {
        validSignature(result.signature)
        ensure(
          !known || known === result.signature,
          'TX_CHANGED',
          'Provider returned unexpected signature',
          HttpStatus.BadGateway,
        )
        await orders.markSubmitted(order.id, result.signature)
        return { status: 'submitted' as const, signature: result.signature }
      }
    } catch {
      // Ambiguous outcome: never resubmit automatically. Fall through to `uncertain`.
    }
    await orders.markUncertain(order.id)
    return { status: 'uncertain' as const, signature: known }
  }

  async function status(id: unknown) {
    const order = await requireOrder(id)
    if (order.state === 'ready' && Date.now() >= order.data.expires) await orders.expireIfReady(order.id)
    else if (order.signature && OrderRepository.isInFlight(order.state)) {
      const tx = await chain.transaction(order.signature)
      if (tx?.meta?.err) await orders.failIfInFlight(order.id)
    }
    const latest = await requireOrder(order.id)
    return { status: latest.state, signature: latest.signature }
  }

  async function verify(id: unknown, recoverySignature: unknown) {
    const order = await requireOrder(id)
    const signature = validSignature(order.signature ?? recoverySignature)
    ensure(order.state !== 'expired' && order.state !== 'failed', 'ORDER', 'Order is closed', HttpStatus.Conflict)
    const owner = await orders.findIdBySignature(signature)
    ensure(!owner || owner === order.id, 'DUPLICATE', 'Signature already used', HttpStatus.Conflict)

    const raw = await chain.rawTransaction(signature)
    const wire = raw?.transaction?.[0]
    ensure(wire, 'PENDING', 'Transaction not finalized', HttpStatus.Conflict)
    ensure(
      parseWireTransaction(wire).message.equals(parseWireTransaction(order.data.transaction).message),
      'TX_CHANGED',
      'Transaction differs from order',
      HttpStatus.Conflict,
    )
    const settled = verifySwapSettlement(await chain.transaction(signature), order.data)
    await orders.markFinalized(order.id, signature)
    return { ...settled, signature, finality: 'finalized' as const }
  }

  return { createOrder, execute, status, verify }
}

export type SwapService = ReturnType<typeof createSwapService>
