// Between a vehicle of the game and its body in the physics. `v.pos`, `v.quat`, `v.vel`, `v.yaw` and `v.yawRate` are what
// everybody reads and may write; whatever somebody wrote since the last frame is given to the body before it moves.
//   full   a real body on its wheels            own    boats and what flies: forces of their own, contacts of the solver
//   rail   led along the road graph, pushes but is not pushed until something touches it
//   echo   worked out on another machine        sleep  stands still, solid             off  too far away to matter
import * as THREE from 'three'
import { Car } from '../../physics/car.js'
import { Body } from '../../physics/body.js'
import { specOf } from '../../physics/specs.js'

const NEAR = 95, _hit = {}, _s = {}, _p = { x: 0, y: 0, z: 0 }, _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
const OWN = { boat: 1, heli: 1, plane: 1 }
const MAT = { bike: 'metal', boat: 'plastic' }

export class Motion {
  constructor(v) {
    this.v = v; this.game = v.game; this.mode = 'off'
    const d = v.def, wheels = !OWN[v.kind]
    this.car = wheels ? new Car(specOf(d), MAT[v.kind] || 'sheet') : null
    if (this.car) { this.rb = this.car.body; this.cy = this.car.spec.com; this.cz = this.car.spec.comZ; this.car.solver = v.game.physics.solver } else {
      // a row of balls along the keel or the skids
      const r = d.radius, h = (v.kind === 'boat' ? d.waterline * 0.7 : 0.75) + r, balls = [], bars = []
      this.cy = Math.max(h, d.height * 0.4); this.cz = 0
      d.balls.forEach((z, i) => { balls.push(0, h - this.cy, z, r); if (i) bars.push(i - 1, i) })
      this.rb = new Body({ h: [d.bodyWidth / 2, d.height * 0.42, v.kind === 'heli' ? 2.4 : v.kind === 'plane' ? d.length * 0.45 : d.length / 2], off: [0, d.height * 0.5 - this.cy, 0], mass: d.mass, mat: MAT[v.kind] || 'sheet', friction: 0.3, bounce: 0.15, hull: { balls, bars } })
    }
    this.rb.car = v
    this.im = this.rb.im
    this.rest = new Float64Array(6)
    this.o = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, yaw: 0 }
    this.good = null; this.lost = 0
  }

  // the body goes to where the vehicle is said to be
  _pose() {
    const v = this.v, b = this.rb, q = v.quat, y = this.cy, z = this.cz
    b.qx = q.x; b.qy = q.y; b.qz = q.z; b.qw = q.w
    b.x = v.pos.x + 2 * (q.x * q.y - q.w * q.z) * y + 2 * (q.x * q.z + q.w * q.y) * z
    b.y = v.pos.y + (1 - 2 * (q.x * q.x + q.z * q.z)) * y + 2 * (q.y * q.z - q.w * q.x) * z
    b.z = v.pos.z + 2 * (q.y * q.z + q.w * q.x) * y + (1 - 2 * (q.x * q.x + q.y * q.y)) * z
    b.turn()
  }
  _write() { const v = this.v, o = this.o; o.x = v.pos.x; o.y = v.pos.y; o.z = v.pos.z; o.qx = v.quat.x; o.qy = v.quat.y; o.qz = v.quat.z; o.qw = v.quat.w; o.vx = v.vel.x; o.vy = v.vel.y; o.vz = v.vel.z; o.yaw = v.yaw }

  // stand on level ground at a place
  put(x, y, z, yaw) {
    const v = this.v, b = this.rb
    v.pos.set(x, y, z); v.yaw = yaw; v.quat.setFromAxisAngle(UP, yaw); v.vel.set(0, 0, 0)
    if (Number.isFinite(x + y + z + yaw)) this.good = { x, y, z, yaw }
    if (this.car) this.car.put(x, y, z, yaw); else { b.V.fill(0); this._pose(); b.keep() }
    this._write()
  }

  set(mode) {
    if (mode === this.mode) return
    const b = this.rb, v = this.v, was = this.mode, P = this.game.physics
    this.mode = mode
    b.fixed = mode === 'rail'; b.im = b.fixed ? 0 : this.im
    b.echo = mode === 'echo' ? this.rest : null
    b.asleep = mode === 'sleep' || mode === 'off'
    if (b.asleep) { b.V.fill(0); this._pose(); b.keep(); P.release(b); return }
    if (mode === 'full' || mode === 'own') {
      if (was !== 'full' && was !== 'own') { const w = b.V[4]; this._pose(); b.keep(); b.V[0] = v.vel.x; b.V[1] = v.vel.y; b.V[2] = v.vel.z; b.V[3] = b.V[5] = 0; b.V[4] = was === 'rail' ? w : 0 }
      if (this.car && was !== 'full') this.car.join(v.speed)
      b.awakeT = 0
      this._write()
    } else { this._pose(); b.keep() }
  }

  // before the steps: what others changed, and what this vehicle is for the physics now. Returns its mode
  before(dt, mine, near) {
    const v = this.v, b = this.rb, o = this.o
    let mode = !mine ? 'echo' : v.rail ? 'rail' : this.car ? (v.active && v.onWorld ? 'full' : 'sleep') : v.active || v.driver ? 'own' : 'sleep'
    if (!near && mode !== 'full' && mode !== 'own') mode = 'off'
    this.set(mode)
    if (mode === 'off') return mode
    if (mode === 'sleep') { if (v.pos.x !== o.x || v.pos.y !== o.y || v.pos.z !== o.z || v.quat.y !== o.qy || v.quat.x !== o.qx) { this._pose(); b.keep(); this._write() } return mode }
    if (mode === 'rail' || mode === 'echo') {
      const V = mode === 'echo' ? this.rest : b.V, n = v.net, w = b.V[4]
      this._pose(); b.keep()
      V[0] = v.vel.x; V[1] = v.vel.y; V[2] = v.vel.z
      if (mode === 'echo') { V[3] = n?.w.x || 0; V[4] = n?.w.y || 0; V[5] = n?.w.z || 0; b.V.set(V) } else { V[3] = V[5] = 0; V[4] = w }
      return mode
    }
    b.V[0] += v.vel.x - o.vx; b.V[1] += v.vel.y - o.vy; b.V[2] += v.vel.z - o.vz
    const dx = v.pos.x - o.x, dy = v.pos.y - o.y, dz = v.pos.z - o.z
    if (dx || dy || dz) { b.x += dx; b.y += dy; b.z += dz; b.ox += dx; b.oy += dy; b.oz += dz; if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.02) b.still = 0 }
    const turn = v.yaw - o.yaw, q = v.quat
    if (mode === 'own') { b.qx = q.x; b.qy = q.y; b.qz = q.z; b.qw = q.w; b.V[3] = b.V[5] = 0 } else if (q.x !== o.qx || q.y !== o.qy || q.z !== o.qz || q.w !== o.qw) { this._pose(); b.keep() } else if (Math.abs(turn) > 1e-9) {
      _r.setFromAxisAngle(UP, turn).multiply(_q.set(b.qx, b.qy, b.qz, b.qw)); b.qx = _r.x; b.qy = _r.y; b.qz = _r.z; b.qw = _r.w
      _r.setFromAxisAngle(UP, turn).multiply(_q.set(b.oqx, b.oqy, b.oqz, b.oqw)); b.oqx = _r.x; b.oqy = _r.y; b.oqz = _r.z; b.oqw = _r.w
    }
    b.turn()
    return mode
  }

  // after the steps: what the game sees
  after(alpha, dt) {
    if (this.mode !== 'full' && this.mode !== 'own') return
    const v = this.v, b = this.rb, V = b.V, c = this.car, s = b.show(alpha, _s)
    if (!Number.isFinite(s.x + s.y + s.z + s.qx + s.qw + V[0] + V[3])) { this._recover(); return }
    if (!c) {
      // forces of its own: place and speed come from the solver, how it lies in the water or the air does not
      const x = s.x - (b.R[1] * this.cy), y = s.y - b.R[4] * this.cy, z = s.z - b.R[7] * this.cy
      v.pos.set(x, y, z); v.vel.set(V[0], V[1], V[2])
      this._write()
      return
    }
    c.foot(s, _p)
    v.pos.set(_p.x, _p.y, _p.z); v.quat.set(s.qx, s.qy, s.qz, s.qw); v.vel.set(V[0], V[1], V[2])
    const fx = 2 * (s.qx * s.qz + s.qw * s.qy), fz = 1 - 2 * (s.qx * s.qx + s.qy * s.qy)
    if (fx * fx + fz * fz > 0.01) v.yaw = Math.atan2(fx, fz)
    v.speed = c.speed; v.grounded = c.on >= 2 || c.spec.n === 2 && c.on > 0
    v.slip = c.on ? Math.min(Math.abs(c.side), 30) + c.burn * 6 : 0
    v.burn = c.burn; v.steer = c.steer; v.brake = c.brake; v.throttle = c.throttle; v.gear = c.gear; v.rpm = c.rpm; v.load = c.load; v.shift = Math.max(0, c.shift); v.lean = c.lean
    v.acc.ax = c.ax; v.acc.ay = c.ay
    const n = c.wheels.length, f = c.wheels[0].spin, r = c.wheels[n - 1].spin
    v.spin += f * dt; v.spinR += r * dt
    for (const w of c.wheels) if (w.contact) { v.surf = w.surf; break }
    this._write()
    this.below = this._under() ? (this.below || 0) + dt : 0
    if (this.below > 0.35) { this.below = 0; this._recover(); return }
    if (v.pos.y > -40) { if ((this.lost -= dt) <= 0) { this.lost = 1; const g = this.good ||= { x: 0, y: 0, z: 0, yaw: 0 }; if (c.on >= 3) { g.x = v.pos.x; g.y = v.pos.y; g.z = v.pos.z; g.yaw = v.yaw } } } else this._recover()
  }

  // No wheel on anything, below a street it stood on or beside a moment ago, with that street over its head: it went through. (Off a quay or
  // a bridge there is nothing overhead, or it soon stands on something.)
  _under() {
    const v = this.v, g = this.good
    if (!g || v.pos.y > g.y - 1.7 || this.car.on || (v.pos.x - g.x) ** 2 + (v.pos.z - g.z) ** 2 > 1600) return false
    const h = this.game.world.ground(v.pos.x, v.pos.z, g.y + 0.9, 1.8, _hit)
    return !!h && v.pos.y < h.y - 1.2
  }

  // fell out of the world, or its numbers broke: back to where it last stood
  _recover() { const g = this.good, v = this.v; console.warn('[physics] put back', v.id, v.carId, v.pos.y < -40 || v.pos.y < (g?.y ?? 0) - 1.7 ? 'fell' : 'numbers'); if (g) this.put(g.x, g.y + 0.3, g.z, g.yaw) }

  // revs and gear of a car that is not worked out here, for its sound
  guess(dt) {
    const v = this.v, c = this.car
    if (!c) return
    const s = c.spec, sp = Math.abs(v.speed)
    let g = 1
    while (g < s.gears && sp > s.top[g - 1] * (0.62 + 0.3 * (v.throttle || 0.2))) g++
    v.gear = v.speed < -0.5 ? -1 : g
    v.rpm = v.driver || v.ai || v.aiCar ? Math.max(s.idle, s.red * Math.min(1, sp / s.top[v.gear < 0 ? 0 : g - 1])) : 0
    v.shift = 0; v.load = v.throttle || 0
    for (const w of c.wheels) { w.contact = true; w.load = s.load[w.i]; w.travel = 0; w.spin = v.speed / s.r; w.slipLong = 0; w.slipLat = v.slip || 0; w.surf = v.surf }
  }

  dispose() { const P = this.game.physics; P.release(this.rb); P.solver.drop(this.rb); const i = P.sleepers.indexOf(this.rb); if (i >= 0) P.sleepers.splice(i, 1); this.rb.asleep = true }
}
export { NEAR }
