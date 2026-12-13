/**
 * Demo mode: clearly labelled example numbers, no network, no funds. The demo plan runs the same allocator the
 * backend uses, so the numbers shown are what the real feature would compute.
 */
import { allocateByDeadline } from '../shared/reservePlan'
import { isoDateFromNow } from './format'
import type { Bill, Quote } from './types'

export const demoBills = (): Bill[] => [
  { id: 'rent', name: 'Rent contribution', amount: '350000000', due: isoDateFromNow(7) },
  { id: 'internet', name: 'Internet', amount: '50000000', due: isoDateFromNow(2) },
  { id: 'utilities', name: 'Utilities', amount: '100000000', due: isoDateFromNow(4) },
]

export const DEMO = {
  offerUsd: '1000000000',
  agreedUsdc: '780000000',
  existingReserve: '200000000',
  reserveAfterSettlement: '500000000',
  newReserve: '300000000',
  remaining: '480000000',
} as const

/** Demo journey stages: 0 start, 1 verdict revealed, 2 USDC counteroffer agreed, 3 reserve settled. */
export type DemoStage = 0 | 1 | 2 | 3

export const demoQuote: Quote = {
  market: {
    name: 'Illustrative project token',
    symbol: 'DEMO',
    decimals: 6,
    priceUsd: '1',
    liquidityUsd: 42000,
    lastTradeAt: 0,
    fetchedAt: 0,
  },
  amount: '1000000000',
  quote: { router: 'SIMULATED', fetchedAt: 0, minOutAmount: '780000000', outAmount: '784200000' },
  assessment: {
    marketValue: '1000000000',
    expected: '784200000',
    minimum: '780000000',
    allowed: false,
    lossBps: 2200,
    reasons: ['Illustrative quote — not tradable', 'Minimum proceeds breach default 10% loss limit'],
  },
}

export const demoPlan = (bills: Bill[]) =>
  allocateByDeadline(BigInt(DEMO.agreedUsdc), BigInt(DEMO.existingReserve), bills)
