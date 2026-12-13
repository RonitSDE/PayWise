# PAYWISE v0.4.1 — CoinGecko doc alignment + polish

Based on v0.4.0. Source release, not a live-verified APK.

## Changes
- Token trades request now uses only documented parameters: `trading_period=1d&per_page=100`. Removed `include_anomalous` and the `is_anomalous` filter; neither appears in CoinGecko's trades docs. Direction and token checks stay.
- CoinGecko attribution now reads "Powered by CoinGecko API" and links to https://www.coingecko.com/en/api/.
- `mobile/App.tsx` formatted with the template's Prettier config.
- Small `◆ SEEKER` header badge when the Android model string contains "seeker". Unverified on hardware until tested on a Seeker.
- Corrected the v0.4.0 note that called the removed parameter "documented".
- Versions bumped to 0.4.1. Backend: 53/53 tests pass. `tsc --noEmit` and `expo export --platform android` pass in the official template scaffold.

## Still required before submitting
1. Rotate the CoinGecko key (the v0.4.0 notes say it was shared) and keep it backend-only.
2. `cd backend && npm run validate:live` with the new key; check that every endpoint is `pass`.
3. Build the APK, run the judge path with Fake Wallet: Go live, BONK, Check, Sign terms.
4. Deploy backend over HTTPS through 22 Dec 2026; set the URL in the app.
5. Record the ≤3-minute video and add real device screenshots to the README.
6. Fill the README "built from 1 Dec" section if PAYWISE existed before the window.
7. CoinGecko access form due 12 Dec 23:59 UTC.
