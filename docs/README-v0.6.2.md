# PAYWISE v0.6.2

**Know what you earn. Reserve what you need.**

PAYWISE is an Android app for people paid in Solana tokens: freelancers, contributors, grant recipients and Web3 employees. It shows what a token payment is really worth before the user accepts it. It then helps them receive it, convert it to USDC and set money aside for bills.

## The problem

A token's market price is not what you can sell it for. A thin or volatile token offered as "$2,000" might only convert to $1,560 in USDC. Most people find this out after they have accepted.

## How PAYWISE answers it

PAYWISE compares CoinGecko market data with a live Jupiter swap quote and shows the gap as a **haircut**. This check needs no wallet. Users who want to go further connect a Solana wallet, and PAYWISE takes them through the rest of payday:

```
Check → Sign terms → Receive → Verify → Convert to USDC → Reserve for bills → Receipt
```

PAYWISE is **non-custodial**. It never holds keys or funds, and nothing moves until the user approves it in their wallet.

## Features

The app has a welcome screen and four tabs: Home, Offer, Reserve and Activity. Every feature below exists in the v0.6.2 source. None has been tested on a phone yet.

### Welcome
1. **Check an offer without a wallet.** The main button opens the offer check straight away. The other two choices are connecting a wallet and demo mode.
2. **Demo and live modes.** Demo uses clearly labelled example numbers and no real funds. Live uses real CoinGecko, Jupiter and Solana data. A chip in the header shows the current mode and switches between the two.

### Offer tab (the core of the app)
3. **Offer check (the verdict).** Pick a token (SOL, SKR, BONK, JUP, WIF, USDC or any mint), enter the quantity and choose the largest haircut you will accept (2, 5 or 10%). PAYWISE shows the market valuation, the minimum USDC proceeds Jupiter quotes, the haircut, and either **WITHIN YOUR LIMIT** or **ASK FOR USDC**, with the reasons.
4. **CoinGecko market intelligence.** Share of liquidity in the largest pool, share held by the top 10 holders, hourly price range, share of recent trades that were sells, and reported mint and freeze authority. Missing data shows as "unavailable" and is never estimated.
5. **Scan QR.** The camera reads a Solana Pay payment QR and fills in the token and amount.
6. **Share this verdict.** Saves the verdict card as an image (valuation, minimum proceeds, haircut, time, CoinGecko credit) and opens the share sheet. If the image fails, it shares text instead.
7. **Request USDC instead.** When an offer is over the limit, shares a ready-made message asking the payer to settle in USDC.
8. **Sign accepted terms.** The user signs the exact token, quantity and minimum USDC with their wallet. The backend checks the signature and returns a digest the user can share.
9. **Share payment request.** Shares a Solana Pay link the payer uses to send the agreed token.
10. **Projected shortfall.** Shows whether the minimum proceeds would cover the user's recorded bills.

### Getting paid (opens from the Offer tab after a verdict)
11. **Payday Radar.** While the app is open, watches the wallet for a finalized payment that matches the expected payer, token and amount, and sends a notification when one arrives. The user can also paste a transaction signature.
12. **Verified income.** The backend checks the transfer on Solana (payer, recipient, token, amount, finality) and the user signs a claim. The backend records the claim so the same payment can't be counted twice.
13. **Convert to USDC.** Gets a fresh Jupiter quote and checks it against the limit. The user signs in their wallet, and the backend confirms the swap settled on chain.

### Reserve tab
14. **Bills (obligations).** Add upcoming bills with an amount and due date.
15. **Reserve plan.** Allocates verified USDC to bills, earliest due date first, and shows what remains.
16. **Reserve transfer.** The user proves they own a separate reserve wallet by signing from it, then approves a USDC transfer into it.

### Home tab
17. **Overview.** Connect card, connected wallet, share of recorded bills already reserved, remaining payday funds and Payday Radar status.

### Activity tab
18. **Payday receipts.** Each completed journey keeps the signed terms, the incoming payment, the swap and the reserve transfer, with transaction signatures and explorer links. Receipts can be shared.

### Wallet and Seeker
19. **Wallet connection.** Any Solana wallet through Mobile Wallet Adapter. On a Seeker phone, the native "Connect with Seeker" button (Seeker Connect). Clear messages when the user cancels or has no wallet app.
20. **Seeker Genesis Token check.** The user signs a one-time challenge and the backend checks mainnet for a Seeker Genesis Token. A verified owner gets a "◆ SEEKER ✓" badge for 10 minutes. No feature is locked behind it.
21. **Seeker badge** on Seeker devices, and SKR as a one-tap token.

## What it does not do

- It does not guarantee the quoted price. Quotes can change until a swap executes.
- It does not pay landlords or billers. The reserve is a separate wallet the user controls, not a lock.
- Payday Radar does not run in the background. It only watches while the app is open.
- It does not hold keys or funds, and it has no smart contract of its own.
- "Within your limit" means the quote passes the user's haircut limit, not that the offer is fair.
- Signed terms prove what the recipient accepted. They don't move money and are not a legal contract by themselves.
- It runs on Solana mainnet only, so testing the money steps needs small real amounts.

## Tech stack

The app is already built. The remaining work is to build the APK, deploy the backend, test on phones and record the demo.

| Part | Technology | Where |
|---|---|---|
| Android app | React Native + Expo (SDK 58), TypeScript, on the official Solana Mobile `expo-web3js-wallet` template | `mobile/`, applied by `scripts/bootstrap-android.sh` |
| Wallet | Mobile Wallet Adapter, Seeker Connect, `@solana/web3.js` | `mobile/src/wallet.ts`, `mobile/src/seeker.ts` |
| Phone features | Camera (QR), notifications, haptics, share sheet, secure storage | `mobile/App.tsx` |
| Backend | Node.js 22, built-in SQLite; holds every API key | `backend/` (55 tests) |
| Market data | CoinGecko on-chain API (paid plan key) | `backend/src/providers.mjs` |
| Quotes and swaps | Jupiter API | `backend/src/providers.mjs` |
| Chain checks | Solana RPC, Seeker Genesis Token package | `backend/src/` |
| Release APK | Signed release build script | `scripts/build-release-apk.sh` |

API keys stay on the backend only, never in the app or in Git. The step-by-step build, test and demo instructions are in the separate release guide.

## External services and docs

| Service | What PAYWISE uses it for | Docs |
|---|---|---|
| CoinGecko Pro API | Market price and token risk data (backend only). Base URL `https://pro-api.coingecko.com/api/v3`, key sent in the `x-cg-pro-api-key` header | https://docs.coingecko.com/ |
| Mobile Wallet Adapter | Connects the app to any Solana wallet on the phone for signing | https://docs.solanamobile.com/get-started/mobile-wallet-adapter |
| Seeker Connect | Native "Connect with Seeker" on Seeker phones | https://docs.solanamobile.com/solana-mobile-stack/seeker-connect |
| Build and sign an APK | Producing the signed release APK for the Solana dApp Store | https://docs.solanamobile.com/dapp-store/build-and-sign-an-apk |

Check that a CoinGecko key works (run on the backend machine, never put the key in the app):

```bash
curl "https://pro-api.coingecko.com/api/v3/ping" \
  -H "x-cg-pro-api-key: $COINGECKO_API_KEY"
```
