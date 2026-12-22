// Everymarkt · the parts of the product form that depend on the category: product type, sizes and colours with their own
// price and stock, description, highlights and details. Used by the Seller Centre and the admin (lazy pages, not the store).
import { useId, useState } from 'react'
import './productFields.css'
import { TYPES, LIM, typeOf, axesFor, rowsOf, usesOptions, totalStock, cleanValue, combos } from './catalog.js'
import { isColour, swatch } from './options.js'

const Dot = ({ c }) => { const s = swatch(c); return s ? <i className="pxf-dot" style={{ background: s }} aria-hidden="true" /> : null }

export function TypePicker({ x, set }) {
  return <label className="pxf-f"><span>Product type <em>decides which sizes and details you see</em></span>
    <select value={x.type} onChange={e => { const k = e.target.value; set(o => ({ ...o, type: k, picked: true, axes: axesFor(k, o.axes) })) }}>{TYPES.map(t => <option key={t.k} value={t.k}>{t.n}</option>)}</select></label>
}

// one kind of option (Colour, Size, …): tap ready-made values or type your own
function Axis({ a, groups, set, locked, extra }) {
  const [t, setT] = useState(''), id = useId()
  const own = a.v.filter(v => !groups.some(g => g.includes(v)))
  const put = v => set(o => ({ ...o, axes: o.axes.map(b => b.n !== a.n ? b : { ...b, v: v(b.v) }) }))
  const tog = val => put(l => l.includes(val) ? l.filter(y => y !== val) : l.length >= LIM.perAxis ? l : [...l, val])
  const add = () => {
    const l = t.split(/[,\n]/).map(cleanValue).filter(Boolean); if (!l.length) return
    put(v => { const n = [...v]; l.forEach(y => { if (n.length < LIM.perAxis && !n.some(z => z.toLowerCase() === y.toLowerCase())) n.push(groups.flat().find(g => g.toLowerCase() === y.toLowerCase()) || y) }); return n }); setT('')
  }
  const off = locked && !a.v.length
  return <div className={'pxf-ax' + (off ? ' off' : '')}>
    <div className="pxf-axh"><b>{a.n}</b>{a.v.length > 0 && <small>{a.v.length} selected</small>}{a.v.length > 0 && <button type="button" className="pxf-lk" onClick={() => put(() => [])}>Clear</button>}</div>
    {off ? <small className="pxf-mut">You already use 2 kinds of options. Clear one to use {a.n.toLowerCase()}.</small> : <>
      {[...groups, own].map((g, i) => g.length > 0 && <div className="pxf-chips" key={i} role="group" aria-label={a.n}>{g.map(v => <button type="button" key={v} className={a.v.includes(v) ? 'on' : ''} aria-pressed={a.v.includes(v)} onClick={() => tog(v)}>{isColour(a.n) && <Dot c={v} />}{v}</button>)}</div>)}
      <div className="pxf-own"><input id={id} value={t} maxLength={200} placeholder={`Other ${a.n.toLowerCase()}${extra ? ' (e.g. ' + extra + ')' : ''}`} aria-label={`Add your own ${a.n.toLowerCase()}`} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} /><button type="button" disabled={!t.trim()} onClick={add}>Add</button></div></>}
  </div>
}

const EX = { Shade: 'Ruby red 01', Model: 'iPhone 15, Galaxy A15', Scent: 'Rose, Oud', Flavour: 'Mango', Type: 'For dry skin', Colour: 'Bottle green' }
export function OptionsEditor({ x, set, price, photos = [], stockOptional }) {
  const t = typeOf(x.type), used = x.axes.filter(a => a.v.length), rows = rowsOf(x), on = rows.filter(r => !r.off), [bulk, setBulk] = useState(''), [bp, setBp] = useState('')
  const row = (label, k, v) => set(o => ({ ...o, rows: { ...o.rows, [label]: { p: '', s: '', off: false, ...o.rows[label], [k]: v } } }))
  const all = (k, v) => set(o => { const r = { ...o.rows }; combos(o.axes).forEach(c => { const q = { p: '', s: '', off: false, ...r[c.label] }; if (!q.off) r[c.label] = { ...q, [k]: v } }); return { ...o, rows: r } })
  const cx = used.find(a => isColour(a.n)), pics = photos.map((u, i) => [u, i]).filter(p => p[0])
  const groupsOf = n => t.axes.find(a => a[0] === n)?.[1] || []
  return <div className="pxf-opt">
    {x.legacy && !used.length && <p className="pxf-note">This product has these options now: <b>{x.legacy.join(', ')}</b>. They stay as they are until you choose sizes or colours below.</p>}
    {x.axes.map(a => <Axis key={a.n} a={a} groups={groupsOf(a.n)} set={set} locked={used.length >= 2} extra={EX[a.n]} />)}
    {used.length > 2 && <p className="pxf-er" role="alert">Use at most 2 kinds of options. Clear one of them.</p>}
    {used.length > 0 && used.length <= 2 && <>
      {cx && pics.length > 1 && <div className="pxf-pics"><b>Photo for each {cx.n.toLowerCase()} <em>optional: customers see this photo when they choose it</em></b>
        {cx.v.map(c => <div key={c}><span><Dot c={c} />{c}</span><span className="pxf-th" role="group" aria-label={'Photo for ' + c}>{pics.map(([u, i]) => <button type="button" key={i} aria-label={'Photo ' + (i + 1)} aria-pressed={x.pics[c] === i} className={x.pics[c] === i ? 'on' : ''} onClick={() => set(o => { const p = { ...o.pics }; if (p[c] === i) delete p[c]; else p[c] = i; return { ...o, pics: p } })}><img src={u} alt="" /></button>)}</span></div>)}</div>}
      <div className="pxf-vh"><b>Price and stock for each option</b><small>{on.length} option{on.length === 1 ? '' : 's'} · {totalStock(x)} in stock{rows.length > LIM.combos ? ` · too many, the limit is ${LIM.combos}` : ''}</small></div>
      <div className="pxf-bulk"><label>Same stock for all<span><input type="number" inputMode="numeric" min="0" step="1" value={bulk} onChange={e => setBulk(e.target.value)} /><button type="button" disabled={bulk === ''} onClick={() => { all('s', bulk); setBulk('') }}>Set</button></span></label>
        <label>Same price for all<span><input type="number" inputMode="decimal" min="0" step="0.01" value={bp} onChange={e => setBp(e.target.value)} /><button type="button" disabled={bp === ''} onClick={() => { all('p', bp); setBp('') }}>Set</button></span></label></div>
      <div className="pxf-tb" role="table" aria-label="Options"><div className="pxf-tr hd" role="row"><span>Option</span><span>Price (৳)</span><span>Stock{stockOptional ? '' : ' *'}</span><span>Sell</span></div>
        {rows.slice(0, LIM.combos).map(r => <div className={'pxf-tr' + (r.off ? ' off' : '')} role="row" key={r.label}><span className="l">{r.o.map(([n, v]) => isColour(n) ? <Dot key={n} c={v} /> : null)}{r.label}</span>
          <input type="number" inputMode="decimal" min="0" step="0.01" disabled={r.off} placeholder={+price > 0 ? String(price) : 'Main'} aria-label={'Price of ' + r.label} value={r.p} onChange={e => row(r.label, 'p', e.target.value)} />
          <input type="number" inputMode="numeric" min="0" step="1" disabled={r.off} placeholder={stockOptional ? '∞' : '0'} aria-label={'Stock of ' + r.label} value={r.s} onChange={e => row(r.label, 's', e.target.value)} />
          <label className="c"><input type="checkbox" checked={!r.off} aria-label={'Sell ' + r.label} onChange={e => row(r.label, 'off', !e.target.checked)} /></label></div>)}</div>
      <small className="pxf-mut">Leave a price empty to use the main price. Switch off combinations you do not have.</small></>}
  </div>
}

export function TextEditor({ x, set, required, bad }) {
  const n = x.desc.trim().length
  return <div className="pxf-opt">
    <label className="pxf-f"><span>Description{required ? ' *' : ''} <em>{n}/{LIM.desc}</em></span>
      <textarea rows={6} maxLength={LIM.desc} value={x.desc} aria-invalid={bad} placeholder={'What is it? Who is it for? What is it made of? Why is it good?\n\nExample: Soft cotton panjabi for Eid and Friday prayers. Light, breathable fabric with fine embroidery on the collar.'} onChange={e => { const v = e.target.value; set(o => ({ ...o, desc: v })) }} />
      {required && n > 0 && n < LIM.descMin && <small className="pxf-mut">{LIM.descMin - n} more characters</small>}</label>
    <div className="pxf-f"><span>Highlights <em>short points shown first, up to {LIM.points}</em></span>
      {x.pts.map((p, i) => <div className="pxf-pt" key={i}><input value={p} maxLength={LIM.point} placeholder={['e.g. 100% cotton, soft on skin', 'e.g. Colour does not fade', 'e.g. Free size, fits up to 44 inch'][i] || 'Another point'} aria-label={'Highlight ' + (i + 1)} onChange={e => { const v = e.target.value; set(o => ({ ...o, pts: o.pts.map((q, k) => k === i ? v : q) })) }} />{x.pts.length > 1 && <button type="button" aria-label={'Remove highlight ' + (i + 1)} onClick={() => set(o => ({ ...o, pts: o.pts.filter((_, k) => k !== i) }))}>×</button>}</div>)}
      {x.pts.length < LIM.points && <button type="button" className="pxf-lk add" onClick={() => set(o => ({ ...o, pts: [...o.pts, ''] }))}>+ Add a point</button>}</div>
  </div>
}

// a choice list with "Other…" that turns into a text box
function Choice({ label, list, v, onChange }) {
  const [own, setOwn] = useState(false), other = own || (v !== '' && !list.includes(v))
  return <>{<select aria-label={label} value={other ? '~' : v} onChange={e => { const k = e.target.value; if (k === '~') { setOwn(true); onChange('') } else { setOwn(false); onChange(k) } }}><option value="">Select…</option>{list.map(l => <option key={l}>{l}</option>)}<option value="~">Other…</option></select>}
    {other && <input value={v} maxLength={80} placeholder="Type it here" aria-label={label + ', own text'} onChange={e => onChange(e.target.value)} />}</>
}
export function DetailsEditor({ x, set, required }) {
  const t = typeOf(x.type), put = (k, v) => set(o => ({ ...o, d: { ...o.d, [k]: v } })), [more, setMore] = useState(false)
  // required ones first, then the ones already filled in; the rest folds away on a long list
  const must = t.f.filter(f => f[2]?.r), rest = t.f.filter(f => !f[2]?.r), open = more || rest.length <= 4, show = open ? rest : rest.filter((f, i) => i < 4 || x.d[f[0]])
  const field = ([label, kind, o = {}]) => <label className={'pxf-f' + (kind === 'long' ? ' w' : '')} key={t.k + label}><span>{label}{o.r && required ? ' *' : ''}</span>
    {Array.isArray(kind) ? <Choice label={label} list={kind} v={x.d[label] || ''} onChange={v => put(label, v)} />
      : kind === 'long' ? <textarea rows={3} maxLength={1000} placeholder={o.ph} value={x.d[label] || ''} onChange={e => put(label, e.target.value)} />
        : <input type={kind === 'date' ? 'date' : 'text'} maxLength={120} placeholder={o.ph} value={x.d[label] || ''} onChange={e => put(label, e.target.value)} />}</label>
  const sx = t.chart && x.axes.find(a => /size/i.test(a.n) && a.v.length)
  return <div className="pxf-opt"><div className="pxf-g">{must.map(field)}{show.map(field)}</div>
    {!open && rest.length > show.length && <button type="button" className="pxf-lk add" onClick={() => setMore(true)}>+ {rest.length - show.length} more details</button>}
    {sx && <div className="pxf-ch"><b>Size guide <em>in inches, optional but fewer returns</em></b><div className="pxf-sc"><table><thead><tr><th>Size</th>{t.chart.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>{sx.v.map(s => <tr key={s}><th>{s}</th>{t.chart.map(c => <td key={c}><input inputMode="decimal" maxLength={12} aria-label={`${c} for ${s}`} value={x.chart[s]?.[c] || ''} onChange={e => { const v = e.target.value; set(o => ({ ...o, chart: { ...o.chart, [s]: { ...o.chart[s], [c]: v } } })) }} /></td>)}</tr>)}</tbody></table></div></div>}
  </div>
}
export { usesOptions, totalStock }
