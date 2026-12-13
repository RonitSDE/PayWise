/** Connecting a wallet, Seeker verification and CoinGecko wallet evidence. */
import { paywiseApi } from '../services/api/paywiseApi'
import { connectWallet, connectWithSeeker, signText } from '../services/wallet/walletService'
import { hapticSuccess, useAppStore } from '../state/AppStore'
import { isLocked } from '../state/selectors'

export function useWalletActions() {
  const { state, update, run } = useAppStore()

  /** This device keeps one wallet's journey; switching wallets mid-journey would orphan its history. */
  function adoptWallet(address: string) {
    if (state.owner && address !== state.owner) {
      throw new Error(
        isLocked(state) || state.watch
          ? 'Reconnect the original wallet to recover the active journey.'
          : 'This device is linked to the original PAYWISE wallet. Use that wallet to preserve your local history.',
      )
    }
    update({ owner: address })
    hapticSuccess()
  }

  return {
    connect: () => run('Connecting secure wallet…', async () => adoptWallet(await connectWallet())),

    connectSeeker: () => run('Connecting Seeker wallet…', async () => adoptWallet(await connectWithSeeker())),

    /** One-time challenge proves wallet control; the backend then checks mainnet for a Seeker Genesis Token. */
    verifySeeker: () =>
      run('Checking for a Seeker Genesis Token…', async () => {
        if (!state.owner) throw new Error('Connect your wallet first.')
        const challenge = await paywiseApi.seekerChallenge(state.owner)
        const authorization = await signText(state.owner, challenge.message)
        const proof = await paywiseApi.seekerVerify(state.owner, challenge.nonce, authorization)
        update({ seekerProof: proof })
        if (proof.verified) hapticSuccess()
      }),

    loadWalletEvidence: () =>
      run('Loading CoinGecko wallet data…', async () => {
        const evidence = await paywiseApi.walletEvidence(state.owner)
        update({ walletInfo: `${evidence.data.length} wallet records returned · ${evidence.source}` })
      }),
  }
}
