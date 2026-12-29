// Everymarkt · the helper next to the page that prepares the photos for the coloured cards (see cut.js)
import { study } from './cut.js'
onmessage = async ({ data: { id, urls, size, known, first } }) => {
  try {
    const { tone, blob, top, r, nr } = await study(urls, size, known, (w, h) => new OffscreenCanvas(w, h), first); postMessage({ id, tone, blob, top, r, nr })
  } catch { postMessage({ id }) }
}
