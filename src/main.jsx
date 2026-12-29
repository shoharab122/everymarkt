import './lib/retry.js'
import './lib/install.js'
import { heroEarly } from './lib/heroEarly.js'
import { shopEarly } from './lib/shopEarly.js'
import React from 'react'
import { createRoot } from 'react-dom/client'
const root = createRoot(document.getElementById('root'))
const path = location.pathname
// open the connection to the database early, so the first request does not wait for the handshake
try { const u = import.meta.env.VITE_SUPABASE_URL; if (u) { const l = document.createElement('link'); l.rel = 'preconnect'; l.href = new URL(u).origin; l.crossOrigin = ''; document.head.appendChild(l) } } catch { /* ignore */ }
// Every surface (store, Seller Centre, Rider, admin) uses Inter. It loads without blocking the first paint,
// and if it cannot load (slow or blocked network) the system font is used, so nothing ever waits for it.
try {
  const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap'; f.media = 'print'; f.onload = () => { f.media = 'all' }; document.head.appendChild(f)
} catch { /* ignore */ }
// A seller who signed in with Google can be sent back to the site root by the auth provider.
// We remember where they started and bring them (and the login tokens in the URL) back to /merchant.
// Riders who use "Continue with Google" are brought back to /rider the same way.
let fromSeller = false, fromRider = false
try { fromSeller = sessionStorage.getItem('pk_seller') === '1'; fromRider = sessionStorage.getItem('pk_rider') === '1' } catch { /* storage unavailable */ }
const authBack = /access_token=|[?&]code=|error_description=/.test(location.hash + location.search)
// "Delete my account" with Google login: back to that page
let fromDel = false
try { fromDel = Date.now() - Number(sessionStorage.getItem('pk_del') || 0) < 600000 } catch { /* storage unavailable */ }
if (fromDel && authBack && !path.startsWith('/delete-account')) {
  location.replace('/delete-account' + location.search + location.hash)
} else if (fromSeller && authBack && !path.startsWith('/merchant') && !path.startsWith('/admin')) {
  location.replace('/merchant' + location.search + location.hash)
} else if (fromRider && authBack && !path.startsWith('/rider') && !path.startsWith('/admin')) {
  location.replace('/rider' + location.search + location.hash)
} else
if (path === '/google-login') import('./lib/GoogleBack.jsx').then(m => root.render(<m.default />))
else if (/^\/(privacy|delete-account|content-rules)/.test(path)) import('./lib/Legal.jsx').then(m => root.render(<m.default />))
else if (path.startsWith('/adminmainpath')) import('./admin/Admin.jsx').then(m => root.render(<m.default />))
else if (path.startsWith('/merchant')) import('./seller/Seller.jsx').then(m => root.render(<m.default />))
else if (path.startsWith('/rider')) import('./rider/Rider.jsx').then(m => root.render(<m.default />))
// App.jsx imports styles.css and app.css itself, in the right order, so they arrive with the store code
else if (/^\/sell\/?$/.test(path)) import('./lib/SellPage.jsx').then(m => root.render(<m.default />))
else { if (path === '/') heroEarly(); shopEarly(); import('./App.jsx').then(m => root.render(<m.default />)) }