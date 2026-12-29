// Everymarkt · keeps unfinished products (with their photos) on this device, so a closed tab, a phone call or an empty battery
// does not cost the seller an hour of work. Kept for 7 days, per shop. If the browser does not allow it, everything still works, only without this.
const DB = 'everymarkt-bulk', DAYS = 7 * 864e5
let opening = null
const open = () => opening || (opening = new Promise((res, rej) => {
  const q = indexedDB.open(DB, 1)
  q.onupgradeneeded = () => { q.result.createObjectStore('rows'); q.result.createObjectStore('pics') }
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); opening = null }; res(q.result) }
  q.onerror = q.onblocked = () => { opening = null; rej(q.error || new Error('blocked')) }
}))
const run = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(['rows', 'pics'], mode), out = fn(t.objectStore('rows'), t.objectStore('pics')); t.oncomplete = () => res(out?.result ?? out); t.onerror = t.onabort = () => rej(t.error) }) }
const range = key => IDBKeyRange.bound(key + '|', key + '|\uffff')

// a photo that comes from a link is kept as its link until it is here, so it is fetched again next time
// a photo is written once, the lines (small) every time something changes
export const keepPic = (key, p) => run('readwrite', (_, pics) => pics.put({ file: p.file, small: p.small }, key + '|' + p.id)).catch(() => {})
export const keepRows = (key, rows) => run('readwrite', r => r.put({ t: Date.now(), rows: rows.map(x => ({ ...x, st: '', ph: x.ph.filter(p => p.st === 'ok' || p.link).map(({ id, name, url, for: f, link, st }) => ({ id, name, url, for: f, st: st === 'ok' ? 'ok' : 'prep', ...(link ? { link } : {}) })) })) }, key)).catch(() => {})
export const dropDraft = key => run('readwrite', (r, pics) => { r.delete(key); pics.delete(range(key)) }).catch(() => {})
export async function readDraft(key) {
  try {
    const d = await run('readonly', r => r.get(key))
    if (!d?.rows?.length) return null
    if (Date.now() - d.t > DAYS) { dropDraft(key); return null }
    const pics = new Map(); await run('readonly', (_, s) => { const q = s.openCursor(range(key)); q.onsuccess = () => { const c = q.result; if (c) { pics.set(c.key.slice(key.length + 1), c.value); c.continue() } } })
    return { t: d.t, rows: d.rows.map(r => ({ ...r, ph: r.ph.map(p => ({ ...p, ...pics.get(p.id) })).filter(p => p.file || p.url || p.link) })) }
  } catch { return null }
}
