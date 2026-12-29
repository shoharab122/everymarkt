// The products, the shops and the categories start travelling here, in the first small file of the store, at the same time as the rest of
// the shop instead of after it. Asked without extra headers, so the browser needs no permission round trip first.
// api.js picks the answers up. Only a head start: whatever is missing, late or wrong is asked again in the normal way.
import { netFetch } from './net.js'
const U = import.meta.env.VITE_SUPABASE_URL, K = import.meta.env.VITE_SUPABASE_ANON_KEY, KEEP = 20000
// Written exactly like supabase-js asks it. The first two also stand in dist/_headers (vite.config.js), so they start even earlier.
export const FIRST = ['products?select=*&or=(is_active.is.null,is_active.eq.true)&order=created_at.desc,id.asc&offset=0&limit=1000', 'rpc/public_shops', 'rpc/pk_live_shops', 'rpc/catalog_since', 'categories?select=*&order=created_at.asc']
const got = new Map(); let t0 = 0
// the same question can be written in more than one way: %2C or a comma, another order
const nameOf = u => { try { const x = new URL(u), q = [...x.searchParams].filter(([k]) => k !== 'apikey').map(([k, v]) => k + '=' + v).sort(); return x.pathname.split('/rest/v1/')[1] + (q.length ? '?' + q.join('&') : '') } catch { return '' } }
export function shopEarly() {
  if (!U || !K) return; t0 = Date.now()
  for (const q of FIRST) { const u = `${U}/rest/v1/${q}${q.includes('?') ? '&' : '?'}apikey=${encodeURIComponent(K)}`, p = netFetch(u); p.catch(() => {}); got.set(nameOf(u), p) }
}
// → the answer that is already on its way, or null. Every answer is given out once, and never an old one.
export function takeEarly(u, o) {
  if (!got.size) return null
  if (Date.now() - t0 > KEEP) { got.clear(); return null }
  if (o?.body && !/^\{("p_since":null)?\}$/.test(String(o.body))) return null
  const k = nameOf(u), p = got.get(k); if (!p) return null
  got.delete(k); return p
}
