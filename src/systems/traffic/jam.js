// Queues: who stands behind whom, when drivers lose patience and turn round, how they make room for a siren, and what
// happens to a knot that nobody can untie. Runs twice a second on the host.
const _a = {}, _b = {}, _q = {}
const R = Math.random
const FAIR = new Set(['light', 'works', 'halt', 'letin'])   // reasons that pass by themselves
const leg = (a, b, rev) => ({ x0: a.x, y0: a.y, z0: a.z, w0: a.w, x1: b.x, y1: b.y, z1: b.z, w1: b.w, rev })

// more cars on the way to work and home again
export const rush = (h) => 1 + 0.4 * Math.max(0, 1 - Math.abs(h - 8.4) / 1.5, 1 - Math.abs(h - 17.4) / 1.6)

export class Jams {
  constructor(traffic) { this.t = traffic; this.load = new Map(); this.reset() }
  reset() { this.tick = 0; this.hornT = 0; this.turnT = 0; this.sirenT = 0; this.load.clear(); this.hot = []; this.freed = 0; this.turned = 0; this.waiting = 0; this.longest = 0; this.hold = 0 }

  // how gladly somebody turns into a lane
  taste(lane) { const n = this.load.get(lane); let k = n > 1 ? 1 / (1 + (n - 1) * 0.6) : 1; if (this.t.closures.size && this.t.closures.map.has(lane)) k *= 0.7; return k }

  // the one at the front of the queue `a` stands in, or null when the queue bites its own tail
  head(a) {
    let n = 0
    for (let b = a; n < 40; n++) {
      let c = b.who?.ai
      if (FAIR.has(b.why) && !(b.gap < 4)) return b
      if (!c && b.why === 'full' && b.path.length > 1) { const id = b.path[1]; let s = 1e9; for (const o of this.t.agents) if (o.lane.id === id && o.s < s) { s = o.s; c = o } }
      if (!c || !c.lane || c.state === 'out') return b
      if (c === a) return null
      if ((c.speed || 0) > 1) return c
      b = c
    }
    return null
  }

  update(dt) {
    const T = this.t, g = T.game
    this.hornT -= dt; this.turnT -= dt
    if ((this.sirenT -= dt) <= 0) { this.sirenT = 0.3; for (const v of g.vehicles.list) if (v.sirenOn && !v.wrecked && (v.driver || v.ai) && Math.abs(v.speed) > 1.5 || (v.sirenOn && v.ai && v.ai.mode && v.ai.mode !== 'halt')) this._way(v) }
    if ((this.tick -= dt) > 0) return
    this.tick = 0.5
    const L = this.load
    L.clear(); this.waiting = 0; this.longest = 0
    for (const a of T.agents) if (a.speed < 1 && a.wait > 2 && a.state === 'drive') { const n = (L.get(a.lane.id) || 0) + 1; L.set(a.lane.id, n); this.waiting++; if (n > this.longest) this.longest = n }
    this.hot.length = 0
    for (const [id, n] of L) if (n > 1) this.hot.push(id)
    for (const id of T.closures.map.keys()) this.hot.push(id)
    for (let i = T.agents.length - 1; i >= 0; i--) {
      const a = T.agents[i]
      if (!a || a.state !== 'drive' || !a.v.rail) continue
      // somebody who sees the queue in time stops short of it and turns round
      if (a.turnAt) { if ((a.speed < 0.3 && this._turn(a, true)) || g.time > a.turnAt) { a.turnAt = 0; a.halt = null } continue }
      if (L.get(a.lane.id) > 2 && this.turnT <= 0 && a.speed > 2 && a.gap > 11 && a.gap < 34 && a.leadV < 0.5 && !a.fixed && !a.halt && R() < 0.35 && this._can(a)) { a.halt = { lane: a.lane.id, s: a.s + a.speed * a.speed / 5 + 1.5 }; a.turnAt = g.time + 7; this.turnT = 6 + R() * 6; continue }
      if (a.wait < 4) continue
      const h = this.head(a)
      a.why2 = h ? h.why || (h.who ? 'blocked' : '') : 'knot'
      // those who only wait their turn are not in anybody's way
      if (h && h !== a && (FAIR.has(h.why) || h.speed > 1 || h.stuck > 4)) a.stuck = Math.min(a.stuck, 8)
      if (a.wait > 7 && a.why !== 'light' && this.hornT <= 0 && R() < 0.16 && !a.npc?.cop && T.near(a.v.pos, 110)) { this.hornT = 1.6 + R() * 4; T.horn(a.v) }
      // the last in a long queue still has room to turn round; the others must wait or find a side street
      if (this.turnT <= 0 && h?.why !== 'light' && !a.fixed && ((a.wait > 11 && this._elsewhere(a)) || (L.get(a.lane.id) > 2 && R() < 0.3 && this._turn(a)))) { this.turnT = 5 + R() * 6; continue }
      this._watch(a, h)
    }
  }

  // Nobody can solve this one: when no player sees it, the car in front of it all is taken away.
  _watch(a, h) {
    const T = this.t, v = a.v
    if (a.wait < (h ? 50 : 16) || FAIR.has(a.why) && a.wait < 110) return
    if (h && FAIR.has(h.why) && h.wait < 110) return
    let b = h || a
    // a fleet lorry at a bin, a driver on foot beside the car: not theirs to lose
    if (b.fleet || b.state === 'man' || typeof b.stuck !== 'number' || !T.agents.includes(b)) b = a
    const p = b.v.pos
    if (b.fleet || T.seen(p.x, p.y + 1, p.z)) return
    // a wreck or a car left standing in the road goes before anybody who still has a driver
    const o = b.who
    if (o && !o.ai && o.left && o.def && !o.bay && !o.mission && !o.occupants.some(Boolean) && !T.seen(o.pos.x, o.pos.y + 1, o.pos.z)) { T.game.net?.sendVehicleRemove(o); T.game.vehicles.remove(o) } else T.remove(b)
    this.freed++
  }

  // take the next turning if it leads round the queue
  _elsewhere(a) {
    const L = this.t.roads.lanes, l = a.lane
    if (a.res || l.turn || !a.path.length || l.length - a.s < 9 || !(a.gap > 14)) return false
    const old = a.path.slice(), first = L[old[0]]?.next?.[0]
    if (!(this.load.get(first) > 1)) return false
    a.path.length = 0; a.plan()
    return a.path[0] !== old[0]
  }

  // Three moves and off the other way. Only the last in the queue can, on a road with one lane each way.
  _can(a) { const l = a.lane, v = a.v; return !(l.turn || a.big || a.pass || a.res || v.kind !== 'car' || v.def.length > 6.9 || l.left >= 0 || l.right >= 0 || a.s < 16 || l.length - a.s < 14 || Math.abs(a.off) > 0.5) }
  _turn(a, room = false) {
    const T = this.t, roads = T.roads, L = roads.lanes, l = a.lane, v = a.v
    if (!this._can(a) || !a.who || (room ? a.gap < 7 : T.blocked(v, true, 9))) return false
    const E = roads.edges[l.edge]?.lanes, o = E && E.length === 2 ? L[E.find(i => i !== l.id)] : null
    if (!o || o.dir === l.dir || o.dead) return false
    const p = roads.pointAt(l, a.s, _a), q = roads.project(o, v.pos.x, v.pos.z, _q), sep = Math.abs(q.d), so = q.s
    if (!(sep > 3 && sep < 6.5) || so < 14 || o.length - so < 22 || T.closures.shut(o.id, so - 10, so + 40)) return false
    if (!T.laneFree(o, so, 34, 16)) return false
    const w = p.yaw, fx = Math.sin(w), fz = Math.cos(w), y = v.pos.y
    const k = room ? 5.2 : 0, far = 9 - k * 0.8
    // nobody may stand where we swing round: a lorry at its stop, a parked or a broken car
    for (const o of T.game.vehicles.list) {
      if (o === v || Math.abs(o.speed) > 1.5) continue
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, f = dx * fx + dz * fz, s = dx * fz - dz * fx, h = o.def.length / 2
      if (f > -4 - h && f < k + 5 + h && s > 1.6 && s < sep + 2.2) return false
    }
    // along the road, to the left of our lane, turned to the left by
    const P = (f, s, t) => ({ x: v.pos.x + fx * f + fz * s, y, z: v.pos.z + fz * f - fx * s, w: w + t })
    const e = roads.pointAt(o, so + far, _b), end = { x: e.x, y: e.y, z: e.z, w: w + Math.PI + Math.atan2(Math.sin(e.yaw - w - Math.PI), Math.cos(e.yaw - w - Math.PI)) }
    const a1 = P(-5.2, 0, 0), a2 = P(0.2 + k, sep * 0.78, 1.45), a3 = P(1.6 + k, sep * 0.78 - 3.4, 2.15)
    a.manoeuvre([...(room ? [leg(P(0, 0, 0), a2, false)] : [leg(P(0, 0, 0), a1, true), leg(a1, a2, false)]), leg(a2, a3, true), leg(a3, end, false)], (done) => {
      v.reverse = false
      if (done) { a.lane = o; a.s = so + far }
      a.off = 0; a.offT = 0; a.yawOff = 0; a.lat = 0; a.prev = -1; a.path.length = 0; a.plan(); a.state = 'drive'; a.stuck = 0; a.wait = 0; a.blockT = 0
    }, () => T.laneFree(o, so, 30, 14, v))
    a.man.most = 7
    this.turned++
    return true
  }

  // A siren behind them: the right lane goes right, the left lane left, and whoever stands closes up to do so.
  _way(v) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
    for (const a of this.t.agents) {
      if (a.state !== 'drive' || !a.lane || a.lane.turn || a.v === v || !a.v.rail || a.standing || a.halt) continue
      const dx = a.v.pos.x - v.pos.x, dz = a.v.pos.z - v.pos.z, f = dx * fx + dz * fz, along = Math.cos(a.v.yaw - v.yaw)
      if (!(f > 3 && f < 58) || !(Math.abs(dx * fz - dz * fx) < 9) || Math.abs(along) < 0.7) continue
      if (a.pass && !a.way) continue
      a.offT = a.lane.right >= 0 && along > 0 ? -0.95 : 1.25
      a.pass = 10; a.way = this.t.game.time + 2.5
    }
  }

  // New cars join where a queue already is, most of all at busy hours, so that it grows: a place behind it, out of sight.
  feed(p) {
    if (!this.hot.length || R() > (rush(this.t.game.sky.hour) > 1.12 ? 0.65 : 0.25)) return null
    const roads = this.t.roads, L = roads.lanes
    let l = L[this.hot[Math.floor(R() * this.hot.length)]], s = l.length
    for (const a of this.t.agents) if (a.lane === l && a.speed < 1) s = Math.min(s, a.s)
    const C = this.t.closures.map.get(l.id)
    if (C) s = Math.min(s, C[0].s0)
    s -= 24 + R() * 40
    for (let i = 0; i < 6 && s < 8; i++) { const b = l.prev.filter(k => !L[k].dead); if (!b.length) return null; l = L[b[Math.floor(R() * b.length)]]; s += l.length }
    if (s < 8 || l.turn) return null
    const q = roads.pointAt(l, s, _a), d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z)
    return d > 45 && d < 200 ? { lane: l, s, x: q.x, y: q.y, z: q.z } : null
  }

  stats() { return { waiting: this.waiting, longest: this.longest, turned: this.turned, freed: this.freed } }
}
