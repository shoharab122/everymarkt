// "Download now" for the Everymarkt app: a bar on top of the shop and a sheet with the right steps for each phone.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { PLAY_LIVE, chromeLink, closeBar, closeSheet, fromQr, getApp, inApp, inside, install, openSheet, os, snap, st, sub } from './install.js'
import './getapp.css'

// QR code for https://everymarkt.com/?app=1 (opens the shop with this sheet). It never has to change.
const QR = 'M0 0h7v1h-7zM10 0h3v1h-3zM14 0h2v1h-2zM17 0h1v1h-1zM20 0h1v1h-1zM22 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM10 1h1v1h-1zM12 1h1v1h-1zM18 1h1v1h-1zM22 1h1v1h-1zM28 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM9 2h2v1h-2zM12 2h2v1h-2zM16 2h2v1h-2zM19 2h2v1h-2zM22 2h1v1h-1zM24 2h3v1h-3zM28 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h2v1h-2zM11 3h2v1h-2zM14 3h1v1h-1zM17 3h2v1h-2zM22 3h1v1h-1zM24 3h3v1h-3zM28 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM11 4h1v1h-1zM15 4h2v1h-2zM22 4h1v1h-1zM24 4h3v1h-3zM28 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h2v1h-2zM12 5h3v1h-3zM16 5h1v1h-1zM18 5h1v1h-1zM22 5h1v1h-1zM28 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h7v1h-7zM8 7h1v1h-1zM12 7h1v1h-1zM14 7h2v1h-2zM18 7h3v1h-3zM1 8h2v1h-2zM6 8h1v1h-1zM9 8h2v1h-2zM12 8h2v1h-2zM18 8h2v1h-2zM22 8h2v1h-2zM25 8h1v1h-1zM0 9h1v1h-1zM2 9h1v1h-1zM5 9h1v1h-1zM8 9h1v1h-1zM13 9h1v1h-1zM15 9h2v1h-2zM18 9h3v1h-3zM22 9h1v1h-1zM25 9h1v1h-1zM27 9h2v1h-2zM0 10h1v1h-1zM2 10h2v1h-2zM6 10h3v1h-3zM12 10h1v1h-1zM14 10h1v1h-1zM18 10h4v1h-4zM24 10h3v1h-3zM28 10h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM7 11h3v1h-3zM13 11h2v1h-2zM16 11h1v1h-1zM22 11h3v1h-3zM1 12h3v1h-3zM5 12h5v1h-5zM11 12h4v1h-4zM16 12h1v1h-1zM19 12h1v1h-1zM21 12h2v1h-2zM25 12h1v1h-1zM27 12h1v1h-1zM0 13h2v1h-2zM3 13h2v1h-2zM7 13h2v1h-2zM11 13h2v1h-2zM14 13h3v1h-3zM18 13h3v1h-3zM22 13h1v1h-1zM25 13h1v1h-1zM27 13h2v1h-2zM0 14h2v1h-2zM3 14h2v1h-2zM6 14h2v1h-2zM9 14h1v1h-1zM11 14h2v1h-2zM15 14h1v1h-1zM17 14h3v1h-3zM25 14h2v1h-2zM28 14h1v1h-1zM0 15h1v1h-1zM5 15h1v1h-1zM7 15h2v1h-2zM11 15h2v1h-2zM14 15h1v1h-1zM18 15h1v1h-1zM20 15h3v1h-3zM25 15h1v1h-1zM27 15h2v1h-2zM0 16h4v1h-4zM5 16h2v1h-2zM11 16h3v1h-3zM15 16h1v1h-1zM17 16h3v1h-3zM21 16h3v1h-3zM27 16h1v1h-1zM4 17h2v1h-2zM12 17h1v1h-1zM17 17h1v1h-1zM19 17h5v1h-5zM25 17h2v1h-2zM28 17h1v1h-1zM0 18h2v1h-2zM3 18h1v1h-1zM5 18h7v1h-7zM13 18h3v1h-3zM17 18h3v1h-3zM25 18h1v1h-1zM28 18h1v1h-1zM3 19h2v1h-2zM8 19h1v1h-1zM11 19h3v1h-3zM18 19h1v1h-1zM21 19h5v1h-5zM27 19h1v1h-1zM0 20h2v1h-2zM6 20h5v1h-5zM15 20h1v1h-1zM19 20h7v1h-7zM8 21h1v1h-1zM11 21h1v1h-1zM13 21h4v1h-4zM20 21h1v1h-1zM24 21h2v1h-2zM28 21h1v1h-1zM0 22h7v1h-7zM11 22h2v1h-2zM15 22h1v1h-1zM17 22h2v1h-2zM20 22h1v1h-1zM22 22h1v1h-1zM24 22h3v1h-3zM28 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM9 23h2v1h-2zM12 23h2v1h-2zM19 23h2v1h-2zM24 23h2v1h-2zM28 23h1v1h-1zM0 24h1v1h-1zM2 24h3v1h-3zM6 24h1v1h-1zM9 24h1v1h-1zM12 24h1v1h-1zM15 24h10v1h-10zM27 24h2v1h-2zM0 25h1v1h-1zM2 25h3v1h-3zM6 25h1v1h-1zM9 25h1v1h-1zM13 25h2v1h-2zM16 25h2v1h-2zM19 25h2v1h-2zM23 25h2v1h-2zM27 25h1v1h-1zM0 26h1v1h-1zM2 26h3v1h-3zM6 26h1v1h-1zM8 26h1v1h-1zM10 26h1v1h-1zM13 26h2v1h-2zM16 26h2v1h-2zM21 26h1v1h-1zM24 26h1v1h-1zM27 26h2v1h-2zM0 27h1v1h-1zM6 27h1v1h-1zM8 27h2v1h-2zM11 27h1v1h-1zM15 27h2v1h-2zM18 27h1v1h-1zM20 27h3v1h-3zM25 27h1v1h-1zM0 28h7v1h-7zM9 28h1v1h-1zM12 28h1v1h-1zM16 28h1v1h-1zM20 28h1v1h-1zM23 28h3v1h-3zM28 28h1v1h-1z'
const use = () => { useSyncExternalStore(sub, snap); return st }
const X = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
const Down = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>
const Share = () => <svg className="ga-si" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3M8 6.5L12 3l4 3.5M8 10H6v11h12V10h-2" /></svg>

// Phones: first thing on Home, scrolls away with the page
export function GetAppBar() {
  const { closed } = use()
  if (inApp || closed) return null
  return <aside className="ga ga-m" aria-label="Everymarkt app">
    <button type="button" className="ga-x" aria-label="Close" onClick={closeBar}><X /></button>
    <img src="/icon-192.png?v=4" width="42" height="42" alt="" decoding="async" />
    <div className="ga-t"><b>Everymarkt app</b><small>Free, opens in one tap</small></div>
    <button type="button" className="ga-b" onClick={getApp}>Download <span>now</span></button>
  </aside>
}
// Computers: a slim line above the menu. Also holds the sheet for every size.
export function GetApp() {
  const { closed, sheet } = use()
  useEffect(() => {
    if (!fromQr || inApp) return
    try { const u = new URL(location.href); if (u.searchParams.has('app')) { u.searchParams.delete('app'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); openSheet() } } catch { /* history blocked */ }
  }, [])
  if (inApp) return null
  return <>{!closed && <aside className="ga ga-d" aria-label="Everymarkt app">
    <p>Shop on your phone with the free <b>Everymarkt app</b></p>
    <button type="button" className="ga-b" onClick={openSheet}><Down />Download now</button>
    <button type="button" className="ga-x" aria-label="Close" onClick={closeBar}><X /></button>
  </aside>}{sheet && <Sheet />}</>
}
// footer link, so the app can still be found after the bar is closed
export const appLink = () => !inApp && ['Download the app', getApp]

const Steps = ({ list }) => <ol className="ga-s">{list.map((x, i) => <li key={i}><i aria-hidden="true">{i + 1}</i><span>{x}</span></li>)}</ol>
function Sheet() {
  const { offer } = use(), box = useRef(null)
  useEffect(() => {
    const back = document.activeElement, prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; box.current?.focus()
    const k = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return closeSheet() }
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll('button,a[href]')], a = f[0], z = f[f.length - 1]
      if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z?.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus() }
    }
    document.addEventListener('keydown', k, true)
    return () => { document.removeEventListener('keydown', k, true); document.body.style.overflow = prev; back?.focus?.({ preventScroll: true }) }
  }, [])
  let body
  if (os === 'pc') body = <>
    <div className="ga-qr"><svg viewBox="-3 -3 35 35" role="img" aria-label="QR code for everymarkt.com" shapeRendering="crispEdges"><path d={QR} fill="#16120f" /></svg></div>
    <p className="ga-c"><b>Scan with your phone camera</b><br />Works on Android and iPhone.</p>
    {offer && <button type="button" className="plc-btn lg-wide ga-alt" onClick={install}>Install on this computer</button>}
  </>
  else if (os === 'ios') body = <Steps list={[
    ...(inside ? [<>Open this page in <b>Safari</b>: tap <b>•••</b>, then <b>Open in browser</b></>] : []),
    <>Tap <b>Share</b> <Share /> in your browser. Can't see it? Tap <b>•••</b> first</>,
    <>Scroll down and tap <b>Add to Home Screen</b></>, <>Tap <b>Add</b></>]} />
  else if (PLAY_LIVE || offer) body = <button type="button" className="plc-btn lg-wide" onClick={getApp}>Download now</button>
  else if (inside) body = <><a className="plc-btn lg-wide" href={chromeLink()}>Open in Chrome</a><p className="ga-c">Then tap <b>Download now</b> there.</p></>
  else body = <Steps list={[<>Tap the <b>⋮</b> menu of your browser</>, <>Tap <b>Install app</b> or <b>Add to Home screen</b></>, <>Tap <b>Install</b> or <b>Add</b></>]} />
  return createPortal(<div className="plc plc-bg lg" onClick={e => { if (e.target === e.currentTarget) closeSheet() }}>
    <div className="plc-sheet ga-sh" role="dialog" aria-modal="true" aria-label="Get the Everymarkt app" ref={box} tabIndex={-1}>
      <div className="plc-bar"><b>Get the Everymarkt app</b><button type="button" className="plc-x" aria-label="Close" onClick={closeSheet}><X /></button></div>
      <div className="plc-body ga-bd">
        <div className="ga-h"><img src="/icon-192.png?v=4" width="60" height="60" alt="" /><div><b>Everymarkt</b><small>Free, and always on your home screen</small></div></div>
        {body}
      </div>
    </div></div>, document.body)
}
