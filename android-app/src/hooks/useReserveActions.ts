/** Convert to USDC, then reserve for bills: swap, plan, ownership proof, transfer and finality checks. */
import { Alert } from 'react-native'
import { formatUsd, networkFeeSol } from '../domain/format'
import { paywiseApi } from '../services/api/paywiseApi'
import { notify } from '../services/notifications'
import { finalizedOutcome, isSeparateUserWallet, transferToReserve } from '../services/wallet/reserveTransfer'
import { signOrder, signText } from '../services/wallet/walletService'
import { SignedMessage } from '../shared/messages'
import { hapticSuccess, useAppStore } from '../state/AppStore'
import { isReserveProven, policyOf, settledProceeds, signedMinimumAbove } from '../state/selectors'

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

const CLEARED_RESERVE_TRANSFER = {
  reservePending: false,
  reserveSig: '',
  reserveAmount: '',
  reserveDest: '',
  reserveValidUntil: 0,
} as const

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
      run('Checking your savings wallet…', async () => {
        if (!owner || !payment) throw new Error('Confirm a payment first.')
        if (!isSeparateUserWallet(owner, reserve)) throw new Error('Use a different wallet that you own.')
        update({ plan: null })
        await freshPlan()
      }),

    executeSwap: () =>
      run('Getting a fresh price…', async () => {
        if (!owner || !quote || !payment || !quote.assessment.allowed)
          throw new Error('Refresh the price and confirm your payment first.')
        if (state.orderId || swap) throw new Error('Finish the conversion already in progress first.')
        const order = await paywiseApi.createOrder({
          owner,
          mint,
          quantity,
          policy: policyOf(state),
          approvedMinimum: quote.assessment.minimum,
        })
        if (order.amount !== payment.amount)
          throw new Error("The conversion amount doesn't match your payment. Refresh and try again.")
        const fee = networkFeeSol(order.quote)
        const sponsored = !!order.feePayer && order.feePayer !== owner
        const signedMinimum = signedMinimumAbove(state, { mint, amount: order.amount, minimum: order.assessment.minimum })
        const proceed = await confirm(
          signedMinimum ? 'Below your signed terms' : 'Review refreshed swap',
          (signedMinimum
            ? `The minimum is now ${formatUsd(order.assessment.minimum)} USDC, below the ${formatUsd(signedMinimum)} ` +
              'USDC in the terms you signed. Continue only if you accept the lower amount.\n\n'
            : '') +
            `Sell ${quantity} ${order.market.symbol}\nExpected ${formatUsd(order.assessment.expected)} USDC\n` +
            `Minimum ${formatUsd(order.assessment.minimum)} USDC\n` +
            (order.maxSolOverhead ? 'SOL reconciliation overhead bound: 0.01 SOL (fees/rent).\n' : '') +
            (sponsored
              ? "This route's network fee is paid by its fee payer, not from your SOL.\n"
              : fee
                ? `Estimated network fee: ~${fee} SOL, paid from your SOL (not your USDC).\n`
                : 'Network fees are paid from your SOL.\n') +
            'The swap fails rather than pay out less than the minimum. Review the exact transaction in your wallet before signing.',
          signedMinimum ? 'Accept lower amount' : 'Open wallet',
        )
        if (!proceed) return
        const signed = await signOrder(owner, order.quote.transaction)
        await commit({ orderId: order.id })
        const result = await paywiseApi.execute(order.id, signed)
        if (!result.signature)
          throw new Error("We couldn't tell if it went through. Check your wallet history before trying again.")
        await commit({ swapSig: result.signature })
        update({ notice: 'Conversion sent. Check below that it finished.' })
      }),

    verifySwap: () =>
      run('Checking the conversion…', async () => {
        const status = await paywiseApi.orderStatus(state.orderId)
        if (status.status === 'expired' || status.status === 'failed') {
          await commit({ orderId: '', swapSig: '' })
          update({ notice: "The last conversion didn't go through. Refresh the price and try again." })
          return
        }
        if (status.signature && !state.swapSig) await commit({ swapSig: status.signature })
        const settled = await paywiseApi.verifySwap(state.orderId, status.signature || state.swapSig || undefined)
        hapticSuccess()
        await commit({ swap: settled, plan: null })
        await notify('Converted to USDC', `${formatUsd(settled.amount)} USDC received.`)
      }),

    /** The reserve wallet signs a statement naming the income wallet; the backend verifies it. */
    proveReserve: () =>
      run('Confirming your savings wallet…', async () => {
        if (!owner || !reserve || reserve === owner) throw new Error('Enter your savings wallet address first.')
        if (!isSeparateUserWallet(owner, reserve)) throw new Error('Use a different wallet that you own.')
        const at = Date.now()
        const authorization = await signText(reserve, SignedMessage.reserveOwnership({ owner, reserve, at }))
        const reserveProof = await paywiseApi.proveReserve({ owner, reserve, at, authorization })
        update({
          reserveProof,
          notice: 'Savings wallet confirmed. Switch back to your main wallet to move money.',
        })
      }),

    fundReserve: () =>
      run('Preparing the transfer…', async () => {
        if (state.reservePending || state.receipt || !plan || !owner || !reserve || BigInt(plan.allocation) <= 0n)
          throw new Error('Tap “Plan by due date” first.')
        if (!isReserveProven(state)) throw new Error('Confirm your savings wallet again first.')
        // Re-plan against the live balance: the reserve may have changed since the user reviewed it.
        const next = await freshPlan()
        if (next.allocation !== plan.allocation)
          throw new Error('Your savings balance changed. Check the updated plan.')
        const proceed = await confirm(
          'Confirm reserve wallet',
          `Transfer ${formatUsd(next.allocation)} USDC to:\n${reserve}\n` +
            'Only continue if you control this address. This reserves funds, it does not pay bills.',
          'Continue',
        )
        if (!proceed) return
        await transferToReserve(owner, reserve, next.allocation, (signature, reserveValidUntil) =>
          commit({
            reserveSig: signature,
            reservePending: true,
            reserveAmount: next.allocation,
            reserveDest: reserve,
            reserveValidUntil,
          }),
        )
      }),

    verifyReserveFunding: () =>
      run('Checking the transfer…', async () => {
        const outcome = await finalizedOutcome(state.reserveSig, state.reserveValidUntil)
        if (outcome !== 'unknown') {
          await commit({ ...CLEARED_RESERVE_TRANSFER, plan: null })
          update({
            notice:
              outcome === 'failed'
                ? "The transfer didn't go through. Refresh the plan and try again."
                : 'The transfer never reached the network, so nothing moved. Refresh the plan and try again.',
          })
          return
        }
        const receipt = await paywiseApi.verifyReserve({
          owner,
          reserve: state.reserveDest,
          amount: state.reserveAmount,
          signature: state.reserveSig,
        })
        hapticSuccess()
        await commit({ receipt, reservePending: false, reserveValidUntil: 0, plan: null })
        const balance = await paywiseApi.reserveBalance(state.reserveDest)
        update({ reserveBalance: balance.amount })
        await notify('Moved to savings', `${formatUsd(receipt.amount)} USDC moved to your designated reserve.`)
        update({ tab: 'activity' })
      }),
  }
}
