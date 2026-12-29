import { version as REACT_V, memo, startTransition, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as api from './api'
// named on purpose: if api.js is older than this file the build stops with an error, instead of going live with product checks that do nothing
import { getProducts as readProducts, getProductsByIds as readByIds, getLiveIds } from './api'
// styles.css holds the base theme and, at the end, the store's extra layers (they must come last)
import './styles.css'
// Everymarkt v6 design layer (logo orange, marketplace layout). Loaded last so it wins over the older layers.
import './theme.css'
import { HUB, RIDER_KM, deliveryFor, kmTxt, okLL, havKm, modeOf, orderZone, ZONE, setDeliveryCfg, safeUrl, etaMin, seenAgo, fresh } from './lib/zone.js'
import { makeIndex, narrowIn, norm, searchIn, suggestIn } from './lib/search.js'
import { Narrow, Nothing, ReadChips, SearchBox, TopSearch } from './lib/SearchBits.jsx'
import { LiveMap, loadLeaflet, usePoll } from './lib/LiveMap.jsx'
import { axesOf, byLabel, firstPick, hasOpts, isColour, linePic, matches, needsPick, optStock, picIndex, pickValue } from './lib/options.js'
import { OptionPicker, ProductInfo } from './lib/ProductOptions.jsx'
import { PolicyAgree, PolicyDoc, PolicyLink, SiteFooter } from './lib/Policies.jsx'
import { ReportLink, visible } from './lib/Report.jsx'
import { GetApp, GetAppBar, appLink } from './lib/GetApp.jsx'
import { blend, createMixer, kindOf } from './lib/mix.js'
import { inLook, looks, pageOfLook } from './lib/looks.js'
import { FIXED, HOME, catBySlug, catPage, depPage, lookPage, prodPage, prodPath, routeOf, shopPage, shopSlug } from './lib/pages.js'
import { setHead } from './lib/head.js'
import { link, plainTap } from './lib/link.js'
import './lib/pages.css'
import { brandName, brandOf, named, topBrands } from './lib/brands.js'
import { BrandPick, BrandRow, shopCards, ShopRow, useBrandCfg } from './lib/HomeRows.jsx'
import { LARGE, small } from './lib/small.js'
import { BigCard, SmallCard, WaitCards } from './lib/LookCards.jsx'
import { HeroMix, useHeroMix } from './lib/HeroMix.jsx'
import { about, boxShape, fills, imgSet, phoneOf } from './lib/heroPic.js'
import './lib/hero.css'

const taka = n => '৳' + Math.round(n).toLocaleString()
// image download priority: React 19 knows fetchPriority, older React passes the lowercase HTML attribute through
const FPK = parseInt(REACT_V, 10) >= 19 ? 'fetchPriority' : 'fetchpriority'
const fp = v => (v ? { [FPK]: v } : null)
const NONE = [] // shared empty list: keeps memoised children from redrawing
// Older shared product links look like /?p=<id>: remember the id, then tidy the address bar.
const DEEP = (() => { try { const u = new URL(location.href), p = u.searchParams.get('p'); if (p) { u.searchParams.delete('p'); history.replaceState(history.state, '', u.pathname + u.search + u.hash) } return p } catch { return null } })()
// Links in our emails look like /?o=<order number>: they open that order.
const DEEPO = (() => { try { const u = new URL(location.href), o = u.searchParams.get('o'); if (o) { u.searchParams.delete('o'); history.replaceState(history.state, '', u.pathname + u.search + u.hash) } const v = o || (api.AUTH_RETURN && sessionStorage.getItem('pk_order')); sessionStorage.removeItem('pk_order'); return v && /^[\w#-]{2,40}$/.test(v) ? v : null } catch { return null } })()
// Public policy links: /?policy=buyer and /?policy=seller
const DEEPP = (() => { try { const u = new URL(location.href), p = u.searchParams.get('policy'); if (p == null) return null; u.searchParams.delete('policy'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); return p === 'seller' ? 'seller' : 'buyer' } catch { return null } })()

// ===== Every page has an address of its own (src/lib/pages.js) =====
// START: the page this visit begins with. A link from Google or WhatsApp opens that page at once, and "back" goes back to where the customer came from.
const START = DEEP ? { k: 'p', id: String(DEEP), name: '' } : DEEPP ? { k: 'pol', who: DEEPP } : routeOf(location.pathname)
const BOOT = Math.random().toString(36).slice(2) // marks the steps of this visit in the browser's history; after a reload the address says which page it was
// → the screen for an address. 'open': it can only be shown when the products, categories or shops are there.
const screenOf = r => {
  if (r.k === 'look') { const c = r.look.b ? (brandName(r.look.b) ? { id: '~b' + r.look.b, name: brandName(r.look.b), look: r.look } : null) : pageOfLook(r.look); return c ? { s: 'category', c } : r.look.b ? { s: 'open', r } : { s: 'home' } }
  if (r.k === 'deals') return { s: 'search', q: '', f: { ...F0, deal: true } }
  if (r.k === 'cats') return { s: 'categories' }
  if (r.k === 'pol') return { s: 'policies', who: r.who }
  return r.k === 'home' ? { s: 'home' } : { s: 'open', r }
}
const LANDS = new Set(['open', 'category', 'shop', 'search', 'policies']) // opened straight from Google or a shared link: the phone shows the bar with Home, Categories and Cart here too
const catName = c => (c.look?.who && !c.look.s ? depPage(c.look.who).name : c.name) // "For women" on a card is the page Women’s Fashion
// → address, title and text of the screen that is open. Cart, orders and account have no address of their own: those pages are private.
const OWN = { categories: 'categories', policies: 1 }, PRIVATE = { cart: 'Cart', checkout: 'Checkout', payment: 'Payment', orders: 'My orders', tracking: 'Order status', profile: 'My account', wishlist: 'Wishlist', notifications: 'Notifications', auth: 'Log in', search: 'Search' }
const pageOf = (cur, cats) => {
  const { s } = cur
  if (s === 'category') return cur.c.look ? lookPage(cur.c) : catPage(cur.c, cats)
  if (s === 'product') return prodPage(cur.p)
  if (s === 'shop' && cur.shop?.id) return shopPage(cur.shop)
  if (s === 'search' && !cur.q && cur.f?.deal) return FIXED.deals
  if (OWN[s]) return FIXED[s === 'policies' ? (cur.who === 'seller' ? 'seller' : 'buyer') + '-policy' : OWN[s]]
  return PRIVATE[s] ? { ...HOME, title: PRIVATE[s] + ' | Everymarkt' } : HOME
}

// ===== Delivery zone (Bahaddarhat hub, Chattogram): shared with admin, rider and seller apps =====
// ≤ 4 km: an Everymarkt rider delivers · 4–30 km: Pathao or a partner courier delivers (see src/lib/zone.js)
const OUT_MSG = 'Sorry, we deliver inside Bangladesh only. Pin your delivery location on the map.'
const PIN_MSG = 'Pin your delivery location on the map so we can price your delivery.'
const feeTxt = d => d.fee == null ? 'Not available' : d.free ? 'Free' : '৳' + d.fee
const NAV = [['home', 'home', 'Home'], ['categories', 'grid', 'Categories'], ['cart', 'bag', 'Cart'], ['orders', 'receipt', 'Orders'], ['profile', 'user', 'Profile']]
const TABS = NAV.map(n => n[0])
const STEPS = ['Order Placed', 'Processing', 'Out for Delivery', 'Delivered']
const PAYS = [['Cash on Delivery', 'Pay when you receive', '💵'], ['bKash', 'Send money, then enter your TrxID', '🌸']] // Nagad and card come back here when they really work: ['Nagad', 'Pay with Nagad', '🟠'], ['Debit/Credit Card', 'Visa, Mastercard', '💳']
const SORTS = { pop: ['Popular', (a, b) => (b.reviews || 0) - (a.reviews || 0)], new: ['Newest', (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)], lo: ['Price: Low → High', (a, b) => a.price - b.price], hi: ['Price: High → Low', (a, b) => b.price - a.price], rate: ['Top rated', (a, b) => (+b.rating || 0) - (+a.rating || 0) || (+b.reviews || 0) - (+a.reviews || 0)] }
const RIPPLE = '.enav .en-tabs button,.oc,.nt-i,.store.link,.wl-skip,.wl-bars button,.bshop,.cc,.btn,.fab,.add,.cat,.card,.pay,.menu,.ib,.tabs button,.chips button,.var button,.heart,.qty button,.promo button,.social'
const NOMOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// graceful API wrapper: never throws, returns fallback
const safe = async (fn, fb = null) => { try { return await fn() } catch { return fb } }
const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage full / blocked */ } }
// big writes (the whole catalogue) wait until the phone is idle, so they never stall a scroll or a tap
const idle = fn => { try { if (typeof requestIdleCallback === 'function') return void requestIdleCallback(fn, { timeout: 2000 }) } catch { /* fall back */ } setTimeout(fn, 0) }
const PayLogo = ({ k }) => {
  const box = { width: 64, height: 44, borderRadius: 12, flex: 'none', display: 'block', boxShadow: '0 4px 10px #e04a1422' }
  const t = { fontFamily: 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif' }
  if (k === 1) return <svg style={box} viewBox="0 0 64 44" role="img" aria-label="bKash"><rect width="64" height="44" rx="12" fill="#ea580c" /><path d="M9 9l9 3-4 8z" fill="#fff" opacity=".9" /><path d="M9 9l5 11-8 2z" fill="#ffe2d1" /><text x="34" y="29" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800" fontStyle="italic" style={t}>bKash</text></svg>
  if (k === 2) return <svg style={box} viewBox="0 0 64 44" role="img" aria-label="Nagad"><defs><linearGradient id="ng" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F7941D" /><stop offset="1" stopColor="#ED1C24" /></linearGradient></defs><rect width="64" height="44" rx="12" fill="url(#ng)" /><circle cx="14" cy="22" r="6" fill="none" stroke="#fff" strokeWidth="3" /><text x="40" y="27" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="800" style={t}>Nagad</text></svg>
  if (k === 3) return <svg style={box} viewBox="0 0 64 44" role="img" aria-label="Card"><rect width="64" height="44" rx="12" fill="#1a1f71" /><circle cx="25" cy="22" r="10" fill="#EB001B" /><circle cx="39" cy="22" r="10" fill="#F79E1B" /><path d="M32 13.7a10 10 0 0 1 0 16.6 10 10 0 0 1 0-16.6z" fill="#FF5F00" /></svg>
  return <svg style={box} viewBox="0 0 64 44" role="img" aria-label="Cash on delivery"><rect width="64" height="44" rx="12" fill="#1f8a54" /><rect x="12" y="12" width="40" height="20" rx="4" fill="#fff" opacity=".95" /><circle cx="32" cy="22" r="6" fill="#1f8a54" /><text x="32" y="26" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="800" style={t}>৳</text><circle cx="17" cy="22" r="1.8" fill="#1f8a54" /><circle cx="47" cy="22" r="1.8" fill="#1f8a54" /></svg>
}
const devId = () => { let d = readLS('ms_dev', null); if (!d) { d = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'd' + Date.now() + Math.random().toString(36).slice(2); writeLS('ms_dev', d) } return d }
const realUid = u => (u?.id && u.id !== 'local' ? u.id : null)

/* ---------- Liquid button skin: injected once, layered on top of styles.css ---------- */
const POP = '.add,.fab,.qty button,.ib'
const LP = { x: 0, y: 0, t: 0 } // last tap / click position, shared by the liquid effects
// true while the window is at least this wide; follows rotation and resizing. Used for parts that only exist on big screens,
// so phones never build them at all.
const useWide = (q = '(min-width:1100px)') => {
  const [w, setW] = useState(() => typeof matchMedia === 'function' && matchMedia(q).matches)
  useEffect(() => { if (typeof matchMedia !== 'function') return; const m = matchMedia(q), f = () => setW(m.matches); f(); m.addEventListener?.('change', f); return () => m.removeEventListener?.('change', f) }, [q])
  return w
}
const lite = () => NOMOTION || document.documentElement.classList.contains('lite')
// "Added to cart": the product picture flies in an arc to the cart button, which then bounces (Web Animations API, compositor only)
function flyToCart(src) {
  try {
    if (lite() || Date.now() - LP.t > 1500 || !Element.prototype.animate) return
    const tgt = [...document.querySelectorAll('.enav button[data-k="cart"],.ib[aria-label="Open cart"]')].find(el => el.offsetParent !== null && el.getBoundingClientRect().width > 0)
    if (!tgt) return
    const r = tgt.getBoundingClientRect(), dx = r.left + r.width / 2 - LP.x, dy = r.top + r.height / 2 - LP.y
    const f = document.createElement('i'); f.className = 'fly'; f.style.cssText = `left:${LP.x - 24}px;top:${LP.y - 24}px`
    if (src) { const im = new Image(); im.src = src; im.alt = ''; im.decoding = 'async'; f.appendChild(im) }
    document.body.appendChild(f)
    const a = f.animate([{ transform: 'translate3d(0,0,0) scale(.6)', opacity: 0 }, { transform: 'translate3d(0,0,0) scale(1.05)', opacity: 1, offset: .12 }, { transform: `translate3d(${dx * .45}px,${dy * .45 - 90}px,0) scale(.85)`, offset: .5 }, { transform: `translate3d(${dx}px,${dy}px,0) scale(.2)`, opacity: .4 }], { duration: 720, easing: 'cubic-bezier(.45,0,.55,1)' })
    a.onfinish = a.oncancel = () => { f.remove(); tgt.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28,.82)' }, { transform: 'scale(.9,1.12)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }) }
  } catch { /* decoration only */ }
}

/* Delegated listeners power the liquid feel everywhere: ripple, pointer-tracking light and squish-pop (no per-component handlers) */
// Keeps the UI smooth on weak phones / heavy load:
//  - pauses every animation while the tab is hidden
//  - weak devices (<=4 cores / <=4 GB / data saver) start in "lite" mode (no blur, no ambient animation)
//  - a frame-rate watchdog switches to lite mode if the first seconds run below ~30 fps
function usePerf() {
  useEffect(() => {
    const root = document.documentElement
    const pref = readLS('pk_lite', null) // set by the Data saver switch in Profile
    const weak = pref === true || (pref == null && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || !!navigator.connection?.saveData))
    if (weak) root.classList.add('lite')
    // 'lite-user' = the customer switched Data saver on themselves (only then the glass nav bar turns solid too)
    if (pref === true) root.classList.add('lite-user')
    if (pref === false) return () => {}
    const vis = () => root.classList.toggle('paused', document.hidden)
    document.addEventListener('visibilitychange', vis)
    let raf = 0, boot = 0, last = 0, n = 0, bad = 0
    if (!weak && !NOMOTION) {
      const tick = t => {
        if (last) { const d = t - last; if (d < 500) { n++; if (d > 45) bad++ } }
        last = t
        if (n >= 120) { if (bad / n > 0.3) root.classList.add('lite'); return }
        raf = requestAnimationFrame(tick)
      }
      boot = setTimeout(() => { raf = requestAnimationFrame(tick) }, 2500) // skip start-up jank
    }
    return () => { document.removeEventListener('visibilitychange', vis); clearTimeout(boot); cancelAnimationFrame(raf) }
  }, [])
}
// Splash logo sizes are inline: they apply on the very first paint, so the logo card never
// jumps or overflows while the app's extra styles are still being added after a refresh.
const SPLASH = {
  card: { width: 'auto', maxWidth: '86vw', minWidth: 0, padding: 'clamp(14px,4vw,20px) clamp(20px,6vw,30px)', margin: '0 auto 12px', boxSizing: 'border-box' },
  lk: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 },
  img: { display: 'block', width: 'clamp(52px,14.5vw,76px)', height: 'auto', aspectRatio: '1 / 1', objectFit: 'contain', borderRadius: '22%' },
  wm: { display: 'block', fontSize: 'clamp(19px,5.6vw,30px)', fontWeight: 800, lineHeight: 1, letterSpacing: '-.5px', whiteSpace: 'nowrap' },
}
function useLiquid() {
  useEffect(() => {
    // the extra styles now live at the end of styles.css (loaded with this file, before the first paint)
    if (NOMOTION) return
    const light = (el, e) => {
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', e.clientX - r.left + 'px'); el.style.setProperty('--my', e.clientY - r.top + 'px')
    }
    const down = e => {
      LP.x = e.clientX; LP.y = e.clientY; LP.t = Date.now()
      const el = e.target.closest?.(RIPPLE)
      if (!el || el.disabled) return
      const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = document.createElement('span')
      s.className = 'rp'
      s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`
      el.appendChild(s)
      s.addEventListener('animationend', () => s.remove(), { once: true })
      light(el, e)
      if (el.matches(POP)) {
        el.classList.remove('lq-pop'); void el.offsetWidth; el.classList.add('lq-pop')
        el.addEventListener('animationend', ev => { if (ev.animationName === 'lqPop') el.classList.remove('lq-pop') }, { once: true })
      }
    }
    let raf = 0
    const move = e => {
      if (e.pointerType !== 'mouse' || raf) return
      raf = requestAnimationFrame(() => { raf = 0; const el = e.target.closest?.(RIPPLE); if (el && !el.disabled) light(el, e) })
    }
    document.addEventListener('pointerdown', down, { passive: true })
    document.addEventListener('pointermove', move, { passive: true })
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('pointermove', move); cancelAnimationFrame(raf) }
  }, [])
}

// Picture warm-up: start downloading pictures before they are needed, so they are already in the browser cache when shown.
const warmed = new Set()
const saveData = () => { try { return !!navigator.connection?.saveData } catch { return false } }
const warm = urls => { if (saveData()) return; for (const u of urls) { if (!u || warmed.has(u)) continue; warmed.add(u); try { const im = new Image(); im.decoding = 'async'; im.src = u } catch { /* ignore */ } } }
// eager = the first products on screen: load at once with high priority (no lazy wait); the rest stay lazy.
// Star rating drawn with one gradient (no images, no extra nodes): --r is the rating out of 5
const Stars = ({ v, n }) => <span className="stars" style={{ '--r': Math.max(0, Math.min(5, +v || 0)) }} role="img" aria-label={`${(+v).toFixed(1)} out of 5 stars${n ? `, ${n} reviews` : ''}`}><i aria-hidden="true">★★★★★</i>{n > 0 && <em>{n > 999 ? (n / 1000).toFixed(1) + 'k' : n}</em>}</span>
const Pic = memo(({ p, big, eager }) => <div className={big ? 'big' : 'pic'}>{p.image_url ? <img src={small(p.image_url, big ? LARGE : undefined)} alt={p.name} loading={eager ? 'eager' : 'lazy'} {...fp(eager ? 'high' : big ? undefined : 'low')} decoding="async" /> : p.emoji || '🛍️'}</div>)
const imgsOf = p => { const a = Array.isArray(p.images) ? p.images.filter(Boolean) : []; return a.length ? a : p.image_url ? [p.image_url] : [] }
const SV = (d, extra) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}{extra}</svg>
const clampT = (s, x, y, w, h) => { const mx = (s - 1) * w / 2, my = (s - 1) * h / 2; return { s, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) } }
// Full-screen photo viewer: pinch / double-tap / wheel to zoom, drag to pan, swipe for next photo, swipe down or Esc to close
const Lightbox = ({ list, start, name, onClose }) => {
  const [i, setI] = useState(start), [t, setT] = useState({ s: 1, x: 0, y: 0, a: true })
  const box = useRef(null), pts = useRef(new Map()), g = useRef({}), tt = useRef(t), ir = useRef(i)
  tt.current = t; ir.current = i
  const close = () => onClose(ir.current)
  const dims = () => { const r = box.current?.getBoundingClientRect(); return r ? { w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 } : { w: 1, h: 1, cx: 0, cy: 0 } }
  const zoomTo = (s, px, py, a = true) => {
    const d = dims(), c = tt.current; s = Math.max(1, Math.min(5, s)); const k = s / c.s, qx = px - d.cx, qy = py - d.cy
    setT({ ...clampT(s, qx - (qx - c.x) * k, qy - (qy - c.y) * k, d.w, d.h), a })
  }
  const go = n => { setI(k => (k + n + list.length) % list.length); setT({ s: 1, x: 0, y: 0, a: true }) }
  const pick = n => { setI(n); setT({ s: 1, x: 0, y: 0, a: true }) }
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1) }
    const ov = document.body.style.overflow; document.body.style.overflow = 'hidden'; addEventListener('keydown', k)
    return () => { document.body.style.overflow = ov; removeEventListener('keydown', k) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- keys are bound once while the viewer is open
  const down = e => {
    e.currentTarget.setPointerCapture?.(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); const c = tt.current
    if (pts.current.size === 2) { const [p, q] = [...pts.current.values()]; g.current.pinch = { d: Math.hypot(p.x - q.x, p.y - q.y) || 1, s: c.s }; g.current.one = null }
    else if (pts.current.size === 1) g.current.one = { x: e.clientX, y: e.clientY, tx: c.x, ty: c.y, moved: false }
  }
  const move = e => {
    if (!pts.current.has(e.pointerId)) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); const d = dims(), c = tt.current
    if (pts.current.size === 2 && g.current.pinch) {
      const [p, q] = [...pts.current.values()], s = Math.max(1, Math.min(5, g.current.pinch.s * Math.hypot(p.x - q.x, p.y - q.y) / g.current.pinch.d))
      const k = s / c.s, qx = (p.x + q.x) / 2 - d.cx, qy = (p.y + q.y) / 2 - d.cy
      return setT({ ...clampT(s, qx - (qx - c.x) * k, qy - (qy - c.y) * k, d.w, d.h), a: false })
    }
    const o = g.current.one; if (!o) return
    const dx = e.clientX - o.x, dy = e.clientY - o.y
    if (Math.abs(dx) + Math.abs(dy) > 8) o.moved = true
    if (c.s > 1) setT({ ...clampT(c.s, o.tx + dx, o.ty + dy, d.w, d.h), a: false })
  }
  const up = e => {
    if (!pts.current.delete(e.pointerId)) return
    if (pts.current.size === 1) { const [p] = [...pts.current.values()], c = tt.current; g.current.pinch = null; g.current.one = { x: p.x, y: p.y, tx: c.x, ty: c.y, moved: true }; return }
    if (pts.current.size) return
    g.current.pinch = null; const o = g.current.one; g.current.one = null; if (!o) return
    const dx = e.clientX - o.x, dy = e.clientY - o.y, c = tt.current
    if (!o.moved) { const now = Date.now(); if (now - (g.current.tap || 0) < 300) { g.current.tap = 0; zoomTo(c.s > 1.02 ? 1 : 2.5, e.clientX, e.clientY) } else g.current.tap = now; return }
    if (c.s <= 1.02) {
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4 && list.length > 1) go(dx < 0 ? 1 : -1)
      else if (dy > 90 && dy > Math.abs(dx) * 1.4) close()
    }
  }
  const step = f => { const d = dims(); zoomTo(tt.current.s * f, d.cx, d.cy) }
  return createPortal(<div className="lb" role="dialog" aria-modal="true" aria-label={(name || 'Product') + ' photos'}>
    <div className="lb-top"><b>{i + 1} / {list.length}</b><div className="lb-acts">
      <button className="lb-btn" aria-label="Zoom out" onClick={() => step(1 / 1.6)}>{SV(<path d="M5 12h14" />)}</button>
      <button className="lb-btn" aria-label="Zoom in" onClick={() => step(1.6)}>{SV(<path d="M5 12h14M12 5v14" />)}</button>
      <button className="lb-btn" aria-label="Close" autoFocus onClick={close}>{SV(<path d="M6 6l12 12M18 6 6 18" />)}</button></div></div>
    <div className="lb-mid">
      <div className="lb-stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={e => zoomTo(tt.current.s * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY, false)}>
        <img className={'lb-img' + (t.a ? ' a' : '')} src={small(list[i], LARGE)} alt={name || ''} draggable="false" style={{ transform: `translate(${t.x}px,${t.y}px) scale(${t.s})` }} /></div>
      {list.length > 1 && <><button className="lb-btn lb-nav l" aria-label="Previous photo" onClick={() => go(-1)}>{SV(<path d="M15 5l-7 7 7 7" />)}</button><button className="lb-btn lb-nav r" aria-label="Next photo" onClick={() => go(1)}>{SV(<path d="M9 5l7 7-7 7" />)}</button></>}</div>
    {list.length > 1 && <div className="lb-bot">{list.map((u, n) => <button key={n} className={n === i ? 'on' : ''} aria-label={'Photo ' + (n + 1)} onClick={() => pick(n)}><img src={small(u)} alt="" draggable="false" /></button>)}</div>}
  </div>, document.body)
}
// Product page photos: large image (tap to open full screen + zoom) and a thumbnail strip
// Product photos: a swipeable strip (native scroll-snap, so swiping is smooth on every phone).
// Every photo is shown whole (object-fit: contain) whatever its shape; tap opens the full-screen viewer.
const Gallery = ({ p, show = -1 }) => {
  const list = useMemo(() => imgsOf(p), [p]), [k, setK] = useState(0), [open, setOpen] = useState(false), trk = useRef(null), raf = useRef(0)
  useEffect(() => { setK(0); setOpen(false); trk.current?.scrollTo({ left: 0 }) }, [p.id])
  useEffect(() => { warm(list.map(u => small(u, LARGE))) }, [list])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  // phone rotated / window resized: keep the same photo centred (scroll position is in pixels)
  const kR = useRef(0); kR.current = k
  useEffect(() => {
    const el = trk.current; if (!el || typeof ResizeObserver === 'undefined') return
    let w = el.clientWidth
    const ro = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; el.scrollTo({ left: kR.current * w }) } })
    ro.observe(el); return () => ro.disconnect()
  }, [list.length])
  const n = list.length
  const goTo = (i, smooth = true) => { const el = trk.current; if (!el) return; i = (i + n) % n; setK(i); el.scrollTo({ left: i * el.clientWidth, behavior: smooth && !NOMOTION ? 'smooth' : 'auto' }) }
  // a colour was chosen: slide to its photo
  useEffect(() => { if (show >= 0 && show < n) goTo(show) }, [show]) // eslint-disable-line react-hooks/exhaustive-deps
  // which photo is in view: read once per frame while scrolling
  const onScroll = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => { const el = trk.current; if (!el || !el.clientWidth) return; const i = Math.round(el.scrollLeft / el.clientWidth); if (i !== k && i >= 0 && i < n) setK(i) }) }
  if (!n) return <Pic p={p} big />
  const key = e => { if (e.key === 'ArrowRight') { e.preventDefault(); goTo(k + 1) } else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(k - 1) } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } }
  return <div className="gal">
    <div className="gbox">
      <div className="gtrk" ref={trk} onScroll={onScroll} role="region" aria-roledescription="carousel" aria-label={`${p.name} photos`} tabIndex={0} onKeyDown={key}>
        {list.map((u, i) => <button type="button" key={i} className="gsl" aria-label={`Photo ${i + 1} of ${n}, open full screen`} tabIndex={-1} onClick={() => setOpen(true)}>{i === 0 && small(u) !== u && <img src={small(u)} alt="" aria-hidden="true" decoding="async" draggable="false" />}<img src={small(u, LARGE)} alt={i === 0 ? p.name : ''} loading={i < 2 ? 'eager' : 'lazy'} {...fp(i === 0 ? 'high' : undefined)} decoding="async" draggable="false" /></button>)}
      </div>
      {n > 1 && <><button type="button" className="gnav prev" aria-label="Previous photo" onClick={() => goTo(k - 1)}><Icon n="back" /></button><button type="button" className="gnav next" aria-label="Next photo" onClick={() => goTo(k + 1)}><Icon n="chev" /></button><span className="gcnt" aria-hidden="true">{k + 1} / {n}</span></>}
      <span className="gzoom" aria-hidden="true">{SV(<><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2M11 8.5v5M8.5 11h5" /></>)}</span>
    </div>
    {n > 1 && <div className="gth" role="group" aria-label="Choose a photo">{list.map((u, i) => <button type="button" key={i} className={i === k ? 'on' : ''} aria-label={'Photo ' + (i + 1)} aria-current={i === k} onClick={() => goTo(i)}><img src={small(u)} alt="" loading="lazy" decoding="async" draggable="false" /></button>)}</div>}
    {open && <Lightbox list={list} start={k} name={p.name} onClose={i => { setOpen(false); goTo(i, false) }} />}</div>
}
// Brand-aware icon: the 🛡️ emoji (or an image URL) renders as the real Everymarkt logo mark
// Small illustrations for empty states and order-status banner (inline SVG, brand colors)
const CartArt = () => (
  <svg viewBox="0 0 120 120" width="1em" height="1em" role="img" aria-label="Empty cart" style={{ display: 'block' }}>
    <defs>
      <linearGradient id="caa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e05d20" /><stop offset="1" stopColor="#f26a35" /></linearGradient>
      <linearGradient id="cab" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffede3" /><stop offset="1" stopColor="#fdba8c" /></linearGradient>
      <linearGradient id="cac" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6fd39a" /><stop offset="1" stopColor="#2fa86a" /></linearGradient>
    </defs>
    <path d="M14 30 h16 l10 46 h46 l10 -34 H36" fill="none" stroke="url(#caa)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M36 42 h60 l-9 34 H44 z" fill="url(#cab)" opacity=".9" />
    <circle cx="50" cy="94" r="8" fill="url(#caa)" /><circle cx="82" cy="94" r="8" fill="url(#caa)" />
    <circle cx="50" cy="94" r="3" fill="#fff" /><circle cx="82" cy="94" r="3" fill="#fff" />
    <path d="M66 14 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="#f26a35" opacity=".8" />
    <path d="M100 20 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" fill="#e05d20" opacity=".6" />
  </svg>
)
const OrdersArt = () => (
  <svg viewBox="0 0 120 120" width="1em" height="1em" role="img" aria-label="No orders yet" style={{ display: 'block' }}>
    <defs>
      <linearGradient id="oaa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e05d20" /><stop offset="1" stopColor="#f26a35" /></linearGradient>
      <linearGradient id="oab" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffede3" /><stop offset="1" stopColor="#fdba8c" /></linearGradient>
      <linearGradient id="oac" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6fd39a" /><stop offset="1" stopColor="#2fa86a" /></linearGradient>
    </defs>
    <g strokeLinejoin="round">
      <path d="M60 34 L96 50 V82 L60 98 L24 82 V50 Z" fill="#e0621f" />
      <path d="M60 34 L96 50 V82 L60 98 Z" fill="url(#oaa)" />
      <path d="M60 34 L96 50 L60 66 L24 50 Z" fill="url(#oab)" />
      <path d="M60 34 L78 42 L42 58 L24 50 Z" fill="#fff" opacity=".55" />
    </g>
    <path d="M60 66 V98" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
    <path d="M94 16 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="#f26a35" opacity=".8" />
    <path d="M16 28 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" fill="#e05d20" opacity=".6" />
  </svg>
)
const NotifArt = () => (
  <svg viewBox="0 0 120 120" width="1em" height="1em" role="img" aria-label="No notifications yet" style={{ display: 'block' }}>
    <defs>
      <linearGradient id="nfa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e05d20" /><stop offset="1" stopColor="#f26a35" /></linearGradient>
      <linearGradient id="nfb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffede3" /><stop offset="1" stopColor="#fdba8c" /></linearGradient>
      <linearGradient id="nfc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff7a9c" /><stop offset="1" stopColor="#ff3358" /></linearGradient>
    </defs>
    <ellipse cx="60" cy="104" rx="26" ry="5" fill="#e0621f" opacity=".12" />
    <path d="M60 18c-17 0-28 13-28 30v20c0 6-4 10-8 14h72c-4-4-8-8-8-14V48c0-17-11-30-28-30z" fill="url(#nfa)" />
    <path d="M60 18c-17 0-28 13-28 30v20c0 6-4 10-8 14h36z" fill="url(#nfb)" opacity=".9" />
    <path d="M44 30c4-4 9-6 14-6" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".7" />
    <path d="M50 86a10 10 0 0 0 20 0z" fill="#d9480f" />
    <circle cx="60" cy="13" r="5" fill="#d9480f" />
    <circle cx="88" cy="30" r="11" fill="url(#nfc)" stroke="#fff" strokeWidth="3" />
    <path d="M10 52l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f26a35" opacity=".7" />
    <path d="M100 74l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#e05d20" opacity=".6" />
  </svg>
)
const Glyph = ({ v }) => (v === '🛡️' || v === '🛡' || /^(https?:|\/|art:)/.test(v || '')) ? <img src={/^(https?:|\/)/.test(v) ? v : '/logo-mark.webp?v=4'} alt="" decoding="async" draggable="false" /> : <>{v}</>
// Category logos: modern line icons picked from the category name (custom image icons set by admin still win)
const CAT_SVG = {
  clothes: <path d="M8 3 3 6l2 4 3-1.5V21h8V8.5L19 10l2-4-5-3a4 4 0 0 1-8 0z" />,
  electronics: <><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M2 19.5h20" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  shoes: <><path d="M3 17V8l4 2c1 1.5 3 2 5 2l1.5 1.5c1 .8 4 1 6.5 2.3V17z" /><path d="M3 17h18v2H3zM9 12.5l1.2-1.6M12 14l1.2-1.6" /></>,
  watch: <><rect x="7" y="6.5" width="10" height="11" rx="3" /><path d="M9 6.5 9.7 3h4.6l.7 3.5M9 17.5l.7 3.5h4.6l.7-3.5M12 10v2.2l1.6 1" /></>,
  beauty: <><rect x="9" y="12" width="6" height="9" rx="1.2" /><path d="M10 12V9h4v3M10.5 9l1-5.5 3 2.5-.5 3" /></>,
  bag: <><path d="M5 8h14l1 13H4z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></>,
  jewelry: <><path d="M6 3h12l4 6-10 12L2 9z" /><path d="M2 9h20M9 3 7 9l5 12 5-12-2-6" /></>,
  glasses: <><circle cx="6.5" cy="14" r="3.5" /><circle cx="17.5" cy="14" r="3.5" /><path d="M10 14h4M3 14l1.5-6M21 14l-1.5-6" /></>,
  home: <><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10M10 20v-6h4v6" /></>,
  kitchen: <><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1.5-3 4-3 7h3" /></>,
  grocery: <><path d="M3 10h18l-2 10H5z" /><path d="M8 10l3-6M16 10l-3-6" /></>,
  toys: <><rect x="3" y="12" width="8" height="8" rx="1.5" /><rect x="13" y="12" width="8" height="8" rx="1.5" /><rect x="8" y="3" width="8" height="8" rx="1.5" /></>,
  gaming: <><path d="M7 8h10a4 4 0 0 1 4 4.5l-.6 4a2.2 2.2 0 0 1-3.8 1.2L15 16H9l-1.6 1.7a2.2 2.2 0 0 1-3.8-1.2l-.6-4A4 4 0 0 1 7 8z" /><path d="M8 11v3M6.5 12.5h3M15.5 11.5h.01M17.5 13.5h.01" /></>,
  sports: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.6 5.6c3 2.4 3 10.4 0 12.8M18.4 5.6c-3 2.4-3 10.4 0 12.8" /></>,
  books: <path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z" />,
  health: <><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M12 8v8M8 12h8" /></>,
  auto: <><path d="M4 15l1.5-5a2 2 0 0 1 2-1.5h9a2 2 0 0 1 2 1.5L20 15v4h-3v-2H7v2H4z" /><path d="M4 15h16M7.5 12.5h.01M16.5 12.5h.01" /></>,
  pets: <><circle cx="6" cy="10" r="2" /><circle cx="10" cy="6" r="2" /><circle cx="14" cy="6" r="2" /><circle cx="18" cy="10" r="2" /><path d="M12 12c3 0 5 3 5 5.5 0 1.8-1.5 2.5-3 2-.8-.3-1.3-.5-2-.5s-1.2.2-2 .5c-1.5.5-3-.2-3-2C7 15 9 12 12 12z" /></>,
  grid: <><rect x="3" y="3" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" /></>,
}
const CAT_RULES = [
  [/phone|mobile|tablet/i, 'phone'], [/shoe|sneaker|footwear|sandal|boot|slipper/i, 'shoes'], [/watch|clock/i, 'watch'],
  [/cloth|fashion|apparel|wear|shirt|dress|garment|saree|panjabi|punjabi|t-?shirt/i, 'clothes'],
  [/electronic|gadget|appliance|laptop|computer|camera|headphone|audio|speaker|\btvs?\b/i, 'electronics'],
  [/toy|baby|\bkids?\b|child/i, 'toys'], [/beauty|cosmetic|makeup|make-up|skin|perfume|fragrance|grooming/i, 'beauty'],
  [/\bbags?\b|handbag|luggage|wallet|backpack/i, 'bag'], [/jewel|ornament|\bgold\b|\brings?\b|necklace/i, 'jewelry'],
  [/glass|eyewear|sunglass|accessor/i, 'glasses'], [/home|furniture|decor|living|bedding/i, 'home'],
  [/kitchen|cook|dining|restaurant|food/i, 'kitchen'], [/grocer|fruit|vegetable|supermarket|snack|beverage|drink/i, 'grocery'],
  [/game|gaming|console/i, 'gaming'], [/sport|fitness|gym|outdoor|cricket|football/i, 'sports'],
  [/book|stationer|office|education|school/i, 'books'], [/health|medic|pharma|wellness|vitamin/i, 'health'],
  [/\bcars?\b|auto|vehicle|\bbikes?\b|motor/i, 'auto'], [/\bpets?\b/i, 'pets'],
]
// each category name is matched against the rules once, then remembered (the home row redraws often)
const KIND = new Map()
const catKind = n => { const s = String(n || ''); if (KIND.has(s)) return KIND.get(s); let r0 = null; for (const [r, k] of CAT_RULES) if (r.test(s)) { r0 = k; break } KIND.set(s, r0); return r0 }
const CatIcon = memo(({ c }) => {
  const ic = c?.icon, k = catKind(c?.name)
  if (/^(https?:|\/)/.test(ic || '')) return <Glyph v={ic} />
  if (!k && ic && ic !== '🛍️') return <Glyph v={ic} />
  return <svg className="cico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{CAT_SVG[k || 'grid']}</svg>
})
const ICONS = {
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></>,
  store: <><path d="M4 9l1.5-5h13L20 9" /><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5 12v8h14v-8" /><path d="M10 20v-5h4v5" /></>,
  bike: <><circle cx="5.5" cy="17" r="3" /><circle cx="18.5" cy="17" r="3" /><path d="M5.5 17l4-7h5l4 7M9.5 10L8 7H5.5M14.5 10l1.5-3h2.5" /></>,
  bolt: <path d="M13 2.5L4.8 13.2h6.1L10 21.5l8.2-10.7h-6.1L13 2.5z" />,
  wallet: <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a1 1 0 0 1 1 1v2" /><path d="M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z" /><circle cx="16.5" cy="13.5" r="1.2" /></>,
  spark: <path d="M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2L12 19.5l-2.2-6.3L3.5 11l6.3-2.2L12 2.5z" />,
  shield: <><path d="M12 3l7 3v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6l7-3z" /><path d="M9 12l2.2 2.2L15.5 10" /></>,
  truck: <><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H13v11H3V6.5z" /><path d="M13 9h4l3 3.2V16h-7V9z" /><circle cx="7.5" cy="17.5" r="1.8" /><circle cx="16.5" cy="17.5" r="1.8" /></>,
  box: <><path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2L12 3z" /><path d="M4 7.2l8 4.3 8-4.3M12 11.5V21" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  pin: <><path d="M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10z" /><circle cx="12" cy="11" r="2.2" /></>,
  card: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10.5h18M7 15h3" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  logout: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M15 8l4 4-4 4M19 12H9" /></>,
  chev: <path d="M9 6l6 6-6 6" />,
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1v-8z" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" /><path d="M9 8h6M9 12h6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M4 7l8 6 8-6" /></>,
  phone: <><rect x="7" y="2.8" width="10" height="18.4" rx="2.6" /><path d="M10.5 18h3" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M3 3l18 18" /><path d="M6.5 7.6A16 16 0 0 0 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1M10.6 5.1C11 5 11.5 5 12 5c6.4 0 10 7 10 7a16 16 0 0 1-2.4 3.2" /><path d="M9.9 10a3 3 0 0 0 4.1 4.1" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h10" />, back: <path d="M15 5l-7 7 7 7" />, search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  share: <><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1" /></>,
  call: <path d="M5 4h3.5l1.7 4.3-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L20 15.5V19a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z" />,
  ret: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  bag: <><path d="M6 8h12l-1 11H7L6 8z" /><path d="M9 8a3 3 0 0 1 6 0" /></>, camera: <><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.6" /></>, sliders: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
}
const Icon = ({ n }) => <svg className="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[n]}</svg>
const GoogleG = () => <svg className="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" /><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" /><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" /><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" /></svg>
const Steps = ({ n }) => <div className="stp">{['Cart', 'Details', 'Payment'].map((l, i) => <div key={l} className={i <= n ? 'on' : ''}><i>{i < n ? '✓' : i + 1}</i><span>{l}</span></div>)}</div>
// tel: links only ever get digits and one leading + (same rule as the rider and seller apps)
const telHref = p => { const n = String(p || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '').slice(0, 16); return n.length >= 6 ? 'tel:' + n : '' }
const copyText = async (t, say, msg) => {
  try { await navigator.clipboard.writeText(t) }
  catch { try { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove() } catch { return say('Could not copy. Please copy it by hand.') } }
  say(msg)
}
const BkashPay = ({ total: total0, cart: cart0, promo, addr, back, say, onDone }) => {
  const [{ total, cart }] = useState({ total: total0, cart: cart0 }) // fixed once this page opens: the customer may be sending this amount right now
  const [trx, setTrx] = useState(''), [from, setFrom] = useState(addr.phone || ''), [busy, setBusy] = useState(false)
  const amt = Number(total), amtTxt = Number.isInteger(amt) ? String(amt) : amt.toFixed(2), app = api.bkashAppLink()
  const submit = async () => {
    const t = trx.replace(/\s/g, '').toUpperCase()
    if (!/^[A-Z0-9]{8,12}$/.test(t)) return say('Enter the Transaction ID from your bKash SMS (8 to 12 letters/numbers)', 3200)
    if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(from.replace(/[\s-]/g, ''))) return say('Enter the bKash number you paid from (01XXXXXXXXX)', 3200)
    setBusy(true)
    try { onDone(await api.placeBkashOrder({ items: cart, promo, address: addr, amount: amt, trx: t, sender: from })) }
    catch (e) { const m = e?.message || 'Could not submit. Please try again.'; say(/available|stock/i.test(m) ? m + ' If you already sent the money, keep your TrxID and contact us for a refund.' : m, /available|stock|connection/i.test(m) ? 9000 : 3500); setBusy(false) }
  }
  return <><Hdr title="Pay with bKash" back={back} /><div className="scr narrow bk">
    <div className="bk-hero"><small>Amount to send</small><b>৳{amtTxt}</b><span>Your order is placed after you submit the TrxID</span>
      <button className="bk-mini" onClick={() => copyText(amtTxt, say, 'Amount copied')}>Copy amount</button></div>
    <div className="bk-card"><PayLogo k={1} /><div className="bk-num"><small>bKash number · {api.BKASH.mode}</small><b>{api.BKASH.number}</b></div>
      <button className="bk-copy" onClick={() => copyText(api.BKASH.number, say, 'Number copied')}>Copy</button></div>
    {app && <a className="bk-app" href={app}>Open bKash app</a>}
    <ol className="bk-steps"><li>Open the bKash app and choose <b>{api.BKASH.mode}</b>.</li><li>Send exactly <b>৳{amtTxt}</b> to <b>{api.BKASH.number}</b>.</li><li>Copy the <b>Transaction ID (TrxID)</b> from the confirmation SMS and enter it below.</li></ol>
    <label className="lbl">Transaction ID (TrxID)<input className="inp bk-trx" placeholder="e.g. 9G7A5B3C2D" value={trx} onChange={e => setTrx(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" spellCheck="false" maxLength={14} /></label>
    <label className="lbl">bKash number you paid from<input className="inp" type="tel" inputMode="tel" placeholder="01XXXXXXXXX" value={from} onChange={e => setFrom(e.target.value)} autoComplete="tel" /></label>
    <div className="note">🔒 We confirm your payment before your order is prepared. This usually takes a few minutes.</div>
    <button className="btn" disabled={busy} onClick={submit}>{busy ? <i className="spin" /> : 'Submit payment'}</button>
  </div></>
}
// Toast: owns its own state, so showing a message redraws only this bubble, not the whole store.
function Toast({ api: r }) {
  const [m, setM] = useState(''), t = useRef(0)
  useEffect(() => {
    const o = r.current
    o.fn = (msg, ms) => { clearTimeout(t.current); setM(msg); t.current = setTimeout(() => setM(''), ms) }
    if (o.pend) { const [a, b] = o.pend; o.pend = null; o.fn(a, b) } // a message sent while the splash screen was up
    return () => { clearTimeout(t.current); o.fn = null }
  }, [r])
  return m ? <div className="toast" role="status">{m}</div> : null
}
const Hdr = ({ title, back, right, H = 'h1' }) => <div className="hdr"><button className="ib" aria-label="Back" onClick={back}><Icon n="back" /></button><H className="ht">{title}</H>{right || <span className="ib ghost" />}</div>
const Heart = ({ on, toggle, inl }) => <button className={'heart' + (on ? ' on' : '') + (inl ? ' inl' : '')} aria-label="Wishlist" aria-pressed={on} onClick={e => { e.stopPropagation(); toggle() }}>{on ? '♥' : '♡'}</button>

function Money({ v }) {
  const [n, setN] = useState(v), from = useRef(v)
  useEffect(() => {
    if (NOMOTION) { setN(v); from.current = v; return }
    const a = from.current, t0 = performance.now(); let r
    const f = t => { const k = Math.min(1, (t - t0) / 450); setN(a + (v - a) * (1 - Math.pow(1 - k, 3))); if (k < 1) r = requestAnimationFrame(f); else from.current = v }
    r = requestAnimationFrame(f); return () => cancelAnimationFrame(r)
  }, [v])
  return taka(n)
}

const HERO_BG = { purple: ['#d9480f', '#f05722', '#ff8a4c'], pink: ['#c63f10', '#f05722', '#ffa66e'], ocean: ['#0b2a5b', '#1f6fd1', '#38c6e0'], sunset: ['#7a1f2b', '#e8542f', '#ffb347'], forest: ['#0d3b2e', '#1f8a5b', '#7bd88f'], night: ['#0f0c0a', '#1f1b18', '#e04a14'] }
const heroBg = x => {
  if (x.bg === 'custom' && /^#[0-9a-f]{6}$/i.test(x.c1 || '') && /^#[0-9a-f]{6}$/i.test(x.c2 || '')) return `linear-gradient(120deg,${x.c1},${x.c2})`
  const c = HERO_BG[x.bg] || HERO_BG.purple
  return `linear-gradient(120deg,${c[0]},${c[1]} 70%,${c[2]})`
}
// Home hero: every slide (text, button, link, colours, picture) and the autoplay speed are set in the admin panel.
// Mobile: swipe left/right, tap anywhere to open the slide's link, pauses while touched, no autoplay with reduced motion.
// The banner settings are fetched once per visit and kept on the device, so the real banner shows instantly
// (no default banner flashing first) and going back to Home never downloads them again.
// Only when there is no uploaded banner at all (or it cannot be loaded): one plain slide, without any offer or code.
const HERO0 = { slides: [{ chip: '', lines: 'Everything|you need', emoji: '🛡️' }], auto: false, speed: 4 }
let heroMem = null, heroAt = 0
const ARS = {} // measured shapes (width / height) of pictures the settings say nothing about
// a saved banner from an older version (or a broken save) must never crash Home: no slides → default banner
const okHero = h => (h && Array.isArray(h.slides) && h.slides.length && h.slides.every(x => x && typeof x === 'object') ? { ...h, slides: h.slides.map(x => ({ ...x, lines: String(x.lines ?? '') })), speed: Math.min(10, Math.max(2, +h.speed || 4)) } : null)
const MIX = { mix: 1, lines: '' }
// very first visit: a calm orange space in the banner's shape until the settings are here (no other banner flashing first, no jump)
const WAIT = { slides: [{ wait: 1, lines: '', cta: '' }], auto: false, speed: 4 }
function BannerImpl({ shop, go, open, cats, prods }) {
  const [cfg, setCfg] = useState(() => okHero(heroMem) || okHero(readLS('pk_hero', null)) || WAIT)
  // mv: the slide on screen, the one that just left, the direction (1 = to the next one)
  const [mv, setMv] = useState({ cur: 0, was: -1, d: 1 }), [side, setSide] = useState(0), [hold, setHold] = useState(false), [inView, setInView] = useState(true), sw = useRef(null), box = useRef(null)
  const cfgR = useRef(cfg); cfgR.current = cfg
  useEffect(() => {
    if (heroMem && Date.now() - heroAt < 120000) return
    let on = true
    api.getHeroFull().then(h => {
      heroAt = Date.now(); const v = okHero(h) || HERO0; heroMem = v
      if (h) writeLS('pk_hero', h); else try { localStorage.removeItem('pk_hero') } catch { /* storage unavailable */ }
      if (on && JSON.stringify(cfgR.current) !== JSON.stringify(v)) { setCfg(v); setMv({ cur: 0, was: -1, d: 1 }) }
    }).catch(() => { if (on) setCfg(c => (c === WAIT ? HERO0 : c)) })
    return () => { on = false }
  }, [])
  const small = !useWide('(min-width:600px)'), mixed = useHeroMix(prods, cfg.products !== true), ready = !!mixed // the slide with products: only when it is switched on in Admin
  const list = useMemo(() => { const l = small ? cfg.slides.map(x => (x.image ? { ...x, image: phoneOf(x) } : x)) : cfg.slides; return ready ? [...l, MIX] : l }, [cfg, small, ready])
  const n = list.length, cur = mv.cur % n, el = () => box.current?.firstChild
  const to = (k, d) => setMv(m => { const c = ((k % n) + n) % n; return c === m.cur % n ? m : { cur: c, was: m.cur % n, d } })
  // The first picture has the line for itself; the next one follows when it is there. Slides nobody looked at cost no mobile data.
  const [seen, setSeen] = useState(() => new Set([0])), [warm, setWarm] = useState(false), done = useRef(new Set())
  useEffect(() => { const t = setTimeout(() => setWarm(true), 2500); return () => clearTimeout(t) }, [])
  useEffect(() => { const nx = (cur + 1) % n; setSeen(s => (s.has(cur) && (!warm || s.has(nx)) ? s : new Set(warm ? [...s, cur, nx] : [...s, cur]))) }, [cur, n, warm])
  useEffect(() => { setSeen(new Set([0])); done.current = new Set() }, [list])
  const got = k => { done.current.add(k); if (k === 0) setWarm(true) }
  // Picture shapes are saved with the banner. Only older pictures without a saved shape are measured (a wide one beside text is shown whole).
  const [ars, setArs] = useState(() => ({ ...ARS })), px = cfg.px, shapeOf = x => (x.image ? about(x.image, px)?.r || ars[x.image] : undefined)
  const [later, setLater] = useState(false)
  useEffect(() => { const t = setTimeout(() => setLater(true), 1500); return () => clearTimeout(t) }, [])
  useEffect(() => {
    let on = true
    list.forEach((x, k) => {
      if ((!seen.has(k) && !later) || !x.image || about(x.image, px)?.r || ARS[x.image] !== undefined) return
      const im = new Image(), done = v => { ARS[x.image] = v; if (on) setArs(a => (a[x.image] === v ? a : { ...a, [x.image]: v })) }
      im.decoding = 'async'
      im.onload = () => done((im.naturalWidth || 1) / (im.naturalHeight || 1))
      im.onerror = () => done(1)
      im.src = x.image
    })
    return () => { on = false }
  }, [list, seen, later, px])
  // autoplay stops while the banner is scrolled off screen or the tab is hidden (no work nobody can see)
  useEffect(() => {
    const el = box.current; if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 })
    io.observe(el); return () => io.disconnect()
  }, [])
  const reduce = NOMOTION
  useEffect(() => {
    if (!cfg.auto || n < 2 || hold || reduce || !inView) return
    // the next slide comes when its picture is there (at most 6 seconds later): never an empty banner on a slow line
    let t, late = 0; const nx = (cur + 1) % n, tick = () => { if (document.hidden || (list[nx]?.image && !done.current.has(nx) && late++ < 20)) t = setTimeout(tick, 300); else to(nx, 1) }
    t = setTimeout(tick, cfg.speed * 1000)
    return () => clearTimeout(t)
  }, [cur, n, list, cfg.auto, cfg.speed, hold, reduce, inView]) // eslint-disable-line react-hooks/exhaustive-deps
  const live = x => x.cta !== '' || !!x.link
  const act = x => {
    if (x.mix) return go('search', { q: '', sort: 'rel', quiet: 1 })
    const l = String(x.link || '')
    if (l.startsWith('cat:')) { const c = (cats || []).find(c => String(c.id) === l.slice(4)); if (c) return go('category', { c }) }
    else if (l.startsWith('prod:')) { const p = (prods || []).find(p => String(p.id) === l.slice(5)); if (p) return open(p) }
    else if (l.startsWith('url:')) { const u = l.slice(4); if (/^https?:\/\//i.test(u)) { let own = false; try { own = new URL(u).hostname.replace(/^www\./, '') === location.hostname.replace(/^www\./, '') } catch { /* not a link */ } return void (own ? location.assign(u) : window.open(u, '_blank', 'noopener,noreferrer')) } }
    shop('categories')
  }
  // Swiping: the slide follows the finger (only a CSS variable changes, React does not work during the move), its neighbour comes along.
  const drag = v => el()?.style.setProperty('--dx', v + 'px')
  const down = e => { if (e.button) return; clearTimeout(sw.t); sw.current = { x: e.clientX, y: e.clientY, m: false, h: null, dx: 0, at: e.timeStamp, w: el()?.clientWidth || 300 }; setHold(true) }
  const move = e => {
    const s = sw.current; if (!s || s.up) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) s.m = true
    if (s.h === null && s.m) { s.h = n > 1 && Math.abs(dx) > Math.abs(dy); if (s.h) { el()?.classList.add('drag'); try { el()?.setPointerCapture(e.pointerId) } catch { /* the pointer is gone */ } setSeen(q => (q.has((cur + 1) % n) && q.has((cur - 1 + n) % n) ? q : new Set([...q, (cur + 1) % n, (cur - 1 + n) % n]))) } }
    if (!s.h) return
    s.dx = Math.max(-s.w, Math.min(s.w, dx)); drag(s.dx); const d = dx < 0 ? 1 : -1; if (s.d !== d) { s.d = d; setSide(d) }
  }
  const up = (e, off) => {
    setHold(false); const s = sw.current; if (!s || s.up) return; s.up = true; setTimeout(() => { s.m = false }, 60); if (!s.h) return
    const fast = Math.abs(s.dx) / Math.max(1, e.timeStamp - s.at) > .45, go = !off && (Math.abs(s.dx) > Math.min(80, s.w * .22) || (fast && Math.abs(s.dx) > 24)), b = el()
    b?.classList.remove('drag')
    if (go) { b?.style.setProperty('--d0', s.dx + 'px'); drag(0); setSide(0); to(cur + s.d, s.d) } else { drag(0); sw.t = setTimeout(() => setSide(0), 320) }
  }
  const step = d => { el()?.style.setProperty('--d0', '0px'); to(cur + d, d) }
  const x0 = list[cur]
  // one shape for all slides (heroPic.js), known before the first picture is loaded: the page never jumps
  const box1 = boxShape(list.filter(x => x.image && (x.layout === 'full' || x.layout === 'cover' || shapeOf(x) >= 1.25)).map(x => shapeOf(x) || (small ? 1.5 : 3.2)), small)
  const pic = (x, k, cls, alt) => <img className={cls} alt={alt} {...imgSet(x.image, px, small)} src={x.image} decoding="async" draggable="false" onLoad={() => got(k)} onError={() => got(k)} {...fp(k === 0 ? 'high' : undefined)} />
  const cl = k => (k === cur ? ' on' + (mv.was >= 0 ? ' in' : '') : k === mv.was % n && mv.was >= 0 && !side ? ' was' : '') + (side && k === ((cur + side) % n + n) % n && k !== cur ? ' nb' : '')
  return <div className="bw" ref={box} role="region" aria-roledescription="carousel" aria-label="Offers">
    <div className={'banner hb' + (live(x0) ? ' lk' : '')} style={{ '--ar': box1.toFixed(3), '--d': mv.d, '--nb': side }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={e => { if (sw.current) sw.current.m = true; up(e, true) }} onPointerLeave={e => { if (sw.current && !sw.current.up && !sw.current.h) up(e, true) }} onClick={() => { if (!sw.current?.m && live(x0)) act(x0) }}>
      {list.map((x, k) => {
        if (x.wait) return <div key="wait" className="bs full on wt" aria-hidden="true" />
        if (x.mix) return <div key="mix" className={'bs mx' + cl(k)} aria-hidden={k !== cur} aria-label={`Slide ${k + 1} of ${n}`}><HeroMix items={mixed} on={k === cur} go={() => act(x)} /></div>
        const r = shapeOf(x), cov = x.layout === 'cover' && !!x.image, art = x.image || x.emoji || '🛡️', btn = x.cta === undefined ? 'Shop Now' : x.cta
        // A picture fills the banner when its shape is close to it (at most a small edge is cut). Otherwise all of it is shown, on a blurred copy.
        const wide = !!x.image && x.layout !== 'cover' && (x.layout === 'full' || r >= 1.25), fit = !r || fills(r, box1)
        const ld = seen.has(k)
        if (wide) return <div key={k} className={'bs full' + (fit ? ' fit' : '') + cl(k)} style={{ background: heroBg(x) }} aria-hidden={k !== cur} aria-label={`Slide ${k + 1} of ${n}`}>
          {ld && <>{!fit && <img className="bfull-bg" {...imgSet(x.image, px, small)} src={x.image} alt="" aria-hidden="true" decoding="async" draggable="false" />}{pic(x, k, 'bfull', 'Special offer')}</>}
        </div>
        return <div key={k} className={'bs' + (cov ? ' cov' + (fit ? ' fit' : '') : '') + (!cov && x.image ? ' pic' : '') + (x.tone === 'dark' ? ' dk' : '') + cl(k)} style={{ background: heroBg(x) }} aria-hidden={k !== cur} aria-label={`Slide ${k + 1} of ${n}`}>
          {cov && ld && <>{!fit && <img className="bfull-bg" {...imgSet(x.image, px, small)} src={x.image} alt="" aria-hidden="true" decoding="async" draggable="false" />}{pic(x, k, 'bcov', '')}</>}
          <div className="bt">{x.chip && <span className="bchip">{x.chip}</span>}<h3>{x.lines.split('|').map((l, j) => <span key={j}>{l}</span>)}</h3>{x.sub && <p className="bsub">{x.sub}</p>}
            {btn && <button type="button" className="bshop" tabIndex={k === cur ? 0 : -1} onClick={e => { e.stopPropagation(); if (!sw.current?.m) act(x) }}>{btn}<i>↗</i></button>}</div>
          {!cov && (x.image ? (!r || !ld ? null : pic(x, k, 'bart', '')) : <div className="be"><Glyph v={art} /></div>)}
        </div>
      })}
    </div>
    {n > 1 && <div className="bd">{list.map((_, k) => <button key={k} type="button" aria-label={`Show slide ${k + 1}`} aria-current={k === cur} className={k === cur ? 'on' : ''} onClick={() => { el()?.style.setProperty('--d0', '0px'); to(k, k > cur ? 1 : -1) }} />)}</div>}
    {n > 1 && <><button type="button" className="hx-a l" aria-label="Previous slide" onClick={() => step(-1)}><Icon n="back" /></button><button type="button" className="hx-a r" aria-label="Next slide" onClick={() => step(1)}><Icon n="chev" /></button></>}
  </div>
}

const Banner = memo(BannerImpl)

// Liquid tab bar: one highlight "drop" glides between tabs.
// Smoothness: the drop and the buttons move with transform only (GPU compositor), so they keep gliding even while
// the next page is being built. The tap updates the bar at once; the page switch renders as a low-priority
// React transition right after, so the finger never waits for the page. All layout reads happen in one batch.
const Nav = memo(({ s: sp, count, tab, onSearch, top, bar }) => {
  const ref = useRef(null), blob = useRef(null), last = useRef({ i: -1, pos: null })
  // the tab shown in the bar: changes instantly on tap, and follows the app when it moves on its own
  const [s, setS] = useState(sp), [seen, setSeen] = useState(sp)
  if (sp !== seen) { setSeen(sp); setS(sp) }
  const i = TABS.indexOf(s)
  const go = useCallback(k => {
    if (k === s) { document.querySelector('.main .scr')?.scrollTo({ top: 0, behavior: lite() ? 'auto' : 'smooth' }); return }
    setS(k)
    startTransition(() => tab(k))
  }, [s, tab])
  useLayoutEffect(() => {
    const nav = ref.current, b = blob.current; if (!nav || !b) return
    const btns = [...nav.querySelectorAll('button[data-k]')]
    // one layout read for everything
    const now = btns.map(x => [x.offsetLeft, x.offsetTop, x.offsetWidth, x.offsetHeight])
    const place = (instant, box) => {
      const on = box[TABS.indexOf(s)]
      if (!on || !on[2]) { b.classList.remove('on'); return }
      if (instant) b.classList.add('nt')
      b.style.cssText = `--x:${on[0]}px;--y:${on[1]}px;--w:${on[2]}px;--h:${on[3]}px`
      b.classList.add('on')
      if (instant) requestAnimationFrame(() => b.classList.remove('nt'))
    }
    const prev = last.current
    // FLIP: buttons that moved because the active tab grew slide to their new place instead of jumping
    if (prev.pos && !lite()) {
      const moved = []
      btns.forEach((x, k) => {
        const o = prev.pos[k]; if (!o) return
        const dx = o[0] - now[k][0], dy = o[1] - now[k][1]
        if (!dx && !dy) return
        x.style.transition = 'none'; x.style.transform = `translate3d(${dx}px,${dy}px,0)`; moved.push(x)
      })
      if (moved.length) { void nav.offsetWidth; moved.forEach(x => { x.style.transition = ''; x.style.transform = '' }) }
    }
    place(prev.i < 0 || i < 0, now)
    // liquid drop: it stretches while it slides to the new tab, then settles (scale only, runs on the GPU)
    if (prev.i >= 0 && i >= 0 && prev.i !== i && !NOMOTION && !document.documentElement.classList.contains('lite-user') && typeof b.animate === 'function') {
      try { b.animate([{ scale: '1 1' }, { scale: '1.28 .78', offset: 0.35 }, { scale: '.96 1.04', offset: 0.7 }, { scale: '1 1' }], { duration: 560, easing: 'cubic-bezier(.3,.7,.4,1)' }) } catch { /* older browser: plain slide */ }
    }
    last.current = { i, pos: now }
    if (typeof ResizeObserver === 'undefined') return
    let first = true, raf = 0
    const ro = new ResizeObserver(() => {
      if (first) { first = false; return }
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => { const p = btns.map(x => [x.offsetLeft, x.offsetTop, x.offsetWidth, x.offsetHeight]); place(true, p); last.current.pos = p })
    })
    ro.observe(nav)
    return () => { ro.disconnect(); cancelAnimationFrame(raf) }
  }, [s, i])
  // desktop: press "/" anywhere outside a text box to search
  useEffect(() => {
    const k = e => { if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return; e.preventDefault(); onSearch() }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [onSearch])
  return <nav ref={ref} className={'enav' + (bar || TABS.includes(s) ? '' : ' hide-m') } aria-label="Main">
    <button type="button" className="en-brand" aria-label="Everymarkt home" onClick={() => go('home')}><img src="/logo-mark.webp?v=4" width="38" height="38" alt="" decoding="async" /><span className="wm"><span className="bp">Every</span><span className="bi">markt</span></span></button>
    {top && <TopSearch {...top} />}
    <div className="en-tabs"><i ref={blob} className="en-ind" aria-hidden="true" />{NAV.map(([k, ic, l]) => <button key={k} data-k={k} className={s === k ? 'on' : ''} aria-current={s === k ? 'page' : undefined} aria-label={l} onClick={() => go(k)}><span className="en-ic"><Icon n={ic} />{k === 'cart' && count > 0 && <em key={count}>{count > 99 ? '99+' : count}</em>}</span><b className="nl">{l}</b></button>)}</div>
  </nav>
})


// ---------- Marketplace: deals, countdown, notifications, Q&A ----------
const Countdown = ({ end }) => {
  const [n, setN] = useState(() => Date.now())
  const far = new Date(end).getTime() - n >= 48 * 36e5
  useEffect(() => {
    const i = setInterval(() => { if (!document.hidden) setN(Date.now()) }, far ? 60000 : 1000)
    const vis = () => { if (!document.hidden) setN(Date.now()) }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis) }
  }, [far])
  const ms = new Date(end).getTime() - n
  if (!(ms > 0)) return <span className="cd">Ended</span>
  const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), sec = Math.floor(ms % 6e4 / 1e3)
  return <span className="cd">{h >= 48 ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h' : [h, m, sec].map(x => String(x).padStart(2, '0')).join(':')}</span>
}
const ago = d => { const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 6e4)); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.floor(m / 60) + 'h' : Math.floor(m / 1440) + 'd' }
const FlameIc = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M12.5 2c.5 3.3-1.1 4.9-2.6 6.6C8.4 10.3 7 12 7 14.5a5 5 0 0 0 10 0c0-1.7-.7-3-1.6-4-.2 1.3-.9 2-1.8 2.300.8-3.600-.2-7.400-1.100-10.800z" /><path d="M12 21a2.5 2.5 0 0 1-2.5-2.5c0-1.200.8-2 1.6-2.9.3 1 .9 1.500 1.7 1.8.3-.5.4-1 .4-1.500.9.800 1.3 1.7 1.3 2.600A2.5 2.5 0 0 1 12 21z" fill="#fff" opacity=".55" /></svg>
const BoltIc = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M13.5 2 5 13.500h6L10 22l9-12h-6.2z" /></svg>
const RailT = ({ k, children }) => <span className="rt"><i className={'rt-i ' + k}>{k === 'hot' ? <FlameIc /> : <BoltIc />}</i>{children}</span>
const BellSvg = () => SV(<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></>)

// Corner bell: memoised so it only re-renders when the unread count changes.
const NotifBell = memo(({ n, authed, onOpen }) => <button className={'ib bellb' + (n ? ' ring' : '')} aria-label={n ? n + ' unread notifications' : 'Notifications'} onClick={onOpen}><BellSvg />{authed && n > 0 && <em className="bdg" key={n}>{n > 9 ? '9+' : n}</em>}</button>)

function Notifications({ list, back, onOpen, onReadAll }) {
  const fresh = list.filter(n => !n.is_read), seen = list.filter(n => n.is_read), unread = fresh.length > 0
  const row = n => <button key={n.id} type="button" className={'nt-i' + (n.is_read ? '' : ' un')} onClick={() => onOpen(n)}>
    <span className="nt-ic" aria-hidden="true"><BellSvg /></span>
    <span className="nt-t"><span className="nt-h"><b>{n.title}</b><em>{!n.is_read && <i className="nt-d" aria-label="Unread" />}{ago(n.created_at)}</em></span>{n.body && <small>{n.body}</small>}{n.link && <span className="nt-go">View ›</span>}</span>
  </button>
  return <><Hdr title="Notifications" back={back} right={unread ? <button className="ib nt-all" aria-label="Mark all as read" onClick={onReadAll}>✓</button> : null} />
    <div className="scr narrow">{!list.length ? <div className="emp"><div className="emp-i"><NotifArt /></div><h3>No notifications yet</h3><p>Follow shops to hear about new products and deals. Answers to your questions show up here too.</p></div>
      : <div className="nt">{unread && <h4 className="nt-s">New</h4>}{fresh.map(row)}{seen.length > 0 && <h4 className="nt-s">{unread ? 'Earlier' : 'All notifications'}</h4>}{seen.map(row)}</div>}</div></>
}

function QA({ p, user, say, login }) {
  const [list, setList] = useState(null), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; api.getQuestions(p.id).then(r => on && setList(visible(r))); return () => { on = false } }, [p.id])
  const ask = async e => {
    e.preventDefault()
    if (!user?.id || user.id === 'local') return login ? login('ask') : say('Please log in to ask a question')
    setBusy(true)
    try { const r = await api.askQuestion(user.id, p.id, q); setList(l => [r, ...(l || [])]); setQ(''); say('Question sent. The seller will answer soon.', 2600) } catch (x) { say(x.message, 3000) }
    setBusy(false)
  }
  return <section className="qa"><h5>Questions &amp; answers</h5>
    <form onSubmit={ask}><input value={q} maxLength={300} placeholder="Ask about this product…" onChange={e => setQ(e.target.value)} /><button className="btn" disabled={busy || q.trim().length < 5}>{busy ? '…' : 'Ask'}</button></form>
    {list === null ? <small className="qa-m">Loading…</small> : !list.length ? <small className="qa-m">No questions yet. Be the first to ask.</small>
      : list.map(x => <div className="qa-i" key={x.id}><p><b>Q:</b> {x.question}<small> · {x.user_name || 'Customer'}</small></p>{x.answer ? <p className="qa-a"><b>A:</b> {x.answer}</p> : <small className="qa-m">Waiting for the seller's answer</small>}<ReportLink kind="question" target={x.id} who={x.user_name} user={user} login={login} say={say} onHide={() => setList(l => visible(l || []))} /></div>)}
    <small className="qa-m">Answers are public. Phone numbers and outside links are not allowed, so always order on Everymarkt.</small>
  </section>
}

const ProductCard = memo(({ p, i, add, open, liked, like, eager }) => {
  const so = stockOf(p) === 0, deal = api.dealLive(p) // worked out once per card, not three times
  return <div className={'card rise' + (so ? ' so' : '')} style={{ '--i': Math.min(i, 12) }} onPointerDown={() => warm(imgsOf(p).slice(0, 2).map(u => small(u, LARGE)))} onClick={() => open(p)}><Heart on={liked} toggle={() => like(p.id)} />{deal ? <span className="dl">-{api.dealPct(p)}%</span> : isNew(p) && <span className="dl nw">New</span>}<div className="pwrap"><Pic p={p} eager={eager} /><StockTag p={p} /></div>
    <div className="cinfo"><small className="cbr">{p.brand || p.tag || shopLabel(p) || 'Everymarkt'}</small><h4><a href={prodPath(p)} draggable={false} onClick={e => (plainTap(e) ? e.preventDefault() : e.stopPropagation())}>{p.name}</a></h4>{+p.rating > 0 && +p.reviews > 0 && <Stars v={p.rating} n={+p.reviews} />}<div className="cfoot"><b>{taka(p.price)}{deal && <s>{taka(p.old_price)}</s>}</b><button className="add" aria-label={so ? 'Sold out' : needsPick(p) ? 'Choose options' : 'Add to cart'} onClick={e => { e.stopPropagation(); add(p) }}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button></div>{deal && <span className="csave">Limited-time deal</span>}</div></div>
})

// Different kinds of products next to each other, a new mix on every visit (see src/lib/mix.js). Used wherever the customer has not chosen an order.
const mix = createMixer(p => stockOf(p) === 0)

const CHUNK = 24
const Grid = memo(({ list, loading, add, open, wish, like }) => {
  const [n, setN] = useState(CHUNK), end = useRef(null), first = list[0]?.id
  useEffect(() => { setN(CHUNK) }, [first])
  // the sentinel overlaps the last 400px of the list, so the next batch is ready before you scroll to it
  useEffect(() => {
    const el = end.current
    if (!el || n >= list.length || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) setN(x => x + CHUNK) })
    io.observe(el)
    return () => io.disconnect()
  }, [n, list.length])
  if (loading) return <div className="grid">{[...Array(12)].map((_, i) => <div key={i} className="skel" />)}</div>
  if (!list.length) return <p className="empty">No products found.</p>
  const shown = n >= list.length ? list : list.slice(0, n)
  return <><div className="grid">{shown.map((p, i) => <ProductCard key={p.id} {...{ p, i, add, open, like }} eager={i < 6} liked={wish.has(p.id)} />)}</div>{n < list.length && <div ref={end} aria-hidden="true" style={{ height: 400, marginTop: -400, pointerEvents: 'none' }} />}</>
})

/* ---------- Location: chip + map picker ---------- */

// Leaflet is loaded once by src/lib/LiveMap.jsx (shared by all apps)
const CTG = [22.3569, 91.7832]
const nom = async (path, signal) => { const r = await fetch('https://nominatim.openstreetmap.org/' + path + '&format=jsonv2&addressdetails=1&accept-language=en', { signal }); if (!r.ok) throw new Error('geo'); return r.json() }
const parseAddr = a => {
  if (!a) return {}
  const area = a.suburb || a.neighbourhood || a.quarter || a.city_district || a.village || ''
  const line = [a.house_number, a.road].filter(Boolean).join(', ')
  const city = a.city || a.town || a.state_district || a.county || ''
  return { area, line, city: city.replace(/ (City|District|Division)$/i, '') }
}
const PinSvg = () => <svg viewBox="0 0 44 54" width="44" height="54" aria-hidden="true"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9480f" /><stop offset="1" stopColor="#f05722" /></linearGradient></defs><path d="M22 52S4 33 4 20a18 18 0 0 1 36 0c0 13-18 32-18 32z" fill="url(#pg)" stroke="#fff" strokeWidth="2.5" /><circle cx="22" cy="20" r="7" fill="#fff" /></svg>
const fullAddr = l => l ? [l.line, l.area, l.city].filter(Boolean).join(', ') : ''
const AREAS = ['GEC Circle', 'Agrabad', 'Nasirabad', 'Khulshi', 'Halishahar', 'Pahartali', 'Chawkbazar', 'Kotwali', 'Panchlaish', 'Bayezid', 'Patenga', 'Muradpur', 'Oxygen', '2 No Gate', 'Bahaddarhat']

// Delivery charge + who delivers (Everymarkt rider inside 4 km, partner courier beyond)
const DeliveryCard = ({ d }) => <div className={'dl-card' + (d.fee == null ? ' bad' : '') + (d.mode === 'courier' ? ' cour' : '') + (d.free ? ' free' : '')}>
  <span className="dl-ic">{d.fee == null ? '🚫' : d.mode === 'courier' ? '📦' : '🛵'}</span>
  <div><small>{d.pinned ? ZONE[d.zone]?.name : 'Delivery charge'}{d.zone === 'inner' && d.km != null ? ` · ${kmTxt(d.km)} from ${HUB.name}` : ''}</small>
    <b>{d.fee == null ? 'We deliver inside Bangladesh only' : !d.pinned ? 'Pin your location for the exact charge' : d.mode === 'courier' ? 'Delivered by Pathao or a partner courier' : 'Delivered by an Everymarkt rider'}</b>
    {d.fee != null && d.pinned && <span className="dl-sub">{d.eta}{d.mode === 'courier' ? ' · you get a tracking ID once it ships' : ' · track your rider live on the map'}</span>}
    {d.freeLeft > 0 && <span className="dl-sub dl-fl">Add ৳{d.freeLeft} more for free delivery</span>}</div>
  <em>{d.free && d.base > 0 && <s>৳{d.base}</s>}{feeTxt(d)}</em></div>

function AddressScreen({ loc, back, onSave }) {
  const [f, setF] = useState(loc)
  const [pt, setPt] = useState(loc.lat ? [loc.lat, loc.lng] : null)
  const [mapOk, setMapOk] = useState(null), [moving, setMoving] = useState(false), [gps, setGps] = useState(false), [err, setErr] = useState('')
  const [sq, setSq] = useState(''), [res, setRes] = useState([]), [sb, setSb] = useState(false)
  const el = useRef(null), map = useRef(null), skip = useRef(false), ab = useRef(null), tm = useRef(0)
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }))
  const clean = { city: f.city.trim() || 'Chattogram', area: f.area.trim(), line: f.line.trim(), ...(pt ? { lat: +pt[0].toFixed(6), lng: +pt[1].toFixed(6) } : {}) }
  const save = () => onSave(clean.area || clean.line ? clean : null)

  const reverse = useCallback(async (lat, lng) => {
    ab.current?.abort(); ab.current = new AbortController(); setErr('')
    try {
      const d = await nom(`reverse?lat=${lat}&lon=${lng}&zoom=18`, ab.current.signal)
      const a = parseAddr(d.address)
      setF(x => ({ ...x, city: a.city || x.city || 'Chattogram', area: a.area || x.area, line: a.line || x.line }))
    } catch (e) { if (e.name !== 'AbortError') setErr('Could not read the address here. Please fill it in below.') }
  }, [])

  useEffect(() => {
    let dead = false
    loadLeaflet().then(L => {
      if (dead || !el.current) return
      const m = L.map(el.current, { center: pt || CTG, zoom: pt ? 17 : 13, zoomControl: false, attributionControl: true })
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m)
      // the 4 km Everymarkt rider zone: inside it our own rider delivers, outside a partner courier does
      L.circle([HUB.lat, HUB.lng], { radius: RIDER_KM * 1000, color: '#f05722', weight: 2, dashArray: '6 6', fillColor: '#f05722', fillOpacity: 0.06, interactive: false }).addTo(m)
      m.on('movestart', () => setMoving(true))
      m.on('moveend', () => {
        setMoving(false)
        if (skip.current) { skip.current = false; return }
        const c = m.getCenter(); setPt([c.lat, c.lng])
        clearTimeout(tm.current); tm.current = setTimeout(() => reverse(c.lat, c.lng), 450)
      })
      map.current = m; setMapOk(true)
      setTimeout(() => { if (!dead) m.invalidateSize() }, 250)
    }).catch(() => !dead && setMapOk(false))
    return () => { dead = true; clearTimeout(tm.current); ab.current?.abort(); map.current?.remove(); map.current = null }
  }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => {
    if (!navigator.geolocation) return setErr('Location is not supported on this device.')
    setGps(true); setErr('')
    navigator.geolocation.getCurrentPosition(
      p => { setGps(false); const { latitude: a, longitude: b } = p.coords; setPt([a, b]); map.current?.setView([a, b], 17); if (!map.current) reverse(a, b) },
      e => { setGps(false); setErr(e.code === 1 ? 'Location permission denied. Allow it in your browser settings, or move the map manually.' : 'Could not get your location. Move the map or type your address.') },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 })
  }

  useEffect(() => {
    if (sq.trim().length < 3) { setRes([]); return }
    const c = new AbortController()
    const t = setTimeout(async () => {
      setSb(true)
      try { const d = await nom(`search?q=${encodeURIComponent(sq)}&limit=6&countrycodes=bd&viewbox=91.68,22.48,91.98,22.18`, c.signal); setRes(d) } catch { /* ignore */ }
      setSb(false)
    }, 500)
    return () => { clearTimeout(t); c.abort() }
  }, [sq])

  const pick = r => {
    const lat = +r.lat, lng = +r.lon, a = parseAddr(r.address)
    setRes([]); setSq(''); setPt([lat, lng])
    setF(x => ({ ...x, city: a.city || x.city, area: a.area || x.area, line: a.line || x.line }))
    skip.current = true; map.current?.setView([lat, lng], 17)
  }

  return <><Hdr title="Delivery Location" back={back} />
    <div className="scr narrow addr mp">
      <div className="mp-sr">
        <div className="search"><Icon n="search" /><input placeholder="Search area, road, landmark or district" value={sq} onChange={e => setSq(e.target.value)} aria-label="Search location" />{sb && <i className="spin" />}</div>
        {res.length > 0 && <div className="mp-res" role="listbox">{res.map(r => <button key={r.place_id} type="button" onClick={() => pick(r)}><span>📍</span><div>{r.display_name}</div></button>)}</div>}
      </div>
      <div className={'mp-box' + (moving ? ' mv' : '')}>
        <div ref={el} className="mp-map" />
        {mapOk === null && <div className="mp-ph"><i className="spin" /></div>}
        {mapOk === false && <div className="mp-ph">Map could not load.<br />You can still type your address below.</div>}
        {mapOk && <><span className="mp-dot" /><span className="mp-pin"><PinSvg /></span><div className="mp-hint">{moving ? 'Release to set pin' : 'Drag the map · inside the dashed circle an Everymarkt rider delivers'}</div></>}
        <button type="button" className={'mp-gps' + (gps ? ' ld' : '')} aria-label="Use my current location" onClick={locate}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
        </button>
      </div>
      {err && <p className="mp-err" role="alert">{err}</p>}
      <div className="mp-card"><span><Icon n="pin" /></span><div><small>Delivering to</small><b>{fullAddr(clean) || 'Move the pin or search to set location'}</b></div></div>
      <DeliveryCard d={deliveryFor(clean)} />
      {!pt && <p className="mp-err" role="status">Move the map or tap the location button to pin your exact delivery point.</p>}
      <div className="mp-man">
        <h5>✏️ Adjust manually</h5>
        <label className="lbl">City<input className="inp" value={f.city} onChange={set('city')} autoComplete="address-level2" /></label>
        <label className="lbl">Area<input className="inp" placeholder="e.g. Agrabad, Khulshi" value={f.area} onChange={set('area')} autoComplete="address-level3" /></label>
        <div className="chips wrap" role="group" aria-label="Popular areas">{AREAS.map(a => <button key={a} type="button" className={f.area === a ? 'on' : ''} onClick={() => setF(x => ({ ...x, area: a }))}>{a}</button>)}</div>
        <label className="lbl" style={{ marginTop: 12 }}>House, road &amp; landmark<textarea className="inp" rows="3" placeholder="House 12, Road 3, near ..." value={f.line} onChange={set('line')} autoComplete="street-address" /></label>
      </div>
    </div>
    <div className="buybar one"><button className="btn" onClick={save}>Confirm location</button></div></>
}

// one pass to score, then a partial pick of the best n (no full sort of the whole catalogue)
// related products and other kinds in turn, so a wallet page does not end with seven more wallets in a row
const alsoLike = (prods, refs, skip, n = 8) => blend(suggest(prods, refs, skip, n).filter(x => refs.some(r => r.category_id === x.category_id || (r.brand && r.brand === x.brand) || (r.tag && r.tag === x.tag))), mix('more', prods.slice(0, 300)).filter(p => !skip.has(p.id) && p.is_active !== false && stockOf(p) !== 0), new Set(refs.map(kindOf)), n)
const suggest = (prods, refs, skip, n = 8) => {
  if (n <= 0) return []
  const top = []
  for (const x of prods) {
    if (skip.has(x.id) || x.is_active === false) continue
    let b = 0; for (const r of refs) { const s = (r.category_id === x.category_id ? 4 : 0) + (r.brand && r.brand === x.brand ? 2 : 0) + (r.tag && r.tag === x.tag ? 1 : 0); if (s > b) b = s }
    const v = b + (x.rating || 0) / 10 + Math.min(x.reviews || 0, 2000) / 20000
    if (top.length < n) { top.push({ x, v }); if (top.length === n) top.sort((p, q) => q.v - p.v) }
    else if (v > top[n - 1].v) { let k = n - 1; while (k > 0 && top[k - 1].v < v) { top[k] = top[k - 1]; k-- } top[k] = { x, v } }
  }
  if (top.length < n) top.sort((p, q) => q.v - p.v)
  return top.map(o => o.x)
}

// memoised: a rail redraws only when its own products, title or wishlist change (not on every keystroke in search)
// Phones swipe. With a mouse there are arrows: they move one screenful and hide when there is nothing more that way.
const RailS = ({ children, n }) => {
  const el = useRef(null), raf = useRef(0), mouse = useWide('(min-width:900px) and (hover:hover)'), [e, setE] = useState({ l: false, r: false })
  const read = useCallback(() => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => { const x = el.current; if (!x) return; const l = x.scrollLeft > 8, r = x.scrollLeft + x.clientWidth < x.scrollWidth - 8; setE(o => (o.l === l && o.r === r ? o : { l, r })) }) }, [])
  useEffect(() => {
    if (!mouse || !el.current) return
    read(); if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read); ro.observe(el.current); return () => { ro.disconnect(); cancelAnimationFrame(raf.current) }
  }, [mouse, n, read])
  const by = d => { const x = el.current; x?.scrollBy({ left: d * x.clientWidth, behavior: NOMOTION ? 'auto' : 'smooth' }) }
  return <div className="rail-w"><div className="rail-s" ref={el} onScroll={mouse ? read : undefined}>{children}</div>
    {mouse && e.l && <button type="button" className="rail-a prev" aria-label="Show previous products" onClick={() => by(-1)}><Icon n="back" /></button>}
    {mouse && e.r && <button type="button" className="rail-a next" aria-label="Show more products" onClick={() => by(1)}><Icon n="chev" /></button>}</div>
}
const Rail = memo(({ title, action, list, add, open, wish, like }) => list.length ? <section className="rail"><div className="sec"><span>{title}</span>{action}</div><RailS n={list.length}>{list.map((p, i) => <ProductCard key={p.id} {...{ p, i, add, open, like }} liked={wish.has(p.id)} />)}</RailS></section> : null)

// one cart line: picture, name, price, quantity stepper, line total, Remove / Save for later
const CartItem = memo(({ i, qty, later, open }) => <div className="ci2 rise">
  <button type="button" className="ci2-p" aria-label={'Open ' + i.name} onClick={() => open?.(i)}><Pic p={i} /></button>
  <div className="ci2-b">
    <div className="ci2-t"><b>{i.name}</b><b className="ci2-lt">{taka(i.price * i.qty)}</b></div>
    <div className="ci2-s">{i.variant && i.variant !== 'Standard' && <span className="ci2-v">{i.variant}</span>}<small>{taka(i.price)}{i.qty > 1 ? ' each' : ''}</small></div>
    <div className="ci2-f">
      <div className="ci2-q"><button type="button" aria-label={i.qty === 1 ? 'Remove ' + i.name : 'One less ' + i.name} onClick={() => qty(i.key, -1)}>{i.qty === 1 ? <Icon n="trash" /> : '−'}</button><span aria-live="polite">{i.qty}</span><button type="button" aria-label={'One more ' + i.name} onClick={() => qty(i.key, 1)}>+</button></div>
      <div className="ci2-a"><button type="button" onClick={() => qty(i.key, -i.qty)}>Remove</button>{later && <button type="button" onClick={() => later(i)}>Save for later</button>}</div>
    </div>
  </div></div>)

// an item that was in the cart when the shop removed it (or sold the last one): shown, but never counted or ordered
const GoneItem = memo(({ i, why, drop, open }) => <div className="ci2 gone">
  <div className="ci2-p" style={{ filter: 'grayscale(1)', opacity: .55 }}><Pic p={i} /></div>
  <div className="ci2-b"><div className="ci2-t"><b style={{ color: '#8a817a' }}>{i.name}</b></div>
    <div className="ci2-s"><small style={{ color: '#c62d4a', fontWeight: 700 }}>{why}</small></div>
    <div className="ci2-f"><div className="ci2-a"><button type="button" onClick={() => drop(i.key)}>Remove</button>{open && <button type="button" onClick={() => open(i)}>View product</button>}</div></div>
  </div></div>)

const HINT = ['Waiting for confirmation', 'Being packed for you', 'On its way to you', 'Delivered. Enjoy!', 'This order was cancelled']
const stLabel = st => STEPS[st] || (st === 4 ? 'Cancelled' : STEPS[0])
const stIx = o => { const n = Number(o?.status); return Number.isFinite(n) && n >= 0 && n <= 4 ? n : 0 }
const dOf = v => { const d = new Date(v); return isNaN(d) ? null : d }
const amt = v => (Number.isFinite(+v) ? +v : 0)
const OrderCard = memo(({ o, st, open, ret, again }) => {
  const its = Array.isArray(o.items) ? o.items : [], n = its.reduce((a, i) => a + (+i.qty || 1), 0), f = its[0] || {}, d = dOf(o.created_at), done = st >= 3
  return <div className={'oc2 s' + st} role="button" tabIndex={0} aria-label={`Order ${o.order_no}, ${stLabel(st)}`} onClick={() => open(o)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(o))}>
    <div className="oc2-h"><div><small>Order ID</small><b>#{o.order_no}</b></div><span className={'sp2 s' + st}><i />{stLabel(st)}</span></div>
    <div className="oc2-i"><div className="oc2-p"><Pic p={f} />{its.length > 1 && <em>+{its.length - 1}</em>}</div>
      <div className="oc2-t"><small>{d ? d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Order'} · {n} item{n === 1 ? '' : 's'}</small><b>{f.name || 'Your order'}</b><span>{its.length > 1 ? `and ${its.length - 1} more item${its.length > 2 ? 's' : ''}` : f.variant && f.variant !== 'Standard' ? f.variant : (o.payment || 'Cash on Delivery')}</span></div>
      <b className="oc2-m">{taka(amt(o.total))}</b></div>
    {st < 4 && <div className="oc2-r" aria-hidden="true">{STEPS.map((_, k) => <i key={k} className={k <= st ? 'on' : ''} />)}</div>}
    <div className="oc2-f">{ret ? <span className={'rtag r-' + ret.status}>↩ Return: {api.returnLabel(ret)}</span> : <span>{HINT[st]}</span>}<span className="oc2-b">{(done || st === 4) && again && its.length > 0 && <button type="button" className="oc2-ag" onClick={e => { e.stopPropagation(); again(o) }}><Icon n="ret" />Buy again</button>}<em className={done || st === 4 ? '' : 'dk'}>{done || st === 4 ? 'Details' : 'Track order'}<Icon n="chev" /></em></span></div></div>
})
/* status illustration for the order screen: received, packing, rider on a scooter, delivered, cancelled */
const OrderArt = memo(({ st }) => <div className={'os-art s' + st} aria-hidden="true"><svg viewBox="0 0 160 140" width="160" height="140">
  <circle cx="80" cy="64" r="56" className="os-bg" />
  {st === 0 && <g className="os-fl"><rect x="50" y="24" width="60" height="80" rx="12" fill="#fff" stroke="#ffd2b8" strokeWidth="3" /><rect x="64" y="17" width="32" height="14" rx="7" fill="#f05722" /><path d="M62 50h36M62 64h36M62 78h22" stroke="#ffb48a" strokeWidth="6" strokeLinecap="round" /><circle cx="108" cy="98" r="16" fill="#f05722" /><path d="M100 98l6 6 10-11" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /></g>}
  {st === 1 && <g className="os-fl" strokeLinejoin="round"><path d="M80 26l40 18v40L80 104 40 84V44z" fill="#e2541c" /><path d="M80 26l40 18v40L80 104z" fill="#f47a40" /><path d="M80 26l40 18-40 18-40-18z" fill="#ffd2b8" /><path d="M60 35l40 18v14" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="6" /></g>}
  {st === 2 && <><g className="os-sp" stroke="#fbc8aa" strokeWidth="5" strokeLinecap="round"><path d="M10 80h20M18 92h14M8 104h16" /></g>
    <ellipse cx="86" cy="120" rx="44" ry="4.5" fill="#f6d3bf" />
    <g className="os-ride">
      <rect x="38" y="54" width="32" height="28" rx="6" fill="#e2481b" /><rect x="38" y="54" width="32" height="8" rx="4" fill="#ff7a45" /><circle cx="54" cy="71" r="4.5" fill="#fff" fillOpacity=".85" />
      <path d="M44 106c0-11 8-17 18-17h28l9-27h8l-7 28c11 1 19 8 19 16z" fill="#ff9a5c" /><path d="M66 98h26" stroke="#fff" strokeOpacity=".6" strokeWidth="4" strokeLinecap="round" />
      <path d="M103 63l6-18M104 45h10" stroke="#3b2a22" strokeWidth="5" strokeLinecap="round" /><circle cx="111" cy="80" r="4" fill="#ffd36b" />
      <path d="M72 86l17 2 6 13" fill="none" stroke="#2f4a7a" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" /><ellipse cx="98" cy="103" rx="6" ry="3.5" fill="#3b2a22" />
      <path d="M66 88c-4-18 0-33 12-35 10-1 15 7 13 19l-5 16z" fill="#f05722" /><path d="M84 62l17-6 6-7" fill="none" stroke="#f05722" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><circle cx="107" cy="48" r="3.6" fill="#ffcfae" />
      <circle cx="80" cy="40" r="10" fill="#ffcfae" /><path d="M68.5 37a11.5 11.5 0 0 1 23-1.5l.5 2.5H68.5z" fill="#e2481b" /><path d="M83 32.5h8.5a2.6 2.6 0 0 1 0 5.2H83z" fill="#3b2a22" fillOpacity=".85" /><circle cx="84" cy="43" r="1.3" fill="#3b2a22" />
    </g>
    <g className="os-wh"><circle cx="58" cy="108" r="11" fill="#3b2a22" /><circle cx="58" cy="108" r="4.5" fill="#fff" /><circle cx="114" cy="108" r="11" fill="#3b2a22" /><circle cx="114" cy="108" r="4.5" fill="#fff" /></g></>}
  {st === 3 && <g className="os-fl"><path d="M80 34l34 15v34L80 98 46 83V49z" fill="#f47a40" /><path d="M80 34l34 15-34 15-34-15z" fill="#ffd2b8" /><circle cx="108" cy="92" r="20" fill="#2fa86a" stroke="#fff" strokeWidth="4" /><path d="M98 92l7 7 13-14" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>}
  {st === 4 && <g><circle cx="80" cy="64" r="30" fill="#fff" stroke="#e5ddd8" strokeWidth="3" /><path d="M68 52l24 24M92 52L68 76" stroke="#b9aca4" strokeWidth="6" strokeLinecap="round" /></g>}
</svg></div>)

// ===================== Stock · share · seller contact · search & filters · returns =====================
const LOW = 5
const stockOf = p => (p?.stock == null || p.stock === '' ? null : Number(p.stock))
const StockTag = ({ p }) => { const s = stockOf(p); return s === 0 ? <span className="stk so">Sold out</span> : s != null && s > 0 && s <= LOW ? <span className="stk">Only {s} left</span> : null }
const shareProduct = async (p, say) => {
  const url = api.productUrl(p); if (!url) return
  const text = `${p.name} · ${taka(p.price)} on Everymarkt`
  if (typeof navigator !== 'undefined' && navigator.share) { try { await navigator.share({ title: p.name, text, url }); return } catch (e) { if (e?.name === 'AbortError') return } }
  copyText(url, say, 'Link copied. Paste it anywhere to share.')
}
// Every order goes through Everymarkt: sellers hand items to our rider, we pack and deliver. No direct seller contact.
const Fulfil = memo(({ shop }) => <div className="ffb" role="note"><span className="ffb-i"><Icon n="truck" /></span><div><b>{shop ? 'Sold by ' + (shop.name || 'a verified seller') + ' · ' : ''}Delivered by Everymarkt</b><small>Order only on Everymarkt. We collect from the seller, pack it with care and deliver to you, with returns protected.</small></div></div>)

// --- search: one normalised index, all words must match (name, brand, tag, category and shop) ---
// the same search inside one category or one shop
const inIdx = new WeakMap()
const findIn = (list, q) => { let x = inIdx.get(list); if (!x) inIdx.set(list, x = makeIndex(list)); const r = searchIn(x, q); return r.loose ? list.filter(p => norm(p.name + ' ' + (p.brand || '')).includes(norm(q).trim())) : r }
// --- filters: work on any product list in the browser ---
const F0 = { min: '', max: '', stock: false, deal: false, rating: 0, brands: [], shops: [], cats: [] }
const fCount = f => (f.min !== '' || f.max !== '' ? 1 : 0) + (f.stock ? 1 : 0) + (f.deal ? 1 : 0) + (f.rating ? 1 : 0) + f.brands.length + f.shops.length + f.cats.length
const applyF = (list, f) => {
  if (!fCount(f)) return list
  const num = v => (v === '' || !Number.isFinite(+v) ? null : +v), mn = num(f.min), mx = num(f.max), bs = new Set(f.brands), ss = new Set(f.shops), cs = new Set(f.cats)
  return list.filter(p => (mn == null || p.price >= mn) && (mx == null || p.price <= mx) && (!f.stock || stockOf(p) !== 0) && (!f.deal || api.dealLive(p)) && (!f.rating || ((+p.reviews || 0) > 0 && +p.rating >= f.rating)) && (!bs.size || bs.has(p.brand || '')) && (!ss.size || ss.has(p.shop_id || 'own')) && (!cs.size || cs.has(String(p.category_id))))
}
const NICE = [100, 200, 300, 500, 1000, 2000, 3000, 5000, 10000, 20000, 50000]
const priceRanges = max => {
  let ts = NICE.filter(t => t < max * 0.9); if (!ts.length) return []
  if (ts.length > 3) ts = [ts[Math.floor(ts.length * 0.25)], ts[Math.floor(ts.length * 0.6)], ts[ts.length - 1]].filter((v, i, a) => a.indexOf(v) === i)
  const k = n => n >= 1000 ? n / 1000 + 'k' : n
  return [['Under ৳' + k(ts[0]), 0, ts[0]], ...ts.slice(1).map((t, i) => ['৳' + k(ts[i]) + '–' + k(t), ts[i], t]), ['৳' + k(ts[ts.length - 1]) + '+', ts[ts.length - 1], null]]
}
const shopName = (id, shops) => id ? (shops[id]?.name || 'Marketplace seller') : 'Everymarkt Store'
const useSheet = onClose => useEffect(() => {
  const k = e => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k)
  const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
  return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
}, [onClose])
const Switch = ({ on, set, label, sub }) => <button type="button" role="switch" aria-checked={on} className={'fs-sw' + (on ? ' on' : '')} onClick={() => set(!on)}><span><b>{label}</b>{sub && <small>{sub}</small>}</span><i /></button>

// The filter fields, shared by the pop-up sheet (phones, tablets) and the side column (desktop)
function FilterFields({ base, shops, cats, d, setD }) {
  const most = f => { const m = new Map(); for (const p of base) { const k = f(p); if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1) } return [...m].sort((a, b) => b[1] - a[1]) } // the biggest first, with how many
  const brands = useMemo(() => most(p => p.brand).slice(0, 40), [base]) // eslint-disable-line react-hooks/exhaustive-deps
  const shopOpts = useMemo(() => most(p => p.shop_id || 'own').map(([k, n]) => [k, shopName(k === 'own' ? null : k, shops), n]), [base, shops]) // eslint-disable-line react-hooks/exhaustive-deps
  const catOpts = useMemo(() => (cats ? most(p => p.category_id).map(([k, n]) => [String(k), cats.find(c => c.id === k)?.name, n]).filter(x => x[1]).slice(0, 14) : NONE), [base, cats]) // eslint-disable-line react-hooks/exhaustive-deps
  const num1 = n => <span className="fs-n">{n}</span>
  const ranges = useMemo(() => priceRanges(base.reduce((m, p) => Math.max(m, +p.price || 0), 0)), [base])
  const tog = (k, v) => setD(x => ({ ...x, [k]: x[k].includes(v) ? x[k].filter(y => y !== v) : [...x[k], v] }))
  const num = k => e => { const v = e.target.value.replace(/[^\d.]/g, '').slice(0, 8); setD(x => ({ ...x, [k]: v })) }
  return <>
    {catOpts.length > 1 && <section><h5>Category</h5><div className="chips wrap">{catOpts.map(([k, l, n]) => <button type="button" key={k} className={d.cats.includes(k) ? 'on' : ''} aria-pressed={d.cats.includes(k)} onClick={() => tog('cats', k)}>{l}{num1(n)}</button>)}</div></section>}
    <section><h5>Price (৳)</h5><div className="fs-pr"><input inputMode="decimal" placeholder="Min" aria-label="Minimum price" value={d.min} onChange={num('min')} /><span>to</span><input inputMode="decimal" placeholder="Max" aria-label="Maximum price" value={d.max} onChange={num('max')} /></div>
      {ranges.length > 0 && <div className="chips wrap">{ranges.map(([l, a, b]) => { const on = d.min === String(a) && d.max === (b == null ? '' : String(b)); return <button type="button" key={l} className={on ? 'on' : ''} aria-pressed={on} onClick={() => setD(x => on ? { ...x, min: '', max: '' } : { ...x, min: String(a), max: b == null ? '' : String(b) })}>{l}</button> })}</div>}</section>
    <section className="fs-tg"><Switch on={d.stock} set={v => setD(x => ({ ...x, stock: v }))} label="In stock only" sub="Hide sold-out items" /><Switch on={d.deal} set={v => setD(x => ({ ...x, deal: v }))} label="On sale" sub="Flash deals right now" /></section>
    <section><h5>Customer rating</h5><div className="chips wrap">{[[4, '★ 4 & up'], [3, '★ 3 & up']].map(([r, l]) => <button type="button" key={r} className={d.rating === r ? 'on' : ''} aria-pressed={d.rating === r} onClick={() => setD(x => ({ ...x, rating: x.rating === r ? 0 : r }))}>{l}</button>)}</div></section>
    {brands.length > 1 && <section><h5>Brand</h5><div className="chips wrap">{brands.map(([b, n]) => <button type="button" key={b} className={d.brands.includes(b) ? 'on' : ''} aria-pressed={d.brands.includes(b)} onClick={() => tog('brands', b)}>{b}{num1(n)}</button>)}</div></section>}
    {shopOpts.length > 1 && <section><h5>Shop</h5><div className="chips wrap">{shopOpts.map(([k, l, n]) => <button type="button" key={k} className={d.shops.includes(k) ? 'on' : ''} aria-pressed={d.shops.includes(k)} onClick={() => tog('shops', k)}>{l}{num1(n)}</button>)}</div></section>}
  </>
}
function FilterSheet({ base, shops, cats, f, onApply, onClose }) {
  const [d, setD] = useState(f)
  useSheet(onClose)
  const n = useMemo(() => applyF(base, d).length, [base, d])
  return <div className="gt-bg" onClick={onClose}><div className="gt fsh" role="dialog" aria-modal="true" aria-label="Filters" onClick={e => e.stopPropagation()}>
    <span className="gt-bar" aria-hidden="true" /><button type="button" className="gt-x" aria-label="Close" onClick={onClose}>✕</button>
    <h3>Filters</h3>
    <FilterFields {...{ base, shops, cats, d, setD }} />
    <div className="fs-ft"><button type="button" className="btn o" disabled={!fCount(d)} onClick={() => setD(F0)}>Reset</button><button type="button" className="btn" onClick={() => onApply(d)}>Show {n} result{n === 1 ? '' : 's'}</button></div>
  </div></div>
}
// Desktop: filters stay open next to the products and work at once
const FilterSide = memo(({ base, shops, cats, f, set }) => <aside className="fside fsh" aria-label="Filters"><div className="fside-h"><h3>Filters</h3>{fCount(f) > 0 && <button type="button" className="rv-x" onClick={() => set(F0)}>Clear all</button>}</div><FilterFields base={base} shops={shops} cats={cats} d={f} setD={set} /></aside>)
// active filters as removable chips
const FChips = ({ f, set, shops, cats }) => {
  if (!fCount(f)) return null
  const rm = p => set({ ...f, ...p })
  return <div className="fchips">
    {(f.min !== '' || f.max !== '') && <button type="button" onClick={() => rm({ min: '', max: '' })}>{f.min !== '' && f.max !== '' ? `৳${f.min}–${f.max}` : f.min !== '' ? `From ৳${f.min}` : `Up to ৳${f.max}`}<i>✕</i></button>}
    {f.stock && <button type="button" onClick={() => rm({ stock: false })}>In stock<i>✕</i></button>}
    {f.deal && <button type="button" onClick={() => rm({ deal: false })}>On sale<i>✕</i></button>}
    {f.rating > 0 && <button type="button" onClick={() => rm({ rating: 0 })}>★ {f.rating}+<i>✕</i></button>}
    {f.cats.map(c => <button type="button" key={'c' + c} onClick={() => rm({ cats: f.cats.filter(x => x !== c) })}>{cats?.find(x => String(x.id) === c)?.name || 'Category'}<i>✕</i></button>)}
    {f.brands.map(b => <button type="button" key={'b' + b} onClick={() => rm({ brands: f.brands.filter(x => x !== b) })}>{b}<i>✕</i></button>)}
    {f.shops.map(s => <button type="button" key={'s' + s} onClick={() => rm({ shops: f.shops.filter(x => x !== s) })}>{shopName(s === 'own' ? null : s, shops)}<i>✕</i></button>)}
    <button type="button" className="clr" onClick={() => set(F0)}>Clear all</button></div>
}
const FBtn = ({ n, onClick }) => <button type="button" className={'fbtn' + (n ? ' on' : '')} onClick={onClick} aria-label={n ? `Filters, ${n} active` : 'Filters'}><Icon n="sliders" /><span>Filters</span>{n > 0 && <em>{n}</em>}</button>

// "Search by photo" button: opens the camera or the gallery (phones offer both for accept="image/*")
const PhotoBtn = ({ onFile, cls = '' }) => {
  const inp = useRef(null)
  return <label className={'cam ' + cls} role="button" tabIndex={0} aria-label="Search by photo" title="Search by photo" onMouseDown={e => e.preventDefault()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.current?.click() } }}>
    <Icon n="camera" />{cls.includes('vs-new') && <span>New photo</span>}<input ref={inp} type="file" accept="image/*" tabIndex={-1} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} /></label>
}
// Search by photo: the photo is fingerprinted in the browser and compared with every product picture.
// The matching code (lib/visual.js) is downloaded only when someone uses it, so the store stays as small as before.
function VisualSearch({ file: f0, prods, cats, gp, back, loading }) {
  const [file, setFile] = useState(f0), [st, setSt] = useState({ done: 0, total: 0, ranked: NONE }), [err, setErr] = useState(''), [cat, setCat] = useState('all'), [busy, setBusy] = useState(true)
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  useEffect(() => {
    if (!file || !prods.length) return
    const ac = new AbortController(); let on = true
    setErr(''); setCat('all'); setBusy(true); setSt({ done: 0, total: 0, ranked: NONE })
    import('./lib/visual.js').then(async v => {
      if (!/^image\//.test(file.type || 'image/') || file.size > 30 * 1024 * 1024) throw new Error('bad file')
      const q = await v.fingerprintFile(file)
      await v.rankByPhoto(q, prods, { signal: ac.signal, onProgress: x => { if (on) startTransition(() => setSt(x)) } })
      if (on) setBusy(false)
    }).catch(() => { if (on) { setBusy(false); setErr('This photo could not be read. Try another photo (JPG or PNG).') } })
    return () => { on = false; ac.abort() }
  }, [file, prods])
  // "close" is relative to the best match: within 0.1 of it and above 0.5 (wrong products usually score around 0.45)
  const good = useMemo(() => { const top = st.ranked[0]?.s || 0; return st.ranked.filter(x => x.s >= Math.max(0.5, top - 0.1)) }, [st.ranked])
  const close = st.ranked // everything, most similar first; the count above says how many are close
  const catsHere = useMemo(() => { const m = new Map(); close.slice(0, 40).forEach(({ p }) => { if (p.category_id != null) m.set(String(p.category_id), (m.get(String(p.category_id)) || 0) + 1) }); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => cats.find(c => String(c.id) === id)).filter(Boolean) }, [close, cats])
  const list = useMemo(() => (cat === 'all' ? close : close.filter(x => String(x.p.category_id) === cat)).slice(0, 60).map(x => x.p), [close, cat])
  const pct = st.total ? st.done / st.total : 0
  const waiting = loading || !prods.length
  return <><Hdr title="Search by photo" back={back} /><div className="scr vs">
    <section className="vs-q" aria-live="polite">
      <div className="vs-img">{url && <img src={url} alt="Your photo" decoding="async" />}</div>
      <div className="vs-t">
        <b>{err ? 'Could not use this photo' : waiting || busy ? 'Finding similar products…' : good.length ? `${good.length} close match${good.length === 1 ? '' : 'es'}` : 'No close match'}</b>
        <small>{err || (waiting ? 'Loading the store…' : busy ? `Checked ${st.done} of ${st.total} products` : good.length ? 'Closest matches first, then more like it' : 'Nothing looks very close. Closest first; a clearer photo of just the product helps.')}</small>
        {(busy || waiting) && !err && <i className="vs-bar" aria-hidden="true"><em style={{ transform: `scaleX(${pct})` }} /></i>}
        <PhotoBtn cls="vs-new" onFile={setFile} />
      </div>
    </section>
    <p className="vs-tip">Tip: fill the photo with the product, on a plain background, in good light.</p>
    {catsHere.length > 1 && <div className="chips" role="tablist" aria-label="Filter by category"><button type="button" role="tab" aria-selected={cat === 'all'} className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>All</button>{catsHere.map(c => <button type="button" role="tab" key={c.id} aria-selected={cat === String(c.id)} className={cat === String(c.id) ? 'on' : ''} onClick={() => setCat(String(c.id))}>{c.name}</button>)}</div>}
    {!err && <Grid list={list} loading={!list.length && (busy || waiting)} {...gp} />}
  </div></>
}

function SearchScreen({ q0 = '', f0 = F0, s0 = 'rel', still, keep, idx, prods, cats, shops, loading, back, gp, go, recent, addRecent, forget, onPick, seen = NONE }) {
  const [q, setQ] = useState(q0), [f, setF] = useState(() => ({ ...F0, ...f0 })), [sort, setSort] = useState(s0), [sheet, setSheet] = useState(false), inp = useRef(null), wide = useWide(), bar = useWide('(min-width:900px)') // bar: the box stands in the orange bar
  const dq = useDeferredValue(q), t = dq.trim()
  useLayoutEffect(() => { keep.current = { q, f, sort } }) // so the page is the same again after looking at a product
  useEffect(() => { if (!q0 && !fCount({ ...F0, ...f0 }) && s0 === 'rel' && !still) (bar ? document.querySelector('.en-search input') : inp.current)?.focus() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const base = useMemo(() => (t ? searchIn(idx, t) : prods), [idx, t, prods])
  const list = useMemo(() => { const r = applyF(base, f), m = t ? r : mix('all:' + JSON.stringify(f), r); return sort === 'rel' ? m : [...m].sort(SORTS[sort][1]) }, [base, f, sort, t])
  const nar = useMemo(() => (t && !base.loose && !fCount(f) ? narrowIn(idx, t, base) : NONE), [idx, t, base, f])
  const more = useMemo(() => (t && !loading && list.length && list.length < 6 ? alsoLike(prods, list.slice(0, 4), new Set(list.map(p => p.id)), 10) : NONE), [t, loading, list, prods])
  const pop = useMemo(() => (t && !loading && !base.length ? mix('home:all', prods).filter(p => stockOf(p) !== 0).slice(0, 12) : NONE), [t, loading, base, prods])
  const top = () => document.querySelector('.main .scr')?.scrollTo({ top: 0 })
  const here = v => { setQ(v); setF(F0); if (v.trim()) addRecent(v); top() } // another question on the same page
  const ask = useCallback(v => { addRecent(v); go('search', { q: v }) }, [addRecent, go]) // a new page, so "back" returns to this one
  const closeSheet = useCallback(() => setSheet(false), []), photo = <PhotoBtn onFile={f => go('vsearch', { file: f })} />
  return <><Hdr title="Search" back={back} /><div className="scr srch">
    {!bar && <div className="sbox"><SearchBox {...{ idx, cats, shops, recent }} onForget={forget} inputRef={inp} label="Search" value={q} onChange={setQ} onGo={here} onPick={x => (x.k === 'q' ? here(x.v) : onPick(x, q))} placeholder="Search products, brands, shops" extra={photo} /></div>}
    <div className={wide && base.length > 0 ? 'lay' : undefined}>{wide && base.length > 0 && <FilterSide base={base} shops={shops} cats={cats} f={f} set={setF} />}<div className="lay-m">
    {(loading || base.length > 0) && <div className="tools ftools">{!wide && <FBtn n={fCount(f)} onClick={() => setSheet(true)} />}<p className="rcount">{loading ? 'Loading…' : <><b>{list.length}</b> result{list.length === 1 ? '' : 's'}{t && <span className="rc-q"> for “{base.fixed || t}”</span>}</>}</p><select className="inp sort" aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="rel">{t ? 'Best match' : 'Popular'}</option>{Object.entries(SORTS).filter(([k]) => k !== 'pop').map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></div>}
    <FChips f={f} set={setF} shops={shops} cats={cats} />
    {t && base.length > 0 && <>
      {base.fixed && <p className="s-hint"><span>Showing results for <b>{base.fixed}</b> instead of “{t}”.</span></p>}
      {base.near ? <p className="s-hint"><span>{base.missed.length ? <>We have no <b>{base.missed.join(' ')}</b> yet.</> : 'We do not have exactly this yet.'} These come closest.</span></p> : base.loose && <p className="s-hint"><span>Nothing fits every word. These are without <b>{base.missed.join(', ')}</b>.</span></p>}
      {!base.loose && <ReadChips list={base.read} set={v => (v ? ask(v) : go('search', { q: '', sort: 'rel', quiet: 1 }))} />}
      <Narrow list={nar} go={ask} /></>}
    {!t && !fCount(f) && seen.length > 0 && <Rail title="Recently viewed" list={seen} {...gp} />}
    {!loading && !list.length ? (base.length ? <div className="emp"><div className="emp-i"><Icon n="search" /></div><h3>Nothing left</h3><p>Try removing a filter or two.</p><button className="btn" onClick={() => setF(F0)}>Clear filters</button></div> : <Nothing q={t} idx={idx} go={ask} />) : <Grid list={list} loading={loading} {...gp} />}
    {more.length > 1 && <Rail title="You may also like" list={more} {...gp} />}
    {pop.length > 1 && <Rail title="Popular products" list={pop} {...gp} />}
    </div></div>
    {sheet && !wide && <FilterSheet base={base} shops={shops} cats={cats} f={f} onApply={v => { setF(v); setSheet(false) }} onClose={closeSheet} />}
  </div></>
}

// --- live delivery: rider on the map (Everymarkt zone) or courier tracking (outside 4 km) ---
const LiveTrack = ({ o, st }) => {
  const courier = modeOf(o) === 'courier', ad = o.address || {}, home = okLL(ad.lat, ad.lng)
  const r = usePoll(() => api.myRiderLocation(o.id), 8000, !courier && st === 2 && /^[0-9a-f-]{36}$/i.test(String(o.id)), [o.id])
  if (st >= 3 || st === 4) return null
  if (courier) {
    const url = safeUrl(o.courier_url)
    return <section className="tk-card tk-cr"><header><h5>Courier delivery</h5><span className="tk-pill">{o.courier_name || 'Partner courier'}</span></header>
      <div className="tk-row"><span className="tk-ic">📦</span><div>{o.courier_tracking
        ? <><small>Tracking ID</small><b className="tk-tid">{o.courier_tracking}</b><p>Your parcel is with {o.courier_name || 'our courier partner'}. They will call you before delivery.</p></>
        : <><small>{ZONE[orderZone(o)]?.name || 'Courier delivery'} · {ZONE[orderZone(o)]?.eta || '1–4 days'}</small><b>Pathao or a partner courier delivers this order</b><p>Everymarkt packs it and hands it to the courier. Your tracking ID appears here, and you get a notification.</p></>}</div></div>
      {url && <a className="btn tk-go" href={url} target="_blank" rel="noopener noreferrer">Track with {o.courier_name || 'courier'} →</a>}</section>
  }
  if (st !== 2) return null
  const rl = r && okLL(r.lat, r.lng) ? r : null, km = rl && home ? havKm(+rl.lat, +rl.lng, +ad.lat, +ad.lng) : null, eta = etaMin(km)
  const markers = [rl && { id: 'rider', kind: 'rider', lat: rl.lat, lng: rl.lng, label: (rl.name || 'Your rider') + ' · ' + seenAgo(rl.seen) }, home && { id: 'home', kind: 'home', lat: ad.lat, lng: ad.lng, label: 'You' }].filter(Boolean)
  return <section className="tk-card tk-live"><header><h5>Live delivery</h5>{rl && <span className="tk-pill">{km != null ? (km < 0.15 ? 'Arriving now' : `${kmTxt(km)} · about ${eta} min`) : 'On the way'}</span>}</header>
    {markers.length > 0 ? <LiveMap markers={markers} follow="rider" height={230} lazy={lowData()} chip={rl ? { text: (rl.name || 'Rider') + ' · ' + seenAgo(rl.seen), old: !fresh(rl.seen, 2) } : { text: 'Waiting for the rider\'s location…', old: true }} />
      : <p className="tk-wait">Your rider is on the way. The live map appears as soon as their location comes in.</p>}
    {!home && <p className="tk-wait">Tip: pin your location in Addresses next time, so the rider finds you faster.</p>}</section>
}
const lowData = () => { try { const c = navigator.connection; return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) } catch { return false } }

// --- delivery code from the Everymarkt Rider system (only for the signed-in customer's own order) ---
const DeliveryCode = ({ o, st }) => {
  const [d, setD] = useState(null)
  const live = st < 3 && st !== 4 && api.supabase && /^[0-9a-f-]{36}$/i.test(String(o.id))
  useEffect(() => {
    if (!live) return
    let on = true
    const pull = () => (document.hidden || navigator.onLine === false) ? null : api.supabase.rpc('my_delivery', { p_order: String(o.id) }).then(({ data, error }) => { if (on && !error) setD(data || null) }, () => {})
    pull(); const t = setInterval(pull, 20000)
    return () => { on = false; clearInterval(t) }
  }, [live, o.id])
  if (!live || !d?.code) return null
  return <section className="tk-card tk-dc"><header><h5>Delivery code</h5>{d.rider && <span className="tk-pill">Rider {d.rider}</span>}</header>
    <div className="tk-code"><div><small>Give this to the rider</small><b>{d.code}</b></div>{telHref(d.rider_phone) && <a href={telHref(d.rider_phone)}><Icon n="call" />Call rider</a>}</div>
    <p className="h">Share it only after you have your parcel in hand{o.payment_status !== 'paid' ? ' and paid the rider' : ''}. Everymarkt staff will never ask for it on the phone.</p></section>
}

// --- returns & refunds ---
const RHINT = { requested: 'We review requests within 1–2 working days.', approved: 'Keep the item(s) in their packaging. Our rider will collect them and call you first.', received: 'We received the item(s) and are checking them.' }
const ReturnCard = ({ o, st, ret, onStart }) => {
  if (ret) {
    const k = api.returnStep(ret), rej = ret.status === 'rejected', done = ret.status === 'completed', n = (ret.items || []).reduce((a, i) => a + (+i.qty || 1), 0)
    const hint = done ? (ret.kind === 'replace' ? 'Your replacement is on its way.' : `${taka(ret.refund_amount ?? ret.amount)} refunded${ret.refund_to ? ' to ' + ret.refund_to : ''}.`) : rej ? '' : RHINT[ret.status]
    return <section className={'tk-card rtn' + (rej ? ' rej' : done ? ' fin' : '')}><header><h5>Return request</h5><span className={'tk-chip ' + (rej ? 'no' : done ? 'ok' : 'wait')}>{api.returnLabel(ret)}</span></header>
      {!rej && <div className="rtn-st">{api.RETURN_STEPS.map((l, i) => <div key={l} className={i <= k ? 'on' : ''}><i>{i < k || done ? '✓' : i + 1}</i><small>{i === 3 ? (ret.kind === 'replace' ? 'Replaced' : 'Refunded') : l}</small></div>)}</div>}
      <div className="tk-row"><span className="tk-ic"><Icon n="ret" /></span><div><small>{ret.kind === 'replace' ? 'Replacement' : 'Refund'} · {n} item{n === 1 ? '' : 's'} · {new Date(ret.created_at).toLocaleDateString([], { dateStyle: 'medium' })}</small><b>{ret.reason}</b>{ret.details && <p>{ret.details}</p>}<em>{(ret.items || []).map(i => i.name + (i.qty > 1 ? ' ×' + i.qty : '')).join(', ')}</em></div></div>
      {ret.admin_note && <div className="rtn-note"><b>Everymarkt:</b> {ret.admin_note}</div>}
      {hint && <p className="rtn-hint">{hint}</p>}
      {rej && api.canReturn(o) && <button className="btn o" onClick={onStart}>Request again</button>}
    </section>
  }
  if (st !== 3) return null
  if (!api.canReturn(o)) return api.supabase && /^[0-9a-f-]{36}$/i.test(String(o.id)) ? <p className="rtn-closed">{o.delivered_at ? <>The 1-day time to ask for a change has passed. <PolicyLink topics={['change']}>See the policy</PolicyLink></> : `The ${api.RETURN_DAYS}-day return window for this order has closed.`}</p> : null
  return <section className="tk-card rtn cta"><div className="rtn-cta"><span className="tk-ic"><Icon n="ret" /></span><div><b>Something not right?</b><small>Ask for a change, return or refund · {api.returnLeft(o)}</small></div></div><button className="btn o" onClick={onStart}>Request return / refund</button><p className="rtn-hint"><PolicyLink topics={['change', 'refunds']}>How changes and refunds work</PolicyLink></p></section>
}
const BDPHONE = /^(?:\+?88)?01[3-9]\d{8}$/
function ReturnScreen({ o, user, back, say, onDone }) {
  const its = o.items || []
  const [sel, setSel] = useState(() => (its.length === 1 ? { 0: its[0].qty || 1 } : {}))
  const [reason, setReason] = useState(''), [kind, setKind] = useState('refund'), [details, setDetails] = useState(''), [busy, setBusy] = useState(false)
  const [to, setTo] = useState(() => o.bkash_sender || o.address?.phone || user?.mobile || '')
  const picked = Object.keys(sel), amount = picked.reduce((a, i) => a + (+its[i].price || 0) * sel[i], 0), needWhy = reason === 'Other' || reason === 'Not as described' || reason === 'Damaged or broken'
  const toggle = i => setSel(s => { const n = { ...s }; if (n[i]) delete n[i]; else n[i] = its[i].qty || 1; return n })
  const step = (i, d) => setSel(s => ({ ...s, [i]: Math.max(1, Math.min(its[i].qty || 1, s[i] + d)) }))
  const submit = async () => {
    if (!picked.length) return say('Choose the item(s) you want to return')
    if (!reason) return say('Tell us what happened')
    if (needWhy && details.trim().length < 10) return say('Add a few words about the problem (at least 10 characters)', 3000)
    if (kind === 'refund' && !BDPHONE.test(to.replace(/[\s-]/g, ''))) return say('Enter the bKash / Nagad number for your refund (01XXXXXXXXX)', 3200)
    setBusy(true)
    try { onDone(await api.requestReturn({ order: o, items: picked.map(i => ({ id: its[i].id, variant: its[i].variant, qty: sel[i] })), kind, reason, details, refundTo: kind === 'refund' ? to.replace(/[\s-]/g, '') : '' })) }
    catch (e) { say(e?.message || 'Could not send your request.', 3500); setBusy(false) }
  }
  return <><Hdr title="Return or refund" back={back} /><div className="scr narrow rtf">
    <div className="rtf-hero"><span><Icon n="ret" /></span><div><b>Order #{o.order_no}</b><small>{api.returnLeft(o)} to send your request</small></div></div>
    <h5 className="rtf-t">1. Which items?</h5>
    <div className="rtf-its">{its.map((i, k) => { const on = !!sel[k]; return <div key={i.key || k} className={'rti' + (on ? ' on' : '')}>
      <button type="button" className="rti-m" role="checkbox" aria-checked={on} onClick={() => toggle(k)}><i className="rti-c">{on ? '✓' : ''}</i><Pic p={i} /><span><b>{i.name}</b><small>{i.variant && i.variant !== 'Standard' ? i.variant + ' · ' : ''}{taka(i.price)} × {i.qty}</small></span></button>
      {on && (i.qty || 1) > 1 && <div className="qty rti-q"><button type="button" aria-label="Fewer" onClick={() => step(k, -1)}>−</button><span>{sel[k]}</span><button type="button" aria-label="More" onClick={() => step(k, 1)}>+</button></div>}</div> })}</div>
    <h5 className="rtf-t">2. What happened?</h5>
    <div className="chips wrap">{api.RETURN_REASONS.map(r => <button type="button" key={r} className={reason === r ? 'on' : ''} aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
    <label className="lbl">{needWhy ? 'Describe the problem' : 'Anything else? (optional)'}<textarea className="inp" rows="3" maxLength={600} placeholder={reason === 'Damaged or broken' ? 'What is damaged? Was the box damaged too?' : 'Tell us more so we can help faster'} value={details} onChange={e => setDetails(e.target.value)} /></label>
    <h5 className="rtf-t">3. What would you like?</h5>
    <div className="rtf-k">{[['refund', 'Refund my money', 'Sent to your bKash / Nagad', 'card'], ['replace', 'Replacement', 'Same item, sent again', 'box']].map(([k, l, d, ic]) => <button type="button" key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}><span><Icon n={ic} /></span><b>{l}</b><small>{d}</small></button>)}</div>
    {kind === 'refund' && <label className="lbl">bKash / Nagad number for the refund<input className="inp" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={to} onChange={e => setTo(e.target.value)} /></label>}
    <div className="rtf-sum"><span>{kind === 'refund' ? 'Estimated refund' : 'Items to replace'}</span><b>{kind === 'refund' ? taka(amount) : picked.reduce((a, i) => a + sel[i], 0) + ' item(s)'}</b></div>
    <div className="note"><span>📦 Keep the item(s) and packaging. If we approve, our rider collects them from your address. Delivery charges are not refunded. If the product is fine but does not suit you (for example wrong size), you pay the shipping cost for the change. <PolicyLink topics={['change', 'refunds']}>Read the policy</PolicyLink></span></div>
  </div>
  <div className="buybar one"><button className="btn" disabled={busy} onClick={submit}>{busy ? <i className="spin" /> : 'Send request'}</button></div></>
}

const PRow = ({ ic, l, sub, v, n, onClick, href, danger }) => {
  const inner = <><span className="pr-i"><Icon n={ic} /></span><span className="pr-l">{l}{sub && <small>{sub}</small>}</span>{n > 0 && <em className="pr-n">{n > 99 ? '99+' : n}</em>}{v != null && v !== '' && <span className="pr-v">{v}</span>}{(onClick || href) && !danger && <span className="pr-c"><Icon n="chev" /></span>}</>
  const cls = 'pr' + (danger ? ' bad' : '') + (onClick || href ? '' : ' ro')
  return href ? <a className={cls} href={href}>{inner}</a> : onClick ? <button type="button" className={cls} onClick={onClick}>{inner}</button> : <div className={cls}>{inner}</div>
}
const APP_V = '5.0'
const Profile = memo(({ user, admin, wishCount, place, tab, go, onLogout, authed, onLogin, unread, onBell, active, fee, orderN, followN, pay, setPay, recentN, onClearRecent, onShops, onSaveMe, say }) => {
  const [lite, setLite] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('lite'))
  const [ed, setEd] = useState(null), [busy, setBusy] = useState(false)
  const toggleLite = () => { const v = !lite; setLite(v); document.documentElement.classList.toggle('lite', v); document.documentElement.classList.toggle('lite-user', v); try { localStorage.setItem('pk_lite', JSON.stringify(v)) } catch { /* storage unavailable */ } say(v ? 'Data saver on' : 'Data saver off') }
  const name = authed ? String(user?.name || 'Everymarkt shopper').trim() : 'Guest'
  const sub = authed ? user?.email || user?.mobile || user?.phone || '' : 'Log in or create an account'
  const promo = !authed ? ['Join Everymarkt', 'Log in to order, track your deliveries and keep your wishlist on every device.', 'Log in', onLogin, null]
    : admin ? ['Store admin', 'Manage categories and products, and keep the store up to date.', 'Manage', () => go('manage'), null]
      : ['Sell on Everymarkt', 'Open your shop, list products and reach customers across Chattogram.', 'Start', null, '/merchant']
  const PBtn = promo[4] ? 'a' : 'button'
  const save = async e => {
    e.preventDefault()
    const n = ed.name.trim(), ph = ed.phone.replace(/[\s-]/g, '')
    if (n.length < 2) return say('Enter your name')
    if (ph && !/^(\+?88)?01[3-9]\d{8}$/.test(ph)) return say('Enter a valid mobile number, like 01712345678', 2600)
    setBusy(true)
    try { await onSaveMe({ name: n, phone: ph }); setEd(null); say('Profile saved') } catch (x) { say(x?.message || 'Could not save. Try again.', 2600) }
    setBusy(false)
  }
  const share = async () => {
    const url = location.origin + '/', text = 'Shop from trusted local sellers on Everymarkt'
    try { if (navigator.share) { await navigator.share({ title: 'Everymarkt', text, url }); return } } catch (x) { if (x?.name === 'AbortError') return }
    copyText(url, say, 'Link copied. Send it to a friend.')
  }
  const update = async () => {
    say('Getting the latest version…', 1500)
    try { const r = await navigator.serviceWorker?.getRegistrations?.(); await Promise.all((r || []).map(x => x.update())) } catch { /* no service worker */ }
    setTimeout(() => location.reload(), 400)
  }
  const stats = [['Orders', orderN, () => tab('orders')], ['Wishlist', wishCount, () => go('wishlist')], ['Following', followN, onShops]]
  return <div className="scr narrow pf2">
    <div className="pf2-h"><button type="button" className="ib" aria-label="Back to home" onClick={() => tab('home')}><Icon n="back" /></button><h2>Profile</h2><button type="button" className="ib" aria-label="Search" onClick={() => go('search', { q: '' })}><Icon n="search" /></button></div>
    <div className="pf2-card">
      {authed ? <div className="pf2-me"><span className="pf2-av" aria-hidden="true">{name.charAt(0).toUpperCase()}</span><span className="pf2-id"><b>{name}{admin && <em>Admin</em>}</b>{sub && <small>{sub}</small>}</span>
        {!ed && <button type="button" className="pf2-ed" onClick={() => setEd({ name: user?.name || '', phone: user?.mobile || (/^\+?\d[\d\s-]+$/.test(user?.phone || '') ? user.phone : '') })}>Edit</button>}</div>
        : <button type="button" className="pf2-me" onClick={onLogin}><span className="pf2-av" aria-hidden="true">G</span><span className="pf2-id"><b>Guest</b><small>{sub}</small></span><span className="pr-c"><Icon n="chev" /></span></button>}
      {ed && <form className="pf2-form" onSubmit={save}>
        <label><span>Full name</span><input value={ed.name} onChange={e => setEd(x => ({ ...x, name: e.target.value }))} maxLength={80} autoComplete="name" required /></label>
        <label><span>Mobile number <small>(for delivery calls)</small></span><input type="tel" inputMode="numeric" value={ed.phone} onChange={e => setEd(x => ({ ...x, phone: e.target.value }))} placeholder="01XXXXXXXXX" maxLength={16} autoComplete="tel" /></label>
        <div className="pf2-fa"><button type="button" className="pf2-b2" onClick={() => setEd(null)}>Cancel</button><button className="pf2-b1" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>}
      {authed && !ed && <div className="pf2-stats">{stats.map(([l, v, fn]) => <button key={l} type="button" onClick={fn}><b>{v || 0}</b><small>{l}</small></button>)}</div>}
    </div>
    <div className="pf2-pro"><span className="pf2-st" aria-hidden="true"><Icon n="spark" /></span><div><b>{promo[0]}</b><p>{promo[1]}</p></div>
      <PBtn className="pf2-go" {...(promo[4] ? { href: promo[4] } : { type: 'button', onClick: promo[3] })}>{promo[2]}<Icon n="chev" /></PBtn></div>
    <p className="pf2-cap">My shopping</p>
    <div className="pf2-g">
      <PRow ic="receipt" l="My orders" sub={active ? `${active} on the way or being packed` : 'Track and reorder'} n={active} onClick={() => tab('orders')} />
      <PRow ic="heart" l="Wishlist" v={wishCount || ''} onClick={() => go('wishlist')} />
      <PRow ic="bell" l="Notifications" n={unread} onClick={onBell} />
      <PRow ic="ret" l="Returns & refunds" sub="Check at the door, or ask within 1 day" onClick={() => tab('orders')} />
      <PRow ic="store" l="Shops I follow" v={followN || ''} onClick={onShops} />
    </div>
    <p className="pf2-cap">Delivery &amp; payment</p>
    <div className="pf2-g">
      <PRow ic="pin" l="Delivery address" sub={place || 'Pin your location for the exact charge'} v={`from ৳${fee}`} onClick={() => go('address')} />
      <div className="pr pf2-pay"><span className="pr-i"><Icon n="wallet" /></span><span className="pr-l">Preferred payment<small>Selected for you at checkout</small></span>
        <div className="pf2-seg" role="radiogroup" aria-label="Preferred payment">{PAYS.map(([k], i) => <button key={k} type="button" role="radio" aria-checked={pay === i} className={pay === i ? 'on' : ''} onClick={() => { setPay(i); say(k + ' selected') }}>{k === 'Debit/Credit Card' ? 'Card' : k === 'Cash on Delivery' ? 'Cash' : k}</button>)}</div></div>
    </div>
    <p className="pf2-cap">App settings</p>
    <div className="pf2-g">
      <div className="pr"><span className="pr-i"><Icon n="bolt" /></span><span className="pr-l">Data saver<small>Fewer animations, faster on slow internet</small></span>
        <button type="button" role="switch" aria-checked={lite} aria-label="Data saver" className={'pf2-sw' + (lite ? ' on' : '')} onClick={toggleLite}><i /></button></div>
      <PRow ic="clock" l="Clear search history" sub={recentN ? `${recentN} recent search${recentN === 1 ? '' : 'es'}` : 'Nothing saved'} onClick={recentN ? () => { onClearRecent(); say('Search history cleared') } : undefined} />
      <PRow ic="share" l="Share Everymarkt" sub="Invite friends and family" onClick={share} />
      <PRow ic="info" l="App version" sub="Tap to get the latest version" v={'Everymarkt ' + APP_V} onClick={update} />
    </div>
    <p className="pf2-cap">Policies</p>
    <div className="pf2-g">
      <PRow ic="shield" l="Buyer Policy" sub="Payment, checking your product, changes and refunds" onClick={() => go('policies', { who: 'buyer' })} />
      <PRow ic="store" l="Seller Policy" sub="Commission, packing times and payouts" onClick={() => go('policies', { who: 'seller' })} />
      <PRow ic="lock" l="Privacy Policy" sub="What we collect and who sees it" href="/privacy" />
      <PRow ic="info" l="Content rules" sub="What may be sold and written, and how to report" href="/content-rules" />
    </div>
    <p className="pf2-cap">Work with us</p>
    <div className="pf2-g">
      {promo[4] !== '/merchant' && <PRow ic="store" l="Sell on Everymarkt" sub="Open your own shop" href="/merchant" />}
      <PRow ic="bike" l="Deliver with Everymarkt" sub="Earn as a rider in Chattogram" href="/rider" />
      {admin && promo[0] !== 'Store admin' && <PRow ic="grid" l="Manage store" onClick={() => go('manage')} />}
    </div>
    <div className="pf2-trust"><span><Icon n="shield" />Verified shops only</span><span><Icon n="card" />Cash on delivery</span><span><Icon n="box" />Check on delivery</span></div>
    {authed && <div className="pf2-g"><PRow ic="logout" l="Log out" onClick={onLogout} danger /></div>}
    <div className="pf2-g"><PRow ic="user" l="Delete my account" sub="Remove your account and your personal data" href="/delete-account" /></div>
  </div>
})

// ---------------- Login / sign-up screen (soft wave hero + white sheet) ----------------
// soft flowing contour lines (like silk), drawn once
const PA_LINES = (shift, n) => Array.from({ length: n }, (_, i) => { const y = 20 + i * 11, a = 38 + i * 1.6; return `M-40 ${y + shift} C 110 ${y - a} 230 ${y + a + 30} 400 ${y + 6} S 640 ${y - a} 760 ${y + 18}` })
const PA_W1 = PA_LINES(0, 26), PA_W2 = PA_LINES(14, 22)
const PA_ITEMS = [
  ['phone', '8%', '58%', '52px', '-8deg', '0s', '5.5s'], ['bag', '74%', '44%', '58px', '7deg', '.12s', '6.5s', 'pk'],
  ['home', '42%', '58%', '42px', '5deg', '.24s', '5s'], ['shoes', '86%', '64%', '40px', '-6deg', '.36s', '7s'],
  ['clothes', '26%', '30%', '38px', '9deg', '.48s', '6s', 'pk'],
]
const PA_HEART = <path d="M12 20.5s-7.8-4.7-9.6-9.7C1.2 7.4 3.1 4.2 6.4 4.2c2 0 3.5 1 5.6 3 2.1-2 3.6-3 5.6-3 3.3 0 5.2 3.2 4 6.6-1.8 5-9.6 9.7-9.6 9.7z" />
const PA_TXT = {
  login: ['Welcome back', <>Good to see you again. <b>Your favourites are waiting.</b></>],
  signup: ['Create your account', <>Fashion, gadgets, home, groceries and more from <b>verified sellers</b>, delivered to you.</>],
  forgot: ['Reset your password', <>Enter your account email and we will send you a <b>reset link</b>.</>],
  reset: ['Set a new password', <>Choose a new password for your <b>Everymarkt</b> account.</>],
}
function AuthScreen({ mode, setMode, form, setForm, showPw, setShowPw, shake, busy, onSubmit, onClose, onGoogle }) {
  // phone status bar matches the soft pink hero while this screen is open
  useEffect(() => {
    let m = document.querySelector('meta[name="theme-color"]'); const had = !!m, old = m?.getAttribute('content')
    if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m) }
    m.setAttribute('content', '#ffece1')
    return () => { if (had) m.setAttribute('content', old || ''); else m.remove() }
  }, [])
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))
  const [h, sub] = PA_TXT[mode] || PA_TXT.login
  const inUp = mode === 'login' || mode === 'signup'
  let i = 0
  const st = () => ({ '--i': i++ })
  return <div className="pa">
    <div className="pa-hero">
      <svg className="pa-waves" viewBox="0 0 720 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g className="w1" fill="none" stroke="currentColor" strokeWidth="1.1">{PA_W1.map((d, k) => <path key={k} d={d} />)}</g>
        <g className="w2" fill="none" stroke="currentColor" strokeWidth=".9">{PA_W2.map((d, k) => <path key={k} d={d} />)}</g>
      </svg>
      <div className="pa-float" aria-hidden="true">
        {PA_ITEMS.map(([k, x, y, s, r, dl, d, pk]) => <span key={k} className={pk || ''} style={{ left: x, top: y, '--s': s, '--r': r, '--dl': dl, '--d': d }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{CAT_SVG[k] || PA_HEART}</svg></span>)}
        <span style={{ left: '56%', top: '30%', '--s': '34px', '--r': '-10deg', '--dl': '.6s', '--d': '4.5s', color: '#f05722' }}><svg viewBox="0 0 24 24" fill="currentColor" stroke="none">{PA_HEART}</svg></span>
      </div>
      <i className="pa-spark" style={{ left: '30%', top: '36%' }} /><i className="pa-spark" style={{ left: '64%', top: '62%', animationDelay: '.9s' }} /><i className="pa-spark" style={{ left: '90%', top: '30%', animationDelay: '1.6s' }} />
      <header className="pa-top">
        <button type="button" className="pa-back" onClick={onClose}><Icon n="chev" />Back</button>
        <span className="pa-brand" aria-label="Everymarkt"><img src="/logo-mark.webp?v=4" width="30" height="30" alt="" decoding="async" draggable="false" /><b><span className="bp">Every</span><span className="bi">markt</span></b></span>
      </header>
    </div>
    <div className="pa-sheet"><div className="pa-in">
      <form className={'pa-st' + (shake ? ' shake' : '')} onSubmit={onSubmit} noValidate key={mode}>
        <div className="pa-h" style={st()}><h2>{h}</h2><p>{sub}</p></div>
        {mode === 'signup' && <label className="pa-f" style={st()}><Icon n="user" /><input placeholder="Enter full name" aria-label="Full name" autoComplete="name" enterKeyHint="next" value={form.name} onChange={set('name')} /></label>}
        {mode === 'signup' && <label className="pa-f" style={st()}><Icon n="phone" /><input placeholder="Phone number (01XXXXXXXXX)" aria-label="Phone number" type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" value={form.phone} onChange={set('phone')} /></label>}
        {mode !== 'reset' && <label className="pa-f" style={st()}><Icon n="mail" /><input placeholder="Enter email" aria-label="Email address" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck="false" enterKeyHint={mode === 'forgot' ? 'go' : 'next'} value={form.id} onChange={set('id')} /></label>}
        {mode !== 'forgot' && <label className="pa-f" style={st()}><Icon n="lock" /><input placeholder={mode === 'reset' ? 'New password' : 'Password'} aria-label="Password" type={showPw ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} enterKeyHint={mode === 'login' ? 'go' : 'next'} value={form.pw} onChange={set('pw')} />
          <button type="button" className="pa-eye" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(v => !v)}><Icon n={showPw ? 'eyeoff' : 'eye'} /></button></label>}
        {(mode === 'signup' || mode === 'reset') && <label className="pa-f" style={st()}><Icon n="lock" /><input placeholder="Confirm password" aria-label="Confirm password" type={showPw ? 'text' : 'password'} autoComplete="new-password" enterKeyHint="go" value={form.pw2} onChange={set('pw2')} /></label>}
        {mode === 'login' ? <div className="pa-row" style={st()}><button type="button" className="pa-link" onClick={() => setMode('forgot')}>Forgot password?</button></div> : <div style={{ height: 6 }} />}
        <div style={st()}><button className="pa-go" type="submit" disabled={busy}>{busy ? <i className="spin" /> : <>{{ login: 'Log In', signup: 'Get Started', forgot: 'Send Reset Link', reset: 'Update Password' }[mode]}<Icon n="chev" /></>}</button></div>
        {inUp && <div style={st()}>
          <div className="pa-or"><span>{mode === 'login' ? 'Sign in with' : 'Sign up with'}</span></div>
          <button type="button" className="pa-gg" onClick={onGoogle}><GoogleG />Continue with Google</button>
        </div>}
        {mode === 'signup' && <div style={st()}><PolicyAgree act="creating an account" more /></div>}
        <p className="pa-sw" style={st()}>{mode === 'forgot' ? <>Remembered it? <button type="button" className="pa-link" onClick={() => setMode('login')}>Back to login</button></>
          : mode === 'reset' ? null
          : <>{mode === 'login' ? "Don't have an account?" : 'Already have an account?'} <button type="button" className="pa-link" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Sign Up' : 'Log In'}</button></>}</p>
        <ul className="pa-trust" style={st()}><li><Icon n="shield" />Verified sellers</li><li><Icon n="truck" />Delivery from ৳40</li><li><Icon n="lock" />Private &amp; secure</li></ul>
      </form>
    </div></div>
  </div>
}

/* ---------- Home v2: greeting, quick actions, shops (modern mobile home) ---------- */
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
// a brand that the seller left empty is read from the name (lib/brands.js), for every way a product comes in
const getProducts = async () => named(await readProducts())
const getProductsByIds = async ids => { const m = await readByIds(ids); if (m) named([...m.values()]); return m }
const isNew = p => !!p?.created_at && Date.now() - new Date(p.created_at).getTime() < 14 * 864e5
const shopNames = { m: {} } // set by the store, so a card without a brand shows its shop
const shopLabel = p => (p.shop_id ? shopNames.m[p.shop_id]?.name || '' : 'Everymarkt')
// The coloured cards on the home page: big ones in a row that can be swiped, then white ones with four pictures (lib/looks.js, lib/LookCards.jsx)
const BigCards = memo(({ list, go }) => list.length ? <section className={'lkb-r n' + Math.min(list.length, 4)} aria-label="Shop by kind"><RailS n={list.length}>{list.map(c => <BigCard key={c.id} c={c} go={go} />)}</RailS></section> : null)
const SmallCards = memo(({ rows, r, go }) => rows[r] ? <div className={'lkq-r n' + rows[r].length} style={{ '--n': rows[r].length }}>{rows[r].map((c, i) => <SmallCard key={c.id} c={c} go={go} i={r * 4 + i} />)}</div> : null)

// where the customer is on this page: how far down, and how far every row was swiped
const ROWS = '.main .rail-s,.main .lkq-r'
const whereNow = () => { const y = document.querySelector('.main .scr')?.scrollTop || 0, x = [...document.querySelectorAll(ROWS)].map(e => e.scrollLeft); return y || x.some(Boolean) ? { y, x } : null }
const backTo = ({ y, x }) => {
  let n = 0, f = 0
  const set = () => {
    const el = document.querySelector('.main .scr'), rows = document.querySelectorAll(ROWS); if (!el) return
    el.scrollTop = y; if (rows.length === x.length) x.forEach((v, i) => { if (v) rows[i].scrollLeft = v })
    if (el.scrollTop < y - 2 && n++ < 12) f = requestAnimationFrame(set) // the page is still growing
  }
  set(); return () => cancelAnimationFrame(f)
}

export default function App() {
  const [oflt, setOflt] = useState('all')
  useLiquid(); usePerf()
  const [stack, setStack] = useState([{ s: 'splash' }])
  const [user, setUser] = useState(() => { try { return api.getUser() } catch { return null } })
  // Products are never shown from a saved copy: it could still hold ones that were deleted. The splash screen covers the first load.
  const boot = useRef(null); if (!boot.current) { boot.current = { l: readLS('ms_loc', null) }; try { localStorage.removeItem('pk_p'); localStorage.removeItem('pk_pt'); localStorage.removeItem('pk_welcome_seen') } catch { /* storage unavailable */ } } // clears the copy older versions saved
  const [cats, setCats] = useState(() => readLS('pk_c', [])), [prods, setProds] = useState([]), [shops, setShops] = useState(() => readLS('pk_s', {})), [loading, setLoading] = useState(true)
  const [cartAll, setCart] = useState(() => { const c = readLS('ms_cart', []); return Array.isArray(c) ? c : [] })
  const [live, setLive] = useState(false), liveR = useRef(false); liveR.current = live // true once the real catalogue has arrived
  const [orders, setOrders] = useState([]), [liveSt, setLiveSt] = useState({})
  const [mode, setMode] = useState(() => api.RECOVERY_LINK ? 'reset' : api.LINK_EXPIRED ? 'forgot' : 'login')
  const [form, setForm] = useState({ name: '', phone: '', id: '', pw: '', pw2: '' }), [showPw, setShowPw] = useState(false), [shake, setShake] = useState(false), [busy, setBusy] = useState(false)
  const [loc, setLoc] = useState(() => ({ city: 'Chattogram', area: '', line: '', ...(boot.current.l || {}) }))
  const [addr, setAddr] = useState(() => {
    const l = boot.current.l
    return { name: '', phone: '', address: fullAddr(l), note: '', lat: l?.lat, lng: l?.lng }
  })
  const [pay, setPay] = useState(() => { const v = readLS('pk_pay', 0); return Number.isInteger(v) && v >= 0 && v < PAYS.length ? v : 0 }), [promo, setPromo] = useState(() => readLS('pk_promo', '')), [coupon, setCoupon] = useState(null), [cbusy, setCbusy] = useState(false), [pubC, setPubC] = useState(NONE)
  const [dcfg, setDcfg] = useState(() => setDeliveryCfg(api.cachedDeliveryCfg()))
  const [q, setQ] = useState(''), [nc, setNc] = useState({ name: '', icon: '🛍️' })
  const [np, setNp] = useState({ name: '', price: '', category_id: '', image_url: '' })
  const [wish, setWish] = useState(() => readLS('ms_wish', []))
  const [dir, setDir] = useState('fade'), [sort, setSort] = useState('pop'), [chip, setChip] = useState('All'), dq = useDeferredValue(q)
  const toastR = useRef({}), wishPrev = useRef(null), wishUser = useRef(''), prodsR = useRef([]), recov = useRef(!!api.RECOVERY_LINK)

  const [gate, setGate] = useState(null) // why the "please log in" sheet is open (null = closed)
  const [rv, setRv] = useState(() => readLS('pk_rv', [])), [recent, setRecent] = useState(() => readLS('pk_rs', [])), [sgOn, setSgOn] = useState(false)
  const [cf, setCf] = useState(F0), [csheet, setCsheet] = useState(false), [rets, setRets] = useState([]), [retTick, setRetTick] = useState(0)
  // one lookup table instead of scanning the whole catalogue (cart stock checks, product screen, notifications)
  const byId = useMemo(() => new Map(prods.map(x => [String(x.id), x])), [prods]), byIdR = useRef(byId); byIdR.current = byId
  // The cart keeps every line, but only what a shop still sells is counted, priced and ordered ("cart").
  // Removed, hidden and sold-out items ("goneL") stay visible with the reason, like on any big marketplace.
  const { cart, goneL } = useMemo(() => {
    const cart = [], goneL = [], used = new Map() // used: sizes of one product share its stock
    for (const i of cartAll) {
      const p = byId.get(String(i.id)), st = stockOf(p), had = used.get(String(i.id)) || 0, why = !live ? '' : !p ? 'No longer available' : stockOf(p) === 0 ? 'Sold out' : i.variant && p.variants?.length && !p.variants.some(v => v.label === i.variant) ? 'This option is no longer sold' : st != null && had >= st ? 'No more in stock' : optStock(byLabel(p, i.variant)) === 0 ? 'This option is sold out' : needsPick(p) && !i.variant ? 'Choose a size or colour again' : ''
      if (why) goneL.push([i, why, p]); else { cart.push(i); used.set(String(i.id), had + i.qty) }
    }
    return { cart, goneL }
  }, [cartAll, byId, live])
  const cartR = useRef(cartAll); cartR.current = cartAll // every line
  const buyR = useRef(cart); buyR.current = cart // only what can be ordered
  const wide = useWide()
  const cur = stack[stack.length - 1]
  const s = cur.s
  const admin = useMemo(() => !!user && !!safeAdmin(user), [user])

  const depth = useRef(0), after = useRef(null), popped = useRef(false)
  // collapse every pushed history entry (used when jumping to a tab / finishing an order), then run fn
  const collapse = useCallback(fn => {
    const n = depth.current; depth.current = 0
    if (!n) return fn()
    after.current = fn
    try { history.go(-n) } catch { after.current = null; return fn() }
    setTimeout(() => { const f = after.current; if (f) { after.current = null; f() } }, 400)
  }, [])
  const ahead = useRef([]) // pages the customer went back from: the forward button of the browser opens them again
  const srchNow = useRef(null) // the search page as the customer left it: words, filters, order
  const go = useCallback((s, p = {}) => {
    if (s === 'category') { setQ(''); setCf(F0); setChip('All') }
    setDir('fwd'); depth.current++; ahead.current = []
    try { history.pushState({ ms: depth.current, b: BOOT }, '') } catch { /* history blocked */ }
    const at = whereNow(); setStack(a => [...a.slice(0, -1), { ...a[a.length - 1], ...(a[a.length - 1].s === 'search' ? srchNow.current : null), at }, { s, ...p }])
  }, [])
  // going back: the page opens where the customer left it, also the rows that were swiped
  const level = stack.length
  useLayoutEffect(() => { if (dir === 'back' && cur.at) return backTo(cur.at) }, [level]) // eslint-disable-line react-hooks/exhaustive-deps
  const tab = useCallback(s => { setQ(''); setDir('fade'); setStack([{ s }]); collapse(() => {}) }, [collapse])
  const popOne = useCallback(() => { if (depth.current > 0) { ahead.current[depth.current] = topR.current; depth.current--; setDir('back'); setStack(a => (a.length > 1 ? a.slice(0, -1) : a)) } }, [])
  const back = useCallback(() => {
    if (depth.current > 0) {
      popped.current = false
      try { history.back() } catch { popOne(); return }
      setTimeout(() => { if (!popped.current) popOne() }, 300) // fallback if the browser never fires popstate
    } else tab('home')
  }, [popOne, tab])
  useEffect(() => {
    const h = () => {
      popped.current = true
      const f = after.current
      if (f) { after.current = null; f(); setTimeout(() => sync.current(), 0); return }
      const st = history.state
      if (st?.b !== BOOT) { // a step from before a reload: its address says which page it was
        if (location.pathname === want.current) return // only a jump inside the page
        depth.current = 0; ahead.current = []; markHere(); setQ(''); setCf(F0); setChip('All'); setDir('back'); setStack([screenOf(routeOf(location.pathname))]); return
      }
      if (st.ms > depth.current) { const x = ahead.current[st.ms] || screenOf(routeOf(location.pathname)); depth.current = st.ms; if (x.s === 'category') { setQ(''); setCf(F0); setChip('All') } setDir('fwd'); setStack(a => [...a, x]); return } // the forward button
      popOne()
    }
    markHere()
    window.addEventListener('popstate', h)
    return () => window.removeEventListener('popstate', h)
  }, [popOne])
  const markHere = () => { try { history.replaceState({ ms: 0, b: BOOT }, '') } catch { /* history blocked */ } }
  // the address bar follows the page that is open (nothing is loaded again)
  const topR = useRef(cur); topR.current = cur
  const want = useRef(location.pathname), sync = useRef(null)
  sync.current = () => { try { if (location.pathname !== want.current) history.replaceState(history.state, '', want.current) } catch { /* history blocked */ } }
  const say = useCallback((m, ms = 1800) => { const o = toastR.current; if (o.fn) o.fn(m, ms); else o.pend = [m, ms] }, [])
  const open = useCallback(p => go('product', { p }), [go])
  const openTrack = useCallback(order => go('tracking', { order }), [go])
  const like = useCallback(id => setWish(w => w.includes(id) ? w.filter(x => x !== id) : [...w, id]), [])
  // Log out: forget everything personal on this device's screen (orders, notifications, coupon, name and phone
  // in the delivery form), then go to Home. The cart and address stay.
  const logout = useCallback(async () => {
    await safe(() => api.signOut())
    setUser(null); setOrders([]); setRets([]); setNotifs([]); setFollowing(new Set()); setLiveSt({}); setGate(null)
    setCoupon(null); setPromo(''); writeLS('pk_promo', ''); setAddr(a => ({ ...a, name: '', phone: '' }))
    tab('home'); say('You are logged out. Your cart is still here.', 2600)
  }, [tab, say])
  const saveLoc = useCallback(v => {
    if (!v) return say('Add your area or full address')
    setLoc(v); writeLS('ms_loc', v); setAddr(a => ({ ...a, address: fullAddr(v), lat: v.lat, lng: v.lng })); say('Address saved'); back()
  }, [say, back])
  const bad = useCallback(m => { say(m); setShake(true); setTimeout(() => setShake(false), 480) }, [say])
  // ---- login on demand: browsing is open to everyone, an account is needed only to order / ask / follow ----
  const authed = !!realUid(user) || (!api.supabase && !!user)
  const pending = useRef(null) // what the person was doing when we asked them to log in ('checkout' resumes it)
  const needLogin = useCallback(why => setGate(why || 'login'), [])
  const goLogin = useCallback(() => { pending.current = null; setMode('login'); go('auth') }, [go])
  const openAuth = m => { pending.current = gate === 'checkout' ? 'checkout' : null; setGate(null); setMode(m); go('auth') }
  const finishAuth = () => {
    const n = pending.current; pending.current = null
    if (n === 'checkout') { setDir('fwd'); setStack(a => [...a.slice(0, -1), { s: 'checkout' }]) } // swap the login screen for checkout
    else if (depth.current > 0) back()
    else tab('home')
  }
  const googleGate = () => { try { sessionStorage.setItem('pk_after', gate === 'checkout' ? 'checkout' : '') } catch { /* storage unavailable */ } setGate(null); api.signInWithGoogle().catch(e => say(e?.message || 'Google login failed')) }
  const closeAuth = () => { pending.current = null; setMode('login'); if (depth.current > 0) back(); else tab('home') }

  // Deleted or hidden products: remembered with the time, so a slow answer that was asked for earlier can never bring one back.
  const goneR = useRef(new Map())
  const dropProds = useCallback(ids => {
    const t = Date.now(), g = new Set(ids.map(String)); g.forEach(id => goneR.current.set(id, t))
    if (!prodsR.current.some(p => g.has(String(p.id)))) return
    sigs.current.p = null // the next full load must compare with this, not with the older list
    setProds(a => a.filter(p => !g.has(String(p.id))))
  }, [])
  const goneSince = useCallback((id, t0) => (goneR.current.get(String(id)) ?? -1) >= t0, [])
  const busyL = useRef(false), againL = useRef(null), sigs = useRef({ c: null, p: null, s: null }), shopTry = useRef(0), sinceR = useRef(null), fullR = useRef(0)
  // Seller names: a complete list (public_shops) replaces what we have; a partial one is only added.
  // Nothing ever wipes a name the screen already shows, so a product never falls back to "Marketplace seller"
  // because of a slow network, a timeout or row-level security on an older setup.
  const mergeShops = useCallback(sh => {
    if (!sh) return
    setShops(prev => {
      const next = sh.complete ? { ...sh } : { ...prev, ...sh }
      const sg = JSON.stringify(next)
      if (sigs.current.s === sg) return prev
      sigs.current.s = sg; idle(() => writeLS('pk_s', next))
      return next
    })
  }, [])
  // only = 'p' reloads just the products, 'm' just the categories and shops; anything else reloads everything.
  // Never runs two loads at once, and skips the re-render when the data did not change.
  const load = useCallback(async only => {
    if (busyL.current) { const w = only || 'all'; againL.current = !againL.current || againL.current === w ? w : 'all'; return }
    busyL.current = true
    const t0 = Date.now(), stamp = only === 'm' ? null : api.catalogSince() // the moment of this load: later only what changed after it is asked for
    try {
      if (only !== 'p') shopTry.current = Date.now()
      const [c, p0, sh] = await Promise.all([only === 'p' ? null : safe(() => api.getCategories()), only === 'm' ? null : safe(() => getProducts()), only === 'p' ? null : safe(() => api.getShops())])
      const p = p0 && p0.filter(x => !goneSince(x.id, t0))
      const put = (k, v, set, sg, store) => { if (!v) return; if (sigs.current[k] !== sg) { sigs.current[k] = sg; set(v); if (store) idle(() => writeLS(store, v)) } }
      put('c', c, setCats, c && JSON.stringify(c), 'pk_c')
      put('p', p, setProds, p && p.map(x => [x.id, x.name, x.price, x.old_price, x.deal_ends_at, x.stock, x.is_active, x.image_url, x.tag, x.brand, x.rating, x.reviews, x.category_id, x.shop_id, JSON.stringify(x.variants), JSON.stringify(x.features), x.description, JSON.stringify(x.attrs), (x.images || []).join(',')].join('|')).join('~'))
      if (p) { fullR.current = t0; stamp.then(x => { if (x) sinceR.current = x.at }); setLive(true); setLoading(false) } // no answer yet: keep the loading cards, never an empty or an old store
      mergeShops(sh)
      if (!c && !p && !only) say('Could not load products. Check your connection.')
    } finally { busyL.current = false }
    const next = againL.current; againL.current = null
    if (next) load(next === 'all' ? undefined : next)
  }, [say, mergeShops, goneSince])

  const first = useRef(null) // the first load: the splash screen leaves as soon as it is done
  useEffect(() => { first.current = load() }, [load])
  useEffect(() => { // weak connection on the first visit: keep trying, never leave an empty store
    if (live) return
    const t = [4000, 10000, 20000, 40000].map(ms => setTimeout(() => { if (!liveR.current) load() }, ms))
    return () => t.forEach(clearTimeout)
  }, [live, load])
  // Newest version of a few products, straight from the database: removed ones leave the store at once, the rest is updated.
  // → the Map from api.getProductsByIds, or undefined when there is no connection
  const refreshSome = useCallback(async ids => {
    const t0 = Date.now(), m = await safe(() => getProductsByIds(ids), undefined)
    if (!m) return undefined
    for (const id of [...m.keys()]) if (goneSince(id, t0)) m.delete(id)
    for (const id of ids) if (!m.has(String(id))) goneR.current.set(String(id), Math.max(t0, goneR.current.get(String(id)) || 0))
    const ask = new Set(ids.map(String)); let diff = false
    const have = new Set(prodsR.current.map(p => String(p.id)))
    for (const p of prodsR.current) { const id = String(p.id); if (ask.has(id) && (!m.has(id) || JSON.stringify(m.get(id)) !== JSON.stringify(p))) { diff = true; break } }
    if (!diff) for (const id of m.keys()) if (!have.has(id)) { diff = true; break }
    if (diff) {
      if (busyL.current) againL.current = !againL.current || againL.current === 'p' ? 'p' : 'all' // a full load that started earlier may bring the old version back
      sigs.current.p = null // the next full load must compare with this, not with the older list
      setProds(a => { const out = [], got = new Set(); for (const p of a) { const id = String(p.id); if (!ask.has(id)) out.push(p); else if (m.has(id)) { out.push(m.get(id)); got.add(id) } } for (const [id, p] of m) if (!got.has(id)) out.unshift(p); return out })
    }
    return m
  }, [goneSince])
  // A product whose shop we do not know yet (new seller approved, a products-only refresh, or the shop list
  // failed on a weak signal): fetch the shop list again, at most once every 20 seconds.
  useEffect(() => {
    if (!api.supabase || !prods.some(p => p.shop_id && !shops[p.shop_id])) return
    const t = setTimeout(() => {
      if (document.hidden || navigator.onLine === false) return
      shopTry.current = Date.now()
      safe(() => api.getShops()).then(mergeShops)
    }, Math.max(0, 20000 - (Date.now() - shopTry.current)))
    return () => clearTimeout(t)
  }, [prods, shops, mergeShops])
  // delivery prices + rider rules (Admin → Promotions). Refreshed when the app comes back to the front.
  useEffect(() => {
    const run = () => { if (!document.hidden) api.getDeliveryCfg().then(v => { if (v) setDcfg(setDeliveryCfg(v)) }) }
    run(); document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [])
  // while the person looks at the first products, quietly fetch the next pictures so scrolling shows them instantly
  useEffect(() => {
    if (!prods.length) return
    const run = () => warm(mix('home:all', prods).slice(0, 8).map(x => small(x.image_url))) // the first ones of "Popular products"
    const ric = typeof requestIdleCallback === 'function'
    let id = 0; const t = setTimeout(() => { id = ric ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 0) }, 2500) // what is on the screen goes first
    return () => { clearTimeout(t); ric ? cancelIdleCallback(id) : clearTimeout(id) }
  }, [prods])
  // best sellers: separate from load() because it is heavier and changes slowly
  useEffect(() => { writeLS('pk_pay', pay) }, [pay])
  const [best, setBest] = useState([]), [notifs, setNotifs] = useState([]), [following, setFollowing] = useState(() => new Set())
  useEffect(() => {
    let on = true; const run = () => { if (!document.hidden) api.getBestSellers(12).then(r => on && setBest(r)) }
    run(); const i = setInterval(run, 300000)
    return () => { on = false; clearInterval(i) }
  }, [])
  // notifications (live) + followed shops, only for real signed-in accounts
  useEffect(() => {
    if (!user?.id || user.id === 'local') { setNotifs([]); setFollowing(new Set()); return }
    let on = true
    safe(() => api.getNotifications(user.id), []).then(n => on && setNotifs(n))
    safe(() => api.getFollowing(user.id), []).then(f => on && setFollowing(new Set(f)))
    const off = api.onNotification(user.id, n => { setNotifs(a => [n, ...a.filter(x => x.id !== n.id)].slice(0, 50)); if (String(n.link || '').startsWith('order:')) setRetTick(t => t + 1) })
    return () => { on = false; off() }
  }, [user?.id])
  const unread = useMemo(() => notifs.reduce((a, n) => a + (n.is_read ? 0 : 1), 0), [notifs])
  const readAll = useCallback(() => { setNotifs(a => a.map(n => ({ ...n, is_read: true }))); safe(() => api.markNotificationsRead(user?.id)) }, [user?.id])
  const toggleFollow = useCallback(async shopId => {
    // resolves to the new state (true / false), or null when nothing changed (guest, or the request failed)
    if (!user?.id || user.id === 'local') { needLogin('follow'); return null }
    const on = !following.has(shopId), flip = v => setFollowing(s => { const n = new Set(s); v ? n.add(shopId) : n.delete(shopId); return n })
    flip(on)
    try { await api.setFollow(user.id, shopId, on); say(on ? 'Following. You will hear about new products and deals.' : 'Unfollowed', 2200); return on } catch { flip(!on); say('Could not update. Please try again.'); return null }
  }, [user?.id, following, say, needLogin])
  const openNote = useCallback(n => {
    if (!n.is_read) { setNotifs(a => a.map(x => x.id === n.id ? { ...x, is_read: true } : x)); safe(() => api.markNotificationsRead(user?.id, [n.id])) }
    const [kind, id] = String(n.link || '').split(':')
    if (kind === 'product') openIdR.current(id)
    else if (kind === 'shop') { const sh = shops[id]; sh && go('shop', { shop: sh }) }
    else if (kind === 'order') safe(() => api.getOrders(user?.id), null).then(list => { if (!list) return; setOrders(list); const o = list.find(x => String(x.order_no) === id); o ? go('tracking', { order: o }) : tab('orders') })
  }, [user?.id, open, go, tab, say, shops])
  // Google / email-confirm redirects, password-recovery links, sign-out
  useEffect(() => api.onAuthChange((u, ev) => {
    if (ev === 'PASSWORD_RECOVERY') { recov.current = true; setMode('reset'); setStack([{ s: 'auth' }]); return }
    if (!u) { setUser(null); return }
    setUser(p => (p?.id === u.id && p.is_admin === u.is_admin ? p : u))
    if (!recov.current) setStack(st => { const top = st[st.length - 1].s; return top === 'splash' ? [screenOf(START)] : top === 'auth' && depth.current === 0 ? [{ s: 'home' }] : st })
  }), [])
  // use the name / phone given at registration to pre-fill delivery details
  useEffect(() => { if (user?.id && user.id !== 'local') setAddr(a => ({ ...a, name: a.name || user.name || '', phone: a.phone || user.mobile || '' })) }, [user])
  // new / edited / hidden products and categories show up without a reload
  useEffect(() => {
    const sb = api.supabase; if (!sb) return
    // bursts of changes are merged into one refresh, at most one every 4 seconds
    let t = 0, last = Date.now(), full = false, up = false, was = false, ti = 0, lastI = 0
    const ids = new Set()
    const soon = (all, spread = 0) => { if (all) full = true; if (t) return; t = setTimeout(() => { t = 0; last = Date.now(); const f = full; full = false; load(f ? undefined : 'p') }, Math.max(500, 4000 - (Date.now() - last)) + Math.random() * spread) }
    // One product changed (every sale changes its stock): fetch that product only, not the whole catalogue on every open phone
    const one = id => {
      if (id == null) return soon(false)
      if (document.hidden) return // the page refreshes when the customer comes back to it
      ids.add(String(id))
      if (!ti) ti = setTimeout(async () => { ti = 0; lastI = Date.now(); const l = [...ids]; ids.clear(); if (l.length > 100 || !(await refreshSome(l))) soon(false, 1500) }, Math.max(300, 2000 - (Date.now() - lastI)))
    }
    // Every minute, also while live updates seem fine: compare the ids on screen with the database.
    // A missing one is asked for by id first (it may be brand new), then it goes. An unknown one triggers a load.
    let sig = ''
    const verify = async () => {
      const now = await getLiveIds(); if (!now) return
      const have = prodsR.current.map(p => String(p.id)), known = new Set(have), miss = have.filter(id => !now.has(id)), s = [...now].join()
      if (miss.length > 100 || (miss.length && !(await refreshSome(miss)))) soon(false)
      else if (s !== sig && [...now].some(id => !known.has(id))) soon(false, 1500)
      sig = s
    }
    // Only what changed since the last look (supabase-foundation-v16.sql): a few bytes instead of the whole catalogue.
    // → false when that is not possible (not installed, or the last full load is half an hour old): then everything is loaded as before
    let looking = null, metaAt = Date.now(), tm = 0
    const catchUp = () => looking || (looking = (async () => {
      if (!liveR.current || !sinceR.current || Date.now() - fullR.current > 1800000) return false
      const r = await api.catalogSince(sinceR.current)
      if (!r) return !api.sinceOff() // weak signal: nothing is lost, the next look asks from the same moment
      if (r.all || r.ids.length > 100) { soon(true, 1500); return true }
      if (!r.ids.length || await refreshSome(r.ids)) sinceR.current = r.at
      return true
    })().finally(() => { looking = null }))
    const meta = () => { clearTimeout(tm); tm = setTimeout(() => { metaAt = Date.now(); load('m') }, 800 + Math.random() * 1500) }
    const back = async () => { if (!(await catchUp())) soon(true); else if (Date.now() - metaAt > 300000) meta() }
    const vis = () => { if (!document.hidden) back() }
    const ch = sb.channel('store-live').on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, e => { if (e.eventType === 'DELETE' && e.old?.id != null) dropProds([e.old.id]); else one(e.new?.id ?? e.old?.id) }).on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, meta)
      // a hidden product or a paused shop: the database may not send that row to customers any more, so it rings this bell instead (supabase-store-v8.sql)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings', filter: 'key=eq.catalog' }, e => { const id = e.new?.value?.id; id ? one(id) : soon(true, 1500) })
      .subscribe(st => { up = st === 'SUBSCRIBED'; if (up) { if (was) setTimeout(() => catchUp().then(ok => ok || soon(false)), Math.random() * 3000); was = true } }) // connected again after a drop: catch up on what was missed
    let bc; try { bc = new BroadcastChannel('pk-products'); bc.onmessage = e => { if (e.data?.gone?.length) dropProds(e.data.gone); load('p') } } catch { /* not supported */ }
    document.addEventListener('visibilitychange', vis); window.addEventListener('focus', back); window.addEventListener('online', back); const poll = setInterval(async () => { if (document.hidden || navigator.onLine === false || await catchUp()) return; if (!liveR.current || Date.now() - last > (up ? 600000 : 120000)) soon(false); else verify() }, 60000) // safety net: what changed, every minute (without the SQL: ids every minute, everything every 10 minutes, 2 without a live connection)
    return () => { clearTimeout(t); clearTimeout(ti); clearTimeout(tm); clearInterval(poll); try { bc && bc.close() } catch { /* closed */ } document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', back); window.removeEventListener('online', back); sb.removeChannel(ch) }
  }, [load, refreshSome, dropProds])
  useEffect(() => { const t = setTimeout(() => writeLS('ms_cart', cartAll), 250); return () => clearTimeout(t) }, [cartAll])
  useEffect(() => { const t = setTimeout(() => writeLS('ms_wish', wish), 250); return () => clearTimeout(t) }, [wish])
  prodsR.current = prods
  // mirror the wishlist to Supabase so the admin panel can see it (silent no-op when offline / table missing)
  useEffect(() => {
    const sb = api.supabase
    if (!sb) return
    const t = setTimeout(async () => {
      const prev = wishPrev.current, uk = user?.id || '', full = !prev || wishUser.current !== uk
      wishPrev.current = wish; wishUser.current = uk
      const add = full ? wish : wish.filter(id => !prev.includes(id)), del = full ? [] : prev.filter(id => !wish.includes(id))
      const dv = devId(), uid = realUid(user), label = user?.phone || user?.name || null
      const nm = id => byIdR.current.get(String(id))?.name || null
      try {
        if (add.length) await sb.from('wishlists').upsert(add.map(id => ({ device_id: dv, product_id: String(id), product_name: nm(id), user_id: uid, user_label: label })), { onConflict: 'device_id,product_id', ignoreDuplicates: true })
        if (del.length) await sb.from('wishlists').delete().eq('device_id', dv).in('product_id', del.map(String))
      } catch { /* wishlist stays local */ }
    }, 600)
    return () => clearTimeout(t)
  }, [wish, user])
  useEffect(() => {
    if (cur.s !== 'splash') return
    let on = true, after = ''; try { after = sessionStorage.getItem('pk_after') || '' } catch { /* storage unavailable */ }
    // restoreUser: a user, null (no session on this device any more) or undefined (could not check, e.g. offline)
    const who = api.restoreUser().then(v => v, () => undefined), LATE = {}
    // the saved session has expired or was signed out elsewhere: stop showing the cached account as logged in
    const ended = () => { setUser(null); try { localStorage.removeItem('ms_user') } catch { /* storage unavailable */ } }
    const isOut = u => u === null && api.supabase && realUid(user) && navigator.onLine !== false
    // the shop never waits long for the login check: on a weak signal it opens first and the account follows
    Promise.all([Promise.race([who, new Promise(r => setTimeout(r, user ? 250 : after ? 8000 : 2500, LATE))]), Promise.race([first.current, new Promise(r => setTimeout(r, user ? 250 : 450))])]).then(([u]) => {
      if (!on) return; if (recov.current || api.LINK_EXPIRED) return tab('auth')
      let me = user
      if (u === LATE) who.then(v => { if (v) setUser(v); else if (isOut(v)) ended() })
      else if (u) { setUser(u); me = u }
      else if (isOut(u)) { ended(); me = null }
      let r = ''; try { r = sessionStorage.getItem('pk_after') || ''; sessionStorage.removeItem('pk_after') } catch { /* storage unavailable */ } if (r === 'checkout' && me) { tab('cart'); say('You are logged in. Continue to checkout.', 3000) } else if (START.k === 'home') tab('home'); else { setDir('fade'); setStack([screenOf(START)]) } })
    return () => { on = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- runs once, on the splash screen
  useEffect(() => { if (s === 'orders' || s === 'tracking' || s === 'profile' || (s === 'home' && user?.id)) safe(() => api.getOrders(user?.id), null).then(o => { if (o) setOrders(o) }) }, [s, user])
  // return requests: only fetched where they are shown, and again when a return update arrives in the bell
  const retOn = s === 'orders' || s === 'tracking'
  useEffect(() => {
    const uid = realUid(user); if (!uid) { setRets([]); return }
    if (!retOn) return
    let on = true; safe(() => api.getMyReturns(uid), null).then(r => { if (on && r) setRets(r) })
    return () => { on = false }
  }, [retOn, user?.id, retTick]) // eslint-disable-line react-hooks/exhaustive-deps
  const retBy = useMemo(() => { const m = new Map(); for (const r of rets) if (!m.has(String(r.order_id))) m.set(String(r.order_id), r); return m }, [rets]) // newest first
  // recently viewed (this device only)
  const pid = s === 'product' ? cur.p?.id : null
  useEffect(() => { if (pid != null) setRv(r => (r[0] === pid ? r : [pid, ...r.filter(x => x !== pid)].slice(0, 16))) }, [pid])
  useEffect(() => { const t = setTimeout(() => writeLS('pk_rv', rv), 400); return () => clearTimeout(t) }, [rv])
  const addRecent = useCallback(t => { t = String(t || '').trim().slice(0, 60); if (t.length < 2) return; setRecent(r => { const n = [t, ...r.filter(x => x.toLowerCase() !== t.toLowerCase())].slice(0, 8); writeLS('pk_rs', n); return n }) }, [])
  const forget = useCallback(t => setRecent(r => { const n = t ? r.filter(x => x !== t) : []; writeLS('pk_rs', n); return n }), []) // one search, or all of them
  // a shared product link opens that product as soon as the catalogue is known
  // (always asked from the database: the saved copy misses new products and still has removed ones)
  const openId = async id => {
    const m = await refreshSome([id]), p = m ? m.get(String(id)) : byIdR.current.get(String(id))
    p ? open(p) : say(m ? 'This product is no longer available' : 'Could not open the product. Check your connection.', 2800)
  }
  const openIdR = useRef(openId); openIdR.current = openId
  // A page that was opened by its address and needs the products, the categories or the shops first
  const toOpen = s === 'open' ? cur.r : null
  useEffect(() => {
    if (!toOpen || toOpen.k !== 'p') return
    let on = true // the product itself is asked for at once: it is on the screen before the whole catalogue is there
    refreshSome([toOpen.id]).then(m => { const p = m?.get(toOpen.id); if (on && p) setStack(a => (a[a.length - 1].r === toOpen ? [...a.slice(0, -1), { s: 'product', p }] : a)) })
    return () => { on = false }
  }, [toOpen, refreshSome])
  useEffect(() => {
    if (!toOpen) return
    const put = x => setStack(a => (a[a.length - 1].r === toOpen ? [...a.slice(0, -1), x] : a)), { k, look } = toOpen
    const c = k === 'c' && catBySlug(cats, toOpen.slug), sh = k === 'shop' && Object.values(shops).find(x => shopSlug(x) === toOpen.slug || String(x.id) === toOpen.slug), b = look?.b && prods.map(brandOf).find(x => x?.k === look.b), p = k === 'p' && byId.get(toOpen.id)
    if (c) put({ s: 'category', c }); else if (sh) put({ s: 'shop', shop: sh }); else if (b) put({ s: 'category', c: { id: '~b' + b.k, name: b.n, look } }); else if (p) put({ s: 'product', p })
    else if (live) { if (k === 'p') put({ s: 'product', p: { id: toOpen.id, name: toOpen.name || 'This product' } }); else { put({ s: 'home' }); say('This page is no longer there. Have a look at our products.', 3200) } }
  }, [toOpen, live, cats, shops, prods, byId, say])
  // order link from an email: open the order, or ask to log in first and open it straight after
  const deepO = useRef(DEEPO), askedO = useRef(false)
  useEffect(() => {
    if (!deepO.current || s === 'splash' || s === 'auth') return
    if (!realUid(user)) { if (!askedO.current) { askedO.current = true; try { sessionStorage.setItem('pk_order', deepO.current) } catch { /* storage unavailable */ } needLogin('login') } return } // kept for a Google login, which leaves the page
    const no = deepO.current; deepO.current = null; try { sessionStorage.removeItem('pk_order') } catch { /* storage unavailable */ }
    api.getOrderByNo(no).then(o => { if (o) go('tracking', { order: o }); else { tab('orders'); say('Could not open this order. Log in with the email address that got the message, and check your connection.', 4200) } })
  }, [s, user, needLogin, go, tab, say])
  // opening a product, the cart or the payment page checks those products again, so price and stock are today's
  useEffect(() => {
    const ids = s === 'product' ? [cur.p?.id] : s === 'cart' || s === 'payment' ? cartR.current.map(i => i.id) : NONE
    if (ids.length && ids[0] != null) refreshSome(ids)
  }, [s, pid, refreshSome]) // eslint-disable-line react-hooks/exhaustive-deps
  // the cart follows the shop: new price, name and picture, and never more than is in stock
  useEffect(() => {
    if (!live || !cartAll.length) return
    const left = new Map(); let price = false, cut = false, diff = false
    const next = cartAll.map(i => {
      const p = byId.get(String(i.id)), v = p && ((p.variants || []).find(x => x.label === i.variant) || (!i.variant || !p.variants?.length ? { mult: 1 } : null)), st = stockOf(p)
      const vs = optStock(v), room = Math.min(st == null ? Infinity : left.has(p?.id) ? left.get(p.id) : st, vs == null ? Infinity : vs)
      if (!p || !v || room <= 0) return i // shown as unavailable
      const pr = p.price * (v.mult || 1), q = Math.max(1, Math.min(i.qty, room)), pic = linePic(p, i.variant)
      if (st != null) left.set(p.id, Math.max(0, (left.has(p.id) ? left.get(p.id) : st) - q))
      if (Object.is(pr, i.price) && q === i.qty && p.name === i.name && pic === i.image_url) return i
      diff = true; if (pr !== i.price) price = true; if (q < i.qty) cut = true
      return { ...i, price: pr, qty: q, name: p.name, image_url: pic, emoji: p.emoji }
    })
    if (!diff) return
    setCart(next)
    if (price || cut) say(price && cut ? 'Prices and stock changed. Your cart is updated.' : price ? 'A price changed. Your cart is updated.' : 'Less is in stock now. Your cart is updated.', 3200)
  }, [live, byId, cartAll, say])
  // live status for the tracking screen (works for guests too, via the track_order() database function)
  useEffect(() => {
    const o0 = s === 'tracking' ? cur.order : null
    if (!o0?.order_no || !api.supabase) return
    let on = true, warned = false
    const pull = async () => {
      if (document.hidden || navigator.onLine === false) return
      try {
        const { data, error } = await api.supabase.rpc('track_order', { p_order_no: o0.order_no, p_phone: o0.address?.phone || '' })
        if (error) { console.warn('track_order failed:', error.message); if (!warned && error.code === 'PGRST202') { warned = true; say('Live tracking is not set up yet') } } // a weak signal is not "not set up"
        const n = Array.isArray(data) ? data[0] : data
        if (on && !error && n != null && !isNaN(+n)) setLiveSt(m => m[o0.order_no] === +n ? m : { ...m, [o0.order_no]: +n })
      } catch { /* keep last known status */ }
    }
    pull(); const t = setInterval(pull, 15000)
    return () => { on = false; clearInterval(t) }
  }, [s, cur, say])

  /* ---------- derived data (memoised) ---------- */
  const wishSet = useMemo(() => new Set(wish), [wish])
  const { subtotal, count } = useMemo(() => ({ subtotal: cart.reduce((a, i) => a + i.price * i.qty, 0), count: cart.reduce((a, i) => a + i.qty, 0) }), [cart])
  // Coupons and free delivery apply to Cash on Delivery orders (bKash / Nagad totals are unchanged)
  const cod = pay === 0
  const disc = coupon && cod ? Math.min(subtotal, +coupon.discount || 0) : 0
  const delivery = useMemo(() => deliveryFor(loc, { subtotal: subtotal - disc, cod, freeCoupon: !!coupon?.free_delivery }), [loc, subtotal, disc, cod, coupon, dcfg]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = Math.max(0, subtotal - disc + (delivery.fee || 0))
  const catCount = useMemo(() => { const m = new Map(); for (const p of prods) m.set(p.category_id, (m.get(p.category_id) || 0) + 1); return m }, [prods])
  const idxOn = useRef(false), [ready, setReady] = useState(false); if (dq || sgOn || ready || s === 'search') idxOn.current = true
  useEffect(() => { // the search gets ready in a quiet moment, so the first letter has an answer at once
    if (!live || ready) return
    const ric = typeof requestIdleCallback === 'function'; let id = 0; const t = setTimeout(() => { id = ric ? requestIdleCallback(() => setReady(true), { timeout: 4000 }) : setTimeout(setReady, 0, true) }, 4000)
    return () => { clearTimeout(t); ric ? cancelIdleCallback(id) : clearTimeout(id) }
  }, [live, ready])
  const idx = useMemo(() => (idxOn.current ? makeIndex(prods, cats, shops) : null), [prods, cats, shops, idxOn.current]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!idx || !ready || typeof requestIdleCallback !== 'function') return; const id = requestIdleCallback(() => suggestIn(idx, 'a')); return () => cancelIdleCallback(id) }, [idx, ready])
  const hits = useMemo(() => (dq.trim() ? searchIn(idx, dq) : prods), [idx, prods, dq])
  const rvList = useMemo(() => (rv.length ? rv.map(id => byId.get(String(id))).filter(Boolean).slice(0, 12) : []), [rv, byId])
  const dealSoon = useMemo(() => prods.filter(api.dealLive).sort((a, b) => new Date(a.deal_ends_at) - new Date(b.deal_ends_at)).slice(0, 12), [prods])
  const deals = useMemo(() => mix('deals', dealSoon), [dealSoon])
  const bestList = useMemo(() => best.map(id => byId.get(String(id))).filter(Boolean).slice(0, 10), [best, byId])
  // home v2: category chips above Popular products, shops row, quick actions
  const [hc, setHc] = useState('all')
  const homeChips = useMemo(() => {
    const top = cats.filter(c => catCount.get(c.id)).sort((a, b) => (catCount.get(b.id) || 0) - (catCount.get(a.id) || 0))
    return [['all', 'All'], ...(deals.length ? [['deal', 'On sale']] : []), ...top.map(c => [String(c.id), c.name])]
  }, [cats, catCount, deals.length])
  const homePop = useMemo(() => {
    if (dq) return hits
    const base = hc === 'all' ? prods : hc === 'deal' ? prods.filter(api.dealLive) : prods.filter(p => String(p.category_id) === hc)
    return mix('home:' + hc, base).slice(0, 24) // 24 fills whole rows with 2, 3, 4 or 6 products per row
  }, [dq, hits, hc, prods])
  // the coloured cards: what the products are decides, not the category a seller picked; the photos follow the mix, so every visit shows others
  const look = useMemo(() => looks(mix('home:all', prods), { isOut: p => stockOf(p) === 0, isDeal: api.dealLive, off: api.dealPct }), [prods])
  // the departments in the footer: the ones that have products now, the biggest first
  const footDeps = useMemo(() => [...['w', 'm'].filter(k => look.rows.some(r => r.some(c => c.id === k))).map(k => [depPage(k).name, pageOfLook({ who: k })]), ...look.tall.filter(c => c.to.c).slice(0, 6).map(c => [depPage(c.to.c.look.g).name, c.to.c])], [look])
  const goLook = useCallback(to => (to.p ? open(to.p) : to.c ? go('category', { c: to.c }) : to.cats ? tab('categories') : go('search', { q: '', ...(to.fresh ? { sort: 'new' } : { f: to.deal ? { ...F0, deal: true } : { ...F0, max: String(to.max) } }) })), [go, open, tab])
  const shopList = useMemo(() => shopCards(shops, mix('home:all', prods), p => stockOf(p) === 0), [shops, prods]); shopNames.m = shops || {}
  const bcfg = useBrandCfg(), brandList = useMemo(() => topBrands(mix('home:all', prods), bcfg, { isOut: p => stockOf(p) === 0 }), [prods, bcfg]), goBrand = useCallback(b => go('category', { c: { id: '~b' + b.k, name: b.n, look: { b: b.k } } }), [go])
  const actN = useMemo(() => orders.filter(o => (liveSt[o.order_no] ?? (o.status || 0)) < 3).length, [orders, liveSt])
  const openShop = useCallback(shop => go('shop', { shop }), [go])
  // a suggestion was chosen (typed: what stood in the box)
  const pickS = useCallback(({ k, v }, typed) => {
    if (k === 'q') { addRecent(v); go('search', { q: v }) }
    else if (k === 'p') { addRecent(typed); open(v) }
    else if (k === 'c') go('category', { c: v })
    else if (k === 'b') go('search', { q: '', f: { ...F0, brands: [v] } })
    else if (k === 's') go('shop', { shop: v })
  }, [addRecent, go, open])
  const askS = useCallback(v => { addRecent(v); go('search', { q: v }) }, [addRecent, go]), onSg = useCallback(() => setSgOn(true), [])
  const wideBar = useWide('(min-width:900px)'), barQ = useMemo(() => { for (let i = stack.length - 1; i >= 0; i--) { if (stack[i].s === 'search') return stack[i].q || ''; if (stack[i].s === 'home') break } return '' }, [stack])
  const topBar = useMemo(() => (wideBar ? { q0: barQ, idx, cats, shops, recent, onForget: forget, onOpen: onSg, onGo: askS, onPick: pickS, extra: <PhotoBtn onFile={f => go('vsearch', { file: f })} /> } : null), [wideBar, barQ, idx, cats, shops, recent, forget, onSg, askS, pickS, go])
  const openSearch = useCallback(() => { const box = document.querySelector('.en-search input') || document.querySelector('.srch .sbox input'); if (box) { box.focus(); box.select() } else go('search', { q: '' }) }, [go]) // already searching: jump to the box instead of opening a second search page
  // "Shops" (home quick action, profile): go home if needed, then bring the shop row into view
  const toShops = useCallback(() => { const sc = () => document.getElementById('hm-shops')?.scrollIntoView({ behavior: lite() ? 'auto' : 'smooth', block: 'start' }); if (s === 'home') sc(); else { tab('home'); setTimeout(sc, 380) } }, [s, tab])
  // Profile → Edit: name + mobile saved to the account (and the profiles table used at checkout)
  const saveMe = useCallback(async ({ name, phone }) => {
    if (realUid(user)) {
      const r = await api.supabase?.auth.updateUser({ data: { full_name: name, ...(phone ? { phone } : {}) } })
      if (r?.error) throw new Error(/network|fetch/i.test(r.error.message) ? 'No internet connection. Try again.' : 'Could not save. Please try again.')
      try { await api.saveProfile(user.id, { name, phone }) } catch (x) { if (/sign in/i.test(String(x?.message))) throw x }
    }
    const u = { ...user, name, ...(phone ? { mobile: phone, phone } : {}) }
    setUser(u); writeLS('ms_user', u)
  }, [user])
  const wishN = useMemo(() => (live ? wish.filter(id => byId.has(String(id))).length : wish.length), [live, wish, byId]) // removed products are not counted
  const catList = useMemo(() => s === 'category' ? prods.filter(cur.c.look ? p => (cur.c.look.b ? brandOf(p)?.k === cur.c.look.b : inLook(p, cur.c.look)) && (!cur.c.look.sale || api.dealLive(p)) : p => String(p.category_id) === String(cur.c.id)) : null, [s, prods, cur])
  // the brands inside this category: tap one to see only that brand
  const catBrands = useMemo(() => (catList && !cur.c.look?.b ? topBrands(catList, bcfg, { isOut: p => stockOf(p) === 0, max: 12 }) : NONE), [catList, bcfg, cur])
  const pickBrand = useCallback(n => setCf(f => ({ ...f, brands: f.brands.includes(n) ? f.brands.filter(x => x !== n) : [...f.brands, n] })), [])
  const tags = useMemo(() => catList ? ['All', ...new Set(catList.map(p => p.tag).filter(Boolean))] : [], [catList])
  const shown = useMemo(() => {
    if (!catList) return []
    const k = dq.trim().toLowerCase(), here = k ? findIn(catList, dq) : catList
    const r = applyF(here.filter(p => chip === 'All' || p.tag === chip), cf), m = k ? r : mix('cat:' + cur.c.id + ':' + chip + JSON.stringify(cf), r)
    return sort === 'pop' ? m : [...m].sort(SORTS[sort][1])
  }, [catList, chip, dq, sort, cf])
  const closeCsheet = useCallback(() => setCsheet(false), [])
  const wishList = useMemo(() => (s === 'wishlist' ? prods.filter(p => wishSet.has(p.id)) : NONE), [s, prods, wishSet])
  // My Orders: status and counts in one pass instead of three filters per render
  const ordView = useMemo(() => {
    if (s !== 'orders') return null
    const stOf = o => liveSt[o.order_no] ?? stIx(o), rows = orders.map(o => [o, stOf(o)]), act = rows.filter(r => r[1] < 3).length
    return { rows, n: { all: rows.length, active: act, done: rows.filter(r => r[1] === 3).length } }
  }, [s, orders, liveSt])

  // stable titles and handlers for the home screen, so the memoised rails and the bell skip redraws while typing
  const dealEnd = dealSoon[0]?.deal_ends_at
  const dealT = useMemo(() => <RailT k="bolt">Flash deals <Countdown end={dealEnd} /></RailT>, [dealEnd])
  const bestT = useMemo(() => <RailT k="hot">Best sellers</RailT>, [])
  const rvAct = useMemo(() => <button type="button" className="rv-x" onClick={() => setRv([])}>Clear</button>, [])
  const openBell = useCallback(() => (user?.id && user.id !== 'local' ? go('notifications') : needLogin('notifications')), [user?.id, go, needLogin])
  // never put more in the cart than is in stock (the server checks again when the order is placed)
  // (a product with sizes / colours also has a stock per option)
  const room = (id, label) => { const live = byIdR.current.get(String(id)), st = stockOf(live), vs = optStock(byLabel(live, label)), had = f => cartR.current.reduce((a, i) => a + (i.id === id && f(i) ? i.qty : 0), 0); return Math.min(st == null ? Infinity : st - had(() => true), vs == null ? Infinity : vs - had(i => i.variant === label)) }
  // → true when something was added
  const addToCart = useCallback((p0, v, n = 1) => {
    const p = byIdR.current.get(String(p0.id)) || p0 // always today's price, never the one on an old screen
    if (liveR.current && !byIdR.current.has(String(p.id))) { say('This product is no longer available', 2600); return false }
    if (needsPick(p) && !(v && byLabel(p, v.label)) && stockOf(p) !== 0) { open(p); say('Choose your ' + axesOf(p).map(a => a.n.toLowerCase()).join(' and ') + ' first', 2400); return false }
    const vl = v?.label ?? (p.variants || [])[0]?.label, left = room(p.id, vl)
    if (left <= 0) { say(stockOf(p) === 0 || optStock(byLabel(p, vl)) === 0 ? 'Sorry, this item is sold out' : 'You already have all the stock in your cart', 2400); return false }
    const k = Math.min(n, left), variant = (v && (p.variants || []).find(x => x.label === v.label)) || (v && !p.variants?.length ? v : p.variants?.[0]), price = p.price * (variant?.mult || 1), key = p.id + (variant?.label || '')
    setCart(c => c.some(i => i.key === key) ? c.map(i => i.key === key ? { ...i, qty: i.qty + k } : i) : [...c, { key, id: p.id, name: p.name, emoji: p.emoji, image_url: linePic(p, variant?.label), variant: variant?.label, price, qty: k }])
    flyToCart(linePic(p, variant?.label)); try { navigator.vibrate?.(12) } catch { /* no haptics */ }
    say(k < n ? `Only ${k} more in stock. Added ${k}.` : 'Added to cart', k < n ? 2600 : 1800)
    return true
  }, [say, open])
  const gp = useMemo(() => ({ add: addToCart, open, wish: wishSet, like }), [addToCart, open, wishSet, like])
  const qty = useCallback((key, d) => {
    if (d > 0) { const it = cartR.current.find(i => i.key === key); if (it && room(it.id, it.variant) < d) return say('No more in stock', 2000) }
    setCart(c => c.map(i => i.key === key ? { ...i, qty: i.qty + d } : i).filter(i => i.qty > 0))
  }, [say])
  // "Order again": each line is rebuilt from the live catalogue (today's price, name and picture), capped by stock;
  // products that were removed or are sold out are skipped and the customer is told.
  const reorder = o => {
    const m = [...cartR.current]; let added = 0, skipped = 0
    for (const i of Array.isArray(o.items) ? o.items : []) {
      const p = byIdR.current.get(String(i.id)); if (!p) { skipped++; continue }
      const same = byLabel(p, i.variant), variant = same || p.variants?.[0], key = p.id + (variant?.label || '')
      if (!same && hasOpts(p)) { skipped++; continue } // that size or colour is not sold any more: never swap it for another one
      const st = stockOf(p), vs = optStock(variant), inCart = m.reduce((a, x) => a + (x.id === p.id ? x.qty : 0), 0), inOpt = m.reduce((a, x) => a + (x.key === key ? x.qty : 0), 0)
      const k = Math.min(Math.max(1, Math.floor(+i.qty) || 1), st == null ? Infinity : st - inCart, vs == null ? Infinity : vs - inOpt)
      if (!(k > 0)) { skipped++; continue }
      const j = m.findIndex(x => x.key === key)
      if (j >= 0) m[j] = { ...m[j], qty: m[j].qty + k }
      else m.push({ key, id: p.id, name: p.name, emoji: p.emoji, image_url: linePic(p, variant?.label), variant: variant?.label, price: p.price * (variant?.mult || 1), qty: k })
      added++
    }
    if (!added) return say(skipped ? 'These items are no longer available' : 'Nothing to add from this order', 2600)
    setCart(m); say(skipped ? `Added to your cart · ${skipped} item${skipped === 1 ? ' is' : 's are'} no longer available` : 'Items added to your cart', skipped ? 3200 : 1800); tab('cart')
  }
  const reorderR = useRef(reorder); reorderR.current = reorder
  const buyAgain = useCallback(o => reorderR.current(o), [])
  // "Save for later": the item moves to the wishlist and leaves the cart
  const saveLater = useCallback(i => { setWish(w => (w.includes(i.id) ? w : [...w, i.id])); setCart(c => c.filter(x => x.key !== i.key)); say('Saved to your wishlist') }, [say])
  const dropLine = useCallback(key => setCart(c => c.filter(x => x.key !== key)), [])
  const dropGone = () => { const k = new Set(goneL.map(g => g[0].key)); setCart(c => c.filter(x => !k.has(x.key))) }
  const openLine = useCallback(i => { const p = byIdR.current.get(String(i.id)); if (p) open(p) }, [open])
  const cartSugg = useMemo(() => { if (s !== 'cart' || !cart.length) return NONE; const inCart = new Set(cart.map(i => i.id)); return alsoLike(prods, prods.filter(p => inCart.has(p.id)), inCart, 8) }, [s, cart, prods])

  const login = async e => {
    e?.preventDefault?.()
    if (busy) return
    const email = form.id.trim().toLowerCase(), name = form.name.trim(), phone = form.phone.replace(/[\s-]/g, '')
    if (mode === 'signup' && name.length < 2) return bad('Enter your full name')
    if (mode === 'signup' && !/^(?:\+?88)?01[3-9]\d{8}$/.test(phone)) return bad('Enter a valid phone number (01XXXXXXXXX)')
    if (mode !== 'reset' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return bad('Enter a valid email address')
    if (mode !== 'forgot' && form.pw.length < 6) return bad('Password must be at least 6 characters')
    if ((mode === 'signup' || mode === 'reset') && form.pw !== form.pw2) return bad('Passwords do not match')
    setBusy(true)
    try {
      if (mode === 'forgot') { await api.resetPassword(email); say('Reset link sent. Check your email, including spam.', 4500); setMode('login') }
      else if (mode === 'reset') {
        await api.updatePassword(form.pw); recov.current = false
        setForm(f => ({ ...f, pw: '', pw2: '' })); say('Password updated')
        const u = await api.restoreUser(); if (u) setUser(u); setMode('login'); tab(u ? 'home' : 'auth')
      }
      else if (mode === 'signup') {
        const r = await api.signUp({ name, phone, email, password: form.pw })
        if (r?.needsConfirm) { say('Account created. Check your email to confirm it, then log in.', 5000); setMode('login') }
        else { setUser(r); finishAuth() }
      }
      else { const u = await api.signIn(email, form.pw); setUser(u); finishAuth() }
    }
    catch (err) { bad(err?.message || 'Could not continue. Please try again.') }
    finally { setBusy(false) }
  }
  // ---- coupons: checked by the server against this cart, applied to the next Cash on Delivery order ----
  const applyCode = useCallback(async (code, quiet) => {
    const c = String(code || '').trim().toUpperCase()
    if (!c) return say('Enter a coupon code')
    if (!authed || !realUid(user)) { setPromo(c); writeLS('pk_promo', c); return quiet ? null : needLogin('checkout') }
    setCbusy(true)
    try { const r = await api.applyCoupon(c, buyR.current); setCoupon(r); setPromo(r.code); writeLS('pk_promo', r.code); if (!quiet) say(r.free_delivery ? `${r.code} applied · free delivery` : `${r.code} applied · −৳${Math.round(r.discount)}`, 2400) }
    catch (e) { setCoupon(null); if (!quiet) say(e?.message || 'Could not apply the coupon', 3200) }
    finally { setCbusy(false) }
  }, [authed, user, say, needLogin])
  const dropCoupon = useCallback(() => { setCoupon(null); setPromo(''); writeLS('pk_promo', ''); api.clearCoupon() }, [])
  // "use this voucher" from a product / shop page: kept until the cart
  const keepCode = useCallback(c => { setPromo(c); writeLS('pk_promo', c); say(`${c} saved · it is applied in your cart`, 2400) }, [say])
  // the cart changed: re-check the coupon quietly (it may no longer reach the minimum)
  const cartSig = useMemo(() => cart.map(i => i.id + 'x' + i.qty + (i.variant || '')).join(','), [cart])
  useEffect(() => {
    if (!coupon || !cart.length) { if (coupon && !cart.length) dropCoupon(); return }
    const t = setTimeout(async () => { try { setCoupon(await api.applyCoupon(coupon.code, buyR.current)) } catch (e) { setCoupon(null); say(e?.message || 'Your coupon no longer applies', 3200) } }, 700)
    return () => clearTimeout(t)
  }, [cartSig]) // eslint-disable-line react-hooks/exhaustive-deps
  // entering the cart: try a saved code once, and show the coupons this cart can use
  const shopKey = useMemo(() => [...new Set(cart.map(i => byId.get(String(i.id))?.shop_id).filter(Boolean))].sort().join(','), [cart, byId])
  useEffect(() => {
    if (s !== 'cart' || !cart.length) return
    if (promo && !coupon && authed) applyCode(promo, true)
    let on = true; api.getPublicCoupons(shopKey ? shopKey.split(',') : []).then(r => on && setPubC(r || NONE))
    return () => { on = false }
  }, [s, shopKey, authed]) // eslint-disable-line react-hooks/exhaustive-deps
  const place = async () => {
    if (busy) return
    if (!authed) return needLogin('checkout')
    if (delivery.fee == null) return say(OUT_MSG, 3500)
    if (!delivery.pinned) { say(PIN_MSG, 3500); return go('address') }
    // Last look before money or an order: still sold, same price, enough stock? If not, the customer sees the change first.
    setBusy(true)
    const lines = buyR.current, m = lines.length ? await refreshSome(lines.map(i => i.id)) : null
    setBusy(false)
    if (!lines.length) { tab('cart'); return say('Your cart has nothing that can be ordered right now.', 3500) }
    if (m) {
      const need = new Map(); lines.forEach(i => need.set(String(i.id), (need.get(String(i.id)) || 0) + i.qty))
      const bad = lines.some(i => { const p = m.get(String(i.id)), v = p && ((p.variants || []).find(x => x.label === i.variant) || (!i.variant || !p.variants?.length ? { mult: 1 } : null)), st = stockOf(p); return !p || !v || (st != null && st < need.get(String(i.id))) || (optStock(v) != null && optStock(v) < i.qty) || (needsPick(p) && !i.variant) || Math.abs(p.price * (v.mult || 1) - i.price) > 0.005 })
      if (bad) { tab('cart'); return say('Something in your cart changed. Please check it, then order again.', 4500) }
    } else if (pay === 1) return say('Could not check your items. Connect to the internet before you send money.', 4000)
    if (pay === 1) { // manual bKash: no order yet. It is created only when the customer submits the TrxID, so leaving keeps the cart
      if (!realUid(user) || !api.supabase) return say('Please sign in with your email to pay with bKash')
      return go('bkash')
    }
    if (pay === 2) { // Nagad: order is created + priced on the server, then we hand off to the gateway
      if (!realUid(user) || !api.supabase) return say('Please sign in with your email to pay with ' + PAYS[pay][0])
      setBusy(true)
      try { location.assign(await api.startOnlinePayment({ provider: 'nagad', items: cart, promo: '', address: { ...addr, lat: loc.lat, lng: loc.lng } })) }
      catch (e) { say(e?.message || 'Could not start payment. Please try again.'); setBusy(false) }
      return
    }
    setBusy(true)
    try {
      const o = await api.placeOrder({ user_id: user?.id, items: cart, total, delivery_fee: delivery.fee, address: { ...addr, lat: loc.lat, lng: loc.lng }, payment: PAYS[pay][0] })
      // Orders are only ever created by place_order() on the server, which prices the cart itself.
      // (The old "copy the local order into the database" step sent browser-made prices and totals, so it is gone.)
      setCart([]); setCoupon(null); setPromo(''); writeLS('pk_promo', '')
      collapse(() => { depth.current = 1; try { history.pushState({ ms: 1, b: BOOT }, '') } catch { /* history blocked */ } setDir('fwd'); setStack([{ s: 'home' }, { s: 'done', order: o }]) })
    } catch (e) { const m = e?.message || 'Could not place order. Please try again.'; if (/coupon/i.test(m)) setCoupon(null); say(m, /connection/i.test(m) ? 8000 : 4000) }
    finally { setBusy(false) }
  }
  // Coming back from bKash / Nagad: trust only the database (the order must really be marked paid by the server)
  useEffect(() => {
    const unstick = e => { if (e.persisted) setBusy(false) }
    window.addEventListener('pageshow', unstick)
    const qs = new URLSearchParams(location.search), res = qs.get('pay'), no = qs.get('order')
    if (res) {
      try { history.replaceState(null, '', location.pathname) } catch { /* ignore */ }
      if (no) (async () => {
        const o = await api.getOrderByNo(no)
        if (o?.payment_status === 'paid') {
          setCart([]); depth.current = 1
          try { history.pushState({ ms: 1, b: BOOT }, '') } catch { /* history blocked */ }
          setDir('fwd'); setStack([{ s: 'home' }, { s: 'done', order: o }])
        } else say(res === 'cancel' ? 'Payment cancelled. Your cart is still saved.' : 'Payment was not completed. You have not been charged. Please try again.')
      })()
      else say('Payment was not completed. Please try again.')
    }
    return () => window.removeEventListener('pageshow', unstick)
  }, [say])
  const adminDo = async (fn, ok) => { if (!admin) return; try { await fn(); await load(); say(ok) } catch (e) { say(e?.message || 'Something went wrong. Try again.') } }

  // address, title and text of this page. A page without products is not meant for Google.
  const empty = live && (s === 'category' ? !catList.length : s === 'shop' ? !prods.some(p => p.shop_id === cur.shop?.id) : s === 'product' && !byId.has(String(cur.p.id)))
  useEffect(() => { if (s === 'splash' || s === 'open') return; const m = pageOf(cur, cats); want.current = m.path; sync.current(); setHead(m, empty) }, [cur, s, cats, empty])

  let body
  if (s === 'splash') return <div className="app"><div className="splash"><div className="lgcard sp-card" style={SPLASH.card}><div className="lk col" aria-label="Everymarkt" style={SPLASH.lk}><img className="bmk" src="/logo-mark.webp?v=4" width="76" height="76" alt="" decoding="async" {...fp('high')} style={SPLASH.img} /><span className="wm" style={SPLASH.wm}><span className="bp">Every</span><span className="bi">markt</span></span></div></div><div>Everything you need, from shops you trust</div><div className="sbar"><i /></div></div></div>

  if (s === 'open') body = <><Hdr title="Everymarkt" back={back} /><div className="scr"><Grid list={NONE} loading {...gp} /></div></>

  if (s === 'auth') body = <AuthScreen mode={mode} setMode={setMode} form={form} setForm={setForm} showPw={showPw} setShowPw={setShowPw} shake={shake} busy={busy} onSubmit={login} onClose={closeAuth}
    onGoogle={() => { try { sessionStorage.setItem('pk_after', pending.current || '') } catch { /* storage unavailable */ } api.signInWithGoogle().catch(e => bad(e?.message || 'Google login failed')) }} />

  // Home header: the location bar and the search stay pinned, the greeting scrolls away between them.
  // "scd" is toggled straight on the element (no re-render) so the pinned bars get their white background.
  if (s === 'home') body = <div className="scr hm hm2" onScroll={e => { const el = e.currentTarget, on = el.scrollTop > 6; if (on !== el.classList.contains('scd')) el.classList.toggle('scd', on) }}>
    <h1 className="em-h1">Everymarkt: online shopping in Bangladesh</h1><GetAppBar /><header className="eh eh-top-w">
      <div className="eh-top"><span className="eh-logo" aria-label="Everymarkt"><img src="/logo-mark.webp?v=4" width="34" height="34" alt="" decoding="async" {...fp('high')} /><span className="wm"><span>Every</span><span>markt</span></span></span>
        <div className="tbr"><NotifBell n={unread} authed={!!user?.id && user.id !== 'local'} onOpen={openBell} /><button className="ib" aria-label="Open cart" onClick={() => tab('cart')}><Icon n="bag" />{count > 0 && <em className="cb" key={count}>{count > 99 ? '99+' : count}</em>}</button></div></div>
    </header>
    <div className="eh-srch">
        <SearchBox {...{ idx, cats, shops, recent }} onForget={forget} onOpen={onSg} value={q} onChange={setQ} onGo={v => { setQ(''); askS(v) }} onPick={x => { setQ(''); pickS(x, q) }} placeholder="Search Everymarkt" extra={<><PhotoBtn onFile={f => go('vsearch', { file: f })} /><button type="button" className="sf" aria-label="Search with filters" onMouseDown={e => e.preventDefault()} onClick={() => { setQ(''); go('search', { q: q.trim() }) }}><Icon n="sliders" /></button></>} />
    </div>
    <header className="eh eh2">
      {!dq && <>
        <button type="button" className="eh-loc" aria-label="Change delivery location" onClick={() => go('address')}><Icon n="pin" /><span>{okLL(loc.lat, loc.lng) ? <>Deliver to <b>{fullAddr(loc) || loc.city}</b></> : <b>Set your delivery location</b>}</span><i aria-hidden="true">›</i></button>
        <div className="eh-chips" role="list" aria-label="Quick links"><button type="button" role="listitem" className="on" onClick={() => tab('categories')}><Icon n="grid" />All</button>{deals.length > 0 && <button type="button" role="listitem" onClick={() => go('search', { q: '', f: { ...F0, deal: true } })}><BoltIc />Deals</button>}{cats.slice(0, 10).map(c => <button type="button" role="listitem" key={c.id} onClick={() => go('category', { c })}>{c.name}</button>)}</div>
      </>}
    </header>
    {!dq && authed && <p className="hm-hi2">{greet()}, <b>{String(user?.name || 'there').trim().split(/\s+/)[0]}</b></p>}
    {!dq && <>
      <div className="hm-hero"><Banner shop={tab} go={go} open={open} cats={cats} prods={prods} /></div>
      {authed && actN > 0 && <button type="button" className="hact" onClick={() => tab('orders')}><i><Icon n="truck" /></i><span><b>{actN} active order{actN === 1 ? '' : 's'}</b><small>See where {actN === 1 ? 'it is' : 'they are'}</small></span><Icon n="chev" /></button>}
      {loading && !prods.length ? <WaitCards /> : <SmallCards rows={look.rows} r={0} go={goLook} />}
      <div className="htr"><span><Icon n="card" />Cash on delivery</span><span><Icon n="box" />Check on delivery</span><span><Icon n="shield" />Verified shops</span></div>
      <BrandRow list={brandList} go={goBrand} />
      <BigCards list={look.tall} go={goLook} />
      {deals.length > 0 && <Rail title={dealT} list={deals} {...gp} />}
      <SmallCards rows={look.rows} r={1} go={goLook} />
      <ShopRow list={shopList} open={openShop} Row={RailS} />
      <SmallCards rows={look.rows} r={2} go={goLook} />
    </>}
    <div className="sec">{dq ? `Results (${hits.length})` : 'Popular products'} {dq ? <a onClick={() => go('search', { q: dq.trim() })}>Filter &amp; sort</a> : <a onClick={() => go('search', { q: '' })}>Show all</a>}</div>
    {!dq && homeChips.length > 1 && <div className="chips hm-chips" role="tablist" aria-label="Filter popular products">{homeChips.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={hc === k} className={hc === k ? 'on' : ''} onClick={() => setHc(k)}>{l}</button>)}</div>}
    <div className="hpop"><Grid list={homePop} loading={loading} {...gp} /></div>
    {!dq && <>
      {bestList.length > 0 && <Rail title={bestT} list={bestList} {...gp} />}
      {rvList.length > 0 && <Rail title="Recently viewed" action={rvAct} list={rvList} {...gp} />}
      <SiteFooter onTop={() => document.querySelector('.main .scr')?.scrollTo({ top: 0, behavior: lite() ? 'auto' : 'smooth' })} cols={[
        ['Shop', [...footDeps.map(([n, c]) => [n, () => go('category', { c }), lookPage(c).path]), deals.length > 0 && ['Flash deals', () => go('search', { q: '', f: { ...F0, deal: true } }), '/deals'], ['All categories', () => tab('categories'), '/categories']]],
        ['Let us help you', [['My orders', () => tab('orders')], ['Wishlist', () => go('wishlist')], ['Delivery address', () => go('address')], ['My account', () => tab('profile')], appLink()]],
        ['Policies', [['Buyer Policy', () => go('policies', { who: 'buyer' }), '/buyer-policy'], ['Seller Policy', () => go('policies', { who: 'seller' }), '/seller-policy'], ['Privacy Policy', '/privacy'], ['Content rules', '/content-rules'], ['Delete my account', '/delete-account']]],
        ['Earn with us', [['Become a Seller', '/sell'], ['Seller Centre login', '/merchant'], ['Deliver with Everymarkt', '/rider']]],
      ]} />
    </>}</div>

  if (s === 'categories') body = <><Hdr title="Categories" back={back} /><div className="scr">
    <div className="cats">{cats.map((c, i) => <a key={c.id} style={{ '--i': i }} className="cat rise" {...link(catPage(c, cats).path, () => go('category', { c }))}><span><CatIcon c={c} /></span>{c.name}<small>{catCount.get(c.id) || 0} item{catCount.get(c.id) === 1 ? '' : 's'}</small></a>)}
      {admin && <button className="cat" style={{ background: '#ffffff99', border: '2px dashed #ead4c8' }} onClick={() => go('manage')}><span>＋</span>Add Category</button>}</div></div></>

  if (s === 'category') body = <><Hdr title={catName(cur.c)} back={() => { setChip('All'); back() }} /><div className="scr">
    <div className="tools"><div className="search"><Icon n="search" /><input type="search" placeholder={`Search ${catName(cur.c)}...`} aria-label={`Search ${catName(cur.c)}`} value={q} onChange={e => setQ(e.target.value)} /></div></div>
    <div className={wide && catList.length > 0 ? 'lay' : undefined}>{wide && catList.length > 0 && <FilterSide base={catList} shops={shops} f={cf} set={setCf} />}<div className="lay-m">
    <div className="tools ftools">{!wide && <FBtn n={fCount(cf)} onClick={() => setCsheet(true)} />}{!loading && <p className="rcount"><b>{shown.length}</b> {fCount(cf) > 0 || dq || chip !== 'All' ? `of ${catList.length} ` : ''}product{catList.length === 1 ? '' : 's'}</p>}<select className="inp sort" aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></div>
    {tags.length > 1 && <div className="chips">{tags.map(t => <button key={t} className={chip === t ? 'on' : ''} onClick={() => setChip(t)}>{t}</button>)}</div>}
    <BrandPick title={`Top ${cur.c.name} brands`} list={catBrands} on={cf.brands} toggle={pickBrand} />
    <FChips f={cf} set={setCf} shops={shops} />
    {!loading && catList.length > 0 && !shown.length ? <div className="emp"><h3>No matches</h3><p>Try removing a filter.</p><button className="btn" onClick={() => { setCf(F0); setChip('All'); setQ('') }}>Clear filters</button></div> : <Grid list={shown} loading={loading} {...gp} />}
    {!loading && catList.length > 0 && <p className="cabout">{pageOf(cur, cats).desc}</p>}
    </div></div>
    {csheet && !wide && <FilterSheet base={catList} shops={shops} f={cf} onApply={v => { setCf(v); setCsheet(false) }} onClose={closeCsheet} />}</div></>

  if (s === 'search') body = <SearchScreen key={'srch' + stack.length} q0={cur.q || ''} f0={cur.f || F0} s0={cur.sort} still={dir === 'back' || !!cur.quiet} {...{ idx, prods, cats, shops, loading, back, gp, go, recent, addRecent, forget }} keep={srchNow} onPick={pickS} seen={cur.at && !cur.at.x.length ? NONE : rvList} />

  if (s === 'vsearch') body = <VisualSearch key={'vs' + stack.length} file={cur.file} prods={prods} cats={cats} gp={gp} back={back} loading={loading} />

  if (s === 'notifications') body = <Notifications list={notifs} back={back} onOpen={openNote} onReadAll={readAll} />
  if (s === 'shop') body = <ShopScreen shop={shops[cur.shop?.id] || cur.shop} prods={prods} loading={loading} back={back} gp={gp} follow={{ on: following, toggle: toggleFollow }} keepCode={keepCode} />

  // removed or hidden by the shop, also while someone is looking at it
  if (s === 'product' && live && !byId.has(String(cur.p.id))) body = <GoneScreen p={cur.p} back={back} prods={prods} gp={gp} onHome={() => tab('home')} />
  else if (s === 'product') body = <ProductScreen key={cur.p.id} {...{ p: byId.get(String(cur.p.id)) || cur.p, back, addToCart, count, go, like, open, user, say, login: needLogin }} shop={cur.p.shop_id ? (shops[cur.p.shop_id] || { missing: true }) : null} prods={prods} wish={wishSet} liked={wishSet.has(cur.p.id)} seen={rvList} keepCode={keepCode} byId={byId} loc={loc} cat={cats.find(c => String(c.id) === String(cur.p.category_id)) || null} home={() => tab('home')} />

  const toCheckout = () => delivery.fee == null ? say(OUT_MSG, 3500) : !authed ? needLogin('checkout') : !delivery.pinned ? (say(PIN_MSG, 3000), go('address')) : go('checkout')
  if (s === 'cart') body = <><Hdr title="My Cart" back={back} right={cartAll.length > 0 ? <button className="ib" aria-label="Clear cart" onClick={() => { setCart([]); dropCoupon() }}><Icon n="trash" /></button> : <span className="ib ghost" />} /><div className={'scr' + (cart.length ? ' cart2' : ' narrow')}>
    {!cart.length && goneL.length > 0 && <GoneList list={goneL} drop={dropLine} dropAll={dropGone} open={openLine} />}
    {!cart.length ? <div className="emp"><div className="emp-i"><CartArt /></div><h3>{goneL.length ? 'Nothing left to order' : 'Your cart is empty'}</h3><p>{goneL.length ? 'These items are not sold any more. Have a look at what is new.' : 'Browse our categories and add something you like.'}</p><button className="btn" onClick={() => tab('categories')}>Start shopping</button></div> : <>
      <div className="c2-main">
        <div className="c2-hd"><h2>Shopping cart</h2><span>{count} item{count === 1 ? '' : 's'} · <b><Money v={subtotal} /></b></span></div>
        {delivery.pinned && +dcfg.free_over > 0 && (dcfg.free_zones || []).includes(delivery.zone) && <div className={'fdb' + (delivery.free ? ' on' : '')} role="status"><div><b>{delivery.free ? '🎉 Free delivery unlocked' : `Add ৳${delivery.freeLeft} more for free delivery`}</b><small>Cash on Delivery orders over ৳{+dcfg.free_over}</small></div><i><em style={{ width: Math.min(100, (subtotal - disc) / dcfg.free_over * 100) + '%' }} /></i></div>}
        <div className="c2-list">{cart.map(i => <CartItem key={i.key} i={i} qty={qty} later={saveLater} open={openLine} />)}</div>
        {goneL.length > 0 && <GoneList list={goneL} drop={dropLine} dropAll={dropGone} open={openLine} />}
        <button type="button" className="c2-back" onClick={() => tab('home')}><Icon n="back" />Continue shopping</button>
      </div>
      <aside className="c2-pay" aria-label="Order summary">
        <h3>Order summary</h3>
        <button type="button" className={'c2-dl' + (delivery.fee == null ? ' bad' : '')} onClick={() => go('address')}><Icon n="pin" /><span><small>Deliver to {loc.area || loc.city || 'your address'}</small><b>{delivery.fee == null ? OUT_MSG : delivery.label}</b></span><Icon n="chev" /></button>
        {coupon ? <div className="cpn on"><span>🎟️</span><div><b>{coupon.code} applied</b><small>{coupon.free_delivery ? 'Free delivery' : `−৳${Math.round(coupon.discount)}`}{coupon.shop_id ? ' · on ' + shopName(coupon.shop_id, shops) + ' items' : ''} · Cash on Delivery</small></div><button type="button" onClick={dropCoupon}>Remove</button></div>
        : <form className="promo" onSubmit={e => { e.preventDefault(); applyCode(promo) }}><input placeholder="Coupon code" aria-label="Coupon code" autoCapitalize="characters" autoComplete="off" maxLength={20} value={promo} onChange={e => setPromo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /><button type="submit" disabled={cbusy}>{cbusy ? '…' : 'Apply'}</button></form>}
        {!coupon && pubC.length > 0 && <div className="vch" role="list" aria-label="Coupons you can use">{pubC.slice(0, 6).map(c => <button type="button" role="listitem" key={c.code} className="vc" disabled={cbusy} onClick={() => applyCode(c.code)}><b>{vText(c)}</b><small>{c.shop_id ? shopName(c.shop_id, shops) : 'All of Everymarkt'}{c.min_order > 0 ? ` · ৳${+c.min_order}+` : ''}{c.first_order_only ? ' · first order' : ''}</small><em>{c.code}</em></button>)}</div>}
        <p className="c2-l">Payment method</p>
        <div className="c2-m" role="radiogroup" aria-label="Payment method">{PAYS.map(([n, d], k) => <button key={n} type="button" role="radio" aria-checked={pay === k} className={'c2-r' + (pay === k ? ' on' : '')} onClick={() => setPay(k)}><i aria-hidden="true" /><PayLogo k={k} /><span><b>{n}</b><small>{d}</small></span></button>)}</div>
        {!cod && (coupon || +dcfg.free_over > 0) && <p className="c2-note">Coupons and free delivery apply to Cash on Delivery only.</p>}
        <div className="c2-sum">
          <div><span>Items ({count})</span><span><Money v={subtotal} /></span></div>
          {disc > 0 && <div><span>Coupon {coupon?.code}</span><span className="c2-save">−<Money v={disc} /></span></div>}
          <div><span>Delivery</span><span className={delivery.fee == null ? 'dl-bad' : ''}>{delivery.free && delivery.base > 0 && <s className="dl-was">৳{delivery.base}</s>}{feeTxt(delivery)}</span></div>
          <div className="t"><span>Total</span><span><Money v={total} /></span></div>
        </div>
        <button type="button" className="c2-go" onClick={toCheckout}>Proceed to checkout</button>
        <p className="c2-trust"><Icon n="lock" />Secure checkout · Cash on Delivery available</p>
      </aside>
      <div className="c2-more"><Rail title="Add more to your order" list={cartSugg} {...gp} /></div></>}</div>
    {cart.length > 0 && <div className="buybar c2-bar"><div><small>Total · {count} item{count === 1 ? '' : 's'}</small><b><Money v={total} /></b></div><button className="btn buy" onClick={toCheckout}>Check out ({count})</button></div>}</>

  if (s === 'checkout') body = <><Hdr title="Delivery Details" back={back} /><div className="scr narrow"><Steps n={1} />
    <div className="cof">{[['name', 'Full name', 'name', 'Your full name'], ['phone', 'Mobile number', 'tel', '01XXXXXXXXX'], ['address', 'Delivery address', 'street-address', 'House, road, area, city / district'], ['note', 'Delivery instructions (optional)', 'off', 'e.g. Call when you are at the gate']].map(([k, l, ac, ph]) => { const T = k === 'address' ? 'textarea' : 'input'; return <label key={k} className="lbl">{l}<T className="inp" placeholder={ph} autoComplete={ac} {...(k === 'address' ? { rows: 2 } : k === 'phone' ? { type: 'tel', inputMode: 'tel' } : {})} value={addr[k]} onChange={e => { const v = e.target.value; setAddr(a => ({ ...a, [k]: v })) }} /></label> })}</div>
    <DeliveryCard d={delivery} />
    {!delivery.pinned ? <button type="button" className="btn o" onClick={() => go('address')}>📍 Pin your delivery location</button> : <button type="button" className="lk-chg" onClick={() => go('address')}>Change delivery location</button>}
    <div className="note">📦 Packed with care and delivered by Everymarkt.</div>
    <button className="btn" onClick={() => delivery.fee == null ? say(OUT_MSG, 3500) : !delivery.pinned ? (say(PIN_MSG, 3000), go('address')) : !addr.name.trim() ? say('Enter your full name') : !BDPHONE.test(addr.phone.replace(/[\s-]/g, '')) ? say('Enter a valid mobile number, like 01712345678', 2600) : !addr.address.trim() ? say('Enter your delivery address') : go('payment')}>Continue to Payment</button></div></>

  if (s === 'payment') body = <><Hdr title="Payment Method" back={back} /><div className="scr narrow"><Steps n={2} /><div className="mini"><span>{count} item{count === 1 ? '' : 's'} · {delivery.fee != null ? `Delivery ${delivery.free ? 'free' : '৳' + delivery.fee} · ${ZONE[delivery.zone]?.name || ''}` : 'Outside delivery area'}</span><b><Money v={total} /></b></div>
    {PAYS.map(([n, d], k) => <button key={n} className={'pay' + (pay === k ? ' on' : '')} onClick={() => setPay(k)}><PayLogo k={k} /><div><b>{n}</b><small>{d}</small></div><i /></button>)}
    {delivery.fee == null
      ? <div className="note" style={{ background: '#fff0f3cc', color: '#c62d4a' }}>⚠️ {OUT_MSG} Please choose a closer address.</div>
      : <div className="note" style={{ background: '#eaf8efcc', color: '#2a8a52' }}>{delivery.mode === 'courier' ? '📦' : '🛵'} {delivery.label}</div>}
    {!cod && (coupon || deliveryFor(loc, { subtotal: subtotal - (+coupon?.discount || 0), cod: true, freeCoupon: !!coupon?.free_delivery }).free) && <div className="note" style={{ background: '#fff4e5cc', color: '#9a5a00' }}>🎟️ Coupons and free delivery apply to Cash on Delivery orders. Choose Cash on Delivery to keep them.</div>}
    <div className="note" style={{ background: '#eaf8efcc', color: '#2a8a52' }}>🛡️ SSL Secured Payment — your information is always protected.</div>
    <div className="plc plc-tip"><span className="plc-ic"><Icon n="box" /></span><div><b>Check before you accept</b><p>Wrong, damaged or not as described? Hand it back to the rider and you pay nothing. <PolicyLink topics={['check']}>Learn more</PolicyLink></p></div></div>
    <PolicyAgree act="placing your order" />
    <button className="btn" disabled={busy || delivery.fee == null} onClick={place}>{delivery.fee == null ? '📦 Outside delivery area' : busy ? <i className="spin" /> : <>{pay === 1 ? 'Continue to bKash' : pay === 2 ? 'Pay Now' : 'Place Order'} · <Money v={total} /></>}</button></div></>

  if (s === 'bkash') body = <BkashPay total={total} cart={cart} promo="" addr={{ ...addr, lat: loc.lat, lng: loc.lng }} back={back} say={say} onDone={o => {
    setCart([]); say('Payment submitted. We are verifying it.', 3000)
    collapse(() => { depth.current = 1; try { history.pushState({ ms: 1, b: BOOT }, '') } catch { /* history blocked */ } setDir('fwd'); setStack([{ s: 'home' }, { s: 'done', order: o }]) })
  }} />

  if (s === 'done') body = <div className="scr ok narrow"><div className="tick">✓</div><h2>Order Placed Successfully!</h2><div className="pill">Order #{cur.order.order_no}</div>
    <p>Thank you for choosing Everymarkt.<br />{cur.order.payment_status === 'verifying' ? 'We are verifying your bKash payment. We will confirm your order shortly.' : 'Your order will be delivered soon.'}</p>
    <button className="btn" onClick={() => go('tracking', { order: cur.order })}>Track Order</button><button className="btn o" onClick={() => tab('home')}>Continue Shopping</button></div>

  if (s === 'orders') { const { rows, n: on } = ordView, list = oflt === 'all' ? rows : rows.filter(r => oflt === 'active' ? r[1] < 3 : r[1] === 3)
    body = <div className="scr narrow ol2"><div className="ol-h"><h2>My Orders</h2>{orders.length > 0 && <small>{on.active ? `${on.active} active · ` : ''}{on.all} order{on.all === 1 ? '' : 's'}</small>}</div>
      {orders.length > 0 && <div className="chips ochips">{[['all', 'All', on.all], ['active', 'Active', on.active], ['done', 'Delivered', on.done]].map(([k, l, c]) => <button key={k} className={oflt === k ? 'on' : ''} onClick={() => setOflt(k)}>{l}<span className="cnt">{c}</span></button>)}</div>}
      {!orders.length ? <div className="emp"><div className="emp-i"><OrdersArt /></div><h3>No orders yet</h3><p>Your orders and their live status will show up here.</p><button className="btn" onClick={() => tab('home')}>Start shopping</button></div>
        : !list.length ? <p className="empty">No {oflt === 'active' ? 'active' : 'delivered'} orders.</p> : <div className="ol-grid">{list.map(([o, st]) => <OrderCard key={o.id} o={o} st={st} ret={retBy.get(String(o.id))} open={openTrack} again={buyAgain} />)}</div>}</div> }

  if (s === 'tracking') { const o = orders.find(x => x.id === cur.order.id) || cur.order, st0 = liveSt[o.order_no] ?? stIx(o), st = st0 >= 0 && st0 <= 4 ? st0 : 0, t = dOf(o.created_at), its = Array.isArray(o.items) ? o.items : [], ad = o.address || {}, sub = its.reduce((x, i) => x + amt(i.price) * (+i.qty || 1), 0), df = o.delivery_fee == null ? null : amt(o.delivery_fee), dc = Math.max(0, sub + (df || 0) - amt(o.total))
    const cour = modeOf(o) === 'courier', z = orderZone(o), fin = st === 3, off = st === 4
    const pst = o.payment === 'bKash' ? (o.payment_status === 'paid' ? ['Paid', 'ok'] : o.payment_status === 'verifying' ? ['Verifying', 'wait'] : ['Not paid', 'no']) : null
    const sub2 = off ? 'This order was cancelled' : ['We have received your order', 'Your order is being packed', 'Your package is on the way', 'Your package has been delivered'][st]
    const eta = off ? 'Cancelled' : fin ? 'Delivered' : (ZONE[z]?.eta || (cour ? '1–4 days' : 'Today or tomorrow'))
    const note = off ? ['This order was cancelled', 'no'] : [['Order received. We will confirm it shortly', 'wait'], ['Your order is confirmed and being packed', 'ok'], ['Your order is confirmed and in transit', 'ok'], ['Delivered. Thank you for shopping with Everymarkt', 'ok']][st]
    const sub3 = i => { const p = byId.get(String(i.id)); return p?.brand || cats.find(c => String(c.id) === String(p?.category_id))?.name || 'Item' }
    const cpy = () => copyText(String(o.order_no), say, 'Order ID copied')
    const track = () => {
      if (fin || off) return reorder(o)
      const u = cour && safeUrl(o.courier_url); if (u) return void window.open(u, '_blank', 'noopener,noreferrer')
      const el = document.getElementById('os-live')?.firstElementChild
      if (el) return el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
      safe(() => api.getOrders(user?.id), null).then(l => { if (Array.isArray(l)) setOrders(l); say(l ? 'Status is up to date: ' + stLabel(l.find(x => x.id === o.id)?.status ?? st) : 'Could not refresh. Check your connection.', 2400) })
    }
    body = <><Hdr title="Order Status" back={back} right={<button type="button" className="ib" aria-label="Copy order ID" onClick={cpy}><Icon n="copy" /></button>} /><div className="scr narrow os2">
      <div className="os-main">
      <div className={'os-hero s' + st}><OrderArt st={st} /><div className="os-ht"><small>Order #{o.order_no}</small><h2>{off ? 'Order cancelled' : stLabel(st)}</h2><p>{sub2}</p>{!off && <span className="os-eta"><Icon n="clock" />{fin ? 'Delivered' : 'Arrives: ' + eta}</span>}</div></div>
      {!off && <ol className="os-st" aria-label={'Status: ' + stLabel(st)}>{STEPS.map((l, i) => <li key={l} className={i < st || fin ? 'dn' : i === st ? 'cur' : ''} aria-current={i === st ? 'step' : undefined}><i />{l}</li>)}</ol>}
      {its.length > 0 && <section className="os-card os-items"><h5>{its.length} item{its.length === 1 ? '' : 's'} in this order</h5>{its.map((i, k) => <div className="os-it" key={i.key || k}><div className="os-pic"><Pic p={i} /></div><div className="os-tx"><small>{sub3(i)}</small><b>{i.name}</b><span>{i.variant && i.variant !== 'Standard' ? i.variant + ' · ' : ''}Qty : {+i.qty || 1}</span></div><b className="os-pr">{taka(amt(i.price) * (+i.qty || 1))}</b></div>)}</section>}
      {(st === 1 || st === 2) && <div className="plc plc-tip"><span className="plc-ic"><Icon n="box" /></span><div><b>Check before you accept</b><p>Look at the product in front of the rider. If it is wrong, damaged or not as described, hand it back and you pay nothing. <PolicyLink topics={['check', 'change']}>Learn more</PolicyLink></p></div></div>}
      <div id="os-live"><LiveTrack o={o} st={st} /></div>
      {!cour && dcfg.require_code && <DeliveryCode o={o} st={st} />}
      <ReturnCard o={o} st={st} ret={retBy.get(String(o.id))} onStart={() => (authed ? go('return', { order: { ...o, status: st } }) : needLogin('login'))} />
      </div>
      <aside className="os-side">
      <section className="os-card os-sum"><h5>Order Summary</h5>
        <div className="os-r"><span>Order ID</span><b className="os-id">{o.order_no}<button type="button" aria-label="Copy order ID" onClick={cpy}><Icon n="copy" /></button></b></div>
        {t && <div className="os-r"><span>Order date</span><b>{t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, {t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b></div>}
        {(ad.address || ad.name) && <div className="os-r"><span>Shipping address</span><b className="os-ad">{ad.address || ad.name}{ad.address && ad.name && <small>{ad.name}{ad.phone ? ' · ' + ad.phone : ''}</small>}</b></div>}
        {o.payment && <div className="os-r"><span>Payment</span><b>{o.payment}{pst && <em className={'os-chip ' + pst[1]}>{pst[0]}</em>}</b></div>}
        <div className="os-r"><span>{cour && o.courier_tracking ? 'Tracking ID' : 'Delivery by'}</span><b>{cour ? (o.courier_tracking || o.courier_name || 'Partner courier') : 'Everymarkt rider'}</b></div>
        <div className="os-r"><span>{fin ? 'Delivery' : 'Estimated delivery'}</span><b className={fin ? 'g' : ''}>{eta}</b></div>
        <div className="os-bill"><div className="os-r"><span>Subtotal</span><b>{taka(sub)}</b></div>{dc > 0.5 && <div className="os-r g"><span>Discount</span><b>−{taka(dc)}</b></div>}<div className="os-r"><span>Delivery{o.delivery_km != null && Number.isFinite(+o.delivery_km) ? ` · ${(+o.delivery_km).toFixed(1)} km` : ''}</span><b className={df == null ? 'g' : ''}>{df == null ? 'Free' : taka(df)}</b></div><div className="os-tot"><span>Total</span><b>{taka(amt(o.total))}</b></div></div></section>
      <div className="os-cta"><button type="button" className="os-go" onClick={track}>{fin || off ? 'Buy again' : 'Track order'}</button><p className={'os-note ' + note[1]} role="status">{note[0]}</p></div>
      </aside>
    </div></> }

  if (s === 'return') body = <ReturnScreen o={cur.order} user={user} back={back} say={say} onDone={r => { if (r) setRets(a => [r, ...a]); say('Request sent. We will update you here and in your notifications.', 3200); back() }} />

  if (s === 'profile') body = <Profile {...{ user, admin, tab, go, pay, setPay, say }} wishCount={wishN} place={loc.area || loc.city} onLogout={logout} authed={authed} onLogin={goLogin} unread={unread} onBell={openBell} active={actN} fee={+dcfg.inner_fee || 40} orderN={orders.length} followN={following.size} recentN={recent.length} onClearRecent={() => forget()} onShops={toShops} onSaveMe={saveMe} />

  if (s === 'policies') body = <><Hdr title="Policies" back={back} /><div className="scr plc-scr"><PolicyDoc who={cur.who} onWho={who => setStack(a => a.map((x, i) => (i === a.length - 1 && x.s === 'policies' ? { ...x, who } : x)))}>
    {cur.who === 'seller' ? <><span>Want to sell on Everymarkt?</span><a className="plc-btn" href="/merchant">Open Seller Centre</a></> : <><span>Something wrong with a delivered order? Open it and tap “Request return / refund”.</span><button type="button" className="plc-btn" onClick={() => tab('orders')}>Go to my orders</button></>}
  </PolicyDoc></div></>

  if (s === 'address') body = <AddressScreen key="addr" loc={loc} back={back} onSave={saveLoc} />

  if (s === 'wishlist') body = <><Hdr title="Wishlist" back={back} /><div className="scr">{wishList.length > 0 && <div className="wl-al"><span>🔔</span><p>{realUid(user) ? 'We will notify you when a saved item is back in stock or its price drops.' : 'Log in and we will notify you when a saved item is back in stock or its price drops.'}</p></div>}<Grid list={wishList} loading={loading} {...gp} /></div></>

  if (s === 'manage') body = !admin ? <><Hdr title="Store" back={back} /><div className="scr narrow"><div className="note">🔒 Only store admins can manage categories and products.</div></div></> : <><Hdr title="Manage Store" back={back} /><div className="scr narrow">
    <div className="sec">Add Category</div>
    <div className="row" style={{ gap: 8 }}><input className="inp" style={{ width: 70, textAlign: 'center', marginBottom: 0 }} value={nc.icon} onChange={e => setNc(c => ({ ...c, icon: e.target.value }))} /><input className="inp" style={{ marginBottom: 0 }} placeholder="e.g. Lubricants, Pregnancy Tests" value={nc.name} onChange={e => setNc(c => ({ ...c, name: e.target.value }))} /></div>
    <button className="btn" style={{ margin: '12px 0 20px' }} onClick={() => { if (!nc.name.trim()) return say('Enter category name'); adminDo(async () => { await api.addCategory(nc.name.trim(), nc.icon || '🛍️'); setNc({ name: '', icon: '🛍️' }) }, 'Category added') }}>Add Category</button>
    {cats.map(c => <div key={c.id} className="menu"><span><CatIcon c={c} /></span><span>{c.name}</span><span role="button" aria-label={`Delete ${c.name}`} onClick={() => adminDo(() => api.deleteCategory(c.id), 'Category deleted')}>🗑️</span></div>)}
    <div className="sec" style={{ marginTop: 22 }}>Add Product</div>
    <input className="inp" placeholder="Product name" value={np.name} onChange={e => setNp(p => ({ ...p, name: e.target.value }))} />
    <input className="inp" type="number" inputMode="decimal" placeholder="Price (৳)" value={np.price} onChange={e => setNp(p => ({ ...p, price: e.target.value }))} />
    <input className="inp" placeholder="Image URL (optional)" value={np.image_url} onChange={e => setNp(p => ({ ...p, image_url: e.target.value }))} />
    <select className="inp" value={np.category_id} onChange={e => setNp(p => ({ ...p, category_id: e.target.value }))}><option value="">Select category</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
    <button className="btn" onClick={() => { if (!np.name || !np.price || !np.category_id) return say('Fill all fields'); adminDo(async () => { await api.addProduct({ ...np, price: +np.price, image_url: np.image_url || null }); setNp({ name: '', price: '', category_id: '', image_url: '' }) }, 'Product added') }}>Add Product</button></div></>

  return <div className="app">{s !== 'auth' && <><GetApp /><Nav {...{ s, count, tab, onSearch: openSearch, top: topBar }} bar={level === 1 && LANDS.has(s)} /></>}<main className="main"><div key={s + stack.length} className={'pg ' + dir}>{body}</div></main><Toast api={toastR} />{gate && <LoginSheet why={gate} onLogin={() => openAuth('login')} onSignup={() => openAuth('signup')} onGoogle={googleGate} onClose={() => setGate(null)} />}</div>
}


const GATE_TXT = {
  checkout: ['Log in to place your order', 'Your cart is saved. Log in or sign up to checkout and track your delivery.'],
  ask: ['Log in to ask the seller', 'Log in or sign up to send your question and see the answer here.'],
  report: ['Log in to send a report', 'So we can check it and nobody can send false reports.'],
  follow: ['Log in to follow shops', 'Log in or sign up to hear about new products and deals.'],
  notifications: ['Log in to see updates', 'Log in or sign up to get order updates and seller answers.'],
  login: ['Log in to continue', 'Please log in or sign up to continue.'],
}
function LoginSheet({ why, onLogin, onSignup, onGoogle, onClose }) {
  const [t, d] = GATE_TXT[why] || GATE_TXT.login, [dy, setDy] = useState(0), [mode, setMode] = useState(''), y0 = useRef(null), ref = useRef(null)
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
  // swipe the sheet down to dismiss (only when it is scrolled to the top)
  const ts = e => { y0.current = ref.current && ref.current.scrollTop <= 0 ? e.touches[0].clientY : null }
  const tm = e => { if (y0.current == null) return; const v = e.touches[0].clientY - y0.current; if (v > 0) { setMode('drag'); setDy(v) } }
  const te = () => { if (y0.current == null) return; y0.current = null; setMode('rel'); if (dy > 110) onClose(); else setDy(0) }
  return <div className="gt-bg" onClick={onClose}><div ref={ref} className={'gt ' + mode} style={dy ? { transform: `translateY(${dy}px)` } : undefined} role="dialog" aria-modal="true" aria-label={t} onClick={e => e.stopPropagation()} onTouchStart={ts} onTouchMove={tm} onTouchEnd={te} onTouchCancel={te}>
    <span className="gt-bar" aria-hidden="true" /><button type="button" className="gt-x" aria-label="Close" onClick={onClose}>✕</button>
    <span className="gt-ic"><Icon n="lock" /></span><h3>{t}</h3><p>{d}</p>
    <div className="gt-pts" aria-hidden="true"><span><i><Icon n="shield" /></i>Verified sellers</span><span><i><Icon n="truck" /></i>Fast delivery</span><span><i><Icon n="box" /></i>Track orders</span></div>
    <button type="button" className="btn gg" onClick={onGoogle}><GoogleG />Continue with Google</button>
    <div className="gt-or"><span>or</span></div>
    <button type="button" className="btn" onClick={onLogin}>Log in with email</button>
    <button type="button" className="btn o" onClick={onSignup}>Create new account</button>
    <button type="button" className="gt-no" onClick={onClose}>Not now, keep browsing</button>
    <p className="gt-fine"><Icon n="lock" />Private by design · Your data stays safe</p></div></div>
}

function safeAdmin(u) { try { return api.isAdmin(u) } catch { return false } }

// Shop-only coupons shown on the product and shop pages. Tapping one keeps it for the cart.
const VCACHE = new Map()
const vText = c => c.kind === 'percent' ? `${+c.value}% off${c.max_discount ? ' (up to ৳' + (+c.max_discount) + ')' : ''}` : c.kind === 'amount' ? `৳${+c.value} off` : 'Free delivery'
function ShopVouchers({ shopId, keepCode }) {
  const [list, setList] = useState(() => VCACHE.get(shopId) || NONE)
  useEffect(() => { if (!shopId) return; let on = true; api.getPublicCoupons([shopId]).then(r => { const v = (r || []).filter(c => c.shop_id === shopId); VCACHE.set(shopId, v); on && setList(v) }); return () => { on = false } }, [shopId])
  if (!list.length) return null
  return <div className="vch" role="list" aria-label="Shop vouchers">{list.map(c => <button type="button" role="listitem" key={c.code} className="vc" onClick={() => keepCode?.(c.code)}><b>{vText(c)}</b><small>{c.min_order > 0 ? `On ৳${+c.min_order}+ from this shop` : 'On this shop'}{c.ends_at ? ' · ends ' + new Date(c.ends_at).toLocaleDateString([], { day: 'numeric', month: 'short' }) : ''}</small><em>{c.code}</em></button>)}</div>
}

function ShopScreen({ shop, prods, loading, back, gp, follow, keepCode = null }) {
  const [q, setQ] = useState(''), [fc, setFc] = useState(null), followed = !!shop.id && !!follow?.on.has(shop.id)
  useEffect(() => { let on = true; if (shop.id) api.getFollowerCount(shop.id).then(n => on && setFc(n)); return () => { on = false } }, [shop.id])
  const list = useMemo(() => prods.filter(x => x.shop_id === shop.id), [prods, shop.id])
  const shown = useMemo(() => { return q.trim() ? findIn(list, q) : list }, [list, q])
  const name = shop.name || 'Shop'
  return <><Hdr title={name} back={back} /><div className="scr">
    {shop.cover_url && <div className="shp-cv"><img src={small(shop.cover_url, LARGE)} alt="" decoding="async" {...fp('high')} draggable="false" /></div>}
    <div className={'shp' + (shop.cover_url ? ' has-cv' : '')}><span className="shp-lg">{shop.logo_url ? <img src={small(shop.logo_url)} alt="" decoding="async" draggable="false" /> : <em>{name.trim().charAt(0).toUpperCase()}</em>}</span>
      <div className="shp-t"><b>{name}<i className="vf">✓</i></b><small>{shop.city ? 'Seller · ' + shop.city : 'Verified seller on Everymarkt'}</small><span className="shp-n">{loading ? 'Loading…' : list.length + (list.length === 1 ? ' product' : ' products')}{fc != null && ' · ' + fc + (fc === 1 ? ' follower' : ' followers')}</span></div>
      {shop.id && follow && <button className={'fol' + (followed ? ' on' : '')} aria-pressed={followed} onClick={async () => { const r = await follow.toggle(shop.id); if (r != null) setFc(c => c == null ? c : Math.max(0, c + (r ? 1 : -1))) }}>{followed ? 'Following ✓' : '+ Follow'}</button>}</div>
    <ShopVouchers shopId={shop.id} keepCode={keepCode} />
    <Fulfil />
    {list.length > 6 && <div className="tools"><div className="search"><Icon n="search" /><input type="search" aria-label={`Search ${name}`} placeholder={`Search ${name}...`} value={q} onChange={e => setQ(e.target.value)} /></div></div>}
    <Grid list={shown} loading={loading} {...gp} />
  </div></>
}

// "Not available" part of the cart
function GoneList({ list, drop, dropAll, open }) {
  return <section aria-label="Unavailable items" style={{ margin: '14px 0' }}>
    <div className="c2-hd" style={{ marginBottom: 10 }}><h2 style={{ fontSize: '1rem' }}>Not available ({list.length})</h2><button type="button" className="rv-x" onClick={dropAll}>Remove all</button></div>
    <div className="c2-list">{list.map(([i, why, p]) => <GoneItem key={i.key} i={i} why={why} drop={drop} open={p ? open : null} />)}</div></section>
}
function GoneScreen({ p, back, prods, gp, onHome }) {
  const sugg = useMemo(() => suggest(prods, [p], new Set([p.id]), 8), [prods, p])
  return <><Hdr title="Details" back={back} /><div className="scr">
    <div className="emp" role="status"><div className="emp-i"><Icon n="box" /></div><h3>This product is no longer available</h3><p>“{p.name}” was removed by the shop.</p><button className="btn" onClick={onHome}>Continue shopping</button></div>
    {sugg.length > 0 && <Rail title="You may like these instead" list={sugg} {...gp} />}</div></>
}

function ProductScreen({ p, back, addToCart, count, go, liked, like, prods = [], open, wish, shop = null, user = null, say = () => {}, login = null, seen = NONE, keepCode = null, byId = null, loc = null, cat = null, home = null }) {
  const wide = useWide()
  // sizes / colours: v is empty until everything is chosen (a size is never picked for the customer)
  const opts = hasOpts(p), axes = useMemo(() => axesOf(p), [p]), [sel0, setSel] = useState(() => firstPick(p)), [ask, setAsk] = useState(false), optEl = useRef(null)
  const sel = useMemo(() => { // the seller may have removed a choice while this page was open
    const s = Object.fromEntries(axes.filter(a => a.v.includes(sel0[a.n])).map(a => [a.n, sel0[a.n]]))
    return !axes.length || matches(p, s).length ? s : firstPick(p)
  }, [p, axes, sel0])
  const miss = opts ? axes.filter(a => !sel[a.n]).map(a => a.n.toLowerCase()) : NONE, fit = opts ? matches(p, sel) : NONE
  const [v0, setV] = useState(p.variants?.[0]), v = opts ? (miss.length ? null : fit[0]) : (p.variants || []).find(x => x.label === v0?.label) || p.variants?.[0], [added, setAdded] = useState(false), [n, setN] = useState(1)
  const t = useRef(0)
  useEffect(() => () => clearTimeout(t.current), [])
  const mults = fit.map(x => +x.mult || 1), mult = v ? +v.mult || 1 : mults.length ? Math.min(...mults) : 1, from = !v && mults.length > 1 && Math.max(...mults) - mult > 1e-9
  const price = p.price * mult, vs = optStock(v), st = vs == null ? stockOf(p) : vs, out = st === 0 || stockOf(p) === 0, maxQ = st == null ? 20 : Math.max(1, Math.min(20, st))
  useEffect(() => { setN(x => Math.min(x, maxQ)) }, [maxQ])
  // not everything chosen yet: show where, instead of adding the wrong thing
  const choose = () => { if (!miss.length) return false; setAsk(true); say('Please choose ' + miss.join(' and ')); try { navigator.vibrate?.(30) } catch { /* no haptics */ } optEl.current?.scrollIntoView({ block: 'center', behavior: NOMOTION ? 'auto' : 'smooth' }); return true }
  const pickOpt = (a, x) => { setSel(pickValue(p, sel, a, x)); setAsk(false) }
  const shot = opts ? picIndex(p, axes.map(a => isColour(a.n) && sel[a.n]).find(Boolean)) : -1
  const add = () => { if (out || choose() || !addToCart(p, v, n)) return; setAdded(true); clearTimeout(t.current); t.current = setTimeout(() => setAdded(false), 1200) }
  const buyNow = () => { if (out || choose()) return; addToCart(p, v, n); go('cart') } // already all in the cart: the cart opens anyway
  const more = () => { if (n >= maxQ) { if (st != null) say(`Only ${st} in stock`); return } setN(n + 1) }
  const multi = !opts && (p.variants || []).length > 1
  const deal = api.dealLive(p), [alsoIds, setAlsoIds] = useState([])
  useEffect(() => { let on = true; api.getAlsoBought(p.id, 8).then(r => on && setAlsoIds(r)); return () => { on = false } }, [p.id])
  // the shared id lookup from the app is reused instead of building a new one for the whole catalogue
  const also = useMemo(() => { const m = byId || new Map(prods.map(x => [String(x.id), x])); return alsoIds.map(id => m.get(String(id))).filter(Boolean) }, [alsoIds, prods, byId])
  // More from this shop: in stock first, then best rated / most reviewed, never the product itself or "also bought" repeats
  const moreShop = useMemo(() => { if (!p.shop_id) return NONE; const skip = new Set([p.id, ...also.map(x => x.id)]); return prods.filter(x => x.shop_id === p.shop_id && !skip.has(x.id) && x.is_active !== false).sort((a, b) => (stockOf(a) === 0) - (stockOf(b) === 0) || (+b.rating || 0) - (+a.rating || 0) || (+b.reviews || 0) - (+a.reviews || 0)).slice(0, 10) }, [prods, p.id, p.shop_id, also])
  // not again what the shop's own row above already shows
  const sugg = useMemo(() => alsoLike(prods, [p], new Set([p.id, ...moreShop.map(x => x.id)]), 8), [prods, p, moreShop])
  const seenHere = useMemo(() => seen.filter(x => x.id !== p.id).slice(0, 10), [seen, p.id])
  const shopObj = shop?.id ? shop : p.shop_id ? { id: p.shop_id, name: 'this shop' } : null
  const ship = wide ? deliveryFor(loc, { subtotal: price * n, cod: true }) : null
  const qtyBox = <div className="qty"><button type="button" aria-label="Decrease" onClick={() => setN(x => Math.max(1, x - 1))}>−</button><span className="qn" aria-live="polite">{n}</span><button type="button" aria-label="Increase" onClick={more}>+</button></div>
  const addLbl = out ? 'Sold out' : added ? 'Added ✓' : miss.length ? 'Choose ' + miss[0] : 'Add to Cart'
  const crumb = <span className="crumb">{home && <button type="button" onClick={home}>Home</button>}{cat && <><Icon n="chev" /><button type="button" onClick={() => go('category', { c: cat })}>{cat.name}</button></>}<Icon n="chev" /><span>{p.name}</span></span>
  return <><Hdr H="span" title={wide ? crumb : 'Details'} back={back} right={<button className="ib" aria-label="Open cart" onClick={() => go('cart')}><Icon n="bag" />{count > 0 && <em className="cb" key={count}>{count > 99 ? '99+' : count}</em>}</button>} />
    <div className="scr pd"><div className="pdp"><Gallery p={p} show={shot} /><div className="fadeUp pdp-info">
      <small className="pk">{[p.brand, p.tag].filter(Boolean).join(' · ') || 'Everymarkt'}</small>
      <div className="row"><h3 aria-level={1}>{p.name}</h3><div className="pacts"><button className="ib shr" aria-label="Share this product" onClick={() => shareProduct(p, say)}><Icon n="share" /></button><Heart on={liked} toggle={() => like(p.id)} inl /></div></div>
      {deal && <div className="dealbar"><b className="rt"><i className="rt-i bolt sm"><BoltIc /></i>Flash deal -{api.dealPct(p)}%</b><span>Ends in <Countdown end={p.deal_ends_at} /></span></div>}
      {/* only real reviews get stars; a product without reviews says "New" instead of a made-up rating */}
      {(p.reviews || 0) > 0 && p.rating != null
        ? <div className="pd-rt"><b>{Number(p.rating).toFixed(1)}</b><Stars v={p.rating} /><small>{p.reviews > 999 ? (p.reviews / 1000).toFixed(1) + 'k' : p.reviews} review{p.reviews === 1 ? '' : 's'}</small></div>
        : <small className="pd-rt nw">New on Everymarkt · no reviews yet</small>}
      <div className="pd-price"><b>{from && <small className="pd-from">From </small>}{taka(price)}</b>{deal && <><s>{taka(p.old_price * mult)}</s><em>Save {taka((p.old_price - p.price) * mult)}</em></>}</div>
      <ul className="pd-perks"><li><Icon n="truck" />Delivered by Everymarkt</li><li><Icon n="card" /><PolicyLink topics={['payment']}>Cash on delivery</PolicyLink></li><li><Icon n="box" /><PolicyLink topics={['check', 'change']}>Check before you accept</PolicyLink></li></ul>
      {stockOf(p) === 0 ? <div className="stl so" role="status"><i />Sold out · check back soon</div> : vs == null && st != null && st <= LOW ? <div className="stl" role="status"><i />Only {st} left in stock · order soon</div> : null}
      {opts && <div ref={optEl}><OptionPicker p={p} sel={sel} onPick={pickOpt} ask={ask} lowAt={LOW} /></div>}
      {shop ? (() => { const sh = shop.id ? shop : { id: p.shop_id, name: 'Marketplace seller' }; const openShop = () => go('shop', { shop: sh }); return <div className="store link" role="button" tabIndex={0} aria-label={'View shop ' + (sh.name || '')} onClick={openShop} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openShop() } }}><span className="sl shop">{sh.logo_url ? <img src={small(sh.logo_url)} alt="" decoding="async" draggable="false" /> : <em>{(sh.name || 'S').trim().charAt(0).toUpperCase()}</em>}</span><div><b>{sh.name || 'Marketplace seller'}<i className="vf">✓</i></b><small>{sh.city ? 'Seller · ' + sh.city : 'Verified seller on Everymarkt'}</small></div><span className="fl">View shop</span></div> })()
        : <div className="store"><span className="sl"><Glyph v="🛡️" /></span><div><b><span className="bp">Every</span><span className="bi">markt</span> Store<i className="vf">✓</i></b><small>Official store</small></div><span className="fl">Verified</span></div>}
      {p.shop_id && <ShopVouchers shopId={p.shop_id} keepCode={keepCode} />}
      {p.shop_id && <Fulfil shop={shop?.id ? shop : null} />}
      {((!wide && !out) || multi) && <div className="opt"><div className="opt-l">{multi && <><span>Select option</span><div className="var">{p.variants.map(x => <button key={x.label} className={v?.label === x.label ? 'on' : ''} onClick={() => setV(x)}>{x.label}</button>)}</div></>}</div>
        {!wide && !out && <div className="opt-r"><span>Quantity</span>{qtyBox}</div>}</div>}
      <ProductInfo p={p} points={(p.features || []).filter(f => !/discre/i.test(f))} /></div>
      {/* desktop: price, delivery, quantity and both buttons in one box that stays in view */}
      {wide && <aside className="bbx" aria-label="Buy this product">
        <div className="bbx-p"><b>{from && <small>From </small>}<Money v={price * n} /></b>{deal && <s>{taka(p.old_price * mult * n)}</s>}</div>
        <button type="button" className="bbx-d" onClick={() => go('address')}><Icon n="pin" /><span><b>{ship.fee == null ? 'We deliver inside Bangladesh only' : !ship.pinned ? 'Set your location for the exact charge' : ship.free ? 'Free delivery' : `Delivery ${feeTxt(ship)}`}</b><small>{ship.pinned && ship.fee != null ? `${loc?.area || loc?.city || 'Your address'} · ${ship.eta}` : 'Choose delivery location'}</small></span><Icon n="chev" /></button>
        <p className={'bbx-s' + (out ? ' no' : st != null && st <= LOW ? ' low' : '')}>{out ? 'Sold out' : st != null && st <= LOW ? `Only ${st} left in stock` : 'In stock'}</p>
        {!out && <div className="bbx-q"><span>Quantity</span>{qtyBox}</div>}
        <button type="button" className={'btn' + (out ? '' : ' o') + (added ? ' done' : '')} disabled={out} onClick={add}>{addLbl}</button>
        {!out && <button type="button" className="btn" onClick={buyNow}>Buy Now</button>}
        <dl><div><dt>Delivered by</dt><dd>Everymarkt</dd></div><div><dt>Sold by</dt><dd>{shop ? shop.name || 'Marketplace seller' : 'Everymarkt Store'}</dd></div><div><dt>Returns</dt><dd><PolicyLink topics={['check', 'change', 'refunds']}>Check at the door, changes within 1 day</PolicyLink></dd></div><div><dt>Payment</dt><dd>Cash on delivery, bKash</dd></div></dl>
      </aside>}</div>
      {also.length > 0 && <Rail title="Customers also bought" list={also} add={addToCart} open={open} wish={wish} like={like} />}
      {p.shop_id && <QA p={p} user={user} say={say} login={login} />}
      {p.shop_id && <ReportLink kind="product" target={p.id} user={user} login={login} say={say} className="lg-rep end">Report this product</ReportLink>}
      {moreShop.length > 0 && <Rail title={'More from ' + (shopObj?.name || 'this shop')} action={shopObj?.id && <a onClick={() => go('shop', { shop: shopObj })}>View shop</a>} list={moreShop} add={addToCart} open={open} wish={wish} like={like} />}
      {sugg.length > 0 && <Rail title="You may also like" list={sugg} add={addToCart} open={open} wish={wish} like={like} />}
      {seenHere.length > 0 && <Rail title="Recently viewed" list={seenHere} add={addToCart} open={open} wish={wish} like={like} />}</div>
    {!wide && <div className="buybar"><div><small>{from ? 'Price from' : 'Total price'}</small><b><Money v={price * n} />{deal && <s className="old">{taka(p.old_price * mult * n)}</s>}</b></div><div className="bb-acts"><button className={'btn buy o2' + (added ? ' done' : '')} disabled={out} onClick={add}><Icon n="bag" /><span>{addLbl}</span></button>{!out && <button className="btn buy" onClick={buyNow}>Buy Now</button>}</div></div>}</>
}
/* ===== Motion system: every effect animates transform / opacity only, so the GPU does the work ===== */

/* ================= Home v2: modern mobile shopping layout (same Everymarkt colours) =================
   Loaded last by useLiquid(), so these rules win over the older ones without editing them. */