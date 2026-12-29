// =====================================================================
// Everymarkt · the big picture cards on the home page: which cards there are, and what is on them.
//
//   · Nothing to fill in: the cards are made from the products that are live right now.
//     A new shop with ten phones gets a "Phones" card by itself; a card without products disappears.
//   · It looks at what a product IS (wallet, sneakers, tea …), not at the category the seller chose,
//     so hiking boots that were filed under "Gift" still stand between the shoes.
//   · Everything that is written on a card is true: "From ৳600" is the lowest price of that group,
//     "Up to 40% off" the biggest discount that is live at this moment.
// No screen here: only the thinking part. The cards themselves are in LookCards.jsx.
// =====================================================================
import { kindOf } from './mix.js'

// key: [name of the page, title on the big card, colours for photos with a white background (dark → light), title on a card with four pictures]
const G = {
  wallet: ['Wallets', 'Wallets for every pocket', '#7a2c12', '#fbe3d3', 'Pick your wallet'],
  shoes: ['Shoes', 'Step into new shoes', '#0b57a8', '#d8ebff', 'Step out in style'],
  bag: ['Bags', 'Bags for every day', '#7b3f12', '#fbead6', 'Find your next bag'],
  clothing: ['Clothing', 'Fresh looks to wear', '#4b2fae', '#e6dffe', 'Update your wardrobe'],
  kids: ['Kids’ clothing', 'Little looks for kids', '#a3421a', '#ffe6d3', 'Cute looks for kids'],
  saree: ['Sarees & fabric', 'Sarees worth wearing', '#94174f', '#fddcec', 'Drape something new'],
  watches: ['Watches', 'Watches, right on time', '#27364a', '#dfe7f1', 'A watch for every day'],
  jewellery: ['Jewellery', 'Jewellery that shines', '#7a4a00', '#fdeccb', 'Add a little sparkle'],
  phones: ['Phones & tablets', 'New phones & tablets', '#17408b', '#dbe8ff', 'Upgrade your phone'],
  phonesacc: ['Phone accessories', 'Extras for your phone', '#0d5c7d', '#d5effa', 'Power up your phone'],
  computers: ['Computers', 'Tech for work and play', '#26415e', '#dbe8f5', 'Set up your desk'],
  appliances: ['Electronics', 'Smart helpers at home', '#1f4a7c', '#dbeafa', 'Handy electronics'],
  beauty: ['Beauty & care', 'Beauty & daily care', '#a8145f', '#fddcec', 'Your care routine'],
  perfume: ['Perfume', 'Find your scent', '#6a2a8c', '#f1ddfb', 'Pick your perfume'],
  health: ['Health', 'Feel good every day', '#0b6650', '#d3f3e8', 'Look after yourself'],
  baby: ['Baby & toys', 'For your little ones', '#1a6184', '#d6f0fb', 'Play and learn'],
  food: ['Groceries', 'Good things for your kitchen', '#14663a', '#d9f3df', 'Stock your kitchen'],
  bedding: ['Bedding', 'Sleep well tonight', '#3a4a96', '#e0e6fd', 'Cosy up your bed'],
  furniture: ['Furniture', 'Make room for comfort', '#6b4421', '#f6e8d6', 'New for your room'],
  home: ['Home & kitchen', 'Make your home shine', '#0f5e66', '#d5f1f3', 'Refresh your home'],
  books: ['Books & stationery', 'Read, write, learn', '#74351b', '#f9e5d8', 'Your next read'],
  sports: ['Sports & fitness', 'Get up and move', '#1b6420', '#dff5dc', 'Train your way'],
  auto: ['Car & motorbike', 'Ready for the road', '#37424d', '#e2e8ee', 'Care for your ride'],
  pets: ['Pet supplies', 'For your best friend', '#8a4308', '#ffe9d0', 'Treat your pet'],
  tools: ['Tools & garden', 'Fix it, grow it', '#355a12', '#e8f4d6', 'Ready for repairs'],
}
const SAME = { bags: 'bag', makeup: 'beauty', hygiene: 'beauty', kidswear: 'kids', kids: 'kids', lingerie: 'clothing' }
const DEAL = ['#c23c07', '#ffe0cf'], NONE = { tall: [], rows: [] }

// sellers sometimes leave the type that came with the category (a body wash as "jewellery", tea as "sports"): then the words decide
const CARE = /body ?wash|face ?wash|cleanser|\bsoap\b|shampoo|conditioner|lotion|\bserum\b|sunscreen|moisturi|lipstick|lip ?(?:gloss|balm)|foundation|mascara|eyeliner|make-?up|hair ?oil|ফেসওয়াশ|ফেসওয়াশ|সাবান|শ্যাম্পু|লোশন/i
const LOOSE = new Set(['', 'other', 'sports', 'jewellery', 'health', 'home'])
const answer = (p, k) => { const d = p?.attrs?.d; if (!Array.isArray(d)) return ''; const r = d.find(x => x && x[0] === k); return r ? String(r[1] || '') : '' }

// tiles inside "For men" and "For women": the first line that fits wins
const SUBS = {
  wallet: [['cards', 'Card holders', /card ?holder/i], ['wallets', 'Wallets', /./]],
  shoes: [['boots', 'Boots', /\bboots?\b/i], ['sandals', 'Sandals', /sandal|slide|slipper|flip|স্যান্ডেল/i], ['heels', 'Heels', /heel|pump/i], ['sneakers', 'Sneakers', /sneaker|trainer|keds|running/i], ['loafers', 'Loafers', /loafer/i], ['formal', 'Formal shoes', /formal|oxford|derby/i], ['shoes', 'Shoes', /./]],
  bag: [['backpacks', 'Backpacks', /back ?pack|laptop/i], ['totes', 'Tote bags', /\btote\b/i], ['luggage', 'Luggage', /luggage|suitcase|trolley|travel/i], ['handbags', 'Handbags', /hand ?bag|satchel|shoulder|cross ?body|clutch|purse/i], ['bags', 'Bags', /./]],
  clothing: [['tshirts', 'T-shirts', /t-?shirt/i], ['polos', 'Polo shirts', /\bpolo\b/i], ['shirts', 'Shirts', /\bshirts?\b|শার্ট/i], ['panjabi', 'Panjabi', /panjabi|punjabi|পাঞ্জাবি/i], ['kurti', 'Kurtis', /kurti|kameez|three ?piece|থ্রি/i], ['dress', 'Dresses', /dress|gown|frock/i], ['modest', 'Borka & abaya', /borka|burqa|abaya|hijab/i], ['jackets', 'Jackets & hoodies', /jacket|hoodie|sweater/i], ['pants', 'Jeans & pants', /jean|trouser|pant|shorts/i], ['clothes', 'Clothes', /./]],
  saree: [['sarees', 'Sarees', /./]], watches: [['watches', 'Watches', /./]], jewellery: [['jewellery', 'Jewellery', /./]], perfume: [['perfume', 'Perfume', /./]],
}

// what a product is; remembered per product, so a live price change does not work it all out again
const seen = new WeakMap()
export function lookOf(p) {
  let x = seen.get(p); if (x) return x
  const type = String(p?.attrs?.type || ''), what = answer(p, 'Product'), text = what + ' ' + (p?.name || '')
  let g = kindOf(p); if (g === 'top' || g === 'clothing') g = type === 'kidswear' || type === 'kids' ? 'kids' : 'clothing'
  if (LOOSE.has(type) && CARE.test(text)) g = 'beauty'
  g = SAME[g] || g; if (!G[g]) g = ''
  const who = answer(p, 'For').toLowerCase(), w = /women|ladies/.test(who), m = /\bmen\b/.test(who), u = /unisex/.test(who)
  const s = (SUBS[g] || []).find(r => r[2].test(what || p?.name || '')) || (SUBS[g] || []).find(r => r[2].test(text))
  x = { g, s: s ? s[0] : '', l: s ? s[1] : '', m: m || u, w: w || u, u }
  if (p && typeof p === 'object') seen.set(p, x)
  return x
}
// the name of a group, for the cards of the shops: 'shoes' → Shoes
export const nameOfLook = g => G[g]?.[0] || ''
// a page of the store by its address, the same as the cards make them: { g: 'shoes' } → { id, name, look }, or null when there is no such page
export const pageOfLook = k => {
  if (k.who) { const s = k.s && Object.values(SUBS).flat().find(r => r[0] === k.s); return k.s && !s ? null : page(k.who + (k.s || ''), (s ? s[1] + ' for ' : 'For ') + (k.who === 'm' ? 'men' : 'women'), k) }
  return G[k.g] ? page((k.sale ? 'sale' : '') + k.g, G[k.g][0] + (k.sale ? ' on sale' : ''), k) : null
}
// look: { g: 'shoes', who: 'm' | 'w', s: 'boots' }: does this product belong on that page?
export const inLook = (p, k) => { const x = lookOf(p); return (!k.g || x.g === k.g) && (!k.who || (x[k.who] && !!x.s)) && (!k.s || x.s === k.s) }

const pic = p => p.image_url || (Array.isArray(p.images) ? p.images.find(Boolean) : null) || ''
const low = l => l.reduce((a, p) => Math.min(a, +p.price || Infinity), Infinity)
const page = (id, name, look) => ({ id: '~' + id, name, look })

// order: the store's mix (a new one on every visit), so the cards show other products every time
// → { tall: [{ id, title, from | sub, pic, tint, to }], rows: [[{ id, title, tiles: [{ id, label, from | price | note, pic, to }], to }, … four] …] }
// to: { c: page } a page with these products · { p: product } · { cats: 1 } · { deal: 1 } · { max: 500 } · { fresh: 1 }
export function looks(order, { isOut = () => false, isDeal = () => false, off = () => 0 } = {}) {
  const good = [], by = new Map()
  for (const p of order) {
    if (p.is_active === false || isOut(p) || !(+p.price > 0)) continue
    const x = lookOf(p), src = pic(p); if (!src) continue
    good.push(p); if (x.g) { const a = by.get(x.g); a ? a.push(p) : by.set(x.g, [p]) }
  }
  if (good.length < 6) return NONE // a store that has just opened: the list of products is enough
  const groups = [...by].filter(([, l]) => l.length > 1).sort((a, b) => b[1].length - a[1].length)
  // photos: first the ones that are not in this row yet, then the ones that were shown least
  const used = new Map(), at = new Map(); let row = 0
  const seenBy = p => (used.get(p.id) || 0) + (at.get(p.id) === row ? 100 : 0), least = l => [...l].sort((a, b) => seenBy(a) - seenBy(b))
  const mark = r => { r.forEach(p => { used.set(p.id, (used.get(p.id) || 0) + 1); at.set(p.id, row) }); return r }, first = (l, n = 1) => mark(least(l).slice(0, n))

  // 1. big cards: one per kind of product, and the best live discount as the third card
  const tall = groups.slice(0, 9).map(([g, l]) => ({ id: g, title: G[g][1], from: low(l), pic: pic(first(l)[0]), tint: G[g].slice(2, 4), to: { c: page(g, G[g][0], { g }) } }))
  const deals = good.filter(isDeal), best = deals.reduce((a, p) => Math.max(a, off(p)), 0)
  if (deals.length > 1 && best >= 5) tall.splice(Math.min(2, tall.length), 0, { id: 'deal', title: `Up to ${best}% off`, sub: 'Flash deals, for a short time', pic: pic(first([...deals].sort((a, b) => off(b) - off(a)).slice(0, 4))[0]), tint: DEAL, to: { deal: 1 } })

  // 2. white cards with four pictures, in rows of four. First which cards there are, then row by row the photos.
  const pool = {}, tileP = p => ({ id: String(p.id), label: p.name, price: +p.price, pic: pic(p), to: { p } })
  const put = (id, title, to, fill) => { pool[id] = { id, title, to, fill } }, tile = (id, label, l, to, more) => ({ id, label, pic: pic(first(l)[0]), to: l.length === 1 ? { p: l[0] } : to, ...more })
  // what this store has: the biggest kinds of products (the arrow opens all categories)
  if (groups.length > 2) put('cats', 'Shop by category', { cats: 1 }, () => groups.slice(0, 4).map(([g, l]) => tile(g, G[g][0], l, { c: page(g, G[g][0], { g }) }, { note: l.length + ' products' })))
  const who = (k, title) => {
    const m = new Map(); for (const p of good) { const x = lookOf(p); if (x[k] && x.s) { const a = m.get(x.s); a ? a.push(p) : m.set(x.s, [p]) } }
    const w = l => l.reduce((a, p) => a + (lookOf(p).u ? 1 : 2), 0), l = [...m].sort((a, b) => w(b[1]) - w(a[1])).slice(0, 4) // really for men or for women comes before "for everybody"
    if (l.length > 2) put(k, title, { c: page(k, title, { who: k }) }, () => l.map(([s, a]) => tile(s, lookOf(a[0]).l, a, { c: page(k + s, lookOf(a[0]).l + (k === 'm' ? ' for men' : ' for women'), { who: k, s }) }, { from: low(a) })))
  }
  who('w', 'For women'); who('m', 'For men')
  // live deals per kind, the biggest discount first; "All deals" fills an empty place
  const top = l => l.reduce((a, p) => Math.max(a, off(p)), 0), sale = groups.map(([g]) => [g, deals.filter(p => lookOf(p).g === g)]).filter(x => x[1].length).sort((a, b) => top(b[1]) - top(a[1])).slice(0, 4)
  if (deals.length > 3 && sale.length > 2) put('sale', 'Deals by category', { deal: 1 }, () => {
    const a = sale.map(([g, d]) => tile(g, G[g][0], d, { c: page('sale' + g, G[g][0] + ' on sale', { g, sale: 1 }) }, { note: d.length > 1 ? 'Up to ' + top(d) + '% off' : off(d[0]) + '% off' }))
    if (a.length === 3) a.push(tile('all', 'All deals', deals, { deal: 1 }, { note: 'Up to ' + best + '% off' })); return a
  })
  const max = [200, 300, 500, 1000, 2000, 5000].find(t => { const n = good.filter(p => +p.price < t).length; return n >= 4 && n < good.length * .75 })
  if (max) put('low', `Under ৳${max.toLocaleString('en-IN')}`, { max: max - 1 }, () => first(good.filter(p => +p.price < max), 4).map(tileP))
  put('fresh', 'Just arrived', { fresh: 1 }, () => { // of the newest sixteen, as different as possible
    const l = least([...good].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)).slice(0, 16)), r = [], have = new Map()
    for (let n = 1; r.length < 4 && n < 5; n++) for (const p of l) { const g = lookOf(p).g + lookOf(p).s; if (r.length < 4 && !r.includes(p) && (have.get(g) || 0) < n) { r.push(p); have.set(g, (have.get(g) || 0) + 1) } }
    return mark(r).map(tileP)
  })
  const kinds = groups.filter(([, l]) => l.length > 3).slice(0, 7).map(([g, l]) => { put('g' + g, G[g][4], { c: page(g, G[g][0], { g }) }, () => first(l, 4).map(tileP)); return 'g' + g })
  const list = ['cats', 'w', 'm', 'sale', kinds[0], 'low', kinds[1], 'fresh', ...kinds.slice(2)].map(k => pool[k]).filter(Boolean), rows = []
  // two rows; a third one only when it is full. One card alone never gets a row.
  for (let i = 0; i < 12; i += 4) { const r = list.slice(i, i + 4); if (r.length === 4 || (i < 8 && r.length > 1)) { row++; rows.push(r.map(({ fill, ...c }) => ({ ...c, tiles: fill() }))) } }
  return { tall: tall.length > 1 ? tall : [], rows }
}
