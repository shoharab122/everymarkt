// everymarkt.com/google-login: the short stop between Google and the shop, Seller Centre or rider app.
import { useEffect, useState } from 'react'
import { readGoogle } from './googleLogin.js'
import './policies.css'
import './legal.css'

const back = readGoogle() // before anything else can read the address
async function finish() {
  if (back.no === 'access_denied') return // pressed Cancel at Google: simply go back
  if (back.bad || !back.token) throw new Error('This login took too long or was opened twice.')
  const { supabase } = await import('../api.js')
  if (!supabase) throw new Error('Google login is unavailable right now.')
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: back.token, nonce: back.nonce })
  if (error) throw new Error(/fetch|network|abort|load failed/i.test(error.message) ? 'No connection. Check your internet and try again.' : /ban/i.test(error.message) ? 'This account is blocked. Please contact Everymarkt.' : 'Google login did not work.')
  // back in the shop after logging in, not on the welcome page
  if (back.to === '/') try { localStorage.setItem('pk_welcome_seen', '1') } catch { /* storage unavailable */ }
}
const done = finish(); done.catch(() => {}) // shown on the page below
export default function GoogleBack() {
  const [err, setErr] = useState('')
  useEffect(() => { done.then(() => location.replace(back.to), e => setErr(e.message)) }, [])
  return <main className="plc lg" style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 14, padding: 24, textAlign: 'center', background: '#fff' }}>
    <img src="/icon-192.png?v=4" width="72" height="72" alt="Everymarkt" style={{ borderRadius: 18 }} />
    {err ? <><p role="alert" style={{ fontSize: 17, lineHeight: 1.5, maxWidth: 340 }}>{err}<br />Please try again.</p><a className="plc-btn" href={back.to}>Back to login</a></> : <p role="status" style={{ fontSize: 17 }}>Logging you in…</p>}
  </main>
}
