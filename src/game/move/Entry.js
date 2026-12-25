// Getting in and out of vehicles: walk to the door, open, sit; climb out; bail out of a moving car.
import * as THREE from 'three'
import { SEAT } from '../../chars/Humanoid.js'
import { capsuleFree } from '../../world/Collision.js'
import { doorFor } from '../vehicles/kinds.js' // vehicles

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Vector3(), _d = new THREE.Vector3()
const _hit = {}
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const ease = (t) => t * t * (3 - 2 * t)
const OPEN = 0.24, SIT = 0.26, OUT = 0.42

export class Entry {
  constructor(local, mover) {
    this.local = local
    this.mover = mover
    this.game = local.game
    this.phase = null      // 'walk' | 'open' | 'sit' | 'out'
    this.car = null
  }

  get active() { return this.phase !== null }

  cancel() {
    if (!this.phase) return
    this.phase = null
    this.car = null
    this.local.body.vel.set(0, 0, 0)
    this.mover.go('ground')
  }

  // where to stand beside a seat, car space; side 1 = left (+X)
  _door(car, seat, side, out) {
    // vehicles: other kinds keep their own distance; a bus is boarded at its doors
    const def = car.def, k = def.kind
    if (k === 'bus') return out.set(-(def.bodyWidth / 2 + 0.6), 0, def.parts[doorFor(def, seat, -1)].pivot[2] - 0.65)
    if (k === 'bike') return out.set(side * (def.width / 2 + 0.28), 0, def.seats[0][2])
    if (k && k !== 'car') return out.set(side * (def.bodyWidth / 2 + (k === 'heli' ? 0.7 : 0.62)), 0, def.seats[Math.min(seat, def.seats.length - 1)][2] - 0.12)
    return out.set(side * (car.def.width / 2 + 0.5), 0, car.def.seats[Math.min(seat, car.def.seats.length - 1)][2] - 0.12)
  }

  _toWorld(car, v) { return v.applyQuaternion(car.quat).add(car.pos) }

  _clear(car, v) {
    _c.set(car.pos.x, car.pos.y + 1.1, car.pos.z)
    _d.set(v.x - _c.x, 0, v.z - _c.z)
    const l = _d.length()
    if (this.game.world.raycast(_c, _d.multiplyScalar(1 / (l || 1)), l + 0.25, _hit)) return false
    return capsuleFree(this.game.world, v.x, v.y, v.z, 0.32, 1.7, 0.45)
  }

  // the seat this actor may take in a car, or -1
  seatFor(car) {
    const a = this.local.actor, d = car.driver
    if (!d) return 0
    if (d.isPlayer) return d.team === a.team && a.team ? car.freeSeat() : -1
    return 0
  }

  start(car) {
    const seat = this.seatFor(car), a = this.local.actor, b = this.local.body
    if (seat < 0 || car.vel.lengthSq() > 25) return false
    if (car.kind === 'boat') return this._board(car, seat) // vehicles
    _q.copy(car.quat).invert()
    _p.subVectors(b.pos, car.pos).applyQuaternion(_q)
    this.lx = _p.x; this.lz = _p.z; this.ly = _p.y
    // the nearest door on this row; the driver's seat can be reached from the passenger side
    const own = seat % 2 === 0 ? 1 : -1
    const near = _p.x >= 0 ? 1 : -1
    let side = seat === 0 && !(car.occupants[1]) ? near : own
    if (car.kind === 'bus') side = -1 // vehicles
    if (!this._clear(car, this._toWorld(car, this._door(car, seat, side, _p))) && car.kind !== 'bus') side = -side
    this.blocked = !this._clear(car, this._toWorld(car, this._door(car, seat, side, _p)))
    this.side = side
    this.seat = seat
    this.car = car
    this.hop = 0
    this.leaf = doorFor(car.def, seat, side) // vehicles
    // round a corner of the car when the door is not in a straight line
    this._door(car, seat, side, _p)
    this.way = []
    const hw = car.def.width / 2 + 0.45, hl = car.halfLen + 0.4
    if (Math.abs(this.lx) < hw - 0.1 || Math.sign(this.lx) !== side) {
      const end = this.lz >= _p.z ? 1 : -1
      if (Math.sign(this.lx) !== side && Math.abs(this.lx) > hw - 0.2 && Math.abs(this.lz) < hl) this.way.push([-side * hw, end * hl])
      this.way.push([side * hw, end * hl])
    }
    this.way.push([_p.x, _p.z])
    let len = 0, x = this.lx, z = this.lz
    for (const w of this.way) { len += Math.hypot(w[0] - x, w[1] - z); x = w[0]; z = w[1] }
    this.speed = Math.max(4.2, len / 0.55)
    this.phase = this.blocked ? 'sit' : 'walk'
    this.t = 0
    this.sx = null
    b.vel.set(0, 0, 0)
    this.local.inv.reloading = 0
    this.mover.crouched = false
    this.mover.go('enter')
    if (car.driver && !car.driver.isPlayer) this._stop(car)
    a.aiming = false
    return true
  }

  // an occupied car waits for the hand on the door
  _stop(car) { if (car.vel.lengthSq() > 0.2) car.vel.multiplyScalar(0.4) }

  // the point where someone sitting down or getting up is drawn, world space
  _seatPoint(car, seat, out) {
    const s = car.def.seats[Math.min(seat, car.def.seats.length - 1)]
    return this._toWorld(car, out.set(s[0], s[1] - SEAT.hipHeight * this.local.actor.vis.scale, s[2]))
  }

  update(dt, cmd) {
    const car = this.car, a = this.local.actor, b = this.local.body, m = this.mover, g = this.game
    this.t += dt
    if (this.phase === 'out') { this._out(dt); return }
    if (car.wrecked || car.sunk || !g.vehicles.byId.has(car.id) || car.vel.lengthSq() > 40) { this.cancel(); return }
    if (this.phase === 'walk' || this.phase === 'open') {
      if (cmd.jump || (cmd.mag > 0.3 && this.t > 0.35 && this.phase === 'walk')) { this.cancel(); return }
    }
    const ox = b.pos.x, oz = b.pos.z
    if (this.phase === 'walk') {
      let left = this.speed * dt
      while (left > 0 && this.way.length) {
        const w = this.way[0], dx = w[0] - this.lx, dz = w[1] - this.lz, d = Math.hypot(dx, dz)
        if (d <= left) { this.lx = w[0]; this.lz = w[1]; left -= d; this.way.shift() } else { this.lx += dx / d * left; this.lz += dz / d * left; left = 0 }
      }
      this._toWorld(car, _p.set(this.lx, 0, this.lz))
      const gr = g.world.ground(_p.x, _p.z, b.pos.y + 0.9, 2.2, _hit)
      b.pos.set(_p.x, gr ? gr.y : car.pos.y, _p.z)
      b.vel.set((b.pos.x - ox) / dt, 0, (b.pos.z - oz) / dt)
      if (b.vel.lengthSq() > 0.4) a.yaw += angDiff(Math.atan2(b.vel.x, b.vel.z), a.yaw) * Math.min(1, dt * 16)
      if (!this.way.length || this.t > 0.95) {
        this.phase = 'open'
        this.t = 0
        // vehicles: nothing to open on a motorcycle; a locked car loses its window first
        if (car.kind === 'bike') { this.phase = 'sit' } else {
          m.play(6, this.side, OPEN)
          if (car.locked && !car.driver) { g.vehicles.extras.breakIn(car, this.seat, this.side); this.t = -0.3 }
          g.audio?.play('door', { pos: car.pos })
          if (this.leaf) car.body.door(this.leaf, 1)
        }
        const d = car.driver
        if (d && !d.isPlayer && this.seat === 0) this._pull(car, d)
      }
    } else if (this.phase === 'open') {
      b.vel.set(0, 0, 0)
      const face = car.yaw - this.side * 1.15
      a.yaw += angDiff(face, a.yaw) * Math.min(1, dt * 18)
      if (this.t >= OPEN) { this.phase = 'sit'; this.t = 0 }
    } else {
      if (this.sx === null) { this.sx = b.pos.x; this.sy = b.pos.y; this.sz = b.pos.z }
      const u = this.blocked ? 1 : Math.min(1, this.t / (this.hop || SIT)) // vehicles: a jump into a boat takes longer
      this._seatPoint(car, this.seat, _p)
      const k = ease(u)
      b.pos.set(this.sx + (_p.x - this.sx) * k, this.sy + (_p.y - this.sy) * k, this.sz + (_p.z - this.sz) * k)
      if (this.hop) b.pos.y += Math.sin(u * Math.PI) * 0.55
      b.vel.set(0, 0, 0)
      m.crouched = true
      a.yaw += angDiff(car.yaw, a.yaw) * Math.min(1, dt * 16)
      if (u >= 1) this._sit(car)
    }
    this._show()
  }

  // vehicles: from the quay or out of the water straight into a boat
  _board(car, seat) {
    this.car = car; this.seat = seat; this.side = 1; this.leaf = null; this.blocked = false; this.way = []
    this._seatPoint(car, seat, _p)
    this.hop = Math.min(0.8, 0.3 + _p.distanceTo(this.local.body.pos) * 0.09)
    this.phase = 'sit'; this.t = 0; this.sx = null
    this.local.body.vel.set(0, 0, 0)
    this.local.inv.reloading = 0
    this.mover.go('enter')
    this.local.actor.aiming = false
    return true
  }

  // vehicles: a dry place to step to from a boat, else the water beside it
  _ashore(car, seat, out) {
    const w = this.game.world, s = car.def.seats[Math.min(seat, car.def.seats.length - 1)], hw = car.def.bodyWidth / 2
    this._toWorld(car, _d.set(s[0], 0, s[2]))
    let bd = 1e9, found = false
    const sx = _d.x, sz = _d.z
    for (const r of [0.7, 1.4, 2.2]) for (let z = -car.halfLen - r; z <= car.halfLen + r; z += 0.8) for (const x of Math.abs(z) > car.halfLen ? [-hw, 0, hw] : [-hw - r, hw + r]) {
      this._toWorld(car, _p.set(x, 0, z))
      const gr = w.ground(_p.x, _p.z, 4.6, 5, _hit)
      if (!gr || gr.y < -0.15) continue
      const d = Math.hypot(_p.x - sx, _p.z - sz) + Math.max(0, gr.y - 1) * 0.4
      if (d >= bd || !capsuleFree(w, _p.x, gr.y, _p.z, 0.32, 1.7, 0.45)) continue
      bd = d; found = true
      out.set(_p.x, gr.y, _p.z)
    }
    if (!found) { this._toWorld(car, out.set(hw + 0.8, 0, s[2])); out.y = -1 }
    return found
  }

  // vehicles: off a motorcycle in a crash
  thrown(vel, dv) {
    const g = this.game, a = this.local.actor, b = this.local.body, car = a.vehicle, m = this.mover
    this._seatPoint(car, a.seat, _p)
    car.removeOccupant(a)
    g.net?.sendExit(car)
    m.settle()
    b.pos.set(car.pos.x, _p.y + 0.35, car.pos.z)
    b.vel.copy(vel)
    b.grounded = false
    a.pos.copy(b.pos)
    a.yaw = car.yaw
    a.vis.root.position.copy(b.pos)
    a.vis.root.rotation.set(0, a.yaw, 0)
    m.ragdoll(null)
    g.hurtLocal((dv - 5) * 2.6, null, null, 'torso', 'fall')
    g.onExitVehicle?.(car)
    this.local.exitLock = 0.6
  }

  // whoever sits at the wheel is thrown out
  _pull(car, driver) {
    const g = this.game
    const traffic = g.systems?.get('traffic')
    if (traffic?.eject) { traffic.eject(car, this.local.actor); if (car.driver !== driver) return }
    if (!g.isHost) return
    car.removeOccupant(driver)
    this._toWorld(car, this._door(car, 0, -this.side, _p))
    const gr = g.world.ground(_p.x, _p.z, car.pos.y + 1.2, 3, _hit)
    driver.pos.set(_p.x, gr ? gr.y : car.pos.y, _p.z)
    driver.yaw = car.yaw - this.side * 1.57
    _d.set(0, 0, 1)
    driver.vis.stagger ? driver.vis.stagger(_d) : driver.vis.hit(_d)
    if (driver.ai) { driver.ai.fleeT = 8; driver.ai.heading = driver.yaw }
    car.controller = null
    g.wanted?.crime?.(this.local.actor, 1)
  }

  _sit(car) {
    const g = this.game, a = this.local.actor
    // someone may have taken the seat in the meantime
    let seat = this.seat
    if (car.occupants[seat]) { seat = this.seatFor(car); if (seat < 0 || car.occupants[seat]) { this.cancel(); return } }
    this.phase = null
    this.car = null
    this.mover.settle()
    if (this.leaf) { car.body.door(this.leaf, 1, 0.1); this.leaf = null } // vehicles
    car.enter(a, seat)
    if (seat === 0) { car.owner = g.net?.id ?? null; car.controller = null }
    g.audio?.play('door', { pos: car.pos, volume: 0.7 })
    g.net?.sendEnter(car, seat)
    g.onEnterVehicle?.(car)
    this.local.exitLock = 0.25
  }

  // ---- leaving
  leave() {
    const g = this.game, a = this.local.actor, b = this.local.body, car = a.vehicle, m = this.mover
    const seat = a.seat, own = seat % 2 === 0 ? 1 : -1
    const speed = car.vel.length()
    let side = own
    if (car.kind === 'bus') side = -1 // vehicles
    const boat = car.kind === 'boat'
    if (!boat && car.kind !== 'bus' && !this._clear(car, this._toWorld(car, this._door(car, seat, side, _p)))) side = -own
    let ok = this._clear(car, this._toWorld(car, this._door(car, seat, side, _p)))
    if (boat) { this._ashore(car, seat, _p); ok = true }
    if (!ok) {
      // wedged in: over the boot or the bonnet, else on the roof
      for (const e of [-1, 1]) { _p.set(0, 0, e * (car.halfLen + 0.6)); this._toWorld(car, _p); if (this._clear(car, _p)) { ok = true; break } }
      if (!ok) this._toWorld(car, _p.set(0, car.def.height + 0.05, 0))
    }
    const x = _p.x, y = _p.y, z = _p.z
    this._seatPoint(car, seat, _p)
    car.removeOccupant(a)
    // vehicles: the door falls shut behind you, unless you jumped
    const leaf = doorFor(car.def, seat, side)
    if (leaf) { if (speed > 6.5) car.body.door(leaf, 0.7); else car.body.door(leaf, 1, 0.5) }
    if (car.kind !== 'bike' && !boat) g.audio?.play('door', { pos: car.pos })
    g.net?.sendExit(car)
    m.settle()
    a.yaw = car.yaw
    const gr = g.world.ground(x, z, y + 1.4, 3.2, _hit)
    const fy = boat ? y : gr ? gr.y : y
    if (speed > 6.5) {
      // thrown clear with the speed of the car
      _d.set(side, 0, 0).applyQuaternion(car.quat)
      const wide = this.game.world.raycast(_c.set(x, fy + 1, z), _d, 0.9, _hit) ? 0 : 0.45
      b.pos.set(x + _d.x * wide, Math.max(fy, car.pos.y) + 0.15, z + _d.z * wide)
      b.vel.set(car.vel.x * 0.85, 1.6, car.vel.z * 0.85)
      b.vel.x += _d.x * 2.6; b.vel.z += _d.z * 2.6
      b.grounded = false
      a.pos.copy(b.pos)
      a.yaw = Math.atan2(b.vel.x, b.vel.z)
      // a ragdoll starts where the rig stands, and that must not be inside the car
      a.vis.root.position.copy(b.pos)
      a.vis.root.rotation.y = a.yaw
      g.cam.shake = Math.max(g.cam.shake, 0.12)
      if (speed > 15) m.ragdoll(null); else m.roll(speed)
      g.hurtLocal((speed - 6.5) * 2.1, null, null, 'legs', 'fall')
    } else {
      this.phase = 'out'
      this.t = 0
      this.x0 = _p.x; this.y0 = _p.y; this.z0 = _p.z
      this.x1 = x; this.y1 = fy; this.z1 = z
      this.car = car
      b.pos.copy(_p)
      b.vel.copy(car.vel)
      this.turn = car.yaw + side * 0.9
      if (car.kind !== 'bike' && !boat) m.play(6, side, OUT) // vehicles
      m.go('enter')
      m.crouched = true
      this._show()
    }
    g.onExitVehicle?.(car)
    this.local.exitLock = 0.35
  }

  _out(dt) {
    const u = Math.min(1, this.t / OUT), k = ease(u), a = this.local.actor, b = this.local.body
    b.pos.set(this.x0 + (this.x1 - this.x0) * k, this.y0 + (this.y1 - this.y0) * Math.min(1, k * 1.3), this.z0 + (this.z1 - this.z0) * k)
    b.vel.set(0, 0, 0)
    this.mover.crouched = u < 0.55
    a.yaw += angDiff(this.turn, a.yaw) * Math.min(1, dt * 9)
    this._show()
    if (u < 1) return
    this.phase = null
    this.car = null
    b.grounded = true
    b.airTime = 0
    this.mover.go('ground')
  }

  _show() {
    const a = this.local.actor, b = this.local.body
    a.pos.copy(b.pos)
    a.vel.copy(b.vel)
    a.grounded = true
    a.crouch = this.mover.crouched
  }
}
