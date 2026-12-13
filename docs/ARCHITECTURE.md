# PAYWISE architecture

PAYWISE has three parts: an Android app, a small backend that holds every API key, and a `shared/` module that holds the protocol both of them must agree on.

```
paywise/
├── shared/      Protocol code used by both sides (no dependencies)
├── backend/     Node.js 24 API (TypeScript, built-in SQLite)
├── mobile/      React Native + Expo app source, overlaid on the official Solana Mobile template
├── scripts/     bootstrap-android.sh, build-release-apk.sh
└── docs/
```

## shared/: one source of truth

| File | What it holds | Why it is shared |
|---|---|---|
| `messages.ts` | Exact text of every message a wallet signs: offer acceptance, payment claim, reserve ownership, Seeker challenge | The app builds these strings and the backend verifies signatures over them. A one-character drift would break every signature. |
| `base58.ts` | Base58 encode and decode | Before, the app and the backend each had their own copy, and the tests had a third. |
| `constants.ts` | USDC/SOL mints, sizes, u64 max | — |
| `reservePlan.ts` | Deadline-ordered reserve allocation | The backend's live plan and the app's demo plan now run the same algorithm. |

The backend imports these files directly. `bootstrap-android.sh` copies them into `android-app/src/shared` (in the repo, `mobile/src/shared` is a symlink to them).

## Backend: layered, dependencies point inward

```
HTTP (http/)  →  routes/ (controllers)  →  services/  →  domain/ + chain/ + crypto/
                                              ↓
                                   providers/ (ports)   repositories/
```

| Layer | Responsibility | Knows about |
|---|---|---|
| `domain/` | Pure business rules: validation, the verdict (`assessOffer`), reserve plan, intelligence summary, `AppError` | Nothing outside itself and `shared/` |
| `chain/` | Reading Solana transactions: wire format, signer checks, transfer and settlement proofs | `domain/` |
| `crypto/` | `requireWalletSignature`: the **one** Ed25519 check used everywhere (v0.6 had six copies) | `domain/` |
| `providers/` | CoinGecko, Jupiter, Solana RPC and Seeker clients behind narrow interfaces (`MarketDataProvider`, `SwapProvider`, `ChainProvider`, `SeekerProvider`). One shared upstream budget, concurrency cap and timeout. | `domain/` |
| `repositories/` | SQLite access with versioned migrations; orders (compare-and-set state machine), payment claims, reserve transfers; in-memory challenge store | — |
| `services/` | Use cases: offer, payment, radar, swap, reserve, seeker. Each one receives only the interfaces it needs. | interfaces, repositories, domain |
| `routes/` | Thin controllers: read the request fields, validate them, call one service method | services, validation |
| `http/` | Framework-free JSON server, route table, rate limiting, error policy | nothing PAYWISE-specific |
| `app.ts` | Composition root: the only place that creates the concrete objects | everything |

### SOLID in practice

- **Single responsibility:** v0.6's 355-line `server.mjs` switch is now about 15 files, each with one reason to change.
- **Open/closed:** a new endpoint is a new entry in a routes array. The HTTP server does not change.
- **Liskov substitution:** any object that satisfies `Providers` works. The tests pass small fakes; production passes the real clients.
- **Interface segregation:** services ask for what they use. For example, the payment service takes `Pick<ChainProvider, 'transaction'>`.
- **Dependency inversion:** services depend on interfaces, and `app.ts` injects the implementations.

### Error policy

Every expected failure is an `AppError(code, message, status)`. Malformed input gets 400, a signature that does not verify gets 403, state conflicts get 409, and provider failures get 502 or 503. Anything else is a bug: it is logged and returned as a generic `500 INTERNAL` that reveals no internals. (v0.6 returned 400 for everything, including upstream outages.)

### Rate limiting behind a proxy

v0.6 limited requests by TCP socket address. Behind Render, Fly, Railway or Cloud Run, every request arrives from the proxy, so all users shared one 60-per-minute bucket. Now `TRUST_PROXY_HOPS` says how many proxies sit in front of the API. The client address is read from `X-Forwarded-For` at that position, so a client cannot spoof it by sending its own header. The default of `0` keeps using the socket address.

### Idempotency and money safety

- **Payment claims:** `INSERT OR IGNORE` keyed on (signature, owner, mint) plus a claim hash. The first claim wins and a different claim gets 409. An exact retry returns the stored receipt without reading the chain again.
- **Reserve transfers (new in v0.7):** each transfer signature is recorded with its terms, so one transfer cannot be presented under different terms.
- **Swaps:** each state change is a conditional `UPDATE … WHERE state = ?`. An ambiguous submission becomes `uncertain` and is never resubmitted automatically.

## Mobile: features over one file

```
mobile/src/
├── app/          PaywiseApp (root, tab shell), chrome (header, notices, tab bar)
├── features/     welcome · home · offer · reserve · activity · modals — one folder per screen
├── hooks/        Use cases as hooks: useOfferActions, usePaydayActions, useReserveActions,
│                 useWalletActions, useActivityActions; useAppLifecycle (radar, notifications, widget)
├── state/        AppStore (reducer + context), appState (typed model), journey (persisted part), selectors
├── services/
│   ├── api/      client (timeout, errors) + paywiseApi (one typed function per endpoint)
│   ├── wallet/   WalletSigner strategy: mobileWalletAdapter | seekerConnect; walletService; reserveTransfer
│   ├── storage/  journeyStore (AsyncStorage), claimSecrets (SecureStore)
│   └── notifications, errors
├── domain/       Pure: format (money), shareText, offerQr, demo, types
├── components/   Presentational UI (Button, Card, Field, Line, Pill, Stepper, ...)
├── config/       env (EXPO_PUBLIC_*), quick tokens
└── theme/        colors, typography, layout
```

- **State:** the 47 `useState` calls in v0.6's `App.tsx` became one typed reducer. Screens read derived values from `selectors.ts` instead of recomputing business rules inline. `commit(patch)` writes the journey to disk *before* a wallet or chain step, so a crash cannot lose a transaction signature.
- **Wallets:** `WalletSigner` has two implementations, Mobile Wallet Adapter and Seeker Connect. `walletService` picks one for the session and checks everything the wallet returns: same message, expected account, signature format.
- **Purity:** `domain/`, `state/selectors.ts` and `shared/` do not depend on React Native, so they are unit-tested with Node's test runner (`mobile/test/`).

## Checks

| Command | What runs |
|---|---|
| `npm --prefix backend run check` | `tsc` (strict) and 61 backend tests: the 55 tests from v0.6, ported, plus 6 for the v0.7 fixes |
| `npm --prefix mobile run check` | `tsc` against the real Expo SDK 58, React Native and Solana types, plus 14 unit tests |
| CI (`.github/workflows/ci.yml`) | Both of the above on every push and pull request |
