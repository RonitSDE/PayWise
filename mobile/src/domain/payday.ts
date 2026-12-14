import type { Quote } from './types'

export function secondsLeft(q: Pick<Quote, 'market' | 'quote'>, now = Date.now()) {
  const dates = [q.market.fetchedAt, q.quote.fetchedAt]
  if (dates.some(t => !Number.isSafeInteger(t) || t <= 0 || t > now + 5000)) return 0
  return Math.max(0, Math.ceil((Math.min(now, ...dates) + 30000 - now) / 1000))
}

export function requireCurrent(q: Quote, accepting = false) {
  if (!secondsLeft(q)) throw new Error('Quote expired. Check real value again.')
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
