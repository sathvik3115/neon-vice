// Draws the tiles of the street map away from the game's own thread.
import { decode, paint } from './atlas.js'

let A = null
self.onmessage = ({ data: m }) => {
  if (m.atlas) { A = decode(m.atlas); return }
  try {
    const c = new OffscreenCanvas(m.px, m.px)
    paint(c.getContext('2d', { alpha: false }), A, m.x, m.z, m.size, m.px)
    const bmp = c.transferToImageBitmap()
    self.postMessage({ key: m.key, bmp }, [bmp])
  } catch (e) { self.postMessage({ key: m.key, error: String(e?.message || e) }) }
}
