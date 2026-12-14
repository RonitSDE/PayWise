import type { Quote } from './types'

export const SIGNING_SECONDS = 10

function millisecondsLeft(q: Pick<Quote, 'market' | 'quote'>, now = Date.now()) {
  const dates = [q.market.fetchedAt, q.quote.fetchedAt]
  if (dates.some(t => !Number.isSafeInteger(t) || t <= 0 || t > now + 5000)) return 0
  return Math.max(0, Math.min(now, ...dates) + 30000 - now)
}

export function secondsLeft(q: Pick<Quote, 'market' | 'quote'>, now = Date.now()) {
  return Math.ceil(millisecondsLeft(q, now) / 1000)
}

export function canStartSigning(q: Quote, now = Date.now()) {
  return q.assessment.allowed && millisecondsLeft(q, now) >= SIGNING_SECONDS * 1000
}

/**
 * `minSeconds` is the time an action needs before the quote ages out. Opening the wallet to sign terms asks for
 * enough to read and approve; the signed minimum, not the quote's age, is what binds once signed.
 */
export function requireCurrent(q: Quote, accepting = false, minSeconds = 1) {
  const left = millisecondsLeft(q)
  if (!left) throw new Error('Quote expired. Check real value again.')
  if (minSeconds > 1 && left < minSeconds * 1000) throw new Error('Quote about to expire. Refresh it, then sign.')
  if (accepting && !q.assessment.allowed) throw new Error('Offer outside your limits. Ask for USDC or review your limits.')
}

export function stress(minimum: bigint, bills: bigint, reserve: bigint, dropBps: number) {
  if ([minimum, bills, reserve].some(v => v < 0n) || !Number.isInteger(dropBps) || dropBps < 0 || dropBps > 10000)
    throw new Error('Invalid scenario')
  const needed = bills > reserve ? bills - reserve : 0n
  const proceeds = minimum * BigInt(10000 - dropBps) / 10000n
  const margin = proceeds - needed
  const coverage = needed === 0n || proceeds >= needed ? 100 : Number(100n * proceeds / needed)
  return { needed, proceeds, margin, coverage }
}

export function exactUsdc(n: bigint) {
  return (String(n / 1000000n) + '.' + String(n % 1000000n).padStart(6, '0')).replace(/0+$/, '').replace(/\.$/, '')
}

/** Largest whole-basis-point decline still covering the target. Round extra token units up. */
export function negotiation(minimum: bigint, needed: bigint, proceeds: bigint, amount: bigint) {
  const buffer = minimum < needed || minimum === 0n ? null : (minimum - needed) * 10000n / minimum
  const extra = proceeds === 0n ? null : proceeds >= needed ? 0n :
    ((needed - proceeds) * amount + proceeds - 1n) / proceeds
  return { buffer, extra }
}

export function tokenUnits(amount: bigint, decimals: number) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) throw new Error('Invalid decimals')
  if (!decimals) return String(amount)
  const digits = String(amount).padStart(decimals + 1, '0')
  return (digits.slice(0, -decimals) + '.' + digits.slice(-decimals)).replace(/0+$/, '').replace(/\.$/, '')
}

export function proposal(market: bigint, needed: bigint) {
  const base = market > needed ? market : needed
  const rounded = (base + 9999n) / 10000n * 10000n
  return 'Could we settle this invoice for ' + exactUsdc(rounded) + ' USDC on Solana? Please confirm the amount before sending.'
}
