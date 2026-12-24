// "Download now": knows which phone this is and keeps Chrome's install offer until someone taps the button.
// Loaded first by main.jsx, because Chrome sends that offer only once, often before the shop has loaded.

// Set to true on the day the app is public on Google Play: Android phones then go straight to the store.
export const PLAY_LIVE = false
const APP_ID = 'com.everymarkt.app', KEY = 'pk_getapp', REST = 14 * 864e5 // closed with the X: hidden for 14 days

const get = (s, k) => { try { return window[s].getItem(k) } catch { return null } }
const put = (s, k, v) => { try { v == null ? window[s].removeItem(k) : window[s].setItem(k, v) } catch { /* storage unavailable */ } }
const mode = m => { try { return matchMedia(`(display-mode: ${m})`).matches } catch { return false } }

const ua = navigator.userAgent
export const os = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : 'pc'
// opened inside Facebook, Instagram, TikTok...: those browsers cannot install anything
export const inside = /FBAN|FBAV|FB_IAB|Instagram|Messenger|musical_ly|BytedanceWebview|TikTok|\bLine\/|; wv\)/i.test(ua)

// Already in the app (from Google Play or from the home screen)? Then nothing is offered.
if (document.referrer.startsWith('android-app://' + APP_ID)) put('sessionStorage', 'pk_inapp', '1')
export const inApp = navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some(mode) || get('sessionStorage', 'pk_inapp') === '1'

const saved = get('localStorage', KEY)
export const st = { offer: null, sheet: false, closed: saved === 'installed' || Date.now() - (+saved || 0) < REST }
const subs = new Set(); let ver = 0
const set = v => { Object.assign(st, v); ver++; subs.forEach(f => f()) }
export const sub = f => { subs.add(f); return () => subs.delete(f) }
export const snap = () => ver

if (!inApp && !/^\/(merchant|rider|adminmainpath)/.test(location.pathname)) {
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    // Chrome only offers this when the app is not installed, so an old "installed" note is out of date
    if (get('localStorage', KEY) === 'installed') { put('localStorage', KEY, null); set({ offer: e, closed: false }) } else set({ offer: e })
  })
  addEventListener('appinstalled', () => { put('localStorage', KEY, 'installed'); set({ offer: null, sheet: false, closed: true }) })
}

export const closeBar = () => { put('localStorage', KEY, String(Date.now())); set({ closed: true }) }
export const openSheet = () => set({ sheet: true })
export const closeSheet = () => set({ sheet: false })
export async function install() {
  const e = st.offer; if (!e) return
  set({ offer: null }) // one offer can be used once
  try { await e.prompt(); if ((await e.userChoice)?.outcome === 'accepted') set({ sheet: false, closed: true }) } catch { openSheet() }
}
export function getApp() {
  if (os === 'android' && PLAY_LIVE) location.href = 'https://play.google.com/store/apps/details?id=' + APP_ID
  else if (os === 'android' && st.offer) install()
  else openSheet()
}
export const chromeLink = () => `intent://${location.host}/?app=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.origin + '/?app=1')};end`
export const fromQr = /[?&]app=1\b/.test(location.search)
