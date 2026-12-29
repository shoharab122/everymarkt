// =====================================================================
// Everymarkt · add many products at once: the thinking part (no screen here).
//   photos → products   a file name ("panjabi-1.jpg", "panjabi-2.jpg") or the order of the photos decides what belongs together
//   Excel / list → products   the columns are recognised by their title (English or Bangla) or by what is in them
//   name → details      "Men's leather wallet" already says: for men, wallet, leather
//   what is still missing, and what is sent to the shop
// The rules of one product (description, details, options) stay in catalog.js: a product added here is never different
// from a product added one by one.
// =====================================================================
import { TYPES, LIM, axesFor, cleanValue, combos, guessType, packExtras, startExtras, textsOf, typeOf, usesOptions } from './catalog.js'
import { COLOURS, isColour } from './options.js'
import { linksIn, looksLikePicture, nameOf } from './links.js'

export const MAX_ROWS = 200 // products at a time: more would fill the memory of a small phone with photos
const BN = '০১২৩৪৫৬৭৮৯'
export const enDigits = v => String(v ?? '').replace(/[০-৯]/g, d => BN.indexOf(d))
const tidy = (v, m = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, m).trimEnd()
export const norm = v => String(v ?? '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9\u0980-\u09ff]+/g, ' ').trim()
// "৳ 1,200.00 tk" → "1200". Empty when there is no single clear number in it
export const num = v => {
  const s = enDigits(v).replace(/(৳|bdt|tk\.?|taka|টাকা|\/-|\/=|pcs?\.?|pieces?|টি|\s)/gi, '').replace(/,(?=\d{2,3}(\D|$))/g, '')
  return /^\d+(\.\d+)?$/.test(s) ? String(Math.round(+s * 100) / 100) : ''
}

// ---------------- one line of the table ----------------
let seq = 0
// the id a product gets in the database (older phones have no crypto.randomUUID)
export const uuid = () => crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16))
export const newId = p => p + (++seq) + '-' + Date.now().toString(36)
// ph: photos [{ id, name, file, thumb, url, st }] · x: what ProductFields.jsx edits · want: photo names from the Excel file
// links: picture links from the file, before they become photos · more: links that are left over (used when one of the first does not work)
// size: { l, v } "50 ml" from the file · from: the category name in the file, when Everymarkt has no such category
// b: photos that were divided by their order belong to one batch, so they can be divided again · auto: details filled in from the name
export const newRow = (o = {}) => ({ k: newId('r'), name: '', price: '', stock: '', brand: '', tag: '', cat: '', catText: '', ph: [], want: [], x: startExtras(null, 'other'), auto: {}, st: '', err: '', ...o })
export const isBlank = r => !r.name.trim() && !r.price && !r.stock && !r.brand && !r.ph.length && !r.x.desc.trim() && !usesOptions(r.x)

// ---------------- categories ----------------
export const catById = (cats, id) => cats.find(c => String(c.id) === String(id))
export function findCat(cats, text) {
  const t = norm(text); if (!t) return null
  const same = cats.find(c => norm(c.name) === t); if (same) return same
  const has = cats.filter(c => { const n = norm(c.name); return n.length > 2 && t.length > 2 && (n.includes(t) || t.includes(n)) })
  if (has.length === 1) return has[0]
  const k = guessType(text), l = k === 'other' ? [] : cats.filter(c => guessType(c.name) === k)
  return l.length === 1 ? l[0] : null
}
// two categories can mean the same kind of product ("Accessories" and "jewelry"): this one is the closest
const CLOSEST = { jewellery: /jewel|ornament|গহনা/i, beauty: /skin|beauty|hair/i, makeup: /make ?-?up/i, baby: /toy|kid/i, clothing: /cloth/i }
const WEARS = /\bhair\b|\bclips?\b|\bbelts?\b|\bcaps?\b|sunglass|hijab|scarf|\btie\b/i // hair clips, belts and caps are accessories more than jewellery
const WHO = /^(wom[ae]ns?|mens?|females?|males?|ladies|gents|boys?|girls?)$/, VAGUE = /^(products?|items?|special|others?|more|with|best|new|the|for)$/
const oneOf = (l, k, name) => {
  if (l.length < 2) return l[0] || null
  const one = re => { const m = l.filter(c => re.test(c.name)); return m.length === 1 ? m[0] : null }
  return (k === 'jewellery' && WEARS.test(name) && one(/accessor/i)) || (CLOSEST[k] ? one(CLOSEST[k]) : null)
}
// "Bag, Wallet and Luggages" is three words that count each · "Face wash" is one: a product with only "face" in its name is not a face wash
const partsOf = c => String(c.name).toLowerCase().split(/[,&/+]|\band\b/).map(p => norm(p).split(' ').filter(w => w.length > 2 && !VAGUE.test(w))).filter(p => p.length)
// the category a product name points to, only when it is clear
export function catFromName(cats, name) {
  const t = ' ' + norm(name) + ' '; if (t.length < 5) return null
  const has = w => t.includes(' ' + w + ' ') || t.includes(' ' + w.replace(/s$/, '') + ' ') || t.includes(' ' + w + 's '), hit = who => cats.filter(c => partsOf(c).some(p => p.every(has) && (who || !p.some(w => WHO.test(w)))))
  const word = hit(false); if (word.length === 1) return word[0]
  const k = guessType('', name), l = k === 'other' ? [] : cats.filter(c => guessType(c.name) === k)
  if (l.length && k !== 'clothing') return oneOf(word.length ? word.filter(c => l.includes(c)).concat(l.filter(c => !word.includes(c) && !word.length)) : l, k, name)
  const any = hit(true); return any.length === 1 ? any[0] : oneOf(l, k, name)
}

// ---------------- colours and sizes typed as text ----------------
const CMAP = new Map(COLOURS.map(c => [c.toLowerCase(), c]))
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s)
const sizeAxes = x => x.axes.filter(a => !isColour(a.n))
export const axisOf = (x, kind) => (kind === 'c' ? x.axes.find(a => isColour(a.n)) : sizeAxes(x).find(a => a.v.length) || sizeAxes(x)[0])
export const axisText = (x, kind) => (axisOf(x, kind)?.v || []).join(', ')
export function splitValues(text, kind, type) {
  const groups = typeOf(type).axes.filter(a => isColour(a[0]) === (kind === 'c')).flatMap(a => a[1])
  const known = v => { const l = v.toLowerCase(); for (const g of groups) { const h = g.find(y => y.toLowerCase() === l); if (h) return h } return kind === 'c' ? CMAP.get(l) || cap(v) : v }
  const out = [], put = v => { const c = known(cleanValue(v)); if (c && out.length < LIM.perAxis && !out.some(o => o.toLowerCase() === c.toLowerCase())) out.push(c) }
  enDigits(text).split(/[,،;|\n/]+/).map(s => s.trim()).filter(Boolean).forEach(part => {
    // "M - XXL" or "38 to 42": everything in between, when both ends are in the same ready-made list
    const r = kind === 's' && part.match(/^(.+?)\s*(?:-|–|\bto\b)\s*(.+)$/i)
    if (r) for (const g of groups) { const a = g.findIndex(y => y.toLowerCase() === r[1].toLowerCase()), b = g.findIndex(y => y.toLowerCase() === r[2].toLowerCase()); if (a >= 0 && b > a) return g.slice(a, b + 1).forEach(put) }
    put(part)
  })
  return out
}
// put the values on the option they belong to: "500 g" is a weight, "M" is a size
export function setValues(x, kind, vals) {
  let n
  if (kind === 'c') n = axisOf(x, 'c')?.n || 'Colour'
  else {
    const now = sizeAxes(x).find(a => a.v.length), low = vals.map(v => v.toLowerCase())
    const best = typeOf(x.type).axes.filter(a => !isColour(a[0])).map(a => [a[0], low.filter(v => a[1].flat().some(g => g.toLowerCase() === v)).length]).sort((a, b) => b[1] - a[1])[0]
    n = best?.[1] ? best[0] : now?.n || sizeAxes(x)[0]?.n || 'Size'
    if (now && now.n !== n) x = { ...x, axes: x.axes.map(a => (a.n === now.n ? { ...a, v: [] } : a)) }
  }
  return { ...x, axes: x.axes.some(a => a.n === n) ? x.axes.map(a => (a.n === n ? { ...a, v: vals } : a)) : [...x.axes, { n, v: vals }] }
}
export const setText = (x, kind, text) => setValues(x, kind, splitValues(text, kind, x.type))
export function setType(x, type, picked) {
  if (x.type === type && (!picked || x.picked)) return x
  const c = axisOf(x, 'c')?.v || [], s = sizeAxes(x).filter(a => a.v.length)
  let n = { ...x, type, picked: !!picked || x.picked, axes: axesFor(type, []) }
  if (c.length) n = setValues(n, 'c', c)
  if (s.length === 1) n = setValues(n, 's', s[0].v)
  else if (s.length) n = { ...n, axes: axesFor(type, x.axes) }
  return n
}

// ---------------- details from the name ----------------
// Only what the name really says. Promises (authentic, warranty, new, official) are never filled in: the seller must say those.
const NEVER = /authentic|condition|warranty|official|origin|expiry|care|halal|organic|included|resistan|safe|safety|licen|bsti|dgda/i
const SAME = { women: ['women', 'woman', 'womens', 'ladies', 'lady', 'female'], men: ['men', 'man', 'mens', 'gents', 'gent', 'male'], boys: ['boy', 'boys'], girls: ['girl', 'girls'], kids: ['kid', 'kids', 'children', 'baby'],
  // how sellers write these in a name
  'body mist': ['body mist', 'body splash', 'fragrance mist'], 'body spray': ['body spray'], 'eau de parfum': ['eau de parfum', 'edp'], 'eau de toilette': ['eau de toilette', 'edt'],
  'cleanser / face wash': ['cleanser', 'cleansing', 'face wash', 'facewash', 'facial wash', 'micellar water'], moisturiser: ['moisturiser', 'moisturizer', 'moisturizing cream', 'moisturising cream', 'day cream', 'night cream'], serum: ['serum', 'essence', 'ampoule'], sunscreen: ['sunscreen', 'sun screen', 'sunblock', 'sun block', 'sun cream'], 'face mask': ['face mask', 'facial mask', 'sheet mask', 'sleeping mask', 'gel mask', 'clay mask'], 'lip care': ['lip care', 'lip mask', 'lipmask', 'lip balm'],
  lipstick: ['lipstick', 'lip stick'], 'lip gloss / tint': ['lip gloss', 'lipgloss', 'lip tint', 'lip oil', 'fat oil'], powder: ['powder'], eyeliner: ['eyeliner', 'eye liner'], eyeshadow: ['eyeshadow', 'eye shadow'], 'brush / tool': ['brush', 'powder puff', 'blender', 'sponge'],
  earrings: ['earring', 'earrings', 'earing', 'earings', 'ear ring', 'ear rings'], necklace: ['necklace', 'pendant', 'pendent', 'locket'], bracelet: ['bracelet', 'braclet', 'braclete'], 'hair accessory': ['hair clip', 'hair band', 'hair ban', 'hair tie', 'scrunchie', 'small clip', 'claw clip'] }
export function hints(type, name) {
  const t = ' ' + norm(name) + ' ', out = {}
  if (t.length < 5) return out
  const has = w => w && (t.includes(` ${w} `) || t.includes(` ${w}s `) || t.includes(` ${w}es `) || (w.endsWith('s') && w.length > 3 && t.includes(` ${w.slice(0, -1)} `)))
  for (const [label, kind] of typeOf(type).f) {
    if (label === 'Product' && kind === 'text') { out[label] = tidy(name, 120); continue }
    if (!Array.isArray(kind) || NEVER.test(label) || kind.includes('Yes')) continue
    let hit = null, len = 0
    for (const c of kind) {
      if (/^(other|new|regular|plain|normal|all)\b/i.test(c)) continue
      const words = SAME[c.toLowerCase()] || c.split(/\s*[/&(]\s*/).map(w => norm(w)).filter(w => w.length > 2)
      for (const w of words) if (w.length > len && has(w)) { hit = c; len = w.length }
    }
    if (hit) out[label] = hit
  }
  const any = l => l.some(w => t.includes(` ${w} `)) // "for men and women"
  if (out.For && any(SAME.men) && any(SAME.women) && typeOf(type).f.find(f => f[0] === 'For')[1].includes('Unisex')) out.For = 'Unisex'
  return out
}
// After the name or the category changed: fill in what the name says. What the seller typed is never touched.
export function withHints(r) {
  const h = hints(r.x.type, r.name), d = { ...r.x.d }, auto = {}
  for (const k in r.auto) if (d[k] === r.auto[k] && !h[k]) delete d[k]
  for (const k in h) if (!d[k] || d[k] === r.auto[k]) { d[k] = h[k]; auto[k] = h[k] }
  return { ...r, x: { ...r.x, d }, auto }
}
export function setCat(r, cats, id) {
  const c = catById(cats, id), x = r.x.picked ? r.x : setType(r.x, guessType(c?.name, r.name))
  return withHints({ ...r, cat: c ? c.id : '', catText: '', x })
}
export const setName = (r, cats, name) => {
  const n = { ...r, name: String(name).slice(0, 120) }
  if (!n.cat && !n.catText) { const c = catFromName(cats, name); if (c) return setCat(n, cats, c.id) }
  return withHints(!n.cat && !n.x.picked ? { ...n, x: setType(n.x, guessType('', name)) } : n)
}

// A plain description from what the seller filled in. Nothing is invented.
export function writeText(r, shop) {
  const d = Object.entries(r.x.d).filter(([k, v]) => String(v).trim() && !(k === 'Product' && norm(r.name).includes(norm(v))) && String(v).length < 90)
  const c = axisOf(r.x, 'c')?.v || [], s = sizeAxes(r.x).filter(a => a.v.length), l = []
  const nm = tidy(r.name, 120).replace(/[.\s]+$/, ''), br = tidy(r.brand, 60)
  l.push(nm + (br && !/^no brand$/i.test(br) && !norm(nm).includes(norm(br)) ? ` by ${br}` : '') + '.')
  const who = r.x.d.For; if (who) l.push(`For ${String(who).toLowerCase()}.`)
  d.filter(([k]) => k !== 'For').slice(0, 6).forEach(([k, v]) => l.push(`${k}: ${String(v).replace(/[.\s]+$/, '')}.`))
  if (c.length) l.push(`${c.length > 1 ? 'Available in' : 'Colour:'} ${c.join(', ')}.`)
  s.forEach(a => l.push(`${a.n}${a.v.length > 1 && !/s$/.test(a.n) ? 's' : ''}: ${a.v.join(', ')}.`))
  let t = l.join(' ')
  if (t.length < LIM.descMin) t += ` Sold by ${tidy(shop, 60) || 'Everymarkt'} on Everymarkt.`
  return t.slice(0, LIM.desc)
}

// ---------------- photos → products ----------------
const bare = f => String(f || '').replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,5}$/i, '').trim()
// names a phone, camera or messenger gives by itself: they say nothing about the product
const CAMERA = /^(img|dsc[nf]?|pxl|mvimg|image|images|photo|pic|picture|screenshot|screen shot|whatsapp image|received|fb ?img|untitled|unnamed|download|snapchat|inshot|picsart|p|cam|burst|\d|[0-9a-f]{12,})[\s_\-.()\d]*(at[\s\d._:()-]*(am|pm)?|copy|edited|hdr|[0-9a-f-]{8,}|cover|mp|portrait)?[\s_\-.()\d]*$/i
export const isCamera = f => { const b = bare(f); return !b || CAMERA.test(b) || !/[a-z\u0980-\u09ff]{2}/i.test(b) }
export const niceName = b => cap(tidy(String(b).replace(/[_\-.+]+/g, ' ').replace(/\s*\(\s*\)\s*$/, ''), 120))
const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' })
const split = b => { const m = b.match(/^(.*?[^\s_\-.([])(?:[\s_\-.]*[([]\s*(\d{1,2})\s*[)\]]|[\s_\-.]+(\d{1,2}|[a-f])|(\d))$/i); return m ? { b: m[1], n: m[2] ?? m[3] ?? m[4], letter: /[a-f]/i.test(m[3] || '') } : { b, n: '' } }

// files [{ name }] → [{ name, list }] · per = photos per product when only the order is known
export function groupPhotos(files, per) {
  const by = new Map()
  files.forEach(f => { if (isCamera(f.name)) return; const s = split(bare(f.name)), k = norm(s.b); if (!k) return; if (!by.has(k)) by.set(k, []); by.get(k).push({ f, ...s }) })
  // "wallet.jpg" belongs to "wallet (1).jpg"
  const named = [], used = new Set()
  for (const l of by.values()) {
    const ns = l.map(x => x.n), start = l.some(x => ['', '0', '00', '1', '01', 'a', 'A'].includes(x.n))
    if (l.length < 2 || l.length > Math.max(per, 4) || new Set(ns.map(n => n.toLowerCase())).size !== ns.length || !start) continue
    l.sort((a, b) => natural(a.n || '', b.n || '')); l.forEach(x => used.add(x.f)); named.push({ at: files.indexOf(l[0].f), name: niceName(l[0].b), list: l.map(x => x.f) })
  }
  const byName = used.size * 2 >= files.length, rest = byName ? files.filter(f => !used.has(f)) : files, out = byName ? named : []
  const text = rest.filter(f => !isCamera(f.name)), cam = rest.filter(f => isCamera(f.name))
  // different real names, one photo each: every photo is its own product
  const alone = byName || per === 1 ? text : [], line = alone.length ? cam : rest
  alone.forEach(f => out.push({ at: files.indexOf(f), name: niceName(bare(f.name)), list: [f] }))
  // the order: a camera counts up (IMG_0012, IMG_0013), a phone hands them over in the order they were chosen
  const pre = line.map(f => bare(f.name).replace(/\d+[\s\d_()-]*$/, '')), seqd = line.length > 1 && !!pre[0] && pre.every(p => p === pre[0]) && line.every(f => /\d{3,}/.test(f.name))
  const l = seqd ? [...line].sort((a, b) => natural(bare(a.name), bare(b.name))) : line
  for (let i = 0; i < l.length; i += per) { const list = l.slice(i, i + per); out.push({ at: files.indexOf(list[0]), name: '', list, seq: true }) }
  return byName || alone.length ? out.sort((a, b) => a.at - b.at) : out
}
const like = (a, b) => { const x = norm(a), y = norm(b); if (!x || !y) return 0; if (x === y) return 3; if (x.length > 3 && y.length > 3 && (x.includes(y) || y.includes(x))) return 2; const p = new Set(x.split(' ')), q = y.split(' '), n = q.filter(w => p.has(w)).length; return n >= 2 && n / Math.max(p.size, q.length) >= 0.6 ? 1 : 0 }
// photos [{ id, name, … }] find their product: the names in the Excel file, then the product name, then the order. The rest become new products.
export function placePhotos(rows, photos, per, max, cats) {
  let list = photos; const next = rows.map(r => r), batch = newId('b')
  const give = (i, ph, b) => { next[i] = { ...next[i], ph: [...next[i].ph, ...ph].slice(0, max), ...(b ? { b } : {}) } }
  next.forEach((r, i) => {
    if (!r.want.length || r.ph.length >= max) return
    const w = r.want.map(n => [norm(n), norm(bare(n))]), mine = []
    w.forEach(([a, b]) => { const p = list.find(q => !mine.includes(q) && (norm(q.name) === a || norm(bare(q.name)) === b)); if (p) mine.push(p) })
    if (mine.length) { give(i, mine.slice(0, max - r.ph.length)); list = list.filter(p => !mine.includes(p)) }
  })
  const groups = groupPhotos(list, per), waiting = []
  groups.forEach(g => {
    if (g.name) {
      let at = -1, top = 0
      next.forEach((r, i) => { if (r.ph.length) return; const s = like(r.name, g.name); if (s > top) { top = s; at = i } })
      if (at >= 0) return give(at, g.list)
    }
    waiting.push(g)
  })
  let left = 0
  waiting.forEach(g => {
    // an empty line, or a line from a list that has no photos yet, takes the next group
    const at = next.findIndex(r => !r.ph.length && !r.st && (g.name ? isBlank(r) : true))
    if (at >= 0) { give(at, g.list, g.seq && batch); if (g.name && !next[at].name) next[at] = setName(next[at], cats, g.name); return }
    if (next.length >= MAX_ROWS) { left += g.list.length; return }
    const r = newRow({ ph: g.list.slice(0, max), ...(g.seq ? { b: batch } : {}) }); next.push(g.name ? setName(r, cats, g.name) : r)
  })
  return { rows: next, left, made: next.length - rows.length }
}
// The order went wrong by one photo (a product had 3 or 5): divide everything after this point again.
// from line i; keep = how many photos line i keeps
export function reflow(rows, i, per, keep = 0) {
  const b = rows[i]?.b; if (!b) return rows
  let end = i; while (end + 1 < rows.length && rows[end + 1].b === b) end++
  const pool = rows.slice(i, end + 1).flatMap((r, n) => (n ? r.ph : r.ph.slice(keep))), next = [...rows]
  if (keep) next[i] = { ...rows[i], ph: rows[i].ph.slice(0, keep) }
  let at = keep ? i + 1 : i
  for (; pool.length || at <= end; at++) {
    const ph = pool.splice(0, per)
    if (at <= end) next[at] = { ...next[at], ph }
    else if (ph.length) next.splice(at, 0, newRow({ ph, b }))
  }
  // lines at the end that have become completely empty are removed
  for (let k = Math.min(end, next.length - 1); k > i && isBlank(next[k]); k--) next.splice(k, 1)
  return next
}

// ---------------- Excel, Google Sheets, a pasted list → products ----------------
const COLS = [
  ['skip', /^(sl|s l|sr|serial|serial (no|number)|no|nr|id|sku|code|item code|product (code|id)|handle|barcode|gtin|ক্রমিক|নং|#)$/],
  ['name', /^(product ?names?|names?|title|products?|items?|item names?|product title|পণ্যের নাম|পণ্য|নাম|প্রোডাক্ট)$/],
  ['price2', /^(regular price|compare at price|old price|list price|mrp|variant compare at price)$/],
  ['price', /^((selling |sale |sell |unit |retail |main |variant |offer |discount(ed)? )?price.*|rate|amount|taka|tk|bdt|দাম|মূল্য|বিক্রয় মূল্য)$/],
  ['stock', /^(stock.*|quantity|quantities|qty|pcs|pieces|available|in stock|variant inventory qty|inventory|স্টক|পরিমাণ|পিস)$/],
  ['cat', /^((main |product )?categor(y|ies)( names?)?|department|collection|ক্যাটাগরি|বিভাগ)$/],
  ['brand', /^(brands?|brand names?|company|maker|vendor|manufacturer|ব্র্যান্ড|কোম্পানি)$/],
  ['c', /^(colou?rs?|available colou?rs?|shades?|রঙ|রং|কালার)$/],
  ['su', /^(size|weight|volume|pack|net)? ?units?$|^uom$/],
  ['sa', /^((size|weight|volume|pack|net) (amounts?|values?|qty|quantity|numbers?)|net (weight|content|volume|wt)|weight or volume|net weight or volume)$/],
  ['s', /^(sizes?|available sizes?|weights?|volumes?|সাইজ|মাপ)$/],
  ['desc', /^((full |long |product )?descriptions?|about|body( html)?|details|বিবরণ|বর্ণনা)$/],
  ['desc2', /^short descriptions?$/],
  ['pts', /^(highlights?|features?|key points?)$/],
  ['tag', /^(tags?|labels?)$/],
  ['d:Expiry date', /^(exp|expiry|expire|expires|exp(iry|iration|ire)? dates?|best before|মেয়াদ)$/],
  ['d:Country of origin', /^(origin|country|made in|country of origin)$/],
  ['want', /^((main|more|other|extra|all|additional|gallery|product|featured|cover) ?)?(photos?|images?|pictures?|pics?|img|thumbnail|gallery|ছবি) ?(names?|files?|url|urls|link|links|src|links? or file names?)?( ?\d{1,2})?$|^file ?names?$/],
  ['type', /^(product type|type)$/],
]
// titles that Everymarkt decides itself: returns, exchange, delivery
const OURS = /^(returns?|exchange|refund|return (policy|type|days)|exchange (policy|type)|warranty policy|delivery( charge)?|shipping)$/
const LABELS = new Map(TYPES.flatMap(t => t.f.map(f => [norm(f[0]), f[0]])).filter(([k]) => k !== 'product'))
const colOf = h => { const n = norm(String(h).replace(/([a-z])([A-Z])/g, '$1 $2')); if (!n && String(h).trim() !== '#') return null; if (String(h).trim() === '#') return 'skip'; const k = COLS.find(c => c[1].test(n)); return k ? k[0] : LABELS.has(n) ? 'd:' + LABELS.get(n) : null }

// "a","b" and tabs, commas or semicolons → rows of cells
export function parseText(text) {
  const t = String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), first = t.split('\n').slice(0, 5).join('\n')
  const sep = first.includes('\t') ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ','
  const rows = []; let row = [], cell = '', q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c }
    else if (c === '"' && !cell.trim()) { q = true; cell = '' }
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  row.push(cell); rows.push(row)
  return { sep, rows: rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean)) }
}
// One product per line, the way people type it: "Red panjabi, 1200, 10" · "Red panjabi 1200 10" · "Red panjabi - ৳1,200 - 10 pcs"
export function parseLine(raw) {
  const links = linksIn(raw), line = links.length ? String(raw).replace(/\b(https?:\/\/|www\.)\S+/gi, ' ').replace(/[\s,;|]+$/, '') : raw
  const o = parsePlain(line); return links.length && (o || !String(line).trim()) ? { name: '', price: '', stock: '', ...o, links } : o
}
function parsePlain(line) {
  const s = enDigits(line).replace(/^\s*(\d{1,3}[.)]\s+|[•*-]\s+)/, '').trim(); if (!s) return null
  const N = '(?:৳|tk\\.?|bdt)?\\s*(\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)\\s*(?:৳|tk\\.?|taka|bdt|টাকা|/-|/=)?', Q = '(\\d{1,6})\\s*(?:pcs?\\.?|pieces?|টি|পিস)?', S = '\\s*[,;|\\t:=–—x×-]*\\s+|\\s*[,;|\\t:=–—x×-]+\\s*'
  let m = s.match(new RegExp(`^(.*?[^\\s,;|:=–—-])(?:${S})${N}(?:${S})${Q}$`, 'i'))
  if (m) return { name: m[1], price: num(m[2]), stock: m[3] }
  m = s.match(new RegExp(`^(.*?[^\\s,;|:=–—-])(?:${S})${N}$`, 'i'))
  return m ? { name: m[1], price: num(m[2]), stock: '' } : { name: s, price: '', stock: '' }
}

// No titles above the columns: look at what is in them
function inferCols(rows, cats) {
  const w = Math.max(...rows.map(r => r.length)), cols = Array(w).fill(null), cell = i => rows.map(r => r[i]).filter(v => v != null && String(v).trim() !== '')
  const info = [...Array(w).keys()].map(i => { const l = cell(i), n = l.map(num).filter(Boolean); return { i, l, numeric: l.length > 0 && n.length >= l.length * 0.7, count: l.length > 1 && n.length === l.length && n.every((x, k) => +x === k + (+n[0] || 0)) && +n[0] <= 1, len: l.reduce((a, v) => a + String(v).length, 0) / (l.length || 1) } })
  const text = info.filter(c => c.l.length && !c.numeric), nums = info.filter(c => c.numeric && !c.count)
  const cat = text.find(c => c.l.filter(v => cats.some(k => norm(k.name) === norm(v))).length >= c.l.length * 0.6); if (cat) cols[cat.i] = 'cat'
  const col = text.find(c => !cols[c.i] && c.l.filter(v => String(v).split(/[,/]/).every(x => CMAP.has(x.trim().toLowerCase()))).length >= c.l.length * 0.6); if (col) cols[col.i] = 'c'
  const nm = text.find(c => !cols[c.i] && c.len < 80); if (nm) cols[nm.i] = 'name'
  const ds = text.find(c => !cols[c.i] && c.len >= 50); if (ds) cols[ds.i] = 'desc'
  if (nums[0]) cols[nums[0].i] = 'price'; if (nums[1]) cols[nums[1].i] = 'stock'
  return cols
}
const DATES = new Set(TYPES.flatMap(t => t.f.filter(f => f[1] === 'date').map(f => f[0])))
// "30/10/2029", "Oct 2029", "2029-10-30" or the number Excel uses for a day → 2029-10-30. Empty when it is not clear.
export function isoDate(v) {
  const s = enDigits(v).trim(), out = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return y > 1999 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : '' }, last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()
  let m
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 36000 && +s < 73000) return new Date(Math.round((Math.floor(+s) - 25569) * 864e5)).toISOString().slice(0, 10)
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return out(+m[1], +m[2], +m[3])
  if ((m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2,4})$/))) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return +m[2] > 12 ? out(y, +m[1], +m[2]) : out(y, +m[2], +m[1]) } // day first, as in Bangladesh
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], w = s.toLowerCase().match(/(\d{1,2})?(?:st|nd|rd|th)?[\s,-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,.-]*(?:(\d{1,2})(?:st|nd|rd|th)?[\s,]+)?(\d{4})/)
  if (w) { const mo = MON.indexOf(w[2]) + 1, y = +w[4]; return out(y, mo, +(w[1] || w[3] || last(y, mo))) }
  if ((m = s.match(/^(\d{1,2})[-/.](\d{4})$/)) && +m[1] < 13) return out(+m[2], +m[1], last(+m[2], +m[1])) // only a month: its last day
  return ''
}
// "135" + "ml", "250ml", "15" + "pair" → where it belongs in the details, and how it is written
export const NET = 'Net weight or volume', PACK = 'Pieces in the pack'
const UNITS = { ml: 'ml', cl: 'cl', l: 'L', ltr: 'L', litre: 'L', liter: 'L', g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', kg: 'kg', kgs: 'kg', mg: 'mg', oz: 'oz' }, COUNT = { pc: 'pcs', pcs: 'pcs', piece: 'pcs', pieces: 'pcs', pair: 'pairs', pairs: 'pairs', set: 'sets', sets: 'sets', টি: 'pcs', পিস: 'pcs' }
export function sizeOf(amount, unit) {
  const m = enDigits(`${amount ?? ''} ${unit ?? ''}`).trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*([a-z\u0980-\u09ff]+)/); if (!m || !+m[1]) return null
  const n = String(+m[1]), u = UNITS[m[2].replace(/\.$/, '')], c = COUNT[m[2]]
  return u ? { l: NET, v: `${n} ${u}` } : c ? { l: PACK, v: `${n} ${+n === 1 ? c.replace(/s$/, '') : c}` } : null
}
// Text from other programs → plain text: no HTML, no ** or \n codes, and no "?" where an emoji got lost
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…', trade: '™', reg: '®', copy: '©', deg: '°', times: '×' }
export function plainText(v) {
  let s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/\\+r/g, '').replace(/\\+n/g, '\n').replace(/\\+t/g, ' ').replace(/\\+(["'/])/g, '$1')
  if (/<\/?[a-z][^>]*>/i.test(s)) s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<li[^>]*>/gi, '\n• ').replace(/<br\s*\/?>|<\/(p|div|h\d|ul|ol|tr|table)>/gi, '\n').replace(/<[^>]+>/g, '')
  s = s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => { if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); try { return n > 31 ? String.fromCodePoint(n) : ' ' } catch { return m } })
  s = s.replace(/(\*\*|__)(?=\S)([^\n]*?\S)\1/g, '$2').replace(/\*\*/g, '').replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/\ufffd/g, '')
  s = s.split('\n').map(l => {
    const b = /^\s*[•*\-▪●·]\s*/.test(l)
    l = l.replace(/^\s*[•*▪●·]?\s*\?{1,4}\s+(?=\S)/, b ? '• ' : '').replace(/\s+\?{2,6}\s*$/, '').replace(/^\s*[•▪●·]\s*(?=\S)/, '• ').replace(/^\s*\*\s+/, '• ')
    return l.replace(/[ \t\u00a0]+/g, ' ').trimEnd().replace(/^ +/, '')
  }).join('\n')
  return s.replace(/\n{3,}/g, '\n\n').trim()
}
// The file has a category that Everymarkt does not have ("Female"): the product name decides when it is clear, the seller sees it
function unknownCat(r, cats, text) {
  const from = tidy(text, 60), c = catFromName(cats, r.name)
  return c ? { ...setCat(r, cats, c.id), from } : { ...r, cat: '', catText: from, from }
}

// rows of cells → { rows: products, unused: titles that were not understood, ours: titles about things Everymarkt decides }
export function rowsFrom(table, cats, { cols: given } = {}) {
  let cols = given, body = table, unused = []
  if (!cols) {
    // the titles are not always in the first line (a shop name or a date may stand above them)
    let at = -1, best = 1
    table.slice(0, 8).forEach((r, i) => { const n = new Set(r.map(colOf).filter(k => k && k !== 'skip')).size; if (n > best || (n === best && at < 0 && r.some(c => colOf(c) === 'name') && r.filter(Boolean).length === 1)) { best = n; at = i } })
    if (at >= 0) {
      const seen = new Set(); cols = table[at].map(h => { const k = colOf(h); if (!k || k === 'skip') { if (!k && String(h).trim()) unused.push(String(h).trim()); return null } if (k !== 'want' && seen.has(k)) return null; seen.add(k); return k })
      body = table.slice(at + 1)
      // a column with an unknown title that is full of picture links
      cols.forEach((k, i) => { if (k) return; const l = body.slice(0, 60).map(r => r[i]).filter(Boolean); if (l.length && l.filter(v => linksIn(v).some(looksLikePicture)).length >= l.length * 0.6) { cols[i] = 'want'; unused = unused.filter(u => u !== String(table[at][i]).trim()) } })
      if (!cols.includes('name')) { const g = inferCols(body, cats), i = g.indexOf('name'); if (i >= 0 && !cols[i]) cols[i] = 'name' }
    } else {
      const plain = r => !r.some(num)
      if (table.length > 1 && plain(table[0]) && !plain(table[1])) body = table.slice(1) // titles in words we do not know
      cols = inferCols(body, cats)
    }
  }
  const rows = []
  body.forEach(c => {
    const o = {}
    cols.forEach((k, i) => {
      const v = c[i]; if (!k || v == null || String(v).trim() === '') return
      if (k !== 'want') { o[k] = String(v).trim(); return }
      const l = linksIn(v); if (l.length) (o.links = o.links || []).push(...l)
      else if (!/^[[\]{}"'\s]*$|^(null|none|n\/?a|-)$/i.test(v)) (o.want = o.want || []).push(...String(v).split(/[,;\n|]+/).map(s => s.trim()).filter(Boolean))
    })
    if (o.name || o.price || o.price2) rows.push(fillRow(newRow(), o, cats))
    // Shopify and others: a line with only a picture belongs to the product above it
    else if (o.links && rows.length) { const r = rows[rows.length - 1]; r.links = [...new Set([...(r.links || []), ...o.links])].slice(0, 12) }
  })
  return { rows, unused: unused.filter(u => !OURS.test(norm(u))), ours: unused.filter(u => OURS.test(norm(u))), cols }
}
// cells → fields of one line. Only the cells that are there are changed.
export function fillRow(r, o, cats) {
  let n = r
  if ('stock' in o) n = { ...n, stock: num(o.stock).replace(/\.\d+$/, '') || (String(o.stock).trim() ? String(o.stock).trim().slice(0, 12) : '') }
  if (!('price' in o) && 'price2' in o) o = { ...o, price: o.price2 }
  if ('price' in o) n = { ...n, price: num(o.price) || String(o.price).trim().slice(0, 12) }
  if ('brand' in o) n = { ...n, brand: tidy(o.brand, 60) }
  if ('tag' in o) n = { ...n, tag: tidy(o.tag, 30) }
  if (o.want) n = { ...n, want: o.want.slice(0, 8) }
  if (o.links) n = { ...n, links: [...new Set(o.links)].slice(0, 12) }
  if ('name' in o) n = { ...n, name: tidy(plainText(o.name).replace(/\s+[-–—|,:;]+\s*$/, ''), 120) }
  if ('cat' in o) { const c = findCat(cats, o.cat); n = c ? { ...setCat(n, cats, c.id), from: '' } : unknownCat(n, cats, o.cat) }
  if ('type' in o) { const t = TYPES.find(y => norm(y.n) === norm(o.type)); if (t) n = { ...n, x: setType(n.x, t.k, true) } }
  if ('name' in o) n = setName(n, cats, n.name)
  let x = n.x
  if ('c' in o) x = setText(x, 'c', o.c)
  if ('s' in o) x = setText(x, 's', o.s)
  if (!('desc' in o) && 'desc2' in o) o = { ...o, desc: o.desc2 }
  if ('desc' in o) x = { ...x, desc: plainText(o.desc).slice(0, LIM.desc) }
  if ('pts' in o) { const p = plainText(o.pts).split(/[\n;|•]+/).map(s => tidy(s, LIM.point)).filter(Boolean).slice(0, LIM.points); if (p.length) x = { ...x, pts: p } }
  const d = {}; for (const k in o) if (k.startsWith('d:')) d[k.slice(2)] = DATES.has(k.slice(2)) ? isoDate(o[k]) : String(o[k]).slice(0, 1000)
  const size = sizeOf(o.sa, o.su); if (size) { d[size.l] = size.v; n = { ...n, size } }
  if (Object.keys(d).length) x = { ...x, d: { ...x.d, ...d } }
  return x === n.x ? n : { ...n, x }
}

// ---------------- the same values for many lines ----------------
// s: { cat, brand, stock, price, c, s, desc, x } · all = also replace what is already filled in
export function applyShared(r, s, cats, all) {
  const o = {}, want = (k, now) => { if (String(s[k] ?? '').trim() && (all || !String(now ?? '').trim())) o[k] = s[k] }
  want('brand', r.brand); want('stock', r.stock); want('price', r.price); want('desc', r.x.desc); want('c', axisText(r.x, 'c')); want('s', axisText(r.x, 's'))
  let n = r
  if (s.cat && (all || !r.cat)) n = setCat({ ...n, x: { ...n.x, picked: false } }, cats, s.cat)
  if (s.x?.picked && (all || !n.x.picked)) n = withHints({ ...n, x: setType(n.x, s.x.type, true) })
  n = fillRow(n, o, cats)
  // details only go to the same kind of product: "Fabric" means nothing for a phone
  if (s.x && n.x.type === s.x.type) { const d = { ...n.x.d }; for (const k in s.x.d) if (String(s.x.d[k]).trim() && (all || !String(d[k] ?? '').trim())) d[k] = s.x.d[k]; n = { ...n, x: { ...n.x, d } } }
  return n
}
// "Use for all below": what these products usually share, never the name, the photos or the price
export const sharedOf = r => ({ cat: r.cat, brand: r.brand, stock: r.stock, c: axisText(r.x, 'c'), s: axisText(r.x, 's'), x: { type: r.x.type, picked: r.x.picked, d: Object.fromEntries(Object.entries(r.x.d).filter(([k, v]) => r.auto[k] !== v || !['Product'].includes(k))) } })

// ---------------- what is missing, and what is sent ----------------
// stock in the line counts for every option that has no own number
const withSize = (r, x) => (!r.size || typeOf(x.type).f.some(f => f[0] === r.size.l) || x.pts.some(p => p.includes(r.size.v)) ? x : { ...x, pts: [...x.pts.filter(p => p.trim()), `${r.size.l}: ${r.size.v}`] })
const forSave = r => withSize(r, usesOptions(r.x) ? { ...r.x, rows: Object.fromEntries(combos(r.x.axes).map(c => { const o = { p: '', s: '', off: false, ...r.x.rows[c.label] }; return [c.label, { ...o, s: String(o.s).trim() === '' ? r.stock : o.s }] })) } : r.x)
// ctx: { min: photos needed, strict: description and details are required, stock: may not stay empty, contact: text → true when it holds a phone number or link }
export function problems(r, ctx) {
  const p = [], add = (k, t, o) => p.push(o ? { k, t, o } : { k, t }), price = +r.price
  const n0 = r.ph.length, broken = r.ph.filter(x => x.st === 'bad').length
  if (r.name.trim().length < 2) add('name', 'Name')
  if (broken) add('bad', broken === 1 ? '1 photo cannot be used' : `${broken} photos cannot be used`)
  if (n0 < ctx.min) add('ph', n0 ? `${ctx.min - n0} more photo${ctx.min - n0 === 1 ? '' : 's'}` : ctx.min === 1 ? 'Photo' : `${ctx.min} photos`)
  if (!r.cat) add('cat', r.catText ? `Category (“${r.catText}” is not in the list)` : 'Category')
  if (!(price > 0 && price <= 10000000)) add('price', 'Price')
  const opt = usesOptions(r.x), own = opt && combos(r.x.axes).every(c => { const o = r.x.rows[c.label]; return o?.off || String(o?.s ?? '').trim() !== '' })
  if (!own && !(/^\d+$/.test(r.stock) && +r.stock <= 100000) && (ctx.stock || String(r.stock).trim())) add('stock', 'Stock')
  if (ctx.strict && r.name.trim().length > 1) { // the name fills in most of this, so an empty line does not list it yet
    const n = r.x.desc.trim().length; if (n < LIM.descMin) add('desc', n ? 'Longer description' : 'Description')
    for (const [label, kind, o = {}] of typeOf(r.x.type).f) if (o.r && !String(r.x.d[label] ?? '').trim()) add('d', label, Array.isArray(kind) && kind) // o: the choices, so it can be picked on the line itself
  }
  if (ctx.contact && [r.name, r.brand, r.tag, r.x.desc, ...r.x.pts, ...Object.values(r.x.d), axisText(r.x, 'c'), axisText(r.x, 's')].some(ctx.contact)) add('contact', 'No phone numbers or links')
  if (!p.length) { try { payload(r, ctx) } catch (e) { add('opt', e.message) } }
  return p
}
export function payload(r, ctx) {
  const extras = packExtras(forSave(r), r.price, { need: ctx.strict ? { desc: true, details: true, stock: true } : ctx.stock ? { stock: true } : {} })
  return { form: { name: tidy(r.name, 120), brand: tidy(r.brand, 60), tag: tidy(r.tag, 30), category_id: r.cat, price: +r.price, stock: r.stock === '' ? '' : +r.stock, is_active: true }, extras, texts: textsOf(extras) }
}

// Uploads: starts with a few at the same time, does more on a fast line and one by one on a weak one
export function gate(start = 3, max = 8) {
  let lim = start, on = 0; const q = [], next = () => { while (on < lim && q.length) { on++; q.shift()() } }
  return async fn => {
    await new Promise(r => { q.push(r); next() })
    const t = Date.now()
    try { const v = await fn(), ms = Date.now() - t; if (ms < 1500) lim = Math.min(max, lim + 1); else if (ms > 6000) lim = Math.max(1, lim - 1); return v } catch (e) { lim = 1; throw e } finally { on--; next() }
  }
}
export const isNet = e => /internet|connection|signal|wi-?fi|fetch|network|timed? ?out/i.test(String(e?.message || e))
export const isLogin = e => /log in again|sign in again|login has expired/i.test(String(e?.message || e))

// What many products still miss, to fill in once for all of them: [{ id, t, n, k, type, o }]
// Not here: things that are different for each product (name, price, photos, the expiry date).
export function gaps(list, least = 3) {
  const m = new Map()
  for (const { r, miss } of list) for (const p of miss) {
    const id = p.k === 'stock' ? 'stock' : p.k === 'd' && p.o && p.t !== 'Product' ? `d|${r.x.type}|${p.t}` : ''; if (!id) continue
    const g = m.get(id) || { id, k: p.k, t: p.t, n: 0, type: r.x.type, o: p.o }; g.n++; m.set(id, g)
  }
  return [...m.values()].filter(g => g.n >= least).sort((a, b) => (a.k === 'stock' ? -1 : b.k === 'stock' ? 1 : b.n - a.n)).slice(0, 11)
}
// the categories of the file that Everymarkt does not have: [{ from, n, left }]
export function strangeCats(rows) {
  const m = new Map(); rows.forEach(r => { if (!r.from) return; const g = m.get(r.from) || { from: r.from, n: 0, left: 0 }; g.n++; if (!r.cat) g.left++; m.set(r.from, g) })
  return [...m.values()].sort((a, b) => b.left - a.left || b.n - a.n)
}
export { nameOf }
