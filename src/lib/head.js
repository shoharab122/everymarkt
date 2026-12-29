// The title, the text and the address of the page that is open, for the browser tab and for Google (which runs the store before it reads it).
import { SITE } from './pages.js'
const tag = (sel, name, attr, make) => { let e = document.head.querySelector(sel); if (!e && make) { e = document.createElement(name); for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v); document.head.appendChild(e) } return e }
let last = ''
export function setHead(m, hide) {
  const now = m.path + m.title + !!hide; if (now === last) return; last = now
  document.title = m.title
  tag('meta[name="description"]', 'meta', { name: 'description' }, true).setAttribute('content', m.desc)
  tag('link[rel="canonical"]', 'link', { rel: 'canonical' }, true).setAttribute('href', SITE + (m.canon || m.path))
  const r = tag('meta[name="robots"]', 'meta', { name: 'robots' }, hide); if (hide) r.setAttribute('content', 'noindex'); else r?.remove()
}
