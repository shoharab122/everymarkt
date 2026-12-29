// Everymarkt · the small round buttons above the products of a category ("Best seller", "Leather wallet").
// Sellers type these words themselves: "New", "new", or a whole list with commas in one box. Here they become clean words.
const key = s => s.toLowerCase().replace(/\s+/g, ' ').trim()
const nice = s => { const t = s.replace(/\s+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1) }
const words = k => k.split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w && w !== 'for' && w !== 'the' && w !== 'and')
const caps = s => (s.match(/\p{Lu}/gu) || []).length

const seen = new WeakMap()
// the words of one product: "Leather wallet, Wallet for men" → ["Leather wallet", "Wallet for men"]
export function tagsOf(p) {
  if (!p?.tag) return []
  const old = seen.get(p); if (old && old[0] === p.tag) return old[1]
  const m = new Map(); for (const x of String(p.tag).split(/[,;|\n،]+/)) { const t = nice(x.replace(/^[\s#•-]+|[\s.]+$/g, '')); if (t && !m.has(key(t))) m.set(key(t), t) }
  const l = [...m.values()]; seen.set(p, [p.tag, l]); return l
}

const WHO = /\b(?:wo)?m[ea]n(?:'?s|’s)?\b|\bladies\b|\bgents?\b|\bfemale\b|\bmale\b/i
// the buttons for this list: words that two or more products share, the most used first, never two buttons with (nearly) the same products
// → [{ t: 'Leather wallet', ids: Set }]      noWho: the page is already "For men" or "For women"
export function tagChips(list, { max = 8, noWho = false } = {}) {
  const m = new Map(), own = []
  for (const p of list) for (const t of tagsOf(p)) {
    const k = key(t); if (noWho && WHO.test(k)) continue
    const x = m.get(k) || { k, forms: new Map(), w: words(k) }; x.forms.set(t, (x.forms.get(t) || 0) + 1); m.set(k, x)
  }
  if (!m.size) return own
  const has = list.filter(p => p?.tag).map(p => [p.id, tagsOf(p).map(t => new Set(words(key(t))))])
  const all = [...m.values()].filter(x => x.w.length).map(x => ({
    t: [...x.forms].sort((a, b) => b[1] - a[1] || caps(a[0]) - caps(b[0]))[0][0],
    ids: new Set(has.filter(([, l]) => l.some(s => x.w.every(w => s.has(w)))).map(r => r[0])),
  })).filter(x => x.ids.size > 1 && x.ids.size < list.length && x.t.length <= 26).sort((a, b) => b.ids.size - a.ids.size || b.t.length - a.t.length || (a.t < b.t ? -1 : 1))
  for (const x of all) {
    if (own.length >= max) break
    if (!own.some(y => { let n = 0; for (const i of x.ids) if (y.ids.has(i)) n++; return n / (x.ids.size + y.ids.size - n) >= 0.8 })) own.push(x)
  }
  return own
}
