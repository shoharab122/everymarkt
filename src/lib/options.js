// =====================================================================
// Everymarkt · product options (size, colour, …) shared by the store, the Seller Centre and the admin.
// Small on purpose: the store loads it with every page.
//
// products.variants stays the list the checkout already uses: [{ label, mult }]. A product with sizes / colours adds:
//   o     : [['Colour', 'Red'], ['Size', 'M']]   what the customer picks (pairs, because the database re-orders object keys)
//   stock : 12                                    how many of exactly this option
// products.attrs: { type, d: [[label, value]], pics: [[colour, photoIndex]], chart: { cols: [], rows: [[size, …]] } }
// =====================================================================
const arr = v => (Array.isArray(v) ? v : [])
export const variantsOf = p => arr(p?.variants)
// real sizes / colours, not the old plain list ("10 pcs")
export const hasOpts = p => variantsOf(p).some(v => arr(v?.o).length > 0)
// the customer has to choose something before this can go in the cart
export const needsPick = p => hasOpts(p) && variantsOf(p).length > 1
export const optStock = v => (v && v.stock != null && v.stock !== '' && Number.isFinite(+v.stock) ? Math.max(0, +v.stock) : null)
export const tracked = p => variantsOf(p).some(v => optStock(v) != null)
export const byLabel = (p, label) => variantsOf(p).find(v => v.label === label)
export const valOf = (v, axis) => arr(v?.o).find(x => x[0] === axis)?.[1]
export const isColour = axis => /^(colou?r|shade|finish)$/i.test(String(axis || ''))

// [{ n: 'Colour', v: ['Red', 'Blue'] }, { n: 'Size', v: ['S', 'M'] }] in the seller's order
export function axesOf(p) {
  const m = new Map()
  variantsOf(p).forEach(v => arr(v.o).forEach(([n, x]) => { if (!m.has(n)) m.set(n, []); if (!m.get(n).includes(x)) m.get(n).push(x) }))
  return [...m].map(([n, v]) => ({ n, v }))
}
const fits = (v, sel) => Object.entries(sel).every(([n, x]) => x == null || valOf(v, n) === x)
export const matches = (p, sel) => variantsOf(p).filter(v => arr(v.o).length && fits(v, sel))
// is this value sold together with what is already chosen?  'ok' | 'out' (sold out) | 'no' (not made)
export function stateOf(p, sel, axis, value) {
  const l = matches(p, { ...sel, [axis]: value })
  return !l.length ? 'no' : l.every(v => optStock(v) === 0) ? 'out' : 'ok'
}
// what is chosen when the page opens: the only value of an option, and the first colour that is in stock.
// A size is never chosen for the customer: that is how wrong sizes get ordered.
export function firstPick(p) {
  const s = {}
  axesOf(p).forEach(a => { if (a.v.length === 1) s[a.n] = a.v[0]; else if (isColour(a.n)) s[a.n] = a.v.find(x => stateOf(p, {}, a.n, x) === 'ok') || a.v[0] })
  return s
}
// choosing a value that does not exist with the other choice clears the other choice
export function pickValue(p, sel, axis, value) {
  const n = { ...sel, [axis]: value }
  if (matches(p, n).length) return n
  const c = { [axis]: value }
  axesOf(p).forEach(a => { if (a.n !== axis && a.v.length === 1) c[a.n] = a.v[0] })
  return c
}
// photo of a colour (0 based), or -1
export function picIndex(p, colour) {
  const i = arr(p?.attrs?.pics).find(x => x[0] === colour)?.[1], n = arr(p?.images).filter(Boolean).length
  return Number.isInteger(i) && i >= 0 && i < n ? i : -1
}
const colourOf = v => arr(v?.o).find(x => isColour(x[0]))?.[1]
// the picture of one cart line: the chosen colour when the seller linked a photo to it
export function linePic(p, label) {
  const c = colourOf(byLabel(p, label)), i = c == null ? -1 : picIndex(p, c)
  return i >= 0 ? p.images.filter(Boolean)[i] : p?.image_url
}

const HEX = { black: '#1a1a1a', white: '#ffffff', grey: '#8d9299', gray: '#8d9299', silver: '#c9ced6', 'light grey': '#cfd3d8', 'dark grey': '#4b5057', charcoal: '#3a3d42', red: '#d92b2b', maroon: '#7a1626', wine: '#722f37', burgundy: '#6d1a2d', pink: '#f283b0', 'hot pink': '#ec3a8b', 'baby pink': '#f9c6d8', magenta: '#c2188b', peach: '#ffc3a0', coral: '#ff7f61', orange: '#f2791f', rust: '#b3491d', yellow: '#f7cf2e', mustard: '#d29c1a', gold: '#d4af37', 'rose gold': '#d9a08f', cream: '#fbf1d8', 'off white': '#f7f3e8', ivory: '#fbf8ea', beige: '#e4d2b4', khaki: '#b7a478', tan: '#cda274', brown: '#7b4a2b', chocolate: '#4e2a18', camel: '#bf8f56', green: '#25933f', 'light green': '#9bd58c', 'dark green': '#14532d', olive: '#74752a', mint: '#a8e6cf', lime: '#a5d62c', teal: '#148080', turquoise: '#35c5c0', 'sky blue': '#7cc6ee', 'light blue': '#a7d3f2', blue: '#2060d0', 'royal blue': '#2140b8', navy: '#17264f', 'navy blue': '#17264f', purple: '#7332a8', lavender: '#c6b3ea', violet: '#6b3fc9', nude: '#e3bc9a', multicolour: 'conic-gradient(#e5484d,#f7cf2e,#25933f,#2060d0,#7332a8,#e5484d)', transparent: 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/10px 10px' }
export const swatch = c => HEX[String(c || '').trim().toLowerCase().replace(/multi ?-?colou?r(ed)?/, 'multicolour')] || ''
export const COLOURS = ['Black', 'White', 'Grey', 'Navy', 'Blue', 'Sky blue', 'Red', 'Maroon', 'Pink', 'Orange', 'Yellow', 'Green', 'Olive', 'Purple', 'Brown', 'Beige', 'Cream', 'Gold', 'Silver', 'Multicolour']

// everything the product page lists, empty rows left out
export const detailsOf = p => arr(p?.attrs?.d).filter(r => Array.isArray(r) && r[0] && String(r[1] ?? '').trim())
export const chartOf = p => { const c = p?.attrs?.chart, rows = arr(c?.rows).filter(r => Array.isArray(r) && r.slice(1).some(Boolean)); return arr(c?.cols).length && rows.length ? { cols: c.cols, rows } : null }
