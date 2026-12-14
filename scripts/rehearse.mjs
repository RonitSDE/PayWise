// Read-only recording rehearsal. Uses the same two SOL example as the guest QR.
import { readFileSync } from 'node:fs'
import { exactUsdc, negotiation, proposal, secondsLeft, stress, tokenUnits } from '../mobile/src/domain/payday.ts'
const origin = new URL(process.argv[2] || process.env.EXPO_PUBLIC_API_URL || 'https://paywise-8zvi.onrender.com')
if (origin.protocol !== 'https:') throw new Error('Provide an HTTPS backend URL')
const { mint, quantity } = JSON.parse(readFileSync(new URL('../docs/offer.json', import.meta.url)))
async function request(path, body, timeout = 20000) {
  const start = Date.now()
  const response = await fetch(new URL(path, origin), {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  })
  console.log(path, response.status, Date.now() - start, 'ms')
  if (!response.ok) throw new Error('Check the backend response for ' + path)
  return response.json()
}
const health = await request('/health', undefined, 60000)
if (!health.ok || !health.configured || health.database !== 'ok') throw new Error('Backend unavailable')
const quote = await request('/v1/assess', { mint, quantity, policy: { maxLossBps: 1000, minLiquidity: 10000 } })
if (quote.market.mint !== mint || !secondsLeft(quote)) throw new Error('Check mint, clock and quote freshness')
const minimum = BigInt(quote.assessment.minimum)
const market = BigInt(quote.assessment.marketValue)
const target = minimum * 95n / 100n / 10000n * 10000n
const result = stress(minimum, target, 0n, 1000)
const { extra } = negotiation(minimum, target, result.proceeds, BigInt(quote.amount))
console.log('Market', exactUsdc(market), 'Minimum', exactUsdc(minimum), 'USDC')
console.log('Example target', exactUsdc(target), 'After 10% drop', exactUsdc(result.proceeds))
if (result.margin >= 0n || extra === null) throw new Error('Review the quote before recording')
console.log('Shortfall', exactUsdc(-result.margin), 'USDC. Estimated extra SOL', tokenUnits(extra, quote.market.decimals))
console.log('Message preview only', proposal(market, target))
if (!quote.assessment.allowed) console.warn('Outside offer policy. Show the reasons and use the counteroffer.')
const intel = await request('/v1/intelligence', { mint })
console.log('CoinGecko hourly range (%)', intel.signals.hourlyRangePct ?? 'Unavailable')
console.log('Recording uses a new quote. Read the amounts on your phone.')
