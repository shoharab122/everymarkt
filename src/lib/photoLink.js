// Everymarkt · a picture link → a photo, ready to use like one that was chosen on the phone.
//   1. our own server gets it (worker/index.js): works for most websites
//   2. when that website refuses our server, this phone or computer asks itself (works when the website allows it)
//   3. still nothing: the seller gets the reason in simple words, and can choose the photo by hand
import { supabase } from '../api.js'
import { directLink, hostOf, nameOf, picKind } from './links.js'

const MAX = 15e6, sleep = ms => new Promise(r => setTimeout(r, ms))
const TEXT = {
  gone: () => 'This picture does not exist any more. Check the link.',
  page: () => 'This link opens a web page, not a picture. Open the picture itself, copy its address and try that.',
  kind: () => 'This kind of picture does not work here. Use a JPG, PNG or WebP picture.',
  big: () => 'This picture is too big (max 15 MB).',
  link: () => 'This is not a picture link.',
  no: h => `${h} does not give its pictures to other websites.`,
  down: h => `${h} does not answer.`, slow: h => `${h} is too slow and did not answer.`,
  many: () => 'Too many pictures in a short time. Wait an hour and press Try again.',
  login: () => 'Please log in again.', busy: () => 'Everymarkt is busy. Press Try again.', net: () => 'Your internet connection dropped.',
}
export class LinkError extends Error { constructor(why, link) { const h = hostOf(link); super((TEXT[why] || TEXT.down)(h)); this.why = why; this.host = h } }
const offline = () => navigator.onLine === false

// per website: how it went so far. A website that refuses is not asked 200 times: its firewall would block even longer.
const sites = new Map()
const site = h => { let s = sites.get(h); if (!s) sites.set(h, s = { self: 0, server: 0, bad: 0, until: 0 }); return s }
export const forgetSites = () => sites.clear()

async function timed(fn, ms) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { return await fn(c.signal) } finally { clearTimeout(t) } }
async function toFile(r, link) {
  const b = await r.blob(); if (b.size > MAX) throw new LinkError('big', link)
  const kind = picKind(new Uint8Array(await b.slice(0, 400).arrayBuffer())); if (!kind.startsWith('image/')) throw new LinkError(kind === 'page' ? 'page' : 'kind', link)
  return new File([b], nameOf(link).slice(-80) || 'photo', { type: kind })
}
let session = null // one question for the login at the same time, not 6
const login = () => session || (session = (async () => {
  const { data } = await supabase.auth.getSession(); let s = data?.session
  if (s?.expires_at && s.expires_at * 1000 - Date.now() < 120000) s = (await supabase.auth.refreshSession()).data?.session || s
  return s?.access_token || ''
})().finally(() => { setTimeout(() => { session = null }, 5000) }))

async function byServer(link) {
  const token = await login().catch(() => ''); if (!token) throw new LinkError(offline() ? 'net' : 'login', link)
  let r
  try { r = await timed(s => fetch('/api/photo', { method: 'POST', signal: s, headers: { authorization: 'Bearer ' + token, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '', 'content-type': 'application/json' }, body: JSON.stringify({ u: link }) }).then(async q => { if (q.ok && /^image\//.test(q.headers.get('content-type') || '')) return toFile(q, link); const e = await q.json().catch(() => null); throw new LinkError(e?.why || 'none', link) }), 40000) } catch (e) { if (e instanceof LinkError) throw e; throw new LinkError(offline() || e?.name !== 'AbortError' ? 'net' : 'slow', link) }
  return r
}
const bySelf = link => timed(s => fetch(directLink(link), { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: s }).then(r => { if (r.status === 404 || r.status === 410) throw new LinkError('gone', link); if (!r.ok) throw new LinkError('no', link); return toFile(r, link) }), 25000)

const FINAL = new Set(['gone', 'page', 'kind', 'big', 'link', 'login', 'many'])
export async function photoFromLink(link) {
  const h = hostOf(link), s = site(h); if (!h) throw new LinkError('link', link)
  if (s.until > Date.now()) throw new LinkError(s.why || 'no', link)
  let last = null
  // the way that worked for this website before goes first
  const ways = s.self > 0 && !s.server ? [bySelf, byServer] : [byServer, bySelf]
  for (const way of ways) {
    for (let n = 0; n < 3; n++) {
      try { const f = await way(link); s[way === bySelf ? 'self' : 'server']++; s.bad = 0; return f } catch (e) {
        const x = e instanceof LinkError ? e : null
        if (x && FINAL.has(x.why)) throw x
        if (way === byServer) last = x
        if (way === byServer && (x?.why === 'net' || x?.why === 'busy') && n < 2) { if (offline()) throw x; await sleep(1200 * (n + 1)); continue }
        break
      }
    }
    if (last?.why === 'net' && offline()) throw last
  }
  if (last?.why === 'net' || last?.why === 'busy') throw last // our own server could not be reached: this says nothing about the website
  if (++s.bad >= 5 && !s.server && !s.self) { s.until = Date.now() + 9e5; s.why = last?.why === 'none' ? 'down' : last?.why }
  throw new LinkError(last?.why === 'none' || !last ? 'down' : last.why, link)
}
