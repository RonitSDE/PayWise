/** Convert to USDC, then reserve for bills: swap, plan, ownership proof, transfer and finality checks. */
import { Alert } from 'react-native'
import { formatUsd } from '../domain/format'
import { paywiseApi } from '../services/api/paywiseApi'
import { notify } from '../services/notifications'
import { finalizedOutcome, isSeparateUserWallet, transferToReserve } from '../services/wallet/reserveTransfer'
import { signOrder, signText } from '../services/wallet/walletService'
import { SignedMessage } from '../shared/messages'
import { hapticSuccess, useAppStore } from '../state/AppStore'
import { isReserveProven, policyOf, settledProceeds } from '../state/selectors'

/** Shows a blocking confirmation and resolves true only when the user continues. */
const confirm = (title: string, message: string, proceedLabel: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: proceedLabel, onPress: () => resolve(true) },
      ],
      { cancelable: false },
    ),
  )

const CLEARED_RESERVE_TRANSFER = { reservePending: false, reserveSig: '', reserveAmount: '', reserveDest: '' } as const

export function useReserveActions() {
  const { state, update, commit, run } = useAppStore()
  const { owner, mint, quantity, quote, payment, swap, reserve, bills, plan } = state

  async function freshPlan() {
    const balance = await paywiseApi.reserveBalance(reserve)
    const next = await paywiseApi.plan(settledProceeds(state) ?? '0', balance.amount, bills)
    update({ reserveBalance: balance.amount, plan: next })
    return next
  }

  return {
    refreshPlan: () =>
      run('Reading verified reserve balance…', async () => {
        if (!owner || !payment) throw new Error('Verify payment first.')
        if (!isSeparateUserWallet(owner, reserve)) throw new Error('Use a separate wallet you control.')
        update({ plan: null })
        await freshPlan()
      }),

    executeSwap: () =>
      run('Preparing a fresh executable order…', async () => {
        if (!owner || !quote || !payment || !quote.assessment.allowed)
          throw new Error('Fresh eligible quote and verified payment required.')
        if (state.orderId || swap) throw new Error('Recover the existing order first.')
        const order = await paywiseApi.createOrder({
          owner,
          mint,
          quantity,
          policy: policyOf(state),
          approvedMinimum: quote.assessment.minimum,
        })
        if (order.amount !== payment.amount) throw new Error('Order input differs from verified payment.')
        const proceed = await confirm(
          'Review refreshed swap',
          `Sell ${quantity} ${order.market.symbol}\nExpected ${formatUsd(order.assessment.expected)} USDC\n` +
            `Minimum ${formatUsd(order.assessment.minimum)} USDC\n` +
            (order.maxSolOverhead ? 'SOL reconciliation overhead bound: 0.01 SOL (fees/rent).\n' : '') +
            'Network fees may apply. Review exact wallet transaction before signing.',
          'Open wallet',
        )
        if (!proceed) return
        const signed = await signOrder(owner, order.quote.transaction)
        await commit({ orderId: order.id })
        const result = await paywiseApi.execute(order.id, signed)
        if (!result.signature)
          throw new Error('Submission outcome uncertain. Inspect wallet history; do not submit again.')
        await commit({ swapSig: result.signature })
        update({ notice: 'Swap submitted. Check finality below; this is not yet a receipt.' })
      }),

    verifySwap: () =>
      run('Checking swap finality…', async () => {
        const status = await paywiseApi.orderStatus(state.orderId)
        if (status.status === 'expired' || status.status === 'failed') {
          await commit({ orderId: '', swapSig: '' })
          update({ notice: 'Previous order closed without successful settlement. Refresh quote before retrying.' })
          return
        }
        if (status.signature && !state.swapSig) await commit({ swapSig: status.signature })
        const settled = await paywiseApi.verifySwap(state.orderId, status.signature || state.swapSig || undefined)
        hapticSuccess()
        await commit({ swap: settled, plan: null })
        await notify('Conversion finalized', `${formatUsd(settled.amount)} USDC received.`)
      }),

    /** The reserve wallet signs a statement naming the income wallet; the backend verifies it. */
    proveReserve: () =>
      run('Proving reserve wallet control…', async () => {
        if (!owner || !reserve || reserve === owner) throw new Error('Enter a separate reserve wallet first.')
        if (!isSeparateUserWallet(owner, reserve)) throw new Error('Use a separate wallet you control.')
        const at = Date.now()
        const authorization = await signText(reserve, SignedMessage.reserveOwnership({ owner, reserve, at }))
        const reserveProof = await paywiseApi.proveReserve({ owner, reserve, at, authorization })
        update({
          reserveProof,
          notice: 'Reserve ownership verified. Switch back to your income wallet before funding.',
        })
      }),

    fundReserve: () =>
      run('Reviewing reserve transfer…', async () => {
        if (state.reservePending || state.receipt || !plan || !owner || !reserve || BigInt(plan.allocation) <= 0n)
          throw new Error('Refresh the funding plan first.')
        if (!isReserveProven(state)) throw new Error('Prove ownership of your reserve wallet again before funding.')
        // Re-plan against the live balance: the reserve may have changed since the user reviewed it.
        const next = await freshPlan()
        if (next.allocation !== plan.allocation) throw new Error('Reserve changed. Review the updated plan.')
        const proceed = await confirm(
          'Confirm reserve wallet',
          `Transfer ${formatUsd(next.allocation)} USDC to:\n${reserve}\n` +
            'Only continue if you control this address. This reserves funds, it does not pay bills.',
          'Continue',
        )
        if (!proceed) return
        await transferToReserve(owner, reserve, next.allocation, (signature) =>
          commit({ reserveSig: signature, reservePending: true, reserveAmount: next.allocation, reserveDest: reserve }),
        )
      }),

    verifyReserveFunding: () =>
      run('Reconciling finalized reserve…', async () => {
        if ((await finalizedOutcome(state.reserveSig)) === 'failed') {
          await commit({ ...CLEARED_RESERVE_TRANSFER, plan: null })
          update({ notice: 'Reserve transfer failed onchain. Refresh plan before retrying.' })
          return
        }
        const receipt = await paywiseApi.verifyReserve({
          owner,
          reserve: state.reserveDest,
          amount: state.reserveAmount,
          signature: state.reserveSig,
        })
        hapticSuccess()
        await commit({ receipt, reservePending: false, plan: null })
        const balance = await paywiseApi.reserveBalance(state.reserveDest)
        update({ reserveBalance: balance.amount })
        await notify('Reserve transfer verified', `${formatUsd(receipt.amount)} USDC moved to your designated reserve.`)
        update({ tab: 'activity' })
      }),
  }
}
