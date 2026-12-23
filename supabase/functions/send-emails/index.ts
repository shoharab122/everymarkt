// =====================================================================
// Everymarkt · Edge Function "send-emails"
// Takes waiting emails from the database (supabase-emails-v11.sql), draws them and sends them through Resend.
//
// Supabase → Edge Functions → Deploy a new function → Via Editor → name it exactly: send-emails → paste this file → Deploy.
//   Secret needed: RESEND_API_KEY   (the key lives only here, never in the website code)
//   Turn OFF "Verify JWT" in the function's details: the database calls it with its own secret token instead.
//   Then press Test → Send Request once. That connects it and sends you a first email.
// =====================================================================
type J = Record<string, any>

const env = (k: string) => Deno.env.get(k) || ''
const DB = env('SUPABASE_URL')
// new projects have SUPABASE_SECRET_KEYS (a JSON list), older ones SUPABASE_SERVICE_ROLE_KEY
const dbKey = () => { try { const m = JSON.parse(env('SUPABASE_SECRET_KEYS')); const k = m.default || Object.values(m)[0]; if (k) return String(k) } catch { /* older project */ } return env('SUPABASE_SERVICE_ROLE_KEY') }
const RESEND = env('RESEND_API_URL') || 'https://api.resend.com'
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

async function rpc(fn: string, args: J) {
  const k = dbKey(), h: Record<string, string> = { 'Content-Type': 'application/json', apikey: k }
  if (k.startsWith('eyJ')) h.Authorization = 'Bearer ' + k // only the older keys are also a login token
  const r = await fetch(`${DB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: h, body: JSON.stringify(args) })
  const t = await r.text()
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${t.slice(0, 200)}`)
  return t ? JSON.parse(t) : null
}

// ---------------- small helpers ----------------
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const line = (v: unknown, n = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n) // for subjects: one line, not too long
const taka = (v: unknown) => '৳' + Math.round(Number(v) || 0).toLocaleString('en-US')
const https = (u: unknown) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : '')
const first = (n: unknown) => line(n, 60).split(' ')[0] || ''
const day = (d: unknown) => { const x = new Date(String(d)); return isNaN(+x) ? '' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' }) }
const n1 = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

// ---------------- building blocks (tables + inline styles: that is what Gmail and Outlook understand) ----------------
const C = { or: '#f05722', ink: '#16120f', mut: '#6f6761', ln: '#ebe5e1', bg: '#f3efec', ok: '#13804a', er: '#c8202f', wn: '#b86e00' }
// one look per mood: [awning stripe, second stripe, soft background]. Orange = normal, green = good news, red = stopped, amber = please act
const MOOD: Record<string, [string, string, string]> = { [C.or]: [C.or, '#ffd5c2', '#fff4ee'], [C.ok]: [C.ok, '#c4e8d3', '#eff9f3'], [C.er]: [C.er, '#f8cdd0', '#fdf2f2'], [C.wn]: ['#e39a1c', '#fbe3b4', '#fff8ea'] }
const FONT = "font-family:Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;"
const tab = 'role="presentation" cellpadding="0" cellspacing="0"'
// every block starts with a mark: h = may stand in the coloured top part, b = button (closes the top part), x = white part below
const P = (t: string) => `<!--h--><p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#3d3530">${t}</p>`
const small = (t: string) => `<!--x--><p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:${C.mut}">${t}</p>`
const head = (t: string) => `<!--x--><p style="margin:12px 0 10px;font-size:18px;font-weight:800;letter-spacing:-.2px;color:${C.ink}">${esc(t)}</p>`
const btn = (t: string, u: string) => `<!--b--><table ${tab} style="margin:18px 0 22px"><tr><td align="center" bgcolor="${C.or}" style="border-radius:12px"><a href="${esc(u)}" style="display:inline-block;padding:16px 34px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;${FONT}">${esc(t)}</a></td></tr></table>`
const box = (t: string, c = C.or) => `<!--h--><table ${tab} width="100%" style="margin:6px 0 16px"><tr><td style="padding:15px 18px;background:#ffffff;border:1px solid ${C.ln};border-left:5px solid ${c};border-radius:10px;font-size:15px;line-height:1.55;color:${C.ink}">${t}</td></tr></table>`
const kv = (rows: [string, unknown][]) => { const r = rows.filter(x => x[1] != null && x[1] !== ''); return r.length ? `<!--x--><table ${tab} width="100%" style="margin:4px 0 20px;background:#faf7f5;border-radius:12px">${r.map(([k, v], i) => `<tr><td valign="top" style="padding:13px 0 13px 18px;${i ? `border-top:1px solid ${C.ln};` : ''}font-size:14px;line-height:1.45;color:${C.mut}">${esc(k)}</td><td align="right" valign="top" style="padding:13px 18px 13px 14px;${i ? `border-top:1px solid ${C.ln};` : ''}font-size:14px;line-height:1.45;font-weight:700;color:${C.ink}">${esc(v)}</td></tr>`).join('')}</table>` : '' }

// Ordered → Packed → On the way → Delivered: ticks joined by a line
const track = (at: number) => {
  const s = ['Ordered', 'Packed', 'On the way', 'Delivered'], on = at === 3 ? C.ok : C.or, off = '#e2d9d3'
  const bar = (c: string) => `<td style="font-size:0;line-height:0"><div style="height:4px;background:${c};font-size:0;line-height:4px">&nbsp;</div></td>`
  const dot = (i: number) => `<td width="28"><div style="width:28px;height:28px;line-height:28px;border-radius:28px;text-align:center;font-size:14px;font-weight:800;color:#ffffff;background:${i <= at ? on : off}">${i <= at ? '&#10003;' : '&nbsp;'}</div></td>`
  return `<!--h--><table ${tab} width="100%" style="margin:22px 0 14px;table-layout:fixed"><tr>${s.map((_, i) => `<td width="25%"><table ${tab} width="100%"><tr>${bar(i === 0 ? 'transparent' : i <= at ? on : off)}${dot(i)}${bar(i === 3 ? 'transparent' : i < at ? on : off)}</tr></table></td>`).join('')}</tr><tr>${s.map((x, i) => `<td align="center" style="padding:8px 0 0;font-size:12px;line-height:1.3;font-weight:${i === at ? 800 : 500};color:${i <= at ? C.ink : '#857a73'}">${x}</td>`).join('')}</tr></table>`
}

const items = (l: J[], price = true, site = '') => `<!--x--><table ${tab} width="100%" style="margin:0 0 18px">${(l || []).slice(0, 25).map((i, n) => {
  const im = https(i.image_url), q = Number(i.qty) || 1, v = i.variant && i.variant !== 'Standard' ? String(i.variant) : '', u = site && i.id ? `${site}/?p=${encodeURIComponent(String(i.id))}` : '', ln = n ? `border-top:1px solid ${C.ln};` : ''
  const link = (t: string) => u ? `<a href="${esc(u)}" style="color:${C.ink};text-decoration:none">${t}</a>` : t
  const pic = im ? `<img src="${esc(im)}" width="76" height="76" alt="" style="display:block;width:76px;height:76px;object-fit:contain;border-radius:12px;border:1px solid ${C.ln};background:#ffffff">` : `<div style="width:76px;height:76px;line-height:76px;text-align:center;font-size:32px;border-radius:12px;background:#fff4ee">${esc(i.emoji || '🛍️')}</div>`
  return `<tr><td width="78" valign="top" style="padding:14px 0;${ln}">${link(pic)}</td><td valign="top" style="padding:16px 12px 14px 14px;${ln}font-size:15px;line-height:1.4;color:${C.ink}"><span style="font-weight:700">${link(esc(i.name))}</span>${v ? `<br><span style="font-size:13px;color:${C.mut}">${esc(v)}</span>` : ''}<br><span style="font-size:13px;color:${C.mut}">Qty ${q}</span></td>${price ? `<td align="right" valign="top" style="padding:16px 0 14px;${ln}font-size:15px;font-weight:700;white-space:nowrap;color:${C.ink}">${taka((Number(i.price) || 0) * q)}</td>` : ''}</tr>` }).join('')}</table>${(l || []).length > 25 ? small(`+ ${l.length - 25} more items`) : ''}`

const paidTxt = (o: J) => o.payment_status === 'paid' ? 'Paid' : o.payment_status === 'verifying' ? 'bKash, being checked' : 'Cash on delivery'
const totals = (o: J) => {
  const sub = (o.items || []).reduce((a: number, i: J) => a + (Number(i.price) || 0) * (Number(i.qty) || 1), 0), fee = o.delivery_fee == null ? null : Number(o.delivery_fee) || 0, tot = Number(o.total) || 0, off = Math.round(sub + (fee || 0) - tot)
  const row = (a: string, b: string, big = false) => `<tr><td style="padding:${big ? '12px 0 12px' : '4px 0 4px'} 18px;${big ? `border-top:1px solid ${C.ln};` : ''}font-size:${big ? 18 : 14}px;font-weight:${big ? 800 : 400};color:${big ? C.ink : C.mut}">${a}</td><td align="right" style="padding:${big ? '12px 18px 12px' : '4px 18px 4px'} 0;${big ? `border-top:1px solid ${C.ln};` : ''}font-size:${big ? 18 : 14}px;font-weight:${big ? 800 : 500};color:${C.ink}">${b}</td></tr>`
  const gap = '<tr><td colspan="2" style="height:10px;line-height:10px;font-size:0">&nbsp;</td></tr>'
  return `<!--x--><table ${tab} width="100%" style="margin:0 0 20px;background:#faf7f5;border-radius:12px">${gap}${row('Items', taka(sub))}${fee == null ? '' : row('Delivery', fee ? taka(fee) : 'Free')}${off > 0 ? row('Discount', '−' + taka(off)) : ''}${row('Payment', paidTxt(o))}${gap}${row('Total', taka(tot), true)}</table>`
}
const addr = (o: J, eta = '') => { const a = o.address || {}, dt = day(o.created_at), sm = (t: string) => `<span style="font-size:13px;color:${C.mut}">${t}</span><br>`
  return `<!--x--><table ${tab} width="100%" style="margin:0 0 20px;border:1px solid ${C.ln};border-radius:12px;font-size:15px;line-height:1.55;color:${C.ink}"><tr><td style="padding:16px 18px">${sm('Delivering to')}<b>${esc(a.name)}</b><br>${esc(a.address)}<br>${esc(a.phone)}</td></tr>${eta ? `<tr><td style="padding:14px 18px;border-top:1px solid ${C.ln}">${sm('Estimated delivery')}<b>${esc(eta[0].toUpperCase() + eta.slice(1))}</b></td></tr>` : ''}<tr><td style="padding:14px 18px;border-top:1px solid ${C.ln}">${sm('Order number')}<b>#${esc(o.order_no)}</b>${dt ? `, placed on ${dt}` : ''}</td></tr></table>` }
const ETA: Record<string, string> = { inner: 'today or tomorrow', city: 'in 1–2 days', outside: 'in 2–4 days' }

// the page around every email
const page = (site: string, reply: string, m: { pre: string; h: string; body: string; why: string; bar?: string }) => {
  const [c1, c2, soft] = MOOD[m.bar || C.or] || MOOD[C.or]
  // the coloured top part = title, first words, progress, first button. Everything after that is white.
  const bl = m.body.split(/(?=<!--[hbx]-->)/); let i = 0
  while (i < bl.length && bl[i].startsWith('<!--h-->')) i++
  if (i < bl.length && bl[i].startsWith('<!--b-->')) i++
  const clean = (l: string[]) => l.join('').replace(/<!--[hbx]-->/g, ''), top = clean(bl.slice(0, i)), rest = clean(bl.slice(i))
  // the awning of a market stall, like on the Everymarkt home page
  const awning = `<table ${tab} width="100%" style="table-layout:fixed"><tr>${Array.from({ length: 12 }, (_, n) => `<td height="24" bgcolor="${n % 2 ? c2 : c1}" style="height:24px;line-height:24px;font-size:0;background:${n % 2 ? c2 : c1};border-radius:0 0 14px 14px">&nbsp;</td>`).join('')}</tr></table>`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(m.h)}</title></head>
<body style="margin:0;padding:0;background:${C.bg};${FONT}"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.pre)}${'&#847;&zwnj;&nbsp;'.repeat(30)}</div>
<table ${tab} width="100%" bgcolor="${C.bg}"><tr><td align="center" style="padding:20px 8px">
<table ${tab} width="100%" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid ${C.ln}">
<tr><td style="padding:0">${awning}</td></tr>
<tr><td style="padding:18px 26px 20px"><table ${tab} width="100%"><tr><td width="44"><a href="${esc(site)}"><img src="${esc(site)}/icon-192.png" width="44" height="44" alt="Everymarkt" style="display:block;width:44px;height:44px;border:0;border-radius:11px"></a></td><td style="padding-left:11px;font-size:23px;font-weight:800;letter-spacing:-.6px;${FONT}"><a href="${esc(site)}" style="text-decoration:none"><span style="color:${C.or}">Every</span><span style="color:#000000">markt</span></a></td><td align="right" style="font-size:14px;font-weight:600;${FONT}"><a href="${esc(site)}" style="color:${C.ink};text-decoration:none">Visit store</a></td></tr></table></td></tr>
<tr><td bgcolor="${soft}" style="background:${soft};padding:30px 26px 14px;${FONT}"><h1 style="margin:0 0 14px;font-size:29px;line-height:1.18;font-weight:800;letter-spacing:-.8px;color:${C.ink}">${esc(m.h)}</h1>${top}</td></tr>
${rest ? `<tr><td style="padding:22px 26px 12px;${FONT}">${rest}</td></tr>` : ''}
<tr><td bgcolor="#faf7f5" style="background:#faf7f5;padding:22px 26px 26px;border-top:1px solid ${C.ln};font-size:12px;line-height:1.65;color:${C.mut};${FONT}"><b style="font-size:14px;color:${C.ink}">Need help?</b><br>Reply to this email or write to <a href="mailto:${esc(reply)}" style="color:#c2410c">${esc(reply)}</a>.<br><br>${esc(m.why)} Everymarkt will never ask for your password, PIN or bKash code by email.<br>Everymarkt, Bahaddarhat, Chattogram, Bangladesh</td></tr>
</table></td></tr></table></body></html>`
}

// ---------------- every email ----------------
// d = one row from the database → [subject, preview text, heading, body, bar colour]
type Mail = [string, string, string, string, string?]
function draw(d: J, site: string, reply: string): { subject: string; html: string } | null {
  const o: J = d.order || {}, no = line(o.order_no ?? d.order_no, 30), its: J[] = o.items || d.items || [], hi = first(d.name) ? `Hi ${esc(first(d.name))},` : 'Hello,'
  const go = `${site}/?o=${encodeURIComponent(no)}`, shop = `${site}/merchant`, rider = `${site}/rider`, adm = (t: string) => `${site}/adminmainpath#${t}`, prod = `${site}/?p=${encodeURIComponent(String(d.product_id || ''))}`
  const what = its.length ? `${line(its[0].name, 40)}${its.length > 1 ? ` +${its.length - 1} more` : ''}` : 'your items', cnt = its.reduce((a, i) => a + (Number(i.qty) || 1), 0)
  const cour = o.mode === 'courier', cod = o.payment_status !== 'paid' && o.payment_status !== 'verifying', turl = https(o.tracking_url)
  const pic = d.product ? items([{ name: d.product, image_url: d.image, qty: 1 }], false).replace(/Qty 1/, '') : ''
  const refund = d.type === 'replace' ? 'a replacement' : taka(d.amount) + ' back'
  const M: Record<string, () => Mail> = {
    test: () => ['Everymarkt emails are working ✓', 'Resend, Supabase and Everymarkt are connected.', 'Your emails are working', P('Resend, Supabase and Everymarkt are connected. From now on order, delivery, return, seller and rider emails go out by themselves.') + small('If this email landed in spam, mark it as “not spam” once and check that every DNS record in Resend is verified.'), C.ok],
    welcome: () => ['Welcome to Everymarkt', 'Your account is ready.', 'Welcome to Everymarkt', P(hi) + P('Your account is ready. Shop from local sellers, pay cash on delivery, and follow every parcel from the shop to your door.') + btn('Start shopping', site)],

    order_placed: () => [`Order confirmed #${no}: ${what}`, `Thank you. We received your order of ${taka(o.total)}.`, 'Thank you for your order', P(hi) + P(o.payment_status === 'verifying' ? `We received order <b>#${esc(no)}</b> and are checking your bKash payment. We email you as soon as it is verified.` : `We received order <b>#${esc(no)}</b>, placed on ${day(o.created_at)}. We email you again when it is on its way.`) + track(0) + btn('Track your order', go) + head('Your items') + items(its, true, site) + totals(o) + addr(o, o.payment_status === 'verifying' ? '' : ETA[o.zone])],
    payment_ok: () => [`Payment received for order #${no}`, 'Your bKash payment is verified.', 'We received your payment', P(hi) + P(`Your payment of <b>${taka(o.total)}</b> for order <b>#${esc(no)}</b> is verified. Our rider collects nothing at the door.`) + btn('Track your order', go), C.ok],
    payment_bad: () => [`Action needed: payment for order #${no}`, 'We could not match your Transaction ID.', 'We could not verify your payment', P(hi) + P(`We could not match ${d.trx ? `Transaction ID <b>${esc(d.trx)}</b>` : 'your Transaction ID'} to a payment for order <b>#${esc(no)}</b>. Please open the order and check the ID in your bKash app.`) + btn('Open your order', go) + small('Already paid? Reply to this email with a screenshot of the bKash message. Never send your PIN.'), C.er],
    order_processing: () => [`Order #${no} is being packed`, what, 'Your order is being packed', P(hi) + P(`The seller is preparing <b>#${esc(no)}</b>. We tell you when it leaves.`) + track(1) + btn('Track your order', go) + head('Your items') + items(its, true, site)],
    order_out: () => cour
      ? [`Shipped: order #${no}`, `${what}. Arriving ${ETA[o.zone] || 'soon'}.`, 'Your order is on its way', P(hi) + P(`Order <b>#${esc(no)}</b> left with <b>${esc(o.courier || 'our partner courier')}</b> and should arrive ${ETA[o.zone] || 'soon'}.`) + track(2) + kv([['Courier', o.courier], ['Tracking number', o.tracking], ['To pay on delivery', cod ? taka(o.total) : 'Nothing, already paid']]) + btn(turl ? 'Track with the courier' : 'Track your order', turl || go) + head('Your items') + items(its, true, site) + addr(o)]
      : [`Out for delivery: order #${no}`, `${what}. ${cod ? 'Please keep ' + taka(o.total) + ' ready.' : 'Already paid.'}`, 'Out for delivery', P(hi) + P(`${o.rider ? `<b>${esc(o.rider)}</b>, our Everymarkt rider,` : 'Our Everymarkt rider'} is bringing order <b>#${esc(no)}</b> to you now. Please keep your phone on.`) + track(2) + box(cod ? `<b>Keep ${taka(o.total)} ready in cash.</b>` : '<b>Already paid.</b> Do not give the rider any money.', cod ? C.or : C.ok) + (o.code ? box('The rider asks for your 4-digit delivery code. You find it on the order page. Share it only when you have the parcel in your hands.') : '') + btn('See the rider on the map', go) + head('Your items') + items(its, true, site) + addr(o)],
    order_tracking: () => [`Tracking number for order #${no}`, `${line(o.courier)} ${line(o.tracking)}`, 'Follow your parcel', P(hi) + P(`Here is the tracking number for order <b>#${esc(no)}</b>.`) + kv([['Courier', o.courier], ['Tracking number', o.tracking]]) + btn(turl ? 'Track with the courier' : 'Track your order', turl || go)],
    order_delivered: () => [`Delivered: order #${no}`, `${what} was delivered. Here is your receipt.`, 'Your order was delivered', P(hi) + P(`Order <b>#${esc(no)}</b> was delivered. Thank you for shopping with Everymarkt. This email is your receipt.`) + track(3) + head('Your items') + items(its, true, site) + totals({ ...o, payment_status: 'paid' }) + btn('View your order', go) + small('Something wrong? You can ask for a return on the order page within 14 days of ordering.') + small('Did not get this parcel? Reply to this email straight away.'), C.ok],
    delivery_failed: () => [`We could not deliver order #${no}`, 'We will arrange another try.', 'We missed you', P(hi) + P(`Our rider could not complete the delivery of order <b>#${esc(no)}</b>. The parcel is safe with us. We will contact you to arrange another try.`) + small('Is your phone number or address wrong? Reply to this email with the right one.') + kv([['Phone we called', (o.address || {}).phone], ['Address', (o.address || {}).address]]) + btn('Open your order', go), C.wn],
    order_cancelled: () => [`Order #${no} is cancelled`, d.was_paid ? 'We will refund your payment.' : 'You do not have to pay anything.', 'Your order is cancelled', P(hi) + P(`Order <b>#${esc(no)}</b> is cancelled and will not be delivered.`) + box(d.was_paid ? `You paid <b>${taka(o.total)}</b> for this order. We will refund it and contact you about it.` : 'You do not have to pay anything.') + head('Your items') + items(its, true, site) + btn('Continue shopping', site) + small('You did not expect this? Reply to this email and we will help.'), C.er],
    order_restored: () => [`Order #${no} is active again`, 'We will deliver it after all.', 'Your order is active again', P(hi) + P(`Good news: order <b>#${esc(no)}</b> was cancelled before and is now active again. We email you when it is on its way.`) + track(0) + btn('Track your order', go) + head('Your items') + items(its, true, site)],

    return_requested: () => [`Return request received, order #${no}`, 'We review it within 1–2 working days.', 'We received your return request', P(hi) + P(`You asked to return the item${its.length === 1 ? '' : 's'} below from order <b>#${esc(no)}</b>. We review requests within 1–2 working days and email you the answer.`) + head('Your items') + items(its, false, site) + kv([['Reason', d.reason], ['You asked for', d.type === 'replace' ? 'A replacement' : 'A refund of ' + taka(d.amount)]]) + btn('View your request', go)],
    return_approved: () => [`Return approved, order #${no}`, 'Our rider will collect it.', 'Your return is approved', P(hi) + P('Keep the item(s) in their packaging. Our rider will collect them and call you first.') + (d.note ? box(esc(d.note)) : '') + head('Your items') + items(its, false, site) + P(`After we check the item(s) you get <b>${refund}</b>.`) + btn('View your return', go), C.ok],
    return_rejected: () => [`About your return, order #${no}`, 'We could not approve it.', 'We could not approve your return', P(hi) + P(`We looked at your request for order <b>#${esc(no)}</b> and could not approve it.`) + (d.note ? box(`<b>Reason:</b> ${esc(d.note)}`, C.er) : '') + small('Do you disagree? Reply to this email with photos and we will look again.') + btn('View your request', go), C.er],
    return_received: () => [`We received your return, order #${no}`, 'We are checking the items.', 'We received your return', P(hi) + P(`Your item(s) from order <b>#${esc(no)}</b> arrived. We check them and then arrange ${d.type === 'replace' ? 'your replacement' : 'your refund'}.`) + btn('View your return', go)],
    return_completed: () => d.type === 'replace'
      ? [`Your replacement is on its way, order #${no}`, 'Return completed.', 'Your replacement is on its way', P(hi) + P(`Your return for order <b>#${esc(no)}</b> is complete. We are sending the replacement.`) + head('Your items') + items(its, false, site) + btn('View your order', go), C.ok]
      : [`Refund of ${taka(d.amount)} sent, order #${no}`, 'Return completed.', `We refunded ${taka(d.amount)}`, P(hi) + P(`Your return for order <b>#${esc(no)}</b> is complete.`) + kv([['Refund', taka(d.amount)], ['Sent to', d.refund_to]]) + (d.note ? box(esc(d.note)) : '') + btn('View your order', go) + small('Not received it within a day? Reply to this email.'), C.ok],
    question_answered: () => [`Answer to your question: ${line(d.product, 60)}`, line(d.answer, 90), 'The seller answered your question', P(hi) + pic + box(`<b>You asked:</b> ${esc(d.question)}`, C.ln) + box(`<b>Answer:</b> ${esc(d.answer)}`) + btn('View the product', prod)],

    shop_pending: () => [`We received your shop: ${line(d.shop, 60)}`, 'We check every seller before they start.', 'Your shop is being checked', P(hi) + P(`Thank you for applying with <b>${esc(d.shop)}</b>. Everymarkt checks every seller and your documents first. We email you as soon as it is done.`) + btn('Open Seller Centre', shop)],
    shop_approved: () => [`${line(d.shop, 60)} is approved 🎉`, 'You can start selling now.', 'Your shop is approved', P(hi) + P(`<b>${esc(d.shop)}</b> is now live on Everymarkt. Add your products, set your pickup location and you are ready for the first order.`) + btn('Add your first product', shop), C.ok],
    shop_rejected: () => [`Please update your shop: ${line(d.shop, 60)}`, line(d.reason, 90) || 'Something needs to change.', 'Your shop needs a small change', P(hi) + P(`We could not approve <b>${esc(d.shop)}</b> yet.`) + (d.reason ? box(`<b>Reason:</b> ${esc(d.reason)}`, C.er) : '') + P('Fix it in Seller Centre and send it again. You do not need a new account.') + btn('Fix and resubmit', shop), C.er],
    shop_suspended: () => [`Your shop is paused: ${line(d.shop, 60)}`, 'Your products are hidden for now.', 'Your shop is paused', P(hi) + P(`<b>${esc(d.shop)}</b> is paused and customers cannot see your products. Reply to this email and we will explain what is needed.`), C.er],
    seller_order: () => [`${d.again ? 'Active again' : 'New order'} to pack: #${no} (${n1(cnt, 'item')})`, what, d.again ? 'Please pack this order after all' : 'You have a new order', P(hi) + P(`Please pack this order for <b>${esc(d.shop)}</b> and mark it as packed in Seller Centre.`) + kv([['Order', '#' + no], ['Items', cnt]]) + head('Items to pack') + items(its, false) + btn('Open the order', shop) + small('Hand the parcel over only after you enter the rider’s 4-digit pickup code and the app accepts it.')],
    seller_courier: () => [`${line(d.courier || 'Courier', 30)} collects order #${no}`, `Consignment ${line(d.consignment, 40)}`, `${line(d.courier || 'The courier', 30)} will collect this parcel`, P(hi) + P(`Pack order <b>#${esc(no)}</b> and write the consignment ID on the parcel. The courier collects it from your shop.`) + kv([['Courier', d.courier], ['Consignment ID', d.consignment]]) + (d.note ? box(esc(d.note)) : '') + head('Items to pack') + items(its, false) + btn('Open the order', shop)],
    seller_reminder: () => [`Reminder: please pack order #${no}`, `It has been waiting for more than ${line(d.hours, 5)} hours.`, 'This order is still waiting', P(hi) + P(`Order <b>#${esc(no)}</b> has been waiting for more than ${esc(d.hours)} hours. Please pack it today, or tell us if an item is not available.`) + head('Items to pack') + items(its, false) + btn('Open the order', shop), C.wn],
    seller_cancelled: () => [`Cancelled: do not send order #${no}`, 'Keep the items.', 'This order is cancelled', P(hi) + P(`Order <b>#${esc(no)}</b> is cancelled. <b>Do not hand over the parcel.</b> Keep the items: they are back in your stock.`) + items(its, false) + btn('Open Seller Centre', shop), C.er],
    seller_return: () => [`Return request for order #${no}`, line(d.reason, 90), 'A customer wants to return your item', P(hi) + P('Please agree or dispute in Seller Centre. Everymarkt makes the final decision.') + items(its, false) + kv([['Reason', d.reason], ['Customer wants', d.type === 'replace' ? 'Replacement' : 'Refund']]) + (d.details ? box(esc(d.details)) : '') + btn('Respond to the return', shop), C.wn],
    seller_question: () => [`Question about ${line(d.product, 60)}`, line(d.question, 90), 'A customer has a question', P(hi) + pic + box(esc(d.question)) + P('A quick answer often decides a sale.') + btn('Answer in Seller Centre', shop)],
    seller_photo: () => [`Photo not approved: ${line(d.product, 60)}`, line(d.note, 90), 'Please change a product photo', P(hi) + P(`We could not approve the new photo of <b>${esc(d.product)}</b>.`) + (d.note ? box(`<b>Reason:</b> ${esc(d.note)}`, C.er) : '') + btn('Upload a new photo', shop), C.er],
    seller_soldout: () => [`Sold out: ${line(d.product, 70)}`, 'Add stock to keep selling.', 'A product is sold out', P(hi) + pic + P('Customers can no longer buy it. Add stock in Seller Centre when you have more.') + btn('Add stock', shop), C.wn],

    rider_pending: () => ['We received your rider application', 'It usually takes 1 working day.', 'Your application is being checked', P(hi) + P('Everymarkt checks the NID of every rider. It usually takes 1 working day. We email you as soon as it is done.') + btn('Open the rider app', rider)],
    rider_approved: () => ['You are an Everymarkt rider 🎉', 'Go online to get your first job.', 'You are approved', P(hi) + P('Your documents are verified. Open the rider app, go online, and accept your first job.') + btn('Go online', rider), C.ok],
    rider_rejected: () => ['Please update your rider application', line(d.reason, 90), 'Your application needs a change', P(hi) + (d.reason ? box(`<b>Reason:</b> ${esc(d.reason)}`, C.er) : '') + P('Fix it in the rider app and send it again.') + btn('Fix and resubmit', rider), C.er],
    rider_suspended: () => ['Your rider account is paused', 'Contact Everymarkt.', 'Your rider account is paused', P(hi) + P('You cannot take new jobs for now. If you still have a parcel or cash from an order, contact Everymarkt today by replying to this email.'), C.er],
    rider_job: () => [`New delivery job #${no}`, 'Open the rider app to accept it.', 'You have a new job', P(hi) + kv([['Order', '#' + no], ['Items', o.count], ['You earn', Number(d.fee) > 0 ? taka(d.fee) : '']]) + btn('Open the job', rider)],

    admin_order: () => [`New order #${no} · ${taka(o.total)}`, `${line((o.address || {}).name, 40)} · ${what}`, `New order #${no}`, kv([['Customer', (o.address || {}).name], ['Phone', (o.address || {}).phone], ['Address', (o.address || {}).address], ['Delivery', cour ? 'Courier' : 'Everymarkt rider']]) + items(its) + totals(o) + btn('Open in admin', adm('orders'))],
    admin_payment: () => [`Check payment for order #${no} · ${taka(o.total)}`, `TrxID ${line(d.trx, 30)}`, 'A bKash payment to check', kv([['Order', '#' + no], ['Amount', taka(o.total)], ['Transaction ID', d.trx], ['Customer', (o.address || {}).name], ['Phone', (o.address || {}).phone]]) + btn('Verify in admin', adm('orders')), C.wn],
    admin_failed: () => [`Delivery failed: order #${no}`, line(d.reason, 90), 'A rider could not deliver', kv([['Order', '#' + no], ['Reason', d.reason], ['Customer', (o.address || {}).name], ['Phone', (o.address || {}).phone], ['Address', (o.address || {}).address]]) + btn('Open in admin', adm('orders')), C.er],
    admin_return: () => [`Return requested: order #${no}`, line(d.reason, 90), 'A new return request', kv([['Order', '#' + no], ['Reason', d.reason], ['Wants', d.type === 'replace' ? 'Replacement' : 'Refund ' + taka(d.amount)]]) + (d.details ? box(esc(d.details)) : '') + items(its) + btn('Open returns', adm('returns')), C.wn],
    admin_shop: () => [`${d.again ? 'Seller sent again' : 'New seller'} to verify: ${line(d.shop, 60)}`, line(d.city, 40), 'A seller is waiting', kv([['Shop', d.shop], ['City', d.city], ['Phone', d.phone]]) + btn('Check the shop', adm('shops'))],
    admin_rider: () => [`${d.again ? 'Rider sent again' : 'New rider'} to verify: ${line(d.rider, 60)}`, line(d.area, 40), 'A rider is waiting', kv([['Name', d.rider], ['Area', d.area], ['Phone', d.phone]]) + btn('Check the rider', adm('riders'))],
    admin_soldout: () => [`Sold out: ${line(d.product, 70)}`, 'One of your own products.', 'An Everymarkt product is sold out', pic + btn('Open products', adm('products')), C.wn],
    admin_daily: () => [`Today: ${n1(Number(d.orders) || 0, 'order')}, ${taka(d.sales)}`, line(d.day, 40), `Your day: ${line(d.day, 40)}`, kv([['Orders today', d.orders], ['Sales today', taka(d.sales)], ['Delivered today', d.delivered], ['Cancelled today', d.cancelled]]) + `${head('Waiting for you')}` + kv([['Orders to pack or send', d.to_pack], ['On the way', d.on_way], ['Payments to check', d.to_check], ['Returns to answer', d.returns], ['Sellers to verify', d.shops], ['Riders to verify', d.riders], ['Emails that failed today', d.mail_failed]]) + btn('Open admin', adm('dash'))],
  }
  const f = M[d.kind]; if (!f) return null
  const [subject, pre, h, body, bar] = f(), k = String(d.kind)
  const why = /^admin|^test/.test(k) ? 'You get this because you run Everymarkt.' : /^(seller|shop)/.test(k) ? 'You get this because you sell on Everymarkt.' : /^rider/.test(k) ? 'You get this because you applied to ride for Everymarkt.' : k === 'welcome' ? 'You get this because you made an Everymarkt account.' : 'You get this because of your activity on Everymarkt.'
  return { subject: line(subject, 150), html: page(site, reply, { pre, h, body, why, bar }) }
}

// ---------------- sending ----------------
const out = (b: J, status = 200) => new Response(JSON.stringify(b, null, 2), { status, headers: { 'Content-Type': 'application/json' } })
const toMidnight = () => { const n = new Date(); return Math.ceil((Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1) - +n) / 1000) + 60 }
const toMonth = () => { const n = new Date(); return Math.ceil((Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1) - +n) / 1000) + 60 }

async function run(token: string) {
  const key = env('RESEND_API_KEY').trim()
  if (!DB || !dbKey()) return out({ ok: false, problem: 'Supabase did not pass its keys to this function.' }, 500)
  if (!key) return out({ ok: false, problem: 'The secret RESEND_API_KEY is missing. Add it in Edge Functions → Secrets, then press Test again.' }, 500)
  let c: J
  try { c = await rpc('email_claim', { p_token: token, p_url: DB }) } catch (e) { console.error(e); return out({ ok: false, problem: 'The database part is not ready. Run supabase-emails-v11.sql in the SQL Editor first.' }, 500) }
  if (!c?.ok) return out({ ok: true, message: 'Connected. Emails now go out by themselves. A test email arrives in about a minute the first time.' })
  const rows: J[] = c.rows || []; let sent = 0, stop = ''
  for (const d of rows) {
    const done = (r: string, info: string | null, w = 60) => rpc('email_result', { p_id: d.id, p_result: r, p_info: info, p_wait: w })
    try {
      if (stop) { await done('hold', stop); continue }
      let m
      try { m = draw(d, c.site, c.reply_to) } catch (e) { await done('failed', 'template: ' + (e as Error).message); continue }
      if (!m) { await done('failed', 'unknown kind ' + d.kind); continue }
      let r: Response
      try {
        r = await fetch(`${RESEND}/emails`, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'em-' + d.id },
          body: JSON.stringify({ from: c.from, to: [d.to], reply_to: c.reply_to, subject: m.subject, html: m.html, tags: [{ name: 'kind', value: String(d.kind) }] }) })
      } catch { await done('retry', 'Resend could not be reached', 120); continue }
      const b: J = await r.json().catch(() => ({})), why = `Resend ${r.status} ${b.name || ''}: ${b.message || ''}`.slice(0, 300)
      if (r.ok) { await done('sent', b.id || null); sent++ }
      else if (b.name === 'invalid_idempotent_request') { await done('sent', 'already sent'); sent++ } // the first copy arrived, only its answer was lost
      else if (/quota_exceeded/.test(b.name || '')) { stop = why; await done('hold', why); await rpc('email_pause', { p_seconds: b.name.startsWith('monthly') ? toMonth() : toMidnight(), p_why: why }) }
      else if (r.status === 429) { stop = why; await done('hold', why) }
      // wrong key, or the domain is not verified yet: keep every email and look again in 10 minutes
      else if (r.status === 401 || r.status === 403 || /api key/i.test(b.message || '')) { stop = why; await done('hold', why); await rpc('email_pause', { p_seconds: 600, p_why: why }) }
      else if (r.status === 409 || r.status >= 500) await done('retry', why, 300)
      else await done('failed', why)
      await wait(130) // Resend allows 10 requests a second
    } catch (e) { console.error(d.id, e) } // the database gives this row out again after 10 minutes
  }
  return out({ ok: !stop, waiting: rows.length, sent, ...(stop ? { problem: stop } : {}) })
}

Deno.serve(req => run(req.headers.get('x-email-token') || ''))
