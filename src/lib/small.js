// =====================================================================
// Everymarkt · small pictures for small places.
//
// A product photo is up to 1000 pixels wide. A card on a phone needs less than half of that. Cloudflare makes the small version
// (Images → Transformations, free up to 5,000 pictures a month), in the best format this phone knows, and keeps it close to the
// customer. The database then sends every photo only once instead of to every visitor.
//
//   It can never leave an empty card: when a small picture does not come (switch is off, monthly number is used up, a fault),
//   the original photo takes its place, and after a few of those the originals are used for the next hours without asking first.
// =====================================================================
const BASE = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '') + '/storage/v1/object/public/'
export const CARD = 480, LARGE = 1000 // only two sizes: every size of every photo counts once a month
const KEY = 'em_small_off', REST = 6 * 36e5, MARK = '/cdn-cgi/image/'
const HERE = typeof location !== 'undefined' && (/(^|\.)everymarkt\.com$/.test(location.hostname) || import.meta.env.VITE_SMALL === '1')
const bad = new Set() // originals whose small version did not come
let good = 0, wrong = 0, on = HERE
try { const t = Number(localStorage.getItem(KEY)); if (t && Date.now() - t < REST && t <= Date.now()) on = false } catch { /* storage unavailable */ }

export const small = (url, w = CARD) => (on && typeof url === 'string' && url.startsWith(BASE) && !/\.svg($|\?)/i.test(url) && !bad.has(url) ? `${MARK}width=${w},quality=${w > CARD ? 80 : 75},fit=scale-down,format=auto/${url}` : url)
const full = src => { const i = String(src).indexOf(MARK); return i < 0 ? '' : String(src).slice(i + MARK.length).replace(/^[^/]*\//, '') }

// the small version did not come, the original did (so it was not the signal)
export function noSmall(url) {
  if (!on || !url || bad.has(url)) return
  bad.add(url); wrong++
  if (wrong < 3 || wrong <= good / 4) return
  on = false; try { localStorage.setItem(KEY, String(Date.now())) } catch { /* storage unavailable */ }
  for (const i of document.querySelectorAll(`img[src^="${MARK}"]`)) if (!i.complete || !i.naturalWidth) i.src = full(i.getAttribute('src')) // the ones that are still waiting: do not let them try first
}
export const gotSmall = () => { good++ }

// One pair of ears for every picture in the store, so no screen has to take care of it.
if (HERE && typeof document !== 'undefined') {
  document.addEventListener('error', e => {
    const i = e.target; if (i?.tagName !== 'IMG') return
    const o = full(i.getAttribute('src')); if (!o) return
    e.stopImmediatePropagation() // the screens only hear about it when the original does not come either
    i.addEventListener('load', () => noSmall(o), { once: true }); i.src = o
  }, true)
  document.addEventListener('load', e => { if (e.target?.tagName === 'IMG' && String(e.target.getAttribute('src')).startsWith(MARK)) good++ }, true)
}
