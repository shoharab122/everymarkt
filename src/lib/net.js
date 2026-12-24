// One careful way to talk to the database. Every request of the shop, Seller Centre, the rider app and admin goes through here.
//   reading (also through a function that only reads)  → tried again by itself when the signal drops or the server is busy
//   writing with a key (place_order_once …)            → tried again too: the database knows the key and never does it twice
//   every other write                                  → sent once. When its answer got lost, settle() looks if it arrived
const T_READ = 20000, T_WRITE = 60000, T_UPLOAD = 180000
export const wait = ms => new Promise(r => setTimeout(r, ms))
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false
// database functions that only read
const READS = new Set('public_shops pk_live_shops best_sellers also_bought public_coupons shop_follower_count track_order my_delivery my_rider_location catalog_since seller_orders seller_questions seller_returns seller_handovers seller_extras seller_product_stats seller_rider_location rider_jobs rider_pickup_points rider_open_jobs_zone rider_open_jobs admin_photo_queue pathao_admin account_delete_status'.split(' '))
const KEYED = new Set(['place_order_once', 'place_bkash_order_once'])
const BUSY = s => s === 429 || s === 502 || s === 503 || s === 504 || (s >= 520 && s <= 524)
// 0.5 s, 1 s, 2 s … with a little chance in it, so thousands of phones do not all come back at the same moment
const pause = n => 500 * 2 ** (n - 1) * (0.75 + Math.random() * 0.5)
const noAnswer = why => new TypeError('Failed to fetch (' + why + ')') // the screens already know this text as "no connection"
const header = (h, k) => { try { return typeof h?.get === 'function' ? h.get(k) : h?.[k] ?? h?.[k.toLowerCase()] } catch { return null } }

// One try, with a time limit. The limit also covers an answer that stops halfway: it starts again with every part that arrives.
async function once(input, init, ms, whole) {
  if (typeof AbortController === 'undefined') return fetch(input, init)
  const c = new AbortController(), out = init.signal
  let t = setTimeout(() => c.abort(), ms)
  const stop = () => c.abort()
  if (out) { if (out.aborted) c.abort(); else out.addEventListener('abort', stop) }
  try {
    const r = await fetch(input, { ...init, signal: c.signal })
    if (!whole || !r.body || typeof r.body.getReader !== 'function' || [101, 204, 205, 304].includes(r.status)) return r
    const rd = r.body.getReader(), parts = []
    for (;;) {
      clearTimeout(t); t = setTimeout(() => { c.abort(); rd.cancel().catch(() => {}) }, ms)
      const { done, value } = await rd.read()
      if (c.signal.aborted) throw Object.assign(new Error('The answer stopped (timed out)'), { name: 'AbortError' })
      if (done) break
      parts.push(value)
    }
    return new Response(new Blob(parts), { status: r.status, statusText: r.statusText, headers: r.headers })
  } finally { clearTimeout(t); out?.removeEventListener?.('abort', stop) }
}

export async function netFetch(input, init = {}) {
  const u = typeof input === 'string' ? input : input?.url || String(input || '')
  const method = String(init.method || input?.method || 'GET').toUpperCase(), get = method === 'GET' || method === 'HEAD'
  const store = /\/storage\/v1\//.test(u), rest = /\/rest\/v1\//.test(u), fn = (u.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1]
  // safe to send again: a read, a write with a key, "save or replace" (upsert), and logging in with a password or Google
  const again = get || READS.has(fn) || KEYED.has(fn) || (rest && /resolution=(merge|ignore)-duplicates/.test(header(init.headers, 'Prefer') || '')) || /\/auth\/v1\/token\?grant_type=(password|id_token)/.test(u)
  const ms = store && !get ? T_UPLOAD : /grant_type=refresh_token/.test(u) ? 12000 : /\/auth\/v1\//.test(u) ? 30000 : get || READS.has(fn) ? T_READ : KEYED.has(fn) ? 25000 : T_WRITE
  const max = !again || (store && !get) ? 1 : header(init.headers, 'X-Retry-Count') ? 1 : 4 // that header: supabase-js is already trying again itself
  for (let n = 1; ; n++) {
    let r
    try { r = await once(input, init, ms, !store) } catch (e) {
      const slow = e?.name === 'AbortError' // after a full time limit one more try is enough
      if (init.signal?.aborted || n >= (slow ? Math.min(2, max) : max) || offline()) throw e
      await wait(pause(n)); continue
    }
    if (!rest || !BUSY(r.status)) return r
    if (n < max && !init.signal?.aborted) {
      const s = Number(r.headers.get('Retry-After'))
      if (!(s > 8)) { await wait(Math.max(s > 0 ? s * 1000 : 0, pause(n))); continue }
    }
    if (again) return r
    // A write. "Too many requests" and "no free database connection" mean it was refused before it started: once more is safe.
    const text = await r.clone().text().catch(() => '')
    if (n === 1 && (r.status === 429 || /"PGRST00\d"/.test(text))) { await wait(pause(2)); continue }
    // Any other gateway error on a write means: nobody knows if it was done. That is a lost answer, not a "no".
    if (r.status !== 429 && !/"PGRST00\d"/.test(text)) throw noAnswer('no clear answer, ' + r.status)
    return r
  }
}

// Was the answer lost (so nobody knows if the write arrived)? An answer of the database itself is never "lost".
export const isLost = e => !!e && !/^(PGRST|[0-9A-Z]{5}$)/.test(String(e.code || '')) && /failed to fetch|fetch failed|load failed|networkerror|network request|network connection|abort|timed? ?out/i.test(String(e.message || e))
// The answer of a write got lost: look in the database if it arrived.
// → what look() found, null = it did not arrive, undefined = still no connection, so not known
export async function settle(look, waits = [1200, 3000]) {
  let no = 0
  for (const w of waits) {
    await wait(w)
    try { const r = await look(); if (r) return r; if (r === null && ++no > 1) return null } catch { /* still no connection */ }
  }
  return undefined
}
export const NOT_SAVED = 'Your connection dropped and it was not saved. Please try again.'
