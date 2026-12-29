// Everymarkt store · the search box with its suggestions, the "make it shorter" row and the page when nothing is found.
// What is found and suggested is decided in search.js.
import { memo, useDeferredValue, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import './search.css'
import { dist, popularIn, searchIn, suggestIn, words } from './search.js'
import { small } from './small.js'

const taka = n => '৳' + Number(n).toLocaleString('en-IN')
const SVG = ({ d, s = 20, w = 2 }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
export const Glass = p => <SVG {...p} d={<><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>} />
const Clock = () => <SVG d={<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>} />
const Fill = () => <SVG d={<path d="M17 17L7 7M7 15V7h8" />} />
const Cross = () => <SVG s={17} d={<path d="M6 6l12 12M18 6L6 18" />} />
// a category, a brand or a shop with this word in its name
const has = (s, ts) => { const ws = words(s); return ts.every(t => ws.some(w => w.startsWith(t) || (t.length > 4 && dist(t, w.slice(0, t.length + 1), 1) <= 1))) }
// what is typed stays thin, what it can become is bold
const Line = ({ t, q }) => { const l = t.toLowerCase(), k = q.trim().toLowerCase(); if (k && l.startsWith(k)) return <>{t.slice(0, k.length)}<b>{t.slice(k.length)}</b></>; const ts = words(q); return t.split(/(\s+)/).map((w, i) => (words(w).some(x => ts.some(y => x.startsWith(y))) ? w : <b key={i}>{w}</b>)) }

// onPick({ k: 'q' | 'p' | 'c' | 'b' | 's', v }) · onFill(text): put it in the box and go on typing
const Suggest = memo(function Suggest({ q, idx, cats, shops, recent, onPick, onFill, onForget, keys, id, onAt }) {
  const dq = useDeferredValue(q), box = useRef(null), [at, setAt] = useState(-1), empty = !dq.trim()
  const r = useMemo(() => {
    if (!idx) return null
    if (empty) return { pop: popularIn(idx, 8) }
    const all = searchIn(idx, dq), ts = words(dq), near = l => l.filter(x => x?.name && has(x.name, ts)).slice(0, 2)
    return { lines: suggestIn(idx, dq, 7), prods: all.loose && !all.near ? [] : all.slice(0, 4), total: all.length, loose: all.loose, fixed: all.fixed, cs: ts.length ? near(cats) : [], bs: ts.length ? idx.brands.filter(b => has(b, ts)).slice(0, 2) : [], sh: ts.length ? near(Object.values(shops || {})) : [] }
  }, [dq, idx, cats, shops, empty])
  // the arrow keys go through everything that can be chosen
  const list = useMemo(() => (!r ? [] : empty ? [...recent.map(v => ({ k: 'q', v })), ...r.pop.map(v => ({ k: 'q', v }))] : [...r.lines.map(v => ({ k: 'q', v })), ...r.prods.map(v => ({ k: 'p', v })), ...r.cs.map(v => ({ k: 'c', v })), ...r.bs.map(v => ({ k: 'b', v })), ...r.sh.map(v => ({ k: 's', v }))]), [r, recent, empty])
  useEffect(() => { setAt(-1) }, [dq])
  useEffect(() => { onAt?.(at < 0 ? undefined : id + at); if (at >= 0) box.current?.querySelector('#' + id + at)?.scrollIntoView({ block: 'nearest' }) }, [at, id, onAt])
  useImperativeHandle(keys, () => ({ move: d => setAt(a => { const n = a + d; return n < -1 ? list.length - 1 : n >= list.length ? -1 : n }), pick: () => { if (at < 0 || !list[at]) return false; onPick(list[at]); return true } }), [list, at, onPick])
  const stop = e => e.preventDefault() // the box keeps the focus while a suggestion is tapped
  if (!r || (empty && !recent.length && !r.pop.length)) return null
  let n = -1; const it = () => { n++; const k = n; return { id: id + k, role: 'option', 'aria-selected': at === k, className: at === k ? ' on' : '' } }
  const row = (t, x, icon, end) => <div key={'l' + t} className={'sg-r' + x.className}><button type="button" id={x.id} role="option" aria-selected={x['aria-selected']} className="sg-l" onClick={() => onPick({ k: 'q', v: t })}>{icon}<span><Line t={t} q={empty ? t : dq} /></span></button>{end}</div>
  if (empty) return <div className="sg em" ref={box} onMouseDown={stop} role="listbox" aria-label="Search ideas" id={id + 'box'}>
    {recent.length > 0 && <><div className="sg-h"><span>Your searches</span><button type="button" onClick={() => onForget()}>Clear</button></div>{recent.map(t => row(t, it(), <Clock />, <button type="button" className="sg-f" aria-label={'Remove ' + t} onClick={() => onForget(t)}><Cross /></button>))}</>}
    {r.pop.length > 0 && <><div className="sg-h"><span>Popular in the store</span></div><div className="sg-t">{r.pop.map(t => { const x = it(); return <button type="button" key={t} id={x.id} role="option" aria-selected={x['aria-selected']} className={'sg-o' + x.className} onClick={() => onPick({ k: 'q', v: t })}><Glass s={15} />{t}</button> })}</div></>}
  </div>
  const nothing = !r.lines.length && !r.prods.length && !r.cs.length && !r.bs.length && !r.sh.length
  const tag = (k, l, v, name) => { const x = it(); return <button type="button" key={k + (v.id || v)} id={x.id} role="option" aria-selected={x['aria-selected']} className={x.className.trim()} onClick={() => onPick({ k, v })}><i>{l}</i>{name}</button> }
  return <div className={'sg em' + (r.prods.length && r.lines.length ? ' sg-2' : '')} ref={box} onMouseDown={stop} role="listbox" aria-label="Suggestions" id={id + 'box'}>
    {nothing && <p className="sg-no">No matches for “{dq.trim()}”. Try another word.</p>}
    {r.lines.length > 0 && <div className="sg-a">{r.lines.map(t => row(t, it(), <Glass />, <button type="button" className="sg-f" aria-label={`Put “${t}” in the search box`} onClick={() => onFill(t + ' ')}><Fill /></button>))}</div>}
    {r.prods.length > 0 && <div className="sg-b">{r.prods.map(p => { const x = it(); return <button type="button" key={p.id} id={x.id} role="option" aria-selected={x['aria-selected']} className={'sg-p' + x.className} onClick={() => onPick({ k: 'p', v: p })}><span className="sg-i">{p.image_url ? <img src={small(p.image_url)} alt="" decoding="async" /> : p.emoji || '🛍️'}</span><span className="sg-n"><b>{p.name}</b><small>{p.brand || shops?.[p.shop_id]?.name || 'Everymarkt'}</small></span><em>{taka(p.price)}</em></button> })}</div>}
    {(r.cs.length > 0 || r.bs.length > 0 || r.sh.length > 0) && <div className="sg-t">{r.cs.map(c => tag('c', 'Category', c, c.name))}{r.bs.map(b => tag('b', 'Brand', b, b))}{r.sh.map(s => tag('s', 'Shop', s, s.name))}</div>}
    {r.total > 0 && <button type="button" className="sg-all" onClick={() => onPick({ k: 'q', v: dq.trim() })}>{r.loose ? 'See the closest results' : `See all ${r.total} result${r.total === 1 ? '' : 's'}`}</button>}
  </div>
})

let boxes = 0
// The box itself. value + onChange: the words · onGo(text): Enter or the search button · extra: camera, filters
export const SearchBox = memo(function SearchBox({ value, onChange, onGo, onPick, idx, cats, shops, recent, onForget, placeholder, label = 'Search products', extra, button, inputRef, onOpen, cls = '' }) {
  const own = useRef(null), inp = inputRef || own, keys = useRef(null), [open, setOpen] = useState(false), [act, setAct] = useState(), [id] = useState(() => 'sx' + ++boxes + '-'), t = useRef(0)
  const show = v => { clearTimeout(t.current); setOpen(v); if (v) onOpen?.() }
  useEffect(() => () => clearTimeout(t.current), [])
  // the list ends above the keyboard of the phone, and above the bar at the bottom
  useLayoutEffect(() => {
    if (!open) return
    const v = window.visualViewport, fit = () => {
      const f = inp.current?.form; if (!f) return; const nav = document.querySelector('.enav')?.getBoundingClientRect(), top = f.getBoundingClientRect().bottom
      const end = Math.min(v ? v.offsetTop + v.height : innerHeight, nav && nav.height && nav.top > innerHeight / 2 ? nav.top : Infinity)
      f.parentElement.style.setProperty('--sgh', Math.max(190, Math.round(end - top - 14)) + 'px')
    }
    fit(); v?.addEventListener('resize', fit); addEventListener('resize', fit); return () => { v?.removeEventListener('resize', fit); removeEventListener('resize', fit) }
  }, [open, inp])
  const close = () => { show(false); inp.current?.blur() }
  const pick = x => { close(); onPick(x) }
  const down = e => {
    if (e.nativeEvent.isComposing) return // a Bangla keyboard is still putting a letter together
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) show(true); else keys.current?.move(e.key === 'ArrowDown' ? 1 : -1) }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); show(false) } }
    else if (e.key === 'Enter' && open && keys.current?.pick()) e.preventDefault()
  }
  const send = e => { e.preventDefault(); const v = inp.current.value.trim(); close(); onGo(v) }
  return <>
    <form className={'search ' + cls} role="search" onSubmit={send}>
      <Glass s={20} />
      <input ref={inp} type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck="false" placeholder={placeholder} aria-label={label} role="combobox" aria-expanded={open} aria-controls={id + 'box'} aria-autocomplete="list" aria-activedescendant={open ? act : undefined}
        value={value} onChange={e => { onChange(e.target.value); if (!open) show(true) }} onFocus={() => show(true)} onClick={() => { if (!open) show(true) }} onBlur={() => { t.current = setTimeout(setOpen, 120, false) }} onKeyDown={down} />
      {value && <button type="button" className="sx" aria-label="Clear search" onMouseDown={e => e.preventDefault()} onClick={() => { onChange(''); inp.current?.focus(); show(true) }}><Cross /></button>}
      {extra}{button && <button type="submit" className="s-go" aria-label="Search"><Glass s={21} w={2.4} /></button>}
    </form>
    {open && <Suggest q={value} {...{ idx, cats, shops, recent, onForget, keys, id }} onAt={setAct} onPick={pick} onFill={v => { onChange(v); requestAnimationFrame(() => { const i = inp.current; if (i) { i.focus(); i.setSelectionRange(v.length, v.length) } }) }} />}
  </>
})
// on a computer: in the orange bar, on every page
export function TopSearch({ q0, onGo, inputRef, ...p }) {
  const [q, setQ] = useState(q0)
  useLayoutEffect(() => { setQ(q0) }, [q0])
  return <div className="en-search"><SearchBox {...p} inputRef={inputRef} value={q} onChange={setQ} onGo={v => { if (v) onGo(v) }} onPick={x => { if (x.k === 'q') setQ(x.v); p.onPick(x, q) }} placeholder="Search products, brands and shops" button /></div>
}
export const Narrow = memo(({ list, go }) => list.length > 1 ? <div className="s-nar" role="list" aria-label="Narrow your search">{list.map(x => <button type="button" role="listitem" key={x.q} onClick={() => go(x.q)}>{x.t}</button>)}</div> : null)
// what was read from the question besides the words: the price, for whom
export const ReadChips = ({ list, set }) => list.length ? <div className="fchips">{list.map(x => <button type="button" key={x.k} aria-label={'Remove ' + x.t} onClick={() => set(x.q)}>{x.t}<i>✕</i></button>)}</div> : null
export const Nothing = ({ q, idx, go, photo }) => {
  const ideas = useMemo(() => popularIn(idx, 8), [idx])
  return <div className="s-no"><span className="s-no-i"><Glass s={30} w={1.8} /></span><h3>{q ? <>No results for “{q}”</> : 'Nothing found'}</h3><p>Check the spelling, or try fewer or other words.</p>{photo}
    {ideas.length > 0 && <><b>Popular in the store</b><div className="s-nar c">{ideas.map(t => <button type="button" key={t} onClick={() => go(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div></>}</div>
}
