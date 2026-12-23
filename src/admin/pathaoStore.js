import { useCallback, useEffect, useState } from 'react'
import { supabase as sb } from '../api'

// Everything the admin needs to know about Pathao, loaded once and shared by the order window, the menu badge and the Pathao page.
// Needs supabase-approve-pathao-v12.sql and the Edge Function "pathao".
let data = { config: null, stores: [], jobs: [], err: '', ready: false }, busy = null, timer = 0
const subs = new Set()
const put = d => { data = d; subs.forEach(f => f(d)) }
const missing = m => /does not exist|schema cache|could not find/i.test(m || '')

export function loadPathao() {
  if (!sb) return Promise.resolve()
  return busy || (busy = (async () => {
    try {
      const { data: d, error } = await sb.rpc('pathao_admin')
      put(error ? { ...data, ready: true, err: missing(error.message) ? 'sql' : 'net' } : { config: d.config, stores: d.stores || [], jobs: d.jobs || [], err: '', ready: true })
    } catch { put({ ...data, ready: true, err: 'net' }) } finally { busy = null }
  })())
}
// after an approval the parcel is booked within seconds: look again a few times
export const pathaoSoon = () => { [600, 3500, 8000, 16000].forEach(t => setTimeout(loadPathao, t)) }

export function usePathao() {
  const [d, setD] = useState(data)
  useEffect(() => {
    subs.add(setD); setD(data); if (!data.ready) loadPathao()
    if (subs.size === 1) timer = setInterval(() => { if (!document.hidden) loadPathao() }, 30000)
    return () => { subs.delete(setD); if (!subs.size) clearInterval(timer) }
  }, [])
  return d
}
export const needsYou = j => ['needs_store', 'failed', 'unsure', 'ready'].includes(j.status) || (!!j.alert && j.status !== 'cancelled')

// the database part (settings, send, cancel …)
export async function pathaoRpc(fn, args) {
  const { data: r, error } = await sb.rpc(fn, args)
  if (error) throw new Error(missing(error.message) ? 'Run supabase-approve-pathao-v12.sql in the Supabase SQL editor first.' : error.message)
  await loadPathao(); return r
}
// questions to Pathao itself (pickup points, areas, test). They go through the Edge Function: the keys never reach the browser
export async function pathaoAsk(body) {
  const { data: r, error } = await sb.functions.invoke('pathao', { body })
  if (error) throw new Error('The Pathao function did not answer. In Supabase → Edge Functions, check that "pathao" is deployed and Verify JWT is off.')
  if (!r?.ok) throw new Error(r?.error || 'Pathao did not answer. Try again in a minute.')
  return r
}
export const useAct = say => {
  const [on, setOn] = useState('')
  const act = useCallback(async (key, fn) => { setOn(key); try { return await fn() } catch (e) { say(e.message || 'Something went wrong. Try again.') } finally { setOn('') } }, [say])
  return [on, act]
}