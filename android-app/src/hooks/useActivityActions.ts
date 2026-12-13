/** Receipts: share finalized links and archive a completed payday. */
import { Share } from 'react-native'
import { receiptsText } from '../domain/shareText'
import type { ArchivedReceipt, Receipt } from '../domain/types'
import { CLEARED_JOURNEY } from '../state/appState'
import { useAppStore } from '../state/AppStore'

export function useActivityActions() {
  const { state, commit, update, run } = useAppStore()
  const { payment, swap, receipt } = state

  const completedReceipts = (): [string, Receipt][] => [
    ...(payment ? [['Incoming payment', payment] as [string, Receipt]] : []),
    ...(swap ? [['Conversion', swap] as [string, Receipt]] : []),
    ...(receipt ? [['Reserve transfer', receipt] as [string, Receipt]] : []),
  ]

  return {
    shareReceipts: () =>
      run('Preparing receipt…', async () => {
        if (!payment) throw new Error('Verify a payment first.')
        await Share.share({ message: receiptsText(completedReceipts()) })
      }),

    archive: () =>
      run('Archiving payment journey…', async () => {
        if (!payment || state.reservePending || (state.orderId && !swap))
          throw new Error('Resolve pending transactions before archiving.')
        const archived: ArchivedReceipt[] = completedReceipts().map(([title, r]) => ({
          title,
          signature: r.signature,
          amount: r.amount,
        }))
        await commit({ ...CLEARED_JOURNEY, history: [...state.history, ...archived] })
        update({ tab: 'offer' })
      }),
  }
}
