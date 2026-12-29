// The choices of Admin → Hero → "Beauty brands": { on: [], off: [], logo: {} }.
// They are kept with the banner settings (site_settings, key "hero"), which the store asks first of all, so no extra question is needed.
let cfg = null; const subs = new Set()
try { cfg = JSON.parse(localStorage.getItem('pk_brands')) } catch { /* storage unavailable */ }
export const setBrandCfg = v => { const n = v && typeof v === 'object' ? v : null, s = JSON.stringify(n); if (s === JSON.stringify(cfg)) return; cfg = n; try { localStorage.setItem('pk_brands', s) } catch { /* ignore */ } subs.forEach(f => f()) }
export const getBrandCfg = () => cfg
export const onBrandCfg = f => { subs.add(f); return () => subs.delete(f) }
