// Tiles of the street map, shared by the minimap and the city map. Each level has twice the detail of the one before it.
import { fetchAsset } from '../../core/assets.js'
import { ATLAS } from './version.js'
import { decode, paint, landPath, SEA } from './atlas.js'
// inlined into the bundle: a separate file would be one more download from the slow host, after the game is already up
import TilerWorker from './tiler.worker.js?worker&inline'

export const PX = 512
const LEVELS = [0.25, 0.5, 1, 2, 4, 8]     // points a metre
const KEEP = 90
const BUSY = 6

export class Tiles {
  constructor() {
    this.atlas = null
    this.map = new Map()      // key -> { bmp, used }
    this.wait = new Map()     // key -> job, sent or not
    this.sent = 0
    this.tick = 0
    this.version = 0          // goes up with every tile that comes in
    this.ready = null
  }

  // Once, as soon as the game's own files are in.
  load() {
    return this.ready ||= fetchAsset('world/atlas.json?v=' + ATLAS, { as: 'json' }).then((d) => {
      this.atlas = decode(d)
      this.land = landPath(this.atlas)
      this._start(d)
      this.base()
      this.version++
      return this.atlas
    })
  }

  _start(d) {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return
    try {
      const w = new TilerWorker()
      w.onmessage = ({ data }) => { this.sent--; if (data.bmp) this._put(data.key, data.bmp); else this._self(); this._send() }
      w.onerror = (e) => { console.warn('[map] tiles', e.message || 'worker failed'); this._self() }
      w.postMessage({ atlas: d })
      this.worker = w
      // a worker that never answers (blocked by a browser setting, say): then the page draws the tiles itself
      setTimeout(() => { if (this.worker === w && !this.map.size) { console.warn('[map] tiles', 'worker silent'); this._self() } }, 8000)
    } catch { this.worker = null }
  }

  // no worker (any more): the page draws them itself, one at a time
  _self() { this.worker?.terminate(); this.worker = null; this.sent = 0; for (const j of this.wait.values()) j.sent = false; this._send() }

  _put(key, bmp) {
    this.wait.delete(key)
    this.map.set(key, { bmp, used: this.tick })
    this.version++
    if (this.map.size > KEEP) {
      const old = [...this.map].filter(([k]) => !k.startsWith('0/')).sort((a, b) => a[1].used - b[1].used)
      for (const [k, v] of old.slice(0, this.map.size - KEEP)) { v.bmp.close?.(); this.map.delete(k) }
    }
  }

  // the coarsest level is always there to fall back on
  base() { const A = this.atlas, s = PX / LEVELS[0]; for (let i = 0; i * s < A.maxX - A.minX; i++) for (let j = 0; j * s < A.maxZ - A.minZ; j++) this._ask(0, i, j) }

  _ask(l, i, j) {
    const key = l + '/' + i + '/' + j
    const job = this.wait.get(key)
    if (job) { job.at = this.tick; return }
    const size = PX / LEVELS[l]
    this.wait.set(key, { key, l, x: this.atlas.minX + i * size, z: this.atlas.minZ + j * size, size, px: PX, at: this.tick, sent: false })
    this._send()
  }

  _send() {
    if (!this.atlas) return
    // what is still wanted, newest first; the rest is dropped
    for (const [k, j] of this.wait) if (!j.sent && j.l > 0 && j.at < this.tick - 40) this.wait.delete(k)
    if (!this.worker) {
      if (this.own || !this.wait.size) return
      this.own = setTimeout(() => {
        this.own = 0
        const j = [...this.wait.values()].sort((a, b) => a.l - b.l)[0]
        if (!j) return
        const c = Object.assign(document.createElement('canvas'), { width: PX, height: PX })
        paint(c.getContext('2d', { alpha: false }), this.atlas, j.x, j.z, j.size, PX)
        this._put(j.key, c)
        this._send()
      }, 16)
      return
    }
    while (this.sent < BUSY) {
      let best = null
      for (const j of this.wait.values()) if (!j.sent && (!best || j.l === 0 || (best.l > 0 && j.at > best.at))) best = j
      if (!best) return
      best.sent = true; this.sent++
      this.worker.postMessage({ key: best.key, x: best.x, z: best.z, size: best.size, px: PX })
    }
  }

  level(k) { let l = 0; while (l < LEVELS.length - 1 && LEVELS[l] * 1.3 < k) l++; return l }

  // Draws what lies between the corners. The context is already in world metres; k is its scale in real points a metre.
  // Returns true when every tile was there at full detail.
  draw(ctx, x0, z0, x1, z1, k) {
    const A = this.atlas
    if (!A) return false
    this.tick++
    x0 = Math.max(x0, A.minX); z0 = Math.max(z0, A.minZ); x1 = Math.min(x1, A.maxX); z1 = Math.min(z1, A.maxZ)
    if (x1 <= x0 || z1 <= z0) return true
    const l = this.level(k), s = PX / LEVELS[l]
    let full = true
    const eps = 0.35 / k // no seams between neighbours
    for (let j = Math.floor((z0 - A.minZ) / s); j <= Math.floor((z1 - 0.001 - A.minZ) / s); j++) for (let i = Math.floor((x0 - A.minX) / s); i <= Math.floor((x1 - 0.001 - A.minX) / s); i++) {
      const t = this.map.get(l + '/' + i + '/' + j)
      const x = A.minX + i * s, z = A.minZ + j * s
      if (t) { t.used = this.tick; ctx.drawImage(t.bmp, x, z, s + eps, s + eps); continue }
      full = false
      if (!this.quiet) this._ask(l, i, j) // while the scale runs on, what is there will do
      this._stand(ctx, l, i, j, x, z, s, eps)
    }
    return full
  }

  // the nearest coarser tile, cut to size, until the real one is in
  _stand(ctx, l, i, j, x, z, s, eps) {
    for (let up = 1; up <= l; up++) {
      const n = 2 ** up, t = this.map.get((l - up) + '/' + Math.floor(i / n) + '/' + Math.floor(j / n))
      if (!t) continue
      t.used = this.tick
      const c = PX / n
      ctx.drawImage(t.bmp, (i % n) * c, (j % n) * c, c, c, x, z, s + eps, s + eps)
      return
    }
  }

  // the name of the street at a point, if there is one close by
  streetAt(x, z, max = 45) {
    let best = null, bd = max
    for (const s of this.atlas?.streets || []) {
      const b = s.box
      if (x < b[0] - bd || x > b[2] + bd || z < b[1] - bd || z > b[3] + bd) continue
      for (let i = 2; i < s.p.length; i += 2) {
        const ax = s.p[i - 2], az = s.p[i - 1], bx = s.p[i] - ax, bz = s.p[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1)))
        const d = Math.hypot(x - ax - bx * t, z - az - bz * t)
        if (d < bd) { bd = d; best = s }
      }
    }
    return best ? this.atlas.names[best.name] || '' : ''
  }
}
export { SEA }
