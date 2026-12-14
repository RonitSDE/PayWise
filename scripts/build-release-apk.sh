#!/usr/bin/env bash
# Build, sign and verify the PAYWISE release APK. Run from the repo root using the included android-app.
# Needs JDK 17+, the Android SDK, and these variables (never commit them):
#   PAYWISE_KEYSTORE_PATH      absolute path to your release keystore, outside this repo
#   PAYWISE_KEYSTORE_PASSWORD  keystore password
#   PAYWISE_KEY_ALIAS          key alias
#   PAYWISE_KEY_PASSWORD       optional; defaults to the keystore password
#   PAYWISE_VERSION_CODE       optional; raise it for every new release (default 750, from app.config.js)
#   PAYWISE_ARM64_ONLY=1       optional; build for arm64-v8a only (Seeker and modern phones), about a third the size
#   EXPO_PUBLIC_SOLANA_NETWORK=devnet  optional; a devnet test build (point EXPO_PUBLIC_API_URL at a devnet backend)
# Set EXPO_PUBLIC_API_URL (https) in android-app/.env or the environment first: it is baked into the app.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/android-app"
fail() { echo "ERROR: $*" >&2; exit 1; }

[[ -d "$APP" ]] || fail "android-app/ not found. Run scripts/bootstrap-android.sh first."
for v in PAYWISE_KEYSTORE_PATH PAYWISE_KEYSTORE_PASSWORD PAYWISE_KEY_ALIAS; do
  [[ -n "${!v:-}" ]] || fail "$v is not set"
done
[[ -f "$PAYWISE_KEYSTORE_PATH" ]] || fail "Keystore not found at $PAYWISE_KEYSTORE_PATH"
case "$(realpath "$PAYWISE_KEYSTORE_PATH")" in "$ROOT"/*) fail "Keystore must be outside the repo";; esac

API="${EXPO_PUBLIC_API_URL:-}"
if [[ -z "$API" && -f "$APP/.env" ]]; then API="$(grep -E '^EXPO_PUBLIC_API_URL=' "$APP/.env" | tail -1 | cut -d= -f2-)"; fi
[[ "$API" == https://* && "$API" != *YOUR_PAYWISE* ]] || fail "EXPO_PUBLIC_API_URL must be your real https backend URL"

export PAYWISE_KEYSTORE_PATH PAYWISE_KEYSTORE_PASSWORD PAYWISE_KEY_ALIAS
cd "$APP"
if [[ "${PAYWISE_INSTALLED:-}" != 1 ]]; then npm ci --legacy-peer-deps; fi
npm run paywise:typecheck
npm run paywise:test
npx expo prebuild --platform android --clean --no-install
ABI_ARGS=()
if [[ "${PAYWISE_ARM64_ONLY:-}" == "1" ]]; then ABI_ARGS=(-PreactNativeArchitectures=arm64-v8a); fi
(cd android && ./gradlew assembleRelease "${ABI_ARGS[@]+"${ABI_ARGS[@]}"}")

APK="$APP/android/app/build/outputs/apk/release/app-release.apk"
[[ -f "$APK" ]] || fail "APK not produced"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
SIGNER="$(ls -d "$SDK"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1 || true)"
[[ -n "$SIGNER" ]] || fail "apksigner not found. Set ANDROID_HOME to your Android SDK."
CERTS="$("$SIGNER" verify --print-certs "$APK")"
echo "$CERTS"
# apksigner prints "Signer #1 certificate ..." or, from build-tools 37, "V2 Signer: certificate ...". Every signer must be the release key.
RELEASE_CERT="87cb5f0099e13509b6932bbd74fa7699dcf624937d3af7b2471a4ef6718d6fa0"
DIGESTS="$(grep -Ei "certificate SHA-256 digest:" <<<"$CERTS" | awk '{print tolower($NF)}' | sort -u)"
[[ "$DIGESTS" == "$RELEASE_CERT" ]] || fail "Unexpected release certificate. Check the 0.7.2 signing identity."
if grep -qi "Android Debug" <<<"$CERTS"; then fail "APK is signed with the debug key"; fi

mkdir -p "$ROOT/dist"
VERSION="$(node -p "require('./package.json').version")"
# The network is baked in like the API URL: name devnet builds so they can never pass for a release.
NETWORK="${EXPO_PUBLIC_SOLANA_NETWORK:-}"
if [[ -z "$NETWORK" && -f "$APP/.env" ]]; then NETWORK="$(grep -E '^EXPO_PUBLIC_SOLANA_NETWORK=' "$APP/.env" | tail -1 | cut -d= -f2-)"; fi
SUFFIX=""; [[ "$NETWORK" == "devnet" ]] && SUFFIX="-devnet"
[[ "${PAYWISE_ARM64_ONLY:-}" == "1" ]] && SUFFIX="$SUFFIX-arm64"
OUT="$ROOT/dist/PAYWISE-$VERSION$SUFFIX.apk"
cp "$APK" "$OUT"
(cd "$ROOT/dist" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256")
echo "APK:     $OUT"
echo "Size:    $(wc -c <"$OUT") bytes"
echo "SHA-256: $(sha256sum "$OUT" | cut -d' ' -f1)"
VERSION_CODE="${PAYWISE_VERSION_CODE:-$(grep -oE 'DEFAULT_VERSION_CODE = [0-9]+' app.config.js | grep -oE '[0-9]+$')}"
echo "Record the SHA-256, size, versionName $VERSION and versionCode $VERSION_CODE in the README and docs/evidence."
