// Everymarkt · the helper next to the page that prepares the photos for the coloured cards (see cut.js)
import { study } from './cut.js'
onmessage = async ({ data: { id, url, size, known } }) => {
  try {
    const { tone, blob, top, r } = await study(url, size, known, (w, h) => new OffscreenCanvas(w, h)); postMessage({ id, tone, blob, top, r })
  } catch { postMessage({ id }) }
}
