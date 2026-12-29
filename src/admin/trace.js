// =====================================================================
// Everymarkt Admin · product codes, scan parsing and the fake-order check.
// Small and dependency-free on purpose: the order list imports it, so it must stay cheap.
// The camera scanner, barcode drawing and label printing live in Trace.jsx (loaded only when used).
// =====================================================================

// ---------------- product + order codes ----------------
// Every product gets a stable code without any database change:
//   numeric id 1042            → EM-1042
//   uuid (or any other id)     → EM- + 10 characters made from the whole id (e.g. EM-4K9QZ2M7XA)
// The 10 characters come from two 32-bit hashes of the full id, so ids that share a beginning
// (time-ordered uuids) still get different codes. A product with its own `sku` column keeps it.
const h32 = (s, seed) => { let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 } return h }
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // no I, L, O, U: easy to read and type
const SKU = new Map()
export const skuOf = p => {
  if (!p) return ''
  const own = String(p.sku || '').trim()
  if (own) return own.toUpperCase()
  const id = String(p.id ?? '')
  if (/^\d+$/.test(id)) return 'EM-' + id
  let c = SKU.get(id)
  if (!c) {
    let a = h32(id, 2166136261), b = h32(id, 3735928559), out = ''
    for (let i = 0; i < 10; i++) { out += B32[(i < 5 ? a : b) & 31]; if (i < 5) a >>>= 5; else b >>>= 5 }
    c = 'EM-' + out; if (SKU.size > 20000) SKU.clear(); SKU.set(id, c)
  }
  return c
}
export const orderCode = o => 'EMO-' + String(o?.order_no ?? '').replace(/^#/, '')
// what the product QR opens on a phone: the product page in the store (the scanner reads it back)
export const productLink = p => { try { const u = new URL(location.origin + '/'); u.searchParams.set('p', String(p.id)); return u.toString() } catch { return skuOf(p) } }

const clean = s => String(s ?? '').trim().replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\s+/g, '')

// One index per data load: a scan is then a few Map look-ups, never a scan of every row.
export function scanIndex(products = [], orders = []) {
  const sku = new Map(), pid = new Map(), ono = new Map(), trk = new Map()
  products.forEach(p => { pid.set(String(p.id), p); sku.set(skuOf(p), p); if (p.barcode) sku.set(String(p.barcode).toUpperCase(), p) })
  orders.forEach(o => { ono.set(String(o.order_no).toUpperCase(), o); if (o.courier_tracking) trk.set(String(o.courier_tracking).toUpperCase(), o) })
  return { sku, pid, ono, trk }
}

// raw text from a camera / handheld scanner / keyboard → { kind: 'product' | 'order' | 'none', item, code }
export function parseScan(raw, ix) {
  const code = clean(raw)
  if (!code || !ix) return { kind: 'none', code }
  // a link: product page (/p/…/<id>, or the older ?p=) or anything else with an order number in it
  if (/^https?:\/\//i.test(code)) {
    try {
      const u = new URL(code), p = u.searchParams.get('p') || (u.pathname.match(/^\/p\/(?:.*\/)?([0-9a-f-]{36})\/?$/i) || [])[1]?.toLowerCase(), o = u.searchParams.get('o') || u.searchParams.get('order')
      if (p && ix.pid.has(p)) return { kind: 'product', item: ix.pid.get(p), code }
      if (o && ix.ono.has(o.toUpperCase())) return { kind: 'order', item: ix.ono.get(o.toUpperCase()), code }
    } catch { /* not a valid link */ }
    return { kind: 'none', code }
  }
  const up = code.toUpperCase()
  const ord = up.replace(/^(EMO-|EM:O:|#)/, '')
  if (/^(EMO-|EM:O:|#)/.test(up) && ix.ono.has(ord)) return { kind: 'order', item: ix.ono.get(ord), code }
  if (ix.sku.has(up)) return { kind: 'product', item: ix.sku.get(up), code }
  if (ix.ono.has(up)) return { kind: 'order', item: ix.ono.get(up), code }
  if (ix.trk.has(up)) return { kind: 'order', item: ix.trk.get(up), code }
  if (ix.pid.has(code)) return { kind: 'product', item: ix.pid.get(code), code }
  // typed by hand: O for 0 and I / L for 1 are common slips
  if (up.startsWith('EM-')) { const fx = 'EM-' + up.slice(3).replace(/O/g, '0').replace(/[IL]/g, '1'); if (ix.sku.has(fx)) return { kind: 'product', item: ix.sku.get(fx), code } }
  return { kind: 'none', code }
}

// ---------------- pickup codes: rider's code = seller's code ----------------
// A seller's parcel counts as collected only when the seller typed the rider's 4-digit pickup code (handover 'picked'),
// or gave it to the courier Everymarkt booked for that shop. Until then the order cannot go out or be delivered.
// Returns '' when order o may move to status `to`, otherwise the reason. The database checks the same rule again
// (supabase-pickup-code-v9.sql).
export function pickupBlock(o, to, { ho = [], ch = [], shops = [], products = [], hoErr } = {}) {
  const st = o?.status === 4 ? 0 : o?.status || 0
  if (!o || hoErr || (to !== 2 && to !== 3) || st >= 2) return ''
  const id = String(o.id), hs = ho.filter(h => String(h.order_id) === id), booked = new Map(ch.filter(c => String(c.order_id) === id && c.status !== 'cancelled').map(c => [String(c.shop_id), c]))
  const name = sid => shops.find(s => String(s.id) === String(sid))?.name || 'The seller'
  // a cancelled pickup counts too (order cancelled, then restored), unless that shop has a newer one
  const wait = hs.filter(h => h.status !== 'picked' && !(h.status === 'cancelled' && hs.some(x => x.status !== 'cancelled' && String(x.shop_id) === String(h.shop_id))) && booked.get(String(h.shop_id))?.status !== 'handed')
  if (wait.length) {
    const h = wait[0], c = booked.get(String(h.shop_id)), more = wait.length > 1 ? ` (+${wait.length - 1} more)` : ''
    return c ? `#${o.order_no} held: ${name(h.shop_id)}${more} has not handed the parcel to ${c.courier || 'the courier'} yet`
      : h.status === 'cancelled' ? `#${o.order_no} held: the pickup from ${name(h.shop_id)}${more} was cancelled. Reopen it first`
      : `#${o.order_no} held: ${name(h.shop_id)}${more} must enter the rider's pickup code first`
  }
  // skipping "Processing" must not skip the code: a shop without a pickup has no code to match yet
  if (st === 0) {
    const has = new Set(hs.map(h => String(h.shop_id)))
    const miss = (o.items || []).some(i => { const s = i.shop_id || products.find(p => String(p.id) === String(i.id))?.shop_id; return s && !has.has(String(s)) && booked.get(String(s))?.status !== 'handed' })
    if (miss) return `#${o.order_no}: tap Processing first, so the seller and the rider get a pickup code`
  }
  return ''
}

// ---------------- scan history (this device) ----------------
const SK = 'adm-scans'
export const readScans = () => { try { const a = JSON.parse(localStorage.getItem(SK) || '[]'); return Array.isArray(a) ? a : [] } catch { return [] } }
export const pushScan = e => { try { const a = [{ t: Date.now(), ...e }, ...readScans()].slice(0, 300); localStorage.setItem(SK, JSON.stringify(a)); return a } catch { return [] } }

// ---------------- fake-order check ----------------
// Bangladeshi COD shops lose money on fake orders: the parcel goes out, nobody pays, it comes back.
// Each order gets a 0–100 risk score from simple, explainable signals. Nothing is decided automatically:
// the admin sees the reasons, calls or WhatsApps the customer, and then confirms, cancels or blocks.
export const normPhone = p => { let n = String(p ?? '').replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, ''); if (n.startsWith('880')) n = n.slice(2); else if (n.startsWith('88') && n.length === 13) n = n.slice(2); return n }
export const okBdPhone = p => /^01[3-9]\d{8}$/.test(normPhone(p))
const JUNK = /^(test|testing|asdf\w*|qwe\w*|abc|xyz|fake|na|n\/a|none|no|null|user|customer|aaa+|xxx+|[^a-z\u0980-\u09ff]+)$/i
const nmKey = n => String(n || '').toLowerCase().replace(/[^a-z\u0980-\u09ff]/g, '')
const itemKey = o => (o.items || []).map(i => String(i.id ?? i.name) + 'x' + (i.qty || 1)).sort().join('|')
export const RISK_LVL = { high: ['High risk', 'bad'], med: ['Check first', 's1'], low: ['Low risk', 's3'], ok: ['Confirmed', 's3'], blocked: ['Blocked number', 'bad'] }
export const isOpen = o => (o.status || 0) < 2 && o.status !== 4

/**
 * orders: the loaded orders · dl: deliveries (failed ones count) · returns · fw: { blocked: {phone: {t, why}}, ok: {orderId: t} }
 * → Map(orderId → { score, level, why: [[text, points]], phone, n: { orders, delivered, cancelled, failed } })
 */
export function buildRisk(orders = [], dl = [], returns = [], fw = {}) {
  const blocked = fw?.blocked || {}, okd = fw?.ok || {}
  const byPhone = new Map(), byUser = new Map()
  orders.forEach(o => {
    const ph = normPhone(o.address?.phone)
    if (ph) byPhone.set(ph, [...(byPhone.get(ph) || []), o])
    if (o.user_id) byUser.set(o.user_id, [...(byUser.get(o.user_id) || []), o])
  })
  const failed = new Set(dl.filter(x => x.status === 'failed').map(x => String(x.order_id)))
  const retBy = new Map(); returns.forEach(r => retBy.set(String(r.order_id), r))
  const out = new Map()
  orders.forEach(o => {
    const ph = normPhone(o.address?.phone), ad = o.address || {}, t = +new Date(o.created_at)
    // this customer's other orders, by phone number and by account
    const seen = new Set([o.id]), hist = []
    ;[...(byPhone.get(ph) || []), ...(o.user_id ? byUser.get(o.user_id) || [] : [])].forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); hist.push(x) } })
    const n = { orders: hist.length, delivered: 0, cancelled: 0, failed: 0, returned: 0, day: 0, names: new Set([nmKey(ad.name)]) }
    hist.forEach(x => {
      if (x.status === 3) n.delivered++
      if (x.status === 4) n.cancelled++
      if (failed.has(String(x.id))) n.failed++
      if (retBy.get(String(x.id))?.status === 'completed') n.returned++
      if (x.status !== 4 && Math.abs(+new Date(x.created_at) - t) < 864e5) n.day++
      if (x.address?.name) n.names.add(nmKey(x.address.name))
    })
    const why = [], add = (pts, txt) => why.push([txt, pts])
    if (blocked[ph]) add(100, 'Phone number is on your block list' + (blocked[ph].why ? ' · ' + blocked[ph].why : ''))
    if (!okBdPhone(ad.phone)) add(35, 'Not a valid Bangladeshi mobile number')
    if (n.cancelled) add(Math.min(40, n.cancelled * 20), `${n.cancelled} earlier order${n.cancelled === 1 ? '' : 's'} cancelled`)
    if (n.failed) add(Math.min(50, n.failed * 25), `Refused or not reachable on ${n.failed} earlier deliver${n.failed === 1 ? 'y' : 'ies'}`)
    if (n.returned >= 2) add(10, `${n.returned} earlier orders returned`)
    if (n.day >= 2) add(15, `${n.day + 1} orders from this number within 24 hours`)
    const dup = hist.find(x => x.status !== 4 && Math.abs(+new Date(x.created_at) - t) < 2 * 36e5 && itemKey(x) === itemKey(o))
    if (dup) add(15, `Looks like a repeat of #${dup.order_no}`)
    if (n.names.size >= 3) add(15, `Same number used with ${n.names.size} different names`)
    const addr = String(ad.address || '').trim()
    if (addr.length < 15 || addr.split(/[\s,]+/).filter(Boolean).length < 3) add(15, 'Address is very short or vague')
    if (!String(ad.name || '').trim() || JUNK.test(String(ad.name).trim()) || String(ad.name).trim().length < 3) add(20, 'Name looks made up')
    const cod = o.payment_status !== 'paid', tot = +o.total || 0, newbie = !n.delivered
    if (cod && newbie && tot >= 15000) add(25, `${'৳' + Math.round(tot).toLocaleString()} cash on delivery from a new customer`)
    else if (cod && newbie && tot >= 5000) add(15, `${'৳' + Math.round(tot).toLocaleString()} cash on delivery from a new customer`)
    if (cod && newbie && (o.items || []).some(i => (+i.qty || 0) >= 5)) add(10, 'Large quantity of one item, cash on delivery')
    const h = new Date(t + 6 * 36e5).getUTCHours(); if (h >= 1 && h < 5) add(5, 'Placed between 1 and 5 am') // Bangladesh time, wherever the admin is
    if (o.payment_status === 'paid') add(-45, 'Paid online')
    else if (o.payment_status === 'verifying') add(-15, 'bKash payment submitted')
    if (n.delivered) add(-Math.min(30, n.delivered * 15), `${n.delivered} earlier order${n.delivered === 1 ? '' : 's'} delivered`)
    if (ad.lat != null && ad.lng != null && ad.lat !== '' && +ad.lat !== 0) add(-5, 'Pinned the delivery location on the map')
    const score = Math.max(0, Math.min(100, why.reduce((a, [, p]) => a + p, 0)))
    const level = blocked[ph] ? 'blocked' : okd[o.id] ? 'ok' : score >= 60 ? 'high' : score >= 30 ? 'med' : 'low'
    out.set(o.id, { score, level, why: why.sort((a, b) => b[1] - a[1]), phone: ph, n: { ...n, names: n.names.size } })
  })
  return out
}