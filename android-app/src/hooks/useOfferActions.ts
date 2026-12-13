/** The offer check (verdict), signed terms, and the share actions around them. */
import type React from 'react'
import { Platform, Share, type View } from 'react-native'
import * as Sharing from 'expo-sharing'
import { captureRef } from 'react-native-view-shot'
import { PublicKey } from '@solana/web3.js'
import { paymentRequestText, signedTermsText, usdcCounterofferText, verdictText } from '../domain/shareText'
import type { Quote } from '../domain/types'
import { paywiseApi } from '../services/api/paywiseApi'
import { signText } from '../services/wallet/walletService'
import { SignedMessage, UNKNOWN_PAYER } from '../shared/messages'
import { CLEARED_ASSESSMENT } from '../state/appState'
import { hapticSuccess, useAppStore } from '../state/AppStore'
import { isSeekerProofFresh, policyOf } from '../state/selectors'

/** `verdictRef` is the verdict card to capture when sharing it as an image; without it, sharing falls back to text. */
export function useOfferActions(verdictRef?: React.RefObject<React.ComponentRef<typeof View> | null>) {
  const { state, update, run } = useAppStore()
  const { owner, mint, quantity, quote, sender } = state

  return {
    assess: () =>
      run('Checking live market evidence…', async () => {
        update({ ...CLEARED_ASSESSMENT, acceptance: null })
        const assessed = await paywiseApi.assess(mint, quantity, policyOf(state))
        update({ quote: assessed })
        // Intelligence is supporting evidence: its absence never blocks the verdict.
        const intel = await paywiseApi.intelligence(mint).catch(() => null)
        update({ intel })
      }),

    /** The recipient signs the exact token, quantity and minimum USDC they accept. No funds move. */
    signTerms: () =>
      run('Signing accepted terms…', async () => {
        if (!owner || !quote) throw new Error('Connect wallet and assess the offer first.')
        const payer = sender.trim() || UNKNOWN_PAYER
        if (payer !== UNKNOWN_PAYER) {
          new PublicKey(payer)
          if (payer === owner) throw new Error('Payer and recipient must differ.')
        }
        const terms = { owner, payer, mint, amount: quote.amount, minimum: quote.assessment.minimum, at: Date.now() }
        const message = SignedMessage.offerAcceptance(terms)
        const authorization = await signText(owner, message)
        const accepted = await paywiseApi.acceptOffer({
          ...terms,
          payer: payer === UNKNOWN_PAYER ? undefined : payer,
          authorization,
        })
        update({ acceptance: { ...accepted, message, authorization } })
        hapticSuccess()
      }),

    shareTerms: () =>
      run('Opening share sheet…', async () => {
        if (!state.acceptance) throw new Error('Sign the accepted terms first.')
        const seeker = isSeekerProofFresh(state, Date.now()) ? state.seekerProof : null
        await Share.share({ message: signedTermsText(state.acceptance, seeker) })
      }),

    /** Shares the verdict card as an image where possible, falling back to text. */
    shareVerdict: (q: Quote) =>
      run('Preparing verdict card…', async () => {
        const message = verdictText(q)
        if (Platform.OS !== 'web' && verdictRef?.current) {
          try {
            const uri = await captureRef(verdictRef, { format: 'png', quality: 1, result: 'tmpfile' })
            if (await Sharing.isAvailableAsync()) {
              await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: message })
              return
            }
          } catch {
            /* fall through to text */
          }
        }
        await Share.share({ message })
      }),

    requestUsdc: (q: Quote) =>
      run('Preparing counteroffer…', async () => {
        await Share.share({ message: usdcCounterofferText(q, owner) })
      }),

    sharePaymentRequest: () =>
      run('Opening share sheet…', async () => {
        if (!owner || !quote) throw new Error('Connect wallet and assess first.')
        await Share.share({ message: paymentRequestText(owner, quantity, mint, quote.market.symbol) })
      }),
  }
}
