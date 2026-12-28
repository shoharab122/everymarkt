// The banner is the first thing a customer looks at. Its settings and its first picture start downloading here, in the first small file
// of the store, at the same time as the rest of the shop instead of after it. Only a head start: if it fails, the normal way takes over.
import { imgSet, isPhone, phoneOf } from './heroPic.js'
const U = import.meta.env.VITE_SUPABASE_URL, K = import.meta.env.VITE_SUPABASE_ANON_KEY
const hold = [] // keeps the picture until the banner uses it
function fetchFirst(v) {
  const x = (v?.slides || []).find(x => x && x.on !== false && x.image); if (!x || x !== (v.slides || []).find(x => x && x.on !== false)) return
  const ph = isPhone(), u = ph ? phoneOf(x) : x.image, a = imgSet(u, v.px, ph), im = new Image()
  im.decoding = 'async'; im.fetchPriority = 'high'; if (a) { im.sizes = a.sizes; im.srcset = a.srcSet } im.src = u; hold.push(im)
}
export const early = { p: null, t: 0 }
export function heroEarly() {
  if (!U || !K) return
  let had = null; try { had = JSON.parse(localStorage.getItem('pk_hero')) } catch { /* storage unavailable */ }
  if (had?.slides?.length) fetchFirst(had)
  early.t = Date.now()
  early.p = Promise.race([
    fetch(`${U}/rest/v1/site_settings?select=value&key=eq.hero&apikey=${encodeURIComponent(K)}`).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).then(d => { if (!Array.isArray(d)) throw new Error('settings'); const v = d[0]?.value || {}; if (!had?.slides?.length) fetchFirst(v); return v }),
    new Promise((_, no) => setTimeout(() => no(new Error('slow')), 6000)),
  ])
  early.p.catch(() => {}) // the banner asks again in the normal way
}
