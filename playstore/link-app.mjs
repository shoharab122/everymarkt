// Connects the app to the website, so it opens full screen without an address bar.
//   node playstore/link-app.mjs "AB:CD:…"     (SHA-256 of the "App signing key certificate" in Play Console > Protected with Play > Play app signing)
import { mkdirSync, writeFileSync } from 'node:fs'
const all = process.argv.slice(2).join(' ').toUpperCase().match(/(?:[0-9A-F]{2}:){31}[0-9A-F]{2}|\b[0-9A-F]{64}\b/g) || []
const found = [...new Set(all.map(x => x.replace(/:/g, '').match(/../g).join(':')))]
if (!found.length) { console.error('That is not a SHA-256 fingerprint. It has 32 pairs with ":" between them, like 14:6D:E9:…\nDo not use the SHA-1 line.'); process.exit(1) }
mkdirSync('public/.well-known', { recursive: true })
writeFileSync('public/.well-known/assetlinks.json', JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.everymarkt.app', sha256_cert_fingerprints: found } }], null, 2) + '\n')
console.log('✓ Saved. Now push it:\n  git add public/.well-known && git commit -m "Link the Android app" && git push')
