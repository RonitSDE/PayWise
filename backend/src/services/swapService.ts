/**
 * Convert to USDC: issue a Jupiter order, accept the wallet-signed transaction, submit it once, then prove it
 * settled. An ambiguous submission is never retried automatically: the order goes to `uncertain` and the client
 * recovers it by signature. An in-flight order is closed only when the chain proves its transaction can no longer
 * land (past its last valid block height, and unknown to the network), so a dropped transaction never leaves the
 * user stuck and a landed one is never written off. On sponsored routes another fee payer signs first, so the
 * transaction id is unknown until it lands; those orders are reconciled against the owner's finalized history.
 */
import { randomUUID } from 'node:crypto'
import { SOL_MINT, type SolanaNetwork } from '../../../shared/constants.ts'
import { encodeBase58 } from '../../../shared/base58.ts'
import { DEFAULT_MAX_SOL_OVERHEAD, verifySwapSettlement } from '../chain/verification.ts'
import { assertSignedBy, parseWireTransaction } from '../chain/wire.ts'
import { ensure, fail, HttpStatus } from '../domain/errors.ts'
import { atomicAmount, signature as validSignature } from '../domain/validation.ts'
import type { ChainProvider, SwapProvider } from '../providers/types.ts'
import { OrderRepository, type OrderRecord } from '../repositories/orderRepository.ts'
import type { OfferInput, OfferService } from './offerService.ts'

const ORDER_TTL_MS = 45_000
/**
 * Used only when the quote carries no last valid block height. A blockhash stays usable for 150 blocks after the
 * block it came from, and that block is at most a little ahead of the finalized height we read; 450 blocks (about
 * three minutes) leaves a wide margin before we would ever treat the order as unable to land.
 */
const FALLBACK_VALID_BLOCKS = 450
/** Finalized history entries read when looking for a sponsored swap whose id is unknown. */
const HISTORY_SCAN_LIMIT = 100
/** Allowance for clock differences between this server and block times. */
const CLOCK_MARGIN_S = 120

/** True when a wire transaction carries exactly `message`; unparsable transactions never match. */
function sameMessage(wire: string, message: Buffer): boolean {
  try {
    return parseWireTransaction(wire).message.equals(message)
  } catch {
    return false
  }
}

export function createSwapService({
  offers,
  swaps,
  chain,
  orders,
  network = 'mainnet-beta',
}: {
  offers: Pick<OfferService, 'evaluate'>
  swaps: Pick<SwapProvider, 'execute'>
  chain: Pick<ChainProvider, 'transaction' | 'rawTransaction' | 'blockHeight' | 'signatureStatus' | 'signaturesForAddress'>
  orders: OrderRepository
  network?: SolanaNetwork
}) {
  async function validUntil(quoted: unknown): Promise<number | undefined> {
    const height = Number(quoted)
    if (quoted != null && Number.isSafeInteger(height) && height > 0) return height
    try {
      return (await chain.blockHeight()) + FALLBACK_VALID_BLOCKS
    } catch {
      return undefined // No bound: the order keeps the old behaviour (manual recovery only).
    }
  }

  /**
   * True only when the chain proves the order's transaction can never land: the finalized block height is past its
   * last valid block height, and only then is the network asked for the signature. Any inclusion would have to be in
   * an already-finalized block, so a null status means it was dropped. Any RPC doubt answers false.
   */
  async function cannotLand(order: OrderRecord): Promise<boolean> {
    const last = order.data.lastValidBlockHeight
    if (!order.signature || last === undefined || !Number.isSafeInteger(last)) return false
    try {
      if ((await chain.blockHeight()) <= last) return false
      return (await chain.signatureStatus(order.signature)) === null
    } catch {
      return false
    }
  }

  /**
   * An in-flight order with no known signature: the owner signed, but a sponsored fee payer signs first, so the
   * transaction id only exists once it lands. After the last valid block height any landing is finalized, so the
   * owner's finalized history settles it: a transaction carrying exactly our message is the swap (its signature is
   * attached, and it is failed if it errored); a complete scan without one proves it never landed. Anything
   * inconclusive (history too long, RPC doubt) leaves the order pending. Nothing is ever resubmitted.
   */
  async function reconcileUnsigned(order: OrderRecord): Promise<void> {
    const last = order.data.lastValidBlockHeight
    if (order.signature || last === undefined || !Number.isSafeInteger(last)) return
    try {
      if ((await chain.blockHeight()) <= last) return
      const issuedAt = Math.floor((order.data.expires - ORDER_TTL_MS) / 1000) - CLOCK_MARGIN_S
      const message = parseWireTransaction(order.data.transaction).message
      const history = await chain.signaturesForAddress(order.data.owner, HISTORY_SCAN_LIMIT)
      let complete = history.length < HISTORY_SCAN_LIMIT
      for (const entry of history) {
        if (typeof entry.blockTime === 'number' && entry.blockTime < issuedAt) {
          complete = true
          break
        }
        const wire = (await chain.rawTransaction(entry.signature))?.transaction?.[0]
        if (!wire) return // Listed but unreadable: inconclusive.
        if (!sameMessage(wire, message)) continue
        validSignature(entry.signature)
        if (await orders.findIdBySignature(entry.signature)) return // Claimed elsewhere: leave for manual review.
        if ((await orders.attachSignature(order.id, entry.signature)) && entry.err) await orders.failIfInFlight(order.id)
        return
      }
      if (complete) await orders.expireIfInFlight(order.id)
    } catch {
      // Any doubt: stay pending.
    }
  }

  async function requireOrder(id: unknown): Promise<OrderRecord> {
    const order = typeof id === 'string' ? await orders.find(id) : undefined
    ensure(order, 'ORDER', 'Order missing', HttpStatus.NotFound)
    return order
  }

  async function createOrder(input: OfferInput & { owner: string; approvedMinimum: unknown }) {
    ensure(
      network === 'mainnet-beta',
      'NETWORK',
      'Converting to USDC uses Jupiter, which runs on mainnet only. On devnet, test with a USDC offer.',
      HttpStatus.Conflict,
    )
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

    // Who pays the network fee: the first required signer (on sponsored routes, not the owner). Read before the
    // order is stored, so a malformed transaction from the route provider is refused instead of leaving an order.
    let feePayer: string
    try {
      feePayer = encodeBase58(parseWireTransaction(transaction).signerKeys[0]!)
    } catch {
      fail('ROUTE', 'Route provider returned an unreadable transaction', HttpStatus.BadGateway)
    }

    const maxSolOverhead = input.mint === SOL_MINT ? DEFAULT_MAX_SOL_OVERHEAD : undefined
    const lastValidBlockHeight = await validUntil(evaluation.quote.lastValidBlockHeight)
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
      lastValidBlockHeight,
    })
    return { ...evaluation, id, maxSolOverhead, feePayer }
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
    else if (!order.signature && OrderRepository.isInFlight(order.state)) await reconcileUnsigned(order)
    else if (order.signature && OrderRepository.isInFlight(order.state)) {
      const tx = await chain.transaction(order.signature)
      if (tx?.meta?.err) await orders.failIfInFlight(order.id)
      else if (!tx && (await cannotLand(order))) await orders.expireIfInFlight(order.id)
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
