// The "Delete my account" page: works in the app and on the web, for customers, sellers and riders.
import { useCallback, useEffect, useState } from 'react'
import { onAuthChange, restoreUser, signIn, signInWithGoogle, signOut } from '../api.js'
import { cancelDelete, deleteStatus, requestDelete } from './legalApi.js'

const CONTACT = 'everymarkt.shop@gmail.com'
const WHY = {
  orders: 'You have an order that is not delivered yet.', refund: 'You cancelled an order that was already paid. We may still need your number for the refund.', returns: 'You have a return that is not finished yet.',
  shop: 'You have a shop. We first finish its orders and pay out what we owe you.', rider: 'You are a rider. We first finish your jobs and settle the cash.',
}
const mailto = 'mailto:' + CONTACT + '?subject=' + encodeURIComponent('Delete my account') + '&body=' + encodeURIComponent('Please delete my Everymarkt account.\n\nEmail of my account:\nPhone number of my account:\n')

// Leaves nothing of this person on the device. Only "the welcome page was shown" stays.
const clean = () => {
  try { const keep = Object.keys(localStorage).filter(k => /wel/i.test(k) && !/sb-/.test(k)).map(k => [k, localStorage.getItem(k)]); localStorage.clear(); keep.forEach(([k, v]) => localStorage.setItem(k, v)) } catch { /* storage unavailable */ }
  try { sessionStorage.clear() } catch { /* storage unavailable */ }
}

function SignIn({ onIn }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const go = async e => { e.preventDefault(); if (busy) return; setBusy(true); setErr(''); try { onIn(await signIn(email, pw)) } catch (x) { setErr(x.message); setBusy(false) } }
  const google = async () => { setErr(''); try { sessionStorage.setItem('pk_del', String(Date.now())) } catch { /* storage unavailable */ } try { await signInWithGoogle(location.origin + '/delete-account') } catch (x) { setErr(x.message) } }
  return <section className="lg-card"><h2>Log in to delete your account</h2><p className="lg-mut">So nobody else can delete it.</p>
    <form className="lg-form" onSubmit={go}>
      <label className="lg-f"><span>Email</span><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
      <label className="lg-f"><span>Password</span><input type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} required /></label>
      {err && <p className="lg-err" role="alert">{err}</p>}
      <button className="plc-btn lg-wide" disabled={busy}>{busy ? 'Please wait…' : 'Log in'}</button>
      <button type="button" className="lg-btn2 lg-wide" onClick={google}>Continue with Google</button>
    </form>
    <p className="lg-mut">Cannot log in? <a href={mailto}>Email us</a> from the email address of your account. We delete it within 30 days.</p></section>
}

export default function DeleteAccount() {
  const [user, setUser] = useState(undefined), [st, setSt] = useState(null), [err, setErr] = useState(''), [ask, setAsk] = useState(false), [word, setWord] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false)
  const load = useCallback(async () => { setErr(''); setSt(null); try { setSt(await deleteStatus()) } catch (x) { setErr(x.message) } }, [])
  useEffect(() => {
    let on = true
    try { sessionStorage.removeItem('pk_del') } catch { /* storage unavailable */ }
    restoreUser().then(u => on && setUser(p => p || u || null), () => on && setUser(p => p || null))
    const off = onAuthChange(u => { if (on && u) setUser(u) })
    return () => { on = false; off() }
  }, [])
  const uid = user?.id
  useEffect(() => { if (uid) load() }, [uid, load])
  const finish = async () => { setDone(true); await signOut(); clean() }
  useEffect(() => { if (st?.status === 'done' && !done) finish() }, [st, done]) // deleted on another device

  const del = async e => {
    e.preventDefault(); if (busy || word.trim().toUpperCase() !== 'DELETE') return
    setBusy(true); setErr('')
    try { const r = await requestDelete(); if (r.status === 'done') await finish(); else { setAsk(false); await load() } } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  const keep = async () => { setBusy(true); try { await cancelDelete(); await load() } catch (x) { setErr(x.message) } setBusy(false) }
  const other = async () => { await signOut(); setUser(null); setSt(null) }

  if (done) return <article className="lg-one"><section className="lg-card lg-ok" role="status"><h1>Your account is deleted</h1><p>Your personal data is removed and you are logged out everywhere. Thank you for using Everymarkt.</p><a className="plc-btn" href="/">Go to the store</a></section></article>

  const reasons = st?.reasons || [], wait = st?.status === 'waiting'
  return <article className="lg-one">
    <header className="plc-head"><h1>Delete my account</h1><p>You can delete your Everymarkt account and your personal data here, at any time and for free.</p></header>
    {user === undefined ? <p className="lg-mut">Loading…</p> : !user ? <SignIn onIn={setUser} />
      : <section className="lg-card">
        <p className="lg-who">Logged in as <b>{user.email || user.name}</b><button type="button" className="plc-a" onClick={other}>Not you?</button></p>
        {!st && !err && <p className="lg-mut">Loading…</p>}
        {!st && err && <><p className="lg-err" role="alert">{err}</p><button type="button" className="lg-btn2" onClick={load}>Try again</button></>}
        {st?.admin && <p>This is an Everymarkt admin account. It cannot be deleted here.</p>}
        {st && !st.admin && wait && <><h2>We received your request</h2>{reasons.length > 0 && <><p>Before we can delete everything:</p><ul className="lg-why">{reasons.map(r => <li key={r}>{WHY[r] || r}</li>)}</ul></>}
          <p>You do not have to do anything else. We delete your account when this is finished, and within 30 days if nothing is still owed.{st.kind === 'seller' ? ' Your products are already off the store.' : ''}</p>
          {err && <p className="lg-err" role="alert">{err}</p>}
          <button type="button" className="lg-btn2" disabled={busy} onClick={keep}>I changed my mind, keep my account</button>
          {st.kind === 'seller' && <p className="lg-mut">If you keep your account, turn your products on again in the Seller Centre.</p>}</>}
        {st && !st.admin && !wait && <>{reasons.length > 0 && <div className="lg-note"><b>It will not happen at once:</b><ul className="lg-why">{reasons.map(r => <li key={r}>{WHY[r] || r}</li>)}</ul></div>}
          {!ask ? <button type="button" className="lg-del" onClick={() => setAsk(true)}>Delete my account</button>
            : <form className="lg-form" onSubmit={del}><label className="lg-f"><span>This cannot be undone. Type <b>DELETE</b> to confirm.</span><input value={word} onChange={e => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck="false" autoFocus /></label>
              {err && <p className="lg-err" role="alert">{err}</p>}
              <button className="lg-del lg-wide" disabled={busy || word.trim().toUpperCase() !== 'DELETE'}>{busy ? 'Deleting…' : reasons.length ? 'Ask to delete my account' : 'Delete my account for ever'}</button>
              <button type="button" className="lg-btn2 lg-wide" disabled={busy} onClick={() => { setAsk(false); setWord(''); setErr('') }}>Cancel</button></form>}</>}
      </section>}
    <section className="lg-sec"><h2>How it works</h2><ol><li>Log in on this page. In the app: <b>Profile</b>, then <b>Delete my account</b>.</li><li>Tap <b>Delete my account</b> and type DELETE.</li><li>If nothing is open, everything is deleted at once and you are logged out.</li></ol></section>
    <section className="lg-sec"><h2>What is deleted</h2><ul><li>Your name, email address, phone number, password and Google login.</li><li>Delivery addresses, map pins and notes, also on old orders.</li><li>Your wishlist, followed shops, notifications and product questions.</li><li>Sellers and riders: NID number and photo, shop details and pictures, address and last location. The shop closes.</li></ul></section>
    <section className="lg-sec"><h2>What we keep, and why</h2><ul><li>The order number, products, amounts, payment reference and dates of old orders, <b>without your name, phone number or address</b>. We need them for our accounts.</li><li>If an order, return, payout or rider cash is still open, we keep what we need until it is settled.</li></ul></section>
    <p className="plc-ver">More about your data: <a href="/privacy">Privacy Policy</a>. Need help? <a href={mailto}>{CONTACT}</a></p>
  </article>
}
