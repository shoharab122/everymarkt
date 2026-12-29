import { prodPath } from './lib/pages.js'
import { createClient } from '@supabase/supabase-js'
import { goGoogle } from './lib/googleLogin.js'
import { netFetch, isLost, settle, wait } from './lib/net.js'
import { early } from './lib/heroEarly.js'
import { takeEarly } from './lib/shopEarly.js'
import { setBrandCfg } from './lib/brandCfg.js'
// Read the email-link state before supabase-js strips it from the URL
const hashq = typeof location !== 'undefined' ? location.hash + location.search : ''
export const RECOVERY_LINK = /type=recovery/.test(hashq)
export const LINK_EXPIRED = /error_code=otp_expired|error_description=[^&]*expired/i.test(hashq)
// Coming back from Google / an email link: the store opens straight on the right screen, not the welcome page
export const AUTH_RETURN = /access_token=|[?&]code=|error_description=|type=(recovery|signup|magiclink)/.test(hashq)
const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
// Only the public anon key is used here. NEVER put the service_role key or any payment secret in frontend code.
// Time limits, trying again on a weak signal and "was it saved?" live in lib/net.js, one place for every screen.
export const supabase = url && key ? createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  db: { retry: false }, // netFetch does this, also for functions
  global: { fetch: netFetch },
  realtime: { params: { eventsPerSecond: 5 } },
}) : null
// The storefront reads what everybody may see (products, shops, categories, banner) as a plain customer, never with the account that is
// signed in. An admin or seller account may read more rows (hidden, paused, waiting for review), and a login that has to be renewed on a
// weak signal would hold up the whole shop: neither may change what the store shows.
const shopDb = url && key ? createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'pk-guest' },
  db: { retry: false },
  global: { fetch: async (u, o = {}) => {
    const p = takeEarly(String(u), o); if (p) try { const r = await p; if (r.ok) return r } catch { /* ask in the normal way */ } // already on its way since the first file (shopEarly.js)
    return netFetch(u, { ...o, cache: 'no-store' })
  } },
}) : null
// Admin and Seller Centre call this after a product was changed. Store tabs open in the same browser update at once;
// gone = ids that were deleted or hidden, they leave the screen without waiting for the network.
let bc
export const productsChanged = (gone = []) => { try { bc = bc || new BroadcastChannel('pk-products'); bc.postMessage({ gone: gone.map(String) }) } catch { /* not supported */ } }
// Offline/demo mode (no Supabase, localStorage only) is allowed ONLY in local development.
// In a production build a missing config fails loudly instead of letting anyone "log in".
const DEV = !!import.meta.env.DEV
const NEEDS_SETUP = 'The store is not configured. Please try again later.'

const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

// ---------------- Small safe helpers ----------------
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)
const mail = v => str(v, 254).toLowerCase()
const coord = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)
// lat/lng let the server price delivery by distance. Missing/invalid values become null (never 0,0).
const cleanAddr = a => ({ name: str(a?.name, 80), phone: str(a?.phone, 20), address: str(a?.address, 300), note: str(a?.note, 300), lat: coord(a?.lat), lng: coord(a?.lng) })
const isUuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

export async function getCategories() {
  if (supabase) {
    try { const { data, error } = await shopDb.from('categories').select('*').order('created_at'); if (!error && data) return data } catch {}
    return null // keep whatever the screen already shows when the store is unreachable
  }
  return DEV ? ls('ms_cats', []) : null
}
export async function addCategory(name, icon) {
  name = str(name, 80); icon = str(icon, 16)
  if (!name) throw new Error('Category name is required.')
  if (supabase) { const { data, error } = await supabase.from('categories').insert({ name, icon }).select().single(); if (error) throw error; return data }
  if (!DEV) throw new Error(NEEDS_SETUP)
  const c = { id: 'c' + Date.now(), name, icon }; sv('ms_cats', [...ls('ms_cats', []), c]); return c
}
export async function deleteCategory(id) {
  if (supabase) { const { error } = await supabase.from('categories').delete().eq('id', id); if (error) throw error; return }
  if (!DEV) throw new Error(NEEDS_SETUP)
  sv('ms_cats', ls('ms_cats', []).filter(c => c.id !== id))
}
// One rule for "customers may see and buy this": not hidden, and a seller's first photos are approved.
export const onSale = p => !!p && p.is_active !== false && !(p.shop_id && !p.image_url && (p.photo_status === 'pending' || p.photo_status === 'rejected'))
// Shops that are open right now (supabase-store-v8.sql). The database already hides a paused shop from customers; an admin may
// read everything, so this keeps the store the same for an admin as for everybody else. null = not known, then nothing is hidden here.
let noShopFn = false
async function liveShops() {
  if (noShopFn) return null
  try { const { data, error } = await shopDb.rpc('pk_live_shops'); if (error?.code === 'PGRST202') noShopFn = true; return !error && Array.isArray(data) ? new Set(data.map(String)) : null } catch { return null }
}
const inShop = (p, shops) => !p.shop_id || !shops || shops.has(String(p.shop_id))
const PAGE = 1000 // Supabase never returns more than 1,000 rows at once: a bigger catalogue is read page by page
export async function getProducts() {
  if (supabase) {
    try {
      const all = new Map(), shops = liveShops()
      for (let at = 0; at < 50 * PAGE; at += PAGE) {
        const { data, error } = await shopDb.from('products').select('*').or('is_active.is.null,is_active.eq.true').order('created_at', { ascending: false }).order('id').range(at, at + PAGE - 1)
        if (error || !data) return null // half a catalogue must never replace a full one
        for (const p of data) if (onSale(p)) all.set(String(p.id), p)
        if (data.length < PAGE) break
      }
      const open = await shops
      return [...all.values()].filter(p => inShop(p, open))
    } catch { return null }
  }
  return DEV ? ls('ms_prods', []) : null
}
// The newest version of a few products, straight from the database.
// → Map(id → product). An id that is missing was removed, hidden or is not approved. undefined = could not check (no connection).
export async function getProductsByIds(ids) {
  const want = [...new Set((ids || []).map(String))]
  if (!supabase) { const m = new Map((DEV ? ls('ms_prods', []) : []).map(p => [String(p.id), p])); return new Map(want.filter(id => onSale(m.get(id))).map(id => [id, m.get(id)])) }
  const ok = want.filter(id => isUuid(id) || /^\d{1,18}$/.test(id)), m = new Map()
  if (!ok.length) return m
  try {
    const shops = liveShops()
    for (let i = 0; i < ok.length; i += 100) {
      const { data, error } = await shopDb.from('products').select('*').in('id', ok.slice(i, i + 100))
      if (error || !data) return undefined
      for (const p of data) if (onSale(p)) m.set(String(p.id), p)
    }
    const open = await shops
    for (const [id, p] of m) if (!inShop(p, open)) m.delete(id)
    return m
  } catch { return undefined }
}
// Only the ids of everything customers can see now: a small, cheap check that finds deleted products even when a live update was missed.
// → Set(id), or undefined when it could not be checked
export async function getLiveIds() {
  if (!supabase) return new Set((DEV ? ls('ms_prods', []) : []).filter(onSale).map(p => String(p.id)))
  try {
    const all = new Set()
    for (let at = 0; at < 50 * PAGE; at += PAGE) {
      const { data, error } = await shopDb.from('products').select('id').or('is_active.is.null,is_active.eq.true').order('id').range(at, at + PAGE - 1)
      if (error || !data) return undefined
      for (const p of data) all.add(String(p.id))
      if (data.length < PAGE) break
    }
    return all
  } catch { return undefined }
}
// What changed in the shop since `since`? (supabase-foundation-v16.sql) A few bytes instead of the whole catalogue again.
// → { at, all, ids }: at = use this the next time, ids = products to look at, all = too much changed, load everything.
//   null = could not check, or the SQL is not installed yet (sinceOff() is then true and the old way is used)
let noSince = false
export const sinceOff = () => noSince
export async function catalogSince(since = null) {
  if (!supabase || noSince) return null
  try {
    const { data, error } = await shopDb.rpc('catalog_since', { p_since: since })
    if (missingFn(error)) noSince = true
    return !error && data?.at ? { at: data.at, all: !!data.all, ids: Array.isArray(data.ids) ? data.ids.map(String) : [] } : null
  } catch { return null }
}
export async function addProduct(p) {
  const row = { variants: [{ label: 'Standard', mult: 1 }], features: ['100% original product', 'Packed with care'], rating: null, reviews: 0, is_active: true, ...p }
  if (supabase) { const { data, error } = await supabase.from('products').insert(row).select().single(); if (error) throw error; return data }
  if (!DEV) throw new Error(NEEDS_SETUP)
  const n = { id: 'u' + Date.now(), emoji: '🛍️', ...row }; sv('ms_prods', [...ls('ms_prods', []), n]); return n
}
// ---------------- Auth ----------------
const NO_NET = 'No internet connection. Check your data and try again.'
const friendly = e => {
  const m = String(e?.message || '').toLowerCase()
  if (isLost(e) || e?.name === 'AuthRetryableFetchError') return e?.status >= 500 ? 'The server is busy. Please try again in a minute.' : NO_NET
  if (m.includes('invalid login')) return 'Wrong email or password.'
  if (m.includes('not confirmed')) return 'Please confirm your email first. Check your inbox.'
  if (m.includes('rate limit') || e?.status === 429) return 'Too many attempts. Please wait a few minutes and try again.'
  if (m.includes('already registered')) return 'This email is already registered. Please log in.'
  if (m.includes('different from the old') || m.includes('same password')) return 'Choose a password different from your old one.'
  if (m.includes('weak') || m.includes('at least')) return 'Password is too weak. Use at least 8 characters with letters and numbers.'
  return e?.message || 'Something went wrong. Please try again.'
}
const toUser = (u, admin = false) => {
  const mobile = u.user_metadata?.phone || ''
  return { id: u.id, name: u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split('@')[0] || 'Guest', phone: mobile || u.email, mobile, email: u.email, is_admin: admin }
}
// NOTE: is_admin here (and in the cached ms_user) is for showing/hiding UI only.
// Real protection is the database: RLS policies use is_admin() on the server, so a tampered flag grants nothing.
async function buildUser(au) {
  // The two lookups are independent, so they run at the same time (one round-trip instead of two).
  // Needs the "profiles" table (created by supabasesecurity.sql). If it is missing this is ignored.
  const [admin, prof] = await Promise.all([
    (async () => { try { const { data } = await supabase.from('admins').select('user_id').eq('user_id', au.id).maybeSingle(); return !!data } catch { return false } })(),
    (async () => { try { const { data } = await supabase.from('profiles').select('name,phone').eq('user_id', au.id).maybeSingle(); return data } catch { return null } })(),
  ])
  const u = toUser(au, admin)
  if (prof?.phone) { u.mobile = prof.phone; u.phone = prof.phone }
  sv('ms_user', u); return u
}
const localUser = (name, phone) => {
  if (!DEV) throw new Error(NEEDS_SETUP) // never a passwordless login in production
  const u = { id: 'local', name: name || 'Guest', phone }; sv('ms_user', u); return u
}

export async function signUp({ name, phone, email, password, redirectTo }) {
  name = str(name, 100); phone = str(phone, 20); email = mail(email)
  if (!supabase) return localUser(name, phone)
  const { data, error } = await supabase.auth.signUp({
    email, password, options: { data: { full_name: name, phone }, emailRedirectTo: redirectTo || window.location.origin },
  })
  if (error) {
    const e = new Error(friendly(error))
    // Supabase's email sending limit: lets callers try a plain log-in instead (the account may already exist)
    if (/already registered|user_already_exists/i.test(String(error.message) + String(error.code))) e.code = 'exists'
    else if (error.code === 'over_email_send_rate_limit' || /email rate limit|rate limit/i.test(String(error.message)) || error.status === 429) e.code = 'email_limit'
    throw e
  }
  // Supabase returns a user with no identities when the email already exists
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) { const e = new Error('This email is already registered. Please log in.'); e.code = 'exists'; throw e }
  if (!data.session) return { needsConfirm: true } // "Confirm email" is on: they must click the link we emailed
  return buildUser(data.user)
}
export async function signIn(email, password) {
  email = mail(email)
  if (!supabase) return localUser(email.split('@')[0], email)
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(friendly(error))
  return buildUser(data.user)
}
export async function resetPassword(email) {
  email = mail(email)
  if (!supabase) throw new Error('Password reset is unavailable right now.')
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
  if (error) throw new Error(friendly(error))
}
export async function updatePassword(password) {
  if (!supabase) throw new Error('Password reset is unavailable right now.')
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(friendly(error))
}
export async function signInWithGoogle(redirectTo) {
  if (!supabase) throw new Error('Google login is unavailable right now.')
  if (await goGoogle(redirectTo)) return // shows everymarkt.com at Google
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo || window.location.origin } })
  if (error) throw new Error(friendly(error))
}
// Who is logged in on this device? → the account, null = nobody, undefined = could not check (weak signal). "Could not check" is never "logged out".
const weak = e => isLost(e) || e?.name === 'AuthRetryableFetchError'
const authUser = async () => { try { const { data, error } = await supabase.auth.getSession(); return data?.session?.user || (weak(error) ? undefined : null) } catch (e) { return weak(e) ? undefined : null } }
export const sessionUser = (ms = 12000) => supabase ? Promise.race([authUser(), wait(ms)]) : Promise.resolve(null)
export async function restoreUser() {
  if (!supabase) return null
  const u = await authUser()
  return u ? buildUser(u) : u
}
export const isAdmin = u => !!u?.is_admin
export const getUser = () => ls('ms_user', null)
// Logging out always works, also without internet: the login leaves this phone even when the server cannot be told.
export const signOut = async () => {
  let ok = !supabase
  if (supabase) try { ok = await Promise.race([supabase.auth.signOut().then(r => !r?.error), wait(6000).then(() => false)]) } catch { /* no connection */ }
  if (!ok) try { const k = supabase.auth.storageKey; for (const x of ['', '-code-verifier', '-user']) localStorage.removeItem(k + x) } catch { /* storage unavailable */ }
  try { localStorage.removeItem('ms_user') } catch {}
}

// Saves name/phone to the "profiles" table (e.g. ask Google users for a phone at checkout).
// The id always comes from the signed-in session, and RLS enforces user_id = auth.uid() on the server.
export async function saveProfile(userId, { name, phone } = {}) {
  if (!supabase || !isUuid(userId)) return
  const { data: s } = await supabase.auth.getSession()
  if (s?.session?.user?.id !== userId) throw new Error('Please sign in again.')
  const { error } = await supabase.from('profiles').upsert({ user_id: userId, name: str(name, 100), phone: str(phone, 20), updated_at: new Date().toISOString() })
  if (error) throw error
  const u = getUser()
  if (u && u.id === userId) { if (phone) { u.mobile = str(phone, 20); u.phone = u.mobile } if (name) u.name = str(name, 100); sv('ms_user', u) }
}

// Fires after Google / email-confirmation redirects, password-recovery links and sign-out.
export function onAuthChange(cb) {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') return cb(null, event)
    if (event === 'SIGNED_OUT') { try { localStorage.removeItem('ms_user') } catch {} return cb(null, event) }
    // never await another supabase call inside this callback (it can deadlock), so defer it
    if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.user) setTimeout(() => buildUser(session.user).then(u => cb(u, event)).catch(() => {}), 0)
  })
  return () => data.subscription.unsubscribe()
}

// Every order attempt gets a key. The same cart sent again (lost reply, a second tap, the app closed and opened) carries the same key,
// and the database gives back the first order instead of making a second one (supabase-foundation-v16.sql).
const TRY_MS = 2 * 36e5
const newKey = () => { try { return crypto.randomUUID() } catch { const b = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = b.map(x => x.toString(16).padStart(2, '0')).join(''); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-') } }
let tries = null // also kept in memory: a private window may refuse to store it
function tryKey(what) {
  const sig = JSON.stringify(what), all = (tries || ls('pk_try', [])).filter(t => t && t.sig && Math.abs(Date.now() - t.at) < TRY_MS)
  let t = all.find(x => x.sig === sig)
  if (!t) all.push(t = { sig, key: newKey(), at: Date.now() })
  tries = all.slice(-5); sv('pk_try', tries); return t.key
}
const tryDone = key => { tries = (tries || []).filter(t => t.key !== key); sv('pk_try', tries) }
// Is supabase-foundation-v16.sql installed? Until it is, orders go the way they always did.
let noOnce = false
const missingFn = e => e?.code === 'PGRST202'

// Cash-on-Delivery order. Only {id, variant, qty}, the promo code and the address are sent.
// The database function place_order() prices the cart, applies the promo, checks and reduces stock,
// and creates the order number. Any total/price sent from the browser is ignored.
// The returned order holds the REAL total: show that one to the customer.
export async function placeOrder(o) {
  const items = (Array.isArray(o?.items) ? o.items : []).map(i => ({ id: i.id, variant: i.variant || null, qty: i.qty }))
  const promo = str(o?.promo ?? o?.promo_code ?? '', 40)
  const address = cleanAddr(o?.address)
  if (supabase && o?.user_id && o.user_id !== 'local') {
    if (!items.length) throw new Error('Your cart is empty.')
    const t0 = Date.now(), uid = String(o.user_id), args = { p_items: items, p_promo: promo, p_address: address, p_payment: 'Cash on Delivery' }
    const key = tryKey(['cod', uid, items, promo, address])
    let r = noOnce ? null : await supabase.rpc('place_order_once', { p_key: key, ...args })
    if (r && missingFn(r.error)) { noOnce = true; r = null }
    const keyed = !!r
    if (!r) r = await supabase.rpc('place_order', args)
    if (isLost(r.error)) {
      // the reply got lost, but the order may have arrived. Look before the customer orders the same things twice.
      const done = await settle(() => justPlaced(uid, items, t0), keyed ? [1200] : undefined) // with a key, tapping again is safe: no need to wait long
      if (done) { tryDone(key); return done }
      throw new Error(keyed ? 'Your connection dropped. Tap Place Order again when you have signal: you will never get the same order twice.' : done === null ? 'Your connection dropped and the order was not placed. Please try again.' : 'Your connection dropped. Check My orders first: if the order is there, do not place it again.')
    }
    if (r.error) throw new Error(friendlyOrder(r.error)) // never pretend an order succeeded
    tryDone(key); return r.data
  }
  if (!DEV) throw new Error('Please sign in to place an order.')
  // local demo mode (development only)
  const order = { id: 'o' + Date.now(), order_no: 'MSD' + (10000 + Math.floor(Math.random() * 89999)), status: 0, created_at: new Date().toISOString(), ...o }
  sv('ms_orders', [order, ...ls('ms_orders', [])]); return order
}
const cartSig = l => (Array.isArray(l) ? l : []).map(i => `${i.id}|${i.variant || ''}|${Number(i.qty) || 1}`).sort().join(';')
// → the order that was just made from this cart, or null
async function justPlaced(uid, items, since) {
  const { data, error } = await supabase.from('orders').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(3)
  if (error || !data) throw error || new Error('no answer')
  return data.find(x => new Date(x.created_at).getTime() > since - 20000 && (x.status || 0) === 0 && cartSig(x.items) === cartSig(items)) || null
}
const friendlyOrder = e => {
  const m = String(e?.message || '')
  // messages raised on purpose by place_order() are safe and useful to show
  if (/cart|stock|available|option|quantity|delivery details|deliver inside|Too many|sign in|total|choose|coupon|Bangladesh|pin your/i.test(m)) return m
  return 'Could not place your order. Please try again.'
}
export async function getOrders(uid) {
  // .eq('user_id') is defense in depth on top of the RLS policy
  if (supabase && uid && uid !== 'local') try { const { data, error } = await supabase.from('orders').select('*').eq('user_id', uid).order('created_at', { ascending: false }); if (!error) return data; return null } catch { return null } // null = could not load: the screen keeps the orders it already shows
  return DEV ? ls('ms_orders', []) : []
}

export async function getHero() {
  if (!supabase) return null
  try {
    const { data } = await shopDb.from('site_settings').select('value').eq('key', 'hero').maybeSingle()
    const s = (data?.value?.slides || []).filter(x => x.on !== false && (x.lines || '').trim())
    return s.length ? s.map(x => ({ lines: x.lines.split('\n').filter(Boolean).join('|'), chip: x.chip, emoji: x.emoji, image: x.image })) : null
  } catch { return null }
}

// Full hero config (slides + autoplay settings) controlled from the admin panel.
export async function getHeroFull() {
  if (!supabase) return null
  try {
    let v = null; const p = early.p; early.p = null // already on its way since the first file (heroEarly.js)
    if (p && Date.now() - early.t < 15000) try { v = await p } catch { /* ask in the normal way */ }
    if (!v) { const { data } = await shopDb.from('site_settings').select('value').eq('key', 'hero').maybeSingle(); v = data?.value || {} }
    setBrandCfg(v.brands)
    const slides = (v.slides || []).filter(x => x.on !== false && ((x.lines || '').trim() || (x.layout === 'full' && x.image))).map(x => ({ ...x, lines: String(x.lines || '').split('\n').map(l => l.trim()).filter(Boolean).join('|') }))
    return slides.length ? { slides, auto: v.auto !== false, speed: Math.min(10, Math.max(2, Number(v.speed) || 4)), products: v.products === true, px: v.px && typeof v.px === 'object' ? v.px : undefined } : null
  } catch { return null }
}

// Online payments (bKash / Nagad). The server prices the cart from the database and talks to the gateway;
// the browser only receives a payment-page URL to redirect to.
export async function startOnlinePayment({ provider, items, promo, address }) {
  if (!supabase) throw new Error('Online payment is unavailable right now.')
  const { data, error } = await supabase.functions.invoke('pay-create', {
    body: { provider, promo, address: cleanAddr(address), items: items.map(i => ({ id: i.id, variant: i.variant, qty: i.qty })) },
  })
  if (error) {
    let msg = ''
    try { msg = (await error.context.json()).error } catch { /* not JSON */ }
    throw new Error(msg || 'Could not start payment. Please try again.')
  }
  if (!data?.url) throw new Error('Could not start payment. Please try again.')
  // Only follow https payment URLs returned by the server
  if (!/^https:\/\//i.test(String(data.url))) throw new Error('Could not start payment. Please try again.')
  return data.url
}
export async function getOrderByNo(no) {
  if (!supabase) return null
  try {
    await supabase.auth.getSession()
    const { data } = await supabase.from('orders').select('*').eq('order_no', str(no, 40)).maybeSingle()
    return data || null
  } catch { return null }
}
// ---------------- Manual bKash payment ----------------
// Customer sends money to this number in the bKash app, then submits the Transaction ID. An admin verifies it.
export const BKASH = {
  number: '01805723581',
  mode: 'Send Money', // change to 'Payment' if this is a bKash Merchant number
  play: 'https://play.google.com/store/apps/details?id=com.bKash.customerapp',
}
// Android only: opens the bKash app, or its Play Store page if it is not installed.
export const bkashAppLink = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)
  ? 'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.bKash.customerapp;S.browser_fallback_url=' + encodeURIComponent(BKASH.play) + ';end'
  : null
// Creates the order AND records the TrxID in one database transaction (place_bkash_order), so nothing is saved unless it all succeeds.
// The server prices the cart; "amount" is only what the customer was shown, and is rejected if it differs.
export async function placeBkashOrder(o) {
  if (!supabase) throw new Error('Please sign in to pay with bKash.')
  const items = (Array.isArray(o?.items) ? o.items : []).map(i => ({ id: i.id, variant: i.variant || null, qty: i.qty }))
  if (!items.length) throw new Error('Your cart is empty.')
  const address = cleanAddr(o?.address)
  const args = { p_items: items, p_promo: str(o?.promo, 40), p_address: address, p_amount: Number(o?.amount) || 0, p_trx: str(o?.trx, 30), p_sender: str(o?.sender, 20) }
  // the money is already sent here, so this order must never get lost: one TrxID always leads to the same order
  const { data: s } = await supabase.auth.getSession(), uid = s?.session?.user?.id, key = tryKey(['bkash', uid, args.p_trx, items]), t0 = tries.find(t => t.key === key).at
  let r = noOnce ? null : await supabase.rpc('place_bkash_order_once', { p_key: key, ...args })
  if (r && missingFn(r.error)) { noOnce = true; r = null }
  if (!r) r = await supabase.rpc('place_bkash_order', args)
  const m = String(r.error?.message || '')
  if (r.error && uid && (isLost(r.error) || /transaction id.*(already|used)|(already|used).*transaction id/i.test(m))) {
    // lost reply, or "already used" because the first try did arrive: show that order
    const done = await settle(() => justPlaced(uid, items, t0 - 120000), isLost(r.error) ? undefined : [0, 1500])
    if (done) { tryDone(key); return done }
    if (isLost(r.error)) throw new Error('Your connection dropped. Do not send the money again. Tap Submit payment again with the same Transaction ID when you have signal.')
  }
  if (r.error) throw new Error(/Transaction ID|bKash number|amount|sign in|deliver inside/i.test(m) ? m : friendlyOrder(r.error))
  tryDone(key); return r.data
}
// Public shop info for the storefront (name, logo, cover, city only; never phone, NID or documents).
// Sellers cannot be contacted directly: every order goes through Everymarkt and our riders.
//
// → { [shopId]: shop } with a hidden `complete` flag, or null when nothing reliable came back.
//   complete = true : the full list from public_shops() (supabase-public-shops-v2.sql). Same answer for
//                     guests, customers, sellers and admins, so the screen can replace its list with it.
//   complete = false: an older setup read the tables directly. Row-level security hides shops the visitor
//                     does not own, so the answer may be partial: the screen must ADD it to what it has.
//   null            : network error / timeout. The screen keeps the names it already shows.
// An empty or partial answer must never wipe names the screen already has; that is what used to turn
// sellers into "Marketplace seller" for some visitors and some page loads.
const NOT_INSTALLED = /does not exist|schema cache|could not find the function/i
const shopMap = (rows, complete) => {
  const m = {}
  for (const x of Array.isArray(rows) ? rows : []) if (x && x.id && x.name && x.name !== 'Everymarkt Test Shop') m[x.id] = { id: x.id, name: x.name, logo_url: x.logo_url || null, cover_url: x.cover_url || null, slug: x.slug || null, city: x.city || null }
  Object.defineProperty(m, 'complete', { value: complete, enumerable: false })
  return m
}
export async function getShops() {
  if (!supabase) return null
  // 1. public_shops() (a weak signal is handled in lib/net.js: it is asked again by itself)
  try {
    const { data, error } = await shopDb.rpc('public_shops')
    if (!error && Array.isArray(data)) return shopMap(data, true)
    if (!NOT_INSTALLED.test(String(error?.message))) return null // installed but unreachable right now: keep what the screen shows
  } catch { return null } // older setup: use the tables below
  // 2. older setups only (run supabase-public-shops-v2.sql to stop needing this): merge every source
  const all = {}
  for (const t of ['shops_public', 'shops'])
    for (const cols of ['id,name,logo_url,cover_url,slug,city', 'id,name,logo_url,slug,city']) {
      try {
        let q = supabase.from(t).select(cols)
        if (t === 'shops') q = q.eq('status', 'approved')
        const { data, error } = await q
        if (!error && Array.isArray(data)) { Object.assign(all, shopMap(data, false)); break }
      } catch { /* try the next source */ }
    }
  return Object.keys(all).length ? shopMap(Object.values(all), false) : null
}
// ---------------- Marketplace features (deals, best sellers, notifications, follow, Q&A) ----------------
// A deal is "live" only while deal_ends_at is in the future. The server (pg_cron) puts the price back afterwards.
export const dealLive = p => !!(p && p.old_price && p.deal_ends_at && Number(p.old_price) > Number(p.price) && new Date(p.deal_ends_at).getTime() > Date.now())
export const dealPct = p => dealLive(p) ? Math.max(1, Math.round((1 - Number(p.price) / Number(p.old_price)) * 100)) : 0

export async function getBestSellers(limit = 12) {
  if (!supabase) return []
  try { const { data, error } = await shopDb.rpc('best_sellers', { p_limit: limit }); return error ? [] : (data || []).map(r => String(r.product_id)) } catch { return [] }
}
export async function getAlsoBought(id, limit = 8) {
  if (!supabase || !id) return []
  try { const { data, error } = await shopDb.rpc('also_bought', { p_id: String(id), p_limit: limit }); return error ? [] : (data || []).map(r => String(r.product_id)) } catch { return [] }
}
export async function getNotifications(uid) {
  if (!supabase || !isUuid(uid)) return []
  const { data, error } = await supabase.from('notifications').select('id,title,body,link,is_read,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return data || []
}
export async function markNotificationsRead(uid, ids) {
  if (!supabase || !isUuid(uid)) return
  let q = supabase.from('notifications').update({ is_read: true }).eq('user_id', uid).eq('is_read', false)
  if (ids?.length) q = q.in('id', ids)
  const { error } = await q; if (error) throw error
}
// Live: a new notification appears without reloading. Returns an unsubscribe function.
export function onNotification(uid, cb) {
  if (!supabase || !isUuid(uid)) return () => {}
  const ch = supabase.channel('notif-' + uid).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + uid }, e => e?.new && cb(e.new)).subscribe()
  return () => { try { supabase.removeChannel(ch) } catch { /* already closed */ } }
}
export async function getFollowing(uid) {
  if (!supabase || !isUuid(uid)) return []
  const { data, error } = await supabase.from('shop_follows').select('shop_id').eq('user_id', uid)
  if (error) throw error
  return (data || []).map(r => r.shop_id)
}
export async function setFollow(uid, shopId, on) {
  if (!supabase || !isUuid(uid) || !isUuid(shopId)) throw new Error('Please sign in.')
  if (on) { const { error } = await supabase.from('shop_follows').insert({ user_id: uid, shop_id: shopId }); if (error && error.code !== '23505') throw error }
  else { const { error } = await supabase.from('shop_follows').delete().eq('user_id', uid).eq('shop_id', shopId); if (error) throw error }
}
export async function getFollowerCount(shopId) {
  if (!supabase || !isUuid(shopId)) return null
  try { const { data, error } = await shopDb.rpc('shop_follower_count', { p_shop: shopId }); return error ? null : Number(data) } catch { return null }
}
export async function getQuestions(productId) {
  if (!supabase || !isUuid(productId)) return []
  try { const { data, error } = await supabase.from('product_questions').select('id,question,answer,user_name,created_at,answered_at').eq('product_id', productId).order('created_at', { ascending: false }).limit(30); return error ? [] : (data || []) } catch { return [] }
}
export async function askQuestion(uid, productId, text) {
  if (!supabase || !isUuid(uid) || !isUuid(productId)) throw new Error('Please sign in to ask a question.')
  const question = str(text, 300)
  if (question.length < 5) throw new Error('Write your question (at least 5 characters).')
  const t0 = Date.now(), cols = 'id,question,answer,user_name,created_at,answered_at'
  const { data, error } = await supabase.from('product_questions').insert({ product_id: productId, user_id: uid, question }).select(cols).single()
  if (isLost(error)) {
    const q = await settle(async () => { const r = await supabase.from('product_questions').select(cols).eq('product_id', productId).order('created_at', { ascending: false }).limit(20); if (r.error) throw r.error; return r.data.find(x => x.question === question && new Date(x.created_at).getTime() > t0 - 120000) || null })
    if (q) return q
    throw new Error('Your connection dropped. ' + (q === null ? 'Please send your question again.' : 'Look if your question is there before you send it again.'))
  }
  if (error) throw new Error(/up to 10/i.test(error.message) ? error.message : 'Could not send your question. Please try again.')
  return data
}
// Shareable product link: /p/<name>/<id>. WhatsApp and Facebook show the photo, the name and the price with it (worker/pages.js).
// Older links (/?p=<id>) keep working.
export const productUrl = p => { try { return location.origin + (isUuid(String(p.id)) ? prodPath(p) : '/?p=' + encodeURIComponent(p.id)) } catch { return '' } }

// ---------------- Returns & refunds ----------------
export const RETURN_DAYS = 14
export const RETURN_REASONS = ['Damaged or broken', 'Wrong item sent', 'Not as described', 'Missing parts or items', 'Expired or poor quality', 'Changed my mind', 'Other']
export const RETURN_STEPS = ['Requested', 'Approved', 'Received', 'Completed']
export const returnStep = r => r?.status === 'rejected' ? -1 : Math.max(0, ['requested', 'approved', 'received', 'completed'].indexOf(r?.status))
export const returnLabel = r => !r ? '' : r.status === 'rejected' ? 'Not approved' : r.status === 'completed' ? (r.kind === 'replace' ? 'Replaced' : 'Refunded') : RETURN_STEPS[returnStep(r)]
// Buyer Policy: a change is asked for within 1 day of receiving the product (same hour on the next day).
// orders.delivered_at comes from supabase-policies-v13.sql. Orders delivered before that file was run have no delivery time:
// they keep the old rule (RETURN_DAYS from the order date), which is what those customers were promised.
export const RETURN_HOURS = 24
const returnEnds = o => { const d = o?.delivered_at ? new Date(o.delivered_at).getTime() : NaN; return Number.isFinite(d) ? d + RETURN_HOURS * 36e5 : new Date(o?.created_at).getTime() + RETURN_DAYS * 864e5 }
export const canReturn = o => !!o && (o.status || 0) === 3 && isUuid(String(o.id)) && Date.now() < returnEnds(o)
// → "5 hours left", "40 minutes left" or "9 days left"
export const returnLeft = o => { const m = Math.max(0, Math.ceil((returnEnds(o) - Date.now()) / 6e4)), t = (n, w) => `${n} ${w}${n === 1 ? '' : 's'} left`; return m < 60 ? t(m, 'minute') : m <= 2880 ? t(Math.floor(m / 60), 'hour') : t(Math.ceil(m / 1440), 'day') }
const RCOLS = 'id,order_id,order_no,items,kind,reason,details,refund_to,amount,status,seller_response,admin_note,refund_amount,created_at,updated_at'
export async function getMyReturns(uid) {
  if (!supabase || !isUuid(uid)) return []
  const { data, error } = await supabase.from('return_requests').select(RCOLS).eq('user_id', uid).order('created_at', { ascending: false }).limit(100)
  if (error) throw error
  return data || []
}
// The server re-reads the order: prices, quantities and the seller come from the database, not from here.
export async function requestReturn({ order, items, kind, reason, details, refundTo }) {
  if (!supabase) throw new Error('Returns are unavailable right now.')
  const list = (Array.isArray(items) ? items : []).map(i => ({ id: String(i.id), variant: i.variant || null, qty: Math.max(1, parseInt(i.qty, 10) || 1) }))
  if (!list.length) throw new Error('Choose at least one item to return.')
  const { data, error } = await supabase.rpc('request_return', { p_order: String(order?.id || ''), p_items: list, p_kind: kind === 'replace' ? 'replace' : 'refund', p_reason: str(reason, 80), p_details: str(details, 600) || null, p_refund_to: str(refundTo, 20) || null })
  if (isLost(error)) {
    const t0 = Date.now(), r = await settle(async () => { const q = await supabase.from('return_requests').select(RCOLS).eq('order_id', String(order?.id || '')).order('created_at', { ascending: false }).limit(1); if (q.error) throw q.error; return q.data.find(x => new Date(x.created_at).getTime() > t0 - 180000) || null })
    if (r) return r
    throw new Error(r === null ? 'Your connection dropped and your request was not sent. Please try again.' : 'Your connection dropped. Open this order again: if the return is there, it was sent.')
  }
  if (error) {
    const m = String(error.message || '')
    if (/function .* does not exist|schema cache/i.test(m)) throw new Error('Returns are not set up yet. Please contact support.')
    throw new Error(/return|order|item|reason|refund|sign in|delivered|window|support/i.test(m) ? m : 'Could not send your request. Please try again.')
  }
  return Array.isArray(data) ? data[0] : data
}
// ---------------- Live delivery map ----------------
// The rider's live position for the customer's own order, only while the parcel is out for delivery.
// Returns null when there is nothing to show (not on the way yet, courier order, or the update is not installed).
export async function myRiderLocation(orderId) {
  if (!supabase || !isUuid(String(orderId))) return null
  try { const { data, error } = await supabase.rpc('my_rider_location', { p_order: String(orderId) }); return error ? null : data || null } catch { return null }
}
// ---------------- Delivery pricing + coupons (supabase-marketplace-v5.sql) ----------------
// Delivery prices (Admin → Promotions) and whether riders still ask for the customer's code.
// Cached on the device so the cart shows the right prices instantly, then refreshed.
export async function getDeliveryCfg() {
  if (!supabase) return null
  try {
    const { data, error } = await supabase.from('site_settings').select('key,value').in('key', ['delivery', 'rider_ops'])
    if (error || !data) return null
    const m = Object.fromEntries(data.map(r => [r.key, r.value || {}]))
    const v = { ...(m.delivery || {}), require_code: m.rider_ops ? m.rider_ops.require_code !== false : false }
    sv('pk_dcfg', v); return v
  } catch { return null }
}
export const cachedDeliveryCfg = () => ls('pk_dcfg', null)

const couponErr = e => {
  const m = String(e?.message || '')
  if (/does not exist|schema cache|could not find the function/i.test(m)) return 'Coupons are not set up yet.'
  if (isLost(e)) return 'No internet connection. Try again.'
  return m && m.length < 160 && !/violates|row-level|syntax|pgrst|relation|column/i.test(m) ? m : 'Could not apply the coupon. Try again.'
}
// Checks the code against the cart on the server and remembers it for the next Cash on Delivery order.
// → { code, discount, free_delivery, shop_id, title }
export async function applyCoupon(code, items) {
  if (!supabase) throw new Error('Coupons are unavailable right now.')
  const c = str(code, 20).toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (c.length < 3) throw new Error('Enter a coupon code.')
  const list = (Array.isArray(items) ? items : []).map(i => ({ id: String(i.id), variant: i.variant || null, qty: i.qty }))
  const { data, error } = await supabase.rpc('apply_coupon', { p_code: c, p_items: list })
  if (error) throw new Error(couponErr(error))
  // hardening v6 returns a refused code as { error } (so the server can count wrong guesses)
  if (!data || data.error) throw new Error(couponErr({ message: data?.error || '' }))
  return data
}
export async function clearCoupon() {
  if (!supabase) return
  try { await supabase.rpc('clear_cart_coupon') } catch { /* nothing to clear */ }
}
// Public coupons: store-wide ones plus those of the given shops
export async function getPublicCoupons(shopIds = []) {
  if (!supabase) return []
  const ids = [...new Set(shopIds.filter(isUuid))]
  try { const { data, error } = await supabase.rpc('public_coupons', { p_shops: ids.length ? ids : null }); return error ? [] : (data || []) } catch { return [] }
}