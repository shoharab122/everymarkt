// =====================================================================
// Everymarkt · reads Excel (.xlsx) and CSV files and makes the Excel template, in the browser.
// No library and nothing is sent anywhere: an .xlsx file is a zip with XML in it.
// Loaded only when somebody uses a file.
// =====================================================================
import { parseText } from './bulk.js'

const MAX_FILE = 15e6, MAX_XML = 80e6, MAX_LINES = 2000
const NOT_THIS = 'This file cannot be read. In Excel choose “Save as” → Excel Workbook (.xlsx) or CSV, then try again.'

// ---------------- reading ----------------
async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old for Excel files. Save the file as CSV, or copy the rows and paste them.')
  const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX_XML) { r.cancel(); throw new Error('This Excel file is too big. Split it into smaller files.') } parts.push(value) }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}
function openZip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22
  for (const stop = Math.max(0, u.length - 65557); e >= stop && v.getUint32(e, true) !== 0x06054b50; e--);
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Error(NOT_THIS)
  const files = new Map(), td = new TextDecoder(); let p = v.getUint32(e + 16, true)
  for (let i = v.getUint16(e + 10, true); i > 0 && p + 46 <= u.length && v.getUint32(p, true) === 0x02014b50; i--) {
    const nl = v.getUint16(p + 28, true)
    files.set(td.decode(u.subarray(p + 46, p + 46 + nl)), { m: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) })
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return async name => {
    const f = files.get(name) || files.get(name.replace(/^\//, '')); if (!f) return ''
    const at = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = u.subarray(at, at + f.size)
    return td.decode(f.m === 0 ? raw : await inflate(raw))
  }
}
const xml = t => { const d = new DOMParser().parseFromString(t, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error(NOT_THIS); return d }
const all = (n, tag) => Array.from(n.getElementsByTagNameNS('*', tag))
// text of a cell, without the reading aid (rPh) that some Asian files carry
const textOf = n => all(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')
const colNo = ref => { let n = 0; for (const c of String(ref).replace(/[^A-Z]/gi, '').toUpperCase()) n = n * 26 + c.charCodeAt(0) - 64; return n - 1 }

export async function readXlsx(buf) {
  const open = openZip(buf), wb = await open('xl/workbook.xml'); if (!wb) throw new Error(NOT_THIS)
  const rels = new Map(all(xml(await open('xl/_rels/workbook.xml.rels')), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]))
  const sheets = all(xml(wb), 'sheet').filter(s => !/hidden/i.test(s.getAttribute('state') || ''))
  const ss = await open('xl/sharedStrings.xml'), shared = ss ? all(xml(ss), 'si').map(textOf) : []
  for (const s of sheets) { // the first sheet that has something in it
    const id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id'), t = rels.get(id); if (!t) continue
    const src = await open(t.startsWith('/') ? t.slice(1) : 'xl/' + t); if (!src) continue
    const rows = []
    for (const r of all(xml(src), 'row')) {
      if (rows.length >= MAX_LINES) break
      const out = []; let i = 0
      for (const c of all(r, 'c')) {
        const ref = c.getAttribute('r'); if (ref) i = colNo(ref)
        if (i > 200) break
        const k = c.getAttribute('t'), v = all(c, 'v')[0]?.textContent ?? '', pic = /\bIMAGE\s*\(\s*"(https?:[^"]+)"/i.exec(all(c, 'f')[0]?.textContent || '')?.[1] // =IMAGE("https://…")
        out[i++] = pic ? pic : k === 's' ? shared[+v] ?? '' : k === 'inlineStr' ? textOf(c) : k === 'e' ? '' : k === 'b' || k === 'str' ? v : v !== '' && Number.isFinite(+v) ? String(+(+v).toPrecision(12)) : v
      }
      const line = Array.from(out, c => String(c ?? '').trim()); if (line.some(Boolean)) rows.push(line)
    }
    if (rows.length) return rows
  }
  return []
}
// any file the seller picks → rows of cells
export async function readTable(file) {
  if (file.size > MAX_FILE) throw new Error('This file is too big (max 15 MB). Photos do not belong inside the Excel file: add them on this page.')
  const buf = await file.arrayBuffer(), b = new Uint8Array(buf.slice(0, 8))
  if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(buf)
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('This is an old Excel file (.xls) or it has a password. In Excel choose “Save as” → Excel Workbook (.xlsx) without a password.')
  if (/^image\//.test(file.type) || (b[0] === 0x25 && b[1] === 0x50) || /\.(numbers|pdf|docx?)$/i.test(file.name)) throw new Error(NOT_THIS)
  let t
  if (b[0] === 0xff && b[1] === 0xfe) t = new TextDecoder('utf-16le').decode(buf)
  else { try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { t = new TextDecoder('windows-1252').decode(buf) } }
  if (t.includes('\u0000')) throw new Error(NOT_THIS)
  return parseText(t).rows.slice(0, MAX_LINES)
}

// ---------------- the template ----------------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc = u => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function makeZip(files) {
  const te = new TextEncoder(), parts = [], dir = []; let at = 0
  for (const [name, text] of files) {
    const n = te.encode(name), d = te.encode(text), c = crc(d), h = new DataView(new ArrayBuffer(30)), k = new DataView(new ArrayBuffer(46))
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x5a21, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true)
    k.setUint32(0, 0x02014b50, true); k.setUint16(4, 20, true); k.setUint16(6, 20, true); k.setUint16(8, 0x800, true); k.setUint16(14, 0x5a21, true); k.setUint32(16, c, true); k.setUint32(20, d.length, true); k.setUint32(24, d.length, true); k.setUint16(28, n.length, true); k.setUint32(42, at, true)
    parts.push(h.buffer, n, d); dir.push(k.buffer, n); at += 30 + n.length + d.length
  }
  const size = dir.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22))
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true)
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
const X = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const cellX = (v, r, c, s) => { const ref = String.fromCharCode(65 + c) + r; return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${X(v)}</t></is></c>` }
const sheetX = (rows, widths, extra = '', head = true) => `${HEAD}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0">${head ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''}</sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => (v === '' || v == null ? '' : cellX(v, i + 1, c, head && !i ? 1 : 0))).join('')}</row>`).join('')}</sheetData>${extra}</worksheet>`
export const T_COLS = ['Name', 'Category', 'Price', 'Stock', 'Colours', 'Sizes', 'Brand', 'Description', 'Photos', 'Net weight or volume', 'Expiry date']

export function makeTemplate(cats) {
  const names = cats.map(c => c.name), w = [38, 24, 11, 10, 24, 20, 18, 60, 60, 22, 14], a = names[0] || 'Fashion', b = names[1] || a
  const ex = [T_COLS,
    ['Cotton panjabi, navy', a, 1250, 5, 'Navy, White', 'M, L, XL, XXL', 'No brand', 'Soft cotton panjabi for Eid and Friday prayers. Light fabric with fine embroidery on the collar.', 'https://yourshop.com/photos/panjabi-1.jpg, https://yourshop.com/photos/panjabi-2.jpg', '', ''],
    ['Leather wallet for men', b, 650, 20, 'Black, Brown', '', 'No brand', 'Slim leather wallet with 6 card pockets and a coin pocket. Fits every pocket.', 'wallet-1.jpg, wallet-2.jpg', '', ''],
    ['Rice face wash', cats.find(c => /skin|face|beauty|cosmetic/i.test(c.name))?.name || a, 480, 12, '', '', 'No brand', 'Gentle face wash with rice water for normal and dry skin. Use it in the morning and in the evening.', '', '100 ml', '30/10/2029']]
  const help = [['How it works'], ['1. Fill in the sheet “Products”. One line is one product. Only the name and the price are needed to start.'], ['2. Stock: with colours or sizes, this is the stock of each one.'], ['3. Colours and sizes: put a comma between them. M-XXL also works.'], ['4. Photos: links of your pictures (https://…) or the names of your photo files, with a comma between them. Or leave it empty and add the photos on the page.'], ['5. A picture link opens only the picture, not a web page. Use pictures that belong to you.'], ['6. Net weight or volume, and Expiry date (day/month/year): for cosmetics, perfume and food.'], ['7. Save the file and choose it on the page “Add many products”.']]
  const list = names.length ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="B2:B1000"><formula1>Categories!$A$1:$A$${names.length}</formula1></dataValidation></dataValidations>` : ''
  const sheets = [['Products', sheetX([T_COLS], w, list)], ['Example', sheetX(ex, w)], ['Categories', sheetX(names.map(n => [n]), [34], '', false)], ['Help', sheetX(help, [110])]]
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
  return makeZip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets>${sheets.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId99" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF05722"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map(([, s], i) => [`xl/worksheets/sheet${i + 1}.xml`, s]),
  ])
}
