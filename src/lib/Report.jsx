// "Report" on products and public questions (a Google Play rule for apps that show what other people write).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { reportContent } from './legalApi.js'
import './legal.css'

const WHY = {
  product: ['Fake or copied product', 'Not allowed to be sold', 'Wrong or misleading information', 'Offensive or adult content', 'Something else'],
  question: ['Rude, hateful or bullying', 'Spam or advertising', 'Shares private information', 'Offensive or adult content', 'Something else'],
}
// What this person chose not to see any more. Kept on this device only.
const KEY = 'pk_hidden'
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { q: v?.q || [], who: v?.who || [] } } catch { return { q: [], who: [] } } }
const hide = (id, who) => { const v = read(); if (id) v.q = [String(id), ...v.q].slice(0, 300); if (who) v.who = [who, ...v.who.filter(x => x !== who)].slice(0, 100); try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* storage unavailable */ } }
export const visible = list => { const v = read(); return v.q.length || v.who.length ? list.filter(x => !v.q.includes(String(x.id)) && !(x.user_name && v.who.includes(x.user_name))) : list }

export function ReportLink({ kind, target, who, user, login, say, onHide, className = 'lg-rep', children = 'Report' }) {
  const [on, setOn] = useState(false)
  const open = () => { if (!user?.id || user.id === 'local') { if (login) login('report'); else say('Please log in to report this', 2600); return } setOn(true) }
  return <><button type="button" className={className} onClick={open}>{children}</button>{on && <ReportSheet {...{ kind, target, who, say, onHide }} onClose={() => setOn(false)} />}</>
}
function ReportSheet({ kind, target, who, say, onHide, onClose }) {
  const [why, setWhy] = useState(''), [txt, setTxt] = useState(''), [mute, setMute] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), box = useRef(null), close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const back = document.activeElement, prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; box.current?.focus()
    const k = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return close.current() }
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll('button:not([disabled]),input,textarea,a[href]')].filter(x => x.offsetParent), a = f[0], z = f[f.length - 1]
      if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z?.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus() }
    }
    document.addEventListener('keydown', k, true)
    return () => { document.removeEventListener('keydown', k, true); document.body.style.overflow = prev; back?.focus?.({ preventScroll: true }) }
  }, [])
  const send = async e => {
    e.preventDefault(); if (!why || busy) return
    setBusy(true); setErr('')
    try {
      await reportContent(kind, target, why, txt.trim())
      if (kind === 'question') { hide(target, mute ? who : ''); onHide?.() }
      say('Thank you. We will check it.', 2600); onClose()
    } catch (x) { setErr(x.message); setBusy(false) }
  }
  const title = kind === 'product' ? 'Report this product' : 'Report this question'
  return createPortal(<div className="plc plc-bg lg" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="plc-sheet" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
      <div className="plc-bar"><b>{title}</b><button type="button" className="plc-x" aria-label="Close" onClick={onClose}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div>
      <form className="plc-body lg-form" onSubmit={send}>
        <fieldset><legend>What is wrong?</legend>{WHY[kind].map(x => <label key={x} className="lg-opt"><input type="radio" name="why" checked={why === x} onChange={() => setWhy(x)} /><span>{x}</span></label>)}</fieldset>
        <label className="lg-f"><span>More details (optional)</span><textarea rows={3} maxLength={500} value={txt} onChange={e => setTxt(e.target.value)} /></label>
        {kind === 'question' && who && <label className="lg-opt"><input type="checkbox" checked={mute} onChange={e => setMute(e.target.checked)} /><span>Hide everything from {who} on this device</span></label>}
        {err && <p className="lg-err" role="alert">{err}</p>}
        <button className="plc-btn lg-wide" disabled={!why || busy}>{busy ? 'Sending…' : 'Send report'}</button>
        <p className="lg-mut">Only Everymarkt sees your report. See the <a href="/content-rules">content rules</a>.</p>
      </form>
    </div></div>, document.body)
}
