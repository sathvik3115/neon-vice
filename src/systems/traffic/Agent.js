// One AI car. Normally it runs on rails: a point moves along its lane and the body follows, front and rear axle on the
// path, which is cheap, smooth and exact. After a knock it is a normal car with tyres, steered back to its lane.
import * as THREE from 'three'
import { steerFor, steerLock } from '../../physics/car.js'
import { addDriver, angry, flee, getOut, goBack } from './drivers.js'

// metres from a player within which cars run on their own wheels
const REAL = { low: 32, medium: 45, high: 50 }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _a = {}, _b = {}, _c = {}, _e = new THREE.Euler(0, 0, 0, 'YXZ')
const NS = 34, STEP = 2
const X = new Float32Array(NS), Z = new Float32Array(NS), FX = new Float32Array(NS), FZ = new Float32Array(NS)
const ACC = 2.7, DEC = 3.4
const RIGHT_ON_RED = 2.5
// does a body made of balls along its axis (ox, oz) come within sqrt(r2)?
const near = (px, pz, ox, oz, balls, r2) => { for (let i = 0; i < balls.length; i++) { const x = px + ox * balls[i], z = pz + oz * balls[i]; if (x * x + z * z < r2) return true } return false }

export class Agent {
  constructor(traffic, v, lane, s) {
    this.t = traffic
    this.born = traffic.game.time
    this.game = traffic.game
    this.roads = traffic.roads
    this.v = v
    this.lane = lane
    this.s = s
    this.prev = -1
    this.path = []
    this.off = 0; this.offT = 0; this.lat = 0
    this.yawOff = 0
    this.pass = 0             // metres still to go beside something we are pulling round
    this.back = 0
    this.speed = 0
    this.vmax = 8
    this.temper = 0.86 + Math.random() * 0.26
    this.careless = Math.random() < 0.12   // never touches the blinkers
    this.gap = 1e9; this.leadV = 0; this.who = null; this.person = false; this.touch = false
    this.stop = 1e9; this.why = ''
    this.res = null           // junction we hold a place on
    this.state = 'drive'      // drive | panic | crash | recover | out | man
    this.until = 0
    this.wait = 0; this.blockT = 0; this.hornT = 1 + Math.random() * 2; this.stuck = 0
    this.scanT = Math.random() * 0.1
    this.worldT = 0
    this.away = 0; this.tick = v.id.length + Math.floor(Math.random() * 4); this.rested = false
    this.hitT = v.hit.t
    this.hp = v.hp
    this.ctl = { throttle: 0, steer: 0, handbrake: false }
    this.tyres = false        // near a player the same plan is driven with real wheels instead of along a rail
    this.a = 0; this.lostT = 0
    this.man = null
    this.npc = null
    this.changeT = 6 + Math.random() * 20
    const d = v.def
    this.big = d.heavy || d.length > 6.4
    this.acc = ACC * (d.kind === 'bus' ? 0.5 : d.heavy ? 0.55 : d.kind === 'bike' ? 1.3 : 1)
    this.dec = DEC * (d.heavy ? 0.7 : 1)
    this.blink = 0; this.blinkT = 0   // side we are about to move to, and for how long we have shown it
    v.ai = this
    v.controller = null
    v.rail = true
    v.active = true
    v.settled = true
    v.onWorld = false
    this.plan()
  }

  get led() { return this.v.rail || this.tyres }     // follows its plan, whichever way

  // ---- the way ahead -----------------------------------------------------------
  _pick(l) {
    const L = this.roads.lanes
    if (l.turn) return l.next[0]
    let sum = 0
    for (const n of l.next) if (!L[n].dead) sum += this._taste(L[n])
    let r = Math.random() * sum
    for (const n of l.next) { if (L[n].dead) continue; r -= this._taste(L[n]); if (r <= 0) return n }
    return -1
  }

  // buses and trucks keep to the main roads and do not turn round in the street
  _taste(n) {
    const w = (n.turn === 'S' ? 3 : n.turn === 'R' ? 1.4 : n.turn === 'L' ? 1.1 : 0.05) * this.t.jams.taste(n.next?.[0])
    return this.big && (n.turn === 'U' || (this.roads.lanes[n.next?.[0]]?.limit ?? 99) < 12) ? w * 0.004 : w
  }

  plan() {
    let l = this.path.length ? this.roads.lanes[this.path[this.path.length - 1]] : this.lane, len = 0
    for (const p of this.path) len += this.roads.lanes[p].length
    while (this.path.length < 3 || len < 75) {
      const n = this._pick(l)
      if (n === undefined || n < 0) break
      this.path.push(n)
      l = this.roads.lanes[n]
      len += l.length
      if (this.path.length > 9) break
    }
  }

  // pose `d` metres from here along the planned way
  at(d, out) {
    let l = this.lane, s = this.s + d
    if (s < 0) { if (this.prev >= 0) { l = this.roads.lanes[this.prev]; s = Math.max(0, s + l.length) } } else for (let i = 0; s > l.length; i++) {
      if (i >= this.path.length) break
      s -= l.length
      l = this.roads.lanes[this.path[i]]
    }
    const over = s > l.length ? s - l.length : s < 0 ? s : 0
    this.roads.pointAt(l, s - over, out)
    if (over) { out.x += Math.sin(out.yaw) * over; out.z += Math.cos(out.yaw) * over }
    return out
  }

  switchLane(id, sNew, d) {
    this.lane = this.roads.lanes[id]
    this.s = sNew
    this.off = d
    this.offT = 0
    this.pass = 0
    this.prev = -1
    this.path.length = 0
    this.plan()
  }

  // move over to a neighbouring lane if there is room
  changeLane(urgent = false, side = 0, zip = false) {
    const l = this.lane
    if (this.fixed && !urgent) return false
    if (l.turn || this.pass || this.res || this.state === 'man' || (!urgent && l.length - this.s < 34) || Math.abs(this.off) > 0.4) return false
    const L = this.roads.lanes, v = this.v
    for (const id of side === 1 ? [l.left] : side === 2 ? [l.right] : Math.random() < 0.5 ? [l.left, l.right] : [l.right, l.left]) {
      if (id < 0 || L[id].dead || (!L[id].next.some(n => !L[n].dead) && urgent)) continue
      const p = this.roads.project(L[id], v.pos.x, v.pos.z, _c)
      if (Math.abs(p.d) > 6 || !(zip ? this.t.laneFree(L[id], p.s, v.halfLen + 1 + this.speed * 0.4, v.halfLen + 0.9 + this.speed * 0.3, v) : this.t.laneFree(L[id], p.s, 9 + this.speed * 0.9, 9 + this.speed * 0.5, v))) continue
      if (this.t.closures.size && this.t.closures.shut(id, p.s - 4, p.s + 70)) continue
      // beside the end of a shorter lane the nearest point is not beside us: that would show as a leap
      const q = this.roads.pointAt(L[id], p.s, _b)
      if (Math.hypot(q.x - Math.cos(q.yaw) * p.d - v.pos.x, q.z + Math.sin(q.yaw) * p.d - v.pos.z) > 0.6 && this.t.near(v.pos, 150)) continue
      this.switchLane(id, p.s, p.d)
      return true
    }
    return false
  }

  // ---- looking (about ten times a second) ----------------------------------------
  _sample(reach, off, offT, ramp) {
    let n = 0
    for (let d = 0; d <= reach && n < NS; d += STEP, n++) {
      this.at(d, _a)
      const k = off === offT ? 1 : Math.min(1, d / ramp), o = off + (offT - off) * k * k * (3 - 2 * k)
      const fx = Math.sin(_a.yaw), fz = Math.cos(_a.yaw)
      X[n] = _a.x - fz * o; Z[n] = _a.z + fx * o; FX[n] = fx; FZ[n] = fz
    }
    return n
  }

  // first thing standing or moving in the sampled corridor; leaves gap, leadV, who, person
  _look(n, reach, skip = null) {
    const v = this.v, g = this.game, r = v.radius, nose = v.halfLen - r, y = v.pos.y
    this.gap = 1e9; this.leadV = 0; this.who = null; this.person = false
    const fx = FX[0], fz = FZ[0]
    for (const o of g.vehicles.list) {
      if (o === v || o === skip) continue
      const dx = o.pos.x - X[0], dz = o.pos.z - Z[0]
      if (dx * dx + dz * dz > (reach + 3 + o.halfLen) ** 2 || Math.abs(o.pos.y - y) > 3.2) continue
      if (dx * fx + dz * fz < (o.halfLen > 3.2 ? -o.halfLen : -1.5)) continue
      const sum = r + o.radius + (o.active ? 0.22 : 0.02), s2 = sum * sum, e = o.halfLen - o.radius, ox = Math.sin(o.yaw), oz = Math.cos(o.yaw), balls = o.def.balls
      for (let k = 0; k < n; k++) {
        const px = o.pos.x - X[k], pz = o.pos.z - Z[k]
        if (px * px + pz * pz > (e + sum) * (e + sum)) continue
        if (!near(px, pz, ox, oz, balls, s2)) continue
        // two cars that just touch each other's path: one of them goes first
        const m = o.ai
        if (m && m.who === v && m.v.id > v.id && !m.pass && Math.abs(wrap(o.yaw - v.yaw)) > 0.35) {
          const l2 = (sum - 0.4) * (sum - 0.4)
          let deep = false
          for (let i = k; i < n && i < k + 6 && !deep; i++) { const qx = o.pos.x - X[i], qz = o.pos.z - Z[i]; deep = near(qx, qz, ox, oz, balls, l2) }
          if (!deep) break
        }
        const gap = k * STEP - nose - 1
        if (gap < this.gap) { this.gap = gap; this.who = o; this.person = false; this.leadV = Math.max(0, o.vel.x * FX[k] + o.vel.z * FZ[k]) }
        break
      }
    }
    for (const p of this.t.people) {
      if (p.vehicle || !p.alive) continue
      const dx = p.pos.x - X[0], dz = p.pos.z - Z[0]
      if (dx * dx + dz * dz > reach * reach || dx * fx + dz * fz < 0.5 || Math.abs(p.pos.y - y) > 2.5) continue
      for (let k = 0; k < n; k++) {
        const eta = Math.min(1.3, k * STEP / Math.max(3, this.speed)), px = p.pos.x + p.vel.x * eta - X[k], pz = p.pos.z + p.vel.z * eta - Z[k], lim = r + 0.55
        if (px * px + pz * pz > lim * lim) { const qx = p.pos.x - X[k], qz = p.pos.z - Z[k]; if (qx * qx + qz * qz > lim * lim) continue }
        const gap = k * STEP - nose - 2.2
        if (gap < this.gap) { this.gap = gap; this.who = p; this.person = true; this.leadV = 0 }
        break
      }
    }
  }

  scan() {
    const L = this.roads.lanes, v = this.v, t = this.t, panic = this.state === 'panic'
    const reach = clamp(this.speed * 2.5 + 11, 15, 62)
    // speed the road allows, with the bends that are coming up
    let vm = this.lane.limit * this.temper * (panic ? 1.75 : 1) * (1 - 0.18 * t.wet - 0.1 * t.rain)
    vm = Math.min(vm, v.def.pedal ? 7.5 : v.def.topSpeed * 0.8)
    if (this.big && !panic) vm = Math.min(vm, v.def.topSpeed * 0.5)
    // a car that is broken limps
    if (v.dmg.flat) vm = Math.min(vm, 7)
    if (v.hp < 300) vm *= 0.65
    let l = this.lane, base = -this.s
    for (let i = -1; base < reach; i++) {
      if (i >= 0) { if (i >= this.path.length) break; base += l.length; l = L[this.path[i]]; if (base >= reach) break }
      for (let k = 1; k < l.count - 1; k++) {
        const d = base + l.s[k]
        if (d < -2 || d > reach) continue
        const q = l.v[k] * (panic ? 1.35 : 1)
        vm = Math.min(vm, Math.sqrt(q * q + 2 * this.dec * Math.max(0, d)))
      }
    }
    if (this.pass) vm = Math.min(vm, panic ? 11 : this.fast ? 10 : 6)
    if (this.slow) vm = Math.min(vm, this.slow)
    const n = this._sample(reach, this.off, this.offT, this.pass ? 6.5 : 14)
    this._look(n, reach)
    if (!panic) this._junction()
    else { this.stop = 1e9; this.why = ''; this.slowTo = 1e9; this._release() }
    if (this.t.closures.size) this._works(panic)
    if (this.give && this._letIn()) this.slowTo = Math.min(this.slowTo, 4)
    // a stop somebody planned for us: a bin, a gate
    if (this.halt && this.lane.id === this.halt.lane) { const d = Math.max(0, this.halt.s - this.s); if (d < this.stop) { this.stop = d; this.why = 'halt' } }
    if (this.slowTo < vm) vm = this.slowTo
    this.vmax = Math.max(1.5, vm)
  }

  // traffic lights, right of way, a free exit
  _junction() {
    this.stop = 1e9; this.why = ''; this.slowTo = 1e9
    const L = this.roads.lanes, l = this.lane, v = this.v
    if (this.res && !l.turn && !(this.path.length && L[this.path[0]].id === this.res.turn) && this.s > v.halfLen + 0.5) this._release()
    if (l.turn) { if (!this.res && this.s < l.length * 0.7) this._reserve(l); return }
    const line = l.length - this.s - v.halfLen - 0.3
    if (!this.path.length) {
      // this lane ends without a way on for us
      this.stop = Math.max(0, line); this.why = 'lane'
      if (!this.changeLane(true)) this.plan()
      return
    }
    const T = L[this.path[0]]
    if (!T.turn) return
    const brake = this.speed * this.speed / (2 * this.dec)
    if (line > brake + 12 || this.res) return
    const roads = this.roads, j = roads.junctions[T.junction], ap = j.approaches[T.approach]
    const hold = (why) => { this.stop = Math.max(0, line); this.why = why }
    if (line < -1.6) {
      if (this.wait < 4) for (const r of this.t.places(j.id)) if (roads.conflicts(T.id, r.turn)) return hold('taken')
      this._reserve(T)
      return
    }
    const light = roads.lightState(j.id, T.approach)
    if (light === 'red') {
      if (!(T.turn === 'R' && this.wait > RIGHT_ON_RED && line < 2 && !this.t.coming(this, T, 0, 5))) return hold('light')
    } else if (light === 'amber' && line > this.speed * this.speed / (2.65 * this.dec)) return hold('light')
    if (!light && !ap.major) this.slowTo = 3.2 + Math.max(0, line) * 0.4
    if (T.turn === 'U') this.slowTo = Math.min(this.slowTo, 5)
    for (const r of this.t.places(j.id)) if (r.agent !== this && roads.conflicts(T.id, r.turn)) return hold('taken')
    const E = L[T.next[0]]
    if (this.t.full(E, v)) return hold('full')
    const rank = (T.turn === 'L' || T.turn === 'U' ? 1 : 0) + (light || ap.major ? 0 : 2)
    if (this.wait < 9 && this.t.coming(this, T, rank, 4.2)) return hold('yield')
    if (line < brake + 5 || light === 'green') this._reserve(T)
  }

  // Road works ahead. On a wide road the car moves over in time, and fits in one by one where the lane ends; where one
  // lane is left for both directions it waits its turn and drives round on the other side.
  _works(panic) {
    const C = this.t.closures, L = this.roads.lanes, v = this.v
    let l = this.lane, base = -this.s
    for (let i = -1; base < 75; i++) {
      if (i >= 0) { if (i >= this.path.length) return; base += l.length; l = L[this.path[i]]; if (base >= 75) return }
      const list = C.map.get(l.id)
      if (!list) continue
      for (const c of list) {
        const d0 = base + c.s0 - v.halfLen, d1 = base + c.s1 + v.halfLen
        if (d1 < 0 || d0 > 75) continue
        const slow = (k) => { if (k < this.slowTo) this.slowTo = k }
        if (c.kind === 'slow') { if (d0 < 20) slow(panic ? 14 : 7); continue }
        if (c.kind === 'merge') {
          if (l !== this.lane) { slow(9 + Math.max(0, d0) * 0.1); continue }
          if (d0 < 60 && !this.blink) { this.blink = 1; this.blinkT = 0.6 }
          if (d0 < 48 && this.changeLane(true, 1, d0 < 30)) return
          if (panic) continue
          slow(3.2 + Math.max(0, d0) * 0.26)
          const room = Math.max(0, d0 - 5)
          if (room < this.stop) { this.stop = room; this.why = 'works' }
          if (d0 < 16 && this.speed < 2) this._askIn(L[l.left])
          continue
        }
        if (l !== this.lane && c.kind === 'shut' && base + c.hold < 8) continue
        const line = base + c.hold - v.halfLen
        slow(5.5 + Math.max(0, line) * 0.3)
        if (this.worksId === c.id && this.pass > 0) continue
        const go = panic || c.W.phase === c.dir || line < -2.5
        if (!go) { const room = Math.max(0, line); if (room < this.stop) { this.stop = room; this.why = 'works' } continue }
        if (c.kind === 'shut' && l === this.lane && line < 2 + this.speed * 0.4) { this.offT = -c.sep; this.pass = d1 + 2.5; this.worksId = c.id; this.back = 0; this.blockT = 0 }
      }
    }
  }

  // ask the next one in the other lane to leave a gap; everybody does that once for each row of cones
  _askIn(o) {
    const g = this.game, me = this.roads.project(o, this.v.pos.x, this.v.pos.z, _c).s
    if (this.asked && this.asked.give?.to === this) return
    let best = null, bd = 24
    for (const a of this.t.agents) { if (a.lane !== o || a.state !== 'drive' || g.time - (a.gaveT ?? -99) < 14) continue; const d = me - a.s; if (d > 1 && d < bd) { bd = d; best = a } }
    if (best) { best.give = { to: this, until: g.time + 7 }; best.gaveT = g.time; this.asked = best }
  }
  _letIn() {
    const G = this.give, a = G.to
    if (this.game.time > G.until || a.lane === this.lane || a.v.ai !== a) { this.give = null; return false }
    const at = this.roads.project(this.lane, a.v.pos.x, a.v.pos.z, _c).s, room = at - a.v.halfLen - 1.6 - this.s - this.v.halfLen
    if (room < -1) return false
    if (room < this.stop) { this.stop = Math.max(0, room); this.why = 'letin' }
    return true
  }

  _reserve(T) { if (!this.res) { this.res = { agent: this, turn: T.id, junction: T.junction, at: this.game.time }; this.t.places(T.junction).push(this.res) } }
  _release() { if (!this.res) return; const l = this.t.places(this.res.junction), i = l.indexOf(this.res); if (i >= 0) l.splice(i, 1); this.res = null }

  // ---- frame -------------------------------------------------------------------
  update(dt) {
    const g = this.game, v = this.v
    if (v.hit.t !== this.hitT) { this.hitT = v.hit.t; this._crash(v.hit) }
    if (v.hp < this.hp - 4 && this.state !== 'crash') this.panic(v.lastHitBy?.pos)
    this.hp = v.hp
    // thrown off, or gone: nobody rides on
    if (v.kind === 'bike' && this.npc && v.driver !== this.npc && this.state !== 'out') { this.t.drop(this); return }
    if ((this.worldT -= dt) <= 0) { this.worldT = 0.4; if (v.rail) v.onWorld = this.t.near(v.pos, 80) && g.world.ready(v.pos.x, v.pos.z, 12) }
    if (this.state === 'panic' && g.time > this.until) this.state = 'drive'
    if (this.state === 'man') { this._manoeuvre(dt); return }
    if (this.state === 'out') return
    if ((this.scanT -= dt) <= 0) { this.scanT += 0.1; if (this.scanT < 0) this.scanT = 0.1; this.scan(); this._mind(0.1) }
    this._feet(dt)
    if (v.rail) this._rail(dt); else if (this.tyres) this._wheels(dt)
  }

  // longitudinal: free road, the car in front, the stop line
  _accel(dt) {
    const sp = this.speed, panic = this.state === 'panic'
    const amax = (panic ? this.acc * 1.85 : this.acc) * (0.8 + 0.2 * this.temper)
    let a = sp > this.vmax ? Math.max(-4.5, (this.vmax - sp) * 2.2) : amax * (1 - Math.pow(sp / this.vmax, 4))
    if (this.gap < 1e8) {
      this.gap -= (sp - this.leadV) * dt
      const s0 = this.way > this.game.time ? 0.8 : this.who?.ai || this.person ? 1.9 : 3.6
      const want = s0 + Math.max(0, sp * (panic ? 0.5 : 1 + 0.4 * this.t.wet) + sp * (sp - this.leadV) / (2 * Math.sqrt(this.acc * this.dec)))
      const q = want / Math.max(0.4, this.gap)
      a = Math.min(a, amax * (1 - q * q))
    }
    if (this.stop < 1e8) {
      this.stop -= sp * dt
      const want = 0.35 + sp * 0.55 + sp * sp / (2 * this.dec), q = want / Math.max(0.2, this.stop)
      a = Math.min(a, amax * (1 - q * q))
    }
    return clamp(a, -9.5, amax)
  }

  _rail(dt) {
    let a = 0
    if (this.back > 0) {
      this.speed += (-1.6 - this.speed) * Math.min(1, dt * 3)
      this.back += this.speed * dt
      if (this.back <= 0) { this.back = 0; this.gap += 2 }
    } else {
      a = this._accel(dt)
      this.speed = this.speed < 0 ? Math.min(0, this.speed + 4 * dt) : Math.max(0, this.speed + a * dt)
      if (this.speed < 0.05 && a <= 0) this.speed = 0
    }
    this._advance(this.speed * dt)
    this._ease(dt)
    this._place(dt, a)
  }

  // so many metres on along the plan
  _advance(ds) {
    this.s += ds
    if (this.pass > 0 && (this.pass -= ds) <= 0) { this.pass = 0; this.offT = 0; this.way = 0; this.worksId = null }
    while (this.s > this.lane.length) {
      if (!this.path.length) { this.s = this.lane.length; this.speed = 0; break }
      this.s -= this.lane.length
      this.prev = this.lane.id
      this.lane = this.roads.lanes[this.path.shift()]
      this.plan()
    }
    if (this.s < 0) { if (this.prev >= 0) { this.path.unshift(this.lane.id); this.lane = this.roads.lanes[this.prev]; this.s += this.lane.length; this.prev = -1 } else this.s = 0 }
  }

  _ease(dt) {
    // sideways: ease towards the wanted offset, no faster than the wheels would allow
    const diff = this.offT - this.off, lim = Math.min(2.2, Math.abs(this.speed) * (this.pass || this.speed < 4 ? 0.55 : 0.2) + (this.way > this.game.time ? 0.3 : 0))
    this.lat += (clamp(diff * 1.5, -lim, lim) - this.lat) * Math.min(1, dt * 5)
    this.off += this.lat * dt
    this.yawOff *= Math.exp(-dt * Math.min(3, 0.4 + Math.abs(this.speed)))
  }

  _place(dt, a) {
    const v = this.v, wb = v.def.wheelBase

    this.at(wb / 2, _a); this.at(-wb / 2, _b)
    const dx = _a.x - _b.x, dz = _a.z - _b.z, base = Math.atan2(dx, dz)
    const tilt = Math.abs(this.speed) > 0.3 ? -Math.atan2(this.lat, Math.max(1.5, Math.abs(this.speed))) * Math.sign(this.speed) : (this._tilt || 0)
    this._tilt = (this._tilt || 0) + (tilt - (this._tilt || 0)) * Math.min(1, dt * 6)
    const yaw = wrap(base + this._tilt + this.yawOff)
    const turn = clamp(wrap(yaw - v.yaw) / Math.max(dt, 0.001), -3, 3)
    v.yaw = yaw
    v.pos.x = (_a.x + _b.x) / 2 - Math.cos(base) * this.off
    v.pos.z = (_a.z + _b.z) / 2 + Math.sin(base) * this.off
    this._ground(dt, (_a.y + _b.y) / 2, (_a.y - _b.y) / wb)
    this._show(dt, turn, a < -1.1 || (this.speed < 0.4 && a <= 0.05))
  }

  // rail or wheels? Long vehicles keep to the rail round a corner that is tighter than they can turn
  _feet() {
    const v = this.v, near = this.away < (REAL[this.game.quality?.name] ?? 45) + (this.tyres ? 12 : 0)
    if (this.state !== 'drive' && this.state !== 'panic') { this.tyres = false; return }
    // knocked off its rail by something that was no crash: on with it, on wheels
    if (!v.rail && !this.tyres) { this.tyres = true; this.lostT = 0; v.controller = this; v.active = true }
    const L = this.roads.lanes, next = this.path.length ? L[this.path[0]] : null, tight = this.big && (this.lane.turn || next?.turn && this.lane.length - this.s < v.def.length + 4)
    const want = near && v.onWorld !== false && !tight && v.kind !== 'boat'
    if (v.rail && want && this.game.world.ready(v.pos.x, v.pos.z, 14)) { v.rail = false; v.onWorld = true; v.active = true; v.controller = this; this.tyres = true; this.lostT = 0 } else if (this.tyres && !want && v.grounded) this._board()
  }
  // back on the rail, exactly where the wheels have brought it
  _board() {
    const v = this.v
    this.at(0, _b)
    this.off += this._side(_b)
    this.yawOff = wrap(v.yaw - _b.yaw); this._tilt = 0; this.lat = 0
    this.tyres = false; v.controller = null; v.rail = true
  }
  // metres right of the wanted line at a point of the plan
  _side(p) { return (this.v.pos.x - p.x) * -Math.cos(p.yaw) + (this.v.pos.z - p.z) * Math.sin(p.yaw) - this.off }

  _wheels(dt) {
    const v = this.v
    this.speed = v.speed
    this.at(0, _b)
    const ds = (v.pos.x - _b.x) * Math.sin(_b.yaw) + (v.pos.z - _b.z) * Math.cos(_b.yaw)
    if (this.back > 0) { this.back += Math.min(0, ds); if (this.back <= 0) { this.back = 0; this.gap += 2 } }
    this._advance(clamp(ds, -3, 3))
    this._ease(dt)
    this.a = this._accel(dt)
    // pushed off its line, or facing elsewhere: find the way back first
    const lost = Math.abs(this._side(_b)) > (this.big ? 3.4 : 2.4) || Math.abs(wrap(v.yaw - _b.yaw)) > 1.1 || v.rb.R[4] < 0.6
    this.lostT = lost ? this.lostT + dt : 0
    if (this.lostT > 0.7) { this.tyres = false; this.lostT = 0; this._release(); this.state = 'recover'; this.until = this.game.time + 14; v.controller = this }
  }

  // pedals and wheel for the plan
  _pedals(c) {
    const v = this.v, d = v.def, sp = v.speed, a = this.a
    const reach = clamp(2.6 + Math.abs(sp) * 0.55, 3.4, 16) * (v.kind === 'bike' ? 1.4 : 1) + (this.big ? d.wheelBase * 0.35 : 0), w = d.wheelBase / 2
    const p = this.at(reach, _a), x = p.x - Math.cos(p.yaw) * this.off, z = p.z + Math.sin(p.yaw) * this.off
    const dx = x - v.pos.x + Math.sin(v.yaw) * w, dz = z - v.pos.z + Math.cos(v.yaw) * w, err = wrap(Math.atan2(dx, dz) - v.yaw)
    c.steer = steerFor(d, sp, 2 * Math.sin(err) / Math.max(1.5, Math.hypot(dx, dz)))
    if (this.back > 0) { c.steer = 0; c.throttle = clamp((-1.7 - sp) * 0.5, -0.6, sp < -0.2 ? 0.5 : 0); return c }
    if (sp < 0.35 && a <= 0.15) c.handbrake = true
    else if (a < -0.35) { if (sp < 0.8) c.handbrake = true; else c.throttle = -clamp((-a - 0.2) / (11 * (d.stop || 1)), 0.03, 1) } else if (a > 0) c.throttle = clamp((a + 0.2) / Math.max(0.6, d.accel * (1 - Math.min(0.95, Math.pow(Math.max(0, sp) / d.topSpeed, 1.6)))), 0.06, 1)
    return c
  }

  _ground(dt, y, slope) {
    const v = this.v
    if (Math.abs(v.pos.y - y) > 1.3) v.pos.y = y
    if (v.onWorld) {
      // four probes a frame only for cars that somebody can see from close by
      const every = this.away > 55 ? 4 : this.away > 32 ? 2 : 1
      this.restT = (this.restT || 0) + dt
      if (++this.tick % every && this.rested) return
      this.rested = v.rest(this.restT)
      this.restT = 0
      if (this.rested) return
    }
    v.pos.y += (y - v.pos.y) * Math.min(1, dt * 12)
    v.quat.setFromEuler(_e.set(-Math.atan(slope), v.yaw, 0))
  }

  _show(dt, turn, brake) {
    const v = this.v, sp = this.speed
    v.vel.set(Math.sin(v.yaw) * sp, 0, Math.cos(v.yaw) * sp)
    v.speed = sp
    v.yawRate = turn
    v.slip = 0
    v.brake = brake
    const st = Math.abs(sp) > 0.4 ? clamp(Math.atan(v.def.wheelBase * turn / sp) / steerLock(v.def, sp), -1, 1) : v.steer
    v.steer += (st - v.steer) * Math.min(1, dt * 6)
    v.spin += sp / v.def.wheelRadius * dt
    v.spinR = sp / v.def.wheelRadius * dt
  }

  // ---- patience, horn, pulling round -------------------------------------------------
  _mind(dt) {
    const v = this.v, sp = Math.abs(this.speed)
    this.wait = sp < 0.6 ? this.wait + dt : 0
    this.hornT -= dt
    const who = this.who, stopped = who && this.gap < 7 && sp < 0.8 && this.leadV < 0.5
    const queue = stopped && who.ai && (who.ai.state === 'drive' || who.ai.state === 'panic') && !who.ai._broken && !who.ai.standing && who.ai.who !== v
    if (stopped && !queue) this.blockT += dt; else this.blockT = Math.max(0, this.blockT - dt * 2)
    if (stopped && this.hornT <= 0 && this.blockT > 1.4) { this.hornT = 3.5 + Math.random() * 6; this.t.horn(v) }
    if (stopped && !this.pass && !this.back && this.blockT > (this.state === 'panic' ? 0.4 : this.person ? 6.5 : who.ai?.who === v && who.id < v.id ? 7 : 2.6)) this._goRound()
    this.stuck = sp < 0.3 && this.why !== 'light' && this.why !== 'works' && this.why !== 'halt' && this.state !== 'out' ? this.stuck + dt : 0
    // two cars nose to nose, or a place on a junction that is never used
    this._broken = this.stuck > 14
    if (this.res && this.wait > 7 && !this.lane.turn) this._release()
    if (this.state === 'panic' && this.led && this.wait > 1.6) this.abandon()
    // nobody stays behind a sweeper for ever
    if (who?.ai?.slow && !this.pass && !this.lane.turn && this.gap < 14 && this.speed < 7 && (this.slowT = (this.slowT || 0) + dt) > 3) { this.slowT = 0; this._goRound(2.4) }
    if (!this.pass) this.fast = false
    if (this.state === 'drive' && this.led && !this.fixed && (this.changeT -= dt) <= 0) {
      this.changeT = 8 + Math.random() * 22
      // show it first, move a moment later
      const l = this.lane, side = l.left >= 0 && (l.right < 0 || Math.random() < 0.5) ? 1 : l.right >= 0 ? 2 : 0
      if (sp > 3 && side && !l.turn && !this.pass && l.length - this.s > 45) { this.blink = side; this.blinkT = 1.5 }
    }
    if (this.blink && (this.blinkT -= dt) <= 0) { if (this.state === 'drive' && this.led) this.changeLane(false, this.blink); this.blink = 0 }
    this._signal()
  }

  // blinkers: hazards after a crash or breakdown, a side before a turn, a lane change or a parking place
  _signal() {
    const v = this.v, l = this.lane, go = this.offT - this.off
    let s = 0
    if (this._broken || v.hp < 300 || this.standing || this.slow) s = 3
    else if (this.state === 'drive' && !this.careless) {
      const T = l.turn ? l : this.path.length ? this.roads.lanes[this.path[0]] : null
      if (this.goal) s = 2
      else if (Math.abs(go) > 0.7) s = go < 0 ? 1 : 2
      else if (this.blink) s = this.blink
      else if (T?.turn && T.turn !== 'S' && (l.turn || l.length - this.s < Math.max(24, this.speed * 3.4))) s = T.turn === 'R' ? 2 : 1
    }
    v.signal = s
  }

  _goRound(moving = 1) {
    const o = this.who, v = this.v, r = this.roads
    if (!this.person && this.changeLane()) { this.blockT = 0; return }
    if (moving === 1 && this.gap < 2.6 && this.t.behindFree(v)) { this.back = 3.4 - Math.max(0, this.gap) * 0.6; return }
    const l = this.lane, at = r.project(l, o.pos.x, o.pos.z, _c)
    // how much of the road it takes up, seen from our lane
    const half = this.person ? 0.5 : (() => { const p = r.pointAt(l, at.s, _b), a = wrap(o.yaw - p.yaw); return Math.abs(Math.cos(a)) * o.def.width / 2 + Math.abs(Math.sin(a)) * o.halfLen })()
    const need = half + v.def.width / 2 + 0.45, len = this.person ? 1 : o.def.length
    const maxL = l.left >= 0 ? 4 : 5.2, maxR = l.right >= 0 ? 4 : 1.1
    const who = this.who, gap = this.gap, person = this.person
    let ok = false
    for (const off of [at.d - need, at.d + need].sort((a, b) => Math.abs(a) - Math.abs(b))) {
      if (off < -maxL || off > maxR) continue
      const reach = Math.min(62, gap + len + v.def.length + (off < -1.6 ? 34 : 10))
      const n = this._sample(reach, this.off, off, 6.5)
      this._look(n, reach)
      if (this.gap < reach - 8) continue
      this.offT = off
      this.pass = (gap + len + v.def.length + 2) * moving
      this.fast = moving > 1
      ok = true
      break
    }
    this.who = who; this.gap = gap; this.person = person
    if (ok) { this.blockT = 0; this.stop = 1e9 } else this.blockT -= 1.2
  }

  // ---- things that go wrong ---------------------------------------------------------
  _crash(hit) {
    const g = this.game, v = this.v, player = hit.other?.driver?.isPlayer ? hit.other.driver : null
    if (this.tyres && hit.impact < 1.5) return      // bumpers that just met
    this.yawOff = 0; this.tyres = false
    if (this.state === 'out') return
    this._release()
    this.man = null
    if (this.state === 'panic') { this.until = Math.max(this.until, g.time + 5); v.controller = this; return }
    v.controller = this
    if (hit.impact < 1.2 && this.state !== 'crash') { this.state = 'recover'; this.until = g.time + 14; return }
    this.state = 'crash'
    v.signal = 3
    this.until = g.time + 1.2 + Math.random() * 1.6 + Math.min(3, hit.impact * 0.25)
    if (this.hornT <= 0 || hit.impact > 3) { this.hornT = 3; this.t.horn(v) }
    const r = Math.random()
    this.after = v.hp < 260 || (hit.impact > 11 && r < 0.4) ? 'run' : player && hit.impact > 2.5 && r < 0.4 ? 'angry' : hit.impact > 7 && r < 0.6 ? 'panic' : ''
    this.foe = player || hit.other?.driver || null
  }

  panic(from, seconds = 9 + Math.random() * 6) {
    if (this.state === 'out' || this.state === 'man') return
    const g = this.game, v = this.v
    if (this.state !== 'panic' && this.hornT <= 1) { this.hornT = 4; this.t.horn(v) }
    this.until = g.time + seconds
    // trouble right ahead and no way past: leave the car
    if (from && this.npc && this.speed < 6 && Math.random() < 0.45) {
      const dx = from.x - v.pos.x, dz = from.z - v.pos.z, d = Math.hypot(dx, dz)
      if (d < 26 && (dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw)) / (d || 1) > 0.4) { this.abandon(from); return }
    }
    this._release()
    this.state = 'panic'
    if (!v.rail) v.controller = this
  }

  // the driver runs off and leaves the car where it stands
  abandon(from = null) {
    const npc = this.npc, v = this.v
    this.t.drop(this)
    if (npc && v.driver === npc) { getOut(this.game, v, npc); flee(npc, from || v.pos, 10); if (v.kind !== 'bike' && Math.random() < 0.6) v.signal = 3; this.game.events.emit('driverLeftCar', { npc, vehicle: v, why: 'panic' }) }
    return npc
  }

  // ---- with tyres: brought to a halt, then back to the lane ------------------------------
  control(v, dt) {
    const c = this.ctl, g = this.game
    c.throttle = 0; c.steer = 0; c.handbrake = false
    this.speed = v.speed
    if (this.state === 'out') { c.handbrake = true; return c }
    if (this.tyres) return this._pedals(c)
    if (this.state === 'crash') {
      if (v.speed > 0.8) c.throttle = -0.8; else if (v.speed < -0.8) c.throttle = 0.6; else c.handbrake = true
      if (g.time > this.until && v.vel.lengthSq() < 1) this._afterCrash()
      return c
    }
    if ((this.laneT = (this.laneT || 0) - dt) <= 0) {
      this.laneT = 0.5
      const n = this.roads.nearestLane(v.pos.x, v.pos.z, v.yaw, v.pos.y, 30) || this.roads.nearestLane(v.pos.x, v.pos.z, null, v.pos.y, 60)
      if (!n) { if (g.time > this.until) this.abandon(); return c }
      if (this.lane.turn === null || !this.res) { if (n.lane !== this.lane) { this.lane = n.lane; this.prev = -1; this.path.length = 0; this._release() } }
    }
    const p = this.roads.project(this.lane, v.pos.x, v.pos.z, _c)
    this.s = p.s; this.off = p.d; this.offT = 0; this.pass = 0
    if (!this.path.length) this.plan()
    if (this.lane.turn && this.s > this.lane.length - 1 && this.path.length) { this.prev = this.lane.id; this.lane = this.roads.lanes[this.path.shift()]; this.plan() }
    const d = p.d
    const look = this.at(clamp(4.5 + v.speed * 0.7, 5, 16), _a)
    const err = wrap(Math.atan2(look.x - v.pos.x, look.z - v.pos.z) - v.yaw)
    const lane = this.at(0, _b), skew = wrap(lane.yaw - v.yaw)
    // straight and level with the traffic again: back on rails
    if (Math.abs(skew) < 0.3 && Math.abs(d) < 1.6 && v.grounded && Math.abs(v.yawRate) < 0.5 && this.state !== 'panic' && g.time - v.hit.t > 0.7) {
      this.off = d; this.offT = 0; this.yawOff = -skew; this.lat = 0; this._tilt = 0
      this.speed = Math.max(0, v.speed)
      this.state = 'drive'
      this.scanT = 0
      this.tyres = this.away < 45
      if (!this.tyres) { v.controller = null; v.rail = true }
      return c
    }
    this.revT = (this.revT || 0) - dt
    if (this.revT > 0) { c.throttle = -0.6; c.steer = clamp(-err * 2, -1, 1); return c }
    const want = Math.min(this.vmax, Math.abs(err) > 0.6 ? 5 : this.state === 'panic' ? 22 : 9)
    c.steer = clamp(err / steerLock(v.def, v.speed) * 1.1, -1, 1)
    const room = this.gap < 5 || this.stop < 2
    c.throttle = room && this.state !== 'panic' ? (v.speed > 0.5 ? -0.8 : 0) : clamp((want - v.speed) * 0.4, -1, 0.75)
    if (Math.abs(v.speed) < 0.5 && !(room && !this.person && this.who?.vel.lengthSq() > 0.2)) this.jam = (this.jam || 0) + dt; else this.jam = Math.max(0, (this.jam || 0) - dt)
    if (this.jam > 1.6) { this.jam = 0; this.revT = 1.4; this.tries = (this.tries || 0) + 1; if (this.tries > 5) this.abandon() }
    return c
  }

  _afterCrash() {
    const g = this.game, v = this.v, npc = this.npc, foe = this.foe
    this.tries = 0; this.jam = 0
    if (v.hp < 260 || v.dmg.tyres & (v.dmg.tyres - 1) || this.after === 'run') { this.abandon(foe?.pos); return }
    if (this.after === 'angry' && npc && foe && foe.alive && foe.pos.distanceTo(v.pos) < 22) {
      this.state = 'out'
      const side = Math.sin(v.yaw) * (foe.pos.z - v.pos.z) - Math.cos(v.yaw) * (foe.pos.x - v.pos.x) > 0 ? -1 : 1
      getOut(g, v, npc, side)
      g.events.emit('driverAngry', { npc, vehicle: v, target: foe })
      angry(g, npc, foe, Math.random() < 0.55, 9 + Math.random() * 5, (a, scared) => {
        if (scared || !v.ai || v.driver) { if (v.ai === this) this.t.drop(this); flee(a, foe.pos, 6); return }
        goBack(g, a, v, (ok) => { if (v.ai !== this) return; if (ok) { this.state = 'recover'; this.until = g.time + 14 } else this.t.drop(this) })
      })
      return
    }
    if (this.after === 'panic') { this.state = 'panic'; this.until = g.time + 9; return }
    this.state = 'recover'
    this.until = g.time + 14
  }

  // ---- pulling out of and into a parking place -----------------------------------------------
  // legs: [{ x0, y0, z0, w0, x1, y1, z1, w1, rev }], poses with w = heading of the car
  manoeuvre(legs, done, clear = null) {
    for (const m of legs) m.len = Math.max(1, Math.hypot(m.x1 - m.x0, m.z1 - m.z0) * 1.06)
    this._release()
    this.state = 'man'
    this.man = { legs, i: 0, u: 0, done, clear, t: 0 }
    this.speed = 0; this.tyres = false
    this.v.rail = true
    this.v.controller = null
  }

  _curve(m, u, out) {
    const k = m.len * (m.rev ? -1 : 1), a = 1 - u, h0 = a * a * (1 + 2 * u), h1 = u * a * a, h2 = u * u * (3 - 2 * u), h3 = -u * u * a
    out.x = h0 * m.x0 + h1 * k * Math.sin(m.w0) + h2 * m.x1 + h3 * k * Math.sin(m.w1)
    out.z = h0 * m.z0 + h1 * k * Math.cos(m.w0) + h2 * m.z1 + h3 * k * Math.cos(m.w1)
    return out
  }

  _manoeuvre(dt) {
    const M = this.man, m = M.legs[M.i], v = this.v
    if (M.wait) { this.speed = 0; this._show(dt, 0, false); v.signal = 3; return }
    M.t += dt
    if (M.clear && !M.clear()) { this.speed = 0; this._show(dt, 0, false); if (M.t > (M.most || 45)) { this.man = null; M.done(false) } return }
    M.clear = null
    // somebody in the way: wait
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.15; const who = this.t.blocked(v, m.rev, 2.6)
      // people who have stopped in front of a lorry are asked, then nudged aside
      M.held = who ? (M.held || 0) + 0.15 : 0
      if (who && this.hornT < 0 && M.held > 1.5) { this.hornT = 4; this.t.horn(v) }
      M.hold = !!who && !(who.id && !who.isPlayer && !who.def && M.held > 3.5); M.soft = !!who && !M.hold }
    this.hornT -= dt
    const left = (1 - M.u) * m.len, top = M.hold ? 0 : M.soft ? 0.7 : Math.min(3.6, 0.7 + left * 0.9, 0.9 + M.u * m.len * 1.4)
    const sp = Math.abs(this.speed) + clamp(top - Math.abs(this.speed), -6 * dt, 2.4 * dt)
    M.u = Math.min(1, M.u + sp * dt / m.len)
    const e = 0.02
    this._curve(m, Math.min(1, M.u), _a); this._curve(m, Math.max(0, M.u - e), _b); this._curve(m, Math.min(1, M.u + e), _c)
    let yaw = Math.atan2(_c.x - _b.x, _c.z - _b.z)
    if (m.rev) yaw += Math.PI
    const turn = clamp(wrap(yaw - v.yaw) / Math.max(dt, 0.001), -2, 2)
    v.yaw = wrap(v.yaw + turn * dt)
    v.pos.x = _a.x; v.pos.z = _a.z
    this.speed = m.rev ? -sp : sp
    this._ground(dt, m.y0 + (m.y1 - m.y0) * M.u, 0)
    this._show(dt, turn, false)
    v.reverse = !!m.rev
    v.signal = m.rev ? 1 : 2
    if (M.u < 1) return
    M.i++; M.u = 0
    if (M.i < M.legs.length) return
    this.man = null
    M.done(true)
  }

  // near a player there is somebody at the wheel
  crew(on) {
    if (on && !this.npc && !this.v.driver) this.npc = addDriver(this.game, this.v)
    else if (!on && this.npc && this.state !== 'out') { const n = this.npc; this.npc = null; if (this.v.driver === n) this.v.removeOccupant(n); this.game.npcs.remove(n) }
  }
}
