# PAYWISE judging runbook — evidence-first

## Build order
1. Backend `npm run check` (Node 22.18+), configure `.env` privately, start with `npm run dev` (or `node --env-file=.env src/index.ts`). Deploy to HTTPS with persistent DB and `TRUST_PROXY_HOPS` set for your host. Health is config-only, not a live probe.
2. `bash scripts/bootstrap-android.sh`; follow official scaffold README and `npx expo doctor`, `npm run paywise:typecheck`, `npx expo prebuild --platform android`, `npx expo run:android`. Set public API/RPC URLs in mobile environment. Use EAS preview profile for signed APK. Verify core first. Optional widget requires `PAYWISE_ENABLE_WIDGET=1` during prebuild and a second clean native QA pass.
3. Start with disposable funded test wallets, small mainnet amounts and a separate reserve wallet. Add an obligation. Connect wallet A (recipient), assess a liquid token, enter payer B, start Radar, send exact transfer from B. Select finalized match and sign the claim with A. Approve swap with A, verify finality. Prove reserve wallet C (select C in MWA, sign message), then switch back to A for reserve transfer. Verify finality and share receipt links. If no conversion needed, separately demonstrate USDC direct path. Record exact figures, signatures and slots. Never put private keys in repo or chat.
4. Test wrong payer, wrong quantity, expired/stale quote, failed wallet signing, timeout, restart, duplicate payment, wrong reserve account, rejected transaction and finalized error. Test camera, notification, app resume, clean APK install. Native widget: hidden by default; opt in, check timestamp/coverage, opt out, tap to open app. If any gate fails, do not claim it passed.

## Three-minute demo (actual native footage)
0–15: “Getting paid in crypto doesn't mean you can realize the amount you were promised.” Show actual offer.
15–40: Scan QR; CoinGecko evidence and Jupiter quote; show minimum proceeds and contextual risk.
40–55: Show counteroffer and obligation shortfall. Refused quote is separate from successful settlement.
55–85: With a valid payable offer, start Payday Radar; incoming payment is detected, select and authorize claim. Use labeled recorded finality if waiting time is too long.
85–120: Review fresh executable quote and sign with MWA, verify finalized conversion. No synthetic data in Live.
120–150: Reserve-wallet proof, deadline allocation, switch to income wallet and approve transfer.
150–170: Finalized receipt links, updated coverage and remaining payday funds. Widget only if tested.
170–180: “PAYWISE. Know what you earn. Reserve what you need. Keep control of the rest.”

## Evidence checklist (fill from real runs)
- Commit SHA / public repository: PENDING
- Installable APK URL / SHA256: PENDING
- Android model / OS / wallet / versions: PENDING
- Backend URL, health and provider validation: PENDING
- Incoming transfer signature/slot: PENDING
- Claim authorization/replay rejection evidence: PENDING
- Swap signature/slot/actual proceeds: PENDING
- Reserve proof and transfer signature/slot: PENDING
- Actual 2–4 screenshots or GIFs / demo video: PENDING
- CoinGecko attribution and development history: PENDING
