# PayWise 0.7.3 · Seeker recording and release

**A freelancer gets offered two SOL. Will it still cover the invoice if the price falls before payday?**

## Film a two-minute answer

| Seconds | Screen and narration |
|---|---|
| 0–12 | Start on the actual phone. “My client offered two SOL. My rent is in dollars. How much can I count on?” Open the guest check and scan the README QR on a second screen. |
| 12–32 | Tap Check real value. Point to the CoinGecko valuation, Jupiter minimum, time and haircut. Read today's real numbers. Show the largest pool and recent trading activity when available. |
| 32–55 | Set a private target slightly below the quoted amount. Try the historical range if available, then 10%. Show exactly when the target falls short. Call this a scenario. Refresh an expired quote. |
| 55–75 | Show the share preview. The client sees the quote while the private target stays on the phone. If a real offer breaches policy, show the USDC counteroffer. |
| 75–108 | Clear the QR's example payer, use your own test offer, connect a test wallet, refresh and sign within the quote window. Show the wallet message and the resulting signed terms. No transfer is required. Never record a recovery phrase, PIN or private notifications. |
| 108–120 | Show the saved signed terms or a verified Seeker badge if available. “Now I can negotiate before I do the work.” Show genuine settlement only if separately tested. |

## Ship the exact build shown

1. Configure a real backend. Run backend live validation and smoke tests using the README. The older provider record is historical. Verify quote and intelligence responses on the phone.
2. For GitHub Actions, protect the seeker-release environment with reviewer approval. Set EXPO_PUBLIC_API_URL to the HTTPS origin without a trailing slash. Store PAYWISE_KEYSTORE_B64, PAYWISE_KEYSTORE_PASSWORD, PAYWISE_KEY_ALIAS and optional PAYWISE_KEY_PASSWORD in environment secrets. Reuse the original signing identity. Dispatch Build Seeker release on the reviewed default branch. Download the private arm64 artifact and extract it. It contains the APK, checksum and commit. For an x86 emulator build locally without PAYWISE_ARM64_ONLY.
3. Verify the checksum, compare the signer fingerprint to your existing release, install on a clean phone and test upgrade separately. Try camera refusal, guest quote, expiry during signing, wallet rejection and reconnect. Check signed terms after restart by reconnecting and rechecking the same offer. Never fund the sample payer. Mainnet transfers are outside the demo.
4. Use a dedicated test profile and capture each named screen with adb, e.g. `adb exec-out screencap -p > docs/evidence/quote.png`. Repeat for stress.png and signed.png. Review for sensitive information. Record the wallet flow with the phone recorder. Confirm playback while signed out, under three minutes.
5. Upload the verified APK to a public release and the demo to YouTube, Loom or X. From the root with Android build-tools on PATH run `node scripts/submission.mjs "$APK" "$APK_URL" "$VIDEO_URL" "$BUILD_COMMIT"`. It verifies signature, package, version, public download hash and distinct PNGs, then updates the README. Check video access, timestamps, commit provenance and rendered images manually. Commit the evidence before submitting. No publishing is automatic.

## Validation in this source package

Node 24 passed 78 backend tests including four PostgreSQL tests. The same 27 mobile tests passed in both trees. Android prebuild generated version code 730 and Metro exported a Hermes bundle. Expo flagged a React Native patch difference and Metro used fallback resolution for two dependencies. The reserve instruction builder matched SPL Token 0.4.15 in 100 comparisons including the maximum u64. Android npm audit reported 12 moderate findings and zero high or critical. The backend production audit reported zero. These checks do not establish live provider behavior, device compatibility or mainnet settlement. The signed release workflow and submission script still require real credentials and artifacts for end-to-end verification.
