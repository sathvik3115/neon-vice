// What a pedestrian knows about the city: the 2 m navigation grid sorted into surfaces with a walking cost,
// cut down to the parts that are connected to the streets, with a small A* that prefers pavements and crossings.
import { hashSeed, rng } from '../../chars/looks.js'

export const G = { none: 0, pave: 1, other: 2, dirt: 3, grass: 4, sand: 5, road: 6, tarmac: 7, crossing: 8 }
const FROM_SURF = [G.other, G.road, G.pave, G.grass, G.sand, G.dirt, G.none, G.tarmac]
//            none pave other dirt grass sand road tarmac crossing
const COST = [0, 1, 1.35, 1.6, 2.1, 2.6, 11, 5, 1.6]
const EDGE = 0x10            // next to a wall or a drop
const STEP = 6               // largest height change between cells, in grid units (1/8 m)
const WIN = 176              // A* window, cells
const MIN_AREA = 5000        // smaller islands of ground (roofs, yards behind walls) are left out

export class WalkGrid {
  constructor(nav) {
    this.nav = nav
    const d = nav.def
    this.w = d.w; this.h = d.h; this.res = d.res; this.x0 = d.x0; this.z0 = d.z0
    this.ready = false
    this.n = WIN * WIN
    this.gs = new Float32Array(this.n); this.from = new Int32Array(this.n); this.stamp = new Uint32Array(this.n); this.run = 0
    this.heap = new Int32Array(this.n * 4); this.hf = new Float32Array(this.n * 4)
    this.searches = 0
    this.learnt = []; this.times = new Map(); this.held = new Map(); this.kept = new Map(); this.nextT = 0
  }

  // classify and flood-fill the whole city; yields so that it never blocks a frame for long
  async build(pause = () => new Promise(r => setTimeout(r, 0))) {
    const { nav, w, h } = this, n = w * h
    const c = new Uint8Array(n)
    const { surf, wall } = nav, H = nav.h
    let t = performance.now()
    const breathe = async () => { if (performance.now() - t > 7) { await pause(); t = performance.now() } }
    for (let z = 1; z < h - 1; z++) {
      if (!(z & 15)) await breathe()
      for (let i = z * w + 1, e = z * w + w - 1; i < e; i++) {
        const s = surf[i]
        if (s === 255 || s === 6 || wall[i]) continue
        if (surf[i - 1] === 255 || surf[i + 1] === 255 || surf[i - w] === 255 || surf[i + w] === 255) continue
        if (H[i] < (64.35) * 8 || !nav.atStreet(i)) continue
        c[i] = FROM_SURF[s] ?? G.other
      }
    }
    this.areas = []
    const seen = new Uint8Array(n), q = new Int32Array(n), dirs = [-1, 1, -w, w]
    for (let s0 = 0; s0 < n; s0++) {
      if (!c[s0] || seen[s0]) continue
      let a = 0, b = 0
      q[b++] = s0; seen[s0] = 1
      while (a < b) {
        const i = q[a++]
        if (!(a & 4095)) await breathe()
        for (let k = 0; k < 4; k++) { const j = i + dirs[k]; if (c[j] && !seen[j] && Math.abs(H[j] - H[i]) <= STEP) { seen[j] = 1; q[b++] = j } }
      }
      if (b > 1500) this.areas.push([b, s0])
      if (b < MIN_AREA) for (let k = 0; k < b; k++) c[q[k]] = 0
    }
    for (let z = 1; z < h - 1; z++) {
      if (!(z & 31)) await breathe()
      for (let i = z * w + 1, e = z * w + w - 1; i < e; i++) {
        if (!c[i]) continue
        for (let k = 0; k < 4; k++) { const j = i + dirs[k]; if (!(c[j] & 15) || Math.abs(H[j] - H[i]) > STEP) { c[i] |= EDGE; break } }
      }
    }
    this.base = c              // never changes: furniture is placed from this, so it is the same everywhere
    this.c = c.slice()         // what walkers use: learns about obstacles and crossings
    this.ready = true
  }

  idx(x, z) {
    const ix = Math.floor((x - this.x0) / this.res), iz = Math.floor((z - this.z0) / this.res)
    return ix < 1 || iz < 1 || ix >= this.w - 1 || iz >= this.h - 1 ? -1 : iz * this.w + ix
  }
  cx(i) { return this.x0 + ((i % this.w) + 0.5) * this.res }
  cz(i) { return this.z0 + (Math.floor(i / this.w) + 0.5) * this.res }
  at(x, z) { const i = this.idx(x, z); return i < 0 ? 0 : this.c[i] & 15 }
  baseAt(x, z) { const i = this.idx(x, z); return i < 0 ? 0 : this.base[i] & 15 }
  edge(x, z) { const i = this.idx(x, z); return i < 0 || !!(this.c[i] & EDGE) }
  isRoad(k) { return k === G.road || k === G.crossing || k === G.tarmac }
  // somebody bumped into something here. It may well be gone in a while (a prop, a car door), so this is forgotten again,
  // later each time it is found anew; places kept free on purpose (the queue of a stand) are not marked at all
  block(x, z, now = 0) {
    const i = this.idx(x, z)
    if (i < 0 || !this.c[i] || this.isRoad(this.c[i] & 15) || this.kept.has(i)) return
    const n = (this.times.get(i) || 0) + 1
    this.times.set(i, n)
    this.learnt.push({ i, was: this.c[i], until: now + 45 * 3 ** Math.min(n, 5) })
    this.c[i] = 0
  }
  forget(now) {
    if (!this.learnt.length || now < this.nextT) return
    this.nextT = now + 2
    this.learnt = this.learnt.filter(l => { if (l.until > now) return true; if (!this.c[l.i] && this.base[l.i] && !this.held.has(l.i)) this.c[l.i] = l.was; return false })
  }
  // a thing that stands in this cell for as long as it is held
  hold(x, z) { const i = this.idx(x, z); if (i < 0 || this.held.has(i) || !this.c[i]) return -1; this.held.set(i, this.c[i]); this.c[i] = 0; return i }
  release(i) { if (!this.held.has(i)) return; if (this.base[i]) this.c[i] = this.held.get(i); this.held.delete(i) }
  keep(x, z) { const i = this.idx(x, z); if (i < 0) return -1; this.kept.set(i, (this.kept.get(i) || 0) + 1); const l = this.learnt.find(l => l.i === i); if (l) l.until = 0; return i }
  unkeep(i) { const n = this.kept.get(i); if (n > 1) this.kept.set(i, n - 1); else this.kept.delete(i) }

  // mark a zebra: a strip across the road where walking is cheap
  stampCrossing(x, z, dx, dz, len, width) {
    for (let a = -len / 2; a <= len / 2; a += 1) for (let b = -width / 2; b <= width / 2; b += 1) {
      const i = this.idx(x + dx * a - dz * b, z + dz * a + dx * b)
      if (i >= 0 && (this.c[i] & 15) === G.road) this.c[i] = (this.c[i] & ~15) | G.crossing
    }
  }

  // nearest walkable cell of one of the wanted classes (bit mask of 1 << G.*), spiralling outwards
  nearest(x, z, mask = 0xffff, r = 5) {
    const s = this.idx(x, z)
    if (s < 0) return -1
    if (this.c[s] && (mask >> (this.c[s] & 15)) & 1) return s
    for (let k = 1; k <= r; k++) {
      let best = -1, bd = 1e9
      for (let dz = -k; dz <= k; dz++) for (let dx = -k; dx <= k; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue
        const i = s + dz * this.w + dx
        if (i < 0 || i >= this.c.length || !this.c[i] || !((mask >> (this.c[i] & 15)) & 1)) continue
        const d = dx * dx + dz * dz
        if (d < bd) { bd = d; best = i }
      }
      if (best >= 0) return best
    }
    return -1
  }

  // random reachable cell of the wanted classes in a ring
  pick(x, z, r0, r1, mask, tries = 16, r = Math.random) {
    for (let t = 0; t < tries; t++) {
      const a = r() * Math.PI * 2, d = r0 + (r1 - r0) * Math.sqrt(r())
      const i = this.idx(x + Math.cos(a) * d, z + Math.sin(a) * d)
      if (i >= 0 && this.c[i] && !(this.c[i] & EDGE && t < tries * 0.4) && (mask >> (this.c[i] & 15)) & 1) return i
    }
    return -1
  }

  height(i) { return this.nav.h[i] / this.nav.def.yScale - this.nav.def.yBias }

  // way points [{ x, z, road }] from a to b, or null. sand: how happy this walker is to leave the paving (0 to 1)
  // part of the street, or a doorstep with nothing round it? counts what can be reached, up to n cells
  roomy(x, z, n = 3000) {
    const s = this.idx(x, z), H = this.nav.h, seen = new Set([s]), l = [s]
    if (s < 0 || !this.c[s]) return false
    while (l.length && seen.size < n) {
      const i = l.pop()
      for (const j of [i + 1, i - 1, i + this.w, i - this.w]) if (this.c[j] && !seen.has(j) && Math.abs(H[j] - H[i]) <= STEP) { seen.add(j); l.push(j) }
    }
    return seen.size >= n
  }

  path(xa, za, xb, zb, opt = {}) {
    const w = this.w, s = this.nearest(xa, za), g = this.nearest(xb, zb)
    if (s < 0 || g < 0) return null
    const sx = s % w, sz = (s / w) | 0, gx = g % w, gz = (g / w) | 0
    if (Math.abs(sx - gx) > WIN - 24 || Math.abs(sz - gz) > WIN - 24) return null
    if (this._search(s, g, (sx + gx) >> 1, (sz + gz) >> 1, opt) < 0) return null
    return this._trace(g, xa, za, xb, zb, opt.offset || 0)
  }

  // a walk to somewhere reachable of a wanted class, 'far' metres or more away, roughly along heading: always succeeds
  // when there is anywhere to go, because it chooses from what the search has actually reached
  stroll(xa, za, heading, far, mask, opt = {}) {
    const s = this.nearest(xa, za)
    if (s < 0) return null
    const o = this._goal
    o.mask = mask; o.far = far / this.res; o.sx = Math.sin(heading); o.sz = Math.cos(heading); o.best = -1e9; o.cell = -1; o.turn = opt.turn ?? 0.5
    this._search(s, -1, s % this.w, (s / this.w) | 0, opt)
    if (o.cell < 0) return null
    return this._trace(o.cell, xa, za, this.cx(o.cell), this.cz(o.cell), opt.offset || 0)
  }

  _goal = { mask: 0, far: 0, sx: 0, sz: 0, best: 0, cell: -1, turn: 0 }

  _search(s, g, mx, mz, { sand = 0, road = 1, maxNodes = 0 } = {}) {
    const w = this.w, c = this.c, H = this.nav.h, o = this._goal
    this.searches++
    const sx = s % w, sz = (s / w) | 0, gx = g % w, gz = (g / w) | 0
    const ox = this._ox = Math.max(1, Math.min(w - WIN - 1, mx - WIN / 2)), oz = this._oz = Math.max(1, Math.min(this.h - WIN - 1, mz - WIN / 2))
    const { gs, from, stamp, heap, hf } = this
    const run = ++this.run
    const soft = 1 - sand * 0.55
    const start = (sz - oz) * WIN + sx - ox, goal = g < 0 ? -1 : (gz - oz) * WIN + gx - ox
    maxNodes = maxNodes || (g < 0 ? 2600 : 8000)
    let hn = 0
    const push = (v, f) => { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p } heap[i] = v; hf[i] = f }
    gs[start] = 0; from[start] = -1; stamp[start] = run
    push(start, 0)
    let nodes = 0
    while (hn && nodes++ < maxNodes) {
      const v = heap[0], f0 = hf[--hn], v0 = heap[hn], fv = hf[0]
      let i = 0
      for (;;) { let k = i * 2 + 1; if (k >= hn) break; if (k + 1 < hn && hf[k + 1] < hf[k]) k++; if (hf[k] >= f0) break; heap[i] = heap[k]; hf[i] = hf[k]; i = k }
      heap[i] = v0; hf[i] = f0
      if (v === goal) return g
      const lx = v % WIN, lz = (v / WIN) | 0
      if (lx < 1 || lz < 1 || lx >= WIN - 1 || lz >= WIN - 1) continue
      const wi = (lz + oz) * w + lx + ox, gv = gs[v]
      if (goal < 0) {
        if (fv > gv + 0.01) continue
        if ((o.mask >> (c[wi] & 15)) & 1) {
          const dx = lx + ox - sx, dz = lz + oz - sz, d = Math.hypot(dx, dz)
          if (d > 4) {
            const sc = Math.min(1, d / o.far) * 2 + (dx * o.sx + dz * o.sz) / d * (1 - o.turn) * 1.6 + Math.random() * (0.5 + o.turn) - (c[wi] & EDGE ? 0.1 : 0)
            if (sc > o.best) { o.best = sc; o.cell = wi }
          }
        }
      }
      for (let k = 0; k < 8; k++) {
        const dx = DX[k], dz = DZ[k], j = wi + dz * w + dx, cj = c[j]
        if (!cj || Math.abs(H[j] - H[wi]) > STEP) continue
        if (k > 3 && (!c[wi + dx] || !c[wi + dz * w])) continue
        const cls = cj & 15
        let m = COST[cls]
        if (cls === G.grass || cls === G.sand) m = 1 + (m - 1) * soft
        else if (cls === G.road) m *= road
        if (cj & EDGE) m += cls === G.pave ? 0.12 : 0.7
        const ng = gv + m * (k > 3 ? 1.414 : 1), u = v + dz * WIN + dx
        if (stamp[u] === run && gs[u] <= ng) continue
        gs[u] = ng; from[u] = v; stamp[u] = run
        if (goal < 0) push(u, ng)
        else { const ax = Math.abs(lx + dx + ox - gx), az = Math.abs(lz + dz + oz - gz); push(u, ng + 1.35 * (ax > az ? ax + az * 0.414 : az + ax * 0.414)) }
      }
    }
    return -1
  }

  _trace(g, xa, za, xb, zb, offset) {
    const w = this.w, c = this.c, ox = this._ox, oz = this._oz
    const cells = []
    for (let v = (((g / w) | 0) - oz) * WIN + (g % w) - ox; v >= 0; v = this.from[v]) cells.push((((v / WIN) | 0) + oz) * w + (v % WIN) + ox)
    cells.reverse()
    // pull the string tight, but never onto a worse surface than the cells it skips
    const out = []
    let a = 0
    while (a < cells.length - 1) {
      let b = a + 1, worst = COST[c[cells[a]] & 15]
      const onRoad = this.isRoad(c[cells[a]] & 15)
      for (let k = a + 1; k < Math.min(cells.length, a + 26); k++) {
        const kc = c[cells[k]] & 15
        if (this.isRoad(kc) !== onRoad && k > a + 1) break
        worst = Math.max(worst, COST[kc])
        if (this.clear(cells[a], cells[k], worst)) b = k
      }
      out.push(this._pt(cells, a, b, offset))
      a = b
    }
    out[0] = { x: xa, z: za, road: this.isRoad(this.at(xa, za)) }
    const e = cells[cells.length - 1]
    const exact = this.idx(xb, zb) === e
    out.push({ x: exact ? xb : this.cx(e), z: exact ? zb : this.cz(e), road: this.isRoad(c[e] & 15) })
    return out
  }

  // a way point, moved sideways by the walker's habitual offset where the surface allows it
  _pt(cells, a, b, offset) {
    const i = cells[a], x = this.cx(i), z = this.cz(i), k = this.c[i] & 15
    if (offset && a > 0) {
      const p = cells[Math.max(0, a - 2)], n = cells[Math.min(cells.length - 1, b)]
      let dx = this.cx(n) - this.cx(p), dz = this.cz(n) - this.cz(p)
      const l = Math.hypot(dx, dz) || 1
      const ox = x - dz / l * offset, oz = z + dx / l * offset
      const j = this.idx(ox, oz)
      if (j >= 0 && (j === i || ((this.c[j] & 15) === k && !(this.c[j] & EDGE)))) return { x: ox, z: oz, road: this.isRoad(k) }
    }
    return { x, z, road: this.isRoad(k) }
  }

  clear(i, j, worst) {
    const w = this.w, c = this.c, H = this.nav.h
    const x0 = i % w, z0 = (i / w) | 0, x1 = j % w, z1 = (j / w) | 0
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 2)
    let p = i
    for (let k = 1; k <= n; k++) {
      const q = Math.round(z0 + (z1 - z0) * k / n) * w + Math.round(x0 + (x1 - x0) * k / n)
      if (q === p) continue
      if (!c[q] || COST[c[q] & 15] > worst + 0.01 || Math.abs(H[q] - H[p]) > STEP) return false
      if (c[q] & EDGE && !(c[i] & EDGE) && k < n) return false
      p = q
    }
    return true
  }

  // direction from a point towards the nearest mass of cells for which test(class) holds: { x, z, n } (unit vector, share)
  pull(x, z, r, test, base = true) {
    const src = base ? this.base : this.c, s = this.idx(x, z)
    let sx = 0, sz = 0, n = 0, all = 0
    if (s < 0) return { x: 0, z: 0, n: 0 }
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dz * dz > r * r + 1) continue
      all++
      if (!test(src[s + dz * this.w + dx] & 15)) continue
      sx += dx; sz += dz; n++
    }
    const l = Math.hypot(sx, sz)
    return l < 0.01 ? { x: 0, z: 0, n: n / all } : { x: sx / l, z: sz / l, n: n / all }
  }
}

const DX = [-1, 1, 0, 0, -1, 1, -1, 1], DZ = [0, 0, -1, 1, -1, -1, 1, 1]

let shared = null
// one grid for all street systems of a page
export function walkGrid(game) {
  if (!shared || shared.nav !== game.nav) { shared = new WalkGrid(game.nav); shared.building = shared.build() }
  return shared
}

export const seeded = (...parts) => rng(hashSeed(parts.join(':')))

const DISTRICT = {
  'Ocean Beach': 'beach', 'Flamingo Beach': 'beach', 'Neon Point': 'strip', Downtown: 'downtown', Neonport: 'docks',
  'Little Havana': 'havana', 'Little Haiti': 'havana', 'Pelican Island': 'rich', 'Palm Links': 'rich', 'Coral Island': 'rich',
  'Bayside International': 'airport', 'Marlin Memorial Stadium': 'downtown',
}
export const districtAt = (nav, x, z) => DISTRICT[nav.zoneAt(x, z)] || 'suburb'
