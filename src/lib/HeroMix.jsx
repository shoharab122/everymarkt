// Everymarkt store · the banner slide with real products: cut out of their photos and standing together on little stages.
// It makes itself from what is live (another group on every visit) and joins the banner only when the pictures are ready,
// so the first picture of the page never waits for it. It is off until the admin switches it on (Home banner): the banner shows what the admin uploads, nothing else.
import { useEffect, useState } from 'react'
import { ask, have, toneOf } from './tone.js'
import { lookOf } from './looks.js'

const PX = () => Math.round(330 * Math.min(2, window.devicePixelRatio || 1)) // the same size as the big cards use: the work is done only once
const pic = p => p.image_url || (Array.isArray(p.images) ? p.images.find(Boolean) : '') || ''
let last = null // kept for as long as the page is open, so coming back to Home shows it at once
const still = () => (last && last.every(x => have(x.url, x.px)) ? last : (last = null))

// order: the store's mix → [{ id, src, r }] three or four products of different kinds, or null while there are none
export function useHeroMix(order, off) {
  const [items, setItems] = useState(still), few = order.length < 6
  useEffect(() => {
    if (off || few || last || navigator.connection?.saveData) return
    const seen = new Map(), l = []
    for (const p of order) { const x = lookOf(p), k = x.g + x.s; if (l.length < 14 && x.g && p.is_active !== false && +p.stock !== 0 && pic(p) && (toneOf(pic(p))?.t || 'cut') === 'cut' && (seen.get(k) || 0) < 2) { seen.set(k, (seen.get(k) || 0) + 1); l.push([p, k, seen.get(k)]) } }
    l.sort((a, b) => a[2] - b[2]) // one of every kind before a second one
    const need = window.innerWidth < 600 ? 3 : 4 // a phone shows three
    let stop = null, on = true, i = 0; const good = [], legs = []
    const next = () => {
      if (!on) return
      if (good.length >= need || i >= l.length) { // products that stand by themselves first; legs that run out of the photo only when there are too few
        const all = good.length > 2 ? good : [...good, ...legs], r = [], used = new Set(); for (const n of [1, 2]) for (const x of all) if (r.length < 4 && !r.includes(x) && (n === 2 || !used.has(x.k))) { r.push(x); used.add(x.k) }
        if (r.length > 2) { last = r; setItems(r) } return
      }
      const [p, k] = l[i++], url = pic(p), px = PX(); stop = ask(url, px, a => { if (a?.src) (a.top ? legs : good).push({ id: String(p.id), k, url, px, src: a.src, r: a.r || 1 }); next() })
    }
    const t = setTimeout(next, 1500)
    return () => { on = false; clearTimeout(t); stop?.() }
  }, [few, off]) // eslint-disable-line react-hooks/exhaustive-deps -- chosen once per visit
  return off ? null : items
}

export function HeroMix({ items, on, go }) {
  const l = [...items].sort((a, b) => a.r - b.r), w = l.length > 3 ? [l[2], l[0], l[1], l[3]] : [l[1], l[0], l[2]] // the tallest in the middle, the widest at the side
  return <>
    <div className="bt hx-t"><h3><span>Everything you need,</span><span>from shops you trust</span></h3><p className="bsub">Cash on delivery. Check before you accept.</p><button type="button" className="bshop" tabIndex={on ? 0 : -1} onClick={e => { e.stopPropagation(); go() }}>Shop now<i>↗</i></button></div>
    <div className={'hx-s n' + w.length} aria-hidden="true">{w.map((x, k) => <span className={'hx-i i' + k} key={x.id}><img src={x.src} alt="" decoding="async" draggable="false" /><i /></span>)}</div>
  </>
}
