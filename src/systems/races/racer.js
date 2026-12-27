// Opponents. A car racer is a service driver with a race to win: it knows the whole course beforehand, brakes late,
// keeps its own line on the road and lets a trailing player come back a little. A boat racer steers for its next mark.
import * as THREE from 'three'
import { RoadDriver, wrap } from '../police/driver.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _o = {}

export class Racer extends RoadDriver {
  // way: runway(track), s0: where on it the car stands, side: metres left of the lane, skill: about 0.85 to 1.1
  constructor(game, v, way, s0, side, skill, top) {
    super(game, v, top * skill)
    this.way = way; this.side = side; this.skill = skill; this.pace = this.top
    this.mode = 'route'; this.held = true
    this.pts = way.pts; this.end = way.end; this.s = s0
    this.i = Math.max(1, way.pts.findIndex(p => p.s >= s0))
    this.done = false
    this.stuckT = 0
  }

  get run() { return this.s - this.way.zero }

  // the course never changes: only find the place on it again
  _plan() { this.planT = 1e9; this.pts = this.way.pts; this.end = this.way.end; this._project(12) }

  _at(s, out) {
    super._at(s, out)
    out.x += Math.cos(out.yaw) * this.side; out.z -= Math.sin(out.yaw) * this.side
    return out
  }

  _bendSpeed(side) {
    const p = this.pts, hold = side * 1.2 * this.skill
    let vm = this.done ? 12 : this.pace
    for (let i = this.i; i < p.length; i++) {
      const d = p[i].s - this.s
      if (d > 120) break
      const c = p[i].c || 0
      if (c > 0.006) vm = Math.min(vm, Math.sqrt(hold / c + 15 * Math.max(0, d - 4)))
    }
    return Math.max(6, vm)
  }

  _rails(dt) {
    const v = this.v, p = this.pts
    v.rail = true
    const want = this.held || !p ? 0 : Math.min(this.pace * 0.78, this._bendSpeed(7), Math.max(0, (this.end - this.s) * 0.8))
    v.speed += clamp(want - v.speed, -8 * dt, 4 * dt)      // no better than those on wheels, who have traffic to pass
    if (!p || v.speed <= 0.01) { v.speed = Math.max(0, v.speed); v.vel.set(0, 0, 0); return }
    this.s = Math.min(this.end, this.s + v.speed * dt)
    while (this.i < p.length - 1 && p[this.i].s < this.s) this.i++
    const a = this._at(this.s, _o)
    v.pos.set(a.x, a.y, a.z)
    v.yaw += wrap(a.yaw - v.yaw) * Math.min(1, dt * 8)
    v.quat.setFromEuler(_e.set(-Math.atan(a.pitch), v.yaw, 0))
    v.vel.set(Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed)
    v.spin += v.speed / (v.def.wheelRadius || 0.4) * dt
    v.brake = false
  }

  // lead: metres the best player has done
  race(dt, lead) {
    this.pace = this.top * (1 - clamp((this.run - lead) / 420, -0.1, 0.16))
    this.update(dt)
    if (this.far || this.held) { this.stuckT = 0; return }
    // hopelessly stuck: back on the course a little further on, at once when nobody looks
    this.stuckT = Math.abs(this.v.speed) < 2.5 ? this.stuckT + dt : Math.max(0, this.stuckT - dt * 2)
    const v = this.v, T = this.game.traffic
    if ((this.stuckT > 4 && !T?.seen(v.pos.x, v.pos.y + 1, v.pos.z)) || this.stuckT > 9 || this.off > 40) this.reset()
  }

  reset() {
    const v = this.v
    this.stuckT = 0; this.jams = 0; this.jam = 0; this.revT = 0; this.off = 0
    this.s = Math.min(this.end - 2, this.s + 14)
    while (this.i < this.pts.length - 1 && this.pts[this.i].s < this.s) this.i++
    const a = this._at(this.s, _o)
    v.place(a.x, a.y + 0.2, a.z, a.yaw)
    v.settled = true; v.yawRate = 0
    v.vel.set(Math.sin(a.yaw) * 8, 0, Math.cos(a.yaw) * 8); v.speed = 8
  }

  control(v, dt) {
    if (this.held) { const c = this.ctl; c.throttle = 0; c.steer = 0; c.handbrake = true; return c }
    return super.control(v, dt)
  }
}

export class BoatRacer extends Racer {
  constructor(...a) { super(...a); this.far = false; this.v.rail = false }

  update() {
    const v = this.v
    if (v.wrecked || v.sunk) return
    this._project(10)
    this.speed = v.speed
  }
  control(v) {
    const c = this.ctl
    c.handbrake = false
    if (this.held) { c.throttle = 0; c.steer = 0; return c }
    const sp = Math.max(0, v.speed), a = this._at(Math.min(this.end, this.s + 16 + sp * 1.1), _o)
    let err = wrap(Math.atan2(a.x - v.pos.x, a.z - v.pos.z) - v.yaw)
    // keep clear of the boat in front
    for (const o of this.game.vehicles.list) {
      if (o === v || o.kind !== 'boat') continue
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, f = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw), l = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)
      if (f > 0 && f < 14 + sp && Math.abs(l) < 6 && o.speed < sp + 1) err += l > 0 ? -0.25 : 0.25
    }
    c.steer = clamp(err * 1.8, -1, 1)
    c.throttle = this.done ? 0.2 : sp > this.pace ? 0.1 : Math.abs(err) > 0.9 ? 0.45 : 1
    return c
  }
}
