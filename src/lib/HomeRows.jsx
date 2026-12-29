// Everymarkt store · "Top beauty brands" and "Shops to explore" on the home page, and the brand row inside a beauty category.
// Which brands there are is decided in brands.js; which shops come first and what is on their card, here.
import { memo, useState, useSyncExternalStore } from 'react'
import './homerows.css'
import { Shot } from './LookCards.jsx'
import { getBrandCfg, onBrandCfg } from './brandCfg.js'
import { lookOf, nameOfLook } from './looks.js'
import { toneOf } from './tone.js'
import { small } from './small.js'

export const useBrandCfg = () => useSyncExternalStore(onBrandCfg, getBrandCfg)
const LOW = { fetchpriority: 'low' } // what is on the screen goes first
const many = n => n.toLocaleString('en-IN') + (n === 1 ? ' product' : ' products')
const long = n => (n.length > 15 ? ' l3' : n.length > 10 ? ' l2' : '')
const src = p => p.image_url || p.images?.[0] || ''
const Arrow = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
// the name of the brand in our own letters, or the logo that Admin has added. A logo that does not load makes room for the name again.
function Name({ b }) {
  const [bad, setBad] = useState(false)
  return b.logo && !bad ? <img className="embr-l" src={small(b.logo)} alt={b.n} loading="lazy" decoding="async" draggable="false" onError={() => setBad(true)} /> : <b className={'embr-n' + long(b.n)}>{b.n}</b>
}
const BrandCard = memo(function BrandCard({ b, go }) {
  const s = src(b.pics[0]), [tone, setTone] = useState(() => toneOf(s))
  return <button type="button" className="embr-i" aria-label={`${b.n}, ${many(b.count)}`} onClick={() => go(b)}>
    <span className={'embr-p' + (tone?.t === 'cut' ? ' cu' : '')} key={s}><Shot src={s} size={180} onTone={setTone} /></span>
    <span className="embr-t"><Name b={b} /><small>{many(b.count)}</small></span>
  </button>
})
export const BrandRow = memo(function BrandRow({ list, go }) {
  if (list.length < 3) return null
  const l = list.slice(0, list.length >= 12 ? 12 : list.length >= 6 ? 6 : list.length)
  return <section className="embr" aria-label="Top beauty brands"><div className="embr-h"><h2>Top beauty brands</h2><p>Find your favourites in skin care, make-up and hair care</p></div>
    <div className={'embr-g' + (l.length < 6 ? ' few' : '')}>{l.map(b => <BrandCard key={b.k} b={b} go={go} />)}</div></section>
})
// inside a category: tap a brand to see only that brand, tap again to see everything
export const BrandPick = memo(function BrandPick({ title, list, on, toggle }) {
  if (list.length < 3) return null
  return <section className="embr in" aria-label={title}><div className="embr-h"><h2>{title}</h2></div>
    <div className="embr-w">{list.map(b => <button type="button" key={b.k} className={'embr-c' + (on.includes(b.n) ? ' on' : '')} aria-pressed={on.includes(b.n)} aria-label={`${b.n}, ${many(b.count)}`} onClick={() => toggle(b.n)}><Name b={b} /><small>{b.count}</small></button>)}</div></section>
})

// ---------- shops ----------
// Shops with products first, the biggest offer first; a shop that is still empty waits at the end.
// order: the store's mix, so the photos on the cards are other ones on every visit
export function shopCards(shops, order, isOut = () => false) {
  const m = new Map()
  for (const p of order) {
    if (!p.shop_id || p.is_active === false || isOut(p)) continue
    let x = m.get(p.shop_id); if (!x) m.set(p.shop_id, x = { n: 0, by: new Map(), all: [] })
    const g = lookOf(p).g; x.n++; x.by.set(g, (x.by.get(g) || 0) + 1); if (src(p)) x.all.push([g, src(p)])
  }
  const full = [], empty = []
  for (const s of Object.values(shops || {})) {
    if (!s?.id || !s.name) continue
    const x = m.get(s.id); if (!x || !x.all.length) { empty.push(s); continue }
    const pics = [], kinds = new Set(); for (const [g, u] of x.all) if (pics.length < 3 && !kinds.has(g) && !pics.includes(u)) { pics.push(u); kinds.add(g) } // three different kinds of products when the shop has them
    for (const [, u] of x.all) if (pics.length < 3 && !pics.includes(u)) pics.push(u)
    full.push({ s, n: x.n, pics, what: [...x.by].filter(([g]) => g).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => nameOfLook(g)).join(' · ') || s.city || '' })
  }
  return { full: full.sort((a, b) => b.n - a.n), empty: empty.sort((a, b) => (b.logo_url ? 1 : 0) - (a.logo_url ? 1 : 0)).slice(0, 16) }
}
const Mark = ({ s }) => (s.logo_url ? <img {...LOW} src={small(s.logo_url)} alt="" loading="lazy" decoding="async" draggable="false" /> : <i>{String(s.name).trim().charAt(0).toUpperCase()}</i>)
const ShopCard = memo(function ShopCard({ x, open }) {
  const { s, n, pics, what } = x
  return <button type="button" className="emsh" aria-label={`${s.name}, ${many(n)}`} onClick={() => open(s)}>
    <span className={'emsh-c n' + pics.length}>{pics.map(u => <span key={u}><img {...LOW} src={small(u)} alt="" loading="lazy" decoding="async" draggable="false" /></span>)}</span>
    <span className="emsh-l"><Mark s={s} /></span>
    <span className="emsh-t"><b>{s.name}</b><small>{what}</small></span>
    <span className="emsh-f"><em>{many(n)}</em><u>Visit shop<Arrow /></u></span>
  </button>
})
// Row: the rail with arrows from the store (App.jsx)
export const ShopRow = memo(function ShopRow({ full, empty, open, Row }) {
  if (!full.length && !empty.length) return null
  return <section className="hsr" id="hm-shops"><div className="sec"><span>Shops to explore</span></div>
    {full.length > 0 && <div className="emsh-r"><Row n={full.length}>{full.map(x => <ShopCard key={x.s.id} x={x} open={open} />)}</Row></div>}
    {empty.length > 0 && <>{full.length > 0 && <p className="emsh-n">New on Everymarkt, products are on the way</p>}<div className="hs-row">{empty.map(s => <button key={s.id} type="button" className="hs" onClick={() => open(s)}><span><Mark s={s} /></span><b>{s.name}</b></button>)}</div></>}
  </section>
})
