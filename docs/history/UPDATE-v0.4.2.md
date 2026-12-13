# PAYWISE v0.4.2 — Seeker Connect

Based on v0.4.1. Source release; nothing here has run on a device.

## Changes
- Added optional Seeker Connect (`@solana-mobile/seeker-connect-react-native` 0.2.0) in `mobile/src/seeker.ts`. When the device reports a certified wallet, the home connect card shows the native "Connect with Seeker" button; signing for that session goes through `SeekerConnect.signMessages` / `signTransactions`. Mobile Wallet Adapter remains the default and fallback.
- `wallet.ts` now routes signing through one helper that checks the connected account and the returned transaction message on both paths.
- Seeker badge uses the documented check `Platform.constants.Model === 'Seeker'` (spoofable, cosmetic only).
- Typecheck passes and the Android bundle builds (1,028 modules) in the official template scaffold. Backend 53/53.

## Not verified / not done
- Not run on a Seeker or any device. Check: button appears on a Seeker, connect works, terms signing works, swap and reserve transfer sign and confirm; and that MWA/Fake Wallet still works on a non-Seeker.
- Needs a development build with compileSdk 36, AGP 8.9.1+, Kotlin 2.0+ (package README). Confirm the template's Gradle versions meet this when you build.
- Requires an https dapp URI: set `EXPO_PUBLIC_API_URL` (your deployed backend) or `EXPO_PUBLIC_DAPP_URL`.
- Seeker Genesis Token verification (SIWS + `@solana-mobile/skr-genesis-token` on the backend) and SKR features are not implemented.
- The Seeker Connect relay domain is not set anywhere; the SDK default is used.
