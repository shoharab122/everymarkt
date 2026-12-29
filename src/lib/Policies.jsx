// =====================================================================
// Everymarkt policies: one text for the store, the Seller Centre and the rider app.
// Change a rule here (POLICY) and every screen shows the new text.
//   <PolicyDoc>    the full policy: store page "Policies" and inside the sheet
//   <PolicySheet>  a sheet over the current screen: one topic, or the full policy
//   <PolicyAgree>  "By placing your order you agree to …"
//   <SiteFooter>   the footer of the store's home page
// Public links: /buyer-policy and /seller-policy (the older /?policy=buyer and /?policy=seller keep working)
// =====================================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './policies.css'
import { link } from './link.js'

export const POLICY_VERSION = 'Version 1 · 18 December 2026'
export const POLICY = {
  buyer: {
    title: 'Buyer Policy', tab: 'For buyers', lead: 'How you pay, what to check at your door, and what to do if something is not right.',
    facts: [['card', 'Pay on delivery', 'Cash at your door'], ['check', 'Check first', 'In front of the rider'], ['clock', '1 day', 'To ask for a change'], ['wallet', 'Refunds', 'Same method, or bKash']],
    parts: [
      ['payment', 'card', 'Payment', ['Cash on delivery: you pay the full amount when you receive the product.', 'Nothing is paid in advance.', 'You pay only the price shown and the delivery fee. No extra fees.']],
      ['check', 'check', 'Check your product', ['Check the product in front of the rider before you accept it.', 'If something is wrong (wrong item, damaged, or not as described), hand it back to the rider. You pay nothing, and the cost is on the seller.']],
      ['change', 'clock', 'Change requests after delivery', ['If the product does not suit you after delivery (for example wrong size), tell Everymarkt within 1 day of receiving it. The deadline is the same hour on the next day. Later requests are not accepted.', 'Because this is not the seller’s fault, the shipping cost for the change is paid by the buyer.']],
      ['refunds', 'wallet', 'Refunds', ['Refunds are paid to the method the customer paid with or in bKash.']],
    ],
  },
  seller: {
    title: 'Seller Policy', tab: 'For sellers', lead: 'What selling costs, how fast to pack, and when you are paid.',
    facts: [['tag', '10%', 'Commission. No other fee'], ['clock', '1 hour', 'To confirm an order'], ['box', '2 hours', 'To pack an order'], ['wallet', 'Friday', 'Weekly payout']],
    parts: [
      ['commission', 'tag', 'Commission', ['Everymarkt takes 10% of the sale price on each order. There is no other fee.', 'No hidden markup: Everymarkt never adds its own extra price on top of the seller’s price.', 'Sellers set their own prices and keep their own stock.']],
      ['listings', 'camera', 'Listings', ['Use real photos of the real item.', 'Write honest descriptions and keep stock numbers accurate.', 'Fake or copied products are not allowed and will be removed.']],
      ['orders', 'clock', 'Orders', ['Confirm each order within 1 hour.', 'Pack the order within 2 hours.', 'Have the product ready and hand it to the rider on time when the rider arrives.', 'Repeated delays or cancellations lead to a warning first, then suspension of the store.']],
      ['pickup', 'check', 'Pickup check', ['The rider checks the item at pickup to make sure it matches the order.']],
      ['payout', 'wallet', 'Payout', ['Sellers are paid every week on Friday for that week’s sales.', 'The 10% commission is deducted before payment.']],
      ['returns', 'ret', 'Returns', ['If the buyer rejects the product in front of the rider because it is wrong, damaged or not as described, the rider returns it to Everymarkt or the seller.', 'The cost of this return is on the seller.']],
    ],
  },
}
const who1 = w => (w === 'seller' ? 'seller' : 'buyer')

const IC = {
  card: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10.5h18M7 15h3" /></>,
  check: <><path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2L12 3z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  wallet: <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a1 1 0 0 1 1 1v2" /><path d="M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z" /><circle cx="16.5" cy="13.5" r="1.2" /></>,
  tag: <><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="8" cy="8" r="1.5" /></>,
  box: <><path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2L12 3z" /><path d="M4 7.2l8 4.3 8-4.3M12 11.5V21" /></>,
  camera: <><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.6" /></>,
  ret: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  x: <path d="M6 6l12 12M18 6L6 18" />, chev: <path d="M9 6l6 6-6 6" />, up: <path d="M6 15l6-6 6 6" />,
}
const I = ({ n }) => <svg className="plc-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{IC[n]}</svg>
const Part = ({ p: [id, ic, title, rules], n, pre }) => <section className="plc-part" id={pre ? pre + id : undefined} tabIndex={-1}><span className="plc-ic"><I n={ic} /></span><div><h3>{n ? n + '. ' : ''}{title}</h3><ul>{rules.map(r => <li key={r}>{r}</li>)}</ul></div></section>
export const PolicyFacts = ({ who }) => <div className="plc plc-fw"><dl className="plc-facts">{POLICY[who1(who)].facts.map(([ic, a, b]) => <div key={a}><I n={ic} /><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div>

// The full policy. children = a next step under the text (for example "Go to my orders").
export function PolicyDoc({ who: w0, onWho, h: H = 'h1', children }) {
  const [own, setOwn] = useState(who1(w0)), who = onWho ? who1(w0) : own, d = POLICY[who], root = useRef(null)
  const pick = k => { (onWho || setOwn)(k) }
  const jump = id => { const el = root.current?.querySelector('#plc-' + id); if (!el) return; el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }) }
  return <article className="plc plc-doc" ref={root}>
    <div className="plc-tabs" role="tablist" aria-label="Choose a policy">{Object.entries(POLICY).map(([k, x]) => <button key={k} type="button" role="tab" aria-selected={who === k} className={who === k ? 'on' : ''} onClick={() => pick(k)}>{x.tab}</button>)}</div>
    <header className="plc-head"><H>{d.title}</H><p>{d.lead}</p></header>
    <PolicyFacts who={who} />
    <div className="plc-cols">
      <nav className="plc-toc" aria-label="On this page"><b>On this page</b>{d.parts.map(([id, , t]) => <button key={id} type="button" onClick={() => jump(id)}>{t}</button>)}</nav>
      <div className="plc-parts" key={who}>{d.parts.map((p, i) => <Part key={p[0]} p={p} n={i + 1} pre="plc-" />)}
        {children && <div className="plc-next">{children}</div>}
        <p className="plc-ver">Everymarkt (everymarkt.com) is a marketplace for everything, serving buyers and sellers in Bangladesh and Europe.<br />{POLICY_VERSION}</p></div>
    </div>
  </article>
}

// topics: ['payment', …] shows only those parts, with a button for the full policy. No topics = the full policy at once.
export function PolicySheet({ who = 'buyer', topics, onClose }) {
  const [full, setFull] = useState(!topics?.length), box = useRef(null), close = useRef(onClose)
  close.current = onClose
  const d = POLICY[who1(who)], parts = full ? [] : d.parts.filter(p => topics.includes(p[0])), title = full ? 'Everymarkt policies' : parts.length === 1 ? parts[0][2] : d.title
  useEffect(() => {
    const back = document.activeElement, prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; box.current?.focus()
    const k = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return close.current() }
      if (e.key !== 'Tab' || !box.current) return // Tab stays inside the sheet
      const f = [...box.current.querySelectorAll('button,a[href]')].filter(x => x.offsetParent), a = f[0], z = f[f.length - 1]
      if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z?.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus() }
    }
    document.addEventListener('keydown', k, true)
    return () => { document.removeEventListener('keydown', k, true); document.body.style.overflow = prev; back?.focus?.({ preventScroll: true }) }
  }, [])
  useEffect(() => { box.current?.querySelector('.plc-body')?.scrollTo(0, 0) }, [full])
  return createPortal(<div className="plc plc-bg" onClick={e => { if (e.target === e.currentTarget) close.current() }}>
    <div className={'plc-sheet' + (full ? ' full' : '')} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
      <div className="plc-bar"><b>{title}</b><button type="button" className="plc-x" aria-label="Close" onClick={() => close.current()}><I n="x" /></button></div>
      <div className="plc-body">{full ? <PolicyDoc who={who} h="h2" /> : <>{parts.map(p => <Part key={p[0]} p={parts.length === 1 ? [p[0], p[1], '', p[3]] : p} />)}<button type="button" className="plc-more" onClick={() => setFull(true)}>Read the full {d.title}<I n="chev" /></button></>}</div>
    </div>
  </div>, document.body)
}
// One line that keeps its own sheet, so any screen can use it without extra state
export function PolicyLink({ who = 'buyer', topics, className = 'plc-a', onOpen, children }) {
  const [on, setOn] = useState(false), off = useCallback(() => setOn(false), [])
  return <><button type="button" className={className} onClick={() => (onOpen ? onOpen() : setOn(true))}>{children || POLICY[who1(who)].title}</button>{on && <PolicySheet who={who} topics={topics} onClose={off} />}</>
}
// more = for a new account: also the content rules and the privacy policy (they open in a new tab, so a half-filled form is not lost)
export const PolicyAgree = ({ who = 'buyer', act, more }) => <p className="plc plc-agree">By {act} you agree to the Everymarkt <PolicyLink who={who} />{more && <> and the <a className="plc-a" href="/content-rules" target="_blank" rel="noopener">Content rules</a>. Read how we use your data in the <a className="plc-a" href="/privacy" target="_blank" rel="noopener">Privacy Policy</a></>}.</p>

// ---------------- footer of the store ----------------
// cols: [[title, [[label, onClick | '/address'], …]], …]
export function SiteFooter({ cols, onTop }) {
  return <footer className="plc plc-foot">
    <button type="button" className="plc-top" onClick={onTop}><I n="up" />Back to top</button>
    <div className="plc-fcols">{cols.map(([t, l]) => <div key={t}><h2>{t}</h2><ul>{l.filter(Boolean).map(([x, to, href]) => <li key={x}>{typeof to === 'string' ? <a href={to}>{x}</a> : href ? <a {...link(href, to)}>{x}</a> : <button type="button" onClick={to}>{x}</button>}</li>)}</ul></div>)}</div>
    <p className="plc-legal"><span className="plc-wm"><b>Every</b>markt</span><span>© {new Date().getFullYear()} Everymarkt</span></p>
  </footer>
}