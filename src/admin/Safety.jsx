// Admin page "Reports": reported content, and people who asked to delete their account.
import { useCallback, useEffect, useState } from 'react'
import { adminCloseReport, adminFinishDeletion, adminSafety } from '../lib/legalApi.js'

// One shared copy: the number in the menu and the page show the same. Reading it also finishes every deletion that has nothing open.
let state = null, job = null
const subs = new Set()
const refresh = () => job || (job = adminSafety().then(r => { state = { ...r, err: '' } }, x => { state = { waiting: [], reports: [], done: 0, ...state, err: x.message } }).finally(() => { job = null; subs.forEach(f => f({})) }))
function useSafety() {
  const [, tick] = useState({})
  useEffect(() => { subs.add(tick); return () => { subs.delete(tick) } }, [])
  return state
}
export function SafetyCount() {
  const s = useSafety()
  useEffect(() => { refresh(); const t = setInterval(() => { if (!document.hidden && navigator.onLine !== false) refresh() }, 600000); return () => clearInterval(t) }, [])
  const n = s ? s.reports.length + s.waiting.length : 0
  return n > 0 ? <em>{n}</em> : null
}
const WHY = { orders: 'Open order', refund: 'Paid order was cancelled: refund the customer', returns: 'Open return', shop: 'Shop: finish the orders and pay the seller', rider: 'Rider: finish the jobs and settle the cash' }
const KIND = { customer: 'Customer', seller: 'Seller', rider: 'Rider' }
const day = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Safety({ say, reload }) {
  const s = useSafety(), [busy, setBusy] = useState('')
  useEffect(() => { refresh() }, [])
  const run = useCallback(async (key, fn, ok) => { setBusy(key); try { await fn(); say(ok); await refresh(); reload?.() } catch (x) { say(x.message) } setBusy('') }, [say, reload])
  if (!s) return <div className="ctr"><i className="spin" /></div>
  if (s.err && !s.reports.length && !s.waiting.length) return <section className="cd"><h2>Not ready yet</h2><p className="a-p mut">{/set up/.test(s.err) ? 'Run supabase-playstore-v14.sql in the Supabase SQL Editor, then refresh.' : s.err}</p><button className="bt g sm" style={{ marginTop: 12 }} onClick={refresh}>Try again</button></section>
  return <>
    <section className="cd"><div className="rh"><h2>Reported content</h2><button className="bt g sm" onClick={refresh}>Refresh</button></div>
      {!s.reports.length && <p className="a-p mut">Nothing reported. Google Play expects you to check reports quickly.</p>}
      {s.reports.map(r => <div key={r.id} style={{ padding: '14px 0', borderTop: '1px solid var(--edge)', display: 'grid', gap: 6 }}>
        <b style={{ overflowWrap: 'anywhere' }}>{r.snapshot}</b>
        <small className="mut">{r.kind === 'product' ? 'Product' : 'Question'} · {r.reason} · {day(r.created_at)}</small>
        {r.details && <p className="a-p" style={{ overflowWrap: 'anywhere' }}>“{r.details}”</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="bt d sm" disabled={!!busy} onClick={() => confirm(r.kind === 'product' ? 'Hide this product from the store?' : 'Delete this question and its answer?') && run('r' + r.id, () => adminCloseReport(r.id, true), r.kind === 'product' ? 'Product hidden' : 'Question deleted')}>{r.kind === 'product' ? 'Hide product' : 'Delete question'}</button>
          <button className="bt g sm" disabled={!!busy} onClick={() => run('r' + r.id, () => adminCloseReport(r.id, false), 'Report closed')}>It is fine, close</button></div></div>)}
    </section>
    <section className="cd" style={{ marginTop: 14 }}><h2>Account deletions</h2>
      <p className="a-p mut">Most accounts are deleted at once, without you. These people wait because something is still open. Settle it within 30 days.</p>
      {!s.waiting.length && <p className="a-p" style={{ marginTop: 8 }}>Nobody is waiting.</p>}
      {s.waiting.map(x => <div key={x.user_id} style={{ padding: '14px 0', borderTop: '1px solid var(--edge)', display: 'grid', gap: 6 }}>
        <b>{x.name}</b><small className="mut">{KIND[x.kind] || x.kind} · asked on {day(x.requested_at)}{x.phone ? ' · ' + x.phone : ''}</small>
        <ul style={{ margin: 0, paddingLeft: 18 }}>{x.reasons.map(k => <li key={k}>{WHY[k] || k}</li>)}</ul>
        {x.error && <p className="a-p er">{x.error}</p>}
        <div><button className="bt d sm" disabled={!!busy || x.reasons.includes('orders')} onClick={() => confirm(`Is everything settled with ${x.name}? Their personal data will be deleted. This cannot be undone.`) && run(x.user_id, () => adminFinishDeletion(x.user_id), 'Account deleted')}>{busy === x.user_id ? 'Deleting…' : 'All settled, delete account'}</button></div></div>)}
      {s.done > 0 && <p className="a-p mut" style={{ marginTop: 10 }}>{s.done} account{s.done === 1 ? '' : 's'} deleted so far.</p>}
    </section></>
}
