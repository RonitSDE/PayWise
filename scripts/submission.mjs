// Local only. Bind the README to the exact APK, public download, video and four phone captures.
import fs from 'node:fs'
import { decodeBase58 } from '../shared/base58.ts'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const [apk, download, video, commit] = process.argv.slice(2)
assert(apk && download && video && /^[a-f0-9]{40}$/.test(commit ?? ''), 'Usage: node scripts/submission.mjs APK APK_URL VIDEO_URL COMMIT_SHA')
for (const url of [download, video]) {
  const parsed = new URL(url)
  assert(parsed.protocol === 'https:' && !parsed.username && !parsed.password && !/[()\s<>]/.test(url))
}
assert(/(^|\.)(youtube\.com|youtu\.be|loom\.com|x\.com)$/.test(new URL(video).hostname))
const digest = b => createHash('sha256').update(b).digest('hex')
const cert = execFileSync('apksigner',['verify','--print-certs',apk],{encoding:'utf8'})
assert(cert.toLowerCase().includes('signer #1 certificate sha-256 digest: 87cb5f0099e13509b6932bbd74fa7699dcf624937d3af7b2471a4ef6718d6fa0'), 'Unexpected release key')
const info = execFileSync('aapt',['dump','badging',apk],{encoding:'utf8'})
assert(info.includes("package: name='app.paywise.mobile'") && info.includes("versionName='0.7.5'") && !info.includes('application-debuggable'))
const sha = digest(fs.readFileSync(apk))
const response = await fetch(download,{signal:AbortSignal.timeout(120000)})
assert(response.ok && response.url.startsWith('https:') && response.body)
const hash = createHash('sha256')
for await (const bytes of response.body) hash.update(bytes)
assert.equal(hash.digest('hex'),sha,'Public APK differs from local APK')
const files = ['quote','stress','signed','receipt']
const seen = new Set()
const images = files.map(label => {
  const path = 'docs/evidence/' + label + '.png'
  const bytes = fs.readFileSync(path)
  assert(bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a' && bytes.readUInt32BE(16) >= 320)
  seen.add(digest(bytes))
  return '<img width="235" alt="' + label + '" src="' + path + '">'
})
assert.equal(seen.size,files.length,'Use four different screenshots')
const readme = fs.readFileSync('README.md','utf8')
const pattern = /<!-- release-start -->[\s\S]*?<!-- release-end -->/
assert(pattern.test(readme))
const labels = ['Payment', 'Conversion', 'Reserve']
const signatures = [process.env.PAYMENT_TX, process.env.SWAP_TX, process.env.RESERVE_TX]
const links = []
if (signatures.some(Boolean)) {
  assert.equal(new Set(signatures).size, 3, 'Provide three distinct signatures')
  for (const [index, signature] of signatures.entries()) {
    decodeBase58(signature, 64)
    links.push('[' + labels[index] + '](https://solscan.io/tx/' + signature + ')')
  }
}
const block = ['<!-- release-start -->','[Install Android APK]('+download+') · [Watch wallet demo]('+video+')',
  'Source `'+commit+'` · SHA-256 `'+sha+'`',images.join(' '),links.join(' · '),'<!-- release-end -->'].join('\n\n')
fs.writeFileSync('README.md',readme.replace(pattern,()=>block))
console.log('README updated. Review the video and captures in a signed-out browser before submitting.')
