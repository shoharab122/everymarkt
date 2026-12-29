// Everymarkt store · the big colour cards and the small cards with four pictures on the home page.
// What is on them is decided in looks.js; their colours and the cut-out products come from the photos (cut.js).
import { memo, useEffect, useRef, useState } from 'react'
import './looks.css'
import { ask, grey, have, paint, toneOf } from './tone.js'
import { CARD, LARGE, small } from './small.js'
import { pathTo } from './pages.js'
import { link } from './link.js'

const taka = n => '৳' + Number(n).toLocaleString('en-IN')
const sharp = () => Math.min(2, window.devicePixelRatio || 1)
// calls f once when the card comes near the screen
let io; const near = new WeakMap()
const whenNear = (el, f) => {
  if (typeof IntersectionObserver === 'undefined') { f(); return () => {} }
  io ||= new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { const g = near.get(e.target), b = e.boundingClientRect; near.delete(e.target); io.unobserve(e.target); g?.(b.top < innerHeight && b.left < innerWidth && b.bottom > 0 && b.right > 0) } }, { rootMargin: '420px 260px' })
  near.set(el, f); io.observe(el); return () => { near.delete(el); io.unobserve(el) }
}

// One photo: a scene is shown as it is, a product on white is shown cut out. Nothing is loaded before it comes near the screen.
// On a slow connection the photo itself is shown first; its colours follow. An empty tile is never kept waiting for the colours.
export function Shot({ src, size, onTone }) {
  const px = Math.round(size * sharp()), first = toneOf(src), [r, setR] = useState(() => have(src, px) || (first?.t === 'scene' ? { tone: first } : undefined)), box = useRef(null), stop = useRef(null), [plain, setPlain] = useState(false)
  useEffect(() => { if (r !== undefined || !box.current) return; let t = 0; const un = whenNear(box.current, seen => { t = setTimeout(setPlain, 900, true); stop.current = ask(src, px, a => { clearTimeout(t); onTone(a?.tone.t === 'cut' && !a.src ? null : a?.tone || null); setR(a) }, seen) }); return () => { un(); clearTimeout(t); stop.current?.() } }, []) // eslint-disable-line react-hooks/exhaustive-deps -- a new photo is a new element (key)
  return r === undefined ? <i ref={box}>{plain && <img src={small(src, px > CARD ? LARGE : CARD)} alt="" decoding="async" draggable="false" />}</i> : <img src={r?.src || small(src, px > CARD ? LARGE : CARD)} className={r?.src ? 'ct' : undefined} alt="" loading={r?.src ? 'eager' : 'lazy'} decoding="async" draggable="false" />
}

export const BigCard = memo(function BigCard({ c, go }) {
  const [tone, setTone] = useState(() => toneOf(c.pic)), sub = c.sub || 'From ' + taka(c.from), dull = tone?.t === 'scene' && grey(tone.c), kind = dull ? 'sc du' : tone?.t === 'scene' ? 'sc' : tone ? 'cu' : 'no'
  const href = pathTo(c.to), A = href ? 'a' : 'button'
  return <A className={'lkb ' + kind} style={kind === 'sc' ? paint(tone.c) : { '--a': c.tint[0], '--b': c.tint[dull ? 0 : 1], '--t': '#fff' }} aria-label={c.title + '. ' + sub} {...link(href, () => go(c.to))}>
    <span className="lkb-p" key={c.pic}><Shot src={c.pic} size={330} onTone={setTone} /></span>
    <span className="lkb-t"><b>{c.title}</b><small>{sub}</small></span>
  </A>
})

const Tile = memo(function Tile({ t, go }) {
  const [tone, setTone] = useState(() => toneOf(t.pic)), note = t.note || (t.from != null ? 'From ' + taka(t.from) : taka(t.price))
  const href = pathTo(t.to), A = href ? 'a' : 'button'
  return <A className="lkq-i" aria-label={t.label + ', ' + note} {...link(href, () => go(t.to))}>
    <span className={'lkq-p' + (tone?.t === 'cut' ? ' cu' : '')} key={t.pic}><Shot src={t.pic} size={180} onTone={setTone} /></span>
    <b>{t.label}</b><small>{note}</small>
  </A>
})

export const SmallCard = memo(function SmallCard({ c, go, i }) {
  const href = pathTo(c.to), A = href ? 'a' : 'button'
  return <section className={'lkq h' + (i % 8)}><A className="lkq-h" {...link(href, () => go(c.to))}><h3>{c.title}</h3><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></A>
    <div className={'lkq-g n' + c.tiles.length}>{c.tiles.map(t => <Tile key={t.id} t={t} go={go} />)}</div></section>
})

// While the products are still on their way (very first visit): the same row in grey, so nothing jumps when they come
export const WaitCards = () => <div className="lkq-r wt" style={{ '--n': 4 }} aria-hidden="true">{[0, 1, 2, 3].map(i => <section key={i} className="lkq"><span className="lkq-h"><h3>&nbsp;</h3></span><div className="lkq-g n4">{[0, 1, 2, 3].map(k => <span key={k} className="lkq-i"><span className="lkq-p" /><b>&nbsp;</b><small>&nbsp;</small></span>)}</div></section>)}</div>
