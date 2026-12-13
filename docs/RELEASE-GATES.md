# Release gates — do not claim production readiness yet

## Reproduce and test
1. Claim CoinGecko Analyst key before Dec 12 23:59 UTC, obtain Jupiter key and a public mainnet RPC. Never disclose seed phrases. Configure backend secrets privately and deploy behind TLS. Mount durable DB.
2. Run official scaffold script. Retain official template provenance. Resolve package version compatibility and build Android APK. Run Fake Wallet smoke test, then test on physical Seeker/Android wallet. Verify app cannot sign with a different selected account.
3. Test CoinGecko exact mint metadata, pool reserve values, wallet endpoint and tier access for SOL, USDC and three long-tail mints. Confirm Jupiter quote without taker, order with taker, minimum threshold, output and fees. Reject unknown mint, missing price, stale evidence, unavailable provider and insufficient liquidity. Never use synthetic figures in live mode.
4. Fund two independent test wallets with small mainnet amounts. Verify one actual transfer (including wrong payer, amount and failed transaction refusals), execute one approved small swap, verify finalized receipt, fund a separate reserve, verify exact finalized transfer and inspect explorer. Test USDC-direct flow. Confirm no duplicate execution after request timeout or server restart. Test recovery by signature. Confirm local archive cannot accidentally reuse payment. 
5. Verify camera QR, share sheet, local notification permission, app resume, device storage, process death and accessibility. Test new foreground Payday Radar and the optional widget after core APK verification. Background push and receive-share intent remain deferred. Do not represent these as complete before they work.
6. Security review: full-journey encryption, server global quota and per-user authorization if storing private data, durable reconciliation, provider transaction review and minimum-out semantics, network fee display, validate destination ownership proof, exact decimal pricing, dependency/secret scan, rate-limit and recovery testing. Current API is public-data focused and uses in-memory rate limit and SQLite. Production infrastructure and load tests remain open. No private keys on server.
7. Build installable APK and test on a clean device; link APK and commit SHA in public README. Record unedited connection/signing/settlement proof and three-minute demo; add actual transaction signatures and timestamped market evidence. Submit before official deadline. The browser preview is not a valid entry.

## Demo (3 minutes)
0–20s: A token-denominated compensation offer may not be worth its stated market value.
20–45s: Scan structured offer QR and show live CoinGecko price and liquidity.
45–70s: Show live Jupiter expected/minimum proceeds and refusal for unsuitable exposure.
70–95s: Verify actual incoming payment, expected payer and amount.
95–125s: Review fresh swap and sign with Mobile Wallet Adapter; show submitted transaction.
125–155s: After finality, refresh reserve plan; approve reserve transfer.
155–175s: Show finalized receipts and updated reserved balance. If finality takes longer, use a recorded verified run, clearly label it. Never fake the transaction.
175–180s: Know what you earn. Reserve what you need. Keep control of the rest.
