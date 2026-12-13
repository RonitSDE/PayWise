# PAYWISE v0.4.0 — CoinGecko integration readiness

Based on v0.3.2. This is a source release, not a live-verified APK.

## Changes
- Corrected CoinGecko token info authority mapping: documented `yes` means reported, `no` means none reported; null or unknown is not evidence of absence.
- Token trades use `trading_period` and `per_page` (the `include_anomalous` parameter was removed in v0.4.1; it is not in CoinGecko docs). Exclude anomalous, unrelated and direction-inconsistent trades from the sampled sell share.
- Added two regression tests; 53 backend tests passed locally (see QA-v0.4.0.txt).
- Added linked CoinGecko attribution on the connected-wallet evidence card and standardized attribution text.
- Added a read-only CLI validation command using the actual backend provider adapters. It records endpoint HTTP statuses and selected non-secret evidence. It does not sign, send or execute transactions.

## Run with the hackathon Analyst key
From a trusted machine with Node 22.16+ and internet access:

1. `cd backend && cp .env.example .env` (do not overwrite an existing environment file).
2. Put the key into `COINGECKO_API_KEY` in the backend-only `.env`, or inject it into the hosting service as a server secret. Never include it in mobile environment variables, APK, logs, or Git. Rotate any key that has been shared.
3. Set `JUPITER_API_KEY` and `SOLANA_RPC_URL` if available. Optionally set `PAYWISE_TEST_MINT` (a less-liquid Solana token mint) and `PAYWISE_TEST_WALLET` (a public wallet address; not a private key).
4. `npm test`
5. `npm run validate:live > live-validation.json` (or `node scripts/validate-live.mjs` if secrets are already exported and no .env file exists).
6. Inspect the report: `fail` means the check failed; `partial` means a successful endpoint request did not provide all required usable signals; `skipped` means optional inputs were missing. Exit code 1 indicates at least one failure; exit code 0 is not a guarantee that skipped/partial features work. Review evidence before publishing. No raw provider response, key, or wallet address is intentionally logged.
7. Start `node --env-file=.env src/server.mjs` and deploy behind HTTPS with durable SQLite storage. Only set the public backend URL in the mobile app.

## Verification and blockers
The local environment could not resolve pro-api.coingecko.com (curl error 6, HTTP 000). The supplied key was not transmitted or written to files. The credential-free validation path was exercised; authenticated provider calls were not executed. Native TypeScript dependency-aware checking, Android build, APK installation, wallet signing and onchain lifecycle are still external gates. Do not claim the live integration is verified until real checks and device testing pass. Hackathon access expires December 31, 2026; arrange continued API access if needed for judging or later users.

## API references
- https://docs.coingecko.com/reference/token-info-contract-address
- https://docs.coingecko.com/reference/token-trades-contract-address
- https://docs.coingecko.com/reference/token-ohlcv-token-address
- https://docs.coingecko.com/reference/token-data-contract-address
