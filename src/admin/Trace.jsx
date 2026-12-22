// =====================================================================
// Everymarkt Admin · Scan & trace
//   • Camera scanner (QR + barcodes) that also works with USB / Bluetooth handheld scanners
//   • Four scan modes, like a marketplace warehouse app:
//       Look up       scan a product or a parcel → see everything about it
//       Pack check    scan the order label, then every item: wrong or missing items are caught
//       Receive stock each product scan adds 1 to its stock
//       Update orders scan parcels one after another to move them to the next status
//   • Product trace: where a product was ordered, packed, returned, saved, scanned
//   • Fake-order check: risky cash-on-delivery orders with reasons, confirm / cancel / block
//   • Printable labels: product stickers (QR + barcode) and 4×6 shipping labels with a pick list
// Loaded on demand (React.lazy), so the rest of the admin stays as fast as before.
// =====================================================================
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { supabase as sb } from '../api'
import { Modal, Ic, updateOrder, taka, ago, fmt, wa, STEPS } from './Admin.jsx'
import { modeOf } from '../lib/zone.js'
import { tracked } from '../lib/options.js'
import { code128, qr, esc } from './codes.js'
import { skuOf, orderCode, productLink, scanIndex, parseScan, readScans, pushScan, RISK_LVL, isOpen, normPhone, pickupBlock } from './trace.js'

const Svg = memo(function Svg({ html, className }) { return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} /> })
const NEXT2 = ['Start processing', 'Send out for delivery', 'Mark as delivered']
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

// ---------------- feedback: short beep + vibration (the phone is usually in the other hand) ----------------
let actx
const beep = ok => {
  try { navigator.vibrate?.(ok ? 40 : [60, 50, 60]) } catch { /* no vibration */ }
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume?.()
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime
    o.frequency.value = ok ? 1320 : 220; o.type = ok ? 'sine' : 'square'
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (ok ? 0.12 : 0.3))
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.32)
  } catch { /* audio unavailable */ }
}

// ---------------- scan log: this device always, the database too when scan_events exists ----------------
let dbLog = true
// only a missing table switches the shared history off. One lost request on weak internet does not.
const noTable = e => !!e && /does not exist|schema cache|could not find|permission denied|row-level/i.test(e.message || '')
const logScan = e => {
  pushScan(e)
  if (!dbLog || !sb) return
  sb.from('scan_events').insert({ kind: e.kind, ref: e.ref != null ? String(e.ref) : null, code: String(e.code || '').slice(0, 160), action: e.action, ok: e.ok !== false, note: e.note ? String(e.note).slice(0, 200) : null })
    .then(({ error }) => { if (noTable(error)) dbLog = false }, () => { /* offline: this device still has it */ })
}

// ---------------- camera ----------------
// Chrome / Android / Edge read QR and barcodes natively (BarcodeDetector). Safari and Firefox get a small QR reader
// from the CDN with an integrity check, loaded only the first time the camera opens.
const FMTS = ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_39', 'itf']
const JSQR = { src: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js', sri: 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx' }
let jsqrP
const loadJsQR = () => jsqrP || (jsqrP = new Promise((res, rej) => {
  if (window.jsQR) return res(window.jsQR)
  const s = document.createElement('script'); s.src = JSQR.src; s.integrity = JSQR.sri; s.crossOrigin = 'anonymous'; s.async = true
  s.onload = () => (window.jsQR ? res(window.jsQR) : rej(new Error('jsqr')))
  s.onerror = () => { jsqrP = null; s.remove(); rej(new Error('jsqr')) }
  document.head.appendChild(s)
}))
const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const INAPP = /FBAN|FBAV|FB_IAB|Instagram|Messenger|WhatsApp|Line\/|Snapchat|TikTok|MicroMessenger/i.test(navigator.userAgent)
const CAM_MSG = {
  policy: 'The site itself blocks the camera: the server sends a "Permissions-Policy: camera=()" header. Change it to camera=(self) and redeploy. Until then, use "Take a photo" below.',
  denied: IOS
    ? 'Camera access is blocked for this site. On iPhone: tap "aA" in the address bar → Website Settings → Camera → Allow (or Settings → Safari → Camera → Allow), then tap Try again.'
    : 'Camera access is blocked for this site. Tap the lock or ⓘ icon next to the address → Permissions (Site settings) → Camera → Allow, then tap Try again.',
  inapp: 'This page is open inside another app (WhatsApp, Facebook…), which does not give websites the camera. Open the admin in Chrome or Safari, or use "Take a photo" below.',
  insecure: 'The camera only works on https:// (or localhost). Open the admin over https.',
  busy: 'Another app or tab is using the camera. Close it, then tap Try again.',
  nocam: 'No camera found on this device. Type the code or use a handheld scanner below.',
  nodecoder: 'This browser cannot read codes from the camera. Use "Take a photo", type the code, or use a handheld scanner.',
}
// why getUserMedia was refused: the browser says only "NotAllowedError" for several different causes
async function blockedWhy(err) {
  if (!window.isSecureContext) return 'insecure'
  if (err?.name === 'NotReadableError' || err?.name === 'AbortError') return 'busy'
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') return 'nocam'
  try { const pp = document.permissionsPolicy || document.featurePolicy; if (pp?.allowsFeature && !pp.allowsFeature('camera')) return 'policy' } catch { /* not supported */ }
  if (INAPP) return 'inapp'
  return 'denied'
}

// read a code from a still photo (file input with capture): needs no camera permission at all
export async function decodeImage(file) {
  const bmp = await createImageBitmap(file)
  try {
    if ('BarcodeDetector' in window) {
      try {
        const ok = await window.BarcodeDetector.getSupportedFormats(), f = FMTS.filter(x => ok.includes(x))
        if (f.length) { const r = await new window.BarcodeDetector({ formats: f }).detect(bmp); if (r[0]?.rawValue) return r[0].rawValue }
      } catch { /* fall through to jsQR */ }
    }
    const jsqr = await loadJsQR(), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, c.width, c.height)
    return jsqr(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' })?.data || ''
  } finally { bmp.close?.() }
}
function PhotoScan({ onCode, onFail }) {
  const [busy, setBusy] = useState(false)
  const pick = async e => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return
    setBusy(true)
    try { const t = await decodeImage(f); t ? onCode(t) : onFail('No code found in the photo. Hold the phone closer and keep the code sharp.') } catch { onFail('Could not read that photo') }
    setBusy(false)
  }
  return <label className={'bt g sm tx-photo' + (busy ? ' busy' : '')}><Ic n="scan" s={15} />{busy ? 'Reading…' : 'Take a photo'}<input type="file" accept="image/*" capture="environment" hidden onChange={pick} disabled={busy} /></label>
}

function Camera({ on, paused, onCode }) {
  const v = useRef(null), track = useRef(null), cb = useRef(onCode), pz = useRef(paused), [st, setSt] = useState('idle'), [torch, setTorch] = useState(null), [tries, setTries] = useState(0), [qrOnly, setQrOnly] = useState(false)
  cb.current = onCode; pz.current = paused
  useEffect(() => {
    if (!on) { setSt('idle'); return }
    // a code held in front of the camera counts once; it counts again only after it left the picture for a moment
    let dead = false, stream, timer, det, jsqr, cvs, busy = false, seen = '', seenT = 0
    const vid = v.current
    ;(async () => {
      setSt('starting')
      if (!navigator.mediaDevices?.getUserMedia) return setSt(window.isSecureContext ? (INAPP ? 'inapp' : 'nocam') : 'insecure')
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }) } catch (e) {
        // some phones reject the size hints: try once more with any camera
        if (e?.name === 'OverconstrainedError' || e?.name === 'NotReadableError') { try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true }) } catch (e2) { e = e2 } }
        if (!stream) { const why = await blockedWhy(e); if (!dead) setSt(why); return }
      }
      if (dead) { stream.getTracks().forEach(t => t.stop()); return }
      const el = vid; if (!el) return
      el.srcObject = stream; el.muted = true; el.setAttribute('playsinline', '')
      try { await el.play() } catch { /* autoplay blocked: the user tap already started it */ }
      track.current = stream.getVideoTracks()[0]
      try { if (track.current?.getCapabilities?.().torch) setTorch(false) } catch { /* no torch info */ }
      try { if ('BarcodeDetector' in window) { const ok = await window.BarcodeDetector.getSupportedFormats(); const f = FMTS.filter(x => ok.includes(x)); if (f.length) det = new window.BarcodeDetector({ formats: f }) } } catch { det = null }
      if (!det) { try { jsqr = await loadJsQR(); cvs = document.createElement('canvas') } catch { jsqr = null } }
      if (dead) return
      if (!det && !jsqr) return setSt('nodecoder')
      setQrOnly(!det); setSt('live')
      const tick = async () => {
        if (dead) return
        if (!busy && !pz.current && !document.hidden && el.readyState >= 2) {
          busy = true
          try {
            let txt = ''
            if (det) txt = (await det.detect(el))[0]?.rawValue || ''
            else {
              const w = el.videoWidth, h = el.videoHeight
              if (w && h) {
                const k = Math.min(1, 720 / Math.max(w, h)); cvs.width = Math.round(w * k); cvs.height = Math.round(h * k)
                const c = cvs.getContext('2d', { willReadFrequently: true }); c.drawImage(el, 0, 0, cvs.width, cvs.height)
                txt = jsqr(c.getImageData(0, 0, cvs.width, cvs.height).data, cvs.width, cvs.height, { inversionAttempts: 'dontInvert' })?.data || ''
              }
            }
            if (txt && !dead) { const now = performance.now(), again = txt === seen && now - seenT < 900; seen = txt; seenT = now; if (!again) cb.current(txt) }
          } catch { /* one bad frame */ }
          busy = false
        }
        timer = setTimeout(tick, det ? 110 : 220)
      }
      tick()
    })()
    return () => { dead = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); track.current = null; setTorch(null); if (vid) vid.srcObject = null }
  }, [on, tries])
  const flip = async () => { try { const n = !torch; await track.current.applyConstraints({ advanced: [{ torch: n }] }); setTorch(n) } catch { setTorch(null) } }
  if (!on) return null
  return <div className={'tx-cam ' + st}>
    <video ref={v} playsInline muted aria-label="Camera preview" />
    {st === 'live' && <><i className="tx-aim" aria-hidden="true"><b /></i><span className="tx-hint">{qrOnly ? 'Point at the QR code (this browser cannot read barcodes)' : 'Point at a QR code or barcode'}</span></>}
    {st === 'starting' && <span className="tx-msg"><i className="spin" />Starting camera…</span>}
    {CAM_MSG[st] && <span className="tx-msg er"><span>{CAM_MSG[st]}</span>{['denied', 'busy', 'nocam'].includes(st) && <button type="button" className="bt sm" onClick={() => setTries(n => n + 1)}>Try again</button>}</span>}
    {torch !== null && <button type="button" className="tx-torch" aria-pressed={torch} aria-label={torch ? 'Turn light off' : 'Turn light on'} onClick={flip}><Ic n="bolt" s={20} /></button>}
  </div>
}

// ---------------- printing (hidden frame: the admin page itself never changes) ----------------
export function printHtml(title, css, body) {
  const f = document.createElement('iframe')
  f.setAttribute('aria-hidden', 'true'); f.setAttribute('sandbox', 'allow-modals allow-same-origin')
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(f)
  const w = f.contentWindow
  if (!w) { f.remove(); return false }
  w.document.open()
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>*{box-sizing:border-box}body{margin:0;color:#000;font-family:Arial,Helvetica,'Noto Sans Bengali',sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}svg{display:block;width:100%;height:100%}${css}</style></head><body>${body}</body></html>`)
  w.document.close()
  setTimeout(() => { try { w.focus(); w.print() } catch { /* printing unavailable */ } setTimeout(() => f.remove(), 60000) }, 250)
  return true
}
const LBL_CSS = {
  sticker: `@page{size:50mm 30mm;margin:0}.l{width:50mm;height:30mm;padding:1.6mm 2mm;display:grid;grid-template-columns:15mm 1fr;grid-template-rows:15mm 1fr;gap:1mm 2mm;page-break-after:always;overflow:hidden}.q{width:15mm;height:15mm}.t{min-width:0;display:flex;flex-direction:column;gap:.4mm}.n{font-size:6.6pt;font-weight:700;line-height:1.15;max-height:2.35em;overflow:hidden}.s{font-size:5.4pt;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.p{font-size:10pt;font-weight:800}.b{grid-column:1/3;height:10.5mm}`,
  a4: `@page{size:A4;margin:0}.sh{width:210mm;height:297mm;display:grid;grid-template-columns:repeat(3,70mm);grid-template-rows:repeat(8,37.125mm);page-break-after:always}.l{padding:2.5mm 3mm;display:grid;grid-template-columns:18mm 1fr;grid-template-rows:18mm 1fr;gap:1.2mm 2.5mm;overflow:hidden;border:.1mm dashed #ccc}.q{width:18mm;height:18mm}.t{min-width:0;display:flex;flex-direction:column;gap:.5mm}.n{font-size:7.6pt;font-weight:700;line-height:1.15;max-height:2.35em;overflow:hidden}.s{font-size:6pt;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.p{font-size:11pt;font-weight:800}.b{grid-column:1/3;height:11mm}`,
}
const prodLabel = (p, shop) => `<div class="l"><div class="q">${qr(productLink(p)).svg}</div><div class="t"><div class="n">${esc(p.name)}</div><div class="s">${esc(shop || 'Everymarkt')}${p.brand ? ' · ' + esc(p.brand) : ''}</div><div class="p">${esc(taka(p.price))}</div></div><div class="b">${code128(skuOf(p), { h: 34 }).svg}</div></div>`
export function printProductLabels(list, { size = 'sticker', copies = 1, shopOf = () => '' } = {}) {
  const all = []; list.forEach(p => { for (let i = 0; i < Math.max(1, Math.min(50, copies)); i++) all.push(prodLabel(p, shopOf(p))) })
  if (!all.length) return false
  let body = all.join('')
  if (size === 'a4') { const pages = []; for (let i = 0; i < all.length; i += 24) pages.push(`<div class="sh">${all.slice(i, i + 24).join('')}</div>`); body = pages.join('') }
  return printHtml(`Everymarkt labels (${all.length})`, LBL_CSS[size] || LBL_CSS.sticker, body)
}
const SHIP_CSS = `@page{size:100mm 150mm;margin:0}.s{width:100mm;height:150mm;padding:4mm;display:flex;flex-direction:column;gap:2.4mm;page-break-after:always;overflow:hidden;font-size:9pt}
.h{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:.5mm solid #000;padding-bottom:1.6mm}.h b{font-size:15pt;letter-spacing:-.3pt}.h span{text-align:right;font-size:7.5pt;line-height:1.25}
.bc{height:17mm}.r{display:grid;grid-template-columns:1fr 27mm;gap:3mm;align-items:start}.q{width:27mm;height:27mm}
.to{border:.5mm solid #000;border-radius:1.5mm;padding:2mm 2.4mm}.to small{display:block;font-size:6.5pt;font-weight:700;letter-spacing:.4pt}.to b{display:block;font-size:12pt;line-height:1.2}.to .ph{font-size:12pt;font-weight:800;margin:.6mm 0}.to p{margin:0;font-size:9pt;line-height:1.3;max-height:5.2em;overflow:hidden}
.cod{border:.8mm solid #000;border-radius:1.5mm;text-align:center;padding:1.6mm;font-weight:800;font-size:15pt}.cod small{display:block;font-size:7pt;letter-spacing:.4pt}.cod.pd{border-style:dashed;font-size:11pt}
.it{margin:0;padding:0;list-style:none;font-size:8pt;line-height:1.35;flex:1;overflow:hidden}.it li{display:flex;justify-content:space-between;gap:2mm;border-bottom:.1mm solid #bbb;padding:.5mm 0}.it li span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.f{display:flex;justify-content:space-between;gap:2mm;font-size:7pt;border-top:.3mm solid #000;padding-top:1.4mm}`
const shipLabel = o => {
  const ad = o.address || {}, its = o.items || [], chk = o.payment_status === 'verifying', cod = o.payment_status === 'paid' ? 0 : +o.total || 0, n = its.reduce((a, i) => a + (+i.qty || 1), 0)
  const via = modeOf(o) === 'courier' ? `${o.courier_name || 'Courier'}${o.courier_tracking ? ' · ' + o.courier_tracking : ' · not booked yet'}` : 'Everymarkt rider'
  return `<div class="s"><div class="h"><b>Everymarkt</b><span>Order <b style="font-size:11pt">#${esc(o.order_no)}</b><br>${esc(fmt(o.created_at))}</span></div>
  <div class="bc">${code128(orderCode(o), { h: 46 }).svg}</div>
  <div class="r"><div class="to"><small>DELIVER TO</small><b>${esc(ad.name || 'Customer')}</b><div class="ph">${esc(ad.phone || '')}</div><p>${esc(ad.address || '')}</p>${ad.note ? `<p><i>Note: ${esc(ad.note)}</i></p>` : ''}</div><div class="q">${qr(orderCode(o)).svg}</div></div>
  <div class="cod${cod && !chk ? '' : ' pd'}"><small>${chk ? 'ONLINE PAYMENT NOT CHECKED YET' : cod ? 'COLLECT CASH ON DELIVERY' : 'PAID ONLINE'}</small>${chk ? 'Do not send · print again' : cod ? esc(taka(cod)) : 'Collect nothing'}</div>
  <ul class="it">${its.slice(0, 7).map(i => `<li><span>${esc(i.name)}${i.variant && i.variant !== 'Standard' ? ' (' + esc(i.variant) + ')' : ''}</span><b>×${esc(i.qty)}</b></li>`).join('')}${its.length > 7 ? `<li><span>+ ${its.length - 7} more items</span></li>` : ''}</ul>
  <div class="f"><span>${esc(plural(n, 'item'))} · ${esc(via)}</span><span>From: Everymarkt hub, Bahaddarhat</span></div></div>`
}
export const printShippingLabels = orders => orders.length ? printHtml(`Shipping labels (${orders.length})`, SHIP_CSS, orders.map(shipLabel).join('')) : false
// one list of everything to take off the shelf for these orders
export function printPickList(orders, products = []) {
  const pm = new Map(products.map(p => [String(p.id), p])), m = new Map()
  orders.forEach(o => (o.items || []).forEach(i => { const k = String(i.id ?? i.name) + '|' + (i.variant || ''), e = m.get(k) || { name: i.name, variant: i.variant, sku: pm.get(String(i.id)) ? skuOf(pm.get(String(i.id))) : '', q: 0, os: [] }; e.q += +i.qty || 1; e.os.push('#' + o.order_no); m.set(k, e) }))
  const rows = [...m.values()].sort((a, b) => a.name.localeCompare(b.name))
  const css = `@page{size:A4;margin:12mm}h1{font-size:16pt;margin:0 0 2mm}p{margin:0 0 5mm;color:#444;font-size:9pt}table{width:100%;border-collapse:collapse;font-size:10pt}th,td{border-bottom:.2mm solid #bbb;padding:2mm 1.5mm;text-align:left;vertical-align:top}th{font-size:8pt;text-transform:uppercase;letter-spacing:.3pt}td.c{width:7mm;font-size:13pt}td.q{font-weight:800;font-size:12pt;text-align:right}td small{display:block;color:#555;font-size:8pt}`
  return printHtml('Pick list', css, `<h1>Pick list · ${esc(plural(orders.length, 'order'))}</h1><p>${esc(fmt(new Date()))} · ${rows.reduce((a, r) => a + r.q, 0)} items to pick</p><table><thead><tr><th></th><th>Item</th><th>Code</th><th style="text-align:right">Qty</th></tr></thead><tbody>${rows.map(r => `<tr><td class="c">☐</td><td>${esc(r.name)}${r.variant && r.variant !== 'Standard' ? ` <b>(${esc(r.variant)})</b>` : ''}<small>${esc(r.os.join(', '))}</small></td><td>${esc(r.sku)}</td><td class="q">${r.q}</td></tr>`).join('')}</tbody></table>`)
}

// ---------------- fake-order card (orders modal + fake-order board) ----------------
const confirmMsg = o => `Hi ${(o.address?.name || '').trim().split(/\s+/)[0] || 'there'}, thank you for your Everymarkt order #${o.order_no} (${taka(o.total)}, ${o.payment_status === 'paid' ? 'paid' : 'cash on delivery'}). Please reply YES to confirm, or NO if you did not place it. We send it out as soon as you confirm. 💗`
export function useFraudActions({ setFw, reload, say }) {
  const genuine = useCallback(async o => { if (await setFw(f => ({ ...f, ok: { ...(f.ok || {}), [o.id]: Date.now() } }))) say(`#${o.order_no} marked as genuine`) }, [setFw, say])
  const unconfirm = useCallback(async o => { if (await setFw(f => { const ok = { ...(f.ok || {}) }; delete ok[o.id]; return { ...f, ok } })) say('Check undone') }, [setFw, say])
  const block = useCallback(async (phone, why) => { const p = normPhone(phone); if (!/^01\d{9}$/.test(p) && p.length < 8) return say('Enter a valid phone number'); const done = await setFw(f => ({ ...f, blocked: { ...(f.blocked || {}), [p]: { t: Date.now(), why: (why || '').slice(0, 80) } } })); if (done) say(p + ' blocked'); return done }, [setFw, say])
  const unblock = useCallback(async phone => { const p = normPhone(phone); if (await setFw(f => { const b = { ...(f.blocked || {}) }; delete b[p]; return { ...f, blocked: b } })) say(p + ' unblocked') }, [setFw, say])
  const cancelFake = useCallback(async (o, alsoBlock) => {
    if (!confirm(`Cancel order #${o.order_no} as a fake order?${alsoBlock ? '\n\nThe number ' + (o.address?.phone || '') + ' will also be blocked.' : ''}`)) return false
    const { error } = await updateOrder(o.id, { status: 4 })
    if (error) { say(error.message); return false }
    logScan({ kind: 'order', ref: o.id, code: o.order_no, action: 'cancel-fake' })
    const blocked = alsoBlock && o.address?.phone ? await block(o.address.phone, 'Fake order #' + o.order_no) : true
    say(`#${o.order_no} cancelled as fake${blocked ? '' : ', but the number was NOT blocked. Try again in Fake orders.'}`); reload(); return true
  }, [block, reload, say])
  return { genuine, unconfirm, block, unblock, cancelFake }
}
export function RiskCard({ o, r, setFw, reload, say, compact }) {
  const A = useFraudActions({ setFw, reload, say }), [more, setMore] = useState(false), [bl, setBl] = useState(true)
  if (!r) return null
  const [lb, cls] = RISK_LVL[r.level], ph = o.address?.phone, open = isOpen(o), bad = r.why.filter(w => w[1] > 0), good = r.why.filter(w => w[1] < 0)
  if (!open && r.level !== 'blocked') return null
  return <div className={'cd tx-risk ' + r.level}>
    <div className="tx-rh"><span className="tx-score" style={{ '--v': r.score }} aria-label={'Risk score ' + r.score + ' of 100'}><b>{r.score}</b></span>
      <span className="g1"><b>{r.level === 'ok' ? 'Confirmed by you' : r.level === 'blocked' ? 'Blocked number' : r.level === 'high' ? 'Possible fake order' : r.level === 'med' ? 'Confirm before sending' : 'Looks genuine'}</b><small>{r.n.orders ? `${plural(r.n.orders, 'earlier order')} · ${r.n.delivered} delivered · ${r.n.cancelled} cancelled` : 'First order from this number'}</small></span>
      <span className={'pl ' + cls}>{lb}</span></div>
    {(bad.length > 0 || good.length > 0) && <ul className="tx-why">{(more || !compact ? bad : bad.slice(0, 2)).map(([t, p]) => <li key={t} className="b"><i>+{p}</i>{t}</li>)}{(more || !compact) && good.map(([t, p]) => <li key={t} className="g"><i>{p}</i>{t}</li>)}{compact && (bad.length > 2 || good.length > 0) && <li className="mr"><button type="button" className="lk" onClick={() => setMore(v => !v)}>{more ? 'Show less' : 'Show all reasons'}</button></li>}</ul>}
    {open && <div className="acts">
      {ph && <a className="bt sm wa" href={wa(ph, confirmMsg(o))} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />Ask to confirm</a>}
      {ph && <a className="bt g sm" href={'tel:' + ph}><Ic n="phone" s={15} />Call</a>}
      {r.level === 'ok' ? <button className="bt g sm" onClick={() => A.unconfirm(o)}>Undo confirm</button> : r.level !== 'blocked' && <button className="bt g sm" onClick={() => A.genuine(o)}><Ic n="check" s={15} />Genuine</button>}
      <button className="bt d sm" onClick={() => A.cancelFake(o, bl && !!ph)}><Ic n="ban" s={15} />Cancel as fake</button>
      {ph && r.level !== 'blocked' && <label className="tx-ck"><input type="checkbox" checked={bl} onChange={e => setBl(e.target.checked)} />also block number</label>}
    </div>}
    {r.level === 'blocked' && ph && <button className="bt g sm" onClick={() => A.unblock(ph)}>Unblock {normPhone(ph)}</button>}
  </div>
}

// ---------------- product trace ----------------
function useEvents(kind, ref) {
  const [ev, setEv] = useState(null)
  useEffect(() => {
    let live = true
    const local = readScans().filter(e => e.kind === kind && String(e.ref) === String(ref)).map(e => ({ t: e.t, action: e.action, ok: e.ok !== false, note: e.note, here: true }))
    setEv(local)
    if (!dbLog || !sb || ref == null) return
    sb.from('scan_events').select('created_at,action,ok,note').eq('kind', kind).eq('ref', String(ref)).order('created_at', { ascending: false }).limit(40)
      .then(({ data, error }) => { if (!live) return; if (error) { if (noTable(error)) dbLog = false; return } setEv((data || []).map(e => ({ t: +new Date(e.created_at), action: e.action, ok: e.ok, note: e.note }))) }, () => {})
    return () => { live = false }
  }, [kind, ref])
  return ev
}
const ACT = { look: 'Scanned (look up)', pack: 'Checked while packing', 'pack-done': 'Packing check complete', stock: 'Stock received', status: 'Status changed by scan', 'cancel-fake': 'Cancelled as fake', label: 'Label printed' }

export function ProductTrace({ p, d, say, openOrder, shopName }) {
  const id = String(p.id), sku = skuOf(p), ev = useEvents('product', p.id)
  const T = useMemo(() => {
    const lines = []
    d.orders.forEach(o => (o.items || []).forEach(i => { if (String(i.id) === id) lines.push({ o, q: +i.qty || 1, v: i.variant, price: +i.price || 0 }) }))
    const live = lines.filter(x => x.o.status !== 4)
    const rets = (d.returns || []).filter(r => (r.items || []).some(i => String(i.id) === id || i.name === p.name))
    const wish = (d.wish || []).filter(w => String(w.product_id) === id).length
    return { lines, sold: live.reduce((a, x) => a + x.q, 0), rev: live.reduce((a, x) => a + x.q * x.price, 0), open: lines.filter(x => isOpen(x.o)), done: lines.filter(x => x.o.status === 3).reduce((a, x) => a + x.q, 0), rets, wish }
  }, [d.orders, d.returns, d.wish, id, p.name])
  const tl = useMemo(() => {
    const a = [[+new Date(p.created_at || 0), 'Listed in the catalogue', 'products']]
    T.lines.forEach(x => a.push([+new Date(x.o.created_at), `Ordered ×${x.q} in #${x.o.order_no} · ${x.o.status === 4 ? 'cancelled' : STEPS[x.o.status || 0]}`, 'bag', x.o]))
    T.rets.forEach(r => a.push([+new Date(r.created_at), `Return ${r.status} · #${r.order_no} · ${r.reason || ''}`, 'returns']))
    ;(ev || []).forEach(e => a.push([e.t, (ACT[e.action] || e.action || 'Scanned') + (e.note ? ' · ' + e.note : ''), 'scan']))
    return a.filter(x => x[0]).sort((x, y) => y[0] - x[0]).slice(0, 40)
  }, [T, ev, p.created_at])
  const b = useMemo(() => code128(sku, { h: 44 }).svg, [sku]), q = useMemo(() => qr(productLink(p)).svg, [p])
  const copy = () => navigator.clipboard?.writeText(sku).then(() => say('Code copied'), () => say('Could not copy'))
  return <div className="tx-pt">
    <div className="tx-ph"><span className="th lg">{p.image_url ? <img src={p.image_url} alt="" /> : p.emoji || '🛍️'}</span><span className="g1"><b>{p.name}</b><small>{shopName || 'Everymarkt'}{p.brand ? ' · ' + p.brand : ''}</small><small><b className="tx-sku">{sku}</b> · {taka(p.price)} · {p.stock == null ? 'unlimited stock' : p.stock + ' in stock'}</small></span><span className={'pl ' + (p.is_active === false ? '' : 's3')}>{p.is_active === false ? 'Hidden' : 'Live'}</span></div>
    <div className="tx-codes"><Svg className="tx-bc" html={b} /><Svg className="tx-qr" html={q} /></div>
    <div className="acts"><button className="bt sm" onClick={() => { printProductLabels([p], { shopOf: () => shopName }); logScan({ kind: 'product', ref: p.id, code: sku, action: 'label' }) }}><Ic n="print" s={15} />Print label</button><button className="bt g sm" onClick={copy}><Ic n="copy" s={15} />Copy code</button><a className="bt g sm" href={productLink(p)} target="_blank" rel="noopener noreferrer">Open in store</a></div>
    <div className="tx-kp"><div><b>{T.sold}</b><small>Sold</small></div><div><b>{taka(T.rev)}</b><small>Revenue</small></div><div className={T.open.length ? 'hot' : ''}><b>{T.open.length}</b><small>To pack</small></div><div><b>{T.rets.length}</b><small>Returns</small></div><div><b>{T.wish}</b><small>Wishlists</small></div></div>
    {T.open.length > 0 && <><h3>Waiting to be sent</h3><div className="cd lst">{T.open.map(x => <button className="rw" key={x.o.id} onClick={() => openOrder?.(x.o.id)}><span className="g1"><b>#{x.o.order_no} · {x.o.address?.name || 'Customer'}</b><small>×{x.q}{x.v && x.v !== 'Standard' ? ' · ' + x.v : ''} · {ago(x.o.created_at)}</small></span><span className={'pl s' + (x.o.status || 0)}>{STEPS[x.o.status || 0]}</span><Ic n="chev" s={16} /></button>)}</div></>}
    <h3>Trace</h3>
    <ol className="tx-tl">{tl.map(([t, txt, ic, o], i) => <li key={i}><i><Ic n={ic === 'scan' ? 'scan' : ic} s={14} /></i><span>{o && openOrder ? <button className="lk" onClick={() => openOrder(o.id)}>{txt}</button> : txt}<small>{fmt(t)}</small></span></li>)}</ol>
    {ev && !dbLog && <div className="a-p mut">Scans are kept on this device only. Run <b>supabase-launch-v7.sql</b> to share the scan history between all admins.</div>}
  </div>
}
export function ProductTraceModal({ p, d, say, openOrder, onClose }) {
  const shop = p.shop_id ? (d.shops || []).find(s => s.id === p.shop_id)?.name || 'Merchant' : 'Everymarkt'
  return <Modal cls="tx-m" title="Product code & trace" onClose={onClose}><ProductTrace p={p} d={d} say={say} openOrder={id => { onClose(); openOrder?.(id) }} shopName={shop} /></Modal>
}

// ---------------- the scanner ----------------
const MODES = [['look', 'Look up', 'search'], ['pack', 'Pack check', 'pkg'], ['stock', 'Receive stock', 'plus'], ['ship', 'Update orders', 'truck']]
const MODE_TIP = { look: 'Scan any product or parcel label to see everything about it.', pack: 'Scan the order label first, then each item you put in the parcel.', stock: 'Each product scan adds 1 to its stock. Saved automatically.', ship: 'Choose the new status, then scan parcels one after another.' }

export function ScanFlow({ d, risk, setFw, reload, say, openOrder, mode0 = 'look', code0, onClose }) {
  const [mode, setMode] = useState(mode0), [cam, setCam] = useState(() => !code0 && !matchMedia('(pointer:fine)').matches), [res, setRes] = useState(null), [pack, setPack] = useState(null), [tick, setTick] = useState({}), [to, setTo] = useState(2), [log, setLog] = useState([]), [txt, setTxt] = useState(''), [stockN, setStockN] = useState({}), [flash, setFlash] = useState('')
  const ix = useMemo(() => scanIndex(d.products, d.orders), [d.products, d.orders])
  const pend = useRef({}), known = useRef({}), moved = useRef({}), saving = useRef(false), busyShip = useRef(new Set()), seq = useRef(0), timer = useRef(0), rl = useRef(0), dRef = useRef(d), inp = useRef(null)
  dRef.current = d
  const later = useCallback(() => { clearTimeout(rl.current); rl.current = setTimeout(reload, 1500) }, [reload])
  const note = (ok, text, kind) => { beep(ok); setFlash(ok ? 'ok' : 'bad'); setTimeout(() => setFlash(''), 450); setLog(l => [{ id: ++seq.current, t: Date.now(), ok, text, kind }, ...l].slice(0, 60)) }
  const flushStock = useCallback(async () => {
    if (saving.current) return // the running save picks up new scans itself
    saving.current = true
    let id
    while ((id = Object.keys(pend.current)[0])) {
      const n = pend.current[id]; delete pend.current[id]
      const p = dRef.current.products.find(x => String(x.id) === id); if (!p) continue
      // Read the stock now and save only if it is still that number. A customer can buy between the two steps:
      // then it is read again, so a sale is never overwritten and a scan is never lost.
      let next = null, err = ''
      for (let a = 0; a < 6 && next == null; a++) {
        const r = await sb.from('products').select('stock').eq('id', p.id).maybeSingle()
        if (r.error || !r.data) { err = r.error?.message || 'the product was not found'; break }
        if (r.data.stock == null) { err = 'it has unlimited stock now'; break }
        const w = await sb.from('products').update({ stock: r.data.stock + n }).eq('id', p.id).eq('stock', r.data.stock).select('stock')
        if (w.error) { err = w.error.message; break }
        if (w.data?.length) next = w.data[0].stock; else err = 'this account may not change stock'
      }
      if (next == null) {
        say(`${p.name}: +${n} NOT saved (${/fetch|network|abort/i.test(err) ? 'no connection' : err})`)
        setStockN(s => { const c = { ...s, [id]: (s[id] || 0) - n }; if (c[id] <= 0) delete c[id]; return c }) // the screen shows only what is really saved
        continue
      }
      known.current[id] = next
      logScan({ kind: 'product', ref: p.id, code: skuOf(p), action: 'stock', note: `+${n} → ${next}` })
    }
    saving.current = false
    reload()
  }, [reload, say])
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(rl.current); if (Object.keys(pend.current).length) flushStock() }, [flushStock])

  const handle = useCallback(async raw => {
    const c = String(raw || '').trim(); if (!c) return
    const r = parseScan(c, ix)
    if (r.kind === 'none') return note(false, 'Not found: ' + c.slice(0, 40))
    const it = r.item
    if (mode === 'look') {
      setRes(r); note(true, r.kind === 'product' ? it.name : `#${it.order_no} · ${it.address?.name || ''}`, r.kind)
      logScan({ kind: r.kind, ref: it.id, code: c, action: 'look' }); return
    }
    if (mode === 'pack') {
      if (r.kind === 'order') {
        if (it.status === 4) return note(false, `#${it.order_no} is cancelled: do not pack it`)
        if (pack?.id === it.id) return note(true, `Still packing #${it.order_no}`, 'order')
        setPack(it); setTick({}); note(true, `Packing #${it.order_no} · ${plural((it.items || []).length, 'line')}`, 'order'); return
      }
      if (!pack) return note(false, 'Scan the order label first')
      const its = pack.items || [], k = its.findIndex((i, n) => String(i.id) === String(it.id) && (tick[n] || 0) < (+i.qty || 1))
      if (k < 0) {
        const inIt = its.some(i => String(i.id) === String(it.id))
        logScan({ kind: 'product', ref: it.id, code: c, action: 'pack', ok: false, note: `${inIt ? 'Extra' : 'Wrong item'} for #${pack.order_no}` })
        return note(false, inIt ? `Already counted: ${it.name}` : `Not in #${pack.order_no}: ${it.name}`)
      }
      const nt = { ...tick, [k]: (tick[k] || 0) + 1 }; setTick(nt)
      logScan({ kind: 'product', ref: it.id, code: c, action: 'pack', note: '#' + pack.order_no })
      const done = its.every((i, n) => (nt[n] || 0) >= (+i.qty || 1))
      if (done) logScan({ kind: 'order', ref: pack.id, code: pack.order_no, action: 'pack-done' })
      return note(true, done ? `All items checked for #${pack.order_no} ✓` : `${it.name} ✓`, 'product')
    }
    if (mode === 'stock') {
      if (r.kind !== 'product') return note(false, 'Scan a product, not a parcel')
      if (it.stock == null) return note(false, `${it.name} has unlimited stock. Set a stock number first.`)
      if (tracked(it)) return note(false, `${it.name} has sizes or colours: add its stock per option in Products`)
      const id = String(it.id); pend.current[id] = (pend.current[id] || 0) + 1
      setStockN(s => ({ ...s, [id]: (s[id] || 0) + 1 })); setRes(r)
      clearTimeout(timer.current); timer.current = setTimeout(flushStock, 1200)
      return note(true, `+1 ${it.name}`, 'product')
    }
    if (mode === 'ship') {
      if (r.kind !== 'order') return note(false, 'Scan a parcel label, not a product')
      if (busyShip.current.has(it.id)) return // the same parcel is being saved right now
      // a parcel scanned twice before the list reloads is not updated twice
      const st = Math.max(it.status || 0, moved.current[it.id] ?? 0), rk = risk?.get(it.id)
      if (it.status === 4) return note(false, `#${it.order_no} is cancelled: keep the parcel`)
      if (st >= to) return note(false, `#${it.order_no} is already ${STEPS[st]}`)
      if (to >= 2 && rk && (rk.level === 'high' || rk.level === 'blocked')) return note(false, `#${it.order_no} held: possible fake order. Confirm it first.`)
      if (to === 2 && modeOf(it) === 'courier' && !it.courier_tracking) return note(false, `#${it.order_no} held: book the courier first`)
      // dRef: always the newest pickups, so a code the seller entered a moment ago counts straight away
      const held = pickupBlock(it, to, dRef.current)
      if (held) return note(false, held)
      busyShip.current.add(it.id)
      const { error } = await updateOrder(it.id, { status: to })
      busyShip.current.delete(it.id)
      if (error) return note(false, `#${it.order_no}: ${error.message}`)
      moved.current[it.id] = to
      logScan({ kind: 'order', ref: it.id, code: c, action: 'status', note: STEPS[to] })
      later(); return note(true, `#${it.order_no} → ${STEPS[to]}`, 'order')
    }
  }, [ix, mode, pack, tick, to, risk, flushStock, later]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (code0) handle(code0) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = e => { e.preventDefault(); const c = txt; setTxt(''); handle(c); inp.current?.focus() }
  const sw = m => { setMode(m); setRes(null); setPack(null); setTick({}) }
  const goOrder = id => { onClose(); openOrder(id) }
  const shopName = p => p.shop_id ? (d.shops || []).find(s => s.id === p.shop_id)?.name || 'Merchant' : 'Everymarkt'
  const curP = res?.kind === 'product' ? d.products.find(x => x.id === res.item.id) || res.item : null
  const curO = res?.kind === 'order' ? d.orders.find(x => x.id === res.item.id) || res.item : null
  const packO = pack ? d.orders.find(x => x.id === pack.id) || pack : null
  const packed = packO ? (packO.items || []).reduce((a, i, n) => a + Math.min(+i.qty || 1, tick[n] || 0), 0) : 0, need = packO ? (packO.items || []).reduce((a, i) => a + (+i.qty || 1), 0) : 0

  return <Modal cls={'tx-m tx-scan' + (flash ? ' fl-' + flash : '')} title="Scan" onClose={onClose}>
    <div className="seg tx-modes" role="tablist" aria-label="Scan mode">{MODES.map(([k, l, ic]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => sw(k)}><Ic n={ic} s={15} />{l}</button>)}</div>
    <div className="a-p mut tx-tip">{MODE_TIP[mode]}</div>
    {mode === 'ship' && <div className="seg tx-to" role="radiogroup" aria-label="New status">{[1, 2, 3].map(s => <button key={s} role="radio" aria-checked={to === s} className={to === s ? 'on' : ''} onClick={() => { setTo(s) }}>{STEPS[s]}</button>)}</div>}
    {cam ? <Camera on={cam} paused={false} onCode={handle} /> : <button type="button" className="tx-camoff" onClick={() => setCam(true)}><Ic n="scan" s={30} /><b>Turn on camera</b><small>Or type the code / use a handheld scanner below</small></button>}
    <form className="tx-in" onSubmit={submit}><label className="sr"><Ic n="barcode" s={18} /><input ref={inp} className="in" autoFocus={!cam} autoComplete="off" autoCapitalize="characters" spellCheck="false" enterKeyHint="go" placeholder="Type or scan a code (EM-…, EMO-…, order no.)" aria-label="Code" value={txt} onChange={e => setTxt(e.target.value)} /></label><button className="bt sm" disabled={!txt.trim()}>Go</button><PhotoScan onCode={handle} onFail={t => note(false, t)} />{cam &&<button type="button" className="bt g sm" onClick={() => setCam(false)}>Camera off</button>}</form>

    {mode === 'pack' && (packO ? <div className="cd tx-pack">
      <div className="tx-rh"><span className="g1"><b>Packing #{packO.order_no}</b><small>{packO.address?.name} · {packed}/{need} items checked</small></span><span className={'pl s' + (packO.status || 0)}>{STEPS[packO.status || 0] || 'Cancelled'}</span></div>
      <i className="tx-bar"><i style={{ width: (need ? packed / need * 100 : 0) + '%' }} /></i>
      {(packO.items || []).map((i, n) => { const q = +i.qty || 1, c = Math.min(q, tick[n] || 0); return <div className={'ln it tx-li' + (c >= q ? ' dn' : '')} key={n}><span className="th">{i.image_url ? <img src={i.image_url} alt="" loading="lazy" /> : i.emoji || '🛍️'}</span><span className="g1"><b>{i.name}</b><small>{i.variant && i.variant !== 'Standard' ? i.variant + ' · ' : ''}{(() => { const p = ix.pid.get(String(i.id)); return p ? skuOf(p) : 'no code' })()}</small></span><b className="tx-cnt">{c}/{q}</b><button type="button" className="ib3" aria-label={'Count ' + i.name + ' by hand'} onClick={() => setTick(t => ({ ...t, [n]: Math.min(q, (t[n] || 0) + 1) }))}><Ic n="plus" s={16} /></button></div> })}
      {packed >= need && need > 0 && <div className="tx-done"><b><Ic n="check" s={18} />Everything is in the parcel</b><div className="acts">{(packO.status || 0) === 0 && <button className="bt sm" onClick={async () => { const { error } = await updateOrder(packO.id, { status: 1 }); if (error) return say(error.message); say(`#${packO.order_no} → Processing`); later() }}>Mark as Processing</button>}<button className="bt g sm" onClick={() => { printShippingLabels([packO]); logScan({ kind: 'order', ref: packO.id, code: packO.order_no, action: 'label' }) }}><Ic n="print" s={15} />Shipping label</button><button className="bt g sm" onClick={() => { setPack(null); setTick({}) }}>Next order</button></div></div>}
    </div> : <div className="cd tx-empty"><Ic n="receipt" s={26} /><b>Scan an order label to start</b><small>Or type the order number above</small></div>)}

    {mode === 'stock' && Object.keys(stockN).length > 0 && <div className="cd lst">{Object.entries(stockN).map(([id, n]) => { const p = d.products.find(x => String(x.id) === id); return p && <div className="rw" key={id}><span className="th">{p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : p.emoji || '🛍️'}</span><span className="g1"><b>{p.name}</b><small>{skuOf(p)} · now {known.current[id] ?? p.stock ?? '—'} in stock</small></span><b className="tx-plus">+{n}</b></div> })}</div>}

    {mode === 'look' && curP && <ProductTrace p={curP} d={d} say={say} openOrder={goOrder} shopName={shopName(curP)} />}
    {mode === 'look' && curO && <OrderQuick o={curO} r={risk?.get(curO.id)} d={d} setFw={setFw} reload={reload} say={say} onOpen={() => goOrder(curO.id)} />}

    {log.length > 0 && <><h3>This session</h3><ul className="tx-log">{log.map(l => <li key={l.id} className={l.ok ? 'ok' : 'bad'}><i>{l.ok ? '✓' : '!'}</i><span>{l.text}</span><small>{ago(l.t)}</small></li>)}</ul></>}
  </Modal>
}

function OrderQuick({ o, r, d, setFw, reload, say, onOpen }) {
  const st = o.status || 0, [busy, setBusy] = useState(false), its = o.items || []
  const next = async () => {
    if (st >= 3 || o.status === 4) return
    const held = pickupBlock(o, st + 1, d)
    if (held) return say(held)
    if (st + 1 >= 2 && r && (r.level === 'high' || r.level === 'blocked') && !confirm('This looks like a fake order. Send it out anyway?')) return
    setBusy(true); const { error } = await updateOrder(o.id, { status: st + 1 }); setBusy(false)
    if (error) return say(error.message)
    logScan({ kind: 'order', ref: o.id, code: o.order_no, action: 'status', note: STEPS[st + 1] }); say(`#${o.order_no} → ${STEPS[st + 1]}`); reload()
  }
  return <div className="tx-oq">
    <div className="tx-ph"><span className="av lg">{(o.address?.name || '?').trim().charAt(0).toUpperCase()}</span><span className="g1"><b>#{o.order_no} · {o.address?.name || 'Customer'}</b><small>{taka(o.total)} · {o.payment} · {o.payment_status === 'paid' ? 'paid' : 'unpaid'} · {ago(o.created_at)}</small></span><span className={'pl s' + st}>{o.status === 4 ? 'Cancelled' : STEPS[st]}</span></div>
    <div className="steps tx-steps">{STEPS.map((s, i) => <span key={s} className={st === i ? 'on' : st > i ? 'dn' : ''}>{st > i ? '✓ ' : ''}{s}</span>)}</div>
    <RiskCard o={o} r={r} setFw={setFw} reload={reload} say={say} compact />
    <div className="cd lst">{its.map((i, k) => { const p = d.products.find(x => String(x.id) === String(i.id)); return <div className="rw" key={k}><span className="th">{i.image_url ? <img src={i.image_url} alt="" loading="lazy" /> : i.emoji || '🛍️'}</span><span className="g1"><b>{i.name}</b><small>{i.variant && i.variant !== 'Standard' ? i.variant + ' · ' : ''}{p ? skuOf(p) : ''}</small></span><b>×{i.qty}</b></div> })}</div>
    <div className="acts">{st < 3 && o.status !== 4 && <button className="bt" disabled={busy} onClick={next}>{busy ? 'Saving…' : NEXT2[st] + ' →'}</button>}<button className="bt g sm" onClick={() => printShippingLabels([o])}><Ic n="print" s={15} />Label</button><button className="bt g sm" onClick={onOpen}>Open full order</button></div>
  </div>
}

// ---------------- the Scan & trace page ----------------
const TT = [['scan', 'Scan', 'scan'], ['fake', 'Fake orders', 'shield'], ['codes', 'Product codes', 'barcode'], ['ship', 'Shipping labels', 'print']]
export default function Trace({ d, risk, setFw, reload, say, openOrder, openScan }) {
  const [t, setT] = useState(() => { try { return sessionStorage.getItem('adm-tx') || 'scan' } catch { return 'scan' } })
  const go = k => { setT(k); try { sessionStorage.setItem('adm-tx', k) } catch { /* storage unavailable */ } }
  const hi = useMemo(() => d.orders.filter(o => isOpen(o) && ['high', 'blocked'].includes(risk?.get(o.id)?.level)).length, [d.orders, risk])
  return <div className="pg tx">
    <div className="seg tx-tabs" role="tablist" aria-label="Scan and trace">{TT.map(([k, l, ic]) => <button key={k} role="tab" aria-selected={t === k} className={t === k ? 'on' : ''} onClick={() => go(k)}><Ic n={ic} s={15} />{l}{k === 'fake' && hi > 0 && <em>{hi}</em>}</button>)}</div>
    {t === 'scan' && <ScanHome d={d} openScan={openScan} openOrder={openOrder} say={say} />}
    {t === 'fake' && <FraudBoard d={d} risk={risk} setFw={setFw} reload={reload} say={say} openOrder={openOrder} />}
    {t === 'codes' && <ProductCodes d={d} say={say} openOrder={openOrder} />}
    {t === 'ship' && <ShipLabels d={d} risk={risk} />}
  </div>
}

function ScanHome({ d, openScan, openOrder, say }) {
  const [hist, setHist] = useState(readScans), [txt, setTxt] = useState('')
  useEffect(() => { const f = () => setHist(readScans()); addEventListener('focus', f); const t = setInterval(f, 4000); return () => { removeEventListener('focus', f); clearInterval(t) } }, [])
  const pm = useMemo(() => new Map(d.products.map(p => [String(p.id), p])), [d.products]), om = useMemo(() => new Map(d.orders.map(o => [String(o.id), o])), [d.orders])
  const today = useMemo(() => { const T = new Date().setHours(0, 0, 0, 0); const h = hist.filter(e => e.t >= T); return { n: h.length, pack: h.filter(e => e.action === 'pack-done').length, stock: h.filter(e => e.action === 'stock').length, ship: h.filter(e => e.action === 'status').length } }, [hist])
  const [p, setP] = useState(null)
  return <>
    <div className="tx-hero"><div><small>Scan & trace</small><h2>Scan a QR code or barcode</h2><div className="a-p">Works with the phone camera, a USB or Bluetooth handheld scanner, or by typing the code.</div></div><button className="bt" onClick={() => openScan('look')}><Ic n="scan" s={20} />Open scanner</button></div>
    <div className="tx-grid">{MODES.map(([k, l, ic]) => <button key={k} className="tx-mode" onClick={() => openScan(k)}><span className="mq-i"><Ic n={ic} s={22} /></span><span className="g1"><b>{l}</b><small>{MODE_TIP[k]}</small></span><Ic n="chev" s={16} /></button>)}</div>
    <form className="tl" onSubmit={e => { e.preventDefault(); if (txt.trim()) { openScan('look', txt.trim()); setTxt('') } }}><label className="sr"><Ic n="barcode" s={18} /><input className="in" autoComplete="off" spellCheck="false" placeholder="Handheld scanner: click here and scan" aria-label="Scan with a handheld scanner" value={txt} onChange={e => setTxt(e.target.value)} /></label><button className="bt" disabled={!txt.trim()}>Find</button></form>
    <div className="kp"><div className="cd"><small>Scans today</small><b>{today.n}</b></div><div className="cd"><small>Parcels packed & checked</small><b>{today.pack}</b></div><div className="cd"><small>Stock receipts</small><b>{today.stock}</b></div><div className="cd"><small>Status updates</small><b>{today.ship}</b></div></div>
    <section className="cd lst"><div className="rh pad"><h2>Recent scans on this device</h2>{hist.length > 0 && <button className="bt g sm" onClick={() => { try { localStorage.removeItem('adm-scans') } catch { /* storage unavailable */ } setHist([]); say('Scan history cleared') }}>Clear</button>}</div>
      {hist.slice(0, 30).map((e, i) => { const it = e.kind === 'product' ? pm.get(String(e.ref)) : om.get(String(e.ref)); return <button className="rw" key={e.t + '-' + i} disabled={!it} onClick={() => it && (e.kind === 'product' ? setP(it) : openOrder(it.id))}><span className={'tx-dot' + (e.ok === false ? ' bad' : '')} aria-hidden="true"><Ic n={e.kind === 'product' ? 'products' : 'receipt'} s={16} /></span><span className="g1"><b>{e.kind === 'product' ? it?.name || 'Product ' + e.ref : '#' + (it?.order_no || e.code)}</b><small>{(ACT[e.action] || e.action) + (e.note ? ' · ' + e.note : '')}</small></span><small>{ago(e.t)}</small></button> })}
      {!hist.length && <div className="a-p mut pad">Nothing scanned yet on this device.</div>}</section>
    {p && <ProductTraceModal p={p} d={d} say={say} openOrder={openOrder} onClose={() => setP(null)} />}
  </>
}

const FF = [['high', 'High risk'], ['med', 'Check first'], ['all', 'All open'], ['ok', 'Confirmed'], ['blocked', 'Blocked numbers']]
function FraudBoard({ d, risk, setFw, reload, say, openOrder }) {
  const [f, setF] = useState('high'), [ex, setEx] = useState(null), [num, setNum] = useState(''), [why, setWhy] = useState(''), A = useFraudActions({ setFw, reload, say })
  const open = useMemo(() => d.orders.filter(isOpen).map(o => ({ o, r: risk?.get(o.id) })).filter(x => x.r).sort((a, b) => b.r.score - a.r.score), [d.orders, risk])
  const S = useMemo(() => {
    const hi = open.filter(x => x.r.level === 'high' || x.r.level === 'blocked'), md = open.filter(x => x.r.level === 'med')
    const T = Date.now() - 30 * 864e5, m = d.orders.filter(o => +new Date(o.created_at) >= T), fails = (d.dl || []).filter(x => x.status === 'failed' && +new Date(x.created_at || 0) >= T).length
    return { hi: hi.length, md: md.length, cod: [...hi, ...md].reduce((a, x) => a + (x.o.payment_status === 'paid' ? 0 : +x.o.total || 0), 0), canc: m.length ? Math.round(m.filter(o => o.status === 4).length / m.length * 100) : 0, fails }
  }, [open, d.orders, d.dl])
  const list = f === 'all' ? open : f === 'high' ? open.filter(x => x.r.level === 'high' || x.r.level === 'blocked') : open.filter(x => x.r.level === f)
  const blocked = Object.entries(d.fw?.blocked || {}).sort((a, b) => (b[1]?.t || 0) - (a[1]?.t || 0))
  return <>
    <div className="kp"><div className="cd hot"><small>High-risk open orders</small><b>{S.hi}</b></div><div className="cd"><small>To confirm first</small><b>{S.md}</b></div><div className="cd"><small>Cash at risk</small><b>{taka(S.cod)}</b></div><div className="cd"><small>Cancelled · 30 days</small><b>{S.canc}%</b></div></div>
    <div className="cd tx-how"><Ic n="shield" s={20} /><div className="a-p">Each open order gets a risk score from its history: earlier cancellations, refused deliveries, repeat orders, vague addresses, made-up names and big cash-on-delivery totals. <b>Nothing is cancelled automatically.</b> Ask the customer to confirm on WhatsApp, then mark it genuine or cancel it. Parcels of high-risk orders are held by the scanner until you confirm them.</div></div>
    <div className="seg tx-ff" role="tablist" aria-label="Risk filter">{FF.map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}<em>{k === 'blocked' ? blocked.length : k === 'all' ? open.length : k === 'high' ? S.hi : k === 'med' ? S.md : open.filter(x => x.r.level === 'ok').length}</em></button>)}</div>
    {f === 'blocked' ? <div className="cd">
      <form className="tl" onSubmit={async e => { e.preventDefault(); if (await A.block(num, why)) { setNum(''); setWhy('') } }}><input className="in" inputMode="tel" placeholder="Phone number to block" value={num} onChange={e => setNum(e.target.value)} aria-label="Phone number" /><input className="in" placeholder="Reason (optional)" maxLength={80} value={why} onChange={e => setWhy(e.target.value)} aria-label="Reason" /><button className="bt" disabled={normPhone(num).length < 8}>Block</button></form>
      {blocked.map(([ph, v]) => <div className="rw" key={ph}><span className="g1"><b>{ph}</b><small>{v?.why || 'Blocked'}{v?.t ? ' · ' + ago(v.t) : ''}</small></span><a className="ib3 wa" href={wa(ph)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Ic n="chat" s={16} /></a><button className="bt g sm" onClick={() => A.unblock(ph)}>Unblock</button></div>)}
      {!blocked.length && <div className="a-p mut">No blocked numbers. Cancel a fake order with “also block number” ticked, or add one above.</div>}
      <div className="a-p mut">Blocked numbers are flagged in the admin. Run <b>supabase-launch-v7.sql</b> once to also stop them at checkout.</div>
    </div>
      : <div className="tx-rl">{list.map(({ o, r }) => <div key={o.id} className={'cd tx-row ' + r.level}>
        <button className="tx-rm" onClick={() => setEx(ex === o.id ? null : o.id)} aria-expanded={ex === o.id}><span className="tx-score sm" style={{ '--v': r.score }}><b>{r.score}</b></span><span className="g1"><b>{o.address?.name || 'Customer'} · #{o.order_no}</b><small>{r.why.filter(w => w[1] > 0).slice(0, 2).map(w => w[0]).join(' · ') || 'No warning signs'}</small></span><span className="rt"><b>{taka(o.total)}</b><small>{o.payment_status === 'paid' ? 'Paid' : 'COD'} · {ago(o.created_at)}</small></span></button>
        {ex === o.id && <><RiskCard o={o} r={r} setFw={setFw} reload={reload} say={say} /><button className="bt g sm" onClick={() => openOrder(o.id)}>Open order</button></>}
      </div>)}{!list.length && <div className="cd a-p mut pad">{f === 'high' ? 'No high-risk orders right now. 🎉' : 'Nothing here.'}</div>}</div>}
  </>
}

const PCHUNK = 40
const CodeRow = memo(function CodeRow({ p, shop, on, onSel, onOpen }) {
  const b = useMemo(() => code128(skuOf(p), { h: 30, text: false }).svg, [p])
  return <div className={'rw tx-cr' + (on ? ' on' : '')}><label className="tx-ck"><input type="checkbox" checked={on} onChange={() => onSel(p.id)} aria-label={'Select ' + p.name} /></label>
    <span className="th">{p.image_url ? <img src={p.image_url} alt="" loading="lazy" decoding="async" /> : p.emoji || '🛍️'}</span>
    <button className="g1 tx-cn" onClick={() => onOpen(p)}><b>{p.name}</b><small><b className="tx-sku">{skuOf(p)}</b> · {shop} · {taka(p.price)}</small></button>
    <Svg className="tx-mb" html={b} /><button className="ib3" aria-label={'Trace ' + p.name} onClick={() => onOpen(p)}><Ic n="chev" s={16} /></button></div>
})
function ProductCodes({ d, say, openOrder }) {
  const [q, setQ] = useState(''), [sf, setSf] = useState(''), [sel, setSel] = useState(() => new Set()), [lim, setLim] = useState(PCHUNK), [size, setSize] = useState('sticker'), [cp, setCp] = useState(1), [open, setOpen] = useState(null)
  const dq = useDeferredValue(q), sn = useMemo(() => Object.fromEntries((d.shops || []).map(s => [s.id, s.name])), [d.shops]), shopOf = useCallback(p => p.shop_id ? sn[p.shop_id] || 'Merchant' : 'Everymarkt', [sn])
  const list = useMemo(() => { const k = dq.trim().toLowerCase(); return d.products.filter(p => (!sf || (sf === 'own' ? !p.shop_id : p.shop_id === sf)) && (!k || `${p.name} ${p.brand || ''} ${skuOf(p)}`.toLowerCase().includes(k))) }, [d.products, dq, sf])
  useEffect(() => { setLim(PCHUNK) }, [dq, sf])
  const tog = useCallback(id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n }), [])
  const all = list.length > 0 && list.every(p => sel.has(p.id))
  const chosen = d.products.filter(p => sel.has(p.id))
  const print = () => { if (!printProductLabels(chosen, { size, copies: cp, shopOf })) return say('Select products first'); chosen.forEach(p => logScan({ kind: 'product', ref: p.id, code: skuOf(p), action: 'label' })) }
  const csv = () => {
    const c = v => '"' + String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"'
    const rows = [['Code', 'Product', 'Shop', 'Price', 'Stock', 'Link'], ...(chosen.length ? chosen : list).map(p => [skuOf(p), p.name, shopOf(p), p.price, p.stock ?? '', productLink(p)])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(c).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = 'everymarkt-product-codes.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <>
    <div className="tl"><label className="sr"><Ic n="search" s={18} /><input className="in" type="search" placeholder="Search name, brand or code" aria-label="Search products" value={q} onChange={e => setQ(e.target.value)} /></label>
      {(d.shops || []).length > 0 && <select className="in rg" aria-label="Filter by shop" value={sf} onChange={e => setSf(e.target.value)}><option value="">All shops</option><option value="own">Everymarkt (own)</option>{d.shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
      <button className="bt g sm csvb" onClick={csv}>Export codes</button></div>
    <div className="a-p sum"><label className="tx-ck"><input type="checkbox" checked={all} onChange={() => setSel(s => { const n = new Set(s); list.forEach(p => all ? n.delete(p.id) : n.add(p.id)); return n })} />Select all {list.length}</label> · every product has a code: <b>EM-…</b> barcode + QR that opens its page</div>
    <div className="cd lst">{list.slice(0, lim).map(p => <CodeRow key={p.id} p={p} shop={shopOf(p)} on={sel.has(p.id)} onSel={tog} onOpen={setOpen} />)}{!list.length && <div className="a-p mut pad">No products match.</div>}</div>
    {list.length > lim && <button className="bt g more" onClick={() => setLim(l => l + PCHUNK)}>Show more · {list.length - lim} left</button>}
    <div className={'tx-bar2' + (sel.size ? ' on' : '')}><b>{sel.size} selected</b>
      <select className="in" aria-label="Label size" value={size} onChange={e => setSize(e.target.value)}><option value="sticker">Sticker 50×30 mm (label printer)</option><option value="a4">A4 sheet · 24 per page</option></select>
      <label className="tx-cp">Copies<input className="in" type="number" min="1" max="50" inputMode="numeric" value={cp} onChange={e => setCp(Math.max(1, Math.min(50, +e.target.value || 1)))} /></label>
      <button className="bt" onClick={print} disabled={!sel.size}><Ic n="print" s={17} />Print labels</button><button className="bt g sm" onClick={() => setSel(new Set())}>Clear</button></div>
    {open && <ProductTraceModal p={open} d={d} say={say} openOrder={openOrder} onClose={() => setOpen(null)} />}
  </>
}

function ShipLabels({ d, risk }) {
  const [st, setSt] = useState(1), [sel, setSel] = useState(() => new Set())
  const list = useMemo(() => d.orders.filter(o => (o.status || 0) === st && o.status !== 4), [d.orders, st])
  useEffect(() => { setSel(new Set(list.filter(o => !['high', 'blocked'].includes(risk?.get(o.id)?.level)).map(o => o.id))) }, [st]) // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = list.filter(o => sel.has(o.id)), all = list.length > 0 && list.every(o => sel.has(o.id))
  const tog = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  return <>
    <div className="seg tx-ff" role="tablist" aria-label="Order status">{[0, 1, 2].map(s => <button key={s} role="tab" aria-selected={st === s} className={st === s ? 'on' : ''} onClick={() => setSt(s)}>{STEPS[s]}<em>{d.orders.filter(o => (o.status || 0) === s && o.status !== 4).length}</em></button>)}</div>
    <div className="a-p sum"><label className="tx-ck"><input type="checkbox" checked={all} onChange={() => setSel(all ? new Set() : new Set(list.map(o => o.id)))} />Select all {list.length}</label> · 4×6 inch (100×150 mm) labels with a barcode and QR. Scan them in <b>Update orders</b> to move parcels on.</div>
    <div className="cd lst">{list.map(o => { const r = risk?.get(o.id), cod = o.payment_status === 'paid' ? 0 : +o.total || 0; return <label className={'rw tx-cr' + (sel.has(o.id) ? ' on' : '')} key={o.id}><span className="tx-ck"><input type="checkbox" checked={sel.has(o.id)} onChange={() => tog(o.id)} /></span><span className="g1"><b>#{o.order_no} · {o.address?.name || 'Customer'}</b><small>{(o.items || []).reduce((a, i) => a + (+i.qty || 1), 0)} items · {cod ? 'COD ' + taka(cod) : 'Paid'} · {modeOf(o) === 'courier' ? (o.courier_tracking ? (o.courier_name || 'Courier') + ' ' + o.courier_tracking : 'Courier not booked') : 'Everymarkt rider'}</small></span>{r && ['high', 'blocked', 'med'].includes(r.level) && <span className={'pl ' + RISK_LVL[r.level][1]}>{RISK_LVL[r.level][0]}</span>}</label> })}
      {!list.length && <div className="a-p mut pad">No orders in “{STEPS[st]}”.</div>}</div>
    <div className={'tx-bar2' + (chosen.length ? ' on' : '')}><b>{chosen.length} selected</b><button className="bt" disabled={!chosen.length} onClick={() => { printShippingLabels(chosen); chosen.forEach(o => logScan({ kind: 'order', ref: o.id, code: o.order_no, action: 'label' })) }}><Ic n="print" s={17} />Shipping labels</button><button className="bt g" disabled={!chosen.length} onClick={() => printPickList(chosen, d.products)}><Ic n="receipt" s={17} />Pick list</button></div>
  </>
}