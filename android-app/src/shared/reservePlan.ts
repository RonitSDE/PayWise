/**
 * Deadline-ordered reserve allocation, shared by the backend (live plans) and the app (demo plan).
 * Existing reserve covers bills first, earliest due date first; new proceeds fill the rest. Nothing is counted twice.
 * Inputs must already be validated: this module does arithmetic only. Dependency-free.
 */

export interface PlanBill {
  id: string
  due: string
  amount: string
}

export interface ReservePlanRow {
  id: string
  due: string
  amount: string
  existing: string
  allocate: string
  unfunded: string
}

export interface ReservePlan {
  rows: ReservePlanRow[]
  allocation: string
  remaining: string
  unfunded: string
  unusedReserve: string
}

const min = (a: bigint, b: bigint) => (a < b ? a : b)

export function allocateByDeadline(proceeds: bigint, existingReserve: bigint, bills: readonly PlanBill[]): ReservePlan {
  let income = proceeds
  let reserve = existingReserve
  let allocation = 0n
  let unfunded = 0n

  const rows = [...bills]
    .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id))
    .map((bill) => {
      const amount = BigInt(bill.amount)
      const fromReserve = min(reserve, amount)
      reserve -= fromReserve
      const fromIncome = min(income, amount - fromReserve)
      income -= fromIncome
      allocation += fromIncome
      const gap = amount - fromReserve - fromIncome
      unfunded += gap
      return {
        id: bill.id,
        due: bill.due,
        amount: bill.amount,
        existing: String(fromReserve),
        allocate: String(fromIncome),
        unfunded: String(gap),
      }
    })

  return {
    rows,
    allocation: String(allocation),
    remaining: String(income),
    unfunded: String(unfunded),
    unusedReserve: String(reserve),
  }
}
