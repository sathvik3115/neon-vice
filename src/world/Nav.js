// Coarse top-down knowledge of the whole city (surface class + ground height on a 2 m grid),
// available before any geometry is streamed in. Used for spawning, zones and AI wandering.
import { SURF } from './World.js'
import { fetchAsset } from '../core/assets.js'

const ZONES = [
  ['Hyman Memorial Stadium', -1200, -1790, -620, -1370],
  ['Escobar International', -1430, 60, -790, 1520],
  ['Viceport', -880, 860, -150, 1380],
  ['Little Havana', -860, 60, -400, 860],
  ['Little Haiti', -960, -660, -310, 60],
  ['Downtown', -700, -1870, 190, -660],
  ['Prawn Island', 270, -1490, 540, -1060],
  ['Starfish Island', -330, -30, 250, 420],
  ['Leaf Links', 120, -910, 560, 30],
  ['Vice Point', 540, -1590, 1060, -110],
  ['Washington Beach', 370, -110, 1100, 690],
  ['Ocean Beach', 120, 690, 1100, 1520],
]

export class Nav {
  async init(baseUrl, def, version = '') {
    this.def = def
    const blob = await fetchAsset(baseUrl + def.file + (version ? '?v=' + version : ''), { as: 'blob' })
    const img = new Image()
    img.src = URL.createObjectURL(blob)
    await img.decode()
    URL.revokeObjectURL(img.src)
    const cv = document.createElement('canvas')
    cv.width = def.w; cv.height = def.h
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0)
    const px = ctx.getImageData(0, 0, def.w, def.h).data
    const n = def.w * def.h
    this.surf = new Uint8Array(n)
    this.wall = new Uint8Array(n)
    this.h = new Uint16Array(n)
    for (let i = 0; i < n; i++) {
      const v = px[i * 4]
      this.surf[i] = v === 255 ? 255 : v & 0x3f
      this.wall[i] = v !== 255 && (v & 0x40) ? 1 : 0
      this.h[i] = (px[i * 4 + 1] << 8) | px[i * 4 + 2]
    }
    // street level per 32 m block, so spawns can tell pavements from rooftops
    const B = 16
    this.bw = Math.ceil(def.w / B); this.bh = Math.ceil(def.h / B)
    this.level = new Float32Array(this.bw * this.bh).fill(NaN)
    const tmp = []
    for (let bz = 0; bz < this.bh; bz++) for (let bx = 0; bx < this.bw; bx++) {
      tmp.length = 0
      let low = Infinity
      for (let z = bz * B; z < Math.min(def.h, (bz + 1) * B); z++) for (let x = bx * B; x < Math.min(def.w, (bx + 1) * B); x++) {
        const i = z * def.w + x, sf = this.surf[i]
        if (sf === 255) continue
        if (this.h[i] < low) low = this.h[i]
        if (sf === 1 || sf === 2 || sf === 7 || sf === 3 || sf === 4) tmp.push(this.h[i])
      }
      if (tmp.length > 6) { tmp.sort((a, b) => a - b); this.level[bz * this.bw + bx] = tmp[tmp.length >> 2] } else if (low < Infinity) this.level[bz * this.bw + bx] = low
    }
  }

  // coarse walkability (6 m cells) for path-finding, built on first use
  _coarse() {
    if (this.cw) return
    const d = this.def, C = 3
    this.cW = Math.floor(d.w / C); this.cH = Math.floor(d.h / C)
    this.cw = new Uint8Array(this.cW * this.cH)
    for (let cz = 0; cz < this.cH; cz++) for (let cx = 0; cx < this.cW; cx++) {
      let ok = 0, lo = 65535, hi = 0, walls = 0
      for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) {
        const i = (cz * C + z) * d.w + cx * C + x
        if (this.wall[i]) walls++
        if (this.surf[i] === 255 || this.surf[i] === 6 || !this.atStreet(i)) continue
        ok++
        if (this.h[i] < lo) lo = this.h[i]
        if (this.h[i] > hi) hi = this.h[i]
      }
      if (ok >= 7 && walls < 2 && hi - lo < 1.6 * d.yScale && lo > (0.15 + d.yBias) * d.yScale) this.cw[cz * this.cW + cx] = 1
    }
  }

  // which squares hang together: a search between two islands would look at everything and find nothing
  _islands() {
    const n = this.cw.length, W = this.cW, at = this._isle = new Uint16Array(n), stack = new Int32Array(n)
    let id = 0
    for (let s = 0; s < n; s++) {
      if (!this.cw[s] || at[s]) continue
      if (id < 65535) id++
      let k = 0
      stack[k++] = s; at[s] = id
      while (k) {
        const c = stack[--k], x = c % W
        if (x && this.cw[c - 1] && !at[c - 1]) { at[c - 1] = id; stack[k++] = c - 1 }
        if (x < W - 1 && this.cw[c + 1] && !at[c + 1]) { at[c + 1] = id; stack[k++] = c + 1 }
        if (c >= W && this.cw[c - W] && !at[c - W]) { at[c - W] = id; stack[k++] = c - W }
        if (c + W < n && this.cw[c + W] && !at[c + W]) { at[c + W] = id; stack[k++] = c + W }
      }
    }
  }

  _cell(x, z) {
    const d = this.def
    const cx = Math.floor((x - d.x0) / (d.res * 3)), cz = Math.floor((z - d.z0) / (d.res * 3))
    if (cx < 0 || cz < 0 || cx >= this.cW || cz >= this.cH) return -1
    return cz * this.cW + cx
  }

  _nearestWalk(c) {
    if (c < 0) return -1
    if (this.cw[c]) return c
    const cx = c % this.cW, cz = Math.floor(c / this.cW)
    for (let r = 1; r <= 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
      const x = cx + dx, z = cz + dz
      if (x < 0 || z < 0 || x >= this.cW || z >= this.cH) continue
      if (this.cw[z * this.cW + x]) return z * this.cW + x
    }
    return -1
  }

  // an agent could not get through here: remember it so later paths go round
  block(x, z) { this._coarse(); const c = this._cell(x, z); if (c >= 0) this.cw[c] = 0 }

  // A* over the coarse grid; returns [{x, z}, ...] from start to goal, or null
  path(x0, z0, x1, z1, maxNodes = 9000) {
    this._coarse()
    const W = this.cW
    const s = this._nearestWalk(this._cell(x0, z0)), g = this._nearestWalk(this._cell(x1, z1))
    if (s < 0 || g < 0) return null
    if (!this._isle) this._islands()
    if (this._isle[s] !== this._isle[g]) return null
    if (!this._g) { this._g = new Float32Array(this.cw.length); this._from = new Int32Array(this.cw.length); this._stamp = new Uint32Array(this.cw.length); this._run = 0 }
    const run = ++this._run, G = this._g, from = this._from, stamp = this._stamp
    const gx = g % W, gz = Math.floor(g / W)
    const heap = this._heap ??= [], hf = this._hf ??= []
    heap.length = hf.length = 0
    const push = (n, f) => { let i = heap.length; heap.push(n); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p } heap[i] = n; hf[i] = f }
    const pop = () => {
      const top = heap[0], n = heap.pop(), f = hf.pop()
      if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; heap[i] = heap[c]; hf[i] = hf[c]; i = c } heap[i] = n; hf[i] = f }
      return top
    }
    G[s] = 0; from[s] = -1; stamp[s] = run
    push(s, 0)
    let found = false, nodes = 0
    while (heap.length && nodes++ < maxNodes) {
      const c = pop()
      if (c === g) { found = true; break }
      const cx = c % W, cz = Math.floor(c / W)
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue
        const nx = cx + dx, nz = cz + dz
        if (nx < 0 || nz < 0 || nx >= W || nz >= this.cH) continue
        const n = nz * W + nx
        if (!this.cw[n]) continue
        if (dx && dz && (!this.cw[cz * W + nx] || !this.cw[nz * W + cx])) continue
        const cost = G[c] + (dx && dz ? 1.414 : 1)
        if (stamp[n] === run && G[n] <= cost) continue
        G[n] = cost; from[n] = c; stamp[n] = run
        // the least the rest can cost on this grid, a little favoured: looks at a fraction of the squares
        const ax = Math.abs(nx - gx), az = Math.abs(nz - gz)
        push(n, cost + (ax > az ? ax + az * 0.414 : az + ax * 0.414) * 1.08)
      }
    }
    if (!found) return null
    const d = this.def, k = d.res * 3
    const out = []
    for (let c = g; c >= 0; c = from[c]) out.push({ x: d.x0 + ((c % W) + 0.5) * k, z: d.z0 + (Math.floor(c / W) + 0.5) * k })
    out.reverse()
    return out
  }

  // is this cell at street level rather than on a roof or bridge?
  atStreet(i) {
    const d = this.def
    const lv = this.level[Math.floor(Math.floor(i / d.w) / 16) * this.bw + Math.floor((i % d.w) / 16)]
    return !(Math.abs(this.h[i] - lv) > 3.2 * d.yScale)
  }

  _i(x, z) {
    const d = this.def
    const ix = Math.floor((x - d.x0) / d.res), iz = Math.floor((z - d.z0) / d.res)
    if (ix < 0 || iz < 0 || ix >= d.w || iz >= d.h) return -1
    return iz * d.w + ix
  }

  // surface class at a point: SURF.* or 255 for open water / nothing
  surfAt(x, z) { const i = this._i(x, z); return i < 0 ? 255 : this.surf[i] }

  // height of the top-most surface (roofs included); null over open water
  heightAt(x, z) {
    const i = this._i(x, z)
    if (i < 0 || this.surf[i] === 255) return null
    return this.h[i] / this.def.yScale - this.def.yBias
  }

  // true if the cell and its neighbours are flat ground of one of the wanted classes
  isOpen(x, z, mask, flat = 0.6) {
    const d = this.def
    const i = this._i(x, z)
    if (i < 0 || !((1 << this.surf[i]) & mask)) return false
    if (this.wall[i] || !this.atStreet(i)) return false
    const h = this.h[i]
    for (const o of [-1, 1, -d.w, d.w]) {
      const j = i + o
      if (j < 0 || j >= this.surf.length) return false
      if (this.surf[j] === 255 || Math.abs(this.h[j] - h) > flat * d.yScale) return false
    }
    return true
  }

  // random open point of the wanted surface classes in a ring around (x, z)
  findNear(x, z, rMin, rMax, mask, rng = Math.random, tries = 40) {
    for (let t = 0; t < tries; t++) {
      const a = rng() * Math.PI * 2, r = rMin + (rMax - rMin) * Math.sqrt(rng())
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      if (this.isOpen(px, pz, mask)) return { x: px, y: this.heightAt(px, pz), z: pz }
    }
    return null
  }

  zoneAt(x, z) {
    for (const [name, x0, z0, x1, z1] of ZONES) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return name
    return this.surfAt(x, z) === 255 ? 'Vice City Bay' : 'Vice City'
  }
}

export const MASK = {
  road: 1 << SURF.road,
  pave: 1 << SURF.pave,
  walk: (1 << SURF.pave) | (1 << SURF.other) | (1 << SURF.grass) | (1 << SURF.sand) | (1 << SURF.dirt),
  drive: (1 << SURF.road) | (1 << SURF.tarmac),
  land: (1 << SURF.road) | (1 << SURF.pave) | (1 << SURF.other) | (1 << SURF.grass) | (1 << SURF.sand) | (1 << SURF.dirt) | (1 << SURF.tarmac),
}
