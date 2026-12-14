/**
 * What a sent-but-unconfirmed transfer's on-chain status means. Pure, so the recovery rule is tested on its own.
 *
 * - `failed`: the network finalized it with an error. Nothing moved.
 * - `expired`: the finalized chain is past the transaction's last valid block height and the network explicitly has
 *   no record of the signature. Read in that order, any inclusion would already be finalized and visible, so the
 *   transfer was dropped (or never broadcast) and can never land. Nothing moved, and starting again is safe.
 * - `unknown`: anything else, including any malformed or incomplete RPC reply. Keep waiting; never write off a
 *   transfer that might still land.
 */
export type TransferOutcome = 'failed' | 'expired' | 'unknown'

export interface ObservedStatus {
  err: unknown
  confirmationStatus?: string | null
}

/** `statuses` is the raw `value` array of a single-signature `getSignatureStatuses` reply. */
export function transferOutcome(statuses: unknown, finalizedHeight: unknown, validUntil: number): TransferOutcome {
  if (!Array.isArray(statuses) || statuses.length !== 1) return 'unknown'
  const status: unknown = statuses[0]
  if (status === null) {
    const height = Number.isSafeInteger(finalizedHeight) ? (finalizedHeight as number) : -1
    return Number.isSafeInteger(validUntil) && validUntil > 0 && height > validUntil ? 'expired' : 'unknown'
  }
  if (typeof status !== 'object' || status === undefined || !('err' in status)) return 'unknown'
  const observed = status as ObservedStatus
  return observed.confirmationStatus === 'finalized' && observed.err ? 'failed' : 'unknown'
}
