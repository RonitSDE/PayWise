# PAYWISE v0.6.2 — fixes from Solana Mobile's agent skills

Based on v0.6.1. Checked the build against Solana Mobile's official agent skills (seeker-connect, seeker-genesis-token, solana-mobile-wallet, seeker-domains). No new features.

## Fixes
- **Readable wallet errors** (`mobile/src/errors.ts`). Cancelling in the wallet now shows "Cancelled in your wallet. Nothing was signed or sent." instead of a raw exception. A phone with no MWA wallet now says so and names wallets to install; the skills note this failure is otherwise invisible and looks like a dead button. Seeker Connect codes `association-failed`, `session-closed` and `not-configured` get plain messages; `session-closed` warns to check status before retrying.
- **Seeker session survives restart.** On launch the app calls `SeekerConnect.restore()` (no wallet launch) so signing keeps using Seeker Connect after a restart, as the skill recommends.

## Confirmed already correct
- Seeker Connect: https identity URI, `firstConnectWalletBaseUri` left unset, native button given an explicit 56 height, configure called from a mounted screen.
- Seeker Genesis Token: server-issued, single-use, 5-minute nonce; key derived from the address server-side; official `@solana-mobile/skr-genesis-token` package; nothing decided client-side. PAYWISE only shows a badge, so no claim records are needed.

## Not added
- `.skr` names (`@solana-mobile/skr-domain`): needs a WebCrypto polyfill on the phone or a backend proxy whose reverse lookup uses `getProgramAccounts`, which many RPC providers restrict. Low judging value for the risk this close to submission.

## Checks run
Backend 55/55, `tsc --noEmit` clean, Prettier clean, Android bundle (1,036 modules), error-mapping spot checks.
