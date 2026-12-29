import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DEPS, FIXED, HOME, depPage } from './src/lib/pages.js'
import { fill, headOf, homeFacts, pageFacts, textOf } from './worker/pages.js'

// Security headers for every page and file that `vite preview` serves (your live site).
// Step 1: keep CSP as "Report-Only" and test. Step 2: rename it to "Content-Security-Policy".
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://*.tile.openstreetmap.org",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "frame-src https://maps.google.com https://www.google.com",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

const SECURITY_HEADERS = {
  'Content-Security-Policy-Report-Only': CSP,
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(self), microphone=(), payment=()',
}

// Domains the live site answers on. A leading dot means "this domain and all its subdomains"
// (".everymarkt.com" covers everymarkt.com and www.everymarkt.com).
// Change ".everymarkt.com" if your new domain is different (e.g. ".everymarkt.shop").
// Never use `true` here: it accepts any domain, which allows DNS-rebinding tricks.
const ALLOWED_HOSTS = [
  '.everymarkt.com', // new name
  '.evermarkt.com',  // previous name: harmless to keep
  '.pinkish.shop',   // old domain: keep it until it redirects to the new one
  '.onrender.com',   // your Render address (render.yaml), also used for testing
]

// The shop opens faster: with the page itself, the server already names the files the shop needs, so the browser fetches them
// at the same time instead of one after another. Written into dist/_headers for "/" only (not for sellers, riders or admin).
const earlyShop = () => { let env = {}; return {
  name: 'early-shop', apply: 'build', configResolved(c) { env = c.env || {} },
  writeBundle(o, bundle) {
    try {
      const all = Object.values(bundle).filter(f => f.type === 'chunk'), shop = all.find(f => (f.moduleIds || []).some(m => /\/src\/App\.jsx$/.test(m.replace(/\\/g, '/')))), entry = all.find(f => f.isEntry)
      const file = resolve(o.dir, '_headers'); if (!shop || !entry || !existsSync(file)) return
      const js = new Set(), css = new Set(), add = n => { const f = bundle[n]; if (!f || js.has(n)) return; js.add(n); f.viteMetadata?.importedCss?.forEach(c => css.add(c)); f.imports.forEach(add) }
      add(entry.fileName); add(shop.fileName)
      const files = [...[...css].map(c => `</${c}>; rel=preload; as=style; crossorigin`), ...[...js].map(c => `</${c}>; rel=modulepreload; crossorigin`)], lines = ['']
      for (const f of files) { const n = lines.length - 1; if (lines[n].length + f.length > 1800) lines.push(f); else lines[n] += (lines[n] ? ', ' : '') + f } // Cloudflare reads lines of up to 2,000 characters
      // the banner settings, the products and the shops too (same addresses as in src/lib/heroEarly.js and shopEarly.js), each on a line of its own
      const u = env.VITE_SUPABASE_URL, k = env.VITE_SUPABASE_ANON_KEY, early = u && k ? ['site_settings?select=value&key=eq.hero&', 'products?select=*&or=(is_active.is.null,is_active.eq.true)&order=created_at.desc,id.asc&offset=0&limit=1000&', 'rpc/public_shops?', 'rpc/pk_live_shops?'].map(q => `<${u}/rest/v1/${q}apikey=${encodeURIComponent(k)}>; rel=preload; as=fetch; crossorigin`) : []
      const rule = (path, l) => `\n${path}\n${l.map(x => '  Link: ' + x).join('\n')}\n`
      appendFileSync(file, rule('/', [...lines, ...early]) + [...DEPS.map(k => depPage(k).path), '/deals', '/categories'].map(p => rule(p, [...lines, ...early.slice(1)])).join('')) // the other pages have no banner
    } catch (e) { console.warn('early-shop skipped:', e.message) } // only a speed-up: the build never fails because of it
  },
} }

// Every important page gets a file of its own with its own title and text (dist/women.html, dist/sell.html …). Cloudflare serves it on
// /women, /sell … and the store starts in it as always. Google and WhatsApp read it without starting the store.
const ownPages = () => { let env = {}; return {
  name: 'own-pages', apply: 'build', configResolved(c) { env = c.env || {} },
  writeBundle(o) {
    const file = resolve(o.dir, 'index.html'); if (!existsSync(file)) return
    const u = env.VITE_SUPABASE_URL, k = env.VITE_SUPABASE_ANON_KEY // the public key of the store, for worker/pages.js
    const html = readFileSync(file, 'utf8').replace('</head>', () => (u && k ? `  <meta name="em-db" content="${u}|${k}" />\n` : '') + '</head>')
    writeFileSync(file, fill(html, headOf(HOME, { facts: homeFacts() }), textOf(HOME)))
    for (const m of [...DEPS.map(depPage), ...Object.values(FIXED)]) writeFileSync(resolve(o.dir, m.path.slice(1) + '.html'), fill(html, headOf(m, { facts: pageFacts(m) }), textOf(m)))
  },
} }

export default defineConfig({
  plugins: [react(), earlyShop(), ownPages()],
  preview: {
    headers: SECURITY_HEADERS,
    allowedHosts: ALLOWED_HOSTS,
  },
  build: { assetsDir: 'static', sourcemap: false }, // do not publish your original source code
})