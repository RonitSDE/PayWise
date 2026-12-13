/**
 * Input validators. Each one either returns a typed, normalized value or throws a 400 AppError, so request
 * handlers read as a list of guarantees instead of a list of checks.
 */
import { decodeBase58 } from '../../../shared/base58.ts'
import { ADDRESS_BYTES, SIGNATURE_BYTES, U64_MAX } from '../../../shared/constants.ts'
import { SIGNED_PROOF_FUTURE_SKEW_MS, SIGNED_PROOF_TTL_MS } from '../../../shared/messages.ts'
import { AppError, ensure } from './errors.ts'
import type { RiskPolicy } from './types.ts'

/** Decodes base58 or throws a 400 with the given code. */
export function base58Bytes(value: unknown, length: number, code = 'ENCODING'): Uint8Array {
  try {
    return decodeBase58(value, length)
  } catch {
    throw new AppError(code, 'Invalid base58 value')
  }
}

/** A 32-byte base58 Solana address. */
export function solanaAddress(value: unknown, code = 'ADDRESS'): string {
  try {
    decodeBase58(value, ADDRESS_BYTES)
  } catch {
    throw new AppError(code, 'Invalid Solana address')
  }
  return value as string
}

/** A 64-byte base58 transaction or message signature. */
export function signature(value: unknown, code = 'SIGNATURE'): string {
  base58Bytes(value, SIGNATURE_BYTES, code)
  return value as string
}

/** A u64 integer amount in base units, as a decimal string. Zero only when explicitly allowed. */
export function atomicAmount(value: unknown, { allowZero = false } = {}): bigint {
  ensure(typeof value === 'string' && /^\d{1,20}$/.test(value), 'AMOUNT', 'Invalid integer amount')
  const n = BigInt(value)
  ensure(n > 0n || allowZero, 'AMOUNT', 'Amount must be positive')
  ensure(n <= U64_MAX, 'AMOUNT', 'Amount too large')
  return n
}

/** Converts a human decimal quantity ("1.5") into base units for a token with `decimals`, exactly. */
export function toBaseUnits(quantity: unknown, decimals: number): string {
  ensure(
    typeof quantity === 'string' && /^(0|[1-9]\d{0,19})(\.\d{1,18})?$/.test(quantity),
    'QUANTITY',
    'Invalid quantity',
  )
  const [whole = '0', fraction = ''] = quantity.split('.')
  ensure(fraction.length <= decimals, 'PRECISION', 'Too many decimal places')
  const units = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0')
  return atomicAmount(String(units)).toString()
}

/** A millisecond timestamp signed by a wallet that is recent enough to accept. */
export function freshTimestamp(value: unknown, code: string, message: string, now = Date.now()): number {
  ensure(
    Number.isSafeInteger(value) &&
      (value as number) <= now + SIGNED_PROOF_FUTURE_SKEW_MS &&
      now - (value as number) <= SIGNED_PROOF_TTL_MS,
    code,
    message,
  )
  return value as number
}

/** A strict YYYY-MM-DD calendar date (rejects 2026-02-31). */
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/** A plain JSON object (not null, not an array). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Optional risk policy; field ranges are enforced where the policy is applied (assessOffer). */
export function riskPolicy(value: unknown): RiskPolicy | undefined {
  if (value === undefined || value === null) return undefined
  ensure(isRecord(value), 'POLICY', 'Invalid policy')
  return { maxLossBps: value.maxLossBps as number | undefined, minLiquidity: value.minLiquidity as number | undefined }
}
