/** Getting paid: Payday Radar watch control and verified income claims. */
import { PublicKey } from '@solana/web3.js'
import { paywiseApi } from '../services/api/paywiseApi'
import { notify, requestNotificationPermission } from '../services/notifications'
import { getOrCreateClaimSecret } from '../services/storage/claimSecrets'
import { signText } from '../services/wallet/walletService'
import { SignedMessage } from '../shared/messages'
import { hapticSuccess, useAppStore } from '../state/AppStore'

/** Start the watch a minute early so a payment sent just before tapping is not missed. */
const WATCH_LEAD_MS = 60_000

export function usePaydayActions() {
  const { state, update, commit, run } = useAppStore()
  const { owner, sender, mint, quote } = state

  return {
    startRadar: () =>
      run('Starting to watch…', async () => {
        if (!owner || !sender || !quote || state.payment)
          throw new Error('Check the offer and enter who is paying you first.')
        new PublicKey(owner)
        new PublicKey(sender)
        if (owner === sender) throw new Error('The payer and you must be different wallets.')
        void requestNotificationPermission()
        update({
          radar: null,
          sig: '',
          radarStatus: 'Watching for the payment…',
          watch: {
            owner,
            sender,
            mint,
            amount: quote.amount,
            since: Math.floor(Date.now() / 1000) * 1000 - WATCH_LEAD_MS,
          },
        })
      }),

    stopRadar: () => update({ watch: null, radar: null, radarStatus: 'Stopped watching.' }),

    /** The recipient signs a claim bound to a device-held secret, so the payment counts once, for this journey. */
    verifyPayment: () =>
      run('Confirming the payment…', async () => {
        if (!owner || !quote) throw new Error('Check the offer first.')
        const signature = state.sig.trim()
        if (state.history.some((h) => h.signature === signature))
          throw new Error("You've already recorded this payment.")
        const claim = await getOrCreateClaimSecret(owner, mint, signature)
        const terms = { signature, owner, sender, mint, amount: quote.amount, claim }
        const authorization = await signText(owner, SignedMessage.paymentClaim(terms))
        const payment = await paywiseApi.verifyPayment({ ...terms, authorization })
        hapticSuccess()
        await commit({ payment, watch: null, radar: null })
        await notify('Payment confirmed', 'A finalized Solana payment is ready to review.')
        update({ tab: 'reserve' })
      }),
  }
}
