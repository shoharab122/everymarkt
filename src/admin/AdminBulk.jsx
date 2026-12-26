// Admin → Products → "Add many": the same screen as in the Seller Centre, for Everymarkt's own products and for any seller's shop.
// Loaded only when it is opened.
import { useMemo, useState } from 'react'
import { supabase as sb, productsChanged } from '../api'
import BulkAdd from '../lib/BulkAdd.jsx'
import { NEEDS_SQL, optionsKept } from '../lib/catalog.js'
import { isLost, settle, NOT_SAVED } from '../lib/net.js'
import { preparePhoto, productById, SAME_ID, uploadImage } from '../seller/sellerApi.js'
import { publishNow } from './Admin.jsx'

const LBL = { pending: 'not verified yet', suspended: 'suspended', rejected: 'rejected' }
export default function AdminBulk({ d, shop0 = '', say, reload, onClose }) {
  const [sid, setSid] = useState(shop0), shops = d.shops || []
  const cur = shops.find(s => s.id === sid), own = sid === 'own', shop = useMemo(() => ({ id: own ? '' : sid, name: own ? 'Everymarkt' : cur?.name || '' }), [own, sid, cur?.name])
  const names = useMemo(() => d.products.filter(p => (own ? !p.shop_id : p.shop_id === sid)).map(p => p.name), [d.products, own, sid])
  const by = n => (a, b) => String(a.name).localeCompare(String(b.name)) * n, open = shops.filter(s => s.status === 'approved').sort(by(1)), shut = shops.filter(s => s.status !== 'approved').sort(by(1))
  // photos go in the seller's own folder, so the seller can edit the product later. If the storage does not allow that: Everymarkt's folder
  const upload = async f => {
    if (shop.id) { try { return await uploadImage(shop.id, f) } catch (e) { if (!/storage permission/i.test(e.message)) throw e } }
    return uploadImage(shop.id, f, 1000, 'products')
  }
  const save = async ({ form: f, extras: x }, urls, id) => {
    const v = x.variants || [{ label: 'Standard', mult: 1 }], counted = v.some(o => o.stock != null)
    const row = { id, name: f.name, brand: f.brand || null, tag: f.tag || null, category_id: f.category_id, price: f.price, stock: counted ? v.reduce((t, o) => t + (+o.stock || 0), 0) : f.stock === '' ? null : f.stock, emoji: null, image_url: urls[0], images: urls, is_active: true, variants: v, features: x.features, description: x.description, attrs: x.attrs, rating: null, reviews: 0, ...(shop.id ? { shop_id: shop.id } : {}) }
    const { data, error } = await sb.from('products').insert(row).select()
    if (isLost(error) || SAME_ID.test(error?.message)) { const g = await settle(() => productById(id)); if (g) return publishNow(g); throw new Error(g === null ? NOT_SAVED : 'Your connection dropped. Press Add again: it first looks if the product is already there.') }
    if (error) throw new Error(NEEDS_SQL.test(error.message) ? 'Run supabase-product-options-v10.sql in the Supabase SQL editor first.' : /row-level|permission/i.test(error.message) ? 'This account may not add products to this shop.' : error.message)
    if (!data?.length) throw new Error('Not saved. This account may not have permission to add products.')
    if (!optionsKept(data[0], x.variants)) throw new Error('Added, but the sizes and colours were not saved. Run supabase-product-options-v10.sql first.')
    return publishNow(data[0])
  }
  const head = busy => <div className="bk-p"><label className="bk-f"><span>Which shop are these products for?</span><select value={sid} disabled={busy} onChange={e => setSid(e.target.value)}><option value="">Choose a shop</option><option value="own">Everymarkt (own products)</option>{open.length > 0 && <optgroup label="Sellers">{open.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}{shut.length > 0 && <optgroup label="Shops that are not open">{shut.map(s => <option key={s.id} value={s.id}>{s.name} ({LBL[s.status] || s.status})</option>)}</optgroup>}</select></label>
    {cur && cur.status !== 'approved' && <p className="bk-mut">{cur.name} is {LBL[cur.status] || cur.status}. Customers see the products when the shop is open.</p>}</div>
  return <div className="pg"><BulkAdd cats={d.cats} shop={shop} names={names} min={1} stockNeeded={!!shop.id} head={head} ready={sid ? '' : 'Choose a shop first'} draftKey="admin" say={say} prepare={preparePhoto} upload={upload} save={save} find={productById} onClose={onClose}
    onFinish={n => { if (n) { productsChanged(); reload() } }}
    doneText={r => (r.live < r.n ? 'Some photos wait in Photo review.' : cur && cur.status !== 'approved' ? 'Customers see them when the shop is open.' : `They are live in ${own ? 'the store' : cur?.name + '’s shop'} now.`)} /></div>
}
