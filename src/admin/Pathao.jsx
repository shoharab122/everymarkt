import { useEffect, useMemo, useState } from 'react'
import { HUB, COURIERS, havKm, okLL, modeOf, orderKm, kmTxt, trackUrl } from '../lib/zone.js'
import { usePathao, loadPathao, pathaoSoon, pathaoRpc, pathaoAsk, needsYou, useAct } from './pathaoStore.js'
import './pathao.css'

const taka = n => '৳' + Math.round(+n || 0).toLocaleString()
const ago = d => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 6e4)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : Math.floor(m / 1440) + ' days ago' }
const words = s => { const t = String(s || '').replace(/-/g, ' '); return t ? t[0].toUpperCase() + t.slice(1) : '' }
const ST = { ready: ['Waiting for you to send', 's0'], hold: ['Waiting for the payment check', 's0'], queued: ['Sending', 's1'], sending: ['Sending', 's1'], needs_store: ['Choose the pickup point', 'bad'], unsure: ['Check the Pathao panel', 'bad'], failed: ['Not sent', 'bad'], cancelled: ['Cancelled', 'bad'] }
const PANEL = 'https://merchant.pathao.com/'
const PST = { pending: 'Booked, pickup soon', 'pickup-requested': 'Pickup requested', 'assigned-for-pickup': 'Rider on the way to the seller', picked: 'Collected from the seller', 'at-sorting-hub': 'At Pathao’s sorting centre', 'in-transit': 'On the way', 'received-at-last-mile-hub': 'Near the customer', 'assigned-for-delivery': 'Out for delivery', delivered: 'Delivered', returned: 'Returned', 'delivery-failed': 'Delivery failed' }
const NoSql = () => <p className="a-p wn">Approval and Pathao are not switched on yet. Run <b>supabase-approve-pathao-v12.sql</b> in the Supabase SQL editor, then press Refresh.</p>

// Which seller sells what in this order ('' = Everymarkt's own products)
const useParts = (o, shops, products) => useMemo(() => {
  const pm = new Map(products.map(p => [String(p.id), p.shop_id])), m = new Map()
  ;(o.items || []).forEach(i => { const k = String(i.shop_id || pm.get(String(i.id)) || ''); m.set(k, [...(m.get(k) || []), i]) })
  return [...m.keys()].map(k => ({ id: k, shop: shops.find(s => String(s.id) === k) }))
}, [o.items, shops, products])

// ---------------- A new order: nothing happens until you approve it ----------------
export function ApproveCard({ o, shops = [], products = [], busy, onApprove }) {
  const d = usePathao(), parts = useParts(o, shops, products), courier = modeOf(o) === 'courier', km = orderKm(o)
  const names = parts.map(p => p.shop?.name || (p.id ? 'the seller' : 'Everymarkt')), who = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0] || 'the seller'
  const far = !courier ? parts.filter(p => okLL(p.shop?.lat, p.shop?.lng) && havKm(HUB.lat, HUB.lng, +p.shop.lat, +p.shop.lng) > 15) : []
  const noStore = courier && d.ready && !d.err ? parts.filter(p => p.id ? !d.stores.some(s => String(s.shop_id) === p.id && s.store_id) : !d.config?.own_store) : []
  return <section className="cd pt-ap">
    <h3>Waiting for your approval</h3>
    <p className="a-p">Only you can see this order. After you approve it:</p>
    <ol>
      <li><b>{who}</b> {names.length > 1 ? 'see' : 'sees'} what to pack and the customer’s district. No name, phone number or address.</li>
      {courier ? <li><b>Pathao</b> {d.config && !d.config.auto_send ? 'gets the parcel when you press Send to Pathao' : 'gets the full address by itself'} and collects from {names.length > 1 ? 'each shop' : 'the shop'}.</li>
        : <li>An <b>Everymarkt rider</b> gets the full address and collects from {names.length > 1 ? 'each shop' : 'the shop'}.</li>}
    </ol>
    <p className="a-p mut">{km == null ? 'The customer did not pin a location. Check the address, then choose rider or courier below.' : `The customer is ${kmTxt(km)} from ${HUB.name}, so this order goes by ${courier ? 'Pathao' : 'Everymarkt rider'}. You can change that below.`}</p>
    {far.map(p => <p className="a-p wn" key={p.id}>{p.shop.name} is {kmTxt(havKm(HUB.lat, HUB.lng, +p.shop.lat, +p.shop.lng))} from {HUB.name}. That is far for a rider: choose “Send by courier” below.</p>)}
    {noStore.length > 0 && <p className="a-p wn">First time with {noStore.map(p => p.shop?.name || 'your own products').join(', ')}: after approving, choose the Pathao pickup point once. Pathao remembers it.</p>}
    {o.payment_status === 'verifying' && <p className="a-p wn">The bKash payment is not checked yet. {courier ? 'The parcel goes to Pathao after you verify it.' : 'Verify it below first.'}</p>}
    {d.err === 'sql' && <NoSql />}
    <button className="bt" disabled={busy} onClick={onApprove}>{busy ? 'Approving…' : 'Approve order'}</button>
  </section>
}

// ---------------- The pickup point of one seller (chosen once) ----------------
let storeCache = null
export function StorePicker({ shop, say, onDone, onClose }) {
  const [list, setList] = useState(storeCache), [err, setErr] = useState(''), [sel, setSel] = useState(''), [mk, setMk] = useState(false), [on, act] = useAct(say)
  const name = shop?.name || 'Everymarkt', low = s => String(s || '').trim().toLowerCase()
  const show = l => { storeCache = l; setList(l); const g = l.filter(s => low(s.name) === low(name)); setSel(x => x || (g.length === 1 ? String(g[0].id) : '')) }
  const get = () => { setErr(''); pathaoAsk({ do: 'stores' }).then(r => show(r.stores), e => setErr(e.message)) }
  useEffect(() => { if (storeCache) show(storeCache); else get() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = list?.find(s => String(s.id) === sel)
  const use = () => act('use', async () => { const n = await pathaoRpc('pathao_set_store', { p_shop: String(shop?.id || ''), p_store: +sel, p_name: cur?.name || null }); say(n ? 'Saved. The parcel is on its way to Pathao.' : 'Pickup point saved'); pathaoSoon(); onDone?.() })
  if (mk) return <StoreMaker shop={shop} say={say} onBack={() => setMk(false)} onMade={r => { show(r.stores); if (r.store) setSel(String(r.store.id)); setMk(false); say(r.existed ? 'Pathao already has a pickup point with this name. Check its address.' : r.note || 'Pickup point created') }} />
  return <div className="pt-sp">
    <b>Where does Pathao collect parcels of {name}?</b>
    {shop && <small>Shop address: {[shop.address, shop.city].filter(Boolean).join(', ') || 'not filled in'}</small>}
    {err ? <p className="a-p er">{err} <button className="lk" onClick={get}>Try again</button></p> : !list ? <p className="a-p mut">Loading your Pathao pickup points…</p>
      : <><select className="in" aria-label={'Pathao pickup point for ' + name} value={sel} onChange={e => setSel(e.target.value)}><option value="">Choose a Pathao pickup point</option>{list.map(s => <option key={s.id} value={s.id}>{s.name}{s.active ? '' : ' (waiting for Pathao)'}</option>)}</select>
        {cur && <p className="a-p pt-ad">Pathao goes to: <b>{cur.address}</b>{!cur.active && <><br />Pathao has not approved this pickup point yet. That usually takes about an hour.</>}</p>}</>}
    <div className="acts"><button className="bt sm" disabled={!cur || !!on} onClick={use}>{on ? 'Saving…' : 'Use this pickup point'}</button><button className="bt g sm" disabled={!list} onClick={() => setMk(true)}>Create a new one</button>{onClose && <button className="bt g sm" onClick={onClose}>Close</button>}</div>
  </div>
}
function StoreMaker({ shop, say, onBack, onMade }) {
  const [f, setF] = useState({ name: shop?.name || 'Everymarkt', phone: shop?.phone || '', address: [shop?.address, shop?.city].filter(Boolean).join(', '), city: '', zone: '', area: '' }), [L, setL] = useState({ cities: null, zones: null, areas: null }), [on, act] = useAct(say)
  const load = (k, body) => act('l' + k, async () => { const r = await pathaoAsk(body); setL(x => ({ ...x, [k]: r.list })); return r.list })
  useEffect(() => { load('cities', { do: 'cities' }).then(l => { const c = /chatt|chitt/i.test(shop?.city || 'chattogram') && l?.find(x => /chitt|chatt/i.test(x.name)); if (c) city(String(c.id)) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const city = v => { setF(x => ({ ...x, city: v, zone: '', area: '' })); setL(x => ({ ...x, zones: null, areas: null })); if (v) load('zones', { do: 'zones', id: v }) }
  const zone = v => { setF(x => ({ ...x, zone: v, area: '' })); setL(x => ({ ...x, areas: null })); if (v) load('areas', { do: 'areas', id: v }) }
  const set = k => e => { const v = e.target.value; setF(x => ({ ...x, [k]: v })) }
  const S = (label, k, l, fn, off) => <label><span>{label}</span><select className="in" value={f[k]} disabled={off || !l} onChange={e => fn(e.target.value)}><option value="">{off ? 'First choose the one above' : l ? 'Choose' : 'Loading…'}</option>{(l || []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
  return <div className="pt-sp"><b>New Pathao pickup point</b><small>Pathao’s rider goes to this address and calls this number.</small>
    <div className="pt-g">
      <label><span>Name</span><input className="in" maxLength={50} value={f.name} onChange={set('name')} /></label>
      <label><span>Seller’s phone</span><input className="in" type="tel" inputMode="tel" maxLength={20} value={f.phone} onChange={set('phone')} /></label>
      <label className="w"><span>Full pickup address</span><input className="in" maxLength={120} value={f.address} onChange={set('address')} /></label>
      {S('City', 'city', L.cities, city)}{S('Zone', 'zone', L.zones, zone, !f.city)}{S('Area', 'area', L.areas, v => setF(x => ({ ...x, area: v })), !f.zone)}
    </div>
    <div className="acts"><button className="bt sm" disabled={!!on || !f.area} onClick={() => act('mk', async () => onMade(await pathaoAsk({ do: 'make_store', store: f })))}>{on === 'mk' ? 'Creating…' : 'Create pickup point'}</button><button className="bt g sm" onClick={onBack}>Back</button></div>
  </div>
}

// ---------------- One parcel ----------------
function Job({ j, o, shop, say, reload }) {
  const [on, act] = useAct(say), [cid, setCid] = useState(''), [cash, setCash] = useState(null), [pick, setPick] = useState(false)
  const booked = j.status === 'booked', [lb, cls] = booked ? [PST[j.pathao_status] || words(j.pathao_status) || 'Booked', j.pathao_status === 'delivered' ? 's3' : j.alert ? 'bad' : 's1'] : ST[j.status] || ST.failed
  const go = (key, action, p, ok) => act(key, async () => { await pathaoRpc('pathao_do', { p_id: j.id, p_action: action, p: p || {} }); say(ok); pathaoSoon(); reload?.() })
  const send = () => { if (j.status === 'unsure' && !confirm('Did you look in the Pathao panel, and is this parcel NOT there? Sending it twice means two pickups and two bills.')) return; go('send', 'send', cash === null ? {} : { cod: Math.max(0, Math.round(+cash || 0)) }, 'Sending to Pathao') }
  const can = ['ready', 'failed', 'unsure', 'cancelled'].includes(j.status) && o && (o.status === 1 || o.status === 2), paidLate = booked && j.cod > 0 && o?.payment_status === 'paid' && j.pathao_status !== 'delivered'
  return <article className={'cd pt-j' + (needsYou(j) ? ' pt-todo' : '')}>
    <header><span className="g1"><b>{o ? shop?.name || (j.shop_id ? 'Seller' : 'Everymarkt’s own products') : '#' + j.order_no}</b><small>{j.items}</small></span><span className={'pl ' + cls}>{lb}</span></header>
    <dl><div><dt>Pathao collects</dt><dd>{j.cod ? taka(j.cod) + ' cash' : 'No cash, already paid'}</dd></div>{j.consignment_id && <div><dt>Consignment ID</dt><dd>{j.consignment_id}</dd></div>}{j.fee > 0 && <div><dt>Pathao’s price</dt><dd>{taka(j.fee)}</dd></div>}</dl>
    {j.error && !booked && j.status !== 'needs_store' && <p className="a-p er">{j.error}</p>}
    {j.alert && <p className="a-p wn">{j.alert}</p>}
    {paidLate && <p className="a-p er">The customer paid after this parcel was booked. Change the cash to ৳0 in the Pathao panel, or the customer pays twice.</p>}
    {(j.status === 'needs_store' || pick) && <StorePicker shop={j.shop_id ? shop || { id: j.shop_id, name: 'this seller' } : null} say={say} onDone={() => setPick(false)} onClose={pick ? () => setPick(false) : null} />}
    {can && <div className="pt-r"><label><span>Cash to collect</span><input className="in" inputMode="numeric" value={cash ?? j.cod} onChange={e => setCash(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label><button className="bt sm" disabled={!!on} onClick={send}>{on === 'send' ? 'Sending…' : j.status === 'ready' ? 'Send to Pathao' : 'Send again'}</button></div>}
    {['unsure', 'failed'].includes(j.status) && <div className="pt-r"><label><span>Already in Pathao? Type its consignment ID</span><input className="in" maxLength={40} value={cid} onChange={e => setCid(e.target.value)} /></label><button className="bt g sm" disabled={!!on || cid.trim().length < 5} onClick={() => go('link', 'link', { cid }, 'Consignment ID saved')}>Save ID</button></div>}
    <div className="acts">
      {booked && <a className="bt g sm" href={trackUrl(COURIERS[0].url, j.consignment_id, o?.address?.phone)} target="_blank" rel="noopener noreferrer">Track</a>}
      {booked && <button className="bt g sm" disabled={!!on} onClick={() => act('chk', async () => { const r = await pathaoAsk({ do: 'check', cid: j.consignment_id }); await loadPathao(); say('Pathao: ' + (words(r.status) || 'no news yet')); reload?.() })}>{on === 'chk' ? 'Asking Pathao…' : 'Check status'}</button>}
      {['unsure', 'failed'].includes(j.status) && <a className="bt g sm" href={PANEL} target="_blank" rel="noopener noreferrer">Open Pathao panel</a>}
      {j.status === 'failed' && !pick && <button className="bt g sm" onClick={() => setPick(true)}>Change pickup point</button>}
      {j.alert && booked && <button className="bt g sm" disabled={!!on} onClick={() => go('seen', 'seen', {}, 'Done')}>I have handled this</button>}
      {!['cancelled', 'sending'].includes(j.status) && !['delivered', 'returned'].includes(j.pathao_status) && <button className="bt d sm" disabled={!!on} onClick={() => { if (!confirm(booked ? `Stop using Pathao for this parcel?\n\nAlso cancel ${j.consignment_id} in the Pathao panel, or their rider still comes.` : 'Do not send this parcel to Pathao?')) return; go('cancel', 'cancel', {}, booked ? 'Cancelled here. Now cancel it in the Pathao panel too.' : 'Cancelled') }}>Cancel</button>}
    </div>
  </article>
}

// Inside the order window, for orders that go by courier
export function PathaoOrder({ o, shops = [], say, reload }) {
  const d = usePathao(), [on, act] = useAct(say), st = o.status || 0, jobs = d.jobs.filter(j => String(j.order_id) === String(o.id))
  if (!d.ready || st === 0 || (st === 4 && !jobs.length)) return null
  if (d.err === 'sql') return <NoSql />
  return <div className="pt-o"><h4>Pathao</h4>
    {!d.config?.fn_url && <p className="a-p wn">Pathao is not connected yet. Open <b>Pathao</b> in the menu and press Test connection.</p>}
    {jobs.map(j => <Job key={j.id} j={j} o={o} shop={shops.find(s => String(s.id) === j.shop_id)} say={say} reload={reload} />)}
    {!jobs.length && (st === 1 || st === 2) && <div className="cd pt-j"><p className="a-p">{o.courier_tracking ? 'You booked this order by hand.' : 'This order is not with Pathao yet.'}</p>{!o.courier_tracking && <button className="bt sm" disabled={!!on} onClick={() => act('s', async () => { await pathaoRpc('pathao_send_order', { p_order: String(o.id) }); say('Sending to Pathao'); pathaoSoon() })}>{on ? 'Sending…' : 'Send to Pathao'}</button>}</div>}
  </div>
}

// ---------------- The Pathao page ----------------
export function PathaoPage({ d: { orders = [], shops = [] }, say, reload }) {
  const d = usePathao(), c = d.config, [on, act] = useAct(say), [t, setT] = useState(null), [pick, setPick] = useState(null), [f, setF] = useState(null), [q, setQ] = useState('')
  useEffect(() => { loadPathao() }, [])
  const om = useMemo(() => new Map(orders.map(o => [String(o.id), o])), [orders]), todo = d.jobs.filter(needsYou), going = d.jobs.filter(j => !needsYou(j) && !['cancelled'].includes(j.status) && !['delivered', 'returned', 'paid-return'].includes(j.pathao_status))
  if (!d.ready) return <div className="ctr"><i className="spin" /></div>
  if (d.err === 'sql') return <div className="pg"><section className="cd"><h2>Pathao</h2><NoSql /></section></div>
  if (!c) return <div className="pg"><section className="cd"><h2>Pathao</h2><p className="a-p">Could not load. Check your internet. <button className="lk" onClick={loadPathao}>Try again</button></p></section></div>
  const hook = (c.fn_url || '') + '/functions/v1/pathao', copy = (v, m) => navigator.clipboard?.writeText(v).then(() => say(m + ' copied'), () => say('Could not copy'))
  const test = () => act('test', async () => { try { const r = await pathaoAsk({ do: 'test' }); storeCache = r.stores; setT({ ok: true, n: r.stores.length, hook: r.hook }); await loadPathao() } catch (e) { setT({ ok: false, m: e.message }) } })
  const save = (p, m) => act('save', async () => { await pathaoRpc('pathao_settings', { p }); say(m) })
  const Sw = (k, title, text, onTxt, offTxt) => <label className="pt-sw"><input type="checkbox" role="switch" checked={!!c[k]} disabled={!!on} onChange={e => save({ [k]: e.target.checked }, e.target.checked ? onTxt : offTxt)} /><i aria-hidden="true" /><span><b>{title}</b><small>{text}</small></span></label>
  const sellers = shops.filter(s => s.status === 'approved' && (!q || `${s.name} ${s.city}`.toLowerCase().includes(q.toLowerCase()))), sm = new Map(d.stores.map(s => [String(s.shop_id), s])), v = f || { note: c.note || '', weight: c.weight }
  const row = j => { const o = om.get(String(j.order_id)); return <div className="pt-jw" key={j.id}><b className="pt-no">Order #{j.order_no}</b><Job j={j} o={o} shop={shops.find(s => String(s.id) === j.shop_id)} say={say} reload={reload} /></div> }
  return <div className="pg pt-pg">
    <section className={'cd pt-con' + (t ? (t.ok ? ' ok' : ' er') : '')}>
      <div className="g1"><h2>{t ? (t.ok ? 'Pathao is connected' : 'Pathao is not connected') : c.last_ok ? 'Pathao is connected' : 'Connect Pathao'}</h2>
        <p className="a-p">{t ? (t.ok ? `Login works. You have ${t.n} pickup point${t.n === 1 ? '' : 's'} in Pathao.` : t.m) : c.last_ok ? 'Last parcel sent ' + ago(c.last_ok) + '.' : 'Press the button. It checks your keys and loads your pickup points.'}</p>
        {t?.ok && !t.hook && <p className="a-p wn">PATHAO_WEBHOOK_SECRET is missing in Supabase, so Pathao’s updates arrive with up to 2 hours delay.</p>}
        {!t && c.last_error && <p className="a-p er">Last problem: {c.last_error}</p>}</div>
      <button className="bt" disabled={!!on} onClick={test}>{on === 'test' ? 'Testing…' : 'Test connection'}</button>
    </section>
    {todo.length > 0 && <section><h2>Needs you</h2><div className="pt-l">{todo.slice(0, 40).map(row)}</div></section>}
    <section className="cd"><h2>How it works</h2>
      {Sw('auto_send', 'Send to Pathao when I approve', 'Off: you press Send to Pathao in each order.', 'Approved courier orders go to Pathao by themselves', 'You send each parcel yourself now')}
      {Sw('auto_status', 'Let Pathao move the order', 'Collected becomes Out for delivery, delivered becomes Delivered.', 'Pathao’s updates move the order', 'You move orders yourself now')}
      {Sw('live', 'Real Pathao', 'Off: Pathao’s practice server. It needs its own practice keys.', 'Real parcels are booked now', 'Practice mode: no real parcels')}
      <div className="pt-g"><label className="w"><span>Message for every Pathao rider (optional)</span><input className="in" maxLength={200} value={v.note} onChange={e => setF({ ...v, note: e.target.value })} placeholder="e.g. Call the customer before you go" /></label><label><span>Normal parcel weight (kg)</span><input className="in" type="number" min="0.5" max="10" step="0.5" inputMode="decimal" value={v.weight} onChange={e => setF({ ...v, weight: e.target.value })} /></label></div>
      {f && <div className="acts"><button className="bt sm" disabled={!!on} onClick={() => save({ note: f.note, weight: +f.weight || 0.5 }, 'Saved').then(() => setF(null))}>Save</button><button className="bt g sm" onClick={() => setF(null)}>Undo</button></div>}
    </section>
    <section className="cd"><h2>Pickup points</h2><p className="a-p mut">Pathao collects at the seller’s own address. Choose it once per seller.</p>
      {shops.length > 8 && <input className="in" type="search" placeholder="Search seller" aria-label="Search seller" value={q} onChange={e => setQ(e.target.value)} />}
      <ul className="pt-s">{[...(q ? [] : [null]), ...sellers].slice(0, 60).map(s => { const k = String(s?.id || ''), x = s ? sm.get(k) : c.own_store ? { store_id: c.own_store, store_name: 'Pathao store ' + c.own_store } : null; return <li key={k || 'own'}><div><span className="g1"><b>{s ? s.name : 'Everymarkt’s own products'}</b><small>{s ? [s.address, s.city].filter(Boolean).join(', ') || 'No address' : 'Products without a seller'}</small></span><span className={'pt-st' + (x?.store_id ? ' ok' : '')}>{x?.store_id ? x.store_name || 'Chosen' : 'Not chosen'}</span><button className="bt g sm" onClick={() => setPick(pick === k ? null : k)}>{x?.store_id ? 'Change' : 'Choose'}</button></div>{pick === k && <StorePicker shop={s} say={say} onDone={() => setPick(null)} onClose={() => setPick(null)} />}</li> })}</ul>
    </section>
    <section className="cd"><h2>Updates from Pathao</h2><p className="a-p">In the Pathao panel open <b>Developer’s API</b>, then <b>Webhook Integration</b>. Paste this address, and type the same secret that you saved in Supabase as PATHAO_WEBHOOK_SECRET.</p>
      {c.fn_url ? <div className="pt-r"><code>{hook}</code><button className="bt g sm" onClick={() => copy(hook, 'Address')}>Copy</button></div> : <p className="a-p mut">Press Test connection first. Then the address appears here.</p>}
      <p className={'a-p ' + (c.hook_at ? 'ok' : 'mut')}>{c.hook_at ? 'Last update received ' + ago(c.hook_at) + '.' : 'No update received yet.'}</p></section>
    {going.length > 0 && <section><h2>On the way</h2><div className="pt-l">{going.slice(0, 30).map(row)}</div></section>}
  </div>
}