# PAYWISE v0.3.0 — competition release candidate

Baseline: v0.2.0 hardened source. This release modifies actual backend and mobile code. It is not an installable APK or a verified production deployment.

## Implemented
- `backend/src/intelligence.mjs`: bounded, coalesced foreground payment detection using finalized payer signature history and the existing exact direct-transfer / net-delta verifier. A watch starts with a one-minute lookback; expiry 24 hours, latest 12 signatures only. A busy payer, partial RPC data, or app termination may cause missed payments. Matching is not invoice uniqueness: multiple exact transfers require user selection. Registry rejects duplicate claims. The radar endpoint also filters already claimed matches; as the endpoint is public, this can reveal claim status for known public transfer parameters. Authenticate it before production.
- `providers.mjs` and `/v1/intelligence`: four supplemental CoinGecko calls (token pools, info, hourly OHLCV, token trades), coalescing, one-minute cache, global upstream request budget. Computes sampled pool concentration, reported top-ten holder share with timestamp, observed high/low range from completed hourly candles, sampled sell-volume share, and reported mint/freeze authority. Missing, stale or malformed evidence remains unknown; warnings are contextual, not fraud classification. Thresholds are product heuristics (80% pool share, 50% holder share, 20% historical range, 70% sampled sell share with 10+ trades); not official CoinGecko risk ratings. No additional data silently becomes a hard trading gate; the existing exact liquidity/loss policy remains authoritative. Actual API response shape, tier access, price denomination and trade direction must be validated against live credentials. Pool share is of sampled pools only; not share of entire market.
- `/v1/reserve/proof`: Ed25519 signature over owner, reserve and timestamp, five-minute expiry, future-skew allowance 5 seconds. Mobile must prove destination control and switch back to income account before funding. This is a client-enforced check, not a Solana-level spending restriction; an alternative client can send its own direct transfer without proof. No custody.
- Native SOL receipt reconciliation rejects net debit above input + 0.01 SOL overhead. This is a post-settlement reconciliation guard, not an onchain fee cap or pre-signature audit of every route instruction. Legitimate routes above it require review; user must inspect wallet signing screen. Older orders get the same default.
- SecureStore migration for payment claim secrets; keep secret when archiving to preserve exact retries. Full journey still uses AsyncStorage; loss of device/keystore prevents exact retry unless recovery data is retained. Cross-device journey recovery remains open.
- Mobile: radar start/stop, active-app polling, generic notification with review navigation on warm tap, manual fallback; contextual market signals and reserve shortfall; safe-to-spend view labelled as projected or realized payday remainder, not total wallet balance; native share sheet for finalized links. Public receipt links can reveal wallet details. Optional native widget with private SharedPreferences, explicit display opt-in, last app view label, generic display when disabled. Widget sources and Expo config plugin are supplied but not compiled or installed. The widget does not perform RPC reads. Financial details can be visible on a home screen after opt-in.
- Demo and browser preview distinguish synthetic figures. The refused quote is followed by an illustrative negotiated USDC counteroffer, not a simulated bypass of the refusal. Existing native camera QR and share flows retained.

## Verification performed
- Node 22.16.0: 50/50 tests passed, including 9 new tests versus v0.2.0, covering partial intelligence data, exact radar matching, coalescing, stale observations, upstream quota, forged/expired reserve proof and SOL debit bounds. Test log included.
- Four TypeScript/TSX files transpile without syntax diagnostics. This is not dependency-aware typechecking, native compilation or UI testing.
- Widget JS/config syntax, bootstrap shell syntax and widget XML parsing pass; Kotlin/native registration not compiled. Optional widget should be tested only after the core build is working.
- npm registry lookup failed (EAI_AGAIN); no package installation or official scaffold generation was possible in this environment. No Android SDK/device or API keys supplied. No live provider or onchain proof.

## Critical remaining gates
1. Generate official Solana Mobile scaffold with `scripts/bootstrap-android.sh`, retain provenance/lockfile, install packages, Expo Doctor, full tsc, compile core signed APK. Do not enable optional widget until this passes.
2. Configure real CoinGecko Analyst, Jupiter and mainnet RPC credentials privately; test each response and exact risk calculation. Deploy backend behind HTTPS with persistent SQLite and rate controls.
3. Device test MWA connection, message signatures, swap and reserve-wallet switching; camera, notification permissions, foreground watch, app restart, UI accessibility, clean install. Test Fake Wallet then real wallet. No seed phrase sharing.
4. Record live incoming payment detected by Radar, claim, approved Jupiter swap (or USDC direct path), reserve proof, finalized transfer and receipt links; demonstrate a refused risky quote separately. Test failure/recovery. Confirm transaction fee estimates against actual receipt. Native widget optional if time permits.
5. Public repo, actual APK, 2–4 actual app screenshots, three-minute video, development provenance, source attribution, deployment URL, live evidence. No fabricated signatures or provider data.

## Deferred / not claimed
Remote push, persistent background worker, guaranteed real-time detection, Seeker Genesis Token/SKR integration, NFC and inbound Android share intent, real wallet PnL insights, fiat rate conversion, cross-device full recovery and encrypted full journey. Mainnet-only implementation; no Devnet swap claims. Production security audit and per-wallet authenticated API quotas still required. No new token, custom contract, custody or automatic transfer.

## External references
- https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data
- https://solana.com/developers/templates/expo-web3js-wallet
- https://coingecko-api-v3.readme.io/reference/top-pools-contract-address
- https://coingecko-api-v3.readme.io/reference/token-ohlcv-token-address
- https://www.coingecko.com/learn/get-token-holders
- https://www.coingecko.com/learn/build-honeypot-checker
