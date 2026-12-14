# PayWise 0.7.5 · Seeker recording and release

**A freelancer gets offered two SOL. Will it still cover the invoice if the price falls before payday?**

The supplied patch is integrated. Use Node 24. After installing dependencies per README run `npm --prefix mobile run check`, `npm --prefix android-app run check`, `npm --prefix backend run check` and `node scripts/simulate.mjs`. Both mobile trees should report 30 passes. The local simulation uses generated wallets and test transactions. The release signing fingerprint comes from docs/evidence/apk-v0.7.2.md.

## Before recording

Run `node scripts/rehearse.mjs` from the project root. The default host is the current Render backend. To choose another host, pass its HTTPS URL as the first argument. The command checks health, the 2 SOL offer and CoinGecko intelligence. No wallet is needed. Read the fresh numbers on the phone when filming.

Use the signed arm64 APK built from this version, package app.paywise.mobile, version code 750. Start with a clean guest profile and no saved bills. Keep docs/offer.png on a second screen. Film the small real payday separately with a dedicated payer, recipient and savings wallet. Use the same APK and clearly label the switch. Keep the final video under three minutes.

## Recording script

| Seconds | Screen and narration |
|---|---|
| 0–12 | Start on the actual phone. “My client offered two SOL. My rent is in dollars. How much can I count on?” Open the guest check and scan the README QR on a second screen. |
| 12–32 | Tap Check real value. “CoinGecko shows what my offer is worth. Jupiter shows what I could receive if I sold it now.” Point to the live gap and expiry timer. |
| 32–55 | Tap Try an example. “Let’s put rent at roughly 95% of that quote. How much can it fall?” Show Drop you can absorb. Tap the CoinGecko hourly range if available, then −10%. “At that price I’d be short by this much.” Show the estimated extra SOL. Refresh if needed. |
| 55–60 | Tap Preview USDC counteroffer. “Here’s what I’d send my client.” Show the proposed amount, cancel and end the example. |
| 60–85 | Label the cut “Small live payment”. Enter a small SOL offer and the actual payer. Connect the recipient wallet, refresh, review the exact amount and sign terms. Show the wallet approval and signed result. |
| 85–105 | Tap Continue, then Watch for this payment. Send the exact agreed amount from the payer wallet. Select the match or paste the transaction ID, then confirm the claim. |
| 105–130 | Open savings and tap Refresh price. Show the new Jupiter minimum and network fees. Review the conversion in the wallet, approve and wait for finality. |
| 130–155 | Show a bill with a positive remaining need below the proceeds. Confirm the savings wallet, tap Plan by due date, then switch back to the income wallet and approve Move to savings wallet. |
| 155–175 | Open Activity and show Payment received, Converted to USDC and Moved to savings. Tap Share receipts and save all three IDs. Show the balance left and an explorer receipt. |

Use dedicated wallets with SOL for fees. Pick a real payment size supported by a live route and a separate reserve wallet with a known starting balance. Check the bill and reserve before recording. Label time cuts for finality. Keep recovery phrases and PINs off camera. If a transaction is pending, recover it before retrying.

## Ship the exact build shown

1. Configure a real backend. Run backend live validation and smoke tests using the README. The older provider record is historical. Verify quote and intelligence responses on the phone.
2. For GitHub Actions, protect the seeker-release environment with reviewer approval. Set EXPO_PUBLIC_API_URL to the HTTPS origin without a trailing slash. Store PAYWISE_KEYSTORE_B64, PAYWISE_KEYSTORE_PASSWORD, PAYWISE_KEY_ALIAS and optional PAYWISE_KEY_PASSWORD in environment secrets. Reuse the original signing identity. Dispatch Build Seeker release on the reviewed default branch. Download the private arm64 artifact and extract it. It contains the APK, checksum and commit. For an x86 emulator build locally without PAYWISE_ARM64_ONLY.
3. Verify the checksum, compare the signer fingerprint to your existing release, install on a clean phone and test upgrade separately. Try camera refusal, guest quote, expiry during signing, wallet rejection and reconnect. Check signed terms after restart by reconnecting and rechecking the same offer. Never fund the sample payer. Use the separate small payment described above.
4. Use a dedicated test profile and capture each named screen with adb, e.g. `adb exec-out screencap -p > docs/evidence/quote.png`. Repeat for stress.png, signed.png and receipt.png. Review for sensitive information. Record the wallet flow with the phone recorder. Confirm playback while signed out, under three minutes.
5. Upload the verified APK to a public release and the demo to YouTube, Loom or X. Check all three transaction IDs against Activity and Solscan. Export PAYMENT_TX, SWAP_TX and RESERVE_TX to include public links after reviewing the wallet information they reveal. The script checks ID format only. From the root with Android build-tools on PATH run `node scripts/submission.mjs "$APK" "$APK_URL" "$VIDEO_URL" "$BUILD_COMMIT"`. It verifies signature, package, version, public download hash and distinct PNGs, then updates the README. Check video access, timestamps, commit provenance and rendered images manually. Commit the evidence and submit only to Seeker Mobile. No publishing is automatic.

## Validation in this source package

Node 24 passed 78 backend tests including four PostgreSQL tests. The same 30 mobile tests passed in both trees. Android prebuild generated version code 750 and Metro exported a Hermes bundle. Expo flagged a React Native patch difference and Metro used fallback resolution for two dependencies. The local simulation exercised nine API calls with simulated market, routing and ledger data. It accepted 35-second-old signed terms, settled 99 simulated USDC, allocated 60 against an 80 bill with 20 already saved and left 39. The script also checked 50,000 scenarios. A separate hosted rehearsal returned HTTP 200 for health, assessment and intelligence. The 2 SOL minimum was 113.948988 USDC. A simulated 10% decline left a 5.695911 USDC gap against the example target of 108.25. These are historical rehearsal numbers. The Android audit recorded 12 moderate findings. Device installation, production signing and mainnet receipts still require the release environment.
