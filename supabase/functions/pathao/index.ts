// =====================================================================
// Everymarkt · Edge Function "pathao"
// Sends approved orders to Pathao (pickup at the seller's shop) and listens to Pathao's updates.
//
// Supabase → Edge Functions → Deploy a new function → Via Editor → name it exactly: pathao → paste this file → Deploy.
//   Turn OFF "Verify JWT" in the function's details: Pathao cannot log in, it proves itself with the webhook secret.
//   Secrets (Edge Functions → Secrets): PATHAO_CLIENT_ID, PATHAO_CLIENT_SECRET, PATHAO_WEBHOOK_SECRET
//   Only if Pathao asks for them: PATHAO_USERNAME, PATHAO_PASSWORD (your merchant panel login)
// The keys live only there, never in the website code. The database part is supabase-approve-pathao-v12.sql.
// =====================================================================
type J = Record<string, any>

const env = (k: string) => (Deno.env.get(k) || '').trim()
const DB = env('SUPABASE_URL')
const dbKey = () => { try { const m = JSON.parse(env('SUPABASE_SECRET_KEYS')); const k = m.default || Object.values(m)[0]; if (k) return String(k) } catch { /* older project */ } return env('SUPABASE_SERVICE_ROLE_KEY') }
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const out = (b: J, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json', ...CORS, ...more } })
const line = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n).trim()

async function rpc(fn: string, args: J, user?: { auth: string; key: string }) {
  const k = user?.key || dbKey(), h: Record<string, string> = { 'Content-Type': 'application/json', apikey: k }
  if (user) h.Authorization = user.auth
  else if (k.startsWith('eyJ')) h.Authorization = 'Bearer ' + k
  const r = await fetch(`${DB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: h, body: JSON.stringify(args) }), t = await r.text()
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${t.slice(0, 200)}`)
  return t ? JSON.parse(t) : null
}

// ---------------- talking to Pathao ----------------
class Oops extends Error { constructor(public kind: 'wait' | 'failed' | 'unsure', m: string) { super(m) } }
const host = (live: boolean) => env('PATHAO_API_URL') || (live ? 'https://api-hermes.pathao.com' : 'https://courier-api-sandbox.pathao.com')
let mem: { t: string; f: string; until: number } | null = null

// Pathao explains a refusal in several shapes; this makes one readable line
const why = (b: J, st: number) => {
  const e = b?.errors && typeof b.errors === 'object' ? Object.values(b.errors).flat().filter(x => typeof x === 'string').join(' ') : ''
  return line(`${e || b?.message || b?.error_description || b?.error || 'no reason given'} (Pathao ${st})`, 300)
}
// Connection: close = always a new connection. On a reused one a dropped request is repeated silently, and a parcel would be booked twice
async function post(url: string, body: J | null, head: Record<string, string> = {}, ms = 15000) {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(ms), headers: { Accept: 'application/json', 'Content-Type': 'application/json', Connection: 'close', ...head }, ...(body ? { body: JSON.stringify(body) } : {}) })
  const b: J = await r.json().catch(() => ({}))
  return { ok: r.ok, st: r.status, b }
}
async function login(live: boolean, fresh = false) {
  const id = env('PATHAO_CLIENT_ID'), secret = env('PATHAO_CLIENT_SECRET'), user = env('PATHAO_USERNAME'), pass = env('PATHAO_PASSWORD'), base = host(live), f = base + '|' + id
  if (!id || !secret) throw new Oops('wait', 'The Pathao keys are missing. Add PATHAO_CLIENT_ID and PATHAO_CLIENT_SECRET in Supabase → Edge Functions → Secrets.')
  if (!fresh) {
    if (mem && mem.f === f && mem.until > Date.now()) return mem.t
    const c = await rpc('pathao_access', {}); if (c?.t && c.for === f) { mem = { t: c.t, f, until: Date.now() + 6e4 }; return c.t as string }
  }
  let last = 'no answer'
  const tries: [string, J][] = [['/aladdin/api/v1/external/login', { client_id: id, client_secret: secret }]]
  if (user && pass) tries.unshift(['/aladdin/api/v1/issue-token', { client_id: id, client_secret: secret, grant_type: 'password', username: user, password: pass }])
  for (const [p, b] of tries) {
    let r; try { r = await post(base + p, b) } catch { last = 'Pathao could not be reached'; continue }
    const t = r.b.access_token || r.b.data?.access_token, secs = Number(r.b.expires_in || r.b.data?.expires_in) || 3600
    if (r.ok && t) { mem = { t, f, until: Date.now() + Math.min(secs, 600) * 500 }; await rpc('pathao_access', { p_token: t, p_for: f, p_secs: secs }); return t as string }
    last = why(r.b, r.st)
  }
  throw new Oops('wait', `Pathao did not accept the login: ${last}${user ? '' : '. If the Client ID and Secret are right, also add PATHAO_USERNAME and PATHAO_PASSWORD.'}`)
}
async function call(live: boolean, path: string, body: J | null = null) {
  const go = async (fresh: boolean) => post(host(live) + '/aladdin/api/v1' + path, body, { Authorization: 'Bearer ' + await login(live, fresh) })
  let r = await go(false); if (r.st === 401) r = await go(true)
  return r
}
const list = (b: J): J[] => Array.isArray(b?.data?.data) ? b.data.data : Array.isArray(b?.data) ? b.data : []
async function read(live: boolean, path: string) { let r; try { r = await call(live, path) } catch (e) { if (e instanceof Oops) throw e; throw new Oops('wait', 'Pathao could not be reached. Try again in a minute.') } if (!r.ok) throw new Oops('wait', why(r.b, r.st)); return r.b }
async function stores(live: boolean) {
  const all: J[] = []
  for (let p = 1; p <= 15; p++) { const b = await read(live, '/stores?page=' + p); all.push(...list(b)); if (p >= (Number(b?.data?.last_page) || 1)) break }
  return all.map(s => ({ id: s.store_id, name: s.store_name, address: s.store_address, active: !!Number(s.is_active ?? 1) }))
}

// ---------------- one parcel ----------------
// Bangla digits, +88, spaces and dashes are all fine: Pathao wants 01XXXXXXXXX
const phone = (v: unknown) => { const d = String(v ?? '').replace(/[০-৯]/g, c => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).replace(/\D/g, '').replace(/^(00)?88(?=0)/, ''); return /^01\d{9}$/.test(d) ? d : /^1\d{9}$/.test(d) ? '0' + d : '' }
function parcel(r: J) {
  const j = r.job, a = r.to || {}, ph = phone(a.phone), name = line(a.name, 100), bad = (m: string) => { throw new Oops('failed', m) }
  if (!ph) bad(`The customer's phone number "${line(a.phone, 20)}" is not a Bangladeshi mobile number. Call or message the customer, then book by hand.`)
  let addr = line(a.address, 220)
  // Pathao finds the area from the text, so the district must be in it
  if (r.district && !addr.toLowerCase().includes(String(r.district).toLowerCase().slice(0, 5))) addr = line(addr.slice(0, 218 - r.district.length) + ', ' + r.district, 220)
  if (line(a.address, 220).length < 5 || addr.length < 10) bad('The customer address is too short for Pathao. Ask the customer for the full address, then book by hand.')
  const say = [j.note || r.note, a.note && 'Customer: ' + a.note, r.parts > 1 && `This order has ${r.parts} parcels`].filter(Boolean).join('. ')
  return {
    store_id: Number(r.store), merchant_order_id: line(r.parts > 1 ? `${j.order_no}-${r.part}` : j.order_no, 60),
    recipient_name: name.length >= 3 ? name : 'Customer ' + name, recipient_phone: ph, recipient_address: addr, delivery_type: 48, item_type: 2,
    special_instruction: line(say, 250), item_quantity: Math.max(1, Number(j.qty) || 1), item_weight: Number(r.weight) || 0.5, amount_to_collect: Math.max(0, Math.round(Number(j.cod) || 0)), item_description: line(j.items, 250),
  }
}
async function send(live: boolean, r: J) {
  const id = r.job.id, done = (x: string, i: J) => rpc('pathao_result', { p_id: id, p_result: x, p_info: i })
  try {
    if (!r.store) return await done('needs_store', { why: r.job.shop_id ? `Choose the Pathao pickup point of ${r.shop?.name || 'this seller'} first.` : 'Choose the Pathao pickup point for your own products first.' })
    const p = parcel(r); await login(live) // login problems happen before anything is sent, so they are safe to repeat
    let a; try { a = await call(live, '/orders', p) } catch (e) { if (e instanceof Oops) throw e; throw new Oops('unsure', 'Pathao gave no answer. Look in the Pathao panel first: is this parcel there?') }
    const cid = a.b?.data?.consignment_id
    if (a.ok && cid) {
      const ok = () => done('booked', { cid: String(cid), fee: Number(a.b.data.delivery_fee) || null })
      try { return await ok() } catch { try { return await ok() } catch { throw new Oops('unsure', `Pathao has this parcel as ${cid}, but it could not be saved here. Type this consignment ID in.`) } }
    }
    if (a.st === 429) throw new Oops('wait', 'Pathao is busy. It is sent again by itself.')
    if (a.st === 401 || a.st === 403) throw new Oops('failed', why(a.b, a.st))
    if (a.ok || a.st >= 500) throw new Oops('unsure', why(a.b, a.st) + '. Look in the Pathao panel first: is this parcel there?')
    throw new Oops('failed', why(a.b, a.st))
  } catch (e) { await done(e instanceof Oops ? e.kind : 'unsure', { why: (e as Error).message }) }
}
async function run(token: string) {
  const c = await rpc('pathao_claim', { p_token: token, p_max: 5 })
  if (!c?.ok) return out({ ok: false }, 401)
  for (const r of c.rows || []) await send(c.live, r)
  let seen = 0 // parcels without news for 2 hours: ask Pathao, in case an update got lost
  for (const x of c.check || []) { try { const b = await read(c.live, `/orders/${encodeURIComponent(x.id)}/info`); await rpc('pathao_event', { p_cid: x.id, p_status: b?.data?.order_status_slug || b?.data?.order_status || '' }); seen++ } catch (e) { console.error(x.id, (e as Error).message); break } }
  return out({ ok: true, sent: (c.rows || []).length, checked: seen })
}

// ---------------- updates from Pathao (webhook) ----------------
const same = (a: string, b: string) => { const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b); let d = x.length ^ y.length; for (let i = 0; i < x.length; i++) d |= x[i] ^ (y[i % (y.length || 1)] ?? 0); return d === 0 }
async function hook(sig: string, b: J) {
  const secret = env('PATHAO_WEBHOOK_SECRET'), head = { 'X-Pathao-Merchant-Webhook-Integration-Secret': env('PATHAO_WEBHOOK_REPLY') || 'f3992ecc-59da-4cbe-a049-a13da2018d51' } // Pathao checks that this value comes back
  if (b.event === 'webhook_integration') return out({ ok: true }, 202, head)
  if (!secret || !same(sig, secret)) return out({ ok: false }, 401)
  if (b.consignment_id) await rpc('pathao_event', { p_cid: String(b.consignment_id), p_status: String(b.event || b.order_status || b.order_status_slug || ''), p_hook: true })
  return out({ ok: true }, 202, head)
}

// ---------------- buttons in your admin ----------------
async function admin(req: Request, b: J) {
  const auth = req.headers.get('authorization') || '', key = req.headers.get('apikey') || env('SUPABASE_ANON_KEY')
  let me: J; try { me = await rpc('pathao_admin', { p_url: DB }, { auth, key }) } catch (e) { return out({ ok: false, error: /Only admins|JWT|401|403|permission/i.test((e as Error).message) ? 'Log in as admin first.' : 'Run supabase-approve-pathao-v12.sql first.' }) }
  const live = me.config.live !== false, id = Number(b.id) || 0
  try {
    if (b.do === 'test') { await login(live, true); const s = await stores(live); return out({ ok: true, stores: s, hook: !!env('PATHAO_WEBHOOK_SECRET') }) }
    if (b.do === 'stores') return out({ ok: true, stores: await stores(live) })
    if (b.do === 'cities') return out({ ok: true, list: list(await read(live, '/city-list')).map(x => ({ id: x.city_id, name: x.city_name })) })
    if (b.do === 'zones') return out({ ok: true, list: list(await read(live, `/cities/${id}/zone-list`)).map(x => ({ id: x.zone_id, name: x.zone_name })) })
    if (b.do === 'areas') return out({ ok: true, list: list(await read(live, `/zones/${id}/area-list`)).map(x => ({ id: x.area_id, name: x.area_name })) })
    if (b.do === 'make_store') {
      const s = b.store || {}, ph = phone(s.phone), name = line(s.name, 50), address = line(s.address, 120)
      if (name.length < 3) throw new Oops('failed', 'The shop name needs at least 3 letters.')
      if (!ph) throw new Oops('failed', "The seller's phone number must look like 01XXXXXXXXX.")
      if (address.length < 15) throw new Oops('failed', 'Write the full pickup address (at least 15 letters).')
      if (!(Number(s.city) && Number(s.zone) && Number(s.area))) throw new Oops('failed', 'Choose the city, zone and area.')
      const had = (await stores(live)).filter(x => line(x.name, 50).toLowerCase() === name.toLowerCase())
      if (had.length) return out({ ok: true, stores: await stores(live), store: had[0], existed: true })
      const r = await call(live, '/stores', { name, contact_name: line(s.contact || name, 50), contact_number: ph, address, city_id: Number(s.city), zone_id: Number(s.zone), area_id: Number(s.area) })
      if (!r.ok) throw new Oops('failed', why(r.b, r.st))
      const all = await stores(live), mine = all.find(x => line(x.name, 50).toLowerCase() === name.toLowerCase())
      return out({ ok: true, stores: all, store: mine || null, note: line(r.b.message, 200) })
    }
    if (b.do === 'check') { const cid = line(b.cid, 40), r = await read(live, `/orders/${encodeURIComponent(cid)}/info`), s = r?.data?.order_status_slug || r?.data?.order_status || ''; await rpc('pathao_event', { p_cid: cid, p_status: s }); return out({ ok: true, status: s }) }
    return out({ ok: false, error: 'Unknown request' })
  } catch (e) { return out({ ok: false, error: e instanceof Oops ? e.message : 'Pathao could not be reached. Try again in a minute.' }) }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return out({ ok: true, message: 'The Pathao function is running.' })
  const b: J = await req.json().catch(() => ({}))
  try {
    const job = req.headers.get('x-pathao-job'); if (job) return await run(job)
    const sig = req.headers.get('x-pathao-signature'); if (sig !== null || b.event) return await hook(sig || '', b)
    return await admin(req, b)
  } catch (e) { console.error(e); return out({ ok: false, error: 'Something went wrong. Try again in a minute.' }, 500) }
})