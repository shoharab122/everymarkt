// =====================================================================
// Everymarkt · which cosmetic brand is this?
//
//   · Nothing to fill in. Sellers often leave the brand empty, but it stands in the name: "Bioaqua Rose Essence …" → BIOAQUA.
//   · A brand that is not in the list is found too: when three or more beauty products start with the same name.
//   · Brands that are copied very often (perfume and luxury make-up) are not promoted by themselves. Admin → Hero can switch them on.
//   · A name that only looks like a brand ("Laicme") is never shown as that brand.
// No screen here: only the thinking part. The cards are in HomeRows.jsx.
// =====================================================================
import { lookOf } from './looks.js'

// "*" well known, comes first · "^" an everyday word too: only counts at the start of the name · "=" other ways to write it
const LIST = `*COSRX|*Anua|*SKIN1004=skin 1004|*CeraVe|*Beauty of Joseon=joseon|*Laneige|*The Ordinary=^ordinary|*Simple=^simple|*Medicube|*Biodance|*Neutrogena|*Cetaphil|*Garnier|*Pond’s=ponds|*Dove=^dove|*Lakmé=lakme
*L’Oréal Paris=loreal=l oreal|*Maybelline|*Nivea|*Vaseline|*Olay|*Johnson’s=johnsons=johnson johnson|*Kojie San=kojiesan|*Minimalist=^minimalist|*WishCare=wish care|*AXIS-Y=axis y|*Deconstruct=^deconstruct|*Some By Mi=somebymi|*Innisfree|*Missha|*Etude=etude house
*The Face Shop=face shop=thefaceshop|*Nature Republic|*Sunsilk|*TRESemmé=tresemme|*Pantene|*Head & Shoulders=head shoulders=head and shoulders|*OGX|*Mamaearth=mama earth|*NYX=nyx professional makeup|*e.l.f.=e l f|*Revlon|*Rimmel|*Flormar|*Wet n Wild
*Bioderma|*La Roche-Posay=la roche posay=laroche posay|*Vichy|*Avène=avene|*Eucerin|*Aveeno|*Himalaya=^himalaya|*The Body Shop=body shop|*St. Ives=st ives|*Veet|*Clean & Clear=clean clear=clean and clear|*Glow & Lovely=glow lovely=glow and lovely=fair lovely=fair and lovely
BIOAQUA=bio aqua|Laikou|SADOER|3W Clinic|Layer’r=layerr=layer r|Beauty Glazed|Beauty Formulas|Imagic|Hayat=^hayat|BOB=^bob|Christian Dean|Miss Betty|Flarnnor|Chanlanya|Aloha=^aloha|Handaiyan|Tony Moly=tonymoly|Purito|Isntree|Round Lab|Dr.Jart+=dr jart|Dr. Althea=dr althea|Torriden|TIRTIR|numbuzin|Heimish|Klairs|Benton=^benton|Mediheal|JMsolution=jm solution
Skinfood|Holika Holika|It’s Skin=^its skin|Banila Co|Haruharu Wonder=haruharu|Rovectin|iUNIK|Pyunkang Yul|By Wishtrend=wishtrend|Neogen|VT Cosmetics=^vt|Abib|d’Alba=dalba=d alba|celimax|SKINTIFIC|Somethinc|The Originote=originote|Azarine|Glad2Glow|Mistine|Careline|Belo=^belo
Dr. Rashel=dr rashel|Fruit of the Wokali=wokali|One Spring=onespring|Zozu|Venzen|Breylee|Lanbena|Eelhoe|Disaar|Aichun Beauty=aichun|Roushun|Goree|Jergens|Palmer’s=palmers|Bath & Body Works=bath body works=bath and body works|Focallure|O.TWO.O=o two o=otwoo|Pinkflash|Miss Rose|Kiss Beauty|Technic=^technic|Makeup Revolution|I Heart Revolution|Catrice|Milani|L.A. Girl=la girl=l a girl|L.A. Colors=la colors=l a colors|Max Factor|Bourjois|Golden Rose
Swiss Beauty|Blue Heaven|Colorbar|Elle 18|Biotique|Lotus Herbals=lotus herbal|Khadi Natural=khadi|WOW Skin Science|mCaffeine|Dot & Key=dot key=dot and key|Plum=^plum|Pilgrim=^pilgrim|The Derma Co=derma co|Re’equil=reequil|Fixderma|Aqualogica|Dr. Sheth’s=dr sheths|Good Vibes=^good vibes|Hada Labo|Senka|Bioré=biore|Skin Aqua=^skin aqua|Acnes=^acnes|Rohto|Clearasil
Parachute=^parachute|Dabur|Emami|Boroplus=boro plus|Keya=^keya|Meril|Kumarika|Savlon|Dettol|Lux=^lux|Lifebuoy|Herbal Essences|Schwarzkopf|Wella|Matrix=^matrix|Streax|Indulekha|Mielle|Cantu|Rasasi|Lattafa|Ajmal|Al Haramain|Armaf|Afnan|Swiss Arabian|Maison Alhambra|Fogg|Axe=^axe|Engage=^engage|Wild Stone|Set Wet|Old Spice|Nior=^nior|Insight Cosmetics`
// copied very often: only with a yes from Admin
const COPIED = `Victoria’s Secret=victoria secret=victorias secret=^victoria|Huda Beauty|YSL=yves saint laurent|MAC=^mac|Dior|Chanel|Gucci|Versace|Fenty Beauty=fenty|Rare Beauty|Charlotte Tilbury|Kylie Cosmetics=kylie|Anastasia Beverly Hills=anastasia|Urban Decay|Too Faced|NARS=^nars|Tarte=^tarte|Benefit Cosmetics|Bobbi Brown|Estée Lauder=estee lauder|Lancôme=lancome|Clinique|Kiehl’s=kiehls|Creed=^creed|Tom Ford|Jo Malone|Armani|Calvin Klein|Hugo Boss|Davidoff|Dolce & Gabbana=dolce gabbana=dolce and gabbana|Burberry|Hermès=hermes|Prada|Carolina Herrera|Paco Rabanne|Bvlgari|Montblanc|Louis Vuitton|Bombshell=^bombshell`
// words that names of beauty products start with, and that are no brand
const PLAIN = new Set(`a an the new hot best original premium quality professional natural organic herbal pure fresh soft smooth silky matte glossy shiny long lasting waterproof liquid magic mini small big large baby kids women womens men mens female male girls ladies boys unisex face facial body hand hands foot feet lip lips eye eyes hair nail nails skin neck nose teeth oral beauty makeup make cosmetic cosmetics brush brushes sponge puff powder foundation concealer primer blush blusher bronzer highlighter contour palette eyeshadow eyeliner liner kajal mascara lash lashes eyelash eyelashes brow eyebrow lipstick lipgloss gloss balm oil serum toner essence ampoule cream lotion gel mask masks sheet scrub peel peeling cleanser cleansing wash soap shampoo conditioner sunscreen sunblock sun spf perfume parfum attar spray mist splash deodorant roller razor trimmer comb clip clips band set box pack combo gift bottle bag fake false press artificial glitter color colour colors black white red pink blue green gold golden silver brown nude purple rose vitamin collagen hyaluronic niacinamide retinol salicylic glycolic aloe vera tea tree rice snail honey milk lemon orange charcoal turmeric neem saffron papaya coconut argan onion lavender strawberry kiwi blueberry cucumber avocado whitening brightening moisturizing hydrating nourishing anti acne aging dandruff ice egg silicone electric portable reusable cute flower heart butterfly 3d 2in1 4in1 one two three hydra super ultra extra intense instant daily night day luxury classic lavish korean japanese thai india indian`.split(' '))

const flat = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'`´®™©]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const known = new Map(), byKey = new Map() // first word → what can follow · key → brand
let rank = 0
const learn = (text, hold) => { for (const x of text.split(/[|\n]/)) {
  const [head, ...more] = x.split('='), n = head.replace(/^\*/, ''), k = flat(n), b = { k, n, top: head[0] === '*', hold, r: rank++ }; byKey.set(k, b)
  for (const w of new Set([...(more.some(m => m[0] === '^' && flat(m) === k) ? [] : [k]), ...more])) { const only = w[0] === '^', l = flat(w).split(' '), a = known.get(l[0]) || []; a.push({ l, only, b }); a.sort((p, q) => q.l.length - p.l.length); known.set(l[0], a) }
} }
learn(LIST, false); learn(COPIED, true)

// the name of a brand that we know, by its key: 'cosrx' → COSRX
export const brandName = k => byKey.get(k)?.n || ''
export const isBeauty = p => { const g = lookOf(p).g; return g === 'beauty' || g === 'perfume' }
const read = text => {
  const w = flat(text).split(' ')
  for (let i = 0; i < w.length; i++) for (const c of known.get(w[i]) || []) if ((!c.only || i === 0) && c.l.every((x, k) => w[i + k] === x)) return c.b
  return null
}
const seen = new WeakMap(), NONE = /^(no ?brand|none|n a|na|local|generic|china|other|others|unknown|non brand|unbranded|original)$/
// → { k, n, top, hold } or null. What the seller filled in comes first; a brand we know is always written the same way.
export function brandOf(p) {
  if (!p || typeof p !== 'object') return null
  let x = seen.get(p); if (x !== undefined) return x
  x = null
  if (isBeauty(p)) { const own = String(p.brand || '').trim(); x = own ? read(own) || (own.length < 30 && flat(own) && !NONE.test(flat(own)) ? { k: flat(own), n: own, r: 9999 } : null) : read(p.name) }
  seen.set(p, x); return x
}
// one letter less or more, or another one: "laicme" ↔ "lakme"
const near = (a, b) => { if (Math.abs(a.length - b.length) > 2) return false; let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c } return p[b.length] <= 2 }
const looksLike = k => k.length > 3 && [...byKey.keys()].some(b => b !== k && b.length > 3 && near(k, b))

// The seller left the brand empty: fill it in for the whole store, so the card, the product page, the search and the filter know it too.
// (Only on the screen. Nothing is written to the database. A brand that is copied often is not claimed.)
const found = new Map() // brands that are not in the list, found in this visit: one product that is loaded again keeps its brand
export function named(list) {
  for (const p of list || []) { const b = brandOf(p); if (b && !b.hold && p.brand !== b.n) p.brand = b.n }
  const m = new Map() // the brands nobody told us about
  for (const p of list || []) if (!p.brand && isBeauty(p) && !brandOf(p)) { const w = String(p.name || '').trim().split(/\s+/)[0], k = flat(w); if (k.length > 2 && !/^\d/.test(k) && !k.includes(' ') && !PLAIN.has(k) && /^\p{Lu}/u.test(w)) { const a = m.get(k); a ? a.push([p, w]) : m.set(k, [[p, w]]) } }
  for (const [k, a] of m) if (found.has(k) || (a.length > 2 && !looksLike(k))) { const b = found.get(k) || { k, n: a[0][1], r: 9000 }; found.set(k, b); for (const [p] of a) { p.brand = b.n; seen.set(p, b) } }
  return list
}

// cfg: { on: [], off: [], logo: {} } from Admin → Hero. all: also the ones that are switched off (for Admin).
// → [{ k, n, count, from, pics: [product, …], logo, hold, on }], the best known and the biggest first
export function topBrands(list, cfg, { isOut = () => false, all = false, max = 18 } = {}) {
  const m = new Map(), yes = new Set(cfg?.on), no = new Set(cfg?.off), logo = cfg?.logo || {}
  for (const p of list) {
    const b = brandOf(p); if (!b || p.is_active === false || isOut(p) || !(+p.price > 0)) continue
    const on = b.hold ? yes.has(b.k) : !no.has(b.k); if (!on && !all) continue
    let x = m.get(b.k); if (!x) m.set(b.k, x = { k: b.k, n: b.n, count: 0, from: Infinity, pics: [], hold: !!b.hold, on, logo: logo[b.k] || '', v: (b.top ? 4 : 0) - Math.min(b.r, 999) / 1000 })
    x.count++; x.from = Math.min(x.from, +p.price); if (x.pics.length < 3 && (p.image_url || p.images?.[0])) x.pics.push(p)
  }
  const v = x => x.v + Math.min(x.count, 9) + (x.logo ? 2 : 0)
  return [...m.values()].filter(x => all || x.pics.length).sort((a, b) => v(b) - v(a)).slice(0, all ? 200 : max)
}
