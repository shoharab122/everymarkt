// =====================================================================
// Everymarkt · product mix: the store shows different kinds of products next to each other,
// instead of four shoes and then five wallets because one seller added them one after the other.
//
//   • It looks at what a product IS (wallet, shoes, bag, food …), not only at its category,
//     because sellers sometimes pick the wrong category.
//   • The same kind, the same shop and the same category are kept apart as far as the list allows.
//   • Every kind gets a place near the top. Sold-out products go last.
//   • Every visit gets a new mix. During one visit the order stays the same, so nothing jumps
//     while a customer scrolls, opens a product and comes back, or while stock changes live.
// No screen here: only the thinking part.
// =====================================================================

// Words that tell what a product is. The seller's own "Product" answer is read first, then the name.
const WORDS = [
  ['wallet', /wallet|card ?holder|money ?bag|\bpurse\b|ওয়ালেট|ওয়ালেট|মানিব্যাগ/],
  ['shoes', /\bshoes?\b|sneaker|sandal|slipper|loafer|\bboots\b|\bkeds\b|জুতা|জুতো|স্যান্ডেল|কেডস/],
  ['bag', /\bbags?\b|handbag|backpack|\btote\b|satchel|\bclutch\b|luggage|suitcase|ব্যাগ/],
  ['top', /t-?shirt|\bshirts?\b|\bpolo\b|hoodie|jersey|শার্ট/],
]
// These types are often filled in by the category and then wrong (tea as "sports"), so the name is checked too.
const WEAK = new Set(['other', 'sports', 'jewellery', 'health', '']), FOOD = /\btea\b|\bpowder\b|\bsalt\b|\bhoney\b|\bspices?\b|\bmasala\b|\boats\b|\bdates\b|পাউডার|মধু|লবণ|মসলা/
const hit = t => WORDS.find(w => w[1].test(t))?.[0]
const answer = (p, k) => { const d = p?.attrs?.d; if (!Array.isArray(d)) return ''; const r = d.find(x => x && x[0] === k); return r ? String(r[1] || '').toLowerCase() : '' }

const known = new WeakMap() // the answer per product, because the words are looked up only once
export const kindOf = p => { let k = p && known.get(p); if (k === undefined) { k = findKind(p); if (p) known.set(p, k) } return k }
function findKind(p) {
  const type = String(p?.attrs?.type || ''), name = String(p?.name || '').toLowerCase(), what = answer(p, 'Product')
  if (type === 'bags') return hit(what) === 'wallet' || hit(name) === 'wallet' ? 'wallet' : 'bag'
  if (type === 'shoes') return 'shoes'
  return hit(what) || (WEAK.has(type) && (hit(name) || (FOOD.test(what + ' ' + name) && 'food'))) || (type && type !== 'other' ? type : 'c:' + (p?.category_id ?? ''))
}
// "You may also like" and "Add more to your order": one related product, then another kind of product, and so on.
// near: the most related products first · far: the store's mix · avoid: the kinds the customer is already looking at
export function blend(near, far, avoid, n = 8) {
  const out = [], used = new Set(), a = near.slice(), b = far.filter(p => !avoid.has(kindOf(p))); let last = null, turn = 0
  const take = l => { let i = l.findIndex(p => !used.has(p.id) && kindOf(p) !== last); if (i < 0) return null; return l.splice(i, 1)[0] }
  while (out.length < n) {
    const p = turn++ % 2 ? take(b) || take(a) : take(a) || take(b); if (!p) break // nothing left that differs from the one before it: a shorter list is better than a row of the same
    out.push(p); used.add(p.id); last = kindOf(p)
  }
  if (out.length < 4) for (const p of a) if (out.length < n && !used.has(p.id)) { out.push(p); used.add(p.id) } // a store with only one kind of product
  return out
}
// the last word of "Heel Slide Sandals" or "Himalayan Pink Salt": sneakers and sandals are both shoes, but not the same thing
const wordOf = p => { const t = (answer(p, 'Product') || String(p?.name || '').toLowerCase().split(/ [-–|(]/)[0]).trim().split(/\s+/).pop() || ''; return t.replace(/s$/, '') }

const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const newSeed = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0] } catch { return Math.floor(Math.random() * 4294967296) } }

// distance → how bad it is. On a phone the product 2 places back is the one right above, on a computer it is 3 to 6 back.
const KIND = [0, 130, 60, 28, 18, 10, 60], SHOP = [0, 70, 24, 9, 4], CAT = [0, 9, 4]
const LOOK = 6 // how many products of one kind are compared for each place
const at = (t, d) => t[d] || 0

function spread(items, rand) {
  // one queue per kind, the best first: popular and new products get a small push, the rest is chance
  const now = Date.now(), q = new Map()
  for (const p of items) {
    const x = { p, k: kindOf(p), w: wordOf(p), s: p.shop_id ?? '', c: p.category_id ?? '', v: rand() + Math.min(1, Math.log10(1 + (+p.reviews || 0)) / 3) * 0.8 + (now - Date.parse(p.created_at || 0) < 12096e5 ? 0.2 : 0) + (p.image_url || p.images?.length ? 0 : -2) }
    const a = q.get(x.k); a ? a.push(x) : q.set(x.k, [x])
  }
  const kinds = [...q.keys()]
  for (const k of kinds) q.get(k).sort((a, b) => a.v - b.v) // best last: pop() is quick
  const last = new Map(), lastW = new Map(), out = [], n = items.length
  for (let t = 0; t < n; t++) {
    let best = null, bv = -Infinity
    for (const k of kinds) {
      const a = q.get(k), m = a.length; if (!m) continue
      const gap = last.has(k) ? t - last.get(k) : Infinity, ideal = Math.max(2.6, (n - t) / m) // even steps through the whole list: a big group comes back sooner than a small one
      let v = rand() * 7 + (gap >= ideal ? Math.min(gap / ideal, 3) * 10 : (gap / ideal - 1) * 70) - at(KIND, gap)
      const rest = n - t - m; if (gap > 1 && (m === rest || m === rest + 1)) v += 300 // exactly half of what is left: every second place from here on, or the list ends with a row of the same
      if (v + 1 <= bv) continue
      for (let i = 0; i < Math.min(LOOK, m); i++) {
        const j = m - 1 - i, x = a[j]; let u = v - i * 0.6
        for (let d = 1; d < 5 && d <= t; d++) { const o = out[t - d]; if (o.s && o.s === x.s) u -= at(SHOP, d); if (o.c === x.c) u -= at(CAT, d) }
        if (lastW.get(k) === x.w) u -= 7
        if (u > bv) { bv = u; best = [k, j] }
      }
    }
    const [x] = q.get(best[0]).splice(best[1], 1)
    last.set(x.k, t); lastW.set(x.k, x.w); out.push(x)
  }
  return out.map(x => x.p)
}

// how badly a product fits between its neighbours at place i (for products that arrive during a visit)
const clash = (order, i, x) => { let c = 0; for (let d = 1; d <= 3; d++) for (const o of [order[i - d], order[i + d - 1]]) if (o) { if (kindOf(o) === x.k) c += at(KIND, d); if (o.shop_id && o.shop_id === x.s) c += at(SHOP, d) } return c }

// isOut(p) → true when a product is sold out. seed is only for tests.
export function createMixer(isOut = () => false, seed = newSeed()) {
  const kept = new Map() // place in the store → the order of the ids, for as long as this visit lasts
  const fresh = (key, list) => {
    let h = seed; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
    const r = rng(h), a = [], b = []; for (const p of list) (isOut(p) ? b : a).push(p)
    return b.length ? [...spread(a, r), ...spread(b, r)] : spread(a, r)
  }
  // key: which list this is ("home", "cat:…"). The same key keeps its order; products that are new to it get a good place further down.
  return (key, list) => {
    if (!Array.isArray(list) || list.length < 2) return list || []
    const old = kept.get(key), byId = new Map(list.map(p => [String(p.id), p]))
    let order
    if (old) { order = old.map(id => byId.get(id)).filter(Boolean); const have = new Set(old), add = list.filter(p => !have.has(String(p.id)))
      if (add.length > order.length / 3) order = null // another list altogether: mix again
      else for (const p of add) {
        const x = { k: kindOf(p), s: p.shop_id }, from = Math.min(8, order.length), to = Math.min(order.length, from + 40); let bi = to, bc = Infinity
        for (let i = from; i <= to; i++) { const c = clash(order, i, x); if (c < bc) { bc = c; bi = i } }
        order.splice(bi, 0, p)
      } }
    order ||= fresh(key, [...byId.values()])
    kept.delete(key); kept.set(key, order.map(p => String(p.id))); if (kept.size > 40) kept.delete(kept.keys().next().value)
    return order
  }
}
