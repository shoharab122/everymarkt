// =====================================================================
// Everymarkt · makes product photos fit into coloured cards, fully in the browser (no server, no extra cost).
//
//   scene : the photo has a real background (a wallet on purple cloth). The card takes the colour that is most
//           common around the edge of the photo, so the photo runs into the card without a visible border.
//   cut   : the photo has a white or light grey background. The product is cut out: the background becomes
//           transparent, its soft shadow stays, and the product keeps its true colours on the coloured card.
//
// Only calculations, no screen. It runs in cut.worker.js, next to the page: loading, decoding, reading the colour
// and cutting never hold up a scroll or a tap. On old browsers it runs in the page, in idle moments (tone.js).
// =====================================================================

// how many steps every pixel is away from the nearest pixel with this value (up to max); outside the picture does not count
function near(m, w, h, val, max) {
  const n = w * h, d = new Uint8Array(n)
  for (let i = 0; i < n; i++) { if (m[i] === val) continue; const q = i % w, up = i >= w; let v = max; if (q && d[i - 1] < v) v = d[i - 1]; if (up) { if (d[i - w] < v) v = d[i - w]; if (q && d[i - w - 1] < v) v = d[i - w - 1]; if (q < w - 1 && d[i - w + 1] < v) v = d[i - w + 1] } d[i] = v < max ? v + 1 : max }
  for (let i = n - 1; i >= 0; i--) { if (!d[i]) continue; const q = i % w, dn = i < n - w; let v = d[i] - 1; if (q < w - 1 && d[i + 1] < v) v = d[i + 1]; if (dn) { if (d[i + w] < v) v = d[i + w]; if (q && d[i + w - 1] < v) v = d[i + w - 1]; if (q < w - 1 && d[i + w + 1] < v) v = d[i + w + 1] } if (v + 1 < d[i]) d[i] = v + 1 }
  return d
}

// d: the pixels (changed in place) · bg: the background colour → [left, top, right, bottom] of the product, or null when there is nothing to cut
// The background is followed from the edge of the picture inwards, as long as it stays light, colourless and changes softly.
// What is reached becomes a see-through shadow; everything else is the product and keeps its colours.
// (Where a white shoe touches a white background and the edge is lost, that part only takes on a little of the card's colour.)
export function cut(d, w, h, bg) {
  const n = w * h, k = bg.map(v => 255 / Math.max(180, v)), lo = new Uint8Array(n), grey = new Uint8Array(n), hit = new Uint8Array(n), st = new Int32Array(n); let sp = 0
  for (let i = 0, o = 0; i < n; i++, o += 4) { const r = Math.min(255, d[o] * k[0]), g = Math.min(255, d[o + 1] * k[1]), b = Math.min(255, d[o + 2] * k[2]), a = Math.min(r, g, b), e = Math.max(r, g, b) - a; lo[i] = a; grey[i] = a >= 243 ? 1 : e < 9 ? 2 : 0 }
  const add = (i, from) => { if (hit[i] || !grey[i]) return; const v = lo[i]; if (grey[i] === 2 && !(v > 158 && from >= 0 && Math.abs(lo[from] - v) < 9)) return; hit[i] = 1; st[sp++] = i }
  for (let i = 0; i < w; i++) { add(i, -1); add(n - 1 - i, -1) } for (let y = 0; y < h; y++) { add(y * w, -1); add(y * w + w - 1, -1) }
  while (sp) { const i = st[--sp], q = i % w; if (q) add(i - 1, i); if (q < w - 1) add(i + 1, i); if (i >= w) add(i - w, i); if (i < n - w) add(i + w, i) }
  // Not through a needle's eye: only background that a small brush can reach from outside, or that is a wide area by itself
  // (between two legs), counts. So the white squares of a checked shirt stay white.
  const r = Math.max(1, Math.round(Math.max(w, h) * .0065)), wide = r * 4, far = near(hit, w, h, 0, wide + 1), core = new Uint8Array(n)
  const put = i => { if (hit[i] && far[i] > r && !core[i]) { core[i] = 1; st[sp++] = i } }
  for (let i = 0; i < w; i++) { put(i); put(n - 1 - i) } for (let y = 0; y < h; y++) { put(y * w); put(y * w + w - 1) } for (let i = 0; i < n; i++) if (far[i] > wide) put(i)
  while (sp) { const i = st[--sp], q = i % w; if (q) put(i - 1); if (q < w - 1) put(i + 1); if (i >= w) put(i - w); if (i < n - w) put(i + w) }
  const back = near(core, w, h, 1, r + 3); for (let i = 0; i < n; i++) if (hit[i] && back[i] > r + 2) hit[i] = 0

  const cols = new Uint16Array(w), rows = new Uint16Array(h)
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const q = i % w, y = (i / w) | 0
    if (hit[i]) { d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = Math.max(0, 249 - lo[i]) * .85; continue }
    cols[q]++; rows[y]++
    if ((q && hit[i - 1]) || (q < w - 1 && hit[i + 1]) || (y && hit[i - w]) || (y < h - 1 && hit[i + w])) { // the edge: take the white out of the mixed pixels
      const a = Math.max(.4, 1 - lo[i] / 255); for (let j = 0; j < 3; j++) d[o + j] = Math.max(0, (d[o + j] - 255 * (1 - a)) / a); d[o + 3] = a * 255 }
  }
  let x0 = w, x1 = -1, y0 = h, y1 = -1; const dw = Math.max(2, h * .012), dh = Math.max(2, w * .012) // a few stray dots do not count
  for (let i = 0; i < w; i++) if (cols[i] > dw) { if (i < x0) x0 = i; x1 = i } for (let i = 0; i < h; i++) if (rows[i] > dh) { if (i < y0) y0 = i; y1 = i }
  return x1 - x0 < w * .12 || y1 - y0 < h * .12 ? null : [x0, y0, x1, y1]
}

// ---------- which kind of photo is it, and which colour? ----------
const N = 32, low = p => Math.min(p[0], p[1], p[2]), pale = p => low(p) > 212 && Math.max(p[0], p[1], p[2]) - low(p) < 15
const mid = (a, k) => a.map(p => p[k]).sort((x, y) => x - y)[a.length >> 1], dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])
// the colour most of these pixels share (a plant in the corner does not decide, the table does)
function common(px) {
  let best = null, n = 0
  for (const p of px) { const l = px.filter(q => dist(p, q) < 66); if (l.length > n) { n = l.length; best = l } }
  return [0, 1, 2].map(k => Math.round(best.reduce((s, p) => s + p[k], 0) / n))
}
// → { t: 'cut' | 'scene', c: [r, g, b] }
export function toneFrom(src, make) {
  const x = make(N, N).getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, N, N); x.drawImage(src, 0, 0, N, N)
  const d = x.getImageData(0, 0, N, N).data, at = (a, b) => { const o = (b * N + a) * 4; return [d[o], d[o + 1], d[o + 2]] }, ring = [], M = N - 1
  for (let i = 0; i < N; i++) { ring.push(at(i, 0), at(i, 1)); if (i > 1 && i < N * .7) ring.push(at(0, i), at(M, i)) }
  const light = ring.filter(pale), corners = [at(0, 0), at(M, 0), at(0, M), at(M, M)].filter(pale).length
  return light.length > ring.length * .6 || (corners > 2 && light.length > ring.length * .3) ? { t: 'cut', c: [mid(light, 0), mid(light, 1), mid(light, 2)] } : { t: 'scene', c: common(ring) }
}

// src: a picture that may be read · make: gives an empty canvas → { cv, top, r } or null (cv: only the product · top: it runs out of the picture there · r: width / height)
export function cutOut(src, nw, nh, bg, size, make) {
  const z = Math.min(1, size / Math.max(nw, nh)), w = Math.max(8, Math.round(nw * z)), h = Math.max(8, Math.round(nh * z)), c = make(w, h), x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(src, 0, 0, w, h); const im = x.getImageData(0, 0, w, h), box = cut(im.data, w, h, bg); if (!box) return null
  x.putImageData(im, 0, 0)
  const m = Math.round(Math.max(w, h) * .02), a = Math.max(0, box[0] - m), b = Math.max(0, box[1] - m), W = Math.min(w, box[2] + 1 + m) - a, H = Math.min(h, box[3] + 1 + m) - b, cv = make(W, H), y = cv.getContext('2d')
  y.drawImage(c, a, b, W, H, 0, 0, W, H)
  if (box[1] < 2) { const g = y.createLinearGradient(0, 0, 0, H * .2); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); y.globalCompositeOperation = 'destination-out'; y.fillStyle = g; y.fillRect(0, 0, W, H * .2) } // legs or a strap that run out of the picture fade away
  return { cv, top: box[1] < 2, r: Math.round(W / H * 100) / 100 }
}

// urls → { tone, blob, nr }: blob, a small picture of only the product, when it could be cut out. known: the tone from an earlier visit.
// (A normal picture and not a canvas: a phone hands every canvas to the screen again on each frame of a scroll.)
// urls: the small version and the original; the answer says which one it was (nr).
async function load(urls, first) {
  for (let nr = 0; ; nr++) try {
    const r = await fetch(urls[nr], { mode: 'cors', credentials: 'omit', cache: 'force-cache', priority: first ? 'high' : 'low' }); if (!r.ok) throw new Error('no picture')
    return { nr, bmp: await createImageBitmap(await r.blob()) }
  } catch (e) { if (nr + 1 >= urls.length) throw e }
}
export async function study(urls, size, known, make, first) {
  const { nr, bmp } = await load(urls, first)
  try {
    const tone = known || toneFrom(bmp, make), x = tone.t === 'cut' ? cutOut(bmp, bmp.width, bmp.height, tone.c, size, make) : null, cv = x?.cv, as = { type: 'image/webp', quality: .9 }
    return { nr, tone, top: x?.top, r: x?.r, blob: !cv ? null : cv.convertToBlob ? await cv.convertToBlob(as) : await new Promise(ok => cv.toBlob(ok, as.type, as.quality)) }
  } finally { bmp.close?.() }
}
