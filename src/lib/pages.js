// =====================================================================
// Everymarkt · the address, the title and the short text of every public page.
//
//   /                      home                 /sell                  become a seller
//   /women  /men/shoes …   departments          /c/skin-care           a category
//   /shop/kinbo-ekhaney    a shop               /p/long-wallet/<id>    a product
//   /brand/cosrx           a brand              /deals  /categories  /buyer-policy  /seller-policy
//
// One list for the store (src/App.jsx), for the build (vite.config.js) and for the server part (worker/pages.js),
// so what Google reads and what a customer sees is always the same. Change a title here and it changes everywhere.
// Only plain text and addresses in here: no screen, no database.
// =====================================================================
export const SITE = 'https://everymarkt.com', NAME = 'Everymarkt'
const COD = 'Cash on delivery, and you check the product first.'

export const HOME = { path: '/', title: 'Everymarkt: Fashion, Beauty & Gifts Online in Bangladesh', name: NAME, desc: 'Shop fashion, beauty, jewellery, bags and gifts from trusted local shops in Bangladesh. ' + COD }

// key in src/lib/looks.js (w and m: for women, for men) → [address, name, text for Google]
const DEP = {
  w: ['women', 'Women’s Fashion', 'Shop women’s fashion online in Bangladesh at Everymarkt: bags, wallets, sandals, heels and jewellery. ' + COD],
  m: ['men', 'Men’s Fashion', 'Shop men’s fashion online in Bangladesh at Everymarkt: wallets, sneakers, boots and shirts. ' + COD],
  beauty: ['beauty', 'Beauty & Skin Care', 'Shop skin care, make-up and hair care online in Bangladesh at Everymarkt: face masks, serums, shampoo and more. ' + COD],
  jewellery: ['jewellery', 'Jewellery', 'Shop jewellery online in Bangladesh at Everymarkt: earrings, necklaces, bracelets and rings for every budget. ' + COD],
  perfume: ['perfume', 'Perfume', 'Shop perfume and body mist online in Bangladesh at Everymarkt. Find your scent from trusted local shops. ' + COD],
  bag: ['bags', 'Bags', 'Shop handbags, tote bags and mini bags online in Bangladesh at Everymarkt. ' + COD],
  wallet: ['wallets', 'Wallets', 'Shop wallets and card holders online in Bangladesh at Everymarkt: bifold, long and magnetic wallets. ' + COD],
  shoes: ['shoes', 'Shoes', 'Shop shoes online in Bangladesh at Everymarkt: sneakers, boots, sandals and heels. ' + COD],
  clothing: ['clothing', 'Clothing', 'Shop clothing online in Bangladesh at Everymarkt: shirts and new looks from trusted local shops. ' + COD],
  food: ['groceries', 'Groceries', 'Shop groceries and natural foods online in Bangladesh at Everymarkt. ' + COD],
  baby: ['baby-toys', 'Baby & Toys', 'Shop baby products and toys online in Bangladesh at Everymarkt. ' + COD],
  kids: ['kids-clothing', 'Kids’ Clothing', 'Shop clothing for children online in Bangladesh at Everymarkt. ' + COD],
  saree: ['sarees', 'Sarees & Fabric', 'Shop sarees and fabric online in Bangladesh at Everymarkt. ' + COD],
  watches: ['watches', 'Watches', 'Shop watches online in Bangladesh at Everymarkt. ' + COD],
  phones: ['phones', 'Phones & Tablets', 'Shop phones and tablets online in Bangladesh at Everymarkt. ' + COD],
  phonesacc: ['phone-accessories', 'Phone Accessories', 'Shop phone accessories online in Bangladesh at Everymarkt. ' + COD],
  computers: ['computers', 'Computers', 'Shop computers and accessories online in Bangladesh at Everymarkt. ' + COD],
  appliances: ['electronics', 'Electronics', 'Shop electronics online in Bangladesh at Everymarkt. ' + COD],
  health: ['health', 'Health', 'Shop health products online in Bangladesh at Everymarkt. ' + COD],
  bedding: ['bedding', 'Bedding', 'Shop bedding online in Bangladesh at Everymarkt. ' + COD],
  furniture: ['furniture', 'Furniture', 'Shop furniture online in Bangladesh at Everymarkt. ' + COD],
  home: ['home-kitchen', 'Home & Kitchen', 'Shop home and kitchen products online in Bangladesh at Everymarkt. ' + COD],
  books: ['books', 'Books & Stationery', 'Shop books and stationery online in Bangladesh at Everymarkt. ' + COD],
  sports: ['sports', 'Sports & Fitness', 'Shop sports and fitness products online in Bangladesh at Everymarkt. ' + COD],
  auto: ['car-motorbike', 'Car & Motorbike', 'Shop car and motorbike products online in Bangladesh at Everymarkt. ' + COD],
  pets: ['pets', 'Pet Supplies', 'Shop pet supplies online in Bangladesh at Everymarkt. ' + COD],
  tools: ['tools', 'Tools & Garden', 'Shop tools and garden products online in Bangladesh at Everymarkt. ' + COD],
}
const keyOf = Object.fromEntries(Object.entries(DEP).map(([k, v]) => [v[0], k]))
const page = (path, name, desc, more) => ({ path, name, title: name + ' | ' + NAME, desc, ...more })
export const depPage = k => (DEP[k] ? page('/' + DEP[k][0], DEP[k][1], DEP[k][2]) : null)
export const DEPS = Object.keys(DEP)

// pages with a text of their own
export const FIXED = {
  sell: page('/sell', 'Become a Seller', 'Open your shop on Everymarkt in a few simple steps: sign up for free, tell us about your shop, add your products and get paid every week.'),
  deals: page('/deals', 'Flash Deals', 'Today’s deals at Everymarkt: lower prices for a short time on fashion, wallets, bags and more. ' + COD),
  categories: page('/categories', 'All Categories', 'All categories at Everymarkt Bangladesh: fashion, beauty, jewellery, bags, wallets, shoes, gifts and more.'),
  'buyer-policy': page('/buyer-policy', 'Buyer Policy', 'How buying on Everymarkt works: pay cash on delivery, check your product in front of the rider, ask for a change within 1 day.'),
  'seller-policy': page('/seller-policy', 'Seller Policy', 'How selling on Everymarkt works: commission, packing time, weekly payout and returns.'),
  privacy: page('/privacy', 'Privacy Policy', 'What Everymarkt collects, why we need it, who sees it and how you can delete it.'),
  'content-rules': page('/content-rules', 'Content Rules', 'What people may sell and write on Everymarkt, and how to report something.'),
  'delete-account': page('/delete-account', 'Delete My Account', 'How to delete your Everymarkt account and your personal data.'),
}

// ---------------- words in an address ----------------
export const slugify = (s, any) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f’'`´®™©]/g, '').toLowerCase().replace(any ? /[^\p{L}\p{M}\p{N}]+/gu : /[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').normalize('NFC')
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n + 1).replace(/-[^-]*$/, '').slice(0, n))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Names of categories, written neatly for the title: "women Essentials" → Women Essentials, "Toy's" → Toys
const NEAT = { 'toys': 'Toys', 'baby product': 'Baby Products', 'bag wallet and luggages': 'Bags, Wallets & Luggage', 'womens fashion product': 'Women’s Fashion', 'mens fashion product': 'Men’s Fashion', 'kids': 'Kids’ Products', 'kids item': 'Kids’ Products', 'cosmetic': 'Cosmetics', 'gift': 'Gifts', 'watch': 'Watches', 'womens fashion': 'Women’s Fashion', 'mens fashion': 'Men’s Fashion' }
export const neat = n => { const s = String(n ?? '').trim().replace(/\s+/g, ' '); return NEAT[slugify(s, true).replace(/-/g, ' ')] || s.replace(/(^|[\s&,/(-])(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ (And|Or|For|Of|The|With) /g, x => x.toLowerCase()) || 'Category' }
// the same products under another address: Google is told which one is the main page
const MAIN = { 'womens-fashion': 'w', 'mens-fashion': 'm', jewelry: 'jewellery', jewellery: 'jewellery', fragrance: 'perfume', perfume: 'perfume', clothing: 'clothing', shoes: 'shoes', watches: 'watches', wallets: 'wallet', bags: 'bag' }

// the address of every category; two categories with one name both keep an address of their own
const slugs = new WeakMap()
const slugMap = cats => { let m = slugs.get(cats); if (m) return m; m = new Map(); const had = new Set(); for (const c of cats) { let s = slugify(neat(c.name), true) || String(c.id).slice(0, 8); if (had.has(s)) s += '-' + String(c.id).slice(0, 6); had.add(s); m.set(String(c.id), s) } slugs.set(cats, m); return m }
export const catSlug = (c, cats = []) => slugMap(cats).get(String(c.id)) || slugify(neat(c.name), true)
export const catBySlug = (cats, slug) => { const m = slugMap(cats), s = String(slug).toLowerCase(); return cats.find(c => m.get(String(c.id)) === s) || null }

// ---------------- the pages ----------------
export const catPage = (c, cats) => { const slug = catSlug(c, cats), n = neat(c.name); return page('/c/' + slug, n, `Shop ${n.replace(/\p{Lu}(?=\p{Ll})/gu, x => x.toLowerCase())} online in Bangladesh at Everymarkt, from trusted local shops. ${COD}`, MAIN[slug] ? { canon: depPage(MAIN[slug]).path } : null) }
export const shopSlug = s => s.slug || String(s.id)
export const shopPage = s => page('/shop/' + encodeURIComponent(shopSlug(s)), String(s.name || 'Shop').trim(), `Shop everything from ${String(s.name || 'this shop').trim()} on Everymarkt Bangladesh. ${COD}`)
export const prodPath = p => { const s = cut(slugify(p.name), 60); return '/p/' + (s ? s + '/' : '') + p.id }
const plain = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/[*_#•●▪✓✔→\u200b]+/g, ' ').replace(/\s+/g, ' ').trim()
export const prodPage = p => {
  const n = plain(p.name), t = plain(p.description), first = `${n} online in Bangladesh at Everymarkt. `, room = 158 - first.length - 23
  return page(prodPath(p), n, room > 40 && t ? first + (t.length > room ? t.slice(0, room).replace(/\s+\S*$/, '') + '…' : t) + ' Cash on delivery.' : first + COD)
}
const brandPath = k => '/brand/' + encodeURIComponent(k.replace(/ /g, '-'))
const SUB = { cards: 'card-holders', formal: 'formal-shoes', modest: 'borka-abaya', dress: 'dresses' }, SUBK = Object.fromEntries(Object.entries(SUB).map(([k, v]) => [v, k]))
// a page that the store makes itself: { g }, { who, s }, { g, sale } or { b } (see looks.js)
export function lookPage(c) {
  const k = c.look || {}, n = c.name
  if (k.b) return page(brandPath(k.b), n, `Shop ${n} online in Bangladesh at Everymarkt. ${COD}`)
  if (k.sale) return page('/deals/' + (DEP[k.g]?.[0] || ''), n, `${n} at Everymarkt Bangladesh: lower prices for a short time. ${COD}`)
  if (k.who && k.s) return page('/' + DEP[k.who][0] + '/' + (SUB[k.s] || k.s), n, `Shop ${n.toLowerCase()} online in Bangladesh at Everymarkt. ${COD}`)
  return depPage(k.who || k.g) || HOME
}

// ---------------- which page belongs to an address ----------------
// → { k: 'home' | 'p' | 'c' | 'shop' | 'look' | 'deals' | 'cats' | 'pol', … }
export function routeOf(pathname) {
  let a; try { a = decodeURIComponent(pathname).split('/').filter(Boolean) } catch { return { k: 'home', bad: 1 } }
  const [x, y] = a, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k); if (!x) return { k: 'home' }
  if (x === 'p') { const id = a[a.length - 1]; if (UUID.test(id)) return { k: 'p', id: id.toLowerCase(), name: a.length > 2 ? y.replace(/-/g, ' ') : '' } }
  else if (x === 'c' && y) return { k: 'c', slug: y.toLowerCase() }
  else if (x === 'shop' && y) return { k: 'shop', slug: y }
  else if (x === 'brand' && y) return { k: 'look', look: { b: y.toLowerCase().replace(/-/g, ' ') } }
  else if (x === 'deals') return own(keyOf, y) && DEP[keyOf[y]] ? { k: 'look', look: { g: keyOf[y], sale: 1 } } : { k: 'deals' }
  else if (x === 'categories') return { k: 'cats' }
  else if (x === 'buyer-policy' || x === 'seller-policy') return { k: 'pol', who: x.slice(0, -7) }
  else if (own(keyOf, x)) { const g = keyOf[x]; return { k: 'look', look: g === 'w' || g === 'm' ? { who: g, ...(y ? { s: own(SUBK, y) ? SUBK[y] : y } : {}) } : { g } } }
  return { k: 'home', bad: 1 }
}
// where a card on the home page leads to (see looks.js); '' when that page has no address of its own
export const pathTo = to => (to.c ? lookPage(to.c).path : to.p ? prodPath(to.p) : to.cats ? '/categories' : to.deal ? '/deals' : '')
