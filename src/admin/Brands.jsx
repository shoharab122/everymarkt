// Admin → Hero → "Beauty brands": which brands the store found by itself, switch them on or off, add a logo.
// Kept next to the banner (site_settings, key "hero" → brands), so the store has it without an extra question.
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase as sb } from '../api'
import { named, topBrands } from '../lib/brands.js'
import './brands.css'

const read = async () => { const { data, error } = await sb.from('site_settings').select('value').eq('key', 'hero').maybeSingle(); if (error) throw error; return data?.value || {} }
export default function Brands({ products, say, upload }) {
  const [cfg, setCfg] = useState(null), [busy, setBusy] = useState(''), [more, setMore] = useState(false), file = useRef(null), who = useRef(null)
  useEffect(() => { let on = true; read().then(v => on && setCfg(v.brands || {})).catch(e => on && say(e.message)); return () => { on = false } }, [say])
  // copies, because the store's way of filling in an empty brand must not end up in the forms of Admin
  const list = useMemo(() => (cfg ? topBrands(named(products.filter(p => p.is_active !== false).map(p => ({ ...p }))), cfg, { all: true }) : []), [products, cfg])
  if (!cfg || !list.length) return null
  const save = async (k, change) => {
    setBusy(k)
    try {
      const v = await read(), next = change({ on: [], off: [], logo: {}, ...v.brands }) // the newest version, so nothing of the banner gets lost
      const { error } = await sb.from('site_settings').upsert({ key: 'hero', value: { ...v, brands: next }, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      if (error) throw error
      setCfg(next); return true
    } catch (e) { say(/fetch|network/i.test(e.message) ? 'No connection. Nothing was changed, please try again.' : e.message); return false } finally { setBusy('') }
  }
  const flip = async b => {
    const no = l => (l || []).filter(x => x !== b.k)
    if (b.hold && !b.on && !window.confirm(`${b.n} is copied very often.\n\nHas the seller shown you the purchase papers (invoice of the brand or an official distributor)?\n\nPress OK only when you have seen them.`)) return
    if (await save(b.k, c => (b.on ? { ...c, on: no(c.on), off: b.hold ? no(c.off) : [...no(c.off), b.k] } : { ...c, off: no(c.off), on: b.hold ? [...no(c.on), b.k] : no(c.on) }))) say(b.on ? `${b.n} is hidden in the store.` : `${b.n} is shown in the store.`)
  }
  const pick = b => { who.current = b; file.current.value = ''; file.current.click() }
  const add = async e => {
    const f = e.target.files?.[0], b = who.current; if (!f || !b) return
    setBusy(b.k); let u; try { u = await upload(f, 'hero') } catch (x) { setBusy(''); return say(x.message) }
    if (await save(b.k, c => ({ ...c, logo: { ...c.logo, [b.k]: u } }))) say(`Logo of ${b.n} saved.`)
  }
  const drop = async b => { if (await save(b.k, c => { const logo = { ...c.logo }; delete logo[b.k]; return { ...c, logo } })) say(`${b.n} shows its name again.`) }
  const shown = list.filter(b => b.on).length, l = more ? list : list.slice(0, 12)
  return <div className="cd br">
    <div className="br-h"><b>Beauty brands</b><small className="mut">Found by itself in the names of your products: {list.length} brands, {shown} shown in the store.</small></div>
    <div className="br-l">{l.map(b => <div key={b.k} className={'br-i' + (b.on ? '' : ' off')}>
      <span className="br-p">{b.logo ? <img src={b.logo} alt="" loading="lazy" decoding="async" /> : <b>{b.n}</b>}</span>
      <span className="br-t"><b>{b.n}</b><small className="mut">{b.count} product{b.count === 1 ? '' : 's'}{b.hold && <em>Often copied</em>}</small></span>
      <button type="button" className="br-b" disabled={!!busy} onClick={() => (b.logo ? drop(b) : pick(b))}>{busy === b.k ? '…' : b.logo ? 'Remove logo' : 'Add logo'}</button>
      <button type="button" role="switch" aria-checked={b.on} aria-label={`Show ${b.n} in the store`} className={'tg' + (b.on ? ' on' : '')} disabled={!!busy} onClick={() => flip(b)}><i /></button>
    </div>)}</div>
    {list.length > 12 && <button type="button" className="bt g sm" onClick={() => setMore(m => !m)}>{more ? 'Show less' : `Show all ${list.length}`}</button>}
    <p className="a-p mut">Without a logo the store shows the name of the brand. Add a logo only when the brand or its distributor allows it. Brands marked “Often copied” stay hidden until you switch them on.</p>
    <input ref={file} type="file" accept="image/*" hidden onChange={add} />
  </div>
}
