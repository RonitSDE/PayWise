# PAYWISE

**Know what you earn. Reserve what you need.**

PAYWISE is an Android app for people paid in Solana tokens: freelancers, contributors, grant recipients and Web3 employees. A token's market price is not what you can sell it for. PAYWISE compares CoinGecko market data with a live Jupiter swap quote and shows the gap as a **haircut** before the user accepts the payment. No wallet is needed for this check.

Users who connect a wallet get the rest of payday:

```
Check → Sign terms → Receive → Verify → Convert to USDC → Reserve for bills → Receipt
```

PAYWISE is non-custodial. It never holds keys or funds, and nothing moves until the user approves it in their wallet.

<!-- release-start -->
**Android 0.7.6 devnet build.** `PAYWISE-0.7.6-devnet-arm64.apk`, SHA-256 `0e4abe11eedabe25b566b686ff5bf00d26383c8805f80ab71a09be45cf832bf0`. It runs on Solana devnet with Circle's devnet USDC. [On-chain receipts](#sample-devnet-runs-15-december-2026) · [Release and demo instructions](docs/SEEKER.md)
<!-- release-end -->

## Try a two-SOL offer

Open **Check an offer without a wallet**, tap **Scan QR** and scan this example from a second screen. Or select SOL and enter 2. Tap **Check real value**, tap **Try an example** and select **−10%**. Review how much more SOL would be needed at that rate, then preview the USDC counteroffer. The QR fills in a fictional payer. Clear it before signing your own terms. No funds move on scan.

<img width="228" src="docs/offer.png" alt="Sample two SOL payment offer for the PayWise scanner">

## New work since 1 December 2026

Version 0.7.5 builds on the developer’s 0.7.3 snapshot at `c6d5aab582d7a64ac9fe366250357d9e832e7806`. Guest scanning and CoinGecko hourly ranges now feed a bill stress test with a break-even percentage, estimated extra tokens and a shareable USDC proposal. The app requires ten seconds of quote life to start signing. A signed minimum survives quote expiry while the server accepts the signed timestamp. Conversion uses fresh executable terms.

## Repository

| Path | What it is |
|---|---|
| [`shared/`](shared) | Protocol code used by both the backend and the app: signed-message formats, base58, mints, reserve allocator |
| [`backend/`](backend) | Node.js 24 API in TypeScript; Postgres (Neon) in production, SQLite for local runs and tests; holds every API key |
| [`mobile/`](mobile) | React Native + Expo (SDK 58) app source, overlaid on the official Solana Mobile `expo-web3js-wallet` template |
| [`scripts/`](scripts) | `bootstrap-android.sh` (template + overlay), `build-release-apk.sh` (signed release APK) |
| [`docs/`](docs) | [Architecture](docs/ARCHITECTURE.md), [release gates](docs/RELEASE-GATES.md), [judging runbook](docs/JUDGING-RUNBOOK.md) |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the layers and design decisions.

## Quick start

Requires Node.js 22.18 or newer (24 recommended; see `.nvmrc`).

### Backend

```sh
cd backend
npm ci
cp .env.example .env        # COINGECKO_API_KEY, JUPITER_API_KEY, SOLANA_RPC_URL, TRUST_PROXY_HOPS
npm run check               # strict typecheck + unit and HTTP tests (SQLite)
npm run dev                 # http://localhost:8787/health
npm run validate:live       # read-only checks against the real providers
TEST_DB_URL=postgresql://… npm run test:postgres   # repository + race tests in a throwaway schema
npm run smoke -- https://your-api.onrender.com    # post-deploy smoke + security check (read-only)
npm run audit               # dependency audit (also runs in CI)
```

Deploy behind HTTPS with `DB_URL` pointing at Postgres (Neon works on its free tier). `GET /health` checks the database and returns 503 when it cannot answer. To build the Docker image from the repository root:

```sh
docker build -f backend/Dockerfile -t paywise-api .
```

**Behind a hosting proxy** (Render, Fly, Railway, Cloud Run, nginx), set `TRUST_PROXY_HOPS=1`. Otherwise every user shares the proxy's per-IP rate limit.

### Android app

```sh
npm --prefix mobile ci --ignore-scripts --legacy-peer-deps
npm --prefix mobile run check        # typecheck + unit tests, no Android toolchain needed

bash scripts/check-overlay.sh        # android-app is already included
cd android-app && cp .env.example .env   # EXPO_PUBLIC_API_URL=https://your-backend
npm ci --legacy-peer-deps
npx expo prebuild --platform android && npx expo run:android
```

To build a signed release APK, set `PAYWISE_KEYSTORE_PATH`, `PAYWISE_KEYSTORE_PASSWORD` and `PAYWISE_KEY_ALIAS`, then run `bash scripts/build-release-apk.sh`. The keystore must live outside the repo. See the [Solana Mobile guide to building and signing an APK](https://docs.solanamobile.com/dapp-store/build-and-sign-an-apk).

## Record and release version 0.7.5

Use Node 24 and run `node scripts/rehearse.mjs` from the repository root to preview the live example. This only reads provider data. Follow [the recording guide](docs/SEEKER.md) to sign the release, capture the Android wallet journey and prepare public links. The previous [0.7.3 APK](docs/evidence/apk-v0.7.3.md) predates the counteroffer.

## Final deployment, step by step

The backend is already live. These steps take the signed APK to the Solana dApp Store. Build the release from a mainnet configuration: `SOLANA_NETWORK=mainnet-beta` on the backend and `EXPO_PUBLIC_SOLANA_NETWORK=mainnet-beta` in the app.

1. **Back up the signing key.** Copy `~/.paywise` (keystore and its passwords) to offline storage. Without it, the app can never be updated under the same package.
2. **Keep the backend awake.** Render's free tier sleeps after 15 minutes. Create a free job at [cron-job.org](https://cron-job.org) that loads `https://paywise-8zvi.onrender.com/health` every 10 minutes. In Render → Environment, confirm `TRUST_PROXY_HOPS=1`.
3. **Build.** `PAYWISE_ARM64_ONLY=1 bash scripts/build-release-apk.sh` writes `dist/PAYWISE-0.7.5-arm64.apk` and its `.sha256`, and refuses any certificate other than the release key.
4. **Prepare a wallet.** On an Android phone, install [Phantom](https://phantom.com) or Solflare from the Play Store. Create two accounts: **A** receives pay and **B** is the reserve wallet. Fund A with about $10 of SOL.
5. **Install the APK.** Copy it to the phone and open it, allowing "Install unknown apps" for the app you opened it from. Or, with USB debugging on: `adb install dist/PAYWISE-0.7.5-arm64.apk`.
6. **Run the real flow.** Check offer → Connect wallet (A) → Sign terms → receive the payment from a second wallet → Get paid → Convert to USDC → Set aside to B. Save every transaction signature and open it on [solscan.io](https://solscan.io). If the wallet fails, **Show technical details → Share log** gives the wallet's exact error.
7. **Record the demo video.** Run `node scripts/rehearse.mjs` first. Turn on Do Not Disturb, then use the phone's screen recorder and follow [docs/SEEKER.md](docs/SEEKER.md) (about 2 minutes). Never show a recovery phrase or PIN. Upload to YouTube as **Unlisted**; the submission check accepts YouTube, Loom or X links.
8. **Take three screenshots** on the phone: the quote, the bill scenario and the signed terms. Save them as `docs/evidence/quote.png`, `docs/evidence/stress.png` and `docs/evidence/signed.png`.
9. **Publish the APK.** On GitHub, open Releases → Draft a new release, use tag `v0.7.5`, attach the APK and its `.sha256` file, and publish.
10. **Bind the README to the release.** Run `node scripts/submission.mjs dist/PAYWISE-0.7.5-arm64.apk <APK_URL> <VIDEO_URL> <COMMIT_SHA>` with the full commit the APK was built from. It checks that the uploaded APK matches the local file, then fills in the release block at the top of this README. Commit that change on its own.
11. **Submit to the dApp Store.** At [publish.solanamobile.com](https://publish.solanamobile.com), connect the publisher wallet, create the app, upload the APK, icon, screenshots and description, then submit for review.
12. **Hand over.** Send the reviewer the repository link, the release link, the video link, the Solscan links and [docs/evidence/validate-live-v0.7.2.json](docs/evidence/validate-live-v0.7.2.json).

## Testing on devnet

A devnet build runs the full wallet flow with free test funds. It needs its own backend, because one backend serves one network.

| Step | Works on devnet |
|---|---|
| Check an offer (CoinGecko and Jupiter prices) | Yes. Prices are mainnet market data |
| Connect wallet, sign terms | Yes |
| Get paid in SOL or USDC | Yes. USDC is Circle's devnet USDC `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` |
| Convert to USDC | No. Jupiter runs on mainnet only; the backend answers 409 `NETWORK` |
| Set aside USDC for bills | Yes, with devnet USDC |

To test the full path on devnet, use a **USDC** offer: it needs no conversion.

### Sample devnet runs (15 December 2026)

All amounts are devnet test funds. Each link opens the finalized transaction on devnet.

| Wallet | Address |
|---|---|
| Recipient (the user's main wallet) | `3AnM9pQjLcnquDRviYg4NFrjw5CwfdpPxkrPutGvutJW` |
| Savings wallet (proven by signature, never held by PayWise) | `BKZAHKM43gxTEatgkStfShSpmLB2LuJ6pCGSujD8ZnKP` |
| Test payer, SOL run | `3gUtHSGK7sCPHy7WjiadV7gZE5ushLRmxD8qN3sHkviC` |
| Test payers, USDC runs | `Eh2HWbNY7f6gMw4uAvKzdAJPMvGf1KXeDtNCjQmBSe7W`, `Ev2XRJJx9ad9yaQUUvAwxZveYtzU2QVsmCmZbHLZmL6i` |

| Step | Transaction |
|---|---|
| 2 SOL offer: terms signed, payment received | [`3w9hDZQD…F8UQZ9yn`](https://solscan.io/tx/3w9hDZQD1ykRVP83Km4oKyYkbEuxz5o9vaDpyRuwzVcZ5Lo6da6rqyt5B6rFS3cdDz684aGsNVhegdyhF8UQZ9yn?cluster=devnet) · [Explorer](https://explorer.solana.com/tx/3w9hDZQD1ykRVP83Km4oKyYkbEuxz5o9vaDpyRuwzVcZ5Lo6da6rqyt5B6rFS3cdDz684aGsNVhegdyhF8UQZ9yn?cluster=devnet) |
| 10 USDC payday, payment received | [`5ybX3BoU…A4v6aG5k`](https://solscan.io/tx/5ybX3BoUC8fZrahZ9k2YhoWHnKLiiWj4cVoXip79X3GoKu1svrWUu4Hy1ahPQyQNYL8pzNf6m7p1a2JKA4v6aG5k?cluster=devnet) · [Explorer](https://explorer.solana.com/tx/5ybX3BoUC8fZrahZ9k2YhoWHnKLiiWj4cVoXip79X3GoKu1svrWUu4Hy1ahPQyQNYL8pzNf6m7p1a2JKA4v6aG5k?cluster=devnet) |
| 10 USDC payday, payment received | [`5p4eiQ5x…5cVqjxLt`](https://solscan.io/tx/5p4eiQ5xqPM4JP6NvB3U9YvGkYkcwNbTQdtg3oN6rVSKRN8Vr92q1T9TyAYGPztpQvr2eRtAnazYEGXn5cVqjxLt?cluster=devnet) · [Explorer](https://explorer.solana.com/tx/5p4eiQ5xqPM4JP6NvB3U9YvGkYkcwNbTQdtg3oN6rVSKRN8Vr92q1T9TyAYGPztpQvr2eRtAnazYEGXn5cVqjxLt?cluster=devnet) |
| 10 USDC payday with a $6 rent bill (shown in the demo video) | [`uEwUYwp6…DbpMuEqP`](https://solscan.io/tx/uEwUYwp6X8TCwt3oMysu76NNpiPAc8Yb7btU2cou6JbQw4AcpGMnxeFmdchWMvH1W8sf6YCSCdPUvqMDbpMuEqP?cluster=devnet) · [Explorer](https://explorer.solana.com/tx/uEwUYwp6X8TCwt3oMysu76NNpiPAc8Yb7btU2cou6JbQw4AcpGMnxeFmdchWMvH1W8sf6YCSCdPUvqMDbpMuEqP?cluster=devnet) |

In the USDC run with the rent bill, Payday Radar found the payment on its own, the savings wallet signed an ownership proof, and the plan set aside $6 for rent and left $4 to spend. **The savings transfer itself was not completed on devnet:** Phantom repeatedly stalled on the transfer approval during recording, so no reserve transaction is listed here. Conversion is mainnet-only (Jupiter), so it is not part of these runs.

**Known devnet limitations**

- Phantom shows a red "identity could not be verified" warning when connecting. The Digital Asset Links file is served and verified by Android, but the warning stayed for this test domain.
- Phantom labels devnet USDC as "Unknown Token", and History shows devnet USDC amounts as "tokens".

1. On Render, create a second web service from this repo with the same settings and environment as the live one, plus `SOLANA_NETWORK=devnet`. Use a separate Neon database or branch so devnet records stay apart.
2. Build: `EXPO_PUBLIC_SOLANA_NETWORK=devnet EXPO_PUBLIC_API_URL=https://<devnet-service>.onrender.com PAYWISE_ARM64_ONLY=1 bash scripts/build-release-apk.sh`. The output is `dist/PAYWISE-0.7.6-devnet-arm64.apk`.
3. In Phantom: Settings → Developer Settings → Testnet Mode **on**, network **Solana Devnet**.
4. Fund the wallets: devnet SOL from [faucet.solana.com](https://faucet.solana.com), devnet USDC from [faucet.circle.com](https://faucet.circle.com).

The devnet APK uses the same package name, so it replaces the mainnet app on the phone. Reinstall the mainnet APK before recording the submission video.

## Configuration

| Variable | Where | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | backend | CoinGecko Pro on-chain API (sent as `x-cg-pro-api-key`) |
| `JUPITER_API_KEY` | backend | Jupiter quotes and swaps |
| `SOLANA_NETWORK` | backend | `mainnet-beta` (default) or `devnet` for testing. Devnet uses Circle's devnet USDC and refuses Jupiter conversion |
| `SOLANA_RPC_URL` | backend | Finalized transaction and balance reads (defaults to the network's public RPC) |
| `DB_URL` | backend | Postgres connection string (Neon); takes precedence over `DB_PATH` |
| `DB_PATH` | backend | SQLite file, used only when `DB_URL` is empty (local runs) |
| `TRUST_PROXY_HOPS` | backend | Reverse proxies in front of the API (0 = socket address) |
| `API_REQUESTS_PER_MINUTE` / `API_REQUESTS_PER_IP_PER_MINUTE` / `UPSTREAM_REQUESTS_PER_MINUTE` | backend | Request budgets |
| `EXPO_PUBLIC_API_URL` | app | HTTPS backend URL (built into the APK, so it must be public) |
| `EXPO_PUBLIC_SOLANA_NETWORK` | app | `mainnet-beta` (default) or `devnet`; must match the backend. Devnet builds show a DEVNET badge |
| `EXPO_PUBLIC_SOLANA_RPC_URL` | app | Public RPC for client reads and sending the reserve transfer |
| `EXPO_PUBLIC_DAPP_URL` | app | Seeker Connect identity URI (defaults to the API URL) |
| `EXPO_PUBLIC_ENABLE_SEEKER_CONNECT` | app | Set to `0` to use Mobile Wallet Adapter only |

API keys stay on the backend. They are never put in the app or committed to Git.

## API

All endpoints except `/health` are `POST` with a JSON body. Errors are `{ code, message }` with a meaningful status code: 400 for invalid input, 403 for a bad signature, 409 for a state conflict, 429 for rate limits, 5xx for provider or server failures.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Liveness; reports whether API keys are configured |
| `/v1/assess` | The verdict: market value vs minimum quoted proceeds |
| `/v1/intelligence` | CoinGecko risk signals (pools, holders, hourly range, sell share, authorities) |
| `/v1/wallet` | CoinGecko wallet balances |
| `/v1/offer/accept` | Verifies the recipient's signature over the accepted terms; returns a digest |
| `/v1/radar` | Payday Radar: bounded scan for a matching finalized transfer |
| `/v1/payment/verify` | Verified income claim (counted once) |
| `/v1/order` · `/v1/execute` · `/v1/order/status` · `/v1/swap/verify` | USDC conversion lifecycle |
| `/v1/reserve/proof` · `/v1/reserve-balance` · `/v1/plan` · `/v1/reserve/verify` | Reserve ownership, balance, plan and verified transfer |
| `/v1/seeker/challenge` · `/v1/seeker/verify` | Seeker Genesis Token check |

## How CoinGecko API is used

- **CoinGecko** (`/onchain/networks/solana/tokens/{mint}` plus `/pools`, `/info`, `/ohlcv/hour`, `/trades`, and `/onchain/wallets/{address}/balances`) supplies the market value and risk signals. Missing data stays "unavailable" and is never estimated. Every card that shows CoinGecko data links "Powered by CoinGecko API".

## How Solana Mobile is used

- **Mobile Wallet Adapter** connects compatible Android wallets. The app uses `authorize`, `signMessages` for terms, claims and proofs, and `signTransactions` for the swap and the reserve transfer, and it rejects a changed account or a changed transaction message.
- **Seeker Connect** shows the native "Connect with Seeker" button on Seeker devices. The **Seeker Genesis Token** check (`@solana-mobile/skr-genesis-token`) adds a "◆ SEEKER ✓" badge. No feature is locked behind it.
- **Phone features:** camera QR scanning, share sheet, local notifications, haptics, secure storage, and an optional home-screen widget (`PAYWISE_ENABLE_WIDGET=1`).

## What it does not do

- It does not guarantee the quoted price. Quotes can change until a swap executes.
- It does not pay landlords or billers. The reserve is a separate wallet the user controls, not a lock.
- Payday Radar does not run in the background. It only watches while the app is open.
- It does not hold keys or funds, and it has no smart contract of its own.
- "Within your limit" means the quote passes the user's haircut limit, not that the offer is fair.
- Signed terms prove what the recipient accepted. They do not move money and are not a legal contract by themselves.
- It runs on Solana mainnet only, so testing the money steps needs small real amounts.

## Changes in v0.7.2 (from v0.7.1)

Closes the last recovery edge cases found in review. No new features, no API changes beyond one added response field.

- **Sponsored (gasless) swaps with an unknown transaction id.** When Jupiter's fee payer signs first, the id only exists once the transaction lands. After the last valid block height, `/v1/order/status` now looks for the transaction in the owner's finalized history by its exact message: if found, its signature is attached (and the order fails if it errored); if a complete scan finds nothing, the order expires. A long or unreadable history leaves it pending. Nothing is ever resubmitted.
- **Strict RPC evidence.** A signature-status lookup must return exactly one entry, and only an explicit `null` means "no record". Empty, extra or malformed entries, and non-integer block heights, are errors, so recovery stays pending. The phone's reserve-transfer recovery applies the same rule.
- **Signed terms are kept and enforced.** Signed terms are now part of the saved payday journey, surviving price refreshes and app restarts, and are cleared with the journey. A refreshed quote at or above the signed minimum still counts as covered. If a conversion's minimum falls below the signed one, the confirmation is titled "Below your signed terms" and the user must tap "Accept lower amount".
- **Fee payer disclosure.** `/v1/order` returns `feePayer` (the first required signer). The confirmation says the route's fee payer covers the network fee on sponsored routes; otherwise it shows Jupiter's SOL estimate, paid from the user's SOL.
- **Order creation refuses an unreadable route transaction** (502 `ROUTE`) before anything is stored, instead of failing after the order was saved.
- **Tests:** backend 78: 74 run with SQLite, and 4 Postgres tests need `TEST_DB_URL`. Mobile 21. Android `versionCode` default is 720.

## Changes in v0.7.1 (from v0.7.0)

A reliability patch. No new features, no API changes.

- **A dropped conversion no longer locks the app.** Previously, if a swap was sent but never landed on chain, the order stayed "in progress" forever and the Convert screen had no way out. Each order now records its transaction's last valid block height (Jupiter's value, or a conservative bound read from the chain). `/v1/order/status` closes the order as `expired` only when the finalized chain is past that height **and** the network has no record of the signature, so a transaction that might still land is never written off, and a closed order is never resubmitted.
- **A dropped reserve transfer no longer locks the app.** The same rule applies on the phone: the transfer's last valid block height is saved alongside its signature before broadcast, and "Check the transfer" clears a transfer that provably never landed, including when the app was killed before it was sent.
- **Signed terms are bound to the wallet and payer.** The "You signed these terms" badge now also requires the same recipient wallet, the same quoted minimum, and a payer the terms cover. Terms signed for "any payer" still cover whoever pays.
- **Evidence timestamps:** market and quote evidence dated in the future (beyond one minute of clock skew) or invalid is now refused as stale.
- **Honest wording:** "Fair deal" is now "Within your limit", and "You'd actually get at least" is now "Quoted minimum you'd receive". The freshness note matches the server's 30-second evidence rule.
- **Fees before signing:** the swap confirmation shows Jupiter's estimated network fee in SOL when the quote reports it.
- **Tests:** backend 72 (69 run with SQLite; 3 need `TEST_DB_URL` for Postgres), mobile 19. Android `versionCode` default is now 710 (v0.7.0 shipped as 701).

## Changes in v0.7.0 (from v0.6.2)

Restructured for maintainability. Features and API behavior are unchanged, except for the fixes listed below.

- **Backend:** rewritten in strict TypeScript, with layers for HTTP, routes, services, providers, repositories and domain. Dependencies are injected. One Ed25519 helper replaces six copies. Dead code is removed (`splitTx`, `checkSigned`, a duplicate `delta`, and others).
- **Mobile:** the 2,051-line `App.tsx` is now about 40 modules, none over 215 lines. One typed store replaces 47 `useState` calls, and Mobile Wallet Adapter and Seeker Connect sit behind one `WalletSigner` interface.
- **Shared protocol:** the signed-message formats, base58 and the reserve allocator now exist once, in `shared/`.
- **Fixes:**
  - The rate limit now works behind a hosting proxy (`TRUST_PROXY_HOPS`).
  - Unexpected errors return 500 instead of 400.
  - A reserve transfer cannot be recorded twice under different terms.
  - The SQLite schema now has versioned migrations.
  - The server shuts down gracefully.
- **Tests:** 61 backend tests (the 55 from v0.6, ported, plus 6 new) and 14 new mobile unit tests. CI typechecks and tests both the backend and the app.

Not yet tested on a physical phone: see [docs/RELEASE-GATES.md](docs/RELEASE-GATES.md).
