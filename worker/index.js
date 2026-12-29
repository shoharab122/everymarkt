// =====================================================================
// Everymarkt · the small server part of everymarkt.com (a Cloudflare Worker, published with every push).
// Pages and files are served by Cloudflare itself. Only the addresses in wrangler.jsonc (run_worker_first) come here:
//
//   POST /api/photo  { "u": "https://shop.com/photo.jpg" }  →  the picture
//   /p/… /c/… /shop/… and /sitemap.xml  →  worker/pages.js: the page with its own title, photo and price for Google and WhatsApp
//
// Why: a browser may not read pictures of another website, a server may. This is how a seller can add products with picture links.
// Kept safe: only for people who are logged in on everymarkt.com · only real pictures (checked by their first bytes) ·
// never a web page, never an address inside a private network · limits on size, time and number.
// =====================================================================
import { directLink, picKind } from '../src/lib/links.js'
import { routeOf } from '../src/lib/pages.js'
import { servePage, sitemap } from './pages.js'

const BACKEND = 'https://kkhgxivzppkabinnvtyw.supabase.co'
const MAX = 15e6, HOPS = 5, WAIT = 15000, PER_HOUR = 2000
const ASK = { 'user-agent': 'Mozilla/5.0 (compatible; EverymarktPhotos/1.0; +https://everymarkt.com)', accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8' }
const STATUS = { link: 400, login: 401, no: 403, gone: 404, big: 413, page: 415, kind: 415, many: 429, down: 502, busy: 503, slow: 504 }

const safe = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin' }
const say = why => new Response(JSON.stringify({ why }), { status: STATUS[why] || 500, headers: { ...safe, 'content-type': 'application/json', 'cache-control': 'no-store' } })
class Stop extends Error { constructor(why) { super(why); this.why = why } }
const pause = ms => new Promise(r => setTimeout(r, ms))

// ---------------- who is asking ----------------
const known = new Map() // login → { id, until }, so 200 pictures do not mean 200 questions to the database
async function person(req) {
  const auth = req.headers.get('authorization') || '', key = req.headers.get('apikey') || ''
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || !key) throw new Stop('login')
  const k = known.get(auth); if (k && k.until > Date.now()) return k.id
  let r
  for (let n = 0; n < 2; n++) { try { r = await fetch(BACKEND + '/auth/v1/user', { headers: { authorization: auth, apikey: key }, signal: AbortSignal.timeout(8000) }); if (r.status < 500) break } catch { r = null } await pause(400) }
  if (!r || r.status >= 500 || r.status === 429) throw new Stop('busy')
  const id = r.ok ? (await r.json().catch(() => null))?.id : null; if (!id) throw new Stop('login')
  if (known.size > 500) known.clear()
  known.set(auth, { id, until: Date.now() + 3e5 }); return id
}
const count = new Map()
function limit(id) {
  const h = Math.floor(Date.now() / 36e5), c = count.get(id); if (count.size > 2000) count.clear()
  const n = c?.h === h ? c.n + 1 : 1; count.set(id, { h, n }); if (n > PER_HOUR) throw new Stop('many')
}

// ---------------- the picture ----------------
export function allowed(v, own) {
  let u; try { u = new URL(String(v)) } catch { throw new Stop('link') }
  const h = u.hostname.toLowerCase().replace(/\.$/, '')
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port || String(v).length > 3000) throw new Stop('link')
  if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h.includes('[') || h === own || /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|arpa|test|invalid|example)$/.test(h)) throw new Stop('link')
  return u
}
async function ask(u, own) {
  for (let i = 0; i <= HOPS; i++) {
    let r
    try { r = await fetch(u.href, { redirect: 'manual', headers: ASK, signal: AbortSignal.timeout(WAIT), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '300-599': 0 } } }) } catch (e) { throw new Stop(/timeout|abort/i.test(e?.name + ' ' + e?.message) ? 'slow' : 'down') }
    if (![301, 302, 303, 307, 308].includes(r.status)) return r
    const to = r.headers.get('location'); r.body?.cancel().catch(() => {}); if (!to) throw new Stop('gone')
    let n; try { n = new URL(to, u) } catch { throw new Stop('link') } // every step is checked again: a link may not lead into a private network
    u = allowed(n.href, own)
  }
  throw new Stop('link')
}
async function read(r) {
  if (+(r.headers.get('content-length') || 0) > MAX) { r.body?.cancel().catch(() => {}); throw new Stop('big') }
  const parts = []; let n = 0
  try { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > MAX) { rd.cancel().catch(() => {}); throw new Stop('big') } parts.push(value) } } catch (e) { throw e instanceof Stop ? e : new Stop(/timeout|abort/i.test(e?.name + ' ' + e?.message) ? 'slow' : 'down') }
  if (parts.length === 1) return parts[0]
  const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out
}
// a firewall or "are you a robot" page instead of the picture
const GUARD = /security check|captcha|are you (a )?(human|robot)|verify you are|access denied|forbidden|just a moment|attention required|firewall|blocked/i
async function picture(link, own) {
  const r = await ask(allowed(directLink(link), own), own), s = r.status
  if (s === 404 || s === 410) { r.body?.cancel().catch(() => {}); throw new Stop('gone') }
  if (s >= 500 || s === 429 || s === 408) { r.body?.cancel().catch(() => {}); throw new Stop('down') }
  if (s < 200 || s > 299) { r.body?.cancel().catch(() => {}); throw new Stop('no') }
  const b = await read(r), kind = picKind(b)
  if (kind.startsWith('image/')) return { b, kind }
  if (kind === 'page') { const t = new TextDecoder().decode(b.subarray(0, 60000)); throw new Stop(/^\s*(<\?xml|<svg)/i.test(t) ? 'kind' : GUARD.test(t) ? 'no' : 'page') }
  throw new Stop(b.length ? 'kind' : 'down')
}

async function photo(req) {
  try {
    if (req.method !== 'POST') return new Response('', { status: 405, headers: { ...safe, allow: 'POST' } })
    const me = new URL(req.url), from = req.headers.get('origin')
    if (from && from !== me.origin) throw new Stop('login') // only our own pages
    if (+(req.headers.get('content-length') || 0) > 5000) throw new Stop('link')
    limit(await person(req))
    const { u } = await req.json().catch(() => ({})); if (typeof u !== 'string') throw new Stop('link')
    let got
    try { got = await picture(u, me.hostname) } catch (e) { if (e.why !== 'down') throw e; await pause(500); got = await picture(u, me.hostname) } // a hiccup: once more
    return new Response(got.b, { headers: { ...safe, 'content-type': got.kind, 'content-length': String(got.b.length), 'content-disposition': 'attachment', 'cache-control': 'private, max-age=600' } })
  } catch (e) { return say(e instanceof Stop ? e.why : 'down') }
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url)
    if (pathname === '/api/photo') return photo(req)
    if (pathname.startsWith('/api/')) return new Response('{"why":"gone"}', { status: 404, headers: { ...safe, 'content-type': 'application/json' } })
    if (req.method === 'GET' || req.method === 'HEAD') {
      try {
        if (pathname === '/sitemap.xml') return await sitemap(req, env)
        const r = routeOf(pathname); if (r.k === 'p' || r.k === 'c' || r.k === 'shop') return await servePage(req, env, r)
      } catch { /* the normal page */ }
    }
    return env.ASSETS.fetch(req) // everything else: exactly as before
  },
}
