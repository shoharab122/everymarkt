// =====================================================================
// Everymarkt search. It runs on the phone itself, on the products that are already there: no waiting, no server, no cost.
//
//   · It knows what words mean (searchWords.js): "juta", "জুতা" and "shoes" are the same, "wallets for men" is about men.
//   · It reads prices: "bag under 1500", "1000-2000", "৫০০ টাকার মধ্যে".
//   · Mistakes are no problem: "shues", "lipstik", "pufume". Bangla letters find English names and the other way round.
//   · Every word counts. When nothing fits all of them, the least important word is left out, and the page says so.
//   · What the customer means comes first: the thing itself, then its name, brand, kind; sold-out products go last.
//   · While typing it finishes the sentence with things that are really in the store.
// No screen here: only the thinking part. The screens are in App.jsx and SearchBits.jsx.
// =====================================================================
import { lookOf } from './looks.js'
import { CHEAP, COLOURS, DEAL, FRESH, SMALL, THINGS, WHO } from './searchWords.js'

const BN = '০১২৩৪৫৬৭৮৯'
// lower case, no accents, Bangla digits as numbers, no apostrophes ("women's" = "womens")
export const norm = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200d\u2060’'`´®™©]/g, '').replace(/[০-৯]/g, d => String(BN.indexOf(d)))
const SPLIT = /[^\p{L}\p{N}\p{M}]+/u // \p{M}: the vowel signs of Bangla belong to the word
export const words = s => norm(s).split(SPLIT).filter(Boolean)
const BANGLA = /[\u0980-\u09ff]/
// one shoe, two shoes
const stem = w => (w.length < 4 || BANGLA.test(w) || /(ss|us|is|os)$/.test(w) ? w : /ies$/.test(w) && w.length > 4 ? w.slice(0, -3) + 'y' : /(s|x|z|ch|sh)es$/.test(w) ? w.slice(0, -2) : /s$/.test(w) ? w.slice(0, -1) : w)
const stems = s => words(s).map(stem)

// Optimal-string-alignment distance, gives up as soon as it is sure to exceed max.
export const dist = (a, b, max) => {
  const la = a.length, lb = b.length
  if (Math.abs(la - lb) > max) return max + 1
  if (!la || !lb) return Math.max(la, lb)
  let p2 = null, p1 = new Array(lb + 1), cur = new Array(lb + 1)
  for (let j = 0; j <= lb; j++) p1[j] = j
  for (let i = 1; i <= la; i++) {
    cur[0] = i; let best = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= lb; j++) {
      const cb = b.charCodeAt(j - 1)
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + (ca === cb ? 0 : 1))
      if (p2 && i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb) v = Math.min(v, p2[j - 2] + 1)
      cur[j] = v; if (v < best) best = v
    }
    if (best > max) return max + 1
    const t = p2 || new Array(lb + 1); p2 = p1; p1 = cur; cur = t
  }
  return p1[lb]
}
const allow = n => (n <= 3 ? 0 : n <= 6 ? 1 : 2)

// How a word sounds, without its vowels: "shampoo" and "শ্যাম্পু" are both "smp", "beetroot" and "বিটরুট" both "btrt".
const BNS = { 'ক': 'k', 'খ': 'k', 'গ': 'g', 'ঘ': 'g', 'ঙ': 'n', 'ং': 'n', 'চ': 'c', 'ছ': 'c', 'জ': 'j', 'ঝ': 'j', 'ঞ': 'n', 'ট': 't', 'ঠ': 't', 'ত': 't', 'থ': 't', 'ৎ': 't', 'ড': 'd', 'ঢ': 'd', 'দ': 'd', 'ধ': 'd', 'ণ': 'n', 'ন': 'n', 'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'b', 'ম': 'm', 'র': 'r', 'ল': 'l', 'শ': 's', 'ষ': 's', 'স': 's', 'হ': 'h' }
export const sound = w => {
  let r
  if (BANGLA.test(w)) r = [...w.replace(/ও\u09af\u09bc/g, 'W').replace(/[\u09a1\u09a2]\u09bc/g, 'র').replace(/\u09cd\u09af|\u09af\u09bc/g, '').replace(/\u09af/g, 'জ')].map(c => (c === 'W' ? 'w' : BNS[c] || '')).join('')
  else r = w.replace(/ph/g, 'f').replace(/sch|sh/g, 's').replace(/ch/g, 'C').replace(/ck|q/g, 'k').replace(/([kgtdbj])h/g, '$1').replace(/x/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/C/g, 'c').replace(/z/g, 'j').replace(/v/g, 'b').replace(/[aeiouy]/g, '').replace(/[^a-z]/g, '')
  return r.replace(/(.)\1+/g, '$1')
}

// ---------------- the words of searchWords.js, ready to use ----------------
const phrase = (list, val) => { const m = new Map(); for (const [t, v] of list) { const l = stems(t); if (!l.length) continue; const a = m.get(l[0]) || []; a.push([l, v]); m.set(l[0], a) } for (const a of m.values()) a.sort((x, y) => y[0].length - x[0].length); return m }
const split = s => s.split('|')
const plain = t => t.replace('?', '')
const THING = phrase(THINGS.flatMap(([, , w], i) => split(w).map(t => [plain(t), i]))), SAYS = phrase(THINGS.flatMap(([, , w], i) => split(w).filter(t => !t.includes('?')).map(t => [t, i])))
const COLOUR = phrase(COLOURS.flatMap((l, i) => l.map(t => [t, i])))
const WHOM = phrase(Object.entries(WHO).flatMap(([k, w]) => split(w).map(t => [t, k])))
const HINT = phrase([...split(CHEAP).map(t => [t, 'cheap']), ...split(DEAL).map(t => [t, 'deal']), ...split(FRESH).map(t => [t, 'fresh'])])
const NOISE = new Set(stems(SMALL))
const TITLE = THINGS.map(([n]) => n)
const at = (m, w, i) => { for (const [l, v] of m.get(w[i]) || []) if (l.every((x, k) => w[i + k] === x)) return [l.length, l, v]; return null }
// all lines a word stands in ("purse" is a wallet and a handbag)
const allAt = (m, w, i) => { const r = []; let n = 0; for (const [l, v] of m.get(w[i]) || []) if (l.length >= n && l.every((x, k) => w[i + k] === x)) { n = l.length; r.push(v) } return n ? [n, r] : null }
const TERMS = [...THING].flatMap(([, a]) => a.filter(([l]) => l.length === 1).map(([l, v]) => [l[0], v]))
const hasThing = (i, p, look) => { const k = THINGS[i][1]; return (k.g || k.t) && (!k.g || look.g === k.g) && (!k.s || look.s === k.s) && (!k.t || p.attrs?.type === k.t) }

const answer = (p, k) => { const d = p?.attrs?.d; if (!Array.isArray(d)) return ''; const r = d.find(x => x && x[0] === k); return r ? String(r[1] || '') : '' }
const whoOf = (p, name) => { const f = answer(p, 'For'), r = new Set(); for (const w of [...stems(f), ...(f ? [] : name)]) { const x = at(WHOM, [w], 0); if (x) r.add(x[2]) } if (/unisex/i.test(f)) { r.add('m'); r.add('w') } return r }
const fits = (want, has) => { if (!has.size) return 0; const a = { m: ['m', 'b'], w: ['w', 'g'], k: ['k', 'b', 'g'], b: ['b', 'k', 'm'], g: ['g', 'k', 'w'] }[want]; return a.some(x => has.has(x)) ? 1 : -1 }

/**
 * Built once for a list of products; asking is quick.
 * entries[i]: { p, w: words of the name, t: name as text, things: Map(thing → how sure), look, who }
 * vocab: word → Map(product → points)
 */
const saysOf = ws => { const r = new Set(); for (let k = 0; k < ws.length; k++) allAt(SAYS, ws, k)?.[1].forEach(t => r.add(t)); return r }
const coloursOf = ws => { const r = []; for (let k = 0; k < ws.length; k++) { const c = at(COLOUR, ws, k); if (c) r.push(c[2]) } return r }
// What can be read from one product. Kept, so a new price or stock does not read the whole store again.
const facts = new WeakMap()
function factsOf(p) {
  let f = facts.get(p); if (f) return f
  const raw = words(p.name), w = raw.map(stem), prod = stems(answer(p, 'Product')), look = lookOf(p), a = saysOf(w), b = saysOf(prod), things = []
  // a thing: its name says so (11), the seller chose it (10), both (12.5), or it is that kind of product (8.5)
  THINGS.forEach((x, t) => {
    const is = hasThing(t, p, look); if (a.has(t) && (x[1].g || x[1].t) && !is && !b.has(t) && look.g) return // a "phone pocket" on a wallet is no phone
    const v = a.has(t) ? (b.has(t) || is ? 12.5 : 11) : b.has(t) ? 10 : is ? 8.5 : 0; if (v) things.push([t, v])
  })
  const col = new Map(); for (const v of Array.isArray(p.variants) ? p.variants : []) coloursOf(stems(v?.label)).forEach(c => col.set(c, 9)); coloursOf(w).forEach(c => col.set(c, 10))
  f = { raw, w, prod, look, things, colours: [...col], who: whoOf(p, w), t: ' ' + w.join(' ') + ' ', j: w.join('') }; facts.set(p, f); return f
}
export function makeIndex(prods, cats = [], shops = {}) {
  const cn = new Map(cats.map(c => [c.id, stems(c.name)])), sn = new Map(Object.values(shops || {}).map(s => [s.id, stems(s.name)])), own = stems('everymarkt'), vocab = new Map(), glued = new Map(), things = THINGS.map(() => new Map()), colours = COLOURS.map(() => new Map()), brands = new Map(), bw = new Map(), full = new Map(), entries = new Array(prods.length)
  const put = (m, w, i, v) => { let x = m.get(w); if (!x) m.set(w, x = new Map()); if ((x.get(i) || 0) < v) x.set(i, v) }
  prods.forEach((p, i) => {
    const f = factsOf(p), w = f.w; let brand = bw.get(p.brand); if (!brand) bw.set(p.brand, brand = stems(p.brand))
    f.raw.forEach((x, k) => { if (!full.has(w[k]) || x === w[k]) full.set(w[k], x) }); w.forEach(x => put(vocab, x, i, 12)); for (let k = 0; k + 1 < w.length; k++) if (w[k].length + w[k + 1].length < 15) put(glued, w[k] + w[k + 1], i, 11)
    f.prod.forEach(x => put(vocab, x, i, 9)); brand.forEach(x => put(vocab, x, i, 12)); if (brand.length > 1) put(glued, brand.join(''), i, 11)
    if (p.tag) stems(p.tag).forEach(x => put(vocab, x, i, 7)); cn.get(p.category_id)?.forEach(x => put(vocab, x, i, 4)); (p.shop_id ? sn.get(p.shop_id) : own)?.forEach(x => put(vocab, x, i, 5))
    for (const [t, v] of f.things) things[t].set(i, v); for (const [c, v] of f.colours) colours[c].set(i, v)
    if (p.brand) brands.set(p.brand, (brands.get(p.brand) || 0) + 1)
    entries[i] = { p, w, t: f.t, j: f.j, look: f.look, who: f.who, cat: p.category_id }
  })
  return { entries, vocab, glued, full, things, colours, cats, words: [...vocab.keys()], brands: [...brands].sort((a, b) => b[1] - a[1]).map(x => x[0]), size: prods.length, memo: new Map() }
}

// ---------------- reading the question ----------------
const NUM = String.raw`(\d+(?:[.,]\d+)?)\s*(k|hajar|হাজার)?`, TK = String.raw`\s*(?:taka|tk|bdt|৳|টাকা|টাকার|/-)?`, CUR = String.raw`(?:৳|tk\.?|bdt|taka)?\s*`
const PRICES = [
  [new RegExp(String.raw`(?:between\s+)?${CUR}${NUM}${TK}\s*(?:-|–|—|to|and|theke|থেকে)\s*${CUR}${NUM}${TK}(?:\s*(?:er\s*)?(?:moddhe|modhe|মধ্যে))?`, 'i'), m => [val(m[1], m[2] || (+m[1] < 10 ? m[4] : '')), val(m[3], m[4])]],
  [new RegExp(String.raw`(?:under|below|less than|within|up ?to|max(?:imum)?|not more than|<=?)\s*${CUR}${NUM}${TK}`, 'i'), m => [null, val(m[1], m[2])]],
  [new RegExp(String.raw`(?:over|above|more than|from|min(?:imum)?|at least|>=?)\s*${CUR}${NUM}${TK}`, 'i'), m => [val(m[1], m[2]), null]],
  [new RegExp(String.raw`${CUR}${NUM}${TK}\s*(?:r |er )?\s*(?:nich?e|niche|kome|kom|moddhe|modhe|নিচে|নীচে|কমে|কম|মধ্যে|ভেতরে|ভিতরে)`, 'i'), m => [null, val(m[1], m[2])]],
  [new RegExp(String.raw`(?:৳\s*${NUM}|${NUM}\s*(?:taka|tk|bdt|৳|টাকার|টাকা))(?=\s|$)`, 'i'), m => [null, val(m[1] || m[3], m[2] || m[4])]],
]
const val = (n, k) => Math.round(parseFloat(String(n).replace(',', String(n).split(',')[1]?.length === 3 ? '' : '.')) * (k ? 1000 : 1))
const taka = n => '৳' + n.toLocaleString('en-IN')
// "Men's wallet under 1000" → { rest: "Mens wallet", min, max } · { word: 'under 1000' } so the page can take it out again
function priceIn(q) {
  const t = String(q).replace(/[০-৯]/g, d => String(BN.indexOf(d)))
  for (const [re, f] of PRICES) { const m = t.match(re); if (!m) continue; let [a, b] = f(m); if (a != null && b != null && a > b) [a, b] = [b, a]; if ((a ?? b) > 0 || b > 0) return { rest: (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(), min: a, max: b } }
  return { rest: String(q), min: null, max: null }
}

const soundsOf = idx => (idx.sounds ||= (() => { const m = new Map(), add = (w, x) => { const s = sound(w); if (s.length > 1) { const a = m.get(s); a ? a.push(x) : m.set(s, [x]) } }; idx.words.forEach(w => add(w, { w })); TERMS.forEach(([w, t]) => { if (idx.things[t].size) add(w, { w, t }) }); return m })())
const mix = (a, b, top = Infinity) => { for (const [i, v] of b) { const x = Math.min(v, top); if ((a.get(i) || 0) < x) a.set(i, x) } return a }

// one word: which products can it be about? typing: the customer may still be in the middle of it
// strict: a word we know, so it is not a mistake
function lookUp(idx, w, typing, strict) {
  const key = (typing ? '~' : '=') + (strict ? '!' : '') + w; let r = idx.memo.get(key); if (r) return r
  const m = new Map(), hl = new Set([w]); let fix = ''
  if (idx.vocab.has(w)) mix(m, idx.vocab.get(w)); if (idx.glued.has(w)) mix(m, idx.glued.get(w))
  const min = typing ? 1 : 3
  if (w.length >= min) for (const v of idx.words) if (v.length > w.length && v.startsWith(w)) mix(m, idx.vocab.get(v), typing ? 9.5 : 8)
  if (w.length >= Math.max(min, m.size ? 3 : 2)) for (const [t, k] of TERMS) if (t !== w && t.startsWith(w) && idx.things[k].size) mix(m, idx.things[k], 9)
  // products whose name was written with a mistake, after the right ones
  if (m.size && w.length > 5) for (const v of idx.words) if (v !== w && v.length > 5 && dist(w, v, 1) === 1) mix(m, idx.vocab.get(v), 4)
  if (!m.size && !strict && w.length > 1) { // a mistake, or another alphabet
    const k = allow(w.length); let best = k + 1, l = []
    const near = (v, x) => { const d = dist(w, typing && v.length > w.length + k ? v.slice(0, w.length + k) : v, k) + (v[0] === w[0] ? 0 : .5); if (d < best) { best = d; l = [[v, x]] } else if (d === best && d <= k) l.push([v, x]) }
    if (k) { for (const v of idx.words) near(v, null); for (const [v, t] of TERMS) if (idx.things[t].size) near(v, t) }
    if (l.length) { const size = ([v, t]) => (t == null ? idx.vocab.get(v).size : idx.things[t].size + 3); l.sort((a, b) => size(b) - size(a)); { const [v, t] = l[0]; fix = t != null && stem(words(TITLE[t])[0]) === v ? TITLE[t] : idx.full.get(v) || v } const v0 = l[0][0]; for (const [v, t] of l) if (v === v0 || size([v, t]) >= size(l[0]) / 3) { mix(m, t == null ? idx.vocab.get(v) : idx.things[t], 7); hl.add(v) } }
    else {
      const s = sound(w), all = soundsOf(idx), bn = BANGLA.test(w)
      let g = s.length > 2 || (bn && s.length > 1 && w.length > 3) ? all.get(s) : null
      if (!g && s.length > 2) for (const [x, a] of all) if (x.length > 3 && x[0] === s[0] && dist(s, x, 1) === 1) { g = a; break }
      for (const { w: v, t } of g || []) { mix(m, t == null ? idx.vocab.get(v) : idx.things[t], 7); hl.add(v); if (!bn && !BANGLA.test(v)) fix ||= v }
    }
  }
  if (!m.size && w.length > 3) for (let i = 0; i < idx.entries.length; i++) { const e = idx.entries[i]; e.d ??= ' ' + norm(e.p.description).replace(/\s+/g, ' '); if (e.d.includes(' ' + w)) m.set(i, 3) } // only in the description: a weak answer
  r = { m, hl: [...hl], fix, sure: [...m.values()].some(v => v > 5) }; if (idx.memo.size > 500) idx.memo.clear(); idx.memo.set(key, r); return r
}

// the question as a list of parts, each with the products it can be about
function read(idx, query) {
  const pr = priceIn(query), raw = words(pr.rest).slice(0, 12), w = raw.map(stem), parts = [], hints = {}, read = []; let who = ''
  const typing = /[^\s]$/.test(String(query)), all = w.length && w.every(x => NOISE.has(x)) && pr.min == null && pr.max == null
  for (let i = 0; i < w.length;) {
    const h = at(HINT, w, i); if (h) { hints[h[2]] = 1; i += h[0]; continue }
    const last = typing && !pr.max && !pr.min
    const t = allAt(THING, w, i), c = at(COLOUR, w, i), n = t?.[0] || 0
    if (c && c[0] >= n) { // a colour: in the name, or one of the colours to choose
      const x = raw.slice(i, i + c[0]), m = new Map(idx.colours[c[2]]); if (c[0] === 1) mix(m, lookUp(idx, w[i], false).m); parts.push({ q: x, m, hl: [w[i], ...COLOURS[c[2]].slice(0, 1)], v: 1, col: 1 }); i += c[0]; continue }
    if (t) {
      const x = raw.slice(i, i + n), m = new Map(); let far = false; for (const k of t[1]) mix(m, idx.things[k])
      const g = THINGS[t[1][0]][1]
      if (!m.size && g.s) { THINGS.forEach((y, k) => { if (y[1].g === g.g && !y[1].s) mix(m, idx.things[k], 6) }); for (let k = i; k < i + n; k++) for (const j of lookUp(idx, w[k], false, true).m.keys()) if (m.has(j)) m.set(j, 8); far = m.size > 0 } // no T-shirts yet: the other clothes, shirts first
      if (!m.size && n > 1) { for (let k = i; k < i + n; k++) if (!NOISE.has(w[k])) { const r = lookUp(idx, w[k], false); parts.push({ q: [raw[k]], m: r.m, hl: r.hl, v: 2 }) } i += n; continue } // no "hair oil" here: then the two words
      // the word itself in the name is better than another word for the same thing
      const own = ' ' + w.slice(i, i + n).join(' ') + ' ', glue = w.slice(i, i + n).join(''); for (const [k, v] of m) if (idx.entries[k].t.includes(own) || (glue.length > 5 && idx.entries[k].j.includes(glue))) m.set(k, v + 1.5)
      if (n === 1 && !far) { const some = m.size > 0, r = lookUp(idx, w[i], last && i === w.length - 1, true); for (const [k, v] of r.m) if (!m.has(k) && (!some || v >= 6)) m.set(k, some || !(THINGS[t[1][0]][1].g || THINGS[t[1][0]][1].t) ? v : Math.min(v, 3)) } // the word in a name of another kind of product is only a weak answer
      parts.push({ q: x, m, hl: [...w.slice(i, i + n), ...t[1].flatMap(k => split(THINGS[k][2]).filter(s => !s.includes(' ')).map(s => stem(plain(s))))], v: 3, thing: t[1], far }); i += n; continue
    }
    const p = at(WHOM, w, i); if (p) { who = p[2]; read.push({ k: 'who', at: i, n: p[0] }); i += p[0]; continue }
    if (NOISE.has(w[i]) && !all) { i++; continue }
    const r = lookUp(idx, w[i], last && i === w.length - 1); parts.push({ q: [raw[i]], m: r.m, hl: r.hl, fix: r.fix, v: 2, at: i }); i++
  }
  // "bio aqua" is one word in the store, "hand bag" may be too
  for (let i = 0; i + 1 < parts.length; i++) { const a = parts[i], b = parts[i + 1]; if (a.q.length > 1 || b.q.length > 1) continue; const j = stem(a.q[0] + b.q[0]), m = new Map(); if (idx.vocab.has(j)) mix(m, idx.vocab.get(j)); if (idx.glued.has(j)) mix(m, idx.glued.get(j)); if (m.size) { a.m = mix(new Map(a.m), m); b.m = mix(new Map(b.m), m); a.hl = [...a.hl, j]; a.fix = b.fix = '' } }
  return { parts, who, hints, min: pr.min, max: pr.max, raw, w, whoAt: read[0], rest: pr.rest }
}

/**
 * searchIn(idx, query) → array of products, best first. The array also carries:
 *   .hl     words to highlight (also corrected ones)
 *   .fixed  the question with its mistakes corrected, or ''
 *   .loose  true when not every word fits; .missed: the words that were left out; .near: not in the store, these come closest
 *   .read   what was understood besides words: [{ t: 'Up to ৳1,000', q: 'wallet' }], q = the question without it
 */
export function searchIn(idx, query, again) {
  const res = []; res.hl = []; res.fixed = ''; res.loose = res.near = false; res.missed = []; res.read = []
  if (!idx?.size || !String(query ?? '').trim()) return res
  const Q = read(idx, query), { parts, who, hints } = Q
  if (!parts.length && !who && Q.min == null && Q.max == null && !Object.keys(hints).length) return res
  const okPrice = p => (Q.min == null || +p.price >= Q.min) && (Q.max == null || +p.price <= Q.max)
  const isDeal = p => p.old_price && p.deal_ends_at && +p.old_price > +p.price && Date.parse(p.deal_ends_at) > Date.now()
  const run = (use, { price = true, person = true } = {}) => {
    const out = [], first = use.length ? use.reduce((a, b) => (b.m.size < a.m.size ? b : a)) : null, from = first ? first.m.keys() : idx.entries.keys()
    const text = ' ' + Q.w.filter(x => !NOISE.has(x)).join(' ') + ' '
    for (const i of from) {
      const e = idx.entries[i], p = e.p; let v = 0, ok = true, weak = false
      for (const u of use) { const s = u.m.get(i); if (!s) { ok = false; break } v += s; if (s < 4) weak = true }
      if (!ok || (price && !okPrice(p)) || (hints.deal && !isDeal(p))) continue
      const f = who ? fits(who, e.who) : 0; if (person && who && (f < 0 || (!use.length && f < 1))) continue // "men" alone: only what is for men
      v += f * 5; if (use.length > 1 && e.t.includes(text)) v += 5; if (use.length && e.t.startsWith(' ' + Q.w[0] + ' ')) v += 1.2
      const last = e.w.findIndex(x => /^\d/.test(x)), head = e.w[(last > 0 ? last : e.w.length) - 1]; if (use.some(u => u.q.length === 1 && head === stem(u.q[0]))) v += 1.5 // "Leather wallet" is a wallet, a "wallet bag" is a bag
      if (p.stock === 0) v -= 60; if (!p.image_url) v -= 3
      v += Math.min(2, Math.log10(1 + (+p.reviews || 0))) + (+p.rating || 0) / 8 + (isDeal(p) ? .5 : 0)
      if (hints.fresh) v += Math.max(0, 6 - (Date.now() - Date.parse(p.created_at || 0)) / 1728e5)
      out.push([v, i, weak])
    }
    if (hints.cheap && out.length > 1) { const s = out.map(([, i]) => +idx.entries[i].p.price).sort((a, b) => a - b); for (const o of out) o[0] += 12 * (1 - s.indexOf(+idx.entries[o[1]].p.price) / s.length) }
    return out.sort((a, b) => b[0] - a[0] || a[1] - b[1])
  }
  let out = run(parts), used = parts
  if (out.length && (out.every(o => o[2]) || parts.some(u => u.far))) { res.loose = res.near = true; res.missed = parts.filter(u => u.far || ![...u.m.values()].some(v => v >= 4)).flatMap(u => u.q) }
  if (!out.length) {
    // The least important words are left out first: a colour, then any word, the thing itself last. Then the person, then the price.
    const n = parts.length, sets = []; for (let b = 1; b < (1 << n) - 1; b++) { let v = 0; const use = parts.filter((u, i) => (b >> i) & 1 && (v += u.v + (u.m.size ? 0 : -9), 1)); if (use.every(u => u.m.size)) sets.push([v, use]) }
    sets.sort((a, b) => b[0] - a[0])
    const tries = [[parts, { person: false }], ...sets.map(([, u]) => [u, {}]), ...sets.map(([, u]) => [u, { person: false }]), [parts, { price: false }], ...sets.map(([, u]) => [u, { price: false, person: false }])]
    const things = parts.filter(u => u.thing)
    for (const [use, o] of tries) {
      if (use !== parts && things.length && !use.some(u => u.thing) && things.some(u => u.m.size)) continue // "black shoes" must stay shoes
      if (use !== parts && things.some(u => !u.m.size) && !use.some(u => u.v > 1)) continue // "red phone" and there are no phones: red things do not help
      const r = run(use, o); if (r.length) { out = r; used = use; res.loose = true; res.missed = [...parts.filter(u => !use.includes(u)).flatMap(u => u.q), ...(o.person === false && who ? Q.raw.slice(Q.whoAt.at, Q.whoAt.at + Q.whoAt.n) : []), ...(o.price === false ? [priceText(Q)] : [])]; break }
    }
  }
  for (const [, i] of out) res.push(idx.entries[i].p)
  res.hl = [...new Set(used.flatMap(u => u.hl))].filter(x => x.length > 1).sort((a, b) => b.length - a.length).slice(0, 24)
  const fix = new Map(parts.filter(u => u.fix && u.at != null).map(u => [u.at, u.fix])); if (res.length && fix.size && !res.near) {
    res.fixed = Q.raw.map((x, i) => fix.get(i) || x).join(' ') + (Q.min != null || Q.max != null ? ' ' + priceText(Q).toLowerCase() : '')
    if (!again) { const r = searchIn(idx, res.fixed, true); if (r.length && !r.near) { r.fixed = res.fixed; return r } } // the same answer as for the right spelling
  }
  if (Q.min != null || Q.max != null) res.read.push({ k: 'price', t: priceText(Q), q: Q.rest })
  if (who && parts.length) { const r = Q.raw.filter((_, i) => i < Q.whoAt.at || i >= Q.whoAt.at + Q.whoAt.n).join(' ').replace(/\b(for|er jonno|jonno)\s*$/i, '').trim(); res.read.push({ k: 'who', t: 'For ' + { m: 'men', w: 'women', k: 'kids', b: 'boys', g: 'girls' }[who], q: r }) }
  return res
}
const priceText = ({ min, max }) => (min != null && max != null ? `${taka(min)}–${taka(max)}` : max != null ? 'Up to ' + taka(max) : 'From ' + taka(min))

// ---------------- finishing the sentence ----------------
const LOW = /^(for|the|a|an|of|with|in|on|to|and|or|by|from|x|&|-)$/, WEAR = /wallet|bag|shoes|clothing|saree/
const broad = t => { const k = THINGS[t][1]; return !!(k.g || k.t) && !k.s } // "shoes", "makeup": there are smaller things inside
const NICE = [100, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 5000, 10000, 20000]
// everything a customer could want to type, made from what is in the store: [text, words, points]
const linesOf = idx => (idx.lines ||= (() => {
  const m = new Map(), add = (t, v, keep) => { t = (keep ? t : t.toLowerCase()).trim(); const w = stems(t); if (!w.length || t.length > 48) return; const k = w.join(' '), o = m.get(k); if (o) o[2] = Math.max(o[2], v); else m.set(k, [t, w, v]) }
  const live = i => idx.entries[i].p.stock !== 0
  idx.things.forEach((s, t) => {
    const l = [...s.keys()].filter(live), x = THINGS[t][1]; if (!l.length) return; add(TITLE[t], l.length * 1.6)
    split(THINGS[t][2]).filter(w => BANGLA.test(w)).slice(0, 2).forEach((w, i) => { const y = plain(w); add(y, l.length * (i ? .8 : 1.5), 1); if (!i && (x.g || x.t)) for (const [k, n] of [['m', 'ছেলেদের'], ['w', 'মেয়েদের'], ['k', 'বাচ্চাদের']]) if (l.filter(j => idx.entries[j].who.has(k)).length > 1) add(`${n} ${y}`, l.length * .5, 1) })
    for (const [k, n] of [['m', 'men'], ['w', 'women'], ['k', 'kids']]) { const c = l.filter(i => idx.entries[i].who.has(k)).length; if (c > 1) add(`${TITLE[t]} for ${n}`, c) }
    const b = new Map(); for (const i of l) { const y = idx.entries[i].p.brand; if (y && s.get(i) > 9) b.set(y, (b.get(y) || 0) + 1) } for (const [y, c] of b) if (!stems(y).some(z => stems(TITLE[t]).includes(z))) add(`${y} ${TITLE[t]}`, c * .7)
    if (x.g && WEAR.test(x.g)) idx.colours.forEach((cs, c) => { const n = l.filter(i => cs.has(i)).length; if (n) add(`${COLOURS[c][0]} ${TITLE[t]}`, n * .6) })
    if (l.length > 3) { const p = l.map(i => +idx.entries[i].p.price).sort((a, b) => a - b), n = NICE.find(n => { const c = p.filter(y => y <= n).length; return c > 1 && c >= p.length * .3 && c < p.length }); if (n) add(`${TITLE[t]} under ${n}`, l.length * .4) }
  })
  const b = new Map(); for (const e of idx.entries) if (e.p.brand && e.p.stock !== 0) b.set(e.p.brand, (b.get(e.p.brand) || 0) + 1); for (const [x, c] of b) add(x, c * 1.4)
  const g = new Map() // words that stand together in more than one name, up to the thing itself: "sheet mask", "magnetic wallet"
  for (const e of idx.entries) { const w = String(e.p.name).toLowerCase().split(/[^\p{L}\p{N}\p{M}’'&]+/u).filter(Boolean), st = w.map(x => stems(x)[0] || ''), seen = new Set(); for (let i = 1; i < w.length; i++) if (at(SAYS, st, i)?.[0] === 1) for (let n = 2; n < 4 && n <= i + 1; n++) { const l = w.slice(i + 1 - n, i + 1); if (l.some(x => LOW.test(x) || /^\d/.test(x) || x.length < 2)) continue; const t = l.join(' '), k = allAt(THING, stems(t), 0); if (k && k[0] === n) continue; if (!seen.has(t)) { seen.add(t); g.set(t, (g.get(t) || 0) + 1) } } }
  for (const [t, n] of g) if (n > 1) add(t, n * (t.split(' ').length > 2 ? .55 : .8))
  for (const e of idx.entries) if (e.p.stock !== 0) add(String(e.p.name).split(/ [-–|(]/)[0].split(/\s+/).slice(0, 6).join(' ').replace(/[\s&,+]+$/, ''), .3) // whole names, for who types on
  return [...m.values()]
})())
const PEOPLE = { m: 'men', w: 'women', k: 'kid', b: 'men', g: 'women' }
/** suggestIn(idx, 'wal') → ['wallet', 'wallet for men', …] */
export function suggestIn(idx, q, n = 7) {
  const raw = words(q), w = raw.map(stem); if (!idx?.size || !w.length || w.length > 7) return []
  const typed = raw.join(' '), open = /[^\s]$/.test(String(q)), lines = linesOf(idx), people = w.map(x => { const p = at(WHOM, [x], 0); return p ? PEOPLE[p[2]] : x })
  const ask = l => {
    const out = [], last = l === w || l === people ? raw[raw.length - 1] : ''
    for (const [t, tw, v] of lines) {
      let ok = true, k = 0
      for (let i = 0; i < l.length; i++) { const end = open && i === l.length - 1, x = l[i], f = tw.findIndex(y => y === x || (end && (y.startsWith(x) || (last && y.startsWith(last))))); if (f < 0) { ok = false; break } if (f === i) k++ }
      if (ok && words(t).join(' ') !== typed) out.push([Math.log2(1 + v) + (words(t).join(' ').startsWith(typed) ? 3.2 : 0) + k * .5 - Math.max(0, tw.length - l.length - 1) * .5, t])
    }
    return out
  }
  let out = ask(people)
  // "juta", "neckl", "side b": another word for a thing we have
  const more = new Set(), known = allAt(THING, w, 0)?.[0] === w.length; if (typed.length > 2 || (!out.length && typed.length === 2)) THINGS.forEach((x, t) => { if (idx.things[t].size && split(x[2]).some(y => { const z = words(plain(y)).join(' '); return !BANGLA.test(z) && (z === typed || (open && !known && z.startsWith(typed))) })) more.add(t) })
  for (const t of more) if (words(TITLE[t]).join(' ') !== typed) { out.push([5 + Math.log2(1 + idx.things[t].size) / 4, TITLE[t]]); if (THING.has(w[0]) && w.length === 1) for (const [v, s] of ask(stems(TITLE[t]))) out.push([v - 1, s]) }
  if (!out.length) { const f = searchIn(idx, q); if (f.fixed && !f.near) out = [[99, f.fixed], ...ask(stems(f.fixed))] }
  const seen = new Set(), r = []
  for (const [, t] of out.sort((a, b) => b[0] - a[0])) { const k = stems(t).sort().join(' '); if (!seen.has(k)) { seen.add(k); r.push(t); if (r.length === n) break } }
  return r
}
/** What most products are about, for an empty search box. */
export function popularIn(idx, n = 8) {
  if (!idx?.size) return []
  const c = idx.things.map((s, t) => [[...s].reduce((a, [i, v]) => a + (idx.entries[i].p.stock === 0 ? 0 : v > 9 ? 1 : .5), 0), t]).filter(x => x[0] > 1).sort((a, b) => b[0] - a[0])
  const r = [], g = new Map(), done = []
  for (const [, t] of c) {
    const s = new Set(idx.things[t].keys()), k = idx.entries[[...s][0]].look.g || t; if ((g.get(k) || 0) > 1 || done.some(d => { const both = [...s].filter(i => d.has(i)).length; return both > Math.min(s.size, d.size) * .8 && (k !== 'beauty' || both > d.size * .5) })) continue
    g.set(k, (g.get(k) || 0) + 1); done.push(s); r.push(TITLE[t]); if (r.length === n) break
  }
  return r
}
/** To make a long list shorter. → [{ t: 'Sneakers', q: 'sneakers', n: 3 }] · q: the new question */
export function narrowIn(idx, q, list, n = 8) {
  if (!idx?.size || list.length < 4 || !String(q).trim()) return []
  const Q = read(idx, q), typed = words(q).join(' '), here = new Map(list.map((p, i) => [String(p.id), i])), max = list.length * .8, out = new Map(), one = Q.parts.length === 1 && Q.parts[0].thing?.find(broad)
  const add = (t, q2, c) => { const k = stems(q2).sort().join(' '); if (c > 1 && c <= max && !out.has(k)) out.set(k, { t, q: q2, n: c }) }
  const count = f => idx.entries.reduce((a, e, i) => a + (here.has(String(e.p.id)) && f(e, i) ? 1 : 0), 0), tail = (Q.who ? ` for ${{ m: 'men', w: 'women', k: 'kids', b: 'boys', g: 'girls' }[Q.who]}` : '') + (Q.max != null || Q.min != null ? ' ' + String(q).slice(Q.rest.length).trim() : '')
  if (one != null) THINGS.forEach((x, t) => { if (t !== one && !broad(t)) add(TITLE[t], TITLE[t] + tail, count((e, i) => idx.things[t].get(i) > 9)) })
  const brands = new Set(idx.brands.map(b => stems(b).join(' ')))
  if (!Q.who && Q.max == null && Q.min == null) for (const l of suggestIn(idx, typed + ' ', 24)) { const x = stems(l).filter(y => !stems(q).includes(y)); if (/ under \d/.test(l) || / for /.test(l) || (x.length > 1 && !brands.has(x.join(' ')))) continue; const r = searchIn(idx, l); if (!r.loose) add(l, l, r.length) }
  if (!Q.who) for (const [k, t] of [['m', 'men'], ['w', 'women'], ['k', 'kids']]) add('For ' + t, `${typed} for ${t}`, count(e => e.who.has(k)))
  if (!Q.parts.some(u => u.col)) idx.colours.forEach((s, c) => add(COLOURS[c][0], `${COLOURS[c][0]} ${typed}`, count((e, i) => s.has(i) && WEAR.test(e.look.g))))
  return [...out.values()].sort((a, b) => b.n - a.n).slice(0, n).map(x => ({ ...x, t: x.t[0].toUpperCase() + x.t.slice(1) }))
}
