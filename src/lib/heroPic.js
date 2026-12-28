// Everymarkt · everything about banner pictures in one place, used by the store, the early start and the Admin:
// which picture a phone gets, which sizes of it exist, and which shape the banner takes on a screen.
const name = u => String(u || '').split('/').pop()

// Two banners came with a ready phone version (made from the same artwork). r = width / height.
const READY = {
  '75570f74-99a3-4594-8310-b87379536a3e.webp': { r: 1430 / 430, phone: '/banner-0-commission-phone.webp' },
  '6f590ed6-9bb8-4358-ad15-0af870878c25.webp': { r: 3, phone: '/banner-check-first-phone.webp' },
}
const OWN = { r: 1.5, w: 1080, s: [750] }, SHIPPED = { '/banner-0-commission-phone.webp': OWN, '/banner-check-first-phone.webp': OWN }

export const isPhone = () => { try { return !matchMedia('(min-width:600px)').matches } catch { return false } }
export const readyPhone = u => READY[name(u)]?.phone || ''
// imageM = the phone picture of a slide; 'none' = the admin wants the wide one on phones too
export const phoneOf = x => (x.imageM === 'none' ? x.image : x.imageM || readyPhone(x.image) || x.image)

// px (saved with the banner): { [picture]: { r: shape, w: its width, s: [smaller widths that exist] } }
export const about = (u, px) => SHIPPED[u] || px?.[u] || READY[name(u)] || null
export const sized = (u, w) => String(u).replace(/(\.\w+)$/, `-${w}$1`)
// what an <img> needs to download the size that fits this screen, and no more
export const imgSet = (u, px, phone) => { const a = about(u, px); return a?.w && a.s?.length ? { sizes: phone ? 'calc(100vw - 32px)' : '(min-width:1600px) 1440px, (min-width:1320px) 1256px, calc(100vw - 48px)', srcSet: [...a.s.map(w => `${sized(u, w)} ${w}w`), `${u} ${a.w}w`].join(', ') } : null }

export const SHAPE = { phone: 1.5, wide: 3.2 } // the shapes to design for: 1080 × 720 and 2400 × 750
// One shape for the whole banner, in the middle of the pictures it has, so that every picture fills it and nobody loses more than a small edge.
// A wide picture without a phone version does not count on a phone when others have one (it is then shown whole, on a blurred copy).
export function boxShape(rs, phone) {
  const good = rs.filter(r => (phone ? r <= 2.2 : r >= 2.2)), l = good.length ? good : rs
  if (!l.length) return phone ? SHAPE.phone : SHAPE.wide
  const m = Math.sqrt(Math.min(...l) * Math.max(...l)); return phone ? Math.min(3.4, Math.max(1.2, m)) : Math.min(4, Math.max(2.4, m))
}
export const fills = (r, box) => Math.min(r / box, box / r) >= .87
