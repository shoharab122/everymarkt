// Everymarkt · "Add many products": one screen for the Seller Centre and the admin (loaded only when it is opened).
// Three ways in: many photos at once, an Excel / CSV file, or a typed or pasted list. They can be mixed.
// The screen that uses it decides the rules (how many photos, what is required) and does the uploading and saving.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './bulk.css'
import { TypePicker, OptionsEditor, TextEditor, DetailsEditor } from './ProductFields.jsx'
import { combos, guessType, LIM, startExtras, typeOf, usesOptions } from './catalog.js'
import { MAX_ROWS, applyShared, axisText, axisOf, catById, fillRow, gaps, gate, isBlank, isLogin, isNet, nameOf, newId, newRow, norm, parseLine, parseText, payload, placePhotos, problems, reflow, rowsFrom, setCat, setName, setText, setType, sharedOf, strangeCats, uuid, withHints, writeText } from './bulk.js'
import { hostOf, linksIn } from './links.js'
import { forgetSites, photoFromLink as fromLink } from './photoLink.js'
import { dropDraft, keepPic, keepRows, readDraft } from './bulkDraft.js'

const DEAD = new Set(['gone', 'page', 'kind', 'big', 'link'])
const MAXP = 4, PAGE = 30, FIELDS = ['name', 'cat', 'price', 'stock', 'c', 's', 'brand', 'desc']
const P = {
  cam: <><rect x="3" y="6" width="18" height="14" rx="3" /><circle cx="12" cy="13" r="3.6" /><path d="M8.5 6l1.4-2.2h4.2L15.5 6" /></>,
  xls: <><rect x="4" y="3" width="16" height="18" rx="2.5" /><path d="M4 9h16M4 15h16M10 9v12" /></>,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  plus: <path d="M12 5v14M5 12h14" />, same: <><path d="M4 7h16M4 12h10M4 17h7" /><path d="M17 13v7M14 17l3 3 3-3" /></>,
  undo: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>, dl: <><path d="M12 4v11M7 10l5 5 5-5" /><path d="M4 20h16" /></>,
  x: <path d="M6 6l12 12M18 6L6 18" />, chev: <path d="M6 9l6 6 6-6" />, ok: <path d="M5 12.5l4.5 4.5L19 7.5" />, copy: <><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  link: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" /></>, again: <><path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 5v6h-6" /></>,
  bin: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />, star: <path d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7l5.6-.7z" />, pen: <><path d="M4 20l4-1L19 8l-3-3L5 16z" /><path d="M14 7l3 3" /></>, warn: <><path d="M12 4l9.5 16h-19z" /><path d="M12 10v4M12 17h.01" /></>, down: <path d="M12 5v14M6 13l6 6 6-6" />,
}
const Ic = ({ n, s = 18 }) => <svg className="bk-ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
const TITLE = /^(product ?name|name|product|title|price|stock|qty|quantity|category|দাম|নাম|পণ্যের নাম|স্টক)$/i
const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, msg = e => String(e?.message || 'Something went wrong. Please try again.')
const isImg = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name || ''), isTable = f => /\.(xlsx|xlsm|xls|csv|tsv|txt)$/i.test(f.name || '') || /csv|spreadsheet|ms-excel/.test(f.type)
const SLOW = () => { const c = navigator.connection; return !!c && (c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType || '')) }
// a small picture for this screen, so 800 photos do not fill the memory of a phone
async function small(file) {
  try {
    const b = await createImageBitmap(file), k = Math.min(1, 180 / Math.max(b.width, b.height)), c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close?.()
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8))
  } catch { return null }
}
// other photos or another order: a photo that was linked to a colour stays linked to that colour
const withPh = (r, ph) => { const pics = {}; for (const c in r.x.pics) { const i = ph.findIndex(p => p.id === r.ph[r.x.pics[c]]?.id); if (i >= 0) pics[c] = i } return { ...r, ph, x: { ...r.x, pics } } }

// colours / sizes: typed as text, understood when the field is left
function Vals({ v, onSet, ...p }) {
  const [t, setT] = useState(v), was = useRef(v)
  useEffect(() => { if (was.current !== v) { was.current = v; setT(v) } }, [v])
  const go = () => { if (t !== v) { was.current = null; onSet(t) } }
  return <input value={t} onChange={e => setT(e.target.value)} onBlur={go} onKeyDown={e => { if (e.key === 'Enter') go() }} {...p} />
}

const Row = memo(function Row({ r, i, miss, open, sel, cats, a, busy, pull, twice, have, strict, stockNeeded }) {
  const [ln, setLn] = useState(null) // the box for picture links: null = closed
  const f = { 'data-i': i }, need = k => miss.some(m => m.k === k), opt = usesOptions(r.x), full = r.ph.length >= MAXP, sz = axisOf(r.x, 's')?.n || 'Size', on = r.st === 'up', wait = r.st === 'wait', si = r.ph.findIndex(p => p.id === sel), sp = r.ph[si]
  const getLinks = () => { if (a.links(ln, r.k)) setLn(null) }
  const goTo = m => { if (m.k === 'bad') return a.sel(r.ph.find(p => p.st === 'bad')?.id || ''); if (m.k === 'ph') return document.getElementById('bkf' + r.k)?.click(); if (['d', 'desc', 'opt', 'contact'].includes(m.k)) { a.open(r.k, true); const id = r.k; return void setTimeout(() => { const l = [...document.querySelectorAll(`#bkr${id} .bk-more .pxf-f`)].find(e => m.k === 'desc' ? e.querySelector('textarea') : e.querySelector('span')?.textContent.replace(' *', '') === m.t), el = l?.querySelector('select,input,textarea'); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }) } }, 80) } document.querySelector(`.bk [data-i="${i}"][data-f="${m.k}"]`)?.focus() }
  const drop = e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.remove('over'); const id = e.dataTransfer.getData('text/bk'); if (id) a.move(id, r.k); else if (e.dataTransfer.files.length) a.files(e.dataTransfer.files, r.k) }
  return <article id={'bkr' + r.k} className={'bk-row' + (open ? ' open' : '') + (on ? ' up' : '') + (r.err ? ' wrong' : miss.length ? '' : ' fine')} aria-label={`Product ${i + 1}`} aria-busy={on}>
    <fieldset disabled={busy}>
      <div className="bk-ph" onDragOver={e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add('over') }} onDragLeave={e => e.currentTarget.classList.remove('over')} onDrop={drop}>
        {r.ph.map((p, n) => <button type="button" key={p.id} className={'bk-t' + (sel === p.id ? ' on' : '') + (p.st === 'bad' ? ' er' : '')} draggable={p.st === 'ok'} onDragStart={e => { e.dataTransfer.setData('text/bk', p.id); e.dataTransfer.effectAllowed = 'move' }} aria-pressed={sel === p.id} aria-label={`Photo ${n + 1}${n ? '' : ', cover'}${p.st === 'bad' ? ', cannot be used: ' + p.err : ''}`} title={p.st === 'bad' ? p.err : p.name} onClick={() => a.sel(sel === p.id ? '' : p.id)}>
          {p.thumb ? <img src={p.thumb} alt="" loading="lazy" decoding="async" draggable={false} /> : p.st === 'bad' ? <Ic n="warn" /> : <i className="bk-spin" />}{n === 0 && <em>Cover</em>}</button>)}
        {!full && <label className={'bk-t add' + (need('ph') ? ' need' : '')} title="Add photos"><Ic n="plus" s={20} /><input id={'bkf' + r.k} type="file" accept="image/*" multiple aria-label={`Add photos to product ${i + 1}`} onChange={e => { a.files(e.target.files, r.k); e.target.value = '' }} /></label>}
        {!full && ln === null && <button type="button" className="bk-lk bk-ln" onClick={() => setLn('')}><Ic n="link" s={15} />From a link</button>}
      </div>
      {ln !== null && !full && <div className="bk-url"><input type="text" inputMode="url" autoFocus autoComplete="off" aria-label={`Picture link for product ${i + 1}`} placeholder="Paste a picture link: https://…" value={ln} onChange={e => setLn(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); getLinks() } if (e.key === 'Escape') setLn(null) }} /><button type="button" className="bk-b p" disabled={!ln.trim()} onClick={getLinks}>Get photo</button><button type="button" className="bk-b i" aria-label="Close" onClick={() => setLn(null)}><Ic n="x" s={15} /></button></div>}
      {si >= 0 && <div className="bk-pa" role="group" aria-label="What to do with this photo">{sp.st === 'bad' && <p>{sp.err}</p>}{sp.st === 'bad' && sp.link && <button type="button" onClick={() => a.again([sp.id])}><Ic n="again" s={15} />Try again</button>}{si > 0 && <button type="button" onClick={() => a.cover(r.k, sel)}><Ic n="star" s={15} />Cover</button>}{r.b && si > 0 && <button type="button" onClick={() => a.cut(r.k, si)}><Ic n="down" s={15} />Next product starts here</button>}<button type="button" onClick={() => a.unphoto(r.k, sel)}><Ic n="bin" s={15} />Remove</button></div>}
      {pull && si < 0 && <button type="button" className="bk-lk bk-pull" onClick={() => a.pull(r.k)}>Move the next photos up to fill this product</button>}
      <div className="bk-g">
        <label className={'bk-f k-nm' + (need('name') ? ' need' : '')}><span>{i + 1}. Product name</span><input {...f} data-f="name" value={r.name} maxLength={120} autoComplete="off" enterKeyHint="next" placeholder="e.g. Men's leather wallet, black" onChange={e => a.name(r.k, e.target.value)} /></label>
        <label className={'bk-f k-ct' + (need('cat') ? ' need' : '')}><span>Category</span><select {...f} data-f="cat" value={r.cat} onChange={e => a.cat(r.k, e.target.value)}><option value="">{r.catText ? `“${r.catText}”?` : 'Choose'}</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className={'bk-f k-pr' + (need('price') ? ' need' : '')}><span>Price ৳</span><input {...f} data-f="price" value={r.price} inputMode="decimal" maxLength={12} autoComplete="off" enterKeyHint="next" placeholder="0" onChange={e => a.set(r.k, { price: e.target.value.replace(/[^\d.০-৯]/g, '') })} onBlur={e => a.clean(r.k, 'price', e.target.value)} /></label>
        <label className={'bk-f k-st' + (need('stock') ? ' need' : '')}><span>{opt ? 'Stock of each' : 'Stock'}</span><input {...f} data-f="stock" value={r.stock} inputMode="numeric" maxLength={6} autoComplete="off" enterKeyHint="next" placeholder={stockNeeded ? '0' : 'Unlimited'} onChange={e => a.set(r.k, { stock: e.target.value.replace(/[^\d০-৯]/g, '') })} onBlur={e => a.clean(r.k, 'stock', e.target.value)} /></label>
        <label className="bk-f k-co"><span>Colours</span><Vals {...f} data-f="c" v={axisText(r.x, 'c')} onSet={v => a.vals(r.k, 'c', v)} autoComplete="off" enterKeyHint="next" placeholder="Black, Red" /></label>
        <label className="bk-f k-sz"><span>{/s$/.test(sz) ? sz : sz + 's'}</span><Vals {...f} data-f="s" v={axisText(r.x, 's')} onSet={v => a.vals(r.k, 's', v)} autoComplete="off" enterKeyHint="next" placeholder={{ Weight: '500 g, 1 kg', Volume: '50 ml, 100 ml', Storage: '8 + 128 GB', 'Pack size': '1 pc, 10 pcs' }[sz] || 'M, L, XL'} /></label>
      </div>
      <div className="bk-s">
        {on ? <span className="bk-st up"><i className="bk-spin" />Adding…</span> : wait ? <span className="bk-st">Waiting…</span> : r.err ? <span className="bk-st er" role="alert"><Ic n="warn" s={16} />{r.err}</span>
          : miss.length ? <span className="bk-st"><b>Still needs</b>{miss.slice(0, 7).map(m => m.o ? <select key={m.k + m.t} value="" aria-label={`${m.t} of product ${i + 1}`} onChange={e => a.detail(r.k, m.t, e.target.value)}><option value="">{m.t}</option>{m.o.map(o => <option key={o}>{o}</option>)}</select> : <button type="button" key={m.k + m.t} onClick={() => goTo(m)}>{m.t}</button>)}{miss.length > 7 && <span>+{miss.length - 7}</span>}</span> : <span className="bk-st ok"><Ic n="ok" s={16} />Ready{opt ? ` · ${pl(combos(r.x.axes).filter(c => !r.x.rows[c.label]?.off).length, 'option')}` : ''}</span>}
        {(have || twice) && !on && <span className="bk-st dup">{have ? 'Already in the shop' : 'Same name twice'}</span>}
        <span className="bk-a"><button type="button" className="bk-b" aria-expanded={open} onClick={() => a.open(r.k, !open)}><Ic n="pen" s={16} />Details<Ic n="chev" s={15} /></button><button type="button" className="bk-b i" aria-label={`Copy product ${i + 1}`} title="Copy" onClick={() => a.copy(r.k)}><Ic n="copy" s={16} /></button><button type="button" className="bk-b i" aria-label={`Remove product ${i + 1}`} title="Remove" onClick={() => a.remove(r.k)}><Ic n="x" s={16} /></button></span>
      </div>
      {open && <div className="bk-more">
        <div className="bk-2"><label className="bk-f"><span>Brand</span><input value={r.brand} maxLength={60} placeholder="Brand, or No brand" onChange={e => a.set(r.k, { brand: e.target.value })} /></label><label className="bk-f"><span>Tag (optional)</span><input value={r.tag} maxLength={30} placeholder="e.g. New, Best seller" onChange={e => a.set(r.k, { tag: e.target.value })} /></label></div>
        <TypePicker x={r.x} set={fn => a.x(r.k, fn)} />
        <h4>Description</h4>{r.name.trim() && r.x.desc.trim().length < LIM.descMin && <button type="button" className="bk-lk" onClick={() => a.write(r.k)}>Write it for me from the name and details</button>}
        <TextEditor x={r.x} set={fn => a.x(r.k, fn)} required={strict} />
        <h4>Details</h4><DetailsEditor x={r.x} set={fn => a.x(r.k, fn)} required={strict} />
        <h4>Sizes and colours</h4>{opt && <p className="bk-mut">An empty stock box uses the stock of the line{r.stock ? ` (${r.stock})` : ''}.</p>}<OptionsEditor x={r.x} set={fn => a.x(r.k, fn)} price={r.price} photos={r.ph.map(p => p.thumb || null)} stockOptional />
        <div className="bk-fill"><button type="button" className="bk-b" onClick={() => a.below(r.k)}><Ic n="down" s={16} />Use category and details for all products below</button><button type="button" className="bk-b" onClick={() => a.open(r.k, false)}>Close</button></div>
      </div>}
    </fieldset>
  </article>
})

export default function BulkAdd({ cats, shop, names = [], min = 1, strict = false, stockNeeded = false, contact, prepare, upload, save, find, onAdded, onFinish, onClose, say, draftKey, head, ready = '', doneText }) {
  const [rows, setRows] = useState([]), ref = useRef(rows), [per, setPer] = useState(MAXP), [panel, setPanel] = useState(''), [text, setText2] = useState(''), [todo, setTodo] = useState(false), [open, setOpen] = useState(''), [sel, setSel] = useState(''), [undo, setUndo] = useState(null), [draft, setDraft] = useState(null), [lim, setLim] = useState(PAGE), [run, setRun] = useState(null), [res, setRes] = useState(null), [note, setNote] = useState(''), [over, setOver] = useState(false), [rest, setRest] = useState([]), [once, setOnce] = useState({})
  const put = useCallback(fn => { const n = fn(ref.current); if (n !== ref.current) { ref.current = n; setRows(n) } }, [])
  const patch = useCallback((k, fn) => put(l => l.map(r => (r.k === k ? { ...(typeof fn === 'function' ? fn(r) : { ...r, ...fn }) } : r))), [put])
  // a step that can be taken back (removing, pasting over, filling in many lines)
  const step = useCallback((label, fn) => { setUndo({ label, rows: ref.current }); put(fn) }, [put])
  const live = useRef(true), urls = useRef([]), jobs = useRef(new Map()), pg = useRef(null), stop = useRef(''), running = useRef(false), root = useRef(null), again = useRef(null), sayR = useRef(say); sayR.current = say
  if (!pg.current) pg.current = gate(2, 3)
  const ctx = useMemo(() => ({ min, strict, stock: stockNeeded, contact }), [min, strict, stockNeeded, contact])
  const memo1 = useMemo(() => new WeakMap(), [ctx]) // eslint-disable-line react-hooks/exhaustive-deps
  const missOf = useCallback(r => { let p = memo1.get(r); if (!p) { p = problems(r, ctx); memo1.set(r, p) } return p }, [memo1, ctx])

  useEffect(() => { live.current = true; const made = urls.current; return () => { live.current = false; stop.current = stop.current || 'left'; made.forEach(u => URL.revokeObjectURL(u)); removeEventListener('online', again.current) } }, [])
  // ---------------- unfinished work of last time ----------------
  const [asked, setAsked] = useState(false)
  useEffect(() => { let on = true; setAsked(false); readDraft(draftKey).then(d => { if (on) { setDraft(d); setAsked(true) } }); return () => { on = false } }, [draftKey])
  useEffect(() => {
    if (!asked) return
    dirty.current = true; const t = setTimeout(() => keepR.current(), Date.now() - kept.current > 1500 ? 60 : 700) // also while 200 pictures come in one after another
    return () => clearTimeout(t)
  }, [rows, asked, draftKey])
  // also in the last second: another tab of the Seller Centre, the Close button, or a phone that switches to another app
  const dirty = useRef(false), keepR = useRef(null)
  // products of last time that the seller has not decided about yet are kept together with the new ones
  const old = useRef(null); old.current = draft
  const kept = useRef(Date.now()), keep = () => { dirty.current = false; kept.current = Date.now(); const l = [...(old.current?.rows || []), ...ref.current.filter(r => !isBlank(r))]; return l.length ? keepRows(draftKey, l) : dropDraft(draftKey) }
  keepR.current = () => { if (dirty.current) keep() }
  const discard = async () => { if (!confirm('Delete these unfinished products?')) return; await dropDraft(draftKey); old.current = null; setDraft(null); ref.current.forEach(r => r.ph.forEach(p => p.file && keepPic(draftKey, p))); keep() }
  useEffect(() => { const f = () => keepR.current(), h = () => { if (document.hidden) f() }; addEventListener('pagehide', f); document.addEventListener('visibilitychange', h); return () => { removeEventListener('pagehide', f); document.removeEventListener('visibilitychange', h); if (!running.current) f() } }, [])
  const resume = () => { const l = draft.rows.map(r => ({ ...r, st: '', ph: r.ph.map(p => { const b = p.small || p.file; if (!b) return p.url ? { ...p, st: 'ok', thumb: p.url } : p; const u = URL.createObjectURL(b); urls.current.push(u); return { ...p, st: 'ok', err: '', thumb: u } }) })); put(o => [...l, ...o.filter(r => !isBlank(r))].slice(0, MAX_ROWS)); setDraft(null); fetchAll(l) }
  useEffect(() => { if (!run) return; const h = e => { e.preventDefault(); e.returnValue = '' }; addEventListener('beforeunload', h); return () => removeEventListener('beforeunload', h) }, [!!run]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------- photos: made smaller straight away, while the seller types ----------------
  const later = useRef({ m: new Map(), t: 0 }), known = useRef(new Map())
  const flush = useCallback(() => { const q = later.current; clearTimeout(q.t); q.t = 0; if (!q.m.size) return; const m = q.m; q.m = new Map(); put(l => l.map(r => (r.ph.some(p => m.has(p.id)) ? { ...r, ph: r.ph.map(p => (m.has(p.id) ? { ...p, ...m.get(p.id) } : p)) } : r))) }, [put])
  const pic = useCallback((id, o) => { const q = later.current; q.m.set(id, { ...q.m.get(id), ...o }); known.current.set(id, { ...known.current.get(id), ...o }); if (!q.t) q.t = setTimeout(flush, 90) }, [flush])
  const small1 = useCallback(async (id, file) => {
    if (!live.current) return
    try {
      const out = await prepare(file), s = await small(out); if (!live.current) return
      if (!s) throw new Error('This photo cannot be opened. Remove it and choose another one.')
      const u = URL.createObjectURL(s); urls.current.push(u); pic(id, { st: 'ok', err: '', file: out, small: s, thumb: u }); keepPic(draftKey, { id, file: out, small: s })
    } catch (e) { pic(id, { st: 'bad', err: msg(e) }) }
  }, [prepare, pic, draftKey])
  const prep = useCallback((id, file) => { jobs.current.set(id, pg.current(() => small1(id, file))) }, [small1])
  // ---------------- photos from links: a few at a time, and not more than 3 from the same website ----------------
  const auto = useRef(0), lines = useRef(null); if (!lines.current) lines.current = { all: gate(6, 8), by: new Map() }
  const prepLink = useCallback((id, link) => {
    const h = hostOf(link), L = lines.current; if (!L.by.has(h)) L.by.set(h, gate(3, 4)); const turn = L.by.get(h)
    const get = async url => {
      const out = await turn(() => L.all(async () => { if (!live.current) return null; const p = ref.current.some(r => r.ph.some(x => x.id === id && x.link === url)); if (!p) return null; try { return { file: await fromLink(url) } } catch (e) { return { e } } }))
      if (!out || !live.current) return
      if (out.file) return pg.current(() => small1(id, out.file))
      // this picture will never come (deleted, or not a picture) and the product has more links than photos: the next link comes in, at the end
      let next = ''
      if (DEAD.has(out.e?.why)) put(l => l.map(r => { if (next || !r.more?.length || !r.ph.some(p => p.id === id)) return r; next = r.more[0]; return { ...r, more: r.more.slice(1), ph: [...r.ph.filter(p => p.id !== id), { id, link: next, name: nameOf(next), st: 'prep' }] } }))
      if (next) return get(next)
      pic(id, { st: 'bad', err: msg(out.e), why: out.e?.why || '', host: h })
    }
    jobs.current.set(id, get(link))
  }, [pic, put, small1])
  // links of a line → photos of that line
  const linkRows = l => l.map(r => { if (!r.links?.length) return r; const { links, ...o } = r, use = links.slice(0, MAXP - r.ph.length); return { ...o, more: links.slice(use.length), ph: [...r.ph, ...use.map(u => ({ id: newId('p'), name: nameOf(u), link: u, st: 'prep' }))] } })
  const fetchAll = useCallback(l => l.forEach(r => r.ph.forEach(p => { if (p.link && p.st === 'prep' && !p.file) prepLink(p.id, p.link) })), [prepLink])
  const again1 = useCallback(ids => {
    const want = new Set(ids), go = []; flush(); forgetSites()
    put(l => l.map(r => (r.ph.some(p => want.has(p.id)) ? { ...r, err: '', ph: r.ph.map(p => { if (!want.has(p.id) || !p.link || p.st !== 'bad') return p; go.push(p); known.current.delete(p.id); return { ...p, st: 'prep', err: '' } }) } : r)))
    go.forEach(p => prepLink(p.id, p.link))
  }, [flush, prepLink, put])
  // photos that a website did not give, chosen by hand: they find their place by their file name
  const byHand = useCallback(fl => {
    const bare = s => norm(String(s || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s*\(\d+\)$/, '')), have = new Map([...(fl || [])].filter(isImg).map(f => [bare(f.name), f])), got = []; let left = 0
    if (!have.size) return
    flush()
    put(l => l.map(r => (r.ph.some(p => p.st === 'bad' && p.link) ? { ...r, err: '', ph: r.ph.map(p => { if (p.st !== 'bad' || !p.link) return p; const f = have.get(bare(p.name)); if (!f) { left++; return p } got.push([p.id, f]); known.current.delete(p.id); return { ...p, st: 'prep', err: '', link: undefined } }) } : r)))
    got.forEach(([id, f]) => prep(id, f))
    sayR.current(got.length ? `${pl(got.length, 'photo')} found their product${left ? `. ${left} still missing` : ''}` : 'None of these photos has the name of a missing picture. Keep the file names as they are on the website.')
  }, [flush, prep, put])
  const files = useCallback((fl, k) => {
    const list = [...(fl || [])].filter(isImg); if (!list.length) return fl?.length ? sayR.current('Choose photos (JPG or PNG)') : undefined
    const ph = list.map(f => ({ id: newId('p'), name: f.name || '', st: 'prep' })), src = new Map(ph.map((p, i) => [p.id, list[i]]))
    setRes(null)
    if (k) {
      const r = ref.current.find(x => x.k === k), room = MAXP - (r?.ph.length || 0); patch(k, o => ({ ...o, err: '', ph: [...o.ph, ...ph.slice(0, room)] }))
      if (ph.length > room) sayR.current(`A product has at most ${MAXP} photos`)
      ph.slice(0, room).forEach(p => prep(p.id, src.get(p.id))); return
    }
    const r = placePhotos(ref.current, ph, per, MAXP, cats); step('Photos', () => r.rows); setPanel('')
    const used = new Set(r.rows.flatMap(x => x.ph.map(p => p.id))); ph.forEach(p => used.has(p.id) && prep(p.id, src.get(p.id)))
    sayR.current(r.left ? `${MAX_ROWS} products at a time. ${pl(r.left, 'photo')} did not fit: add them after these.` : `${pl(ph.length, 'photo')} in ${pl(r.rows.filter(x => x.ph.some(p => src.has(p.id))).length, 'product')}. Check if they belong together.`)
  }, [cats, patch, per, prep, step])

  // ---------------- Excel, CSV, a list ----------------
  const addRows = useCallback((l0, what) => {
    const l = linkRows(l0); auto.current = 0
    if (!l.length) return sayR.current('No products found in it')
    const free = MAX_ROWS - ref.current.filter(r => !isBlank(r)).length, use = l.slice(0, Math.max(0, free))
    step(what, o => [...o.filter(r => !isBlank(r)), ...use]); setPanel(''); setRes(null); setRest(l0.slice(use.length)); fetchAll(use)
    sayR.current(l.length > use.length ? `${MAX_ROWS} products at a time: the first ${use.length} are here. The other ${l.length - use.length} wait and come after these.` : `${pl(use.length, 'product')} read`)
  }, [step, fetchAll]) // eslint-disable-line react-hooks/exhaustive-deps
  const table = useCallback(async file => {
    try { const m = await import('./sheet.js'), t = await m.readTable(file), r = rowsFrom(t, cats); addRows(r.rows, 'File'); setNote([r.unused.length ? `Not used from your file: ${r.unused.slice(0, 6).join(', ')}.` : '', r.ours?.length ? `${r.ours.slice(0, 4).join(', ')}: Everymarkt has the same rules for every shop, so this is not taken from your file.` : ''].filter(Boolean).join(' ')) } catch (e) { sayR.current(msg(e)); setNote(msg(e)) }
  }, [addRows, cats])
  const fromText = () => {
    const t = parseText(text), tab = t.sep === '\t' || t.rows[0]?.filter(c => TITLE.test(c.trim())).length > 1
    const l = tab ? rowsFrom(t.rows, cats).rows : text.split('\n').map(parseLine).filter(Boolean).map(o => fillRow(newRow(), o, cats))
    addRows(l, 'List'); if (l.length) setText2('')
  }
  const template = async () => { try { const m = await import('./sheet.js'), a = document.createElement('a'); a.href = URL.createObjectURL(m.makeTemplate(cats)); a.download = 'everymarkt-products.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) } catch (e) { say(msg(e)) } }
  const dropped = e => { e.preventDefault(); setOver(false); if (running.current) return; const l = [...e.dataTransfer.files], t = l.find(f => !isImg(f) && isTable(f)); if (t) table(t); if (l.some(isImg)) files(l); else if (l.length && !t) say('Drop photos, an Excel file or a CSV file') }

  // ---------------- one line ----------------
  const a = useMemo(() => ({
    set: (k, o) => patch(k, r => ({ ...r, ...o, err: '' })), name: (k, v) => patch(k, r => ({ ...setName(r, cats, v), err: '' })), cat: (k, v) => patch(k, r => ({ ...setCat(r, cats, v), err: '' })),
    detail: (k, l, v) => v && patch(k, r => ({ ...r, err: '', x: { ...r.x, d: { ...r.x.d, [l]: v } } })),
    clean: (k, f, v) => { if (/[০-৯.]/.test(v)) patch(k, r => fillRow(r, { [f]: v }, cats)) },
    vals: (k, f, v) => patch(k, r => ({ ...r, err: '', x: setText(r.x, f, v) })), x: (k, fn) => patch(k, r => { const x = typeof fn === 'function' ? fn(r.x) : fn; return { ...(x.type !== r.x.type ? withHints({ ...r, x }) : { ...r, x }), err: '' } }),
    open: (k, on) => setOpen(on ? k : ''), sel: setSel, files,
    again: again1, links: (text, k) => { const l = linksIn(text), r = ref.current.find(x => x.k === k); if (!l.length) { sayR.current('Paste a link that starts with https://'); return false } if (!r) return true; const room = MAXP - r.ph.length, add = l.filter(u => !r.ph.some(p => p.link === u)).slice(0, room).map(u => ({ id: newId('p'), name: nameOf(u), link: u, st: 'prep' })); patch(k, o => ({ ...o, err: '', ph: [...o.ph, ...add] })); add.forEach(p => prepLink(p.id, p.link)); if (l.length > room) sayR.current(`A product has at most ${MAXP} photos`); return true },
    remove: k => step('Remove', l => l.filter(r => r.k !== k)),
    copy: k => put(l => { const i = l.findIndex(r => r.k === k); return i < 0 || l.length >= MAX_ROWS ? l : [...l.slice(0, i + 1), { ...l[i], k: newId('r'), ph: [], want: [], b: undefined, err: '', tried: undefined, pid: undefined, x: { ...l[i].x, pics: {} } }, ...l.slice(i + 1)] }),
    cover: (k, id) => patch(k, r => withPh(r, [r.ph.find(p => p.id === id), ...r.ph.filter(p => p.id !== id)])),
    unphoto: (k, id) => { setSel(''); step('Photo', l => l.map(r => (r.k === k ? { ...withPh(r, r.ph.filter(p => p.id !== id)), err: '' } : r))) },
    cut: (k, n) => { setSel(''); step('Photos', l => reflow(l, l.findIndex(r => r.k === k), perR.current, n)) }, pull: k => step('Photos', l => reflow(l, l.findIndex(r => r.k === k), perR.current)),
    move: (id, k) => put(l => { const to = l.find(r => r.k === k), from = l.find(r => r.ph.some(p => p.id === id)); if (!to || !from || to === from || to.ph.length >= MAXP) return l; const p = from.ph.find(q => q.id === id); return l.map(r => (r === from ? withPh(r, r.ph.filter(q => q.id !== id)) : r === to ? { ...r, ph: [...r.ph, p], err: '' } : r)) }),
    write: k => patch(k, r => ({ ...r, x: { ...r.x, desc: writeText(r, shopR.current) } })),
    below: k => { const l = ref.current, i = l.findIndex(r => r.k === k), s = sharedOf(l[i]), n = l.length - i - 1; if (n < 1) return sayR.current('This is the last product'); step('Fill in', o => o.map((r, j) => (j > i ? applyShared(r, { ...s, stock: '' }, cats, true) : r))); setOpen(''); sayR.current(`Filled in for ${pl(n, 'product')} below`) },
  }), [cats, files, patch, put, step, again1, prepLink]) // eslint-disable-line react-hooks/exhaustive-deps
  const perR = useRef(per), shopR = useRef(shop.name); perR.current = per; shopR.current = shop.name

  // ---------------- works like a sheet: Enter goes down, pasted cells spread out ----------------
  const blank = n => put(l => [...l, ...Array.from({ length: Math.min(n, MAX_ROWS - l.length) }, () => newRow())])
  const at = (i, f) => setTimeout(() => root.current?.querySelector(`[data-i="${i}"][data-f="${f}"]`)?.focus(), 30)
  const key = e => {
    const { i, f } = e.target.dataset || {}; if (f == null || e.nativeEvent.isComposing) return
    const d = e.key === 'Enter' || (e.key === 'ArrowDown' && e.target.tagName !== 'SELECT') ? 1 : e.key === 'ArrowUp' && e.target.tagName !== 'SELECT' ? -1 : 0
    if (!d) return
    e.preventDefault(); const n = +i + d
    if (n >= rows.length && e.key === 'Enter' && !isBlank(rows[rows.length - 1])) blank(1)
    if (n >= lim) setLim(n + PAGE)
    at(n, f)
  }
  const paste = e => {
    const { i, f } = e.target.dataset || {}, fl = [...(e.clipboardData?.files || [])]
    if (f == null) return
    const t = (e.clipboardData.getData('text/plain') || '').replace(/\n+$/, '')
    if (fl.some(isImg) && !t.trim()) { e.preventDefault(); return files(fl, rows[+i]?.k) }
    if (!/[\t\n]/.test(t)) return
    e.preventDefault(); const cells = parseText(t.includes('\t') ? t : t.split('\n').map(x => `"${x.replace(/"/g, '""')}"`).join('\n')).rows, from = FIELDS.indexOf(f)
    if (f === 'name' && cells.length > 1 && cells[0].filter(c => TITLE.test(c.trim())).length > 1) return addRows(rowsFrom(cells, cats).rows, 'Paste')
    const n = Math.min(cells.length, MAX_ROWS - +i)
    step('Paste', l => { const o = [...l]; for (let j = 0; j < n; j++) { const p = +i + j, v = {}; cells[j].forEach((c, q) => { const k = FIELDS[from + q]; if (k) v[k] = c }); o[p] = { ...fillRow(o[p] || newRow(), v, cats), err: '' } } return o })
    e.target.blur(); if (+i + n > lim) setLim(+i + n); sayR.current(`${pl(n, 'line')} pasted`)
  }

  // ---------------- the same for all ----------------
  // pictures that come from links: how far, and which websites do not give them
  const net = useMemo(() => {
    const o = { all: 0, ok: 0, bad: [], why: new Map(), off: 0 }
    rows.forEach(r => r.ph.forEach(p => { if (!p.link) return; o.all++; if (p.st === 'ok') o.ok++; else if (p.st === 'bad') { o.bad.push(p.id); o.why.set(p.err, (o.why.get(p.err) || 0) + 1); if (p.why === 'net') o.off++ } })); o.wait = o.all - o.ok - o.bad.length; return o
  }, [rows])
  // the internet is back: pictures that failed because of it are fetched by themselves
  useEffect(() => { const f = () => { const l = ref.current.flatMap(r => r.ph).filter(p => p.st === 'bad' && p.link && p.why === 'net').map(p => p.id); if (l.length) again1(l) }; addEventListener('online', f); return () => removeEventListener('online', f) }, [again1])
  // a website that was only slow or busy for a moment is asked again by itself, two times
  useEffect(() => {
    if (net.wait || run || auto.current > 1) return
    const l = ref.current.flatMap(r => r.ph).filter(p => p.st === 'bad' && p.link && /^(down|slow|busy)$/.test(p.why || '')).map(p => p.id); if (!l.length) return
    const t = setTimeout(() => { auto.current++; again1(l) }, 1500 * (auto.current + 1)); return () => clearTimeout(t)
  }, [net, run, again1])
  const dropBad = () => { setSel(''); step('Photos', l => l.map(r => (r.ph.some(p => p.st === 'bad' && p.link) ? { ...withPh(r, r.ph.filter(p => !(p.st === 'bad' && p.link))), err: '' } : r))) }
  // what many products miss, filled in once
  const filled = useMemo(() => rows.filter(r => !isBlank(r)), [rows])
  const gap = useMemo(() => (filled.length < 3 ? [] : gaps(filled.map(r => ({ r, miss: missOf(r) })))), [filled, missOf]), odd = useMemo(() => strangeCats(filled), [filled]), oddLeft = odd.filter(o => o.left)
  const setOne = (k, v) => setOnce(o => ({ ...o, [k]: v })), hasOnce = Object.values(once).some(v => String(v).trim())
  const fillOnce = () => {
    settleTyping()
    const o = once; let n = 0
    step('Fill in', l => l.map(r => {
      if (isBlank(r)) return r
      let q = r; const miss = missOf(r)
      const c = !r.cat && r.from && o['c|' + r.from]; if (c) q = setCat(q, cats, c)
      if (String(o.stock || '').trim() && miss.some(m => m.k === 'stock')) q = fillRow(q, { stock: o.stock }, cats)
      const d = {}; miss.forEach(m => { const v = m.k === 'd' && o[`d|${r.x.type}|${m.t}`]; if (v) d[m.t] = v })
      if (Object.keys(d).length) q = { ...q, x: { ...q.x, d: { ...q.x.d, ...d } } }
      if (q === r) return r
      n++; return { ...q, err: '' }
    }))
    setOnce({}); say(n ? `Filled in for ${pl(n, 'product')}` : 'Nothing to fill in')
  }
  const [s, setS] = useState(() => ({ cat: '', brand: '', stock: '', price: '', c: '', s: '', desc: '', x: startExtras(null, 'other') }))
  const sset = o => setS(p => ({ ...p, ...o })), scat = id => { const c = catById(cats, id); setS(p => ({ ...p, cat: id, x: setType(p.x, guessType(c?.name)) })) }
  const share = all => { settleTyping(); const l = ref.current.filter(r => !isBlank(r)); if (!l.length) return; step('Fill in', o => o.map(r => (isBlank(r) ? r : { ...applyShared(r, s, cats, all), err: '' }))); setPanel(''); say(`Filled in for ${pl(l.length, 'product')}`) }
  const noText = useMemo(() => rows.filter(r => r.name.trim().length > 1 && r.x.desc.trim().length < LIM.descMin), [rows])
  const writeAll = () => { step('Descriptions', l => l.map(r => (noText.includes(r) ? { ...r, x: { ...r.x, desc: writeText(r, shop.name) } } : r))); say(`${pl(noText.length, 'description')} written. Open “Details” to change one.`) }

  // ---------------- adding ----------------
  const used = rows.filter(r => !isBlank(r)), good = used.filter(r => !missOf(r).length), bad = used.length - good.length
  const settleTyping = () => { const el = document.activeElement; if (el && root.current?.contains(el) && el.dataset?.f) el.blur() }
  const start = async () => {
    if (running.current) return
    settleTyping()
    if (ready) return say(ready)
    const list = ref.current.filter(r => !isBlank(r) && !missOf(r).length); if (!list.length) { setTodo(true); return say('Fill in what is still needed first') }
    if (navigator.onLine === false) return say('No internet connection. Your products are kept here. Try again when you are online.')
    running.current = true; stop.current = ''; removeEventListener('online', again.current); setRes(null); setOpen(''); setSel(''); setUndo(null)
    const total = list.length, pt = list.reduce((n, r) => n + r.ph.length, 0), t = { n: 0, live: 0, fail: 0, p: 0, net: 0 }, t0 = Date.now(), slow = SLOW(), g = gate(slow ? 2 : 3, slow ? 3 : 8), id = shop.id || 'own', keys = new Set(list.map(r => r.k))
    const tick = () => { if (live.current) setRun({ total, done: t.n + t.fail, p: t.p, pt, t0 }) }; tick()
    put(l => l.map(r => (keys.has(r.k) ? { ...r, st: 'wait', err: '' } : r)))
    let lock = null; try { lock = await navigator.wakeLock?.request('screen') } catch { /* the screen may switch off */ }
    const get = k => ref.current.find(r => r.k === k), HALT = {}
    const one = async k => {
      try {
        patch(k, { st: 'up' })
        await Promise.all((get(k)?.ph || []).map(p => jobs.current.get(p.id))); flush()
        let r = get(k); if (!r) return
        const m = missOf(r); if (m.length) throw new Error('Still needs: ' + m.map(x => x.t).join(', '))
        const links = await Promise.all(r.ph.map(p => (p.url && p.for === id ? (t.p++, p.url) : g(async () => { if (stop.current) throw HALT; const u = await upload(p.file); pic(p.id, { url: u, for: id }); t.p++; tick(); return u }))))
        flush(); if (stop.current) throw HALT
        r = get(k)
        // an earlier try may have arrived although its answer got lost: look first, so nothing is ever added twice
        const pid = r.tried === id && r.pid ? r.pid : uuid() // the id this product gets in the database
        let got = r.pid === pid ? await find(pid) : null
        if (!got) { patch(k, { tried: id, pid }); await keep(); got = await save(payload(r, ctx), links, pid) }
        t.n++; t.net = 0; if (got?.image_url && got.photo_status !== 'pending') t.live++
        put(l => l.filter(x => x.k !== k)); onAdded?.(got)
      } catch (e) {
        flush(); if (e === HALT) return
        t.fail++; if (isNet(e)) { if (++t.net >= 3 || navigator.onLine === false) stop.current = stop.current || 'net' } if (isLogin(e)) stop.current = 'login'
        patch(k, { st: '', err: /it was saved/.test(msg(e)) ? 'Your connection dropped. Press Add again: it first checks if this product was already saved.' : msg(e) })
      }
      tick()
    }
    let i = 0; const work = async () => { while (!stop.current && i < total) await one(list[i++].k) }
    await Promise.all(Array.from({ length: Math.min(total, slow ? 2 : 6) }, work))
    try { lock?.release() } catch { /* already released */ }
    running.current = false
    if (!live.current) { keep(); onFinish?.(t.n); return } // the page was left: the rest waits as unfinished work
    put(l => l.map(r => (r.st ? { ...r, st: '' } : r))); setRun(null); setRes({ ...t, why: stop.current, left: total - t.n }); setTodo(false); onFinish?.(t.n)
    root.current?.closest('.scr')?.scrollTo?.({ top: 0, behavior: 'smooth' })
    if (stop.current === 'net') { again.current = () => startR.current(); addEventListener('online', again.current, { once: true }) }
  }
  const startR = useRef(start); startR.current = start
  const leave = () => { if (run) return say('Products are being added. Press Stop first.'); onClose() }

  // ---------------- what is on the screen ----------------
  const [pad, setPad] = useState(0)
  useEffect(() => { const c = root.current?.closest('.scr'); if (!c) return; const f = () => setPad(parseFloat(getComputedStyle(c).paddingBottom) || 0); f(); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const have = useMemo(() => new Set(names.map(norm)), [names]), twice = useMemo(() => { const m = new Map(); rows.forEach(r => { const n = norm(r.name); if (n) m.set(n, (m.get(n) || 0) + 1) }); return m }, [rows])
  const shown = rows.map((r, i) => [r, i]).filter(([r]) => !todo || r.st || (!isBlank(r) && missOf(r).length) || r.err || r.k === open), empty = !rows.length
  const eta = run && run.p > 3 && run.pt > run.p ? Math.round((Date.now() - run.t0) / run.p * (run.pt - run.p) / 1000) : 0, pct = run ? Math.round((run.pt ? run.p / run.pt * 0.7 : 0.7) * 100 + run.done / run.total * 30) : 0
  const pickPhotos = c => <label className={c}><Ic n="cam" s={c === 'bk-w main' ? 26 : 18} />{c === 'bk-w main' ? <span><b>Choose photos</b><small>{min >= MAXP || per === MAXP ? `Pick the photos of all products at once. Every ${per} photos become 1 product.` : per === 1 ? 'Pick all photos at once. Every photo becomes 1 product.' : `Pick all photos at once. Every ${per} photos become 1 product.`}</small></span> : 'Photos'}<input type="file" accept="image/*" multiple disabled={!!run} aria-label="Choose photos of many products" onChange={e => { files(e.target.files); e.target.value = '' }} /></label>
  const pickFile = c => <label className={c}><Ic n="xls" s={c === 'bk-w' ? 26 : 18} />{c === 'bk-w' ? <span><b>Excel or Google Sheets</b><small>Choose a file (.xlsx or .csv). Any column order is fine. Picture links work too.</small></span> : 'Excel file'}<input type="file" accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={!!run} aria-label="Choose an Excel or CSV file" onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) table(f) }} /></label>
  return <section className={'bk' + (over ? ' over' : '')} ref={root} onKeyDown={key} onPaste={paste} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }} onDrop={dropped}>
    <header className="bk-h"><div><h2>Add many products</h2><p>{empty ? 'Choose how you want to start. You can mix all three.' : 'Nothing is added until you press the orange button. Your work is kept on this device.'}</p></div><button type="button" className="bk-b" onClick={leave}>{empty ? 'Back' : 'Close'}</button></header>
    {typeof head === 'function' ? head(!!run) : head}
    {draft && <div className="bk-n"><Ic n="undo" /><p><b>{pl(draft.rows.length, 'product')} not finished last time.</b> Photos and text are still here.</p><button type="button" className="bk-b p" onClick={resume}>Continue</button><button type="button" className="bk-b" onClick={discard}>Delete</button></div>}
    {res && <div className={'bk-r' + (res.n ? '' : ' er')} role="status"><Ic n={res.n ? 'ok' : 'warn'} s={24} /><div><b>{res.n ? `${pl(res.n, 'product')} added` : 'Nothing was added yet'}</b><p>{res.n > 0 && (doneText ? doneText(res) + ' ' : '')}{res.why === 'net' ? `Your internet is weak or gone. ${pl(res.left, 'product')} ${res.left === 1 ? 'is' : 'are'} still here. It goes on by itself when you are back online, or press Add again.` : res.why === 'login' ? 'Please log in again. The rest is kept on this device.' : res.why === 'stop' ? `You stopped. ${pl(res.left, 'product')} ${res.left === 1 ? 'is' : 'are'} still here.` : res.fail ? `${pl(res.fail, 'product')} could not be added. The reason is written below.` : ''}</p></div>{!used.length && <button type="button" className="bk-b p" onClick={onClose}>See products</button>}</div>}

    {empty ? <>
      <div className="bk-ws">{pickPhotos('bk-w main')}{pickFile('bk-w')}<button type="button" className="bk-w" onClick={() => setPanel(panel === 'list' ? '' : 'list')}><Ic n="list" s={26} /><span><b>Type or paste a list</b><small>One product per line: name, price, stock, picture link.</small></span></button></div>
      <div className="bk-x">{min < MAXP && <span className="bk-per" role="radiogroup" aria-label="Photos of one product">Photos of one product{[1, 2, 3, 4].map(n => <button type="button" role="radio" aria-checked={per === n} className={per === n ? 'on' : ''} key={n} onClick={() => setPer(n)}>{n}</button>)}</span>}<button type="button" className="bk-lk" onClick={template}><Ic n="dl" s={16} />Download the Excel template</button><button type="button" className="bk-lk" onClick={() => { blank(5); at(0, 'name') }}><Ic n="plus" s={16} />Start with empty lines</button></div>
    </> : <div className="bk-tb" role="toolbar" aria-label="Add more">{pickPhotos('bk-b')}{pickFile('bk-b')}<button type="button" className="bk-b" disabled={!!run} aria-expanded={panel === 'list'} onClick={() => setPanel(panel === 'list' ? '' : 'list')}><Ic n="list" />List</button><button type="button" className="bk-b" disabled={!!run || rows.length >= MAX_ROWS} onClick={() => { blank(1); setTodo(false); if (rows.length >= lim) setLim(rows.length + 1); at(rows.length, 'name') }}><Ic n="plus" />Line</button><button type="button" className={'bk-b' + (panel === 'same' ? ' on' : '')} disabled={!!run} aria-expanded={panel === 'same'} onClick={() => setPanel(panel === 'same' ? '' : 'same')}><Ic n="same" />Same for all</button>{undo && !run && <button type="button" className="bk-b" onClick={() => { const u = undo.rows.map(r => ({ ...r, ph: r.ph.map(p => ({ ...p, ...known.current.get(p.id) })) })); setUndo(null); setSel(''); put(() => u) }}><Ic n="undo" />Undo</button>}</div>}
    {note && <p className="bk-mut">{note} <button type="button" className="bk-lk" onClick={() => setNote('')}>OK</button></p>}

    {panel === 'list' && <div className="bk-p"><label className="bk-f"><span>One product per line: name, price, stock, picture link. Or paste rows copied from Excel.</span><textarea rows={6} autoFocus value={text} placeholder={'Leather wallet black, 650, 20\nCotton panjabi navy, 1250, 12\nCanvas backpack, 1450, 8'} onChange={e => setText2(e.target.value)} /></label><div className="bk-fill"><button type="button" className="bk-b p" disabled={!text.trim()} onClick={fromText}>Make products</button><button type="button" className="bk-b" onClick={() => setPanel('')}>Close</button><button type="button" className="bk-lk" onClick={template}><Ic n="dl" s={16} />Excel template</button></div></div>}
    {panel === 'same' && <div className="bk-p"><p className="bk-mut">Fill in what your products have in common. Leave the rest empty.</p>
      <div className="bk-3"><label className="bk-f"><span>Category</span><select value={s.cat} onChange={e => scat(e.target.value)}><option value="">Do not change</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="bk-f"><span>Brand</span><input value={s.brand} maxLength={60} placeholder="Brand, or No brand" onChange={e => sset({ brand: e.target.value })} /></label><label className="bk-f"><span>Price ৳</span><input value={s.price} inputMode="decimal" maxLength={12} onChange={e => sset({ price: e.target.value })} /></label><label className="bk-f"><span>Stock</span><input value={s.stock} inputMode="numeric" maxLength={6} onChange={e => sset({ stock: e.target.value })} /></label><label className="bk-f"><span>Colours</span><input value={s.c} placeholder="Black, White" onChange={e => sset({ c: e.target.value })} /></label><label className="bk-f"><span>Sizes</span><input value={s.s} placeholder="M, L, XL or M-XXL" onChange={e => sset({ s: e.target.value })} /></label></div>
      {s.cat && <><h4>Details</h4><DetailsEditor x={{ ...s.x, axes: [] }} set={fn => setS(p => ({ ...p, x: { ...(typeof fn === 'function' ? fn(p.x) : fn), axes: p.x.axes } }))} required={strict} /></>}
      <div className="bk-fill"><button type="button" className="bk-b p" onClick={() => share(false)}>Fill the empty boxes of {pl(used.length, 'product')}</button><button type="button" className="bk-b" onClick={() => share(true)}>Replace in all</button><button type="button" className="bk-b" onClick={() => setPanel('')}>Close</button></div></div>}
    {!run && net.wait > 0 && <div className="bk-n bk-net" role="status"><i className="bk-spin" /><p><b>Getting pictures from links: {net.ok + net.bad.length} of {net.all}</b> You can go on filling in. Keep this page open.</p><i className="bk-line"><i style={{ width: Math.round((net.ok + net.bad.length) / net.all * 100) + '%' }} /></i></div>}
    {!run && net.wait === 0 && net.bad.length > 0 && <div className="bk-n bk-net er" role="alert"><Ic n="warn" /><p><b>{pl(net.bad.length, 'picture')} could not be fetched.</b> {[...net.why].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => <span key={t}>{t}{net.why.size > 1 ? ` (${n})` : ''} </span>)}<br />{net.off === net.bad.length ? 'They are fetched by themselves when your internet is back.' : 'Save them on this device with the same file names, and choose them here. Every photo finds its own product.'}</p>
      <div className="bk-fill"><label className="bk-b p"><Ic n="cam" s={16} />Choose the photos<input type="file" accept="image/*" multiple aria-label="Choose the missing photos" onChange={e => { byHand([...e.target.files]); e.target.value = '' }} /></label><button type="button" className="bk-b" onClick={() => again1(net.bad)}><Ic n="again" s={16} />Try again</button><button type="button" className="bk-b" onClick={dropBad}>Remove them</button></div></div>}
    {!run && panel !== 'same' && (gap.length > 0 || oddLeft.length > 0) && <div className="bk-p bk-once"><div><h4>Fill in once for many products</h4><p className="bk-mut">Only empty boxes are filled. You can change every product afterwards.</p></div>
      <div className="bk-3">{oddLeft.map(o => <label className="bk-f" key={o.from}><span>“{o.from}” in your file: category for {pl(o.left, 'product')}</span><select value={once['c|' + o.from] || ''} onChange={e => setOne('c|' + o.from, e.target.value)}><option value="">Choose</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>)}
        {gap.map(g => <label className="bk-f" key={g.id}><span>{g.t} · {g.k === 'd' ? typeOf(g.type).n + ' · ' : ''}{pl(g.n, 'product')}</span>{g.o ? <select value={once[g.id] || ''} onChange={e => setOne(g.id, e.target.value)}><option value="">Choose</option>{g.o.map(o => <option key={o}>{o}</option>)}</select> : <input value={once[g.id] || ''} inputMode="numeric" maxLength={6} autoComplete="off" placeholder="e.g. 10" onChange={e => setOne(g.id, e.target.value.replace(/[^\d০-৯]/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && hasOnce) fillOnce() }} />}</label>)}</div>
      <div className="bk-fill"><button type="button" className="bk-b p" disabled={!hasOnce} onClick={fillOnce}>Fill in</button></div></div>}
    {!run && odd.some(o => o.n > o.left) && <p className="bk-mut">{odd.filter(o => o.n > o.left).slice(0, 4).map(o => `“${o.from}” is not an Everymarkt category: ${o.n - o.left} sorted by product name.`).join(' ')} Check the categories below.</p>}
    {!run && noText.length > 0 && <div className="bk-n"><Ic n="pen" /><p><b>{pl(noText.length, 'product')} without a description.</b> We can write them from the name and details. You can change them.</p><button type="button" className="bk-b p" onClick={writeAll}>Write them for me</button></div>}

    {shown.length > 0 && <div className="bk-l">{shown.slice(0, lim).map(([r, i]) => <Row key={r.k} r={r} i={i} miss={missOf(r)} open={open === r.k} sel={r.ph.some(p => p.id === sel) ? sel : ''} cats={cats} a={a} busy={!!run} strict={strict} stockNeeded={stockNeeded} pull={!!r.b && r.ph.length < per && rows[i + 1]?.b === r.b && rows[i + 1].ph.length > 0} twice={twice.get(norm(r.name)) > 1} have={have.has(norm(r.name))} />)}</div>}
    {shown.length > lim && <button type="button" className="bk-b k-more" onClick={() => setLim(l => l + PAGE)}>Show more · {shown.length - lim} left</button>}
    {rest.length > 0 && !run && rows.length < MAX_ROWS && <div className="bk-n"><Ic n="xls" /><p><b>{pl(rest.length, 'more product')} from your file are waiting.</b> {used.length ? 'Add the ones above first, then continue.' : ''}</p><button type="button" className="bk-b p" onClick={() => addRows(rest, 'File')}>Next {Math.min(rest.length, MAX_ROWS - used.length)}</button></div>}
    {todo && !shown.length && !empty && <p className="bk-mut">Everything is filled in. <button type="button" className="bk-lk" onClick={() => setTodo(false)}>Show all products</button></p>}

    {(used.length > 0 || run) && <footer className="bk-bar" style={{ bottom: 10 - pad }}>{run ? <><div className="bk-pg" role="status"><b>Adding {Math.min(run.done + 1, run.total)} of {run.total}</b><small>{eta > 3 ? (eta > 90 ? `about ${Math.round(eta / 60)} minutes left` : `about ${eta} seconds left`) : 'Keep this page open'}</small><i><i style={{ width: Math.min(100, pct) + '%' }} /></i></div><button type="button" className="bk-b" onClick={() => { stop.current = 'stop' }}>Stop</button></>
      : <><div className="bk-c"><b>{good.length} ready</b>{bad > 0 && <button type="button" className="bk-lk" aria-pressed={todo} onClick={() => { setTodo(!todo); setLim(PAGE) }}>{todo ? 'Show all' : `${bad} not ready: show`}</button>}</div><button type="button" className="bk-go" disabled={!good.length || !!ready} title={ready} onClick={start}>{ready || (good.length ? `Add ${pl(good.length, 'product')}` : 'Add products')}</button></>}</footer>}
  </section>
}
