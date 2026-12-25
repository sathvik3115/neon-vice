import { setCarLod } from '../vehicles/CarLOD.js'
import * as THREE from 'three'
import { createCarVisual, getCarDef, listCars, setCarPaint, setCarLights, disposeCarVisual } from '../vehicles/CarModels.js'
import { resolveSphere } from '../world/Collision.js'
import { SURF } from '../world/World.js'

const UP = new THREE.Vector3(0, 1, 0)
const _f = new THREE.Vector3(), _u = new THREE.Vector3()
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3()
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _iq = new THREE.Quaternion()
const _hit = {}, _own = {}
const _wy = [0, 0, 0, 0], _wok = [false, false, false, false]
const WHEELS = ['fl', 'fr', 'rl', 'rr']
const GRAV_SLOPE = 22
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const r2 = (n) => Math.round(n * 100) / 100, r4 = (n) => Math.round(n * 1e4) / 1e4
const wrap = (a) => (a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a)
// steering lock in radians at a given speed
export const steerLock = (def, speed) => THREE.MathUtils.lerp(0.6, 0.12, Math.min(1, Math.abs(speed) / (def.topSpeed * 0.62)))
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
    this.netPhase = Math.floor(Math.random() * 4)
    this.spin = 0
    this.surf = 0
    this.idle = 0
    this.mission = false
    this.smokeT = 0
    this.brake = false
    this.radius = Math.max(0.7, this.def.width * 0.46)
    this.halfLen = this.def.length / 2
    this.beacon = carId === 'police'
    this.yawRate = 0
    this.rail = false          // moved along the road graph by the traffic system instead of by tyres
    this.ai = null             // the traffic agent that drives this car
    this.bay = null            // parking bay it stands in
    this.near = true
    this.burn = 0
    this.spinR = 0
    this.hit = { other: null, impact: 0, t: -99 }   // last collision with another car
    this._impT = 0
    this._sus = { pitch: 0, pv: 0, roll: 0, rv: 0, y: 0, vy: 0, live: false, sp: 0, yaw: 0, ax: 0, ay: 0, gy: 0, py: 0 }
    this._model = this.vis.children[0]
    this._my = this._model.position.y
    this._ms = this._model.scale.y || 1
    this._wb = {}
    for (const k of WHEELS) { const w = this.vis.userData.wheels[k]; if (w) { w.rotation.order = 'YXZ'; this._wb[k] = w.position.y } }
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

  // height of the drivable ground under a point: real geometry where it is loaded, the road graph and map grid elsewhere
  _ground(x, z) {
    if (this.near && this.onWorld) return this.game.world.ground(x, z, this.pos.y + 1.1, 3.2, _hit)
    const h = this.game.nav.heightAt(x, z)
    _hit.y = h !== null && Math.abs(h - this.pos.y) < 1.2 ? h : this.pos.y
    _hit.surf = SURF.road
    return _hit
  }

  // probes under the four wheels; returns how many found ground and leaves the mean height in this.groundY
  _probe() {
    let hits = 0, sum = 0
    for (let i = 0; i < 4; i++) {
      const w = this.def.wheels[WHEELS[i]]
      _p.set(w[0], 0, w[2]).applyQuaternion(this.quat).add(this.pos)
      const g = this._ground(_p.x, _p.z)
      _wok[i] = !!g
      if (g) { _wy[i] = g.y; hits++; sum += g.y; if (i === 0) this.surf = g.surf }
    }
    this.groundY = hits ? sum / hits : -1e9
    return hits
  }

  // orientation for the current yaw on the probed ground
  _tilt(hits, out) {
    if (hits < 4) return out.setFromAxisAngle(UP, this.yaw)
    const def = this.def, sx = Math.sin(this.yaw), cz = Math.cos(this.yaw)
    _u.set(sx * def.wheelBase, (_wy[0] + _wy[1] - _wy[2] - _wy[3]) / 2, cz * def.wheelBase).normalize()
    _c.set(cz * def.track, (_wy[0] + _wy[2] - _wy[1] - _wy[3]) / 2, -sx * def.track).normalize()
    _n.crossVectors(_u, _c).normalize()
    _c.crossVectors(_n, _u).normalize()
    return out.setFromRotationMatrix(_m.makeBasis(_c, _n, _u))
  }

  // stand on the ground at the current x, z and yaw (for cars the traffic system moves itself)
  rest(dt) {
    const hits = this._probe()
    if (hits >= 3 && Math.abs(this.groundY - this.pos.y) < 1.6) {
      this.pos.y += (this.groundY - this.pos.y) * Math.min(1, dt * 14)
      this.quat.slerp(this._tilt(hits, _q), Math.min(1, dt * 10))
      return true
    }
    return false
  }

  // driver-side simulation; ctl = { throttle -1..1, steer -1..1 (left positive), handbrake }
  simulate(dt, ctl) {
    const g = this.game, def = this.def
    if ((this._rdT = (this._rdT ?? 0) - dt) <= 0 || !this.onWorld) { this._rdT = 0.3; this.onWorld = g.world.ready(this.pos.x, this.pos.z, 24) }
    if (!this.onWorld && !this.ai) return
    const throttle = this.wrecked ? 0 : ctl.throttle
    const steerIn = this.wrecked ? 0 : ctl.steer
    const hand = !!ctl.handbrake && !this.wrecked
    this.brake = false

    const hits = this._probe(), groundY = this.groundY
    const inWater = groundY < -0.9 || (hits === 0 && this.pos.y < -0.5)
    const wasGrounded = this.grounded
    this.grounded = hits >= 2 && this.pos.y - groundY < 0.3

    this.forward(_f)
    let vf = this.vel.x * _f.x + this.vel.z * _f.z
    let vl = this.vel.x * _f.z - this.vel.z * _f.x
    this.burn = 0

    if (this.grounded) {
      const offroad = this.surf === SURF.grass || this.surf === SURF.sand || this.surf === SURF.dirt
      const wet = g.weather?.wetness ?? 0
      const mu = def.grip * (offroad ? 0.64 : 1) * (1 - 0.34 * wet)
      const top = def.topSpeed * (this.hp < 300 ? 0.6 : 1)
      const av = Math.abs(vf)
      // engine and brakes, both limited by the tyres
      if (throttle > 0) {
        if (vf >= -0.5) {
          const pull = def.accel * throttle * (1 - Math.pow(Math.min(1, Math.max(0, vf) / top), 1.6)) * (offroad ? 0.78 : 1), max = 14 * mu
          vf += Math.min(pull, max) * dt
          // strong engines spin the rear wheels when pulling away
          if (throttle > 0.9 && vf < 10 && pull > max * 0.56) this.burn = 1 - vf / 10
        } else { vf = Math.min(0, vf + 18 * mu * dt); this.brake = true }
      } else if (throttle < 0) {
        if (vf > 0.6) { vf = Math.max(0, vf + 24 * mu * throttle * dt); this.brake = true }
        else vf += def.accel * 0.6 * throttle * (1 - Math.min(1, -vf / (top * 0.3))) * dt
      } else vf -= vf * 0.3 * dt + Math.sign(vf) * Math.min(av, 0.9 * dt)
      if (hand) { vf -= Math.sign(vf) * Math.min(Math.abs(vf), 8 * mu * dt); this.brake = true }
      vf -= vf * Math.abs(vf) * 0.0011 * dt
      if (offroad) vf -= vf * 0.25 * dt
      if (inWater) { vf *= Math.exp(-3 * dt); vl *= Math.exp(-3 * dt) }
      _u.set(0, 0, 1).applyQuaternion(this.quat)
      if (Math.abs(_u.y) > 0.02 || throttle) vf -= GRAV_SLOPE * _u.y * dt

      // steering: heavy cars answer more slowly; past the grip limit the nose washes out, on the handbrake the tail comes round
      const light = clamp((2300 - def.mass) / 1300, 0, 1)
      this.steer += (steerIn - this.steer) * Math.min(1, dt * (steerIn === 0 ? 9 : 5 + light * 2.5))
      const side = 21 * mu, cap = side * (hand ? 2 : 1.06) / Math.max(5, Math.abs(vf))
      let rate = clamp((vf / def.wheelBase) * Math.tan(this.steer * steerLock(def, vf)) * (hand ? 1.5 : 1), -cap, cap)
      rate = clamp(rate, -2.8, 2.8)
      // tyres pull the nose back towards the direction of travel
      const drift = Math.abs(vf) > 3 ? Math.atan2(vl, Math.abs(vf)) * Math.sign(vf) : 0
      rate += drift * (hand ? 0.5 : 2.2)
      this.yawRate += (rate - this.yawRate) * Math.min(1, dt * (5.5 + light * 4.5) * (hand ? 0.7 : 1))
      if (Math.abs(vf) < 0.4 && Math.abs(vl) < 0.4 && Math.abs(this.yawRate) < 0.4) this.yawRate *= Math.exp(-12 * dt)

      this.vel.x = _f.x * vf + _f.z * vl
      this.vel.z = _f.z * vf - _f.x * vl
      this.yaw = wrap(this.yaw + this.yawRate * dt)
      this.forward(_f)
      vf = this.vel.x * _f.x + this.vel.z * _f.z
      vl = this.vel.x * _f.z - this.vel.z * _f.x
      const sliding = Math.abs(vl) > 3.2
      const hold = side * (hand ? 0.34 : sliding ? 0.72 : 1.1) * (1 - 0.35 * this.burn) * dt
      const loss = Math.min(Math.abs(vl) * (1 - Math.exp(-14 * dt)), hold)
      vl -= Math.sign(vl) * loss
      // a driven slide keeps its pace
      if (sliding && throttle > 0 && !hand) vf += loss * 0.35
      this.slip = Math.abs(vl) + this.burn * 6
      this.vel.x = _f.x * vf + _f.z * vl
      this.vel.z = _f.z * vf - _f.x * vl
      this.vel.y = 0
      if (!wasGrounded) { if (this._fallV < -11) this.damage((-this._fallV - 11) * 30); this._sus.vy += clamp(this._fallV ?? 0, -9, 0) * 0.16; this._fallV = 0 }
      this.pos.y += (groundY - this.pos.y) * Math.min(1, dt * 16)
      this.quat.slerp(this._tilt(hits, _q), Math.min(1, dt * 11))
    } else {
      this.vel.y -= 24 * dt
      this._fallV = this.vel.y
      this.pos.y += this.vel.y * dt
      if (hits && this.pos.y < groundY) this.pos.y = groundY
      this.yaw = wrap(this.yaw + this.yawRate * dt)
      this.yawRate *= Math.exp(-0.6 * dt)
      _q.setFromAxisAngle(UP, this.yaw)
      this.quat.slerp(_q, Math.min(1, dt * 1.5))
      this.slip = 0
    }
    this.pos.x += this.vel.x * dt
    this.pos.z += this.vel.z * dt
    this.speed = vf
    if (this.pos.y < -3) this.pos.y = -3
    if (this.onWorld) this._walls()
    this.spin += (this.speed / def.wheelRadius) * dt
    this.spinR = hand && this.grounded ? 0 : (this.speed / def.wheelRadius + this.burn * 30) * dt
    if (inWater && this.pos.y < -0.7 && !this.sunk) { this.sunk = true; g.onVehicleSunk(this) }
  }

  // body against the world: three spheres along the length
  _walls() {
    const r = this.radius, w = this.def
    for (let i = -1; i <= 1; i++) {
      const off = i * (this.halfLen - r)
      _c.set(0, 0.42 + r, off).applyQuaternion(this.quat).add(this.pos)
      const res = resolveSphere(this.game.world, _c, r)
      if (!res.hit) continue
      const h = Math.hypot(res.dx, res.dz)
      if (h < 1e-4 || res.dy > h * 1.4) continue
      this.pos.x += res.dx; this.pos.z += res.dz
      _n.set(res.dx / h, 0, res.dz / h)
      const vn = this.vel.x * _n.x + this.vel.z * _n.z
      if (vn >= 0) continue
      this.vel.x -= _n.x * vn * 1.22; this.vel.z -= _n.z * vn * 1.22
      const impact = -vn
      // the end that touches is pushed away from the wall
      this.yawRate = clamp(this.yawRate + off * (_n.x * Math.cos(this.yaw) - _n.z * Math.sin(this.yaw)) * impact * 0.55 / (w.length * w.length / 9), -3, 3)
      if (impact > 3.5) {
        this.damage((impact - 3.5) * 16)
        this._impact(_c, _n, impact)
      }
    }
  }

  _impact(point, normal, impact) {
    if (this.game.time - this._impT < 0.22) return
    this._impT = this.game.time
    this.game.onVehicleImpact(this, point, normal, impact)
  }

  // other peers' cars chase the last network state, which runs on by itself between messages
  interpolate(dt) {
    const n = this.net
    if (!n) return
    n.age += dt
    if (n.age < 0.6) n.p.addScaledVector(n.v, dt)
    const k = Math.min(1, dt * 9)
    if (this.pos.distanceToSquared(n.p) > 150) { this.pos.copy(n.p); this.quat.copy(n.q) } else {
      this.pos.addScaledVector(n.v, n.age < 0.6 ? dt : 0).lerp(n.p, k)
      this.quat.slerp(n.q, k)
    }
    this.vel.copy(n.v)
    this.steer += (n.st - this.steer) * k
    _f.set(0, 0, 1).applyQuaternion(this.quat)
    this.yaw = Math.atan2(_f.x, _f.z)
    this.speed = this.vel.x * _f.x + this.vel.z * _f.z
    this.slip = Math.abs(this.vel.x * _f.z - this.vel.z * _f.x)
    this.spin += (this.speed / this.def.wheelRadius) * dt
    this.spinR = (this.speed / this.def.wheelRadius) * dt
  }

  // body on its springs: dives, squats, leans and bobs over the wheels, for every car however it is moved
  _suspend(dt) {
    const s = this._sus
    if (!this.near || dt <= 0) {
      if (s.live) { s.live = false; s.pitch = s.pv = s.roll = s.rv = 0; this._pose(0, 0, 0) }
      return
    }
    if (!s.live) { s.live = true; s.sp = this.speed; s.yaw = this.yaw; s.y = s.py = this.pos.y; s.vy = s.gy = 0; s.ax = s.ay = 0 }
    const k = Math.min(1, dt * 12)
    s.ax += (clamp((this.speed - s.sp) / dt, -20, 14) - s.ax) * k
    s.ay += (clamp(this.speed * wrap(this.yaw - s.yaw) / dt, -20, 20) - s.ay) * k
    s.sp = this.speed; s.yaw = this.yaw
    const soft = clamp((this.def.height - 0.9) / 1.1, 0.35, 1.1)
    const h = Math.min(dt, 0.033)
    s.pv += ((-s.ax * 0.0052 * soft - s.pitch) * 95 - s.pv * 9) * h; s.pitch += s.pv * h
    s.rv += ((s.ay * 0.0056 * soft - s.roll) * 95 - s.rv * 8) * h; s.roll += s.rv * h
    // the body lags behind when the ground lifts or drops the wheels
    if (Math.abs(this.pos.y - s.y) > 0.5) { s.y = s.py = this.pos.y; s.vy = s.gy = 0 }
    s.gy += ((this.pos.y - s.py) / dt - s.gy) * k
    s.py = this.pos.y
    s.vy += ((this.pos.y - s.y) * 170 - (s.vy - s.gy) * 11) * h; s.y += s.vy * h
    this._pose(clamp(s.pitch, -0.09, 0.09), clamp(s.roll, -0.11, 0.11), clamp(s.y - this.pos.y, -0.1, 0.09))
  }

  _pose(pitch, roll, heave) {
    const m = this._model
    m.rotation.x = pitch; m.rotation.z = roll
    m.position.y = this._my + heave
    for (const k of WHEELS) {
      const w = this.vis.userData.wheels[k]
      if (!w) continue
      const d = this.def.wheels[k]
      w.position.y = this._wb[k] - (heave - d[2] * pitch + d[0] * roll) / this._ms
    }
  }

  syncVisual(dt) {
    this.vis.position.copy(this.pos)
    this.vis.quaternion.copy(this.quat)
    // detail by distance from the camera; the car the player is in stays at full detail
    const cam = this.game.camera.position
    const d2 = (this.pos.x - cam.x) ** 2 + (this.pos.z - cam.z) ** 2
    const lod = this.driver === this.game.player || d2 < 26 * 26 ? 0 : d2 < 80 * 80 ? 1 : 2
    if (lod !== this._lod && setCarLod(this.vis, lod)) this._lod = lod
    this.vis.visible = d2 < 260 * 260
    const w = this.vis.userData.wheels
    const a = this.steer * steerLock(this.def, this.speed)
    for (const k of WHEELS) {
      const wh = w[k]
      if (!wh) continue
      if (k[0] === 'f') { wh.rotation.x = this.spin; wh.rotation.y = a } else wh.rotation.x += this.spinR
    }
    this.spinR = 0
    if (dt > 0) {
      this._suspend(dt)
      const lit = (this.driver || this.ai || this.aiCar) && !this.wrecked && this.game.sky.night > 0.3 ? 1 : 0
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
      if (this.near && this.grounded && this.slip > 4 && (Math.abs(this.speed) > 4 || this.burn) && Math.random() < 0.5) {
        _p.set(Math.random() < 0.5 ? 0.7 : -0.7, 0.1, -this.halfLen * 0.6).applyQuaternion(this.quat).add(this.pos)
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
    const p = this.pos, q = this.quat, v = this.vel, d = this.driver
    return {
      id: this.id, c: this.carId, col: this.color, p: [r2(p.x), r2(p.y), r2(p.z)], q: [r4(q.x), r4(q.y), r4(q.z), r4(q.w)], v: [r2(v.x), r2(v.y), r2(v.z)],
      st: r2(this.steer), hp: Math.round(this.hp), o: this.owner, w: this.wrecked ? 1 : 0, sr: this.sirenOn ? 1 : 0,
      b: this.brake ? 1 : 0, a: this.ai || this.aiCar ? 1 : 0, d: d && !d.isPlayer ? d.id : 0,
    }
  }

  applyState(s) {
    if (!this.net) this.net = { p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), st: 0, age: 0 }
    this.net.p.fromArray(s.p); this.net.q.fromArray(s.q); this.net.v.fromArray(s.v); this.net.st = s.st; this.net.age = 0
    if (s.hp < this.hp - 0.5 || s.hp > this.hp) this.hp = s.hp
    this.owner = s.o
    this.sirenOn = !!s.sr
    this.brake = !!s.b
    this.aiCar = !!s.a
    // drivers of traffic are NPCs: seat the mirrored one, unless a player here has just pulled them out
    const d = this.driver
    if (!d?.isPlayer && !(this.game.time - (this.ejectedAt ?? -9) < 1.5)) {
      const n = s.d ? this.game.npcs.byId.get(s.d) : null
      if (n && n !== d && n.alive) { if (d) this.removeOccupant(d); if (n.vehicle) n.vehicle.removeOccupant(n); this.occupants[0] = n; n.vehicle = this; n.seat = 0 } else if (!s.d && d) this.removeOccupant(d)
    }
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
    const pool = listCars().filter(c => c.id !== 'police' && c.id !== 'taxi')
    let total = 0
    for (const c of pool) total += CLASS_WEIGHT[c.class] ?? 1
    let r = rng() * total
    for (const c of pool) { r -= CLASS_WEIGHT[c.class] ?? 1; if (r <= 0) return c.id }
    return pool[0].id
  }

  // a kerb-side parking pose near a road point, or null
  parkingSpot(x, z) {
    const roads = this.game.roads
    if (!roads) return null
    return roads.parkingSpot(x, z, (b) => b.kind < 2 && !this.list.some(v => Math.abs(v.pos.x - b.x) + Math.abs(v.pos.z - b.z) < 9))
  }

  // host: abandoned cars far from everyone go; parked cars and traffic come from the traffic system
  populate(dt) {
    this.spawnT -= dt
    if (this.spawnT > 0) return
    this.spawnT = 0.5
    const g = this.game, players = g.playerList()
    for (let i = this.list.length - 1; i >= 0; i--) {
      const v = this.list[i]
      if (v.mission || v.ai || v.owner || v.occupants.some(Boolean)) continue
      let far = true
      for (const p of players) if (Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 190) { far = false; break }
      if (far) { g.net?.sendVehicleRemove(v); this.remove(v) }
    }
  }

  isMine(v) { return v.owner === (this.game.net?.id ?? null) || (v.owner === null && this.game.isHost) }

  update(dt) {
    const g = this.game, list = this.list, cam = g.camera.position
    const me = g.net?.id ?? null
    for (const v of list) {
      v.near = v.pos.distanceToSquared(cam) < 75 * 75
      for (let i = 0; i < v.occupants.length; i++) { const o = v.occupants[i]; if (o && !o.isPlayer && g.npcs.byId.get(o.id) !== o) v.occupants[i] = null }
      if (v.driver && v.driver === g.player && v.owner !== me) v.owner = me
      if (!this.isMine(v)) { v.interpolate(dt); continue }
      if (v.rail) continue // the traffic system moves it
      if (!v.settled) {
        // drop onto the real ground once the tile has streamed in
        v._setT = (v._setT ?? 0) - dt
        if (v._setT <= 0) {
          v._setT = 0.25
          if (g.world.ready(v.pos.x, v.pos.z, 20)) {
            const gr = g.world.ground(v.pos.x, v.pos.z, v.pos.y + 2.5, 8, _hit)
            if (gr) { v.pos.y = gr.y; v.settled = true; v.active = true; v.idle = 0.8 }
          }
        }
      }
      if (v.driver && v.driver === g.player) v.simulate(dt, g.carControl)
      else if (v.controller) { v.active = true; v.idle = 0; v.simulate(dt, v.controller.control(v, dt)) }
      else if (v.active) {
        v.simulate(dt, IDLE)
        if (v.vel.lengthSq() < 0.05 && v.grounded) { v.idle += dt; if (v.idle > 1) { v.active = false; v.vel.set(0, 0, 0); v.yawRate = 0; if (v.owner === me && !g.isHost) v.release = true } } else v.idle = 0
      }
    }
    // car against car, each pair once
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const v = list[i], o = list[j]
      if ((v.rail || !v.active) && (o.rail || !o.active)) continue
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, rr = v.halfLen + o.halfLen
      if (dx * dx + dz * dz > rr * rr || Math.abs(o.pos.y - v.pos.y) > 2) continue
      const vm = this.isMine(v), om = this.isMine(o)
      if (vm || om) this._contact(v, o, vm, om)
    }
    for (const v of list) v.syncVisual(dt)
    if (g.isHost) this.populate(dt)
  }

  // three spheres per car; momentum and spin are shared by mass
  _contact(v, o, vm, om) {
    let hitP = false, worst = 0
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const vo = i * (v.halfLen - v.radius), oo = j * (o.halfLen - o.radius)
      _p.set(0, 0, vo).applyQuaternion(v.quat).add(v.pos)
      _c.set(0, 0, oo).applyQuaternion(o.quat).add(o.pos)
      _n.subVectors(_p, _c); _n.y = 0
      const d = _n.length(), min = v.radius + o.radius
      if (d >= min || d < 1e-4) continue
      _n.multiplyScalar(1 / d)
      if (!hitP) { hitP = true; if (vm) this._wake(v); if (om) this._wake(o) }
      const iv = vm ? 1 / v.def.mass : 0, io = om ? 1 / o.def.mass : 0, sum = iv + io, pen = min - d
      v.pos.addScaledVector(_n, pen * iv / sum)
      o.pos.addScaledVector(_n, -pen * io / sum)
      const rel = (v.vel.x - o.vel.x) * _n.x + (v.vel.z - o.vel.z) * _n.z
      if (rel >= 0) continue
      const imp = -rel * 1.15 / sum
      if (vm) { v.vel.addScaledVector(_n, imp * iv); this._twist(v, vo, imp * iv, 1) }
      if (om) { o.vel.addScaledVector(_n, -imp * io); this._twist(o, oo, imp * io, -1) }
      if (-rel > worst) { worst = -rel; _own.x = _p.x; _own.y = _p.y; _own.z = _p.z }
    }
    if (!hitP) return
    for (const [a, b] of [[v, o], [o, v]]) if (worst > 0.8 || this.game.time - a.hit.t > 1) { a.hit.other = b; a.hit.impact = worst; a.hit.t = this.game.time }
    if (worst > 3) {
      if (vm) v.damage((worst - 3) * 14, o.driver)
      if (om) o.damage((worst - 3) * 14, v.driver)
      ;(vm ? v : o)._impact(_p.set(_own.x, _own.y + 0.5, _own.z), _n, worst)
    }
  }

  _wake(v) { v.active = true; v.idle = 0; if (v.rail) { v.rail = false; v.onWorld = false } }
  _twist(v, off, dv, sign) { v.yawRate = clamp(v.yawRate + sign * off * (_n.x * Math.cos(v.yaw) - _n.z * Math.sin(v.yaw)) * dv / (v.def.length * v.def.length / 9), -3.2, 3.2) }
}

const IDLE = { throttle: 0, steer: 0, handbrake: false }
