# PAYWISE v0.4.3 — release build tooling

Based on v0.4.2. No product features changed. Source release; nothing here has produced an APK yet.

## Changes
- **Release signing.** `mobile/signing/withReleaseSigning.js` is an Expo config plugin, enabled when `PAYWISE_KEYSTORE_PATH` is set at prebuild. It replaces the template's debug-key release signing with a `release` signing config read from environment variables. Checked by running `expo prebuild` on a scaffold copy and reading the generated `android/app/build.gradle`; Gradle itself was not run.
- **versionCode.** `app.config.js` now sets `android.versionCode` (default 403, override with `PAYWISE_VERSION_CODE`). Before this the generated project had `versionCode 1`. Every later release needs a higher value.
- **`scripts/build-release-apk.sh`.** Checks the keystore is outside the repo and the backend URL is https, typechecks, prebuilds, runs `assembleRelease`, refuses an APK signed with the debug key, runs `apksigner verify --print-certs`, and prints size and SHA-256. Syntax checked only (`bash -n`).
- **Seeker kill switch.** `EXPO_PUBLIC_ENABLE_SEEKER_CONNECT=0` hides Seeker Connect so only Mobile Wallet Adapter is offered. Documented in `.env.example`.
- **EAS profile.** `dapp-store` profile in `eas.json` with `buildType: apk`. The default EAS output is an AAB, which is not an installable APK.
- `bootstrap-android.sh` also copies the `signing/` directory.

## Native requirements, from the generated project
`expo prebuild` on the scaffold (Expo SDK 58, React Native 0.88.0) produced a project that takes its versions from React Native's own catalog (`node_modules/react-native/gradle/libs.versions.toml`):

| Item | Value | Seeker Connect minimum |
| --- | --- | --- |
| compileSdk | 37 | 36 |
| Android Gradle Plugin | 9.2.1 | 8.9.1 |
| Kotlin | 2.2.0 | 2.0 |
| minSdk / targetSdk | 24 / 36 | not stated |

These meet the minimums on paper. They have not been confirmed by a real Gradle build, and it is not known whether the Seeker Connect Android module builds under AGP 9. The first `assembleRelease` answers that.

## Checks run
`tsc --noEmit` clean, Prettier clean on `src/`, Android bundle builds (1,028 modules), backend 53/53 tests.

## Still required
Everything in the final release guide: deploy the backend, `validate:live`, build and install the signed APK, device tests including a real Seeker, the mainnet lifecycle run, CI for the Android build, secret scan, README evidence, video.
