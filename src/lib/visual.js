// =====================================================================
// Search by photo, fully in the browser (no server, no API key, no extra cost).
//
// Every picture becomes a small "fingerprint" (147 bytes):
//   · colour histogram of the product itself: the background is estimated from
//     the picture's border and left out, and the centre counts more than the edges
//   · a 3×3 colour layout and an edge-direction map of the product (its shape),
//     plus a 64-bit outline hash, which tell a bag from a phone
// Two fingerprints are compared in microseconds, so ranking the whole catalogue is instant.
//
// Speed and data:
//   · product pictures are fingerprinted once per device and kept in localStorage,
//     so the next photo search does not download anything for already-seen products
//   · pictures are decoded with createImageBitmap (off the main thread in modern
//     browsers) and drawn at 48×48, a few at a time, with a pause between batches
//     so scrolling and taps stay smooth
// =====================================================================
import { noSmall, small } from './small.js'

const N = 48                       // thumbnail size used for every fingerprint
const HB = 12, CH = HB * 2 * 2     // 12 hues × 2 saturation × 2 brightness = 48 colour bins
const GRAY = 4, BINS = CH + GRAY   // + 4 grey levels for white/black/grey products
const KEY = 'pk_vis3', MAX_CACHE = 3000 // bump the key when the fingerprint changes, so old ones are not compared with new ones

// ---------- tiny canvas (OffscreenCanvas where available) ----------
let cvs, ctx
function surface(w, h) {
  if (!cvs) {
    cvs = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas')
    ctx = cvs.getContext('2d', { willReadFrequently: true })
  }
  if (cvs.width !== w) cvs.width = w
  if (cvs.height !== h) cvs.height = h
  return ctx
}

// ---------- fingerprint ----------
function rgb2hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
  let h = 0
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx / 255]
}

// bitmap → { h: Float32Array(BINS) (sums to 1), d: [hi, lo] 64-bit shape hash }
function fingerprint(src, sw, sh) {
  // fit the whole picture into N×N (letterboxed on white, like product photos)
  const c = surface(N, N)
  c.fillStyle = '#fff'; c.fillRect(0, 0, N, N)
  const s = Math.min(N / sw, N / sh), w = Math.max(1, Math.round(sw * s)), h = Math.max(1, Math.round(sh * s))
  c.drawImage(src, (N - w) >> 1, (N - h) >> 1, w, h)
  const px = c.getImageData(0, 0, N, N).data

  // background = median colour of the border ring
  const ring = []
  for (let i = 0; i < N; i++) for (const [x, y] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) { const o = (y * N + x) * 4; ring.push([px[o], px[o + 1], px[o + 2]]) }
  const med = k => { const a = ring.map(p => p[k]).sort((x, y) => x - y); return a[a.length >> 1] }
  const bg = [med(0), med(1), med(2)]

  // foreground mask: pixels clearly different from the background
  const fg = new Uint8Array(N * N); let fgN = 0
  for (let i = 0, o = 0; i < N * N; i++, o += 4) {
    const dr = px[o] - bg[0], dg = px[o + 1] - bg[1], db = px[o + 2] - bg[2]
    if (dr * dr + dg * dg + db * db > 38 * 38) { fg[i] = 1; fgN++ }
  }
  const useMask = fgN > N * N * 0.06 // almost nothing stands out: use the whole picture

  // where the product is: bounding box of the foreground (so position and size in the photo do not matter)
  let bx0 = 0, by0 = 0, bx1 = N - 1, by1 = N - 1
  if (useMask) {
    bx0 = N; by0 = N; bx1 = -1; by1 = -1
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fg[y * N + x]) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y }
  }
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, cx = bx0 + (bw - 1) / 2, cy = by0 + (bh - 1) / 2, sig = Math.max(bw, bh) * 0.45

  // colour histogram, weighted toward the middle of the product; pale grey/white (paper, walls, packaging) counts less
  const hist = new Float32Array(BINS)
  let tot = 0
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const i = y * N + x
    if (useMask && !fg[i]) continue
    const o = i * 4, [hu, sa, va] = rgb2hsv(px[o], px[o + 1], px[o + 2])
    let wgt = Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * sig * sig))
    if (sa < 0.18 || va < 0.16) { if (va > 0.8) wgt *= 0.25; hist[CH + Math.min(GRAY - 1, Math.floor(va * GRAY))] += wgt }
    else {
      // soft binning: a colour between two hue bins counts for both, so small lighting shifts do not change the bin
      const hf = hu / (360 / HB) - 0.5, h0 = ((Math.floor(hf) % HB) + HB) % HB, h1 = (h0 + 1) % HB, t = hf - Math.floor(hf)
      const sv = (sa > 0.55 ? 2 : 0) + (va > 0.6 ? 1 : 0)
      hist[h0 * 4 + sv] += wgt * (1 - t); hist[h1 * 4 + sv] += wgt * t
    }
    tot += wgt
  }
  if (tot) for (let k = 0; k < BINS; k++) hist[k] /= tot

  // shape: dHash on a 9×8 grey version of the product's own box (background → white)
  const g = new Float32Array(72)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
    let sum = 0, n = 0
    const x0 = bx0 + Math.floor(x * bw / 9), x1 = Math.max(x0 + 1, bx0 + Math.floor((x + 1) * bw / 9))
    const y0 = by0 + Math.floor(y * bh / 8), y1 = Math.max(y0 + 1, by0 + Math.floor((y + 1) * bh / 8))
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const i = yy * N + xx, o = i * 4
      sum += useMask && !fg[i] ? 255 : px[o] * 0.299 + px[o + 1] * 0.587 + px[o + 2] * 0.114; n++
    }
    g[y * 9 + x] = sum / n
  }
  let hi = 0, lo = 0
  for (let y = 0, b = 0; y < 8; y++) for (let x = 0; x < 8; x++, b++) {
    if (g[y * 9 + x] > g[y * 9 + x + 1]) { if (b < 32) hi |= 1 << b; else lo |= 1 << (b - 32) }
  }
  // colour layout: average colour of a 3×3 grid over the product's box (Lab-like: lightness + two colour axes)
  const lay = new Float32Array(27)
  for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) {
    let r = 0, gg = 0, bb = 0, n = 0
    const x0 = bx0 + Math.floor(gx * bw / 3), x1 = Math.max(x0 + 1, bx0 + Math.floor((gx + 1) * bw / 3))
    const y0 = by0 + Math.floor(gy * bh / 3), y1 = Math.max(y0 + 1, by0 + Math.floor((gy + 1) * bh / 3))
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = yy * N + xx; if (useMask && !fg[i]) continue; const o = i * 4; r += px[o]; gg += px[o + 1]; bb += px[o + 2]; n++ }
    if (!n) { r = gg = bb = 255; n = 1 }
    r /= n * 255; gg /= n * 255; bb /= n * 255
    const k = (gy * 3 + gx) * 3
    lay[k] = 0.299 * r + 0.587 * gg + 0.114 * bb; lay[k + 1] = (r - gg) * 0.5 + 0.5; lay[k + 2] = (0.5 * (r + gg) - bb) * 0.5 + 0.5
  }
  // shape: edge directions (8 orientations) in a 2×2 grid over the product's box, background treated as white
  const hog = new Float32Array(32)
  const lum = (x, y) => { const i = y * N + x, o = i * 4; return useMask && !fg[i] ? 255 : px[o] * 0.299 + px[o + 1] * 0.587 + px[o + 2] * 0.114 }
  let hs = 0
  for (let y = Math.max(1, by0); y <= Math.min(N - 2, by1); y++) for (let x = Math.max(1, bx0); x <= Math.min(N - 2, bx1); x++) {
    const gx = lum(x + 1, y) - lum(x - 1, y), gy = lum(x, y + 1) - lum(x, y - 1), mg = Math.hypot(gx, gy)
    if (mg < 8) continue
    const ang = (Math.atan2(gy, gx) + Math.PI) % Math.PI, ob = Math.min(7, Math.floor(ang / Math.PI * 8))
    const cell = (y - by0 < bh / 2 ? 0 : 2) + (x - bx0 < bw / 2 ? 0 : 1)
    hog[cell * 8 + ob] += mg; hs += mg
  }
  if (hs) for (let k = 0; k < 32; k++) hog[k] /= hs
  return { h: hist, d: [hi >>> 0, lo >>> 0], l: lay, g: hog }
}

// ---------- compare ----------
const pop = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0xf0f0f0f) * 0x1010101) >>> 24 }
export const W = [0.4, 0.1, 0.2, 0.3] // colour, outline, layout, edges
export function similarity(a, b) {
  let inter = 0
  for (let k = 0; k < BINS; k++) inter += Math.min(a.h[k], b.h[k])
  const ham = pop(a.d[0] ^ b.d[0]) + pop(a.d[1] ^ b.d[1])
  let ld = 0; for (let k = 0; k < 27; k++) ld += Math.abs(a.l[k] - b.l[k])
  let gi = 0; for (let k = 0; k < 32; k++) gi += Math.min(a.g[k], b.g[k])
  return W[0] * inter + W[1] * (1 - ham / 64) + W[2] * Math.max(0, 1 - ld / 6) + W[3] * gi
}

// ---------- cache (memory + localStorage) ----------
const mem = new Map()
let loaded = false, saveT = 0
const LEN = BINS + 8 + 27 + 32
const enc = f => { const b = new Uint8Array(LEN); for (let k = 0; k < 27; k++) b[BINS + 8 + k] = Math.round(f.l[k] * 255); for (let k = 0; k < 32; k++) b[BINS + 35 + k] = Math.min(255, Math.round(f.g[k] * 1020)); for (let k = 0; k < BINS; k++) b[k] = Math.round(f.h[k] * 255); new DataView(b.buffer).setUint32(BINS, f.d[0]); new DataView(b.buffer).setUint32(BINS + 4, f.d[1]); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
const dec = s => { try { const r = atob(s), b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); if (b.length !== LEN) return null; const h = new Float32Array(BINS); let t = 0; for (let k = 0; k < BINS; k++) { h[k] = b[k]; t += b[k] } if (t) for (let k = 0; k < BINS; k++) h[k] /= t; const dv = new DataView(b.buffer), l = new Float32Array(27), g = new Float32Array(32); for (let k = 0; k < 27; k++) l[k] = b[BINS + 8 + k] / 255; let gs = 0; for (let k = 0; k < 32; k++) { g[k] = b[BINS + 35 + k]; gs += g[k] } if (gs) for (let k = 0; k < 32; k++) g[k] /= gs; return { h, d: [dv.getUint32(BINS), dv.getUint32(BINS + 4)], l, g } } catch { return null } }
function loadCache() {
  if (loaded) return; loaded = true
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const [u, s] of Object.entries(o)) { const f = dec(s); if (f) mem.set(u, f) } } catch { /* storage unavailable */ }
}
function saveCache() {
  clearTimeout(saveT)
  saveT = setTimeout(() => {
    try {
      const all = [...mem.entries()].filter(([u]) => !u.startsWith('data:') && !u.startsWith('blob:')).slice(-MAX_CACHE)
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(all.map(([u, f]) => [u, enc(f)]))))
    } catch { /* storage full: the memory copy still works for this visit */ }
  }, 800)
}

// ---------- decode ----------
async function bitmapOf(src) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(src, { imageOrientation: 'from-image' }) } catch { /* old browser option set */ }
    try { return await createImageBitmap(src) } catch { /* fall through to <img> */ }
  }
  const url = URL.createObjectURL(src)
  try {
    const im = new Image(); im.decoding = 'async'; im.src = url
    await im.decode()
    return im
  } finally { URL.revokeObjectURL(url) }
}
const dims = b => [b.width || b.naturalWidth, b.height || b.naturalHeight]

// the shopper's photo
export async function fingerprintFile(file) {
  const b = await bitmapOf(file), [w, h] = dims(b)
  try { return fingerprint(b, w, h) } finally { b.close?.() }
}

// a product picture (cached); null when it cannot be read (offline, blocked by CORS, broken link)
async function fingerprintUrl(url, signal) {
  loadCache()
  if (mem.has(url)) return mem.get(url)
  try {
    const s = small(url), ask = u => fetch(u, { mode: 'cors', credentials: 'omit', signal, cache: 'force-cache' }) // the small version is enough to compare, and seven times lighter
    let r = await ask(s).catch(e => { if (s === url || signal?.aborted) throw e; return null }); if (s !== url && !r?.ok) { r = await ask(url); if (r.ok) noSmall(url) }
    if (!r.ok) return null
    const b = await bitmapOf(await r.blob()), [w, h] = dims(b)
    const f = fingerprint(b, w, h); b.close?.()
    mem.set(url, f); saveCache()
    return f
  } catch { return null }
}

const pause = () => new Promise(r => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 120 }) : setTimeout(r, 16)))

/**
 * Rank products by how much their main picture looks like the photo.
 * onProgress({ done, total, ranked }) is called after every batch, so results appear while it works.
 * Already-fingerprinted products are ranked straight away (no download).
 */
export async function rankByPhoto(query, products, { onProgress, signal, batch = 6 } = {}) {
  loadCache()
  const list = products.filter(p => p && p.image_url)
  const scored = new Map(), total = list.length
  const ranked = () => [...scored.entries()].sort((a, b) => b[1] - a[1]).map(([p, s]) => ({ p, s }))
  // 1. everything already in the cache: instant
  const todo = []
  for (const p of list) { const f = mem.get(p.image_url); if (f) scored.set(p, similarity(query, f)); else todo.push(p) }
  let done = total - todo.length
  onProgress?.({ done, total, ranked: ranked() })
  // 2. the rest, a few at a time
  for (let i = 0; i < todo.length; i += batch) {
    if (signal?.aborted) return ranked()
    if (typeof navigator !== 'undefined' && navigator.onLine === false) break
    const chunk = todo.slice(i, i + batch)
    const fs = await Promise.all(chunk.map(p => fingerprintUrl(p.image_url, signal)))
    chunk.forEach((p, k) => { if (fs[k]) scored.set(p, similarity(query, fs[k])) })
    done += chunk.length
    onProgress?.({ done, total, ranked: ranked() })
    await pause()
  }
  return ranked()
}