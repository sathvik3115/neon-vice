import * as THREE from 'three'
import { createCarVisual, getCarDef, listCars, setCarPaint, setCarLights, disposeCarVisual } from '../vehicles/CarModels.js'
import { resolveSphere } from '../world/Collision.js'
import { MASK } from '../world/Nav.js'
import { SURF } from '../world/World.js'

const UP = new THREE.Vector3(0, 1, 0)
const _f = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3()
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3()
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _iq = new THREE.Quaternion()
const _hit = {}
const _wy = [0, 0, 0, 0], _wok = [false, false, false, false]
const WHEELS = ['fl', 'fr', 'rl', 'rr']
const CLASS_WEIGHT = { compact: 5, sedan: 6, suv: 3, van: 2, sport: 2, muscle: 2, hyper: 0.6 }

export class Vehicle {
  constructor(game, id, carId, color) {
    this.game = game
    this.id = id
    this.def = getCarDef(carId)
    this.carId = carId
    this.color = color ?? this.def.colors[Math.floor(Math.random() * this.def.colors.length)]
    this.vis = createCarVisual(carId, { color: this.color })
    game.scene.add(this.vis)
    this.pos = new THREE.Vector3()
    this.quat = new THREE.Quaternion()
    this.vel = new THREE.Vector3()
    this.yaw = 0
    this.steer = 0
    this.speed = 0
    this.slip = 0
    this.hp = 1000
    this.wrecked = false
    this.grounded = true
    this.settled = false
    this.active = false
    this.owner = null
    this.occupants = []
    this.net = null
    this.spin = 0
    this.surf = 0
    this.idle = 0
    this.mission = false
    this.smokeT = 0
    this.brake = false
    this.radius = Math.max(0.7, this.def.width * 0.46)
    this.halfLen = this.def.length / 2
    this.beacon = carId === 'police'
  }

  get driver() { return this.occupants[0] || null }
  forward(out) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)) }

  place(x, y, z, yaw) {
    this.pos.set(x, y, z)
    this.yaw = yaw
    this.quat.setFromAxisAngle(UP, yaw)
    this.vel.set(0, 0, 0)
    this.settled = false
    this.syncVisual(0)
  }

  freeSeat() {
    for (let i = 0; i < this.def.seats.length; i++) if (!this.occupants[i]) return i
    return -1
  }

  enter(actor, seat) {
    this.occupants[seat] = actor
    actor.vehicle = this
    actor.seat = seat
    actor.vel.set(0, 0, 0)
    if (seat === 0) { this.active = true; this.idle = 0 }
  }

  removeOccupant(actor) {
    const i = this.occupants.indexOf(actor)
    if (i >= 0) this.occupants[i] = null
    actor.vehicle = null
  }

  // where an actor leaving from a seat should stand
  exitPoint(seat, out) {
    const side = seat % 2 === 0 ? 1 : -1
    out.set(side * (this.def.width / 2 + 0.75), 0.15, this.def.seats[Math.min(seat, this.def.seats.length - 1)][2]).applyQuaternion(this.quat).add(this.pos)
    return out
  }

  damage(amount, by = null) {
    if (this.wrecked) return
    this.hp -= amount
    this.lastHitBy = by
    if (this.hp <= 0) this.explode()
  }

  explode() {
    if (this.wrecked) return
    this.wrecked = true
    this.hp = 0
    this.vel.multiplyScalar(0.3)
    setCarPaint(this.vis, 0x151515)
    this.game.onVehicleExploded(this)
  }

  // driver-side simulation; ctl = { throttle -1..1, steer -1..1 (left positive), handbrake }
  simulate(dt, ctl) {
    const world = this.game.world
    if (!world.ready(this.pos.x, this.pos.z, 24)) return
    const def = this.def
    let throttle = this.wrecked ? 0 : ctl.throttle
    const steerIn = this.wrecked ? 0 : ctl.steer
    this.brake = false

    // wheel probes
    let hits = 0, sum = 0
    for (let i = 0; i < 4; i++) {
      const w = def.wheels[WHEELS[i]]
      _p.set(w[0], 0, w[2]).applyQuaternion(this.quat).add(this.pos)
      const g = world.ground(_p.x, _p.z, this.pos.y + 1.1, 3.2, _hit)
      _wok[i] = !!g
      if (g) { _wy[i] = g.y; hits++; sum += g.y; if (i === 0) this.surf = g.surf }
    }
    const groundY = hits ? sum / hits : -1e9
    const inWater = groundY < -0.9 || (hits === 0 && this.pos.y < -0.5)
    const wasGrounded = this.grounded
    this.grounded = hits >= 2 && this.pos.y - groundY < 0.3

    this.forward(_f)
    _l.set(_f.z, 0, -_f.x)
    let vf = this.vel.x * _f.x + this.vel.z * _f.z
    let vl = this.vel.x * _l.x + this.vel.z * _l.z
    const top = def.topSpeed * (this.hp < 300 ? 0.6 : 1)
    const offroad = this.surf === SURF.grass || this.surf === SURF.sand || this.surf === SURF.dirt

    if (this.grounded) {
      if (throttle > 0) {
        if (vf >= -0.5) vf += def.accel * throttle * (1 - Math.pow(Math.min(1, Math.max(0, vf) / top), 1.5)) * (offroad ? 0.75 : 1) * dt
        else { vf += 18 * dt; this.brake = true }
      } else if (throttle < 0) {
        if (vf > 0.6) { vf = Math.max(0, vf - 20 * -throttle * dt); this.brake = true }
        else vf += def.accel * 0.6 * throttle * (1 - Math.min(1, -vf / (top * 0.3))) * dt
      } else {
        vf -= vf * 0.3 * dt + Math.sign(vf) * Math.min(Math.abs(vf), 0.9 * dt)
      }
      if (ctl.handbrake) { vf -= Math.sign(vf) * Math.min(Math.abs(vf), 7 * dt); this.brake = true }
      vf -= vf * Math.abs(vf) * 0.0011 * dt
      if (offroad) vf -= vf * 0.25 * dt
      if (inWater) { vf *= Math.exp(-3 * dt); vl *= Math.exp(-3 * dt) }
      // slope
      _u.set(0, 0, 1).applyQuaternion(this.quat)
      vf -= 22 * _u.y * dt

      this.steer += (steerIn - this.steer) * Math.min(1, dt * (steerIn === 0 ? 8 : 5.5))
      const maxAngle = THREE.MathUtils.lerp(0.6, 0.1, Math.min(1, Math.abs(vf) / (def.topSpeed * 0.7)))
      const yawRate = (vf / def.wheelBase) * Math.tan(this.steer * maxAngle) * (ctl.handbrake ? 1.35 : 1)
      this.vel.x = _f.x * vf + _l.x * vl
      this.vel.z = _f.z * vf + _l.z * vl
      this.yaw += yawRate * dt
      this.forward(_f)
      _l.set(_f.z, 0, -_f.x)
      vf = this.vel.x * _f.x + this.vel.z * _f.z
      vl = this.vel.x * _l.x + this.vel.z * _l.z
      const grip = def.grip * (ctl.handbrake ? 2.2 : 9) * (offroad ? 0.6 : 1)
      vl *= Math.exp(-grip * dt)
      this.slip = Math.abs(vl)
      this.vel.x = _f.x * vf + _l.x * vl
      this.vel.z = _f.z * vf + _l.z * vl
      this.vel.y = 0
      this.pos.y += (groundY - this.pos.y) * Math.min(1, dt * 16)
      if (!wasGrounded && this._fallV < -11) this.damage((-this._fallV - 11) * 30)
      // orientation from wheel contacts
      if (hits === 4) {
        const fy = (_wy[0] + _wy[1]) / 2, ry = (_wy[2] + _wy[3]) / 2, ly = (_wy[0] + _wy[2]) / 2, rgt = (_wy[1] + _wy[3]) / 2
        _u.set(_f.x * def.wheelBase, fy - ry, _f.z * def.wheelBase).normalize()
        _c.set(_l.x * def.track, ly - rgt, _l.z * def.track).normalize()
        _n.crossVectors(_u, _c).normalize()
        _c.crossVectors(_n, _u).normalize()
        _m.makeBasis(_c, _n, _u)
        _q.setFromRotationMatrix(_m)
      } else _q.setFromAxisAngle(UP, this.yaw)
      this.quat.slerp(_q, Math.min(1, dt * 10))
    } else {
      this.vel.y -= 24 * dt
      this._fallV = this.vel.y
      this.pos.y += this.vel.y * dt
      if (hits && this.pos.y < groundY) this.pos.y = groundY
      _q.setFromAxisAngle(UP, this.yaw)
      this.quat.slerp(_q, Math.min(1, dt * 1.5))
      this.slip = 0
    }
    this.pos.x += this.vel.x * dt
    this.pos.z += this.vel.z * dt
    this.speed = vf
    if (this.pos.y < -3) this.pos.y = -3

    // body against the world: three spheres along the length
    const r = this.radius
    for (let i = -1; i <= 1; i++) {
      _c.set(0, 0.42 + r, i * (this.halfLen - r)).applyQuaternion(this.quat).add(this.pos)
      const res = resolveSphere(world, _c, r)
      if (!res.hit) continue
      const h = Math.hypot(res.dx, res.dz)
      if (h < 1e-4 || res.dy > h * 1.4) continue
      this.pos.x += res.dx; this.pos.z += res.dz
      _n.set(res.dx / h, 0, res.dz / h)
      const vn = this.vel.x * _n.x + this.vel.z * _n.z
      if (vn < 0) {
        this.vel.x -= _n.x * vn * 1.2; this.vel.z -= _n.z * vn * 1.2
        const impact = -vn
        if (impact > 3.5) {
          this.damage((impact - 3.5) * 16)
          this.game.onVehicleImpact(this, _c, _n, impact)
        }
        // glancing hits turn the car along the wall
        const side = _f.x * _n.z - _f.z * _n.x
        this.yaw += side * Math.min(0.5, impact * 0.012) * (i === 0 ? 0 : -i)
      }
    }
    this.spin += (this.speed / def.wheelRadius) * dt
    if (inWater && this.pos.y < -0.7 && !this.sunk) { this.sunk = true; this.game.onVehicleSunk(this) }
  }

  // other peers' cars chase the last network state
  interpolate(dt) {
    const n = this.net
    if (!n) return
    const k = Math.min(1, dt * 11)
    if (this.pos.distanceToSquared(n.p) > 100) { this.pos.copy(n.p); this.quat.copy(n.q) } else { this.pos.lerp(n.p, k); this.quat.slerp(n.q, k) }
    this.vel.copy(n.v)
    this.pos.addScaledVector(n.v, dt * 0.5)
    this.steer += (n.st - this.steer) * k
    _f.set(0, 0, 1).applyQuaternion(this.quat)
    this.yaw = Math.atan2(_f.x, _f.z)
    this.speed = this.vel.x * _f.x + this.vel.z * _f.z
    this.spin += (this.speed / this.def.wheelRadius) * dt
  }

  syncVisual(dt) {
    this.vis.position.copy(this.pos)
    this.vis.quaternion.copy(this.quat)
    const w = this.vis.userData.wheels
    const a = this.steer * THREE.MathUtils.lerp(0.6, 0.12, Math.min(1, Math.abs(this.speed) / (this.def.topSpeed * 0.7)))
    for (const k of WHEELS) {
      const wh = w[k]
      if (!wh) continue
      wh.rotation.order = 'YXZ'
      wh.rotation.x = this.spin
      wh.rotation.y = k[0] === 'f' ? a : 0
    }
    if (dt > 0) {
      const night = this.game.sky.night > 0.3
      const lit = (!!this.driver && night) ? 1 : 0
      const beacon = this.beacon && this.sirenOn ? 1 + (Math.floor(performance.now() / 180) % 2) : 0
      const key = lit | (this.brake ? 2 : 0) | (beacon << 2)
      if (key !== this._lightKey) { this._lightKey = key; setCarLights(this.vis, { head: !!lit, brake: this.brake, beacon }) }
      if (this.hp < 350 && !this.sunk) {
        this.smokeT -= dt
        if (this.smokeT <= 0) {
          this.smokeT = this.wrecked ? 0.12 : 0.2
          _p.set(0, this.def.height * 0.7, this.halfLen * 0.7).applyQuaternion(this.quat).add(this.pos)
          this.game.fx.smoke(_p, this.hp < 150 || this.wrecked, this.wrecked ? 1.1 : 0.6)
          if (this.wrecked && Math.random() < 0.5) this.game.fx.burst(_p, 2, 1.5, 0.5, 0.5, 0xff8a2a, { up: 2, alpha: 0.9 })
        }
      }
      if (this.grounded && this.slip > 5 && Math.abs(this.speed) > 4 && Math.random() < 0.5) {
        _p.set(0, 0.1, -this.halfLen * 0.6).applyQuaternion(this.quat).add(this.pos)
        this.game.fx.dust(_p, this.vel.x, this.vel.z, this.surf === SURF.sand ? 0xd8cfae : this.surf === SURF.grass ? 0x8a7a55 : 0xbdbdbd)
      }
    }
  }

  // is a world point inside the body footprint (with margin)?
  contains(p, margin = 0.3) {
    _iq.copy(this.quat).invert()
    _d.subVectors(p, this.pos).applyQuaternion(_iq)
    return Math.abs(_d.x) < this.def.width / 2 + margin && Math.abs(_d.z) < this.halfLen + margin && _d.y > -0.6 && _d.y < this.def.height + 0.4 ? _d : null
  }

  state() {
    return { id: this.id, c: this.carId, col: this.color, p: this.pos.toArray(), q: this.quat.toArray(), v: this.vel.toArray(), st: +this.steer.toFixed(2), hp: Math.round(this.hp), o: this.owner, w: this.wrecked ? 1 : 0, sr: this.sirenOn ? 1 : 0 }
  }

  applyState(s) {
    if (!this.net) this.net = { p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), st: 0 }
    this.net.p.fromArray(s.p); this.net.q.fromArray(s.q); this.net.v.fromArray(s.v); this.net.st = s.st
    if (s.hp < this.hp - 0.5 || s.hp > this.hp) this.hp = s.hp
    this.owner = s.o
    this.sirenOn = !!s.sr
    if (s.w && !this.wrecked) { this.wrecked = true; setCarPaint(this.vis, 0x151515) }
  }

  dispose() {
    for (const o of this.occupants) if (o) o.vehicle = null
    this.game.scene.remove(this.vis)
    disposeCarVisual(this.vis)
  }
}

export class Vehicles {
  constructor(game) {
    this.game = game
    this.list = []
    this.byId = new Map()
    this.seq = 0
    this.spawnT = 0
  }

  spawn(carId, x, y, z, yaw, opts = {}) {
    const id = opts.id || 'v' + (++this.seq) + (this.game.net?.short || '')
    if (!getCarDef(carId)) carId = this.randomCarId()
    const v = new Vehicle(this.game, id, carId, opts.color)
    v.place(x, y, z, yaw)
    v.mission = !!opts.mission
    this.list.push(v)
    this.byId.set(id, v)
    return v
  }

  remove(v) {
    const i = this.list.indexOf(v)
    if (i >= 0) this.list.splice(i, 1)
    this.byId.delete(v.id)
    v.dispose()
  }

  clear() { for (const v of [...this.list]) this.remove(v) }

  nearest(pos, maxDist) {
    let best = null, bd = maxDist
    for (const v of this.list) {
      if (v.wrecked || v.sunk) continue
      const d = Math.hypot(v.pos.x - pos.x, v.pos.z - pos.z) - v.def.width * 0.5
      if (d < bd && Math.abs(v.pos.y - pos.y) < 2.5) { bd = d; best = v }
    }
    return best
  }

  randomCarId(rng = Math.random) {
    const pool = listCars().filter(c => c.id !== 'police')
    let total = 0
    for (const c of pool) total += CLASS_WEIGHT[c.class] ?? 1
    let r = rng() * total
    for (const c of pool) { r -= CLASS_WEIGHT[c.class] ?? 1; if (r <= 0) return c.id }
    return pool[0].id
  }

  // direction a road runs at (x, z): longest straight run over road cells
  roadAxis(x, z) {
    const nav = this.game.nav
    let best = 0, bestLen = -1, widths = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI
      const dx = Math.sin(a), dz = Math.cos(a)
      let len = 0
      for (const s of [1, -1]) for (let d = 2; d <= 44; d += 2) { if (!((1 << nav.surfAt(x + dx * d * s, z + dz * d * s)) & MASK.drive)) break; len += 2 }
      widths.push(len)
      if (len > bestLen) { bestLen = len; best = a }
    }
    return { yaw: best, len: bestLen }
  }

  // a kerb-side parking pose near a road point, or null
  parkingSpot(x, z) {
    const nav = this.game.nav
    const ax = this.roadAxis(x, z)
    if (ax.len < 24) return null
    const px = Math.cos(ax.yaw), pz = -Math.sin(ax.yaw)
    const side = Math.random() < 0.5 ? 1 : -1
    let d = 0
    while (d < 16 && ((1 << nav.surfAt(x + px * (d + 2) * side, z + pz * (d + 2) * side)) & MASK.drive)) d += 1
    if (d >= 16) return null
    const ex = x + px * (d - 0.4) * side, ez = z + pz * (d - 0.4) * side
    const y = nav.heightAt(ex, ez)
    if (y === null || y < 0.2) return null
    return { x: ex, y, z: ez, yaw: side < 0 ? ax.yaw + Math.PI : ax.yaw }
  }

  // host: keep some parked cars around every player
  populate(dt) {
    this.spawnT -= dt
    if (this.spawnT > 0 || !this.game.carsReady) return
    this.spawnT = 0.5
    const g = this.game
    const players = g.playerList()
    const want = g.quality.cars
    for (const p of players) {
      if (!p.alive && !p.isLocal) continue
      let near = 0
      for (const v of this.list) if (Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 130) near++
      if (near >= want) continue
      const moving = p.vehicle ? 1.8 : 1
      const c = g.nav.findNear(p.pos.x, p.pos.z, 38 * moving, 115 * moving, MASK.road, Math.random, 12)
      if (!c) continue
      const spot = this.parkingSpot(c.x, c.z)
      if (!spot) continue
      if (players.some(q => Math.hypot(q.pos.x - spot.x, q.pos.z - spot.z) < 26)) continue
      if (this.list.some(v => Math.hypot(v.pos.x - spot.x, v.pos.z - spot.z) < 9)) continue
      const v = this.spawn(this.randomCarId(), spot.x, spot.y, spot.z, spot.yaw)
      g.net?.sendVehicleSpawn(v)
      break
    }
    for (const v of [...this.list]) {
      if (v.mission || v.occupants.some(Boolean) || v.owner) continue
      let far = true
      for (const p of players) if (Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 190) { far = false; break }
      if (far) { g.net?.sendVehicleRemove(v); this.remove(v) }
    }
  }

  update(dt) {
    const g = this.game
    const me = g.net?.id ?? null
    for (const v of this.list) {
      const mine = v.owner === me || (v.owner === null && g.isHost)
      if (v.driver && v.driver === g.player && v.owner !== me) v.owner = me
      if (mine) {
        if (!v.settled) {
          // drop onto the real ground once the tile has streamed in
          if (g.world.ready(v.pos.x, v.pos.z, 20)) {
            const gr = g.world.ground(v.pos.x, v.pos.z, v.pos.y + 2.5, 8, _hit)
            if (gr) { v.pos.y = gr.y; v.settled = true; v.active = true; v.idle = 0.8 }
          }
        }
        const driving = v.driver === g.player
        if (driving) v.simulate(dt, g.carControl)
        else if (v.controller) { v.active = true; v.idle = 0; v.simulate(dt, v.controller.control(v, dt)) }
        else if (v.active) {
          v.simulate(dt, IDLE)
          if (v.vel.lengthSq() < 0.05 && v.grounded) { v.idle += dt; if (v.idle > 1) { v.active = false; v.vel.set(0, 0, 0); if (v.owner === me && !g.isHost) v.release = true } } else v.idle = 0
        }
        // car against car
        if (v.active || driving || v.controller) for (const o of this.list) {
          if (o === v) continue
          const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z
          const rr = v.halfLen + o.halfLen
          if (dx * dx + dz * dz > rr * rr || Math.abs(o.pos.y - v.pos.y) > 2) continue
          for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
            _p.set(0, 0, i * (v.halfLen - v.radius)).applyQuaternion(v.quat).add(v.pos)
            _c.set(0, 0, j * (o.halfLen - o.radius)).applyQuaternion(o.quat).add(o.pos)
            _n.subVectors(_p, _c); _n.y = 0
            const d = _n.length(), min = v.radius + o.radius
            if (d >= min || d < 1e-4) continue
            _n.multiplyScalar(1 / d)
            const pen = min - d
            const oMine = o.owner === me || (o.owner === null && g.isHost)
            v.pos.addScaledVector(_n, pen * (oMine ? 0.5 : 1))
            const rel = (v.vel.x - o.vel.x) * _n.x + (v.vel.z - o.vel.z) * _n.z
            if (rel < 0) {
              v.vel.addScaledVector(_n, -rel * (oMine ? 0.6 : 1.1))
              if (oMine) { o.pos.addScaledVector(_n, -pen * 0.5); o.vel.addScaledVector(_n, rel * 0.6); o.active = true; o.idle = 0 }
              if (-rel > 3) { v.damage((-rel - 3) * 14); if (oMine) o.damage((-rel - 3) * 14); g.onVehicleImpact(v, _p, _n, -rel) }
            }
          }
        }
      } else v.interpolate(dt)
      v.syncVisual(dt)
    }
    if (g.isHost) this.populate(dt)
  }
}

const IDLE = { throttle: 0, steer: 0, handbrake: false }
