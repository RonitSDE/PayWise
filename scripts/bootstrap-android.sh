#!/usr/bin/env bash
# Creates android-app/ from the official Solana Mobile template and overlays the PAYWISE app on top.
# Run from anywhere; refuses to overwrite an existing android-app/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/android-app"
cd "$ROOT"
[[ -e "$APP" ]] && { echo 'android-app already exists; refusing to overwrite' >&2; exit 1; }

# Mandatory official hackathon scaffold; keep generated provenance and starter in git.
npx solana-mobile@latest create android-app --template expo-web3js-wallet --skip-install
cd "$APP"
npm install
# Expo picks SDK-matched versions for native modules.
npx expo install expo-camera expo-notifications expo-secure-store expo-haptics expo-sharing react-native-view-shot \
  @react-native-async-storage/async-storage react-native-get-random-values react-native-url-polyfill expo-dev-client \
  react-native-safe-area-context @expo/vector-icons
npm install @solana/web3.js@1 @solana-mobile/mobile-wallet-adapter-protocol-web3js \
  @solana-mobile/seeker-connect-react-native buffer
# The template's react-native-snackbar (used only by its sample screens) breaks R8 release builds.
npm uninstall react-native-snackbar

# PAYWISE overlay. The template's own src/ is kept as src.template for provenance.
[[ -d src ]] && mv src src.template
cp "$ROOT/mobile/tsconfig.json" "$ROOT/mobile/App.tsx" "$ROOT/mobile/index.js" "$ROOT/mobile/paywise-polyfill.js" "$ROOT/mobile/react-native.config.js" .
# -L dereferences src/shared (a symlink to the repo's shared/ protocol code) into real files for Metro.
cp -RL "$ROOT/mobile/src" ./src
cp -R "$ROOT/mobile/test" ./test
rm -f src/shared/package.json

node --input-type=module - <<'JS'
import fs from 'node:fs'
const p = JSON.parse(fs.readFileSync('package.json', 'utf8'))
p.name = 'paywise'
p.version = '0.7.6'
p.main = './index.js'
p.scripts = {
  ...p.scripts,
  'check': 'npm run paywise:typecheck && npm run paywise:test',
  'paywise:typecheck': 'tsc --noEmit',
  'paywise:test': 'node --import ./test/resolve-ts.mjs --test "test/*.test.ts"',
  'paywise:android': 'expo run:android',
}
fs.writeFileSync('package.json', JSON.stringify(p, null, 2) + '\n')
JS

# app.config.js merges the generated template's app.json (if present); keep the template's config for review.
for f in app.config.ts app.config.js; do [[ -f "$f" ]] && mv "$f" "$f.template"; done
cp "$ROOT/mobile/app.config.js" "$ROOT/mobile/eas.json" "$ROOT/mobile/.env.example" .
cp -R "$ROOT/mobile/assets-paywise" "$ROOT/mobile/widget" "$ROOT/mobile/signing" .
npm install --package-lock-only
printf '\nScaffold created. Next: configure .env, then npm run paywise:typecheck && npm run paywise:test,\nnpx expo prebuild and npx expo run:android on a physical device. Commit the generated lockfile and scaffold.\n'
