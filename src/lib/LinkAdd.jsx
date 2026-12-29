// "Add from a link": paste one or more picture links, and each becomes a photo of the product (Seller Centre and admin, one product)
import { useState } from 'react'
import './linkadd.css'
import { linksIn } from './links.js'
import { forgetSites, photoFromLink } from './photoLink.js'

// room: photos that still fit · onFile(file): what the form does with a chosen photo · onBusy(true / false)
export default function LinkAdd({ room = 1, onFile, onBusy }) {
  const [t, setT] = useState(null), [n, setN] = useState(0), [err, setErr] = useState('')
  if (room < 1 && !n) return null
  if (t === null) return <button type="button" className="lka-o" onClick={() => setT('')}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" /></svg>Add from a link</button>
  const go = async () => {
    const l = linksIn(t); if (n) return; if (!l.length) return setErr('Paste a link that starts with https://')
    const use = l.slice(0, room), bad = []; setErr(''); setN(use.length); onBusy?.(true); forgetSites()
    for (const u of use) { try { await onFile(await photoFromLink(u)) } catch (e) { bad.push([u, e?.message || 'This picture could not be fetched.']) } setN(k => k - 1) }
    onBusy?.(false); setN(0)
    setErr(bad.length ? bad[0][1] + ' You can save the photo and choose it here.' : l.length > use.length ? 'The first ones are added. There is no room for more.' : '')
    if (bad.length) setT(bad.map(b => b[0]).join(' ')); else setT(null)
  }
  return <div className="lka"><div><input type="text" inputMode="url" autoFocus autoComplete="off" aria-label="Picture link" placeholder="Paste a picture link: https://…" value={t} disabled={n > 0} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go() } if (e.key === 'Escape') { e.stopPropagation(); setT(null) } }} /><button type="button" className="p" disabled={n > 0 || !t.trim()} onClick={go}>{n ? 'Getting it…' : 'Get photo'}</button><button type="button" className="x" aria-label="Close" disabled={n > 0} onClick={() => { setT(null); setErr('') }}>×</button></div>{err && <p role="alert">{err}</p>}</div>
}
