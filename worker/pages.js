// =====================================================================
// Everymarkt · what Google, WhatsApp and Facebook read, before the store itself has started.
//
//   headOf()     title, text, picture and address of a page, as HTML (also used by vite.config.js for the fixed pages)
//   servePage()  /p/… /c/… /shop/… : the store's own page with the title, the photo and the price of that product, category or shop
//   sitemap()    /sitemap.xml : the list of all pages for Google, made from the products that are live now
//
// The database is only read, with the same public key that is in the store. When it does not answer in time, the customer
// gets the normal page: nothing here can stop the store from opening.
// Names and texts come from sellers, so everything goes through esc() or json() before it is written into the page.
// =====================================================================
import { DEPS, FIXED, HOME, NAME, SITE, catBySlug, catPage, depPage, prodPage, prodPath, shopPage, shopSlug } from '../src/lib/pages.js'
import { lookOf } from '../src/lib/looks.js'

const MAIL = 'everymarkt.shop@gmail.com', CARD = { src: SITE + '/share.jpg', w: 1200, h: 630 }, WAIT = 1800
export const esc = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const json = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/\u2028|\u2029/g, ' ')
const web = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : '' } catch { return '' } }
const taka = n => '৳' + Math.round(+n || 0).toLocaleString('en-IN')

// ---------------- facts for Google (schema.org) ----------------
const STORE = { '@type': 'OnlineStore', '@id': SITE + '/#store', name: NAME, url: SITE + '/', logo: SITE + '/icon-512.png', image: CARD.src, description: HOME.desc, email: MAIL, areaServed: 'BD', contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: MAIL, areaServed: 'BD', availableLanguage: ['Bengali', 'English'] } }
export const homeFacts = () => ({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', '@id': SITE + '/#site', name: NAME, alternateName: ['EveryMarkt', 'Every Markt', 'everymarkt.com'], url: SITE + '/', publisher: { '@id': SITE + '/#store' } }, STORE] })
const crumbs = (...l) => ({ '@type': 'BreadcrumbList', itemListElement: [[NAME, '/'], ...l].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })) })
export const pageFacts = m => ({ '@context': 'https://schema.org', '@graph': [crumbs([m.name, m.path])] })
export function prodFacts(p, m, { cat, shop } = {}) {
  const pics = [...new Set([p.image_url, ...(Array.isArray(p.images) ? p.images : [])].map(web).filter(Boolean))].slice(0, 6), out = p.stock != null && p.stock !== '' && +p.stock <= 0
  const sale = +p.old_price > +p.price && p.deal_ends_at && new Date(p.deal_ends_at) > new Date()
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Product', name: m.name, url: SITE + m.path, description: m.desc, ...(pics.length ? { image: pics } : {}), ...(p.brand ? { brand: { '@type': 'Brand', name: String(p.brand).slice(0, 80) } } : {}),
      offers: { '@type': 'Offer', url: SITE + m.path, priceCurrency: 'BDT', price: (+p.price).toFixed(2), itemCondition: 'https://schema.org/NewCondition', availability: 'https://schema.org/' + (out ? 'OutOfStock' : 'InStock'), ...(sale ? { priceValidUntil: new Date(p.deal_ends_at).toISOString().slice(0, 10) } : {}), seller: { '@type': 'Organization', name: shop?.name || NAME } } },
    crumbs(...(cat ? [[cat.name, cat.path]] : []), [m.name, m.path])] }
}

// ---------------- the head of a page ----------------
// m: { path, title, desc, canon } from src/lib/pages.js · o: { pic: {src,w,h}, facts, type, say (text under a shared link), hide }
export function headOf(m, o = {}) {
  const url = SITE + (m.canon || m.path), pic = o.pic || CARD, t = esc(m.title), d = esc(m.desc)
  return `<title>${t}</title>
  <meta name="description" content="${d}" />${m.path === '/' ? '' : `\n  <link rel="canonical" href="${esc(url)}" />`}${o.hide ? '\n  <meta name="robots" content="noindex" />' : ''}
  <meta property="og:site_name" content="${NAME}" />
  <meta property="og:type" content="${o.type || 'website'}" />
  <meta property="og:title" content="${esc(o.head || m.title)}" />
  <meta property="og:description" content="${esc(o.say || m.desc)}" />
  <meta property="og:url" content="${esc(url)}" />
  <meta property="og:image" content="${esc(pic.src)}" />${pic.w ? `\n  <meta property="og:image:width" content="${pic.w}" />\n  <meta property="og:image:height" content="${pic.h}" />` : ''}
  <meta property="og:locale" content="en_GB" />
  <meta name="twitter:card" content="${pic.w ? 'summary_large_image' : 'summary'}" />${o.facts ? `\n  <script type="application/ld+json">${json(o.facts)}</script>` : ''}`
}
// for a browser or a robot without JavaScript: the same words and the most important links
const LINKS = [['/women'], ['/men'], ['/beauty'], ['/jewellery'], ['/perfume'], ['/bags'], ['/wallets'], ['/shoes'], ['/deals'], ['/categories'], ['/sell'], ['/buyer-policy'], ['/seller-policy'], ['/privacy']].map(([p]) => [p, [...DEPS.map(depPage), ...Object.values(FIXED)].find(x => x.path === p).name])
export const textOf = (m, more = '') => `<noscript><h1>${esc(m.path === '/' ? m.title : m.name)}</h1><p>${esc(m.desc)}</p>${more}<ul>${LINKS.map(([p, n]) => `<li><a href="${p}">${esc(n)}</a></li>`).join('')}</ul></noscript>`
// index.html has two marked places: the head of the page and its text
export const fill = (html, head, text) => html.replace(/<!--page-->[\s\S]*?<!--\/page-->/, () => `<!--page-->${head}<!--/page-->`).replace(/<!--text-->[\s\S]*?<!--\/text-->/, () => `<!--text-->${text}<!--/text-->`)

// ---------------- the database ----------------
const dbOf = html => { const m = html.match(/<meta name="em-db" content="([^"|]+)\|([^"]+)"/); return m && { u: m[1], k: m[2] } }
async function ask(db, q, keep = 300) {
  const r = await fetch(`${db.u}/rest/v1/${q}${q.includes('?') ? '&' : '?'}apikey=${encodeURIComponent(db.k)}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(WAIT), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': keep, '300-599': 0 } } })
  if (!r.ok) throw new Error('db ' + r.status)
  const d = await r.json(); if (!Array.isArray(d)) throw new Error('db'); return d
}
// products: only the columns that are needed; when one of them was renamed (error 400), all of them. No answer at all is not asked twice.
const rows = (db, cols, rest, keep) => ask(db, `products?select=${cols}&${rest}`, keep).catch(e => (e.message === 'db 400' ? ask(db, `products?select=*&${rest}`, keep) : Promise.reject(e)))
const COLS = 'id,name,description,brand,price,old_price,deal_ends_at,stock,is_active,photo_status,image_url,images,category_id,shop_id', LIVE = 'or=(is_active.is.null,is_active.eq.true)'
const onSale = p => p.is_active !== false && !(p.shop_id && !p.image_url && (p.photo_status === 'pending' || p.photo_status === 'rejected')) // the same rule as in src/api.js
const cats = db => ask(db, 'categories?select=*&order=created_at.asc', 600), shops = db => ask(db, 'rpc/public_shops', 600), open = db => ask(db, 'rpc/pk_live_shops', 600).then(l => new Set(l.map(String)), () => null)

// → { m, o, text } for headOf and textOf. hide: there is nothing (left) to show on this page
async function lookUp(db, r) {
  if (r.k === 'p') {
    const [[p], c, s, on] = await Promise.all([rows(db, COLS, `id=in.(${r.id})`), cats(db).catch(() => []), shops(db).catch(() => []), open(db)])
    if (!p || !onSale(p) || (p.shop_id && on && !on.has(String(p.shop_id)))) return { m: { path: '/p/' + r.id, title: 'Product not found | ' + NAME, name: 'Product not found', desc: 'This product is no longer available. ' + HOME.desc }, o: { hide: true } }
    const m = prodPage(p), cat = c.find(x => String(x.id) === String(p.category_id)), shop = s.find(x => String(x.id) === String(p.shop_id)), pic = web(p.image_url || p.images?.[0])
    const cp = cat && catPage(cat, c), price = taka(p.price) + (+p.old_price > +p.price && p.deal_ends_at && new Date(p.deal_ends_at) > new Date() ? ` instead of ${taka(p.old_price)}` : '')
    return { m, o: { type: 'website', head: `${m.name} · ${taka(p.price)}`, say: `${price}${shop ? ' at ' + shop.name : ''} on Everymarkt. Pay cash on delivery, check first.`, pic: pic ? { src: pic } : undefined, facts: +p.price > 0 ? prodFacts(p, m, { cat: cp && { name: cp.name, path: cp.canon || cp.path }, shop }) : pageFacts(m) }, text: `<p>${esc(price)}</p>${pic ? `<img src="${esc(pic)}" alt="${esc(m.name)}" width="480">` : ''}<p>${esc(String(p.description || '').slice(0, 1200))}</p>` }
  }
  const isCat = r.k === 'c', list = isCat ? await cats(db) : await shops(db), x = isCat ? catBySlug(list, r.slug) : list.find(s => shopSlug(s) === r.slug || String(s.id) === r.slug)
  if (!x) return { m: { ...HOME, path: '/' + r.k + '/' + encodeURIComponent(r.slug) }, o: { hide: true } }
  const l = (await rows(db, 'id,name,price,is_active,photo_status,image_url,shop_id', `${isCat ? 'category_id' : 'shop_id'}=eq.${encodeURIComponent(x.id)}&${LIVE}&order=created_at.desc&limit=24`)).filter(onSale)
  const m = isCat ? catPage(x, list) : shopPage(x), pic = web(isCat ? l.find(p => p.image_url)?.image_url : x.logo_url || l.find(p => p.image_url)?.image_url)
  return { m, o: { pic: pic ? { src: pic } : undefined, facts: pageFacts({ ...m, path: m.canon || m.path }), hide: !l.length }, text: `<ul>${l.map(p => `<li><a href="${esc(prodPath(p))}">${esc(p.name)}</a> ${esc(taka(p.price))}</li>`).join('')}</ul>` }
}

const plainPage = (req, env) => env.ASSETS.fetch(new Request(new URL('/', req.url), { headers: { accept: 'text/html' } })) // the store itself, exactly as Cloudflare serves it on "/"
export async function servePage(req, env, route) {
  const r = await plainPage(req, env); if (r.status !== 200) return r
  const html = await r.text(), h = new Headers(r.headers)
  for (const k of ['etag', 'content-length', 'content-encoding', 'last-modified', 'cf-cache-status']) h.delete(k)
  h.set('cache-control', 'public, max-age=0, must-revalidate')
  const link = h.get('link'); if (link) h.set('link', link.split(/,\s*(?=<)/).filter(x => !x.includes('site_settings')).join(', ')) // the banner is only on the home page
  let out = html
  try { const db = dbOf(html), x = db && await lookUp(db, route); if (x) { out = fill(html, headOf(x.m, x.o), textOf(x.m, x.text)); if (x.o.hide) h.set('x-robots-tag', 'noindex') } } catch { /* the database is slow or away: the normal page */ }
  return new Response(req.method === 'HEAD' ? null : out, { headers: h })
}

// ---------------- the list of all pages ----------------
const xml = l => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${l.map(([p]) => `<url><loc>${esc(SITE + p)}</loc></url>`).join('\n')}\n</urlset>\n`
export async function sitemap(req, env) {
  const send = (l, keep) => new Response(req.method === 'HEAD' ? null : xml(l), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=' + keep, 'x-content-type-options': 'nosniff' } })
  // made at most once an hour: Google and other robots get the same list until then
  const box = typeof caches === 'undefined' ? null : caches.default, key = new Request(SITE + '/sitemap.xml'), had = await box?.match(key).catch(() => null); if (had) return req.method === 'HEAD' ? new Response(null, had) : had
  const own = ['/', ...Object.values(FIXED).map(x => x.path)].filter(p => p !== '/deals').map(p => [p])
  try {
    const db = dbOf(await (await plainPage(req, env)).text()), on = open(db), [c, s] = await Promise.all([cats(db), shops(db)]), live = await on, prods = []
    for (let at = 0; at < 20000; at += 1000) { const d = await rows(db, 'id,name,is_active,photo_status,image_url,category_id,shop_id,attrs', `${LIVE}&order=created_at.desc,id.asc&offset=${at}&limit=1000`, 600); prods.push(...d.filter(p => onSale(p) && (!p.shop_id || !live || live.has(String(p.shop_id))))); if (d.length < 1000) break }
    const nCat = new Map(), nShop = new Map(), nDep = new Map(), add = (m, k) => k && m.set(String(k), (m.get(String(k)) || 0) + 1)
    for (const p of prods) { add(nCat, p.category_id); add(nShop, p.shop_id) }
    for (const p of prods.slice(0, 600)) { const x = lookOf(p); add(nDep, x.g); if (x.s) { if (x.w) add(nDep, 'w'); if (x.m) add(nDep, 'm') } }
    const all = send([...own, ['/deals'], ...DEPS.filter(k => nDep.get(k) > 1).map(k => [depPage(k).path]),
      ...c.filter(x => nCat.get(String(x.id))).map(x => catPage(x, c)).filter(x => !x.canon).map(x => [x.path]), ...s.filter(x => nShop.get(String(x.id))).map(x => [shopPage(x).path]),
      ...prods.map(p => [prodPath(p)])], 3600)
    if (box && req.method === 'GET') await box.put(key, all.clone()).catch(() => {})
    return all
  } catch { return send([...own, ...['w', 'm', 'beauty'].map(k => [depPage(k).path])], 60) } // the database does not answer: the fixed pages, and soon again
}
