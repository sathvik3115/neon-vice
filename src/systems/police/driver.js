// Drives a service vehicle: along the road graph out of sight (cheap, on rails), with real tyres near players.
// Used by police cars, vans, trucks, ambulances and fire engines. `v.ai` points here, so traffic treats the car as one
// of its own kind: the fields under "what traffic looks at" are read by src/systems/traffic/Agent.js.
import * as THREE from 'three'
import { steerLock } from '../../game/Vehicles.js'
import { MASK } from '../../world/Nav.js'

const NEAR = 105, FAR = 135
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _o = {}
let routeAt = -1   // one route search per frame for everybody

// can a car go straight from here to there?
export function lineOpen(game, x0, z0, x1, z1) {
  const nav = game.nav, d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 2.5))
  for (let i = 1; i < n; i++) if (!nav.isOpen(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, MASK.land, 0.9)) return false
  return true
}

export class RoadDriver {
  constructor(game, v, speed = 24) {
    this.game = game
    this.v = v
    this.top = speed
    this.mode = 'halt'        // halt | route | direct
    this.goal = { x: v.pos.x, z: v.pos.z, y: null }
    this.pts = null; this.i = 0; this.s = 0; this.end = 0
    this.arrived = false
    this.aim = { x: 0, z: 0, speed: 0, brake: false }
    this.ok = { x: v.pos.x, y: v.pos.y, z: v.pos.z, yaw: v.yaw }
    this.far = true
    this.siren = false
    this.calm = false         // no hurry: keep to traffic speeds
    this.shift = 0
    this.jam = 0; this.jams = 0; this.revT = 0; this.revS = 0
    this.nearT = 0; this.lookT = Math.random() * 0.12; this.planT = 0; this.wayT = 0
    this.ctl = { throttle: 0, steer: 0, handbrake: false }
    // what traffic looks at
    this.state = 'drive'; this.who = null; this.pass = 0; this.speed = 0; this.npc = null; this.gap = 1e9; this.lane = null; this.res = null; this.wait = 0; this.path = []
    v.ai = this
    v.controller = this
    v.active = true
    v.settled = true
    v.rail = true
  }

  _release() {}

  free() {
    const v = this.v
    if (v.ai === this) v.ai = null
    if (v.controller === this) v.controller = null
    if (v.rail) { v.rail = false; v.onWorld = false }
    v.active = true; v.idle = 0
  }

  go(x, z, y = null) {
    const g = this.goal, moved = Math.hypot(g.x - x, g.z - z)
    g.x = x; g.z = z; g.y = y
    if (this.mode !== 'route' || !this.pts || moved > 60) { this.planT = 0; if (this.mode !== 'route') this.pts = null }
    if (moved > 1) this.arrived = false
    this.mode = 'route'
  }

  direct(x, z, speed, brake = false) { this.mode = 'direct'; this.arrived = false; const a = this.aim; a.x = x; a.z = z; a.speed = speed; a.brake = brake }
  halt() { this.mode = 'halt' }

  get stopped() { return Math.abs(this.v.speed) < 0.7 }

  _plan() {
    const g = this.game, v = this.v, roads = g.roads
    if (!roads || routeAt === g.time) return
    routeAt = g.time
    const slow = Math.abs(v.speed) < 3
    const a = roads.nearestLane(v.pos.x, v.pos.z, v.yaw, v.pos.y, 40)
    const r = roads.route({ x: v.pos.x, z: v.pos.z, y: v.pos.y, yaw: a ? v.yaw : null }, this.goal) || (slow ? roads.route({ x: v.pos.x, z: v.pos.z }, this.goal) : null)
    this.planT = 2.2 + Math.random()
    if (!r) { if (!this.pts) this.planT = 1; return }
    const p = roads.routePoints(r, 5)
    if (p.length < 2) { this.pts = null; this.arrived = true; return }
    let s = 0
    p[0].s = 0
    for (let i = 1; i < p.length; i++) { s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); p[i].s = s }
    // how sharply the way bends at each point
    for (let i = 1; i < p.length - 1; i++) {
      const t = Math.abs(wrap(Math.atan2(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z) - Math.atan2(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)))
      p[i].c = t / Math.max(2, (p[i + 1].s - p[i - 1].s) / 2)
    }
    this.pts = p
    this.end = s
    this.i = 0
    this.s = 0
    this._project(p.length)
  }

  // where we are along the plan
  _project(reach = 8) {
    const p = this.pts, v = this.v
    let best = 1e9
    const i0 = Math.max(1, this.i - 1), i1 = Math.min(p.length - 1, this.i + reach)
    let at = this.i
    for (let i = i0; i <= i1; i++) {
      const ax = p[i - 1].x, az = p[i - 1].z, bx = p[i].x - ax, bz = p[i].z - az, l2 = bx * bx + bz * bz || 1
      const t = clamp(((v.pos.x - ax) * bx + (v.pos.z - az) * bz) / l2, 0, 1), dx = v.pos.x - ax - bx * t, dz = v.pos.z - az - bz * t, d = dx * dx + dz * dz
      if (d < best) { best = d; at = i; this.s = p[i - 1].s + (p[i].s - p[i - 1].s) * t }
    }
    this.i = at
    this.off = Math.sqrt(best)
  }

  _at(s, out) {
    const p = this.pts
    let i = Math.max(1, this.i)
    while (i < p.length - 1 && p[i].s < s) i++
    while (i > 1 && p[i - 1].s > s) i--
    const a = p[i - 1], b = p[i], d = b.s - a.s || 1, t = clamp((s - a.s) / d, 0, 1)
    out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t
    out.yaw = Math.atan2(b.x - a.x, b.z - a.z); out.pitch = (b.y - a.y) / d
    return out
  }

  _bendSpeed(side) {
    const p = this.pts
    let vm = this.calm ? 11 : this.top
    for (let i = this.i; i < p.length; i++) {
      const d = p[i].s - this.s
      if (d > 60) break
      const c = p[i].c || 0
      if (c > 0.004) vm = Math.min(vm, Math.sqrt(side / c + 2 * 6.5 * Math.max(0, d - 2)))
    }
    return Math.max(3.5, vm)
  }

  update(dt) {
    const g = this.game, v = this.v
    if (v.wrecked || v.sunk) return
    // a position that is not a number spreads to every car it is compared with: back to the last good one
    const ok = this.ok
    if (Number.isFinite(v.pos.x + v.pos.y + v.pos.z + v.speed + v.yaw + v.vel.x + v.vel.z)) { ok.x = v.pos.x; ok.y = v.pos.y; ok.z = v.pos.z; ok.yaw = v.yaw }
    else { v.pos.set(ok.x, ok.y, ok.z); v.yaw = ok.yaw; v.yawRate = 0; v.speed = 0; v.vel.set(0, 0, 0); v.quat.setFromAxisAngle(v.pos.clone().set(0, 1, 0), v.yaw) }
    if ((this.nearT -= dt) <= 0) {
      this.nearT = 0.3
      let d = 1e9
      for (const p of g.playerList()) d = Math.min(d, Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z))
      this.dist = d
      const here = d < (this.far ? NEAR : FAR) && g.world.ready(v.pos.x, v.pos.z, 20)
      if (here === this.far) {
        this.far = !here
        if (here) { v.rail = false; v.onWorld = true; v.vel.set(Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed); v.grounded = true }
        else { v.rail = true; this.pts = null; this.planT = 0 }
      }
      // a bump from another car takes any car off its rails
      if (!v.rail && this.far) this.far = false
    }
    if (this.mode === 'route' && (this.planT -= dt) <= 0) this._plan()
    if (this.far) this._rails(dt)
    this.speed = v.speed
    this.state = this.mode === 'halt' && Math.abs(v.speed) < 1 ? 'out' : 'drive'
    if (this.siren && !this.far && (this.wayT -= dt) <= 0) { this.wayT = 0.5; this._makeWay() }
  }

  _rails(dt) {
    const v = this.v, p = this.pts
    v.rail = true
    let want = 0
    if (this.mode === 'route' && p) { want = Math.min(this.calm ? 11 : Math.min(30, this.top), this._bendSpeed(14)); const left = this.end - this.s; want = Math.min(want, left * 0.8); if (left < 3) { this.arrived = true; want = 0 } }
    v.speed += clamp(want - v.speed, -9 * dt, 6 * dt)
    if (!p || v.speed <= 0.01) { v.speed = Math.max(0, v.speed); v.vel.set(0, 0, 0); return }
    this.s = Math.min(this.end, this.s + v.speed * dt)
    while (this.i < p.length - 1 && p[this.i].s < this.s) this.i++
    const a = this._at(Math.max(0, this.s), _o)
    v.pos.set(a.x, a.y, a.z)
    v.yaw += wrap(a.yaw - v.yaw) * Math.min(1, dt * 6)
    v.quat.setFromEuler(_e.set(-Math.atan(a.pitch), v.yaw, 0))
    v.vel.set(Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed)
    v.spin += v.speed / (v.def.wheelRadius || 0.4) * dt
    v.brake = false
  }

  // called by Vehicles while the car runs on its tyres
  control(v, dt) {
    const c = this.ctl
    c.throttle = 0; c.steer = 0; c.handbrake = false
    if (this.mode === 'halt' || (this.mode === 'route' && !this.pts)) {
      if (v.speed > 1) c.throttle = -1; else if (v.speed < -1) c.throttle = 0.7; else c.handbrake = true
      this.jam = 0
      return c
    }
    const sp = v.speed
    let tx, tz, want
    if (this.mode === 'route') {
      this._project()
      const left = this.end - this.s, look = clamp(5 + sp * 0.5, 6, 18)
      const a = this._at(Math.min(this.end, this.s + look), _o)
      tx = a.x; tz = a.z
      want = Math.min(this._bendSpeed(8 * v.def.grip * (1 - 0.3 * (this.game.weather?.wetness ?? 0)) + 1.5), Math.sqrt(Math.max(0, left - 1) * 11))
      if (left < 5 || (left < 12 && this.stopped)) { this.arrived = true; want = 0 }
      if (this.off > 25) this.planT = 0
    } else {
      const a = this.aim
      tx = a.x; tz = a.z
      want = Math.min(this.top * 1.15, a.speed)
      if (a.brake && Math.hypot(tx - v.pos.x, tz - v.pos.z) < Math.max(4, sp * 0.7)) { c.handbrake = true; c.steer = 0.8; return c }
    }
    if ((this.lookT -= dt) <= 0) { this.lookT = 0.12; this._dodge(tx, tz) }
    if (this.shift) { const d = Math.hypot(tx - v.pos.x, tz - v.pos.z) || 1; const nx = (tz - v.pos.z) / d, nz = -(tx - v.pos.x) / d; tx += nx * this.shift; tz += nz * this.shift }
    if (this.slow) want = Math.min(want, this.slow)
    const err = wrap(Math.atan2(tx - v.pos.x, tz - v.pos.z) - v.yaw)
    if (this.revT > 0) {
      this.revT -= dt
      c.throttle = sp > 2 ? -1 : -0.85
      c.steer = this.revS
      return c
    }
    if (Math.abs(err) > 2 && Math.abs(sp) < 7) { this.revT = 1.1; this.revS = clamp(-err * 2, -1, 1); return c }
    if (Math.abs(err) > 0.9) want = Math.min(want, 7.5)
    c.steer = clamp(err / steerLock(v.def, sp) * 1.15, -1, 1)
    c.throttle = clamp((want - sp) * 0.45, -1, 1)
    if (sp > want + 9) c.throttle = -1
    // going nowhere: back off and try another line
    if (want > 3 && Math.abs(sp) < 0.8) this.jam += dt; else if (Math.abs(sp) > 4) { this.jam = 0; this.jams = Math.max(0, this.jams - dt * 0.15) }
    if (this.jam > 1.1) { this.jam = 0; this.jams++; this.revT = 1 + Math.random() * 0.6; this.revS = clamp(-err * 3, -1, 1) || (Math.random() < 0.5 ? 1 : -1); this.planT = 0 }
    return c
  }

  // steer round what stands in the way
  _dodge(tx, tz) {
    const v = this.v, g = this.game, l = Math.hypot(tx - v.pos.x, tz - v.pos.z) || 1, fx = (tx - v.pos.x) / l, fz = (tz - v.pos.z) / l
    const reach = 7 + Math.max(0, v.speed) * 0.95, half = v.def.width / 2
    this.slow = 0
    const things = this._things || (this._things = [])
    things.length = 0
    for (const o of g.vehicles.list) {
      if (o === v || o === this.prey) continue
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, f = dx * fx + dz * fz
      if (f < -1 || f > reach + 4 || Math.abs(o.pos.y - v.pos.y) > 3) continue
      if (o.vel.x * fx + o.vel.z * fz > v.speed + 1) continue
      const a = o.yaw - Math.atan2(fx, fz), w = Math.abs(Math.sin(a)) * o.halfLen + Math.abs(Math.cos(a)) * o.def.width / 2
      things.push(dx * fz - dz * fx, w + half + 0.35, f)
    }
    for (const n of g.npcs.list) {
      if (n.vehicle || !n.alive) continue
      const dx = n.pos.x - v.pos.x, dz = n.pos.z - v.pos.z, f = dx * fx + dz * fz
      if (f < 0 || f > reach || Math.abs(n.pos.y - v.pos.y) > 3) continue
      things.push(dx * fz - dz * fx, half + 0.6, f)
    }
    if (!things.length) { this.shift = 0; return }
    const y = this.mode === 'direct' ? 4.6 : 6.2
    let best = 0, bc = 1e9
    for (const o of [0, 2.6, -2.6, y, -y]) {
      let cost = Math.abs(o) * 0.6 + Math.abs(o - this.shift) * 0.35
      for (let i = 0; i < things.length; i += 3) if (Math.abs(things[i] - o) < things[i + 1]) cost += 40 / (4 + Math.max(0, things[i + 2])) + 4
      if (o && !g.nav.isOpen(tx + fz * o, tz - fx * o, MASK.land, 0.9)) cost += 8
      if (cost < bc) { bc = cost; best = o }
    }
    this.shift = best
    if (bc > 9) this.slow = Math.max(4, v.speed * 0.6)
  }

  // traffic ahead pulls over for the siren
  _makeWay() {
    const v = this.v, T = this.game.traffic, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
    if (!T?.agents) return
    for (const a of T.agents) {
      if (a.state !== 'drive' || a.pass || a.lane.turn || a.lane.right >= 0) continue
      const dx = a.v.pos.x - v.pos.x, dz = a.v.pos.z - v.pos.z, f = dx * fx + dz * fz
      if (f < 4 || f > 45 || Math.abs(dx * fz - dz * fx) > 9) continue
      a.offT = 1.1
      a.pass = 14
    }
  }
}
