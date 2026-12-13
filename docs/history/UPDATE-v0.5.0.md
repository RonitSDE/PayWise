# PAYWISE v0.5.0 — light fintech theme

Based on v0.4.3. Visual change only: no wallet, signing, backend or API logic changed. Source release; no APK has been built.

## Changes
- **New look.** Light page (`#F4F7F6`), white cards with a soft shadow, near-black ink, one deep Solana-green accent (`#0A8F62`), dark primary buttons with white text. No purple. Warning amber and error red were darkened for contrast on light.
- **Logo and icon.** Dark tile with a Solana-green "P" in the header and welcome screen; new app icon (dark green with a green-to-teal "P"); adaptive icon background and notification color updated; `userInterfaceStyle` set to `light`; status bar uses dark content.
- **Seeker Connect button** is drawn with `theme="light"`.
- **Clearer mode chip.** The header chip now reads "DEMO · tap to go live" or "LIVE · tap for demo".
- **Shorter welcome copy.** The three steps already carry the detail.
- `docs/ui-preview/` replaced with web renders of the new theme (layout check only, not device screenshots).
- Default `versionCode` is now 500.

## Checks run
`tsc --noEmit` clean, Prettier clean, Android bundle builds (1,028 modules), web render shows no runtime errors on welcome, demo (offer, verdict, reserve, activity) and live (connect, offer) screens, backend 53/53.

## Not checked
- Real device rendering, including the native Seeker button in light theme, system status bar color and the adaptive icon mask.
- Live-mode screens after a wallet is connected (verdict from real data, reserve, receipt) in the light theme.
- The optional home-screen widget still uses its old colors (`mobile/widget`); it is off by default.
- Contrast was judged by eye in renders, not measured.
