# PAYWISE v0.3.1: build verification and judge-path fixes

Baseline: v0.3.0 source candidate.

## Verified on 11 Dec 2026
- The official Solana Mobile `expo-web3js-wallet` template (from `solana-mobile/templates`) was scaffolded, its dependencies installed, and the PAYWISE overlay applied exactly as `scripts/bootstrap-android.sh` does.
- The template alone passes `tsc --noEmit`.
- The PAYWISE overlay initially failed with 8 TypeScript errors. All are fixed (see below), and `tsc --noEmit` now passes.
- `npx expo export --platform android` bundles the full app with Metro: 1,022 modules, no errors.
- Backend: 51/51 tests pass on Node 22 (50 existing + 1 new).

Not verified here: a Gradle build, a signed APK, running on a device or emulator, live CoinGecko/Jupiter/RPC credentials, or any mainnet transaction. Those remain release gates.

## Fixes
1. **React Native 0.88 compatibility.** `StatusBar` no longer accepts `backgroundColor` (edge-to-edge). The prop was removed.
2. **TypeScript compatibility in `wallet.ts`.** The `buffer` package's `Buffer` type is not assignable to `Uint8Array` under the template's TypeScript. Byte handling now uses plain `Uint8Array` views and a byte-equality helper. Runtime behaviour is unchanged.
3. **CoinGecko wallet balances call.** It now passes `?networks=solana`, as the documented examples do.
4. **CoinGecko attribution.** Plain "Data by CoinGecko API" text is replaced with a tappable "Data provided by CoinGecko" link to coingecko.com on every card that shows CoinGecko data, per the attribution guide.
5. **Readable source.** Mobile and backend source were formatted with the template's Prettier config (no logic changes) so judges can review it.

## New: signed compensation terms (judge-runnable signing)
Before this change, every PAYWISE signature needed either a real incoming transfer (payment claim) or a second wallet account (reserve proof). A judge using Fake Wallet could connect but could not reach a signing step.

- **Mobile:** after a live assessment, **Sign accepted terms with wallet** asks the wallet (via MWA `signMessages`) to sign:
  `PAYWISE offer acceptance v1 / recipient / payer or "-" / mint / token amount / minimum USDC / timestamp`
- **Backend:** `POST /v1/offer/accept` verifies the Ed25519 signature against the recipient's public key, rejects stale (>5 min) or self-paid terms, and returns a SHA-256 digest.
- **Sharing:** the signed text, signature and digest can be shared with the payer, so the agreed terms are provable.
- **Tests:** a new test covers a valid signature, tampered amount/minimum/mint, an expired acceptance, self-payment and an unknown payer.

No funds move, and it works with any MWA wallet, including Fake Wallet.
