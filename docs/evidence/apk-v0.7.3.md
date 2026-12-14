# Historical build v0.7.3

| | |
|---|---|
| File | `PAYWISE-v0.7.3-final.apk` (attach to the GitHub release; never commit it) |
| Version | 0.7.3, version code 730, package `app.paywise.mobile` |
| ABI | arm64-v8a (Solana Seeker and modern Android phones) |
| Size | 55,799,869 bytes |
| APK SHA-256 | `363123293565c85c87b6e46f96dbadbd7c16ad5fd7d9c7b6122a4055ce536662` |
| Signing certificate SHA-256 | `87cb5f0099e13509b6932bbd74fa7699dcf624937d3af7b2471a4ef6718d6fa0` |
| Built from | commit `fbab416` |
| Backend | `https://paywise-8zvi.onrender.com` (Render, Docker) with Neon Postgres |

Check a download with `shasum -a 256 PAYWISE-v0.7.3-final.apk` and the signer with `apksigner verify --print-certs PAYWISE-v0.7.3-final.apk`. Both values must match the table.

Live backend checks: `curl https://paywise-8zvi.onrender.com/health` returns `{"ok":true,"configured":true,"database":"ok","network":"mainnet-beta"}`, and `npm --prefix backend run smoke -- https://paywise-8zvi.onrender.com` passes 10 of 10.

