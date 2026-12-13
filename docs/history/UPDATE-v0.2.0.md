# PAYWISE v0.2.0 — hardening source candidate

## Implemented and tested in backend
- SQLite payment claim registry keyed by finalized transaction signature, recipient and mint; concurrent claims are serialized by the primary key. Recipient Ed25519 authorization binds the transaction, parties, amount, mint and a random journey claim. Same authorized claim retries are idempotent; different claims are refused even after a restart. No claim authorization or raw claim secret is stored on the server.
- Swap recovery stores the first transaction signature before upstream execution when present, returns an explicit uncertain state on ambiguous provider failure, never re-executes a submitted order, and exposes `/v1/order/status`. Ready orders may expire; finalized failed transactions can be closed. A missing transaction is NOT evidence of failure. Sponsored transactions may lack a first signature before provider execution; manual recovery remains necessary.
- Exact direct parsed System/SPL transfer evidence in addition to net balance and signer checks. This deliberately refuses unsupported complex payment routes, split payments, delegated transfers and ambiguous evidence rather than pretending to prove them.
- Exact integer decimal valuation, exact loss threshold comparisons, quote minimum consistency and refusal of known trade timestamps older than 24 hours or invalid/future timestamps. Missing trade timestamp is still allowed and should be treated as unknown.
- Configurable process-wide HTTP request budget, existing per-IP limit, JSON object validation and HTTP timeouts. Not a distributed gateway or provider-credit ceiling.

## Mobile overlay changes (syntax/transpilation checked only)
- MWA message authorization for payment claims; generated claim is saved before requesting authorization, removed when the journey is archived. This is off-chain signing, not a fee-bearing transaction.
- Status-based recovery of swaps, with safe restart only after unsubmitted expiration or finalized failure. Reserve signing now precedes broadcast; known signature is persisted before sending via configured RPC. A rejected wallet signing prompt no longer sets a pending reserve. Finalized failed reserve can be cleared; unknown outcomes remain blocked.
- Shareable alternative USDC payment request for a refused offer. User must agree the amount separately.

## Verification
`npm test` on Node 22.16.0: 41 tests passed, including authenticated concurrent claims, restart persistence, wrong signature, exact-transfer refusal, decimal precision, stale trade data and upstream timeout recovery. TypeScript transpile syntax checks passed for App.tsx, wallet.ts and api.ts; no native dependency resolution, full typecheck, build, physical wallet, or live network test was performed. See QA-TEST-LOG.txt.

## Remaining gates and limitations
- Build official Solana Mobile scaffold, dependency lockfile, full typecheck, APK, clean installation and physical device testing. Confirm MWA signed-message output and signTransactions behavior for target wallets. Confirm RPC accepts reserve broadcast from the device. Test rejection and process death.
- Obtain API credentials, deploy durable single-instance SQLite and HTTPS, verify real CoinGecko/Jupiter/RPC schemas and complete mainnet payment, swap and reserve flows with small controlled amounts. No mainnet transaction receipts are included.
- Payment claims are accounting deduplication, not an onchain restriction or a global per-payment spending limit. A lost local claim cannot currently be restored on another device; implement authenticated recovery before broad release. Old v0.1.0 local journeys are not migrated into the claim registry. Use a clean pilot DB/device or explicitly migrate verified historical payments before deployment. Same-claim recovery does not authorize additional funds. API order creation is not tied to a claim; wallet approval remains required.
- Secure storage for claim material and financial data, distributed/provider quotas, formal destination ownership proof, comprehensive SOL debit/fee/rent reconciliation, multi-device journey synchronization, receipt export, automatic income discovery/background notifications, advanced CoinGecko market intelligence and Seeker widget remain open. Reserve address is still a user-confirmed wallet, not ownership-proven. No fund lock or bill payment is implied.
- No new token or contract. No claim of native deployment, legal compliance, or winning probability.
