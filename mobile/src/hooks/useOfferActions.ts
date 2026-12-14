/** The offer check (verdict), signed terms, and the share actions around them. */
import { useEffect } from 'react'
import type React from 'react'
import { Platform, Share, type View } from 'react-native'
import * as Sharing from 'expo-sharing'
import { captureRef } from 'react-native-view-shot'
import { PublicKey } from '@solana/web3.js'
import { paymentRequestText, signedTermsText, usdcCounterofferText, verdictText } from '../domain/shareText'
import { requireCurrent, SIGNING_SECONDS } from '../domain/payday'
import type { Quote } from '../domain/types'
import { paywiseApi } from '../services/api/paywiseApi'
import { signText } from '../services/wallet/walletService'
import { SignedMessage, UNKNOWN_PAYER } from '../shared/messages'
import { hapticSuccess, useAppStore } from '../state/AppStore'
import { isSeekerProofFresh, policyOf } from '../state/selectors'

/** `verdictRef` is the verdict card to capture when sharing it as an image; without it, sharing falls back to text. */
export function useOfferActions(verdictRef?: React.RefObject<React.ComponentRef<typeof View> | null>) {
  const { state, update, commit, run } = useAppStore()
  const { owner, mint, quantity, quote, sender } = state

  // A slow market history call must not consume the signing window.
  useEffect(() => {
    if (!quote) return
    let active = true
    void paywiseApi.intelligence(mint).then(intel => {
      if (active && intel.mint === mint) update({ intel })
    }).catch(() => { /* Keep unavailable fields explicit. */ })
    return () => { active = false }
  }, [quote, mint, update])

  return {
    assess: () =>
      run('Checking the real price…', async () => {
        const assessed = await paywiseApi.assess(mint, quantity, policyOf(state))
        update({ quote: assessed, intel: null })
      }),

    /** The recipient signs the exact token, quantity and minimum USDC they accept. No funds move. */
    signTerms: () =>
      run('Waiting for your wallet…', async () => {
        if (!owner || !quote) throw new Error('Check the offer first.')
        requireCurrent(quote, true, SIGNING_SECONDS)
        const payer = sender.trim() || UNKNOWN_PAYER
        if (payer !== UNKNOWN_PAYER) {
          new PublicKey(payer)
          if (payer === owner) throw new Error('The payer and you must be different wallets.')
        }
        const terms = { owner, payer, mint, amount: quote.amount, minimum: quote.assessment.minimum, at: Date.now() }
        const message = SignedMessage.offerAcceptance(terms)
        // No second expiry check here: the user approved these exact terms while the quote was current, and an
        // approval that takes longer than the quote's life must not be thrown away. No funds move when signing.
        const authorization = await signText(owner, message)
        const accepted = await paywiseApi.acceptOffer({
          ...terms,
          payer: payer === UNKNOWN_PAYER ? undefined : payer,
          authorization,
        })
        await commit({ acceptance: { ...accepted, message, authorization } })
        hapticSuccess()
      }),

    shareTerms: () =>
      run('Opening share sheet…', async () => {
        if (!state.acceptance) throw new Error('Sign the terms first.')
        const seeker = isSeekerProofFresh(state, Date.now()) ? state.seekerProof : null
        await Share.share({ message: signedTermsText(state.acceptance, seeker) })
      }),

    /** Shares the verdict card as an image where possible, falling back to text. */
    shareVerdict: (q: Quote) =>
      run('Getting your result ready…', async () => {
        requireCurrent(q)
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
      run('Preparing your USDC request…', async () => {
        requireCurrent(q)
        await Share.share({ message: usdcCounterofferText(q, owner) })
      }),

    sharePaymentRequest: () =>
      run('Opening share sheet…', async () => {
        if (!owner || !quote) throw new Error('Check the offer first.')
        requireCurrent(quote, true)
        await Share.share({ message: paymentRequestText(owner, quantity, mint, quote.market.symbol) })
      }),
  }
}
