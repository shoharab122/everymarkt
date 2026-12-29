// Everymarkt · picture links: finding them in any text, and knowing what a picture is.
// Used by "Add many products", by the product forms and by the server (worker/index.js). No screen and no internet in here.

// Everything between spaces, new lines, quotes and commas that starts with http. A comma inside a link stays in it
// ("…/w_400,h_400/a.jpg"). Lists from other programs work too: ["https:\/\/shop.com\/a.jpg","…"]
export function linksIn(v) {
  const s = String(v ?? '').replace(/\\+\//g, '/').replace(/&amp;/g, '&'), out = []
  for (let u of s.match(/\b(?:https?:\/\/|www\.(?=\S+\/))[^\s"'<>|\\^`{}]+/gi) || []) {
    // two links with only a comma or semicolon between them
    for (let p of u.split(/[,;]+(?=https?:\/\/)/i)) {
      p = p.replace(/[\],;.!]+$/, ''); if (!p.includes('(')) p = p.replace(/\)+$/, '')
      if (/^www\./i.test(p)) p = 'https://' + p
      try { const h = new URL(p); if (h.hostname.includes('.') && !out.includes(h.href)) out.push(h.href) } catch { /* not a link */ }
    }
  }
  return out
}
// "Share" links of Google Drive and Dropbox open a page: this is the address of the picture itself
export function directLink(link) {
  try {
    const u = new URL(link), h = u.hostname.toLowerCase()
    if (h === 'drive.google.com' || h === 'docs.google.com') { const id = (u.pathname.match(/\/d\/([\w-]{15,})/) || [])[1] || u.searchParams.get('id'); if (id) return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}` }
    if (/(^|\.)dropbox\.com$/.test(h)) { u.searchParams.delete('dl'); u.searchParams.set('raw', '1'); return u.href }
    return u.href
  } catch { return String(link || '') }
}
export const hostOf = link => { try { return new URL(link).hostname.replace(/^www\./, '') } catch { return '' } }
// the file name in a link: "1785504422_ujYOTcRG.webp"
export function nameOf(link) {
  try { const p = new URL(link).pathname.split('/').filter(Boolean).pop() || ''; try { return decodeURIComponent(p) } catch { return p } } catch { return '' }
}
export const looksLikePicture = link => /\.(jpe?g|png|webp|gif|avif|bmp|heic|jfif)$/i.test(nameOf(link)) || /(^|\.)(cloudinary\.com|googleusercontent\.com|imgur\.com|ibb\.co|media-amazon\.com)$/.test(hostOf(link)) || /\/(image|images|photo|photos|uploads?|media|products?)\/.*\d/i.test(link) && /[?&](w|width|im|tr|fit|format)=/i.test(link)

// What a file really is, by its first bytes (never by its name): '' = not a picture we know, 'page' = a web page
export function picKind(b) {
  const t = (a, n) => String.fromCharCode(...b.subarray(a, a + n))
  if (b.length < 12) return ''
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x89 && t(1, 3) === 'PNG') return 'image/png'
  if (t(0, 4) === 'RIFF' && t(8, 4) === 'WEBP') return 'image/webp'
  if (t(0, 4) === 'GIF8') return 'image/gif'
  if (t(4, 4) === 'ftyp') return /avi[fs]/.test(t(8, 24)) ? 'image/avif' : /hei[cmsx]|hev[cmsx]|mif1|msf1/.test(t(8, 24)) ? 'image/heic' : ''
  if (t(0, 2) === 'BM' && b.length > 60) return 'image/bmp'
  return /^\s*(<!doctype|<html|<head|<body|<!--|<\?xml|<svg)/i.test(t(0, Math.min(b.length, 200)).replace(/^\u00ef\u00bb\u00bf/, '')) ? 'page' : ''
}
