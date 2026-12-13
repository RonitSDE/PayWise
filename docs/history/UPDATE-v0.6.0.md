# PAYWISE v0.6.0 — verdict-first, shareable, Seeker-aware

Based on v0.5.0. Source release; no APK has been built and nothing here has run on a device or against live services.

## Changes
- **Verdict first.** The welcome screen's main button is now "Check an offer · no wallet needed", which opens the live offer check directly. Connecting a wallet is the second option; the demo is a text link. The welcome screen names the audience: freelancers, contributors and grant recipients paid in Solana tokens.
- **Lighter journey.** After a verdict, the payment, conversion and reserve steps stay hidden behind one optional card ("Getting paid in this token?") until the user opens it, a payment exists or a watch is active.
- **Share this verdict.** The verdict card (market price, executable minimum, haircut, timestamp, attribution) is captured as an image with `react-native-view-shot` and shared with `expo-sharing`; it falls back to text if capture fails. Live mode only.
- **No dead buttons without a wallet.** "Sign accepted terms" becomes "Connect wallet to sign terms" until a wallet is connected; "Share payment request" is hidden until then.
- **Seeker Genesis Token verification.** New backend routes `/v1/seeker/challenge` and `/v1/seeker/verify`: single-use 5-minute nonce, Ed25519 signature check, then `getSeekerGenesisTokens` from `@solana-mobile/skr-genesis-token` on the backend RPC. The app shows "Verify Seeker ownership" on the connected-wallet card, a "◆ SEEKER ✓" header badge when verified, and adds the Genesis Token number to shared signed terms. Nonces live in memory, so run one backend instance.
- **SKR quick-pick** on the offer screen, using the mint published in Solana Mobile's docs.
- Backend now has dependencies (`@solana-mobile/skr-genesis-token` 1.0.1, `@solana/kit` 8.6.0, exact versions, lockfile committed); CI runs `npm ci` before tests.
- Versions 0.6.0, default `versionCode` 600.

## Not done
- **Background Payday Radar.** Android only runs background jobs every 15 minutes or more, at the system's discretion, so it can't be shown reliably in a demo. Radar still runs only while the app is open, and the app says so.
- SKR staking or governance features.

## Checks run
Backend 54/54 (new test: valid proof, single-use nonce, wallet without SGT, wrong signer, unknown nonce). `tsc --noEmit` clean, Prettier clean, Android bundle builds (1,035 modules). Web render of welcome, offer, verdict and the optional next-step card with mocked API responses: no runtime errors. Mock data was only for layout and is not evidence.

## Must be tested on device
Share card image on Android, Seeker verification with a real Seeker wallet (and a wallet without one), SKR verdict with live CoinGecko and Jupiter data, and the full judge path starting from "Check an offer".
