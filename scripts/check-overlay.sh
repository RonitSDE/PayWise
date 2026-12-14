#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
diff -qr --exclude=shared mobile/src android-app/src
diff -qr --exclude=package.json shared android-app/src/shared
diff -qr mobile/test android-app/test
for path in app.config.js App.tsx index.js paywise-polyfill.js signing widget; do
  diff -qr "mobile/$path" "android-app/$path"
done
