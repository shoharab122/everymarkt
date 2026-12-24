// Google login that shows everymarkt.com (and, after Google has verified the brand, "Everymarkt") instead of the database address.
// The customer goes to Google and comes back to everymarkt.com/google-login with a signed ID token. Supabase checks that token and logs in.
// Same Google key and same accounts as before. On any other address (localhost, previews) the older way is used.
export const GOOGLE_CLIENT = '815832591659-p2fa5nev9vhfatoit05gtsvc67jgvbct.apps.googleusercontent.com' // public by design, not a secret
export const BACK = '/google-login'
const KEY = 'pk_google'

const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('')
const sha = async t => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), b => b.toString(16).padStart(2, '0')).join('')

// true = on the way to Google; false = use the older way
export async function goGoogle(redirectTo) {
  if (!/^(www\.)?everymarkt\.com$/.test(location.hostname)) return false
  try {
    const nonce = rnd(), state = rnd(), to = redirectTo ? new URL(redirectTo, location.origin).pathname : '/'
    sessionStorage.setItem(KEY, JSON.stringify({ nonce, state, to })) // blocked storage: older way
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GOOGLE_CLIENT, redirect_uri: location.origin + BACK, response_type: 'id_token', scope: 'openid email profile', nonce: await sha(nonce), state }))
    return true
  } catch { return false }
}

// What Google sent back. Can be read once: the token is taken out of the address and the note is removed.
export function readGoogle() {
  const h = new URLSearchParams(location.hash.slice(1)); let s = null
  try { history.replaceState(null, '', BACK) } catch { /* history blocked */ }
  try { s = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY) } catch { /* storage unavailable */ }
  const to = /^\/(?!\/)/.test(s?.to || '') ? s.to : '/'
  if (!s?.state || h.get('state') !== s.state) return { to, bad: true } // not started here, or opened a second time
  return { to, token: h.get('id_token'), nonce: s.nonce, no: h.get('error') }
}
