// Everymarkt · asks for the colours and cut-outs of product photos (cut.js) and remembers the answers.
// The colour of a photo is kept on the device, so the next visit has it at once. Cut-outs are kept as long as the page is
// open, so coming back to the home page is instant. When a browser or server does not allow it, the answer is null and the
// card keeps its own colours.
import { gotSmall, LARGE, CARD, noSmall, small } from './small.js'
const KEY = 'em_tone1', MAX = 400
let mem, later = 0
const load = () => { if (!mem) { try { mem = new Map(JSON.parse(localStorage.getItem(KEY)) || []) } catch { mem = new Map() } } return mem }
const save = () => { clearTimeout(later); later = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify([...mem].slice(-MAX))) } catch { /* storage full or blocked */ } }, 1500) }
const id = url => String(url).split('?')[0].split('/').pop()
export const toneOf = url => load().get(id(url)) || null

const kept = new Map(), wait = new Map(), jobs = []; let nr = 0, busy = 0, wk = null
const idle = () => new Promise(ok => (typeof requestIdleCallback === 'function' ? requestIdleCallback(ok, { timeout: 500 }) : setTimeout(ok, 40)))
const worker = () => {
  if (wk !== null) return wk
  try {
    if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) return (wk = false)
    wk = new Worker(new URL('./cut.worker.js', import.meta.url), { type: 'module' })
    wk.onmessage = ({ data: { id, tone, blob, top, r, nr } }) => { const f = wait.get(id); wait.delete(id); f?.(tone ? { tone, blob, top, r, nr } : null) }
    wk.onerror = () => { wk = false; const l = [...wait.values()]; wait.clear(); l.forEach(f => f(undefined)) }
  } catch { wk = false }
  return wk
}
// the small version of the photo first (lib/small.js), the original when that one does not come
async function make(url, size, first) {
  const known = toneOf(url), sm = small(url, size > CARD ? LARGE : CARD), urls = [...new Set([sm, url])].map(u => new URL(u, location.href).href)
  const said = r => { if (r && urls.length > 1) r.nr ? noSmall(url) : gotSmall(); return r }
  if (worker()) { const r = await new Promise(ok => { const n = ++nr; wait.set(n, ok); wk.postMessage({ id: n, urls, size, known, first }); setTimeout(() => { if (wait.delete(n)) ok(null) }, 20000) }); if (r !== undefined) return said(r) }
  try { const { study } = await import('./cut.js'); await idle(); return said(await study(urls, size, known, (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }, first)) } catch { return null }
}
// Eight photos travel at the same time (waiting for one after the other made the last one very late). The calculating itself is done one by one
// by the helper next to the page. On an old browser, where the page has to do it, two at a time.
const run = async () => { if (busy >= (worker() ? 8 : 2)) return; busy++; for (let j; (j = jobs.shift());) try { await j() } catch { /* the card keeps its own colours */ } busy-- }
export const have = (url, size) => kept.get(id(url) + size) || null
// done({ tone, src }) or done(null); src: the cut-out product, when there is one → a function that calls it off
// first: it is on the screen right now, so it goes before the others
export function ask(url, size, done, first) {
  const key = id(url) + size; let off = false
  jobs[first ? 'unshift' : 'push'](async () => {
    if (off) return; let r = kept.get(key)
    if (!r) { r = await make(url, size, first); if (r) { r = { tone: r.tone, top: r.top, r: r.r, src: r.blob ? URL.createObjectURL(r.blob) : '' }; kept.set(key, r); if (kept.size > 60) { const [k, o] = kept.entries().next().value; kept.delete(k); if (o.src) setTimeout(() => URL.revokeObjectURL(o.src), 60000) } if (!toneOf(url)) { mem.set(id(url), r.tone); save() } } }
    if (!off) done(r)
  }); run()
  return () => { off = true }
}

// ---------- colours that can always be read ----------
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }
const lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2])
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
const to = (c, k, w) => c.map((v, i) => Math.round(v + (w[i] - v) * k)), INK = [22, 18, 15], WHITE = [255, 255, 255]
const css = c => `rgb(${c.join(' ')})`
// a grey wall or floor makes a dull card: such a card gets the colour of its kind instead, running into the photo (black stays black)
export const grey = c => Math.max(...c) - Math.min(...c) < 24 && c[0] + c[1] + c[2] > 220
// the photo's colour, a little fuller at the top of the card; the letters are white or black, whichever is easier to read
// (white also wins on middle tones, which then get a little deeper; always at least 4.5 : 1)
export function paint(c) {
  const dark = contrast(c, WHITE) >= contrast(c, INK) * .72, avg = (c[0] + c[1] + c[2]) / 3, ok = v => { for (let i = 0; i < 14 && contrast(v, dark ? WHITE : INK) < 4.8; i++) v = to(v, .08, dark ? INK : WHITE); return v }
  const up = ok(c.map(v => Math.max(0, Math.min(255, Math.round((avg + (v - avg) * 1.2) * (dark ? .84 : .96))))))
  return { '--a': css(up), '--b': css(ok(c)), '--t': dark ? '#fff' : '#16120f' }
}
