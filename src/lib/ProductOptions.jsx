// Everymarkt store · choose colour / size on the product page, and everything the seller wrote about the product
import { useState } from 'react'
import './productOptions.css'
import { axesOf, chartOf, detailsOf, isColour, optStock, picIndex, stateOf, swatch, matches } from './options.js'

// sel: { Colour: 'Red' } · ask: the customer pressed "Add to cart" before choosing everything
export function OptionPicker({ p, sel, onPick, ask, lowAt = 5 }) {
  const [guide, setGuide] = useState(false), axes = axesOf(p), chart = chartOf(p), imgs = (p.images || []).filter(Boolean)
  return <div className="pox">{axes.map((a, k) => {
    const cur = sel[a.n], col = isColour(a.n), need = ask && !cur, sized = /size/i.test(a.n)
    return <div className={'pox-a' + (need ? ' need' : '')} key={a.n}>
      <div className="pox-h"><span>{a.n}: <b>{cur || <em>{need ? 'please choose' : 'choose'}</em>}</b></span>{chart && sized && <button type="button" onClick={() => setGuide(v => !v)} aria-expanded={guide}>Size guide</button>}</div>
      <div className={'pox-l' + (col ? ' col' : '')} role="radiogroup" aria-label={a.n}>{a.v.map(v => {
        const other = k ? { ...sel } : {}; delete other[a.n] // the first option (colour) is crossed out only when all of it is gone
        const st = stateOf(p, other, a.n, v), pic = col ? picIndex(p, v) : -1, sw = col ? swatch(v) : ''
        return <button type="button" key={v} role="radio" aria-checked={cur === v} aria-label={v + (st === 'out' ? ', sold out' : st === 'no' ? ', not available with your other choice' : '')} title={v} className={(cur === v ? 'on ' : '') + st + (pic >= 0 ? ' pic' : '')} onClick={() => onPick(a.n, v)}>
          {pic >= 0 ? <img src={imgs[pic]} alt="" loading="lazy" decoding="async" /> : sw ? <i style={{ background: sw }} /> : null}<span>{v}</span></button>
      })}</div>
      {guide && chart && sized && <div className="pox-g"><SizeChart c={chart} cur={cur} /></div>}
    </div> })}
    {(() => { const m = matches(p, sel), full = axes.every(a => sel[a.n]), s = full && m[0] ? optStock(m[0]) : null; return full && s === 0 ? <p className="pox-s out" role="status">{m[0].label} is sold out. Choose another option.</p> : s != null && s <= lowAt ? <p className="pox-s" role="status">Only {s} left in {m[0].label}</p> : null })()}
  </div>
}
const SizeChart = ({ c, cur }) => <div className="pox-sc"><table><caption>Size guide (inches)</caption><thead><tr><th scope="col">Size</th>{c.cols.map(x => <th scope="col" key={x}>{x}</th>)}</tr></thead><tbody>{c.rows.map(r => <tr key={r[0]} className={r[0] === cur ? 'on' : ''}><th scope="row">{r[0]}</th>{c.cols.map((x, i) => <td key={x}>{r[i + 1] || '–'}</td>)}</tr>)}</tbody></table></div>

const day = v => { const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T00:00:00') : null; return d && !isNaN(d) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : v }
export function ProductInfo({ p, points = [] }) {
  const [more, setMore] = useState(false), d = detailsOf(p), chart = chartOf(p), text = String(p.description || '').trim(), long = text.length > 420 || text.split('\n').length > 8
  const rows = [...(p.brand ? [['Brand', p.brand]] : []), ...d]
  if (!text && !points.length && !d.length) return null
  return <div className="dsc pox-i">
    {points.length > 0 && <section><h5>{text || d.length ? 'Highlights' : 'Description'}</h5><ul className="ck">{points.map((f, i) => <li key={i}>{f}</li>)}</ul></section>}
    {text && <section><h5>Description</h5><p className={'pox-t' + (long && !more ? ' cut' : '')}>{text}</p>{long && <button type="button" className="pox-m" onClick={() => setMore(v => !v)} aria-expanded={more}>{more ? 'Show less' : 'Read more'}</button>}</section>}
    {d.length > 0 && <section><h5>Product details</h5><dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{day(v)}</dd></div>)}</dl></section>}
    {chart && <section><h5>Size guide</h5><SizeChart c={chart} /></section>}
  </div>
}
