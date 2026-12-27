// Drives a service vehicle: along the road graph out of sight (cheap, on rails), with real tyres near players.
// Used by police cars, vans, trucks, ambulances and fire engines. `v.ai` points here, so traffic treats the car as one
// of its own kind: the fields under "what traffic looks at" are read by src/systems/traffic/Agent.js.
import * as THREE from 'three'
import { steerFor, steerLock } from '../../physics/car.js'
import { specOf } from '../../physics/specs.js'
import { MASK } from '../../world/Nav.js'

const NEAR = 105, FAR = 135
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _o = {}, _p = {}
const LINES = [0, 2.7, -2.7, 5.2, -5.2]   // metres left of the way a car on rails may take round others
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
    this.rx = 0; this.rxT = 0; this.seeT = Math.random() * 0.12; this.lead = 1e9; this.ghost = 0   // on rails: metres left of the way, wanted, next look, speed the others allow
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
    if (this.far) { const a = this._at(this.s, _o); this.rx = clamp((v.pos.x - a.x) * Math.cos(a.yaw) - (v.pos.z - a.z) * Math.sin(a.yaw), -6, 6) }
  }

  // on rails: round the cars ahead, or behind them when there is no way past
  _others(dt) {
    if ((this.seeT -= dt) > 0) return
    this.seeT = 0.12
    const g = this.game, v = this.v, r = v.radius, nose = v.halfLen - r, sp = Math.max(v.speed, 4), reach = Math.min(64, 12 + v.speed * 1.3 + v.speed * v.speed / 15)
    const near = this._near || (this._near = [])
    near.length = 0
    for (const o of g.vehicles.list) if (o !== v && o !== this.prey && Math.abs(o.pos.y - v.pos.y) < 4 && (o.pos.x - v.pos.x) ** 2 + (o.pos.z - v.pos.z) ** 2 < (reach + 20) ** 2) near.push(o)
    this.lead = 1e9; this.who = null
    if (!near.length) { this.rxT = 0; return }
    let best = -1e9
    for (const line of LINES) {
      let gap = reach, who = null, along = 0
      for (let d = nose; d < reach && !who; d += 1.6) {
        if (this.s + d > this.end) break
        const a = this._at(this.s + d, _o), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), x = this.rx + (line - this.rx) * Math.min(1, d / (6 + sp * 0.8)), px = a.x + fz * x, pz = a.z - fx * x, t = Math.min(1.6, (d - nose) / sp)
        for (const o of near) {
          const ox = o.pos.x + o.vel.x * t - px, oz = o.pos.z + o.vel.z * t - pz, need = r + o.radius + 0.25
          if (ox * ox + oz * oz > (o.halfLen + need) ** 2) continue
          const sx = Math.sin(o.yaw), sz = Math.cos(o.yaw)
          for (const b of o.def.balls) if ((ox + sx * b) ** 2 + (oz + sz * b) ** 2 < need * need) { who = o; break }
          if (who) { gap = d - nose; along = who.vel.x * fx + who.vel.z * fz; break }
        }
        if (line && d > 8 && d < 30 && !g.nav.isOpen(px, pz, MASK.land, 0.9)) gap = Math.min(gap, d - nose), who = who || v
      }
      const score = gap - Math.abs(line) * 1.5 - Math.abs(line - this.rxT) * 1.2
      if (score > best) { best = score; this.rxT = line; this.who = who === v ? null : who; this.lead = who ? Math.sqrt(Math.max(0, along) ** 2 + (v.def.heavy ? 8 : 11) * Math.max(0, gap - 3.5)) : 1e9 }
    }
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
        if (here) { this.shift = this.ease = this.rx; v.rail = false; v.onWorld = true; v.vel.set(Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed); v.grounded = true }
        else { v.rail = true; this.pts = null; this.planT = 0 }
      }
      // a bump from another car takes any car off its rails
      if (!v.rail && this.far) this.far = false
    }
    if (this.mode === 'route' && (this.planT -= dt) <= 0) this._plan()
    if (this.far) this._rails(dt)
    this.speed = v.speed
    this.state = this.mode === 'halt' && Math.abs(v.speed) < 1 ? 'out' : 'drive'
    if (this.siren && (this.wayT -= dt) <= 0) { this.wayT = 0.5; this._makeWay() }
  }

  _rails(dt) {
    const g = this.game, v = this.v, p = this.pts
    v.rail = true
    let want = 0
    if (this.mode === 'route' && p) { want = Math.min(this.calm ? 11 : Math.min(30, this.top), this._bendSpeed(14)); const left = this.end - this.s; want = Math.min(want, left * 0.8); if (left < 3) { this.arrived = true; want = 0 } }
    if (p && want > 0) {
      this._others(dt)
      if (this.ghost > 0) this.ghost -= dt
      else want = Math.min(want, this.lead)
      // held up for good: another way, and in the end straight on, as long as nobody sees it
      if (v.speed < 0.6 && this.lead < 1) { if ((this.jam += dt) > 5) { this.jam = 0; this.jams++; this.planT = 0; if (this.jams > 2 && !g.traffic?.seen(v.pos.x, v.pos.y + 1, v.pos.z)) this.ghost = 3 } }
      else if (v.speed > 4) { this.jam = 0; this.jams = Math.max(0, this.jams - dt * 0.15) }
    }
    v.speed += clamp(want - v.speed, (this.lead < v.speed ? -14 : -9) * dt, 6 * dt)
    if (!p || v.speed <= 0.01) { v.speed = Math.max(0, v.speed); v.vel.set(0, 0, 0); return }
    this.s = Math.min(this.end, this.s + v.speed * dt)
    while (this.i < p.length - 1 && p[this.i].s < this.s) this.i++
    const a = this._at(Math.max(0, this.s), _o)
    const step = clamp((this.rxT - this.rx) * 1.6, -0.32 * v.speed, 0.32 * v.speed)
    this.rx += step * dt
    v.pos.set(a.x + Math.cos(a.yaw) * this.rx, a.y, a.z - Math.sin(a.yaw) * this.rx)
    v.yaw += wrap(a.yaw + Math.atan2(step, Math.max(3, v.speed)) - v.yaw) * Math.min(1, dt * 6)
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
      const left = this.end - this.s, quick = clamp((sp - 9) / 8, 0, 1), bike = v.kind === 'bike' && !v.def.quad, look = bike ? clamp(3.5 + sp * 0.6, 4.5, 26) : clamp(5 + sp * 0.5, 6, 18) * quick + (3 + Math.max(0, sp) * 0.42 + v.def.wheelBase * 0.25) * (1 - quick)
      const a = this._at(Math.min(this.end, this.s + look), _o)
      tx = a.x; tz = a.z
      want = Math.min(this._bendSpeed(specOf(v.def).mu * (bike ? 5 : 7) * (1 - 0.3 * (this.game.weather?.wetness ?? 0))), Math.sqrt(Math.max(0, left - 1) * 11))
      if (left < 5 || (left < 12 && this.stopped)) { this.arrived = true; want = 0 }
      if (this.off > 25) this.planT = 0
    } else {
      const a = this.aim
      tx = a.x; tz = a.z
      want = Math.min(this.top * 1.15, a.speed)
      if (a.brake && Math.hypot(tx - v.pos.x, tz - v.pos.z) < Math.max(4, sp * 0.7)) { c.handbrake = true; c.steer = 0.8; return c }
    }
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.12
      if (this.mode === 'route') {
        // along the road itself, bends and oncoming cars included; people in the way are only braked for
        const a = this._at(this.s, _p)
        this.rx = (v.pos.x - a.x) * Math.cos(a.yaw) - (v.pos.z - a.z) * Math.sin(a.yaw); this.seeT = 0
        this._others(0)
        this.shift = this.rxT; this.slow = this.lead < 1e8 ? Math.max(1.5, this.lead) : 0
        this._people(tx, tz)
      } else this._dodge(tx, tz)
    }
    // over to the other line as fast as a car can change lanes, not at once
    const room = (1.8 + Math.max(0, sp) * 0.16) * dt
    this.ease = (this.ease || 0) + clamp(this.shift - (this.ease || 0), -room, room)
    if (this.ease && this.mode === 'route') { const a = this._at(Math.min(this.end, this.s + 6 + sp * 0.5), _p); tx += Math.cos(a.yaw) * this.ease; tz -= Math.sin(a.yaw) * this.ease } else if (this.ease) { const d = Math.hypot(tx - v.pos.x, tz - v.pos.z) || 1; const nx = (tz - v.pos.z) / d, nz = -(tx - v.pos.x) / d; tx += nx * this.ease; tz += nz * this.ease }
    if (this.slow) want = Math.min(want, this.slow)
    const err = wrap(Math.atan2(tx - v.pos.x, tz - v.pos.z) - v.yaw)
    if (this.revT > 0) {
      this.revT -= dt
      c.throttle = sp > 2 ? -1 : -0.85
      c.steer = this.revS
      return c
    }
    // beside us and nearer than we can turn: a little back with the wheel the other way, not round it for ever
    if (this.mode === 'direct' && Math.abs(err) > 0.85 && Math.abs(sp) < 6 && Math.hypot(tx - v.pos.x, tz - v.pos.z) < 2.2 * v.def.wheelBase / Math.tan(steerLock(v.def, 3)) + 1) { this.revT = 1.3; this.revS = err > 0 ? -1 : 1; return c }
    if (Math.abs(err) > 2 && Math.abs(sp) < 7) { this.revT = 1.1; this.revS = clamp(-err * 2, -1, 1); return c }
    if (Math.abs(err) > 0.9) want = Math.min(want, 7.5)
    // the arc that takes the rear axle to that point
    const wb = v.def.wheelBase, rx = tx - v.pos.x + Math.sin(v.yaw) * wb / 2, rz = tz - v.pos.z + Math.cos(v.yaw) * wb / 2, bend = wrap(Math.atan2(rx, rz) - v.yaw)
    if (v.kind === 'bike' && !v.def.quad) c.steer = steerFor(v.def, sp, 2 * Math.sin(clamp(bend, -1.4, 1.4)) / Math.max(2, Math.hypot(rx, rz)))
    else {
      const lock = steerLock(v.def, sp), fast = clamp((sp - 9) / 8, 0, 1)      // at speed the tyres need more than the arc says
      c.steer = clamp((Math.atan2(2 * wb * Math.sin(clamp(bend, -1.4, 1.4)), Math.hypot(rx, rz)) * 1.05 * (1 - fast) + err * 1.15 * fast) / lock, -1, 1)
    }
    c.throttle = want < sp ? clamp((want - sp) * 0.8 + 0.3, -1, 0) : clamp((want - sp) * 0.45, 0, 1)
    if (sp > want + 9) c.throttle = -1
    // going nowhere: back off and try another line
    if (want > 3 && Math.abs(sp) < 0.8) this.jam += dt; else if (Math.abs(sp) > 4) { this.jam = 0; this.jams = Math.max(0, this.jams - dt * 0.15) }
    if (this.jam > 1.1) { this.jam = 0; this.jams++; this.revT = 1 + Math.random() * 0.6; this.revS = clamp(-err * 3, -1, 1) || (Math.random() < 0.5 ? 1 : -1); this.planT = 0 }
    return c
  }

  _people(tx, tz) {
    const v = this.v, l = Math.hypot(tx - v.pos.x, tz - v.pos.z) || 1, fx = (tx - v.pos.x) / l, fz = (tz - v.pos.z) / l, reach = 5 + Math.max(0, v.speed)
    for (const n of this.game.npcs.list) {
      if (n.vehicle || !n.alive) continue
      const dx = n.pos.x - v.pos.x, dz = n.pos.z - v.pos.z, f = dx * fx + dz * fz
      if (f < 0 || f > reach || Math.abs(n.pos.y - v.pos.y) > 3 || Math.abs(dx * fz - dz * fx) > v.def.width / 2 + 0.5) continue
      const can = Math.max(4, Math.sqrt(13 * Math.max(0, f - v.halfLen - 1)))
      if (!this.slow || can < this.slow) this.slow = can
    }
  }

  // steer round what stands in the way
  _dodge(tx, tz) {
    const v = this.v, g = this.game, l = Math.hypot(tx - v.pos.x, tz - v.pos.z) || 1, fx = (tx - v.pos.x) / l, fz = (tz - v.pos.z) / l
    const reach = 9 + Math.max(0, v.speed) * 1.5, half = v.def.width / 2
    this.slow = 0
    const things = this._things || (this._things = [])
    things.length = 0
    for (const o of g.vehicles.list) {
      if (o === v || o === this.prey) continue
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, f = dx * fx + dz * fz
      if (f < -1 || f > reach + 4 || Math.abs(o.pos.y - v.pos.y) > 3) continue
      if (o.vel.x * fx + o.vel.z * fz > v.speed + 1) continue
      const a = o.yaw - Math.atan2(fx, fz), w = Math.abs(Math.sin(a)) * o.halfLen + Math.abs(Math.cos(a)) * o.def.width / 2
      things.push(dx * fz - dz * fx, w + half + 0.35, f, o.vel.x * fx + o.vel.z * fz, o.halfLen)
    }
    for (const n of g.npcs.list) {
      if (n.vehicle || !n.alive) continue
      const dx = n.pos.x - v.pos.x, dz = n.pos.z - v.pos.z, f = dx * fx + dz * fz
      if (f < 0 || f > reach || Math.abs(n.pos.y - v.pos.y) > 3) continue
      things.push(dx * fz - dz * fx, half + 0.6, f, 0, 0.4)
    }
    if (!things.length) { this.shift = 0; return }
    const y = v.speed > 16 ? 3.4 : this.mode === 'direct' ? 4.6 : 6.2
    let best = 0, bc = 1e9
    for (const o of [0, 2.6, -2.6, y, -y]) {
      let cost = Math.abs(o) * 0.6 + Math.abs(o - this.shift) * 0.35
      for (let i = 0; i < things.length; i += 5) if (Math.abs(things[i] - o) < things[i + 1]) cost += (40 / (4 + Math.max(0, things[i + 2])) + 4) * (things[i + 3] > v.speed * 0.8 ? 0.4 : 1)
      if (o && !g.nav.isOpen(tx + fz * o, tz - fx * o, MASK.land, 0.9)) cost += 8
      if (cost < bc) { bc = cost; best = o }
    }
    this.shift = best
    // whatever stands or crawls in the line we are on, or in the one we want, is braked for in time
    let most = 1e9
    for (let i = 0; i < things.length; i += 5) {
      if (Math.abs(things[i] - best) >= things[i + 1] && Math.abs(things[i] - (this.ease || 0)) >= things[i + 1]) continue
      const gap = things[i + 2] - v.halfLen - things[i + 4] - 1.5 - (Math.abs(things[i] - best) >= things[i + 1] ? -v.speed * 0.35 : 0)
      most = Math.min(most, Math.max(0, things[i + 3]) + Math.sqrt(2 * 6.5 * Math.max(0, gap)))
    }
    if (most < 1e8) this.slow = Math.max(this.mode === 'direct' ? 5 : 1.5, most)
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
