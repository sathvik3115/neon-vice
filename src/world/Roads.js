// The lane graph of the whole city: where cars drive, turn, stop and park. Built offline by tools/map/roads.mjs.
// No three.js and no browser APIs beyond fetch, so tools can use it as well.

const CELL = 32
const TURN = [null, 'S', 'L', 'R', 'U']
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// signal cycle in seconds: two phases of green, amber and all red
const GREEN = 15, AMBER = 3, CLEAR = 2.2, PHASE = GREEN + AMBER + CLEAR
export const CYCLE = PHASE * 2
const SIDE_G = 5 // sideways acceleration a relaxed driver accepts, m/s2

export class Roads {
  constructor(data) {
    this.clock = 0 // seconds on the host's match clock; the roads system keeps it equal on every machine
    this.junctions = data.j.map(([x, y, z, lit, dead, ap], id) => ({
      id, x, y, z, lit: !!lit, masts: lit === 2, dead: !!dead, offset: ((id * 7919) % 97) / 97 * CYCLE, turns: [],
      approaches: ap.map((a, i) => ({ id: i, edge: a[0], end: a[1], x: a[2], y: a[3], z: a[4], yaw: a[5], width: a[6], phase: a[7], major: !!a[8], lanesIn: a[9], lanesOut: a[10] })),
    }))
    this.edges = data.e.map((e, id) => ({ id, a: e[0], b: e[1], width: e[2], oneWay: !!e[3], parking: !!e[4], limit: e[5], length: e[6], lanes: e[7], approachA: e[8], approachB: e[9] }))
    this.lanes = data.l.map((l, id) => this._lane(id, l))
    for (const l of this.lanes) for (const n of l.next) this.lanes[n].prev.push(l.id)
    for (const l of this.lanes) {
      if (l.turn) { this.junctions[l.junction].turns.push(l.id); l.limit = Math.max(this.lanes[l.next[0]].limit, 8); continue }
      const e = this.edges[l.edge]
      l.limit = e.limit
      l.junction = l.dir > 0 ? e.b : e.a
      l.approach = l.dir > 0 ? e.approachB : e.approachA
      for (const id of e.lanes) { const o = this.lanes[id]; if (o.dir === l.dir) { if (o.k === l.k - 1) l.left = id; else if (o.k === l.k + 1) l.right = id } }
    }
    this.crossings = data.c.map(([junction, approach, x, y, z, yaw, width], id) => ({ id, junction, approach, x, y, z, yaw, width }))
    this.bays = []
    for (let i = 0; i < data.p.length; i += 5) this.bays.push({ id: i / 5, x: data.p[i] / 10, y: data.p[i + 1] / 10, z: data.p[i + 2] / 10, yaw: data.p[i + 3] / 100, kind: data.p[i + 4] })
    // the light heads that stand in the city, yaw = the way their lamps shine
    this.signals = []
    for (let i = 0; i < (data.s?.length ?? 0); i += 6) this.signals.push({ junction: data.s[i], approach: data.s[i + 1], x: data.s[i + 2] / 100, y: data.s[i + 3] / 100, z: data.s[i + 4] / 100, yaw: data.s[i + 5] / 100 })
    this._index()
    this._conf = new Map()
  }

  _lane(id, d) {
    const turn = d[0] < 0 ? TURN[-d[0]] : null
    const c = d[6], n = c.length / 3
    const l = {
      id, turn, edge: turn ? -1 : d[0], dir: turn ? 0 : d[1], k: turn ? 0 : d[2], n: turn ? 1 : d[3],
      junction: turn ? d[1] : -1, approach: turn ? d[2] : -1, from: turn ? d[3] : -1, dead: !!d[4], next: d[5], prev: [], left: -1, right: -1,
      x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), s: new Float32Array(n), v: new Float32Array(n), length: 0, limit: 12.5, count: n,
    }
    let x = 0, y = 0, z = 0
    for (let i = 0; i < n; i++) {
      x += c[i * 3]; y += c[i * 3 + 1]; z += c[i * 3 + 2]
      l.x[i] = x / 10; l.y[i] = y / 10; l.z[i] = z / 10
      if (i) l.s[i] = l.s[i - 1] + Math.hypot(l.x[i] - l.x[i - 1], l.z[i] - l.z[i - 1])
    }
    l.length = l.s[n - 1]
    // speed each bend allows
    for (let i = 0; i < n; i++) {
      l.v[i] = 40
      if (!i || i === n - 1) continue
      const a = Math.atan2(l.x[i] - l.x[i - 1], l.z[i] - l.z[i - 1]), b = Math.atan2(l.x[i + 1] - l.x[i], l.z[i + 1] - l.z[i])
      const curve = Math.abs(wrap(b - a)) / Math.max(1, (l.s[i + 1] - l.s[i - 1]) / 2)
      if (curve > 1e-3) l.v[i] = Math.max(4.2, Math.sqrt(SIDE_G / curve))
    }
    return l
  }

  _index() {
    this.grid = new Map()
    const add = (cx, cz, v) => { const k = cx * 4096 + cz; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(v) }
    for (const l of this.lanes) {
      if (l.turn) continue
      for (let i = 1; i < l.count; i++) {
        const x0 = Math.floor(Math.min(l.x[i - 1], l.x[i]) / CELL), x1 = Math.floor(Math.max(l.x[i - 1], l.x[i]) / CELL)
        const z0 = Math.floor(Math.min(l.z[i - 1], l.z[i]) / CELL), z1 = Math.floor(Math.max(l.z[i - 1], l.z[i]) / CELL)
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) add(x, z, l.id * 1024 + i)
      }
    }
    this.bayGrid = new Map()
    for (const b of this.bays) { const k = Math.floor(b.x / CELL) * 4096 + Math.floor(b.z / CELL); if (!this.bayGrid.has(k)) this.bayGrid.set(k, []); this.bayGrid.get(k).push(b) }
  }

  // index of the segment that holds distance s
  seg(l, s) { let a = 1, b = l.count - 1; while (a < b) { const m = (a + b) >> 1; if (l.s[m] < s) a = m + 1; else b = m } return a }

  // pose on a lane: writes x, y, z, yaw, pitch (rise per metre) into out
  pointAt(lane, s, out = {}) {
    const l = typeof lane === 'number' ? this.lanes[lane] : lane
    const i = this.seg(l, s), d = l.s[i] - l.s[i - 1] || 1, t = (s - l.s[i - 1]) / d
    const dx = l.x[i] - l.x[i - 1], dz = l.z[i] - l.z[i - 1]
    out.x = l.x[i - 1] + dx * t; out.z = l.z[i - 1] + dz * t; out.y = l.y[i - 1] + (l.y[i] - l.y[i - 1]) * t
    out.pitch = (l.y[i] - l.y[i - 1]) / d
    out.yaw = Math.atan2(dx, dz)
    out.seg = i
    return out
  }

  // closest point on one lane: { s, d } with d signed, + to the right of the lane
  project(lane, x, z, out = {}, near = -1) {
    const l = typeof lane === 'number' ? this.lanes[lane] : lane
    let best = 1e9, i0 = 1, i1 = l.count - 1
    if (near >= 0) { const c = this.seg(l, near); i0 = Math.max(1, c - 3); i1 = Math.min(l.count - 1, c + 3) }
    for (let i = i0; i <= i1; i++) {
      const ax = l.x[i - 1], az = l.z[i - 1], bx = l.x[i] - ax, bz = l.z[i] - az, l2 = bx * bx + bz * bz || 1
      const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / l2)), px = x - ax - bx * t, pz = z - az - bz * t, d = px * px + pz * pz
      if (d < best) { best = d; out.s = l.s[i - 1] + (l.s[i] - l.s[i - 1]) * t; out.d = Math.sqrt(d) * (bx * pz - bz * px >= 0 ? 1 : -1) }
    }
    return out
  }

  // nearest driving lane, or null beyond `max` metres. With yawHint, lanes running the other way are ignored.
  // y separates bridges from the streets under them.
  nearestLane(x, z, yawHint = null, y = null, max = 60, dead = false) {
    let best = null, bd = max * max
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), R = Math.ceil(max / CELL)
    for (let r = 0; r <= R; r++) {
      if (r > 1 && bd < ((r - 1) * CELL) ** 2) break
      for (let gx = cx - r; gx <= cx + r; gx++) for (let gz = cz - r; gz <= cz + r; gz++) {
        if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== r) continue
        const list = this.grid.get(gx * 4096 + gz)
        if (list) for (const ref of list) {
          const l = this.lanes[Math.floor(ref / 1024)], i = ref % 1024
          if (l.dead && !dead) continue
          const ax = l.x[i - 1], az = l.z[i - 1], bx = l.x[i] - ax, bz = l.z[i] - az, l2 = bx * bx + bz * bz || 1
          const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / l2)), px = x - ax - bx * t, pz = z - az - bz * t, d = px * px + pz * pz
          if (d >= bd) continue
          if (yawHint !== null && Math.sin(yawHint) * bx + Math.cos(yawHint) * bz < 0) continue
          if (y !== null && Math.abs(l.y[i] - y) > 4) continue
          bd = d
          best = best || {}
          best.lane = l; best.s = l.s[i - 1] + (l.s[i] - l.s[i - 1]) * t; best.d = Math.sqrt(d); best.right = bx * pz - bz * px >= 0
        }
      }
    }
    return best
  }

  // point `distance` further along; `path` (lane ids after this one) decides the turns, otherwise the straightest way on
  laneAhead(lane, s, distance, path = null, out = {}) {
    let l = typeof lane === 'number' ? this.lanes[lane] : lane, left = s + distance, i = 0
    while (left > l.length) {
      const n = path && i < path.length ? path[i++] : this._straight(l)
      if (n < 0) { left = l.length; break }
      left -= l.length
      l = this.lanes[n]
    }
    this.pointAt(l, left, out)
    out.lane = l; out.s = left
    return out
  }

  _straight(l) {
    let best = -1, bs = 9
    for (const n of l.next) { const t = this.lanes[n], c = (t.dead ? 5 : 0) + (t.turn === 'S' ? 0 : t.turn === 'R' ? 1 : t.turn === 'L' ? 1.1 : 3); if (c < bs) { bs = c; best = n } }
    return best
  }

  // fastest way from one place to another: { lanes: [ids], length, time } or null. from and to: { x, z, y?, yaw? }
  route(from, to) {
    const a = this.nearestLane(from.x, from.z, from.yaw ?? null, from.y ?? null, 140, true), b = this.nearestLane(to.x, to.z, to.yaw ?? null, to.y ?? null, 140, true)
    if (!a || !b) return null
    const N = this.lanes.length
    if (!this._g) { this._g = new Float32Array(N); this._came = new Int32Array(N); this._mark = new Uint32Array(N); this._run = 0 }
    const run = ++this._run, G = this._g, came = this._came, mark = this._mark, goal = b.lane
    const goals = new Set([goal.id])
    // without a wanted direction either side of the road will do
    if (to.yaw === undefined || to.yaw === null) for (const id of this.edges[goal.edge].lanes) goals.add(id)
    if (goals.has(a.lane.id) && a.lane.id === goal.id && b.s >= a.s) return { lanes: [goal.id], length: b.s - a.s, time: (b.s - a.s) / goal.limit, start: a.s, end: b.s }
    const heap = [], f = []
    const push = (n, c) => { let i = heap.length; heap.push(n); f.push(c); while (i > 0) { const p = (i - 1) >> 1; if (f[p] <= c) break; heap[i] = heap[p]; f[i] = f[p]; i = p } heap[i] = n; f[i] = c }
    const pop = () => { const top = heap[0], n = heap.pop(), c = f.pop(); if (heap.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && f[k + 1] < f[k]) k++; if (f[k] >= c) break; heap[i] = heap[k]; f[i] = f[k]; i = k } heap[i] = n; f[i] = c } return top }
    const rest = (l) => Math.hypot(l.x[l.count - 1] - to.x, l.z[l.count - 1] - to.z) / 17
    const relax = (n, c, from_) => { if (mark[n] === run && G[n] <= c) return; mark[n] = run; G[n] = c; came[n] = from_; push(n, c + rest(this.lanes[n])) }
    const beside = (l, c) => { if (l.left >= 0) relax(l.left, c + 0.8, l.id | 0x40000000); if (l.right >= 0) relax(l.right, c + 0.8, l.id | 0x40000000) }
    const start = a.lane
    mark[start.id] = run; G[start.id] = (start.length - a.s) / start.limit; came[start.id] = -1
    push(start.id, G[start.id]); beside(start, G[start.id])
    const done = new Set()
    let end = -1
    while (heap.length) {
      const id = pop()
      if (done.has(id)) continue
      done.add(id)
      const l = this.lanes[id]
      if (goals.has(id) && !(came[id] === -1) && !(this.edges[l.edge] === this.edges[start.edge] && l.dir === start.dir && b.s < a.s)) { end = id; break }
      for (const n of l.next) { const t = this.lanes[n]; const c = G[id] + t.length / Math.min(t.limit, t.turn ? 7 : 99) + (t.turn === 'U' ? 12 : t.turn && t.turn !== 'S' ? 1.5 : 0); relax(n, c, id); if (!t.turn) beside(t, c) }
    }
    if (end < 0) return null
    const lanes = []
    for (let c = end; c >= 0;) { const p = came[c]; if (lanes[lanes.length - 1] !== c) lanes.push(c); if (p === -1) break; c = p & 0x3fffffff; if (p & 0x40000000) { lanes.pop(); lanes.push(c) } }
    lanes.reverse()
    // a sideways step replaced its lane: keep the lane that really leads on
    const out = this._tidy(lanes, end)
    const e = this.project(out[out.length - 1], to.x, to.z).s
    let length = -a.s
    for (let i = 0; i < out.length; i++) length += i === out.length - 1 ? e : this.lanes[out[i]].length
    return { lanes: out, length: Math.max(0, length), time: G[end], start: a.s, end: e }
  }

  _tidy(ids, end) {
    const out = ids.slice()
    if (out[out.length - 1] !== end) { const a = this.lanes[out[out.length - 1]], b = this.lanes[end]; if (a.edge !== b.edge || a.turn) out.push(end); else out[out.length - 1] = end }
    for (let i = 0; i < out.length - 1; i++) {
      const l = this.lanes[out[i]], n = this.lanes[out[i + 1]]
      if (!l.turn && n.turn && n.from !== l.id) out[i] = n.from
    }
    return out
  }

  // centre points of a route for drawing a line: [{ x, y, z }]
  routePoints(r, step = 8) {
    const out = []
    r.lanes.forEach((id, i) => {
      const l = this.lanes[id], s0 = i ? 0 : r.start, s1 = i === r.lanes.length - 1 ? r.end : l.length
      const n = Math.max(1, Math.round((s1 - s0) / step))
      for (let k = i ? 1 : 0; k <= n; k++) { const p = this.pointAt(l, s0 + (s1 - s0) * k / n); out.push({ x: p.x, y: p.y, z: p.z }) }
    })
    return out
  }

  // random place on a driving lane in a ring around (x, z): { lane, s, x, y, z, yaw } or null
  randomLanePoint(x, z, rMin, rMax, rng = Math.random, tries = 14) {
    for (let t = 0; t < tries; t++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rMin * rMin + (rMax * rMax - rMin * rMin) * rng())
      const list = this.grid.get(Math.floor((x + Math.sin(a) * r) / CELL) * 4096 + Math.floor((z + Math.cos(a) * r) / CELL))
      if (!list) continue
      const ref = list[Math.floor(rng() * list.length)], l = this.lanes[Math.floor(ref / 1024)], i = ref % 1024
      if (l.dead) continue
      const p = this.pointAt(l, l.s[i - 1] + (l.s[i] - l.s[i - 1]) * rng()), d = Math.hypot(p.x - x, p.z - z)
      if (d < rMin || d > rMax) continue
      p.lane = l
      p.s = l.s[i - 1] + Math.hypot(p.x - l.x[i - 1], p.z - l.z[i - 1])
      return p
    }
    return null
  }

  eachBay(x, z, r, fn) {
    const R = Math.ceil(r / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    for (let gx = cx - R; gx <= cx + R; gx++) for (let gz = cz - R; gz <= cz + R; gz++) {
      const l = this.bayGrid.get(gx * 4096 + gz)
      if (l) for (const b of l) { const d = Math.hypot(b.x - x, b.z - z); if (d <= r) fn(b, d) }
    }
  }

  // kerb-side pose near a point: { x, y, z, yaw } or null. `free(bay)` can refuse a bay that is taken.
  parkingSpot(x, z, free = null, max = 60) {
    let best = null, bd = max
    this.eachBay(x, z, max, (b, d) => { if (d < bd && (!free || free(b))) { bd = d; best = b } })
    return best && { x: best.x, y: best.y, z: best.z, yaw: best.yaw, bay: best }
  }

  // ---- signals -----------------------------------------------------------------
  // 'green' | 'amber' | 'red' for traffic arriving on an approach; null where there are no lights
  lightState(junctionId, approach, ahead = 0) {
    const j = this.junctions[junctionId]
    if (!j || !j.lit) return null
    const t = (((this.clock + ahead + j.offset) % CYCLE) + CYCLE) % CYCLE
    const mine = t - j.approaches[approach].phase * PHASE
    return mine < 0 || mine >= GREEN + AMBER ? 'red' : mine < GREEN ? 'green' : 'amber'
  }

  // may people walk over the crossing at this approach? True while its traffic is held, with time left to get across
  walkState(junctionId, approach) { return this.lightState(junctionId, approach) === 'red' && this.lightState(junctionId, approach, 5) === 'red' }

  // do two turns of one junction cross or merge?
  conflicts(a, b) {
    if (a === b) return false
    const key = a < b ? a * 65536 + b : b * 65536 + a
    let c = this._conf.get(key)
    if (c !== undefined) return c
    const A = this.lanes[a], B = this.lanes[b]
    c = false
    if (A.from !== B.from) {
      if (A.next[0] === B.next[0]) c = true
      else for (let s = 0; s <= A.length && !c; s += 1.5) { const p = this.pointAt(A, s); const q = this.project(B, p.x, p.z); if (Math.abs(q.d) < 2.5) c = true }
    }
    this._conf.set(key, c)
    return c
  }
}
