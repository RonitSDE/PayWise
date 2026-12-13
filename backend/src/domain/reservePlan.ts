/**
 * Validates a plan request, then delegates the arithmetic to the shared allocator (the same code the app's demo uses).
 */
import { allocateByDeadline, type ReservePlan } from '../../../shared/reservePlan.ts'
import { ensure } from './errors.ts'
import type { Bill } from './types.ts'
import { atomicAmount, isCalendarDate, isRecord } from './validation.ts'

export const MAX_BILLS = 50

function validateBills(bills: unknown): Bill[] {
  ensure(Array.isArray(bills) && bills.length <= MAX_BILLS, 'BILLS', 'Invalid bills')
  const seen = new Set<string>()
  for (const bill of bills) {
    ensure(
      isRecord(bill) && typeof bill.id === 'string' && !seen.has(bill.id) && isCalendarDate(bill.due),
      'BILLS',
      'Invalid or duplicate bill',
    )
    atomicAmount(bill.amount)
    seen.add(bill.id)
  }
  return bills as Bill[]
}

export function planReserve(proceeds: unknown, existingReserve: unknown, bills: unknown): ReservePlan {
  return allocateByDeadline(
    atomicAmount(proceeds, { allowZero: true }),
    atomicAmount(existingReserve ?? '0', { allowZero: true }),
    validateBills(bills),
  )
}
