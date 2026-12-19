// =====================================================================
// Everymarkt barcodes + QR codes, drawn as SVG in the browser.
// No library, no CDN, no API: labels print even when the internet is slow.
//   code128(text)  → { svg }   Code 128 (set B, or set C for long digit-only codes)
//   qr(text)       → { svg }   QR code, byte mode, error correction M (≈15 % damage-proof)
// Both return plain SVG strings, so the same code works on screen, in print iframes and in PDFs.
// =====================================================================

// ---------------- Code 128 ----------------
// bar / space widths of the 107 symbols (each symbol is 11 modules wide, the stop is 13)
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ')

// text → list of symbol values (start, data, checksum, stop)
export function code128Values(text) {
  const t = String(text ?? '').replace(/[^\x20-\x7e]/g, '')
  if (!t) return null
  let v
  if (/^\d+$/.test(t) && t.length >= 4 && t.length % 2 === 0) {
    v = [105]; for (let i = 0; i < t.length; i += 2) v.push(+t.slice(i, i + 2)) // set C: two digits per symbol, half as wide
  } else {
    v = [104]; for (const ch of t) v.push(ch.charCodeAt(0) - 32) // set B: all printable ASCII
  }
  let sum = v[0]; for (let i = 1; i < v.length; i++) sum += v[i] * i
  v.push(sum % 103, 106)
  return v
}

// { svg, w } · h is the bar height in modules; quiet zone of 10 modules each side
export function code128(text, { h = 40, text: label = true, color = '#000' } = {}) {
  const v = code128Values(text)
  if (!v) return { svg: '', w: 0 }
  let x = 10, d = ''
  for (const s of v) {
    const p = C128[s]
    for (let i = 0; i < p.length; i++) { const w = +p[i]; if (i % 2 === 0) d += `M${x} 0h${w}v${h}h-${w}z`; x += w }
  }
  const W = x + 10, H = h + (label ? 13 : 0)
  const txt = label ? `<text x="${W / 2}" y="${h + 11}" text-anchor="middle" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="10" fill="${color}">${esc(text)}</text>` : ''
  return { w: W, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Barcode ${esc(text)}"><rect width="${W}" height="${H}" fill="#fff"/><path d="${d}" fill="${color}"/>${txt}</svg>` }
}

// ---------------- QR code (ISO 18004, versions 1–15, level M) ----------------
// error-correction codewords per block and number of blocks for level M, versions 1..15
const ECC_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24]
const BLK_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10]
const rawModules = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36 } return r }
const dataBytes = v => Math.floor(rawModules(v) / 8) - ECC_M[v] * BLK_M[v]
const gmul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x } return z & 255 }
function rsDivisor(deg) {
  const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1
  for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = gmul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1] } root = gmul(root, 2) }
  return r
}
function rsRemainder(data, div) {
  const r = div.map(() => 0)
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gmul(c, f) }) }
  return r
}
const alignPos = (v, size) => {
  if (v === 1) return []
  const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6]
  for (let p = size - 7; r.length < n; p -= step) r.splice(1, 0, p)
  return r
}
const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0]

// text → boolean matrix (true = dark), or null when the text is too long (> ~400 bytes)
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text ?? ''))]
  let v = 1
  while (v <= 15 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataBytes(v) * 8) v++
  if (v > 15) return null
  // data bits: byte mode, length, bytes, terminator, padding
  const bits = [], put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1) }
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8))
  const cap = dataBytes(v) * 8
  put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8)
  for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8)
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0))
  // split into blocks, add Reed–Solomon codewords, interleave
  const nb = BLK_M[v], ecl = ECC_M[v], raw = Math.floor(rawModules(v) / 8), nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(ecl), blocks = []
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - ecl + (i < nShort ? 0 : 1)); k += dat.length
    const ecc = rsRemainder(dat, div); if (i < nShort) dat.push(0)
    blocks.push(dat.concat(ecc))
  }
  const cw = []
  for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - ecl || j >= nShort) cw.push(b[i]) })

  const size = v * 4 + 17, M = [...Array(size)].map(() => new Array(size).fill(false)), F = [...Array(size)].map(() => new Array(size).fill(false))
  const set = (x, y, d) => { M[y][x] = d; F[y][x] = true }
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, dist = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, dist !== 2 && dist !== 4) } }
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4)
  const ap = alignPos(v, size), la = ap.length - 1
  ap.forEach((a, i) => ap.forEach((b, j) => { if ((i === 0 && j === 0) || (i === 0 && j === la) || (i === la && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1) }))
  const format = mask => {
    const d = (0 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537) // level M = 00
    const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
    set(8, size - 8, true)
  }
  format(0)
  if (v >= 7) {
    let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25)
    const b = (v << 12) | r
    for (let i = 0; i < 18; i++) { const d = ((b >>> i) & 1) === 1, a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, d); set(c, a, d) }
  }
  // codewords in the zig-zag order
  let i = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert
      if (!F[y][x] && i < cw.length * 8) { M[y][x] = ((cw[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++ }
    }
  }
  // pick the mask that gives the fewest scanning problems
  let best = null, bestP = Infinity
  for (let m = 0; m < 8; m++) {
    format(m) // this mask's format bits go into the function modules
    const T = M.map((row, y) => row.map((d, x) => F[y][x] ? d : d !== MASKS[m](x, y)))
    const p = penalty(T, size)
    if (p < bestP) { bestP = p; best = T }
  }
  return best
}
function penalty(T, n) {
  let p = 0, dark = 0
  for (let a = 0; a < 2; a++) for (let i = 0; i < n; i++) {
    let run = 1
    for (let j = 1; j < n; j++) {
      const c = a ? T[j][i] : T[i][j], pr = a ? T[j - 1][i] : T[i][j - 1]
      if (c === pr) { run++; if (run === 5) p += 3; else if (run > 5) p++ } else run = 1
    }
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = T[y][x]; if (c === T[y][x + 1] && c === T[y + 1][x] && c === T[y + 1][x + 1]) p += 3 }
  // finder-like patterns 1:1:3:1:1 with light space on one side
  const pat = [true, false, true, true, true, false, true]
  for (let y = 0; y < n; y++) for (let x = 0; x <= n - 7; x++) {
    let h = true, v = true
    for (let k = 0; k < 7; k++) { if (T[y][x + k] !== pat[k]) h = false; if (T[x + k][y] !== pat[k]) v = false }
    const lightH = (s, e) => { for (let k = s; k < e; k++) if (k >= 0 && k < n && T[y][k]) return false; return true }
    const lightV = (s, e) => { for (let k = s; k < e; k++) if (k >= 0 && k < n && T[k][y]) return false; return true }
    if (h && (lightH(x - 4, x) || lightH(x + 7, x + 11))) p += 40
    if (v && (lightV(x - 4, x) || lightV(x + 7, x + 11))) p += 40
  }
  for (const row of T) for (const d of row) if (d) dark++
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10
}

// { svg, size } · 4-module quiet zone, one path, crisp at any print size
export function qr(text, { color = '#000' } = {}) {
  const m = qrMatrix(text)
  if (!m) return { svg: '', size: 0 }
  const n = m.length, S = n + 8
  let d = ''
  m.forEach((row, y) => { let x = 0; while (x < n) { if (!row[x]) { x++; continue } let e = x; while (e < n && row[e]) e++; d += `M${x + 4} ${y + 4}h${e - x}v1h-${e - x}z`; x = e } })
  return { size: S, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${S}" height="${S}" fill="#fff"/><path d="${d}" fill="${color}"/></svg>` }
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))