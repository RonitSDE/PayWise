# PAYWISE v0.3.2: launch-crash fix and judge-first UX

Baseline: v0.3.1.

## Critical fix: launch crash (`Buffer is not defined`)
`index.js` assigned `global.Buffer` after its `import` statements. ES imports run before the module body, so any module that touched the global `Buffer` while loading crashed the app. Rendering the app surfaced this as a blank screen with "Buffer is not defined". React Native has no built-in `Buffer`, so the APK was likely affected too.

The polyfills now live in `paywise-polyfill.js`, imported first, following the same pattern as the official template's `polyfill.js`.

## UX upgrades
- **First-run welcome.** It explains the product in one line and three steps, then offers **Go live with my wallet** (which opens the wallet immediately) or **Explore the demo first**. The choice is remembered. Before this, the app opened in demo mode and going live meant finding a small header toggle.
- **Token quick picks.** SOL, BONK, JUP, WIF and USDC are one tap each, plus "Other…" (paste any mint) and Scan QR. Before this, live mode required pasting a 44-character mint address.
- **Plain-English inputs.** "How many tokens are you being paid?" and "Max haircut you'll accept", with 2/5/10% presets, replace "Token quantity" and "Maximum minimum-proceeds shortfall (%)".
- **Verdict hero.**
  - Shows "Market price says ~~$1,000~~. You can actually get at least $780 USDC. −22% haircut", plus a **FAIR TO ACCEPT** or **ASK FOR USDC** verdict.
  - Details (expected proceeds, liquidity, route) sit below.
- **Journey stepper.** Check → Sign → Get paid → Convert → Reserve, shown in live mode on Offer and Reserve, so the user always knows where they are.
- **Focused Home before connecting.** One connect card replaces two connect buttons and empty "—" cards.
- **Less clutter.** "Verify income" appears only after an offer is checked (step 3).
- **Small touches:** tabs open at the top, a connected-wallet pill in the header, and haptic feedback when terms are signed and when payment, conversion and reserve are verified.

## Verified on 11 Dec 2026
- `tsc --noEmit` passes against the official `expo-web3js-wallet` template.
- `expo export --platform android` bundles: 1,026 modules, no errors.
- Backend: 51/51 tests pass.
- Screens rendered through React Native Web in headless Chrome at 412×915. This is a layout check, not a device test.

Still not verified: a Gradle build, a signed APK, running on a device, live credentials, and mainnet transactions.
