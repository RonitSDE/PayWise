/** Money and text formatting. Integer math only: USDC micro-units never pass through floating point. */

const MICROS_PER_CENT = 10_000n

/** Parses a user-entered USD amount ("12.50") into USDC micro-units. Throws a user-facing message on bad input. */
export function parseUsdToMicros(input: string): string {
  if (!/^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(input)) throw new Error('Use a valid USD amount (up to 6 decimals).')
  const [whole = '0', fraction = ''] = input.split('.')
  const micros = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'))
  if (micros === 0n) throw new Error('Enter a positive amount.')
  return String(micros)
}

/** Formats USDC micro-units as dollars ("$1,234.56"), truncating sub-cent amounts. "—" when unknown. */
export function formatUsd(micros: string | bigint | undefined | null): string {
  if (micros == null) return '—'
  const n = BigInt(micros)
  const sign = n < 0n ? '−' : ''
  const cents = (n < 0n ? -n : n) / MICROS_PER_CENT
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}$${whole}.${String(cents % 100n).padStart(2, '0')}`
}

/** Basis points as a one-decimal percentage ("2.0"). */
export const bpsToPercent = (bps: number) => (bps / 100).toFixed(1)

/**
 * The gap between the Jupiter minimum and the CoinGecko value, signed for display. A minimum at or above the market
 * value is not a loss, so it never shows "−0.0%": under 0.05% either way is "No haircut", above market is "+x.x%".
 */
export function haircutLabel(lossBps: number): { text: string; note: string } {
  if (Math.abs(lossBps) < 5) return { text: 'No haircut', note: 'matches the listed price' }
  if (lossBps < 0) return { text: `+${bpsToPercent(-lossBps)}%`, note: 'above the listed price' }
  return { text: `−${bpsToPercent(lossBps)}%`, note: 'below the listed price' }
}

/** Shortens an address or signature for display: "So1111…11112". */
export const shorten = (value: string) => (value.length > 16 ? `${value.slice(0, 6)}…${value.slice(-5)}` : value)

/** ISO date `days` from now (YYYY-MM-DD). */
export const isoDateFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

/** Strict YYYY-MM-DD calendar date (rejects 2026-02-31). */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/** Token quantity as a user types it: up to 20 whole digits and 18 decimals. */
export const isTokenQuantity = (value: string) => /^(0|[1-9]\d{0,19})(\.\d{1,18})?$/.test(value)

export const bigMin = (a: bigint, b: bigint) => (a < b ? a : b)

type FeeFields = {
  signatureFeeLamports?: number | null
  prioritizationFeeLamports?: number | null
  rentFeeLamports?: number | null
}

/** Estimated SOL network cost of a quoted swap (signature + priority + rent), or null when the quote reports none. */
export function networkFeeSol(q: FeeFields): string | null {
  const parts = [q.signatureFeeLamports, q.prioritizationFeeLamports, q.rentFeeLamports].filter(
    (v): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0,
  )
  if (parts.length === 0) return null
  const lamports = parts.reduce((sum, v) => sum + v, 0)
  const whole = Math.floor(lamports / 1e9)
  const fraction = String(lamports % 1e9).padStart(9, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : String(whole)
}
