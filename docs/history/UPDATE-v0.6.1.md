# PAYWISE v0.6.1 — review fixes

Based on v0.6.0. Fixes confirmed issues from the external review. No new features. Source release.

## Fixes
- **Dockerfile installs dependencies.** Pinned `node:22.16.0-bookworm-slim`, copies `package-lock.json`, runs `npm ci --omit=dev`. Before this, a container could not load the Seeker Genesis Token packages.
- **Seeker lookup is rate-limited.** It now counts against the upstream request budget, shares the concurrency cap, times out after 15 seconds, deduplicates concurrent requests and caches results for 10 minutes per wallet. Failures return a 502 upstream error.
- **Real SDK test.** A new test loads the actual `@solana-mobile/skr-genesis-token` package through the real provider and checks an unreachable RPC fails cleanly. The route test still mocks the lookup. Backend 55/55.
- **Seeker badge expires.** The verified badge and wallet-card status show only for 10 minutes after the check and state when it was checked.
- **Seeker evidence is labelled honestly.** In shared signed terms, the Genesis Token line is a separate, timestamped note that says it is not covered by the terms signature. It is included only while the check is fresh.
- **Financial wording.** "Market price says" → "Market valuation"; "You can actually get at least" → "Minimum quoted proceeds"; "FAIR TO ACCEPT" → "WITHIN YOUR LIMIT"; shared verdict text says quotes are not guaranteed until executed.
- **True MWA-only build.** `mobile/react-native.config.js`: with `PAYWISE_EXCLUDE_SEEKER_CONNECT=1`, autolinking leaves the Seeker Connect native module out of the Android build. Checked with Expo's autolinking resolver (module dropped, MWA kept); not checked with Gradle.
- **README** updated to v0.6.1, 55 tests, the verdict-first judge path, and a clear list of what is not yet verified. The unrecorded "shown in the demo video" claim is now a placeholder to fill only with evidence.

## Checks run
Backend 55/55, `tsc --noEmit` clean, Prettier clean, Android bundle (1,035 modules).

## Not addressed here
Native APK, device tests, live validation and evidence: these need the dev's machine, devices and keys (see the release guide).
