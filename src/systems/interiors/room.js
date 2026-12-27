// One live interior: where it hangs above its door, what is solid in it, its moving parts, its light, and (only while the
// local player is inside) its picture. Cells sit far above the city at the x and z of their own door.
import * as THREE from 'three'
import { Cell } from './cell.js'
import { showsOf, placeShows, removeShows } from './shows.js'

const SPEED = { door: 2.6, cupboard: 3, drawer: 3.2, fridge: 2.4, lift: 1.1, vault: 0.32 }
const smooth = (k) => k * k * (3 - 2 * k)
const _v = new THREE.Vector3(), _p = new Float32Array(6), _c = new THREE.Color()

function boxes(room, list) {
  const pos = new Float32Array(list.length * 24), idx = new Uint32Array(list.length * 36)
  const F = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]
  let n = 0
  list.forEach(([cx, cy, cz, hx, hy, hz, yaw, , pitch = 0], b) => {
    const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch)
    for (let i = 0; i < 8; i++) {
      const x = i & 4 ? hx : -hx, v = i & 2 ? hy : -hy, w = i & 1 ? hz : -hz, y = v * cp + w * sp, z = w * cp - v * sp
      room.out([cx + x * c + z * s, cy + y, cz - x * s + z * c], _v).toArray(pos, n); n += 3
    }
    for (let i = 0; i < 36; i++) idx[b * 36 + i] = b * 8 + F[i]
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  return g
}

// walkable floor of one storey, a quarter of a metre to a square
export class Grid {
  constructor(w) { Object.assign(this, w); this.from = new Int32Array(w.nx * w.nz); this.queue = new Int32Array(w.nx * w.nz) }
  at(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i }
  free(x, z) { const i = this.at(x, z); return i >= 0 && !!this.g[i] }
  near(x, z, r = 1.6) {
    if (this.free(x, z)) return this.at(x, z)
    let best = -1, bd = r * r
    for (let dz = -r; dz <= r; dz += this.cell) for (let dx = -r; dx <= r; dx += this.cell) { const d = dx * dx + dz * dz; if (d < bd && this.free(x + dx, z + dz)) { bd = d; best = this.at(x + dx, z + dz) } }
    return best
  }
  px(i) { return this.x0 + (i % this.nx + 0.5) * this.cell }
  pz(i) { return this.z0 + (Math.floor(i / this.nx) + 0.5) * this.cell }
  clear(x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.1); for (let k = 0; k <= n; k++) if (!this.free(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n)) return false; return true }
  // corners of a way between two spots: [x, z, x, z, ...], or null
  path(x0, z0, x1, z1) {
    const a = this.near(x0, z0), b = this.near(x1, z1), { nx, g, from, queue } = this
    if (a < 0 || b < 0) return null
    from.fill(-1); from[b] = b; queue[0] = b
    let head = 0, tail = 1
    while (head < tail && from[a] < 0) {
      const i = queue[head++], x = i % nx
      for (let k = 0; k < 8; k++) {
        const dx = DX[k], dz = DZ[k], j = i + dz * nx + dx
        if (x + dx < 0 || x + dx >= nx || j < 0 || j >= g.length || !g[j] || from[j] >= 0) continue
        if (dx && dz && (!g[i + dx] || !g[i + dz * nx])) continue
        from[j] = i; queue[tail++] = j
      }
    }
    if (from[a] < 0) return null
    const w = []
    for (let i = a; ; i = from[i]) { w.push(i); if (i === b) break }
    const out = []
    let i = 0
    while (i < w.length - 1) {
      let j = Math.min(w.length - 1, i + 40)
      while (j > i + 1 && !this.clear(this.px(w[i]), this.pz(w[i]), this.px(w[j]), this.pz(w[j]))) j--
      out.push(this.px(w[j]), this.pz(w[j])); i = j
    }
    if (this.free(x1, z1)) { if (out.length) { out[out.length - 2] = x1; out[out.length - 1] = z1 } else out.push(x1, z1) }
    return out
  }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1]

export class Room {
  constructor(game, place, file, state) {
    this.game = game; this.place = place; this.file = file; this.head = file.head; this.state = state
    this.x = place.at[0]; this.z = place.at[2]; this.y = place.cellY
    this.yaw = place.at[3] + Math.PI
    this.s = Math.sin(this.yaw); this.c = Math.cos(this.yaw)
    this.cell = null
    this.people = null
    this.idle = 0
    const h = this.head
    this.grids = h.walk.map(w => new Grid(w))
    // people walk round the engine in a fire station
    if (place.type === 'fireStation') { const [bx, , bz] = h.anchors.garageBay[0], g = this.grids[0]; for (let z = bz - 4.8; z < bz + 4.8; z += g.cell / 2) for (let x = bx - 1.75; x < bx + 1.75; x += g.cell / 2) { const i = g.at(x, z); if (i >= 0) g.g[i] = 0 } }
    // stairs and escalators: from a to b in cell space, with the direction and length of their floor plan
    this.links = (h.links || []).map(l => { const dx = l.b[0] - l.a[0], dz = l.b[2] - l.a[2], len = Math.hypot(dx, dz), rise = l.b[1] - l.a[1], run = len - l.foot - l.head; return { ...l, len, rise, run, dx: dx / len, dz: dz / len, ga: this.grid(l.a[1]), gb: this.grid(l.b[1]), cos: run / Math.hypot(run, rise) } })
    this.k = new Float32Array(h.parts.length + 1)
    this.shut = []
    // cars and boats on show are solid, and nobody walks through them
    this.shows = showsOf(h, place.id)
    for (const s of this.shows) for (const g of this.grids) { if (Math.abs(g.y - s.y) > 1) continue; const c = Math.cos(s.yaw), q = Math.sin(s.yaw); for (let a = -s.hx - 0.2; a <= s.hx + 0.2; a += g.cell / 2) for (let b = -s.hz - 0.2; b <= s.hz + 0.2; b += g.cell / 2) { const i = g.at(s.x + a * c + b * q, s.z - a * q + b * c); if (i >= 0) g.g[i] = 0 } }
    this.solid = game.world.addCollider(boxes(this, [...h.boxes.filter(b => !b[7]), ...this.shows.map(s => [s.x, s.y + 0.65, s.z, s.hx, 0.65, s.hz, s.yaw])]), { surf: 0 })
    for (const p of h.parts) {
      this.k[p.id] = this.isOpen(p.id) ? 1 : 0
      if (p.kind !== 'door' && p.kind !== 'lift' && p.kind !== 'vault') continue
      const l = h.boxes.filter(b => b[7] === p.id)
      if (l.length) this.shut.push({ id: p.id, geo: boxes(this, l), at: this.out(p.at || [l[0][0], l[0][1], l[0][2]], new THREE.Vector3()), col: null })
    }
    this.open = this._public()
    for (const d of this.shut) this._latch(d)
  }

  // what visitors reach without opening a door, one map for every storey; stairs count, lifts do not
  _public() {
    const all = this.grids.map(g => ({ g, ok: new Uint8Array(g.g.length), wall: null }))
    const go = (g, x, z) => { const m = all[this.grids.indexOf(g)], i = g.near(x, z); if (i < 0 || m.ok[i]) return; m.wall ||= this._walls(g); this._flood(g, m.ok, m.wall, i) }
    go(this.grids[0], 0, 1.5)
    for (let k = 0; k <= this.links.length; k++) for (const l of this.links) {
      const a = all[this.grids.indexOf(l.ga)].ok[l.ga.near(l.a[0], l.a[2])], b = all[this.grids.indexOf(l.gb)].ok[l.gb.near(l.b[0], l.b[2])]
      if (a && !b) go(l.gb, l.b[0], l.b[2]); if (b && !a) go(l.ga, l.a[0], l.a[2])
    }
    return all.map(m => m.ok)
  }
  _walls(g) {
    const wall = new Uint8Array(g.g.length)
    for (const b of this.head.boxes) if (b[7] && b[1] > g.y - 1 && b[1] < g.y + 3.2 && this.part(b[7]).kind !== 'drawer') {
      const s = Math.abs(Math.sin(b[6])), c = Math.abs(Math.cos(b[6])), hx = b[3] * c + b[5] * s + 0.2, hz = b[3] * s + b[5] * c + 0.2
      for (let x = b[0] - hx; x <= b[0] + hx; x += 0.12) for (let z = b[2] - hz; z <= b[2] + hz; z += 0.12) { const i = g.at(x, z); if (i >= 0) wall[i] = 1 }
    }
    return wall
  }
  _flood(g, ok, wall, from) {
    const q = [from]
    ok[from] = 1
    while (q.length) { const i = q.pop(); for (const j of [i + 1, i - 1, i + g.nx, i - g.nx]) if (g.g[j] && !wall[j] && !ok[j]) { ok[j] = 1; q.push(j) } }
  }
  visit(x, z, y = 0) { const g = this.grid(y), i = g.near(x, z, 0.8); return i >= 0 && !!this.open[this.grids.indexOf(g)][i] }

  // cell space to world and back; the entrance is the origin and +z leads in
  out(p, v = new THREE.Vector3()) { return v.set(this.x + p[0] * this.c + p[2] * this.s, this.y + p[1], this.z - p[0] * this.s + p[2] * this.c) }
  local(p, v = new THREE.Vector3()) { const dx = p.x - this.x, dz = p.z - this.z; return v.set(dx * this.c - dz * this.s, p.y - this.y, dx * this.s + dz * this.c) }
  dir(yaw) { return yaw + this.yaw }
  holds(p) { const l = this.local(p, _v); return l.y > -4 && l.y < 16 && Math.abs(l.x) < 26 && l.z > -6 && l.z < 30 }
  grid(y) { let g = this.grids[0]; for (const q of this.grids) if (Math.abs(q.y - y) < Math.abs(g.y - y)) g = q; return g }

  // the stairs a point (cell space) stands on, or null
  link(x, y, z) {
    for (const l of this.links) {
      const px = x - l.a[0], pz = z - l.a[2], s = px * l.dx + pz * l.dz - l.foot
      if (s < -0.1 || s > l.run + 0.1 || Math.abs(px * l.dz - pz * l.dx) > l.w / 2 + 0.05) continue
      if (Math.abs(y - l.a[1] - l.rise * Math.min(1, Math.max(0, s / l.run))) < 0.7) return l
    }
    return null
  }
  // corners of a way between two points of the cell, over stairs where that is needed: [x, z, x, z, ...] or null
  route(x0, y0, z0, x1, y1, z1) {
    const to = this.grid(y1), on = this.link(x0, y0, z0)
    let from = this.grid(y0), x = x0, z = z0, out = null
    if (on) { // already on the stairs: finish them, the right way round
      const up = on.belt ? on.belt > 0 : Math.abs(y1 - on.b[1]) < Math.abs(y1 - on.a[1]), e = up ? on.b : on.a
      out = [e[0], e[2]]; x = e[0]; z = e[2]; from = up ? on.gb : on.ga
    }
    if (from === to) { const p = from.path(x, z, x1, z1); return p && out ? out.concat(p) : p }
    let best = null, bd = 1e9
    const seek = (g, px, pz, cost, chain) => {
      if (g === to) { const c = cost + Math.hypot(x1 - px, z1 - pz); if (c < bd) { bd = c; best = chain } return }
      if (chain.length < 6) for (const l of this.links) for (const up of [true, false]) {
        const s = up ? l.a : l.b, e = up ? l.b : l.a
        if ((up ? l.ga : l.gb) !== g || (l.belt && l.belt > 0 !== up) || chain.includes(l)) continue
        const c = cost + Math.hypot(s[0] - px, s[2] - pz) + l.len * (l.belt ? 0.7 : 1.5)
        if (c < bd) seek(up ? l.gb : l.ga, e[0], e[2], c, [...chain, l, up])
      }
    }
    seek(from, x, z, 0, [])
    if (!best) return null
    out ||= []
    for (let i = 0; i < best.length; i += 2) {
      const l = best[i], s = best[i + 1] ? l.a : l.b, e = best[i + 1] ? l.b : l.a, p = (best[i + 1] ? l.ga : l.gb).path(x, z, s[0], s[2])
      if (!p) return null
      out.push(...p, s[0], s[2], e[0], e[2]); x = e[0]; z = e[2]
    }
    const p = to.path(x, z, x1, z1)
    return p && out.concat(p)
  }
  // what an escalator adds to somebody standing on it: metres per second in the world, or null
  belt(l, out) { return l?.belt ? out.set(l.dx * this.c + l.dz * this.s, 0, -l.dx * this.s + l.dz * this.c).multiplyScalar(l.belt * l.cos).setY(l.belt * l.rise / l.run * l.cos) : null }

  isOpen(id) { return !!this.state.open[id] }
  part(id) { return this.head.parts[id - 1] }

  _latch(d) {
    const open = this.isOpen(d.id) || this.k[d.id] > 0.04
    if (open && d.col) { this.game.world.removeCollider(d.col); d.col = null } else if (!open && !d.col) {
      for (const p of this.game.playerList()) if (Math.abs(p.pos.y - d.at.y) < 2 && Math.hypot(p.pos.x - d.at.x, p.pos.z - d.at.z) < 0.62) return
      d.col = this.game.world.addCollider(d.geo, { surf: 0 })
    }
  }

  update(dt) {
    const h = this.head
    for (let i = 1; i < this.k.length; i++) {
      const to = this.isOpen(i) ? 1 : 0, k = this.k[i]
      if (k === to) continue
      const s = (SPEED[h.parts[i - 1].kind] || 2.5) * dt
      this.k[i] = to > k ? Math.min(1, k + s) : Math.max(0, k - s)
      this.cell?.setPart(i, smooth(this.k[i]))
    }
    for (const d of this.shut) this._latch(d)
  }

  show(kit) {
    if (this.cell) return
    const c = this.cell = new Cell(this.file, kit, this.place.id)
    c.group.position.set(this.x, this.y, this.z); c.group.rotation.y = this.yaw
    for (let i = 1; i < this.k.length; i++) c.setPart(i, smooth(this.k[i]))
    this.game.scene.add(c.group)
    c.group.updateMatrixWorld(true)
    this.shown = placeShows(this.game, this)
    this.look = { hemi: new THREE.Color(0.5, 0.5, 0.5), ground: new THREE.Color(0.2, 0.2, 0.2), sun: new THREE.Color(1, 1, 1), hemiI: 1, sunI: 1, env: 0.2, exposure: 0.9, frame: () => {}, fresh: true }
    this.glow = { a: 1, b: 1 }
  }

  hide() { if (!this.cell) return; removeShows(this.game, this.shown || []); this.shown = null; this.game.scene.remove(this.cell.group); this.cell.dispose(); this.cell = null }

  // mix the four baked lights for this moment, and work out what falls on the people
  light(dt, eye, who) {
    const g = this.game, sky = g.sky, u = this.cell.u, head = this.head, time = g.time, gr = head.groups
    const day = Math.max(0, 1 - sky.night) * (1 - 0.5 * Math.max(sky.wx.dark, sky.wx.mist * 0.6))
    _c.copy(sky.sunColor).lerp(WHITE, 0.55).multiplyScalar(day)
    u.uDay.value.set(Math.max(_c.r, 0.035 + sky.wx.flash * 0.5), Math.max(_c.g, 0.045 + sky.wx.flash * 0.55), Math.max(_c.b, 0.08 + sky.wx.flash * 0.7))
    u.uNight.value = sky.lights
    u.uTv.value = this.state.tv ? 1 : 0
    let a = this.state.dark.a ? 0 : 1, b = this.state.dark.b ? 0 : 1
    const A = u.uA.value.fromArray(gr.a || ONE), B = u.uB.value.fromArray(gr.b || ONE)
    if (gr.beat) { // two sets of floor and ceiling lights answer each other on the beat, colours drift over eight bars
      const t = (g.audio?.clubTime?.() ?? time) * 122 / 60, f = t % 1, n = Math.floor(t), turn = Math.floor(n / 16) % 3
      a = 0.3 + 0.8 * Math.exp(-3.2 * f) * (n % 2 ? 0.45 : 1); b = 0.3 + 0.8 * Math.exp(-3.2 * f) * (n % 2 ? 1 : 0.45)
      if (turn === 1) A.set(1, 0.42, 0.08); else if (turn === 2) B.set(0.45, 0.16, 1)
    }
    const q = Math.min(1, dt * (gr.beat ? 30 : 9))
    this.glow.a += (a - this.glow.a) * q; this.glow.b += (b - this.glow.b) * q
    A.multiplyScalar(this.glow.a); B.multiplyScalar(this.glow.b)
    const l = this.local(who, _v), p = this.cell.probe(l.x, l.y + 0.2, l.z, _p), D = u.uDay.value, o = this.look
    const r = p[0] + p[3] * D.x + p[4] * A.x + p[5] * B.x, gn = p[1] + p[3] * D.y + p[4] * A.y + p[5] * B.y, bl = p[2] + p[3] * D.z + p[4] * A.z + p[5] * B.z
    const w = o.fresh ? 1 : Math.min(1, dt * 7); o.fresh = false
    const lum = Math.max(0.09, r * 0.3 + gn * 0.55 + bl * 0.15), kr = Math.min(1.7, Math.max(r / lum, 0.35)), kg = Math.min(1.5, Math.max(gn / lum, 0.35)), kb = Math.min(1.8, Math.max(bl / lum, 0.35))
    // a little less saturated than the walls, or faces turn to paint
    o.hemi.r += (0.35 + 0.65 * kr - o.hemi.r) * w; o.hemi.g += (0.35 + 0.65 * kg - o.hemi.g) * w; o.hemi.b += (0.35 + 0.65 * kb - o.hemi.b) * w
    o.ground.copy(o.hemi).multiplyScalar(0.45); o.sun.copy(o.hemi)
    o.hemiI += (0.22 + lum * 1.15 - o.hemiI) * w; o.sunI += (0.25 + lum * 2.1 - o.sunI) * w
    o.env = 0.05 + Math.min(0.2, lum * 0.14)
    this.cell.shade.material.opacity = 0.62
    this.cell.frame(this.local(eye, _v), time)
  }

  dispose() {
    this.hide()
    const w = this.game.world
    w.removeCollider(this.solid)
    for (const d of this.shut) if (d.col) w.removeCollider(d.col)
    this.solid = null
  }
}
const WHITE = new THREE.Color(1, 1, 1), ONE = [1, 1, 1]
