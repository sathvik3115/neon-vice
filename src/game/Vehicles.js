import { setCarLod } from '../vehicles/CarLOD.js'
import * as THREE from 'three'
import { setBender, carLooks, carShade, carProbe, createCarVisual, carTriangles, everyVehicleReady, getCarDef, listCars, disposeCarVisual } from '../vehicles/CarModels.js'
import { resolveSphere } from '../world/Collision.js'
import { SURF } from '../world/World.js'
import { t } from '../ui/i18n.js'
import { helper } from '../core/helper.js'
import './vehicles/strings.js'
import { BEACONS, defOf, doorFor } from './vehicles/kinds.js'
import { Damage, listen } from './vehicles/Damage.js'
import { Body } from './vehicles/Body.js'
import { Debris } from './vehicles/Debris.js'
import { Extras } from './vehicles/Extras.js'
import * as Bike from './vehicles/bike.js'
import * as Boat from './vehicles/boat.js'
import * as Heli from './vehicles/heli.js'
import * as Engine from './vehicles/Engine.js'

const UP = new THREE.Vector3(0, 1, 0)
const _f = new THREE.Vector3(), _u = new THREE.Vector3()
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3()
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _iq = new THREE.Quaternion()
const _hit = {}, _own = {}
const _wy = [0, 0, 0, 0], _wok = [false, false, false, false]
const MOVES = { bike: Bike, boat: Boat, heli: Heli }
const GEARS = [0.13, 0.28, 0.46, 0.68]
const _ray = new THREE.Raycaster(), _seen = []
const shown = (o, not) => { if (!o.visible || o === not) return; if (o.isMesh && !o.isInstancedMesh) _seen.push(o); for (const c of o.children) shown(c, not) }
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
    this.def = defOf(carId)
    this.kind = this.def.kind
    this.carId = carId
    this.color = color ?? this.def.colors[Math.floor(Math.random() * this.def.colors.length)]
    this.vis = createCarVisual(carId, { color: this.color })
    game.scene.add(this.vis)
    this.shade = game.quality.shadows ? carShade(this.vis) : null
    if (this.shade) game.renderer.shadowOnly(this.shade)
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
    this.radius = this.def.radius
    this.halfLen = this.def.length / 2
    this.beacon = BEACONS.has(carId)
    this.yawRate = 0
    this.rail = false          // moved along the road graph by the traffic system instead of by tyres
    this.ai = null             // the traffic agent that drives this car
    this.bay = null            // parking bay it stands in
    this.left = 0              // since when traffic has given it up; 0 again once a player has used it
    this.near = true
    this.burn = 0
    this.spinR = 0
    this.hit = { other: null, impact: 0, t: -99 }   // last collision with another car
    this._impT = 0
    this._sus = { pitch: 0, pv: 0, roll: 0, rv: 0, y: 0, vy: 0, live: false, sp: 0, yaw: 0, ax: 0, ay: 0, gy: 0, py: 0 }
    this._model = this.vis.children[0]
    this._ms = this._model.scale.y || 1
    this._wb = {}
    this._wk = Object.keys(this.def.wheels || {})
    for (const k of this._wk) { const w = this.vis.userData.wheels[k]; if (w) { w.rotation.order = 'YXZ'; this._wb[k] = w.position.y } }
    this.fuel = 0.45 + Math.random() * 0.55   // 0 empty to 1 full
    this.temp = 0              // engine, 1 = the water boils (vehicles/Engine.js)
    this.boiled = false
    this.gear = 0
    this.throttle = 0
    this.signal = 0            // blinkers: 1 left, 2 right, 3 both
    this.locked = false
    this.hotwire = false       // no key: the engine has to be started by hand
    this.alarm = 0
    this.hold = false          // cannot leave: starting grid
    this.lift = 0
    this.wreckT = 0
    this.dmg = new Damage(this)
    this.body = new Body(this)
    this.move = MOVES[this.kind] || null
    this.rebase()
    this.move?.init(this)
  }

  get indicator() { return this.alarm > 0 ? 3 : this.signal }
  // the pose the body rests in; flat tyres change it
  rebase() { const m = this._model; this._my = m.position.y; this._rx = m.rotation.x; this._rz = m.rotation.z }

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
    if (actor.isPlayer) this.left = 0
    actor.vel.set(0, 0, 0)
    if (seat === 0) { this.active = true; this.idle = 0; this.fallen = 0; if (!this.ai) this.signal = 0 }
    if (actor !== this.game.player) this.knock(seat)
    this.seated(actor, seat)
  }

  // also for people who are put at the wheel without getting in
  seated(actor, seat = 0) { if (this.kind === 'bike') Bike.mount(this, actor, seat) }

  // the door beside a seat opens and falls shut again
  knock(seat, side = seat % 2 === 0 ? 1 : -1, seconds = 0.55) { const n = doorFor(this.def, seat, side); if (n && this.near) this.body.door(n, 1, seconds); return n }

  removeOccupant(actor) {
    const i = this.occupants.indexOf(actor)
    if (i >= 0) { this.occupants[i] = null; if (actor !== this.game.player && actor.alive) this.knock(i) }
    if (this.kind === 'bike') Bike.dismount(this, actor)
    if (i === 0) { this.signal = 0; this.lightsOn = false }
    actor.vehicle = null
  }

  // where an actor leaving from a seat should stand
  exitPoint(seat, out) {
    const side = seat % 2 === 0 ? 1 : -1
    out.set(side * (this.def.width / 2 + 0.75), 0.15, this.def.seats[Math.min(seat, this.def.seats.length - 1)][2]).applyQuaternion(this.quat).add(this.pos)
    return out
  }

  // Bullets, blows by hand and blasts (never crashes: vehicles/Damage.js hears those from the physics). At nothing left the
  // engine is dead and may burn; only a single huge blast blows it up at once.
  damage(amount, by = null) {
    if (this.wrecked) return
    if (by) this.lastHitBy = by
    if (by && !by.isPlayer && amount < 60 && by.vis) this._npcShot(by, amount)
    if (this.dmg.wear(amount)) this.explode()
  }

  // people who shoot at a car have no exact point of impact: somewhere in the bodywork they face
  _npcShot(by, amount) {
    if (this.pos.distanceToSquared(this.game.camera.position) > 70 * 70) return
    by.chestPos(_c)
    _p.set((Math.random() - 0.5) * this.def.bodyWidth * 0.8, 0.35 + Math.random() * this.def.height * 0.55, (Math.random() - 0.5) * this.def.length * 0.85).applyQuaternion(this.quat).add(this.pos)
    this.hitRay(_c, _p, Math.min(1.5, amount / 25), true, true)
  }

  // a bullet flying from `from` towards `to`: mark, glass, lamp or tyre where it really strikes the body
  hitRay(from, to, power, mine, rough = false) {
    if (this.wrecked) return null
    _ray.ray.origin.copy(from)
    _ray.ray.direction.copy(to).sub(from).normalize()
    _ray.near = 0
    _ray.far = from.distanceTo(to) + this.def.length
    this.vis.position.copy(this.pos); this.vis.quaternion.copy(this.quat)
    this.vis.updateMatrixWorld(true)
    // what others shoot hits a simple body: the full one has thousands of faces
    const probe = rough && carProbe(this.vis)
    _seen.length = 0
    if (!probe) shown(this.vis, this.disc)
    const h = (probe ? _ray.intersectObject(probe, false) : _ray.intersectObjects(_seen, false))[0]
    if (!h) return null
    _n.copy(h.face.normal).transformDirection(h.object.matrixWorld)
    if (_n.dot(_ray.ray.direction) > 0) _n.negate()
    _iq.copy(this.quat).invert()
    _p.copy(h.point).sub(this.pos).applyQuaternion(_iq)
    _n.applyQuaternion(_iq)
    const d = mine ? this.dmg.shot(_p, power) : null
    if (h.object.material?.name !== 'glass' && !(d && (d.tyre >= 0 || d.glass))) this.dmg.mark(_p, _n)
    return d
  }

  explode() {
    if (this.wrecked) return
    this.wrecked = true
    this.wreckT = 0
    this.hp = 0
    this.alarm = 0
    this.vel.multiplyScalar(0.3)
    this.active = true; this.idle = 0
    this.char()
    this.dmg.blast(0.75)
    for (let i = 0; i < this.def.partNames.length; i++) if (Math.random() < 0.7) this.dmg._lose(i)
    if (!this.game.vehicles.isMine(this)) this.dmg.quiet = true
    this.game.onVehicleExploded(this)
  }

  // the fire went out by itself: a black shell, no explosion
  burnOut() {
    if (this.wrecked) return
    this.wrecked = true; this.wreckT = 0; this.hp = 0; this.alarm = 0
    this.active = true; this.idle = 0
    this.char()
    for (let i = 0; i < 4; i++) this.dmg.inj.glass[i] = 2
    this.dmg.changed()
    this.game.events.emit('vehicleBurnt', { vehicle: this })
  }

  char() { this.dmg.burnt = true; this.dmg.fire = 0; this.dmg.dirty = true }

  // what the engine delivers now: 0 without fuel, key or driver's luck
  engineOn(ctl) { return this.wrecked || this.sunk || this.fuel <= 0 || this.hotwire ? 0 : this.dmg.power * Engine.strength(this) }

  // fuel, heat and gear on the machine that simulates
  _engine(dt) {
    const t = this.throttle, def = this.def
    if (this.driver?.isPlayer || this.kind === 'heli') {
      const was = this.fuel
      // a tank lasts about nine minutes of full throttle, heavy vehicles have larger ones
      if (!this.hotwire && was > 0) this.fuel = Math.max(0, was - dt * (0.00018 + t * 0.0018) * (def.kind === 'heli' ? 1.2 : def.accel > 9 ? 1.35 : 1))
      if (was > 0 && this.fuel === 0) this.game.vehicles.onDry(this)
    }
    this.dmg.engine(dt, t)
    Engine.heat(this, dt)
    if (this.kind === 'boat' || this.kind === 'heli') { this.gear = null; return }
    const r = Math.abs(this.speed) / def.topSpeed
    if (this.speed < -0.5) this.gear = -1
    else if (!this.driver || (r < 0.01 && !t)) this.gear = 0
    else {
      let n = 1
      while (n < 5 && r > GEARS[n - 1] - (n < this.gear ? 0.03 : 0)) n++
      this.gear = n
    }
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
      const w = this.def.feet[i]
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
    _c.set(cz * def.track, this.kind === 'bike' ? 0 : (_wy[0] + _wy[2] - _wy[1] - _wy[3]) / 2, -sx * def.track).normalize()
    _n.crossVectors(_u, _c).normalize()
    _c.crossVectors(_n, _u).normalize()
    return out.setFromRotationMatrix(_m.makeBasis(_c, _n, _u))
  }

  // stand on the ground at the current x, z and yaw (for cars the traffic system moves itself)
  rest(dt) {
    const hits = this._probe()
    if (hits >= 3 && Math.abs(this.groundY - this.pos.y) < 1.6) {
      this.pos.y += (this.groundY + this.lift - this.pos.y) * Math.min(1, dt * 14)
      this.grounded = true
      this._tilt(hits, _q)
      if (this.kind === 'bike') Bike.pose(this, dt, _q)
      this.quat.slerp(_q, Math.min(1, dt * 10))
      return true
    }
    return false
  }

  // driver-side simulation; ctl = { throttle -1..1, steer -1..1 (left positive), handbrake }
  simulate(dt, ctl) {
    const g = this.game, def = this.def
    if (this.kind === 'boat' || this.kind === 'heli') { this.move.simulate(this, dt, ctl); this._engine(dt); return }
    if ((this._rdT = (this._rdT ?? 0) - dt) <= 0 || !this.onWorld) { this._rdT = 0.3; this.onWorld = g.world.ready(this.pos.x, this.pos.z, 24) }
    if (!this.onWorld && !this.ai) return
    const dead = this.wrecked || this.fallen, bike = this.kind === 'bike', power = this.engineOn(ctl), flat = this.dmg.flat
    // brakes work without an engine
    const drive = ctl.throttle * power, throttle = dead ? 0 : ctl.throttle * this.speed < -0.3 ? ctl.throttle : drive
    const hand = !!ctl.handbrake && !this.wrecked
    const steerIn = dead ? 0 : clamp(ctl.steer + this.dmg.pull * 0.11 * Math.min(1, Math.abs(this.speed) / 9), -1, 1)
    this.throttle = dead ? 0 : Math.abs(drive)
    this.brake = false

    const hits = this._probe(), groundY = this.groundY
    const inWater = groundY < -0.9 || (hits === 0 && this.pos.y < -0.5)
    const wasGrounded = this.grounded
    this.grounded = hits >= 2 && this.pos.y - groundY - this.lift < 0.3

    this.forward(_f)
    let vf = this.vel.x * _f.x + this.vel.z * _f.z
    // over the end of a ramp or a ledge: the nose has nothing under it, the car flies on along the slope
    if (!wasGrounded && this.vel.y > 0.5) this.grounded = false      // the rear wheels still pass the edge
    if (wasGrounded) {
      const rise = this._rise || 0, half = def.wheelBase / 2, front = hits < 4 ? -1e9 : (_wy[0] + _wy[1]) / 2, rear = hits < 4 ? this.pos.y : (_wy[2] + _wy[3]) / 2
      if (vf > 7 && rise > 0.07 && rear + rise * half * 2 - front > 0.55) this.grounded = false
      if (this.grounded) this._rise = hits < 4 ? 0 : (front - rear) / Math.hypot(front - rear, half * 2)
      else { if (vf > 7 && rise > 0.05) { this.vel.y = Math.min(14, vf * rise); this.pos.y = Math.max(this.pos.y, Math.min(this.pos.y + 0.7, rear + rise * half + this.lift)) } this._rise = 0 }
    }
    let vl = this.vel.x * _f.z - this.vel.z * _f.x
    this.burn = 0

    if (this.grounded) {
      const offroad = this.surf === SURF.grass || this.surf === SURF.sand || this.surf === SURF.dirt
      const wet = g.weather?.wetness ?? 0
      const mu = def.grip * (offroad ? 0.64 : 1) * (1 - 0.34 * wet) * (1 - 0.09 * flat)
      const top = def.topSpeed * (0.45 + 0.55 * power) * Math.max(0.35, 1 - 0.17 * flat * (bike ? 1.6 : 1))
      const av = Math.abs(vf)
      // engine and brakes, both limited by the tyres
      if (throttle > 0) {
        if (vf >= -0.5) {
          const pull = def.accel * throttle * (1 - Math.pow(Math.min(1, Math.max(0, vf) / top), 1.6)) * (offroad ? 0.78 : 1), max = 14 * mu
          vf += Math.min(pull, max) * dt
          // strong engines spin the rear wheels when pulling away
          if (ctl.throttle > 0.9 && throttle > 0.4 && vf < 10 && !bike && pull > max * 0.56) this.burn = 1 - vf / 10
        } else { vf = Math.min(0, vf + 18 * mu * def.stop * dt); this.brake = true }
      } else if (throttle < 0) {
        if (vf > 0.6) { vf = Math.max(0, vf + 24 * mu * def.stop * throttle * dt); this.brake = true }
        else vf += def.accel * 0.6 * throttle * (1 - Math.min(1, -vf / (top * 0.3))) * dt
      } else vf -= vf * 0.3 * dt + Math.sign(vf) * Math.min(av, 0.9 * dt)
      if (hand) { vf -= Math.sign(vf) * Math.min(Math.abs(vf), 8 * mu * dt); this.brake = true }
      if (this.fallen) { vf *= Math.exp(-1.7 * dt); vl *= Math.exp(-1.7 * dt) }
      if (flat) vf -= vf * 0.07 * flat * dt
      vf -= vf * Math.abs(vf) * 0.0011 * dt
      if (offroad) vf -= vf * 0.25 * dt
      if (inWater) { vf *= Math.exp(-3 * dt); vl *= Math.exp(-3 * dt) }
      _u.set(0, 0, 1).applyQuaternion(this.quat)
      if (Math.abs(_u.y) > 0.02 || throttle) vf -= GRAV_SLOPE * _u.y * dt

      // steering: heavy cars answer more slowly; past the grip limit the nose washes out, on the handbrake the tail comes round
      const light = clamp((2300 - def.mass) / 1300, def.heavy ? -0.5 : 0, 1)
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
      if (!wasGrounded) { if (this._fallV < -15) { this.damage((-this._fallV - 15) * 34); this._crumple(_p.copy(this.pos).addScaledVector(_f, this.halfLen), -this._fallV * 0.6) } this._sus.vy += clamp(this._fallV ?? 0, -9, 0) * 0.16; this._fallV = 0 }
      this.pos.y += (groundY + this.lift - this.pos.y) * Math.min(1, dt * 16)
      this._tilt(hits, _q)
      if (bike) Bike.pose(this, dt, _q, throttle)
      this.quat.slerp(_q, Math.min(1, dt * (bike ? 14 : 11)))
    } else {
      this.vel.y -= 24 * dt
      this._fallV = this.vel.y
      this.pos.y += this.vel.y * dt
      if (hits && this.pos.y < groundY) this.pos.y = groundY
      this.yaw = wrap(this.yaw + this.yawRate * dt)
      this.yawRate *= Math.exp(-0.6 * dt)
      _q.setFromAxisAngle(UP, this.yaw)
      if (bike) Bike.pose(this, dt, _q)
      this.quat.slerp(_q, Math.min(1, dt * (bike ? 4 : 1.5)))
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
    this._engine(dt)
  }

  // dent the body at a world point
  _crumple(point, dv) {
    this.dmg.impact(point, dv)
    if (this.kind === 'bike' && dv > 6.5) this.game.vehicles.throwRiders(this, dv)
  }

  // body against the world: spheres along the length
  _walls() {
    const r = this.radius, w = this.def, boat = this.kind === 'boat', heli = this.kind === 'heli'
    const h0 = boat ? w.waterline * 0.7 : heli ? 0.75 : this.kind === 'bike' ? 0.3 : 0.42
    for (const off of w.balls) {
      _c.set(0, h0 + r, off).applyQuaternion(this.quat).add(this.pos)
      const res = resolveSphere(this.game.world, _c, r)
      if (!res.hit) continue
      const h = Math.hypot(res.dx, res.dz)
      if (heli && res.dy < -0.02 && this.vel.y > 0) { this.vel.y = -1; this.pos.y += res.dy }
      if (h < 1e-4 || res.dy > h * 1.4) continue
      this.pos.x += res.dx; this.pos.z += res.dz
      _n.set(res.dx / h, 0, res.dz / h)
      const vn = this.vel.x * _n.x + this.vel.z * _n.z
      if (vn >= 0) continue
      this.vel.x -= _n.x * vn * 1.22; this.vel.z -= _n.z * vn * 1.22
      const impact = -vn
      // the end that touches is pushed away from the wall
      this.yawRate = clamp(this.yawRate + off * (_n.x * Math.cos(this.yaw) - _n.z * Math.sin(this.yaw)) * impact * 0.55 / (w.length * w.length / 9), -3, 3)
      _d.copy(_c).addScaledVector(_n, -r)
      if (impact > 2.4) this._crumple(_d, impact)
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
    if (this.kind === 'bike') { _u.set(1, 0, 0).applyQuaternion(this.quat); this.lean = Math.asin(clamp(_u.y, -1, 1)) } else if (this.kind === 'heli') { this.rotor += clamp((n.ro ?? this.rotor) - this.rotor, -dt, dt); this.grounded = Math.abs(n.v.y) < 0.2 } else if (this.kind === 'boat') this.plane += (clamp(this.speed / this.def.topSpeed * 2 - 0.5, 0, 1) - this.plane) * dt
    if (this.dmg.fire) this.dmg.fire = Math.max(0.01, this.dmg.fire - dt)
  }

  // body on its springs: dives, squats, leans and bobs over the wheels, for every car however it is moved
  _suspend(dt) {
    const s = this._sus
    if (this.move) return
    if (!this.near || dt <= 0) {
      if (s.live) { s.live = false; s.pitch = s.pv = s.roll = s.rv = 0; this._pose(0, 0, 0) }
      return
    }
    if (!s.live) { s.live = true; s.sp = this.speed; s.yaw = this.yaw; s.y = s.py = this.pos.y; s.vy = s.gy = 0; s.ax = s.ay = 0 }
    const k = Math.min(1, dt * 12)
    s.ax += (clamp((this.speed - s.sp) / dt, -20, 14) - s.ax) * k
    s.ay += (clamp(this.speed * wrap(this.yaw - s.yaw) / dt, -20, 20) - s.ay) * k
    s.sp = this.speed; s.yaw = this.yaw
    const soft = clamp((this.def.height - 0.9) / 1.1, 0.35, this.def.heavy ? 1.7 : 1.1)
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
    m.rotation.x = this._rx + pitch; m.rotation.z = this._rz + roll
    m.position.y = this._my + heave
    for (const k of this._wk) {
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
    const z2 = d2 * this.game.zoom, [a0, b0] = this.game.quality.car, big = this.def.heavy ? 1.2 : 1, was = this._lod ?? 0
    const n0 = a0 * big * (was > 0 ? 0.93 : 1), f0 = b0 * big * (was > 1 ? 0.95 : 1)
    const lod = this.driver === this.game.player ? 0 : Math.max(this.most ?? 1, z2 < n0 * n0 ? 0 : z2 < f0 * f0 ? 1 : 2)
    if (lod !== this._lod && setCarLod(this.vis, lod)) this._lod = lod
    this.vis.visible = d2 < (this.kind === 'heli' ? 420 * 420 : 260 * 260)
    // far away and not seen closely: wheels, springs and doors move every fourth frame
    this._late = (this._late || 0) + dt
    if (lod === 2 && !HOVER[this.kind] && (this._turn = (this._turn ?? Math.random() * 4 | 0) + 1) & 3 && this._late < 0.12) return
    dt = this._late; this._late = 0
    if (this.shade) { const f = this.game._focus; this.shade.userData.off = (this.pos.x - f.x) ** 2 + (this.pos.z - f.z) ** 2 > this.game.quality.carShade ** 2 }
    const w = this.vis.userData.wheels
    const a = this.steer * steerLock(this.def, this.speed)
    if (this.kind === 'bike') {
      const f = this.vis.userData.nodes.fork
      if (f) f.rotation.y = a * 0.8
      if (w.f) w.f.rotation.x = this.spin
      if (w.r) w.r.rotation.x += this.spinR
    } else for (const k of this._wk) {
      const wh = w[k]
      if (!wh) continue
      if (k[0] === 'f') { wh.rotation.x = this.spin; wh.rotation.y = a } else wh.rotation.x += this.spinR
    }
    this.spinR = 0
    if (dt > 0) {
      this._suspend(dt)
      this.move?.visual?.(this, dt)
      this.body.update(dt)
      if (this.temp > 0.75) Engine.steam(this, dt)
    }
  }

  // is a world point inside the body footprint (with margin)?
  contains(p, margin = 0.3) {
    _iq.copy(this.quat).invert()
    _d.subVectors(p, this.pos).applyQuaternion(_iq)
    return Math.abs(_d.x) < this.def.width / 2 + margin && Math.abs(_d.z) < this.halfLen + margin && _d.y > -0.6 && _d.y < (this.kind === 'heli' ? 2.4 : this.def.height) + 0.4 ? _d : null
  }

  state() {
    const p = this.pos, q = this.quat, v = this.vel, d = this.driver, m = this.dmg, doors = this.body.bits
    const s = {
      id: this.id, c: this.carId, col: this.color, p: [r2(p.x), r2(p.y), r2(p.z)], q: [r4(q.x), r4(q.y), r4(q.z), r4(q.w)], v: [r2(v.x), r2(v.y), r2(v.z)],
      st: r2(this.steer), hp: Math.round(this.hp), o: this.owner, w: this.wrecked ? 1 : 0, sr: this.sirenOn ? 1 : 0,
      b: this.brake ? 1 : 0, a: this.ai || this.aiCar ? 1 : 0, d: d && !d.isPlayer ? d.id : 0,
      f: r2(this.fuel),
    }
    if (m.any) s.x = m.pack()
    if (m.fire) { s.fi = r2(m.fire); if (m.boom) s.fb = 1 }
    if (doors) s.dr = doors
    if (this.signal) s.in = this.signal
    if (this.temp > 0.75) s.tp = this.boiled ? 2 : r2(this.temp)
    if (this.locked) s.lk = 1
    if (this.hotwire) s.hw = 1
    if (this.alarm > 0) s.al = Math.ceil(this.alarm)
    if (this.rotor) s.ro = r2(this.rotor)
    if (this.throttle && !this.ai) s.th = r2(this.throttle)
    return s
  }

  applyState(s) {
    if (!this.net) this.net = { p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), st: 0, age: 0 }
    this.net.p.fromArray(s.p); this.net.q.fromArray(s.q); this.net.v.fromArray(s.v); this.net.st = s.st; this.net.age = 0; this.net.ro = s.ro || 0
    if (s.hp < this.hp - 0.5 || s.hp > this.hp) this.hp = s.hp
    this.owner = s.o
    this.sirenOn = !!s.sr
    this.brake = !!s.b
    this.aiCar = !!s.a
    // drivers of traffic are NPCs: seat the mirrored one, unless a player here has just pulled them out
    const d = this.driver
    if (!d?.isPlayer && !(this.game.time - (this.ejectedAt ?? -9) < 1.5)) {
      const n = s.d ? this.game.npcs.byId.get(s.d) : null
      if (n && n !== d && n.alive) { if (d) this.removeOccupant(d); if (n.vehicle) n.vehicle.removeOccupant(n); this.occupants[0] = n; n.vehicle = this; n.seat = 0; this.seated(n) } else if (!s.d && d) this.removeOccupant(d)
    }
    this.fuel = s.f ?? this.fuel
    this.signal = s.in || 0
    this.locked = !!s.lk
    this.hotwire = !!s.hw
    this.throttle = s.th || 0
    this.boiled = s.tp === 2; this.temp = this.boiled ? 1 : s.tp || Math.min(this.temp, 0.7)
    if (!s.al) this.alarm = 0; else if (!(this.alarm > 0)) this.alarm = s.al
    this.body.bits = s.dr || 0
    const seen = this._told, key = s.x ? s.x.join() : ''
    if (key !== (seen ?? '')) { this._told = key; if (s.x) this.dmg.unpack(s.x, seen === undefined); else this.dmg.repair() }
    if (seen === undefined) this._told = key
    this.dmg.fire = s.fi || 0; this.dmg.boom = !!s.fb; this.dmg.fireAll = s.fi ? Math.max(this.dmg.fireAll, s.fi) : 0
    if (s.w && !this.wrecked) { this.wrecked = true; this.wreckT = 30; this.char() }
  }

  dispose() {
    for (const o of this.occupants) if (o) { if (this.kind === 'bike') Bike.dismount(this, o); o.vehicle = null }
    this.body.dispose()
    this.dmg.dispose()
    if (this.kind === 'heli') Heli.dispose(this)
    if (this.shade) this.game.renderer.stand.delete(this.shade)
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
    setBender((type, job) => helper.run(type, job))
    this.debris = new Debris(game)
    // what drives or walks hides nothing (core/Behind.js)
    if (game.renderer?.behind) game.renderer.behind.movers = (mark) => {
      const c = game.camera.position
      for (const v of this.list) {
        const s = Math.max(Math.abs(v.speed), v.vel.length()), room = 0.3 + s * 0.1
        if (s > 0.25 && v.pos.distanceToSquared(c) < 6400) mark(v.pos.x, v.pos.y + v.def.height / 2 + 0.2, v.pos.z, v.def.width / 2 + room, v.def.height / 2 + 0.1, v.halfLen + room, Math.sin(v.yaw), Math.cos(v.yaw))
      }
      for (const p of game.targets()) if (!p.vehicle && p.vel.lengthSq() > 0.04 && p.pos.distanceToSquared(c) < 900) mark(p.pos.x, p.pos.y + 1.05, p.pos.z, 0.75, 0.95, 0.75, 0, 1)
    }
    this.timeScale = 1          // below 1 all vehicles move in slow motion (stunt jumps, alone only)
    this.wakes = []
    this.extras = new Extras(game)   // started and stopped by the traffic system
    this.deaf = listen(game)         // damage from contacts
    game.events.on('vehicleExploded', ({ vehicle }) => this._chain(vehicle))
    game.events.on('shot', (e) => this.onShot(e.from, e.to, e.weapon, e.by))
  }

  spawn(carId, x, y, z, yaw, opts = {}) {
    const id = opts.id || 'v' + (++this.seq) + (this.game.net?.short || '')
    // Special kinds load behind the ordinary cars: until then an ordinary one stands in for them.
    const want = getCarDef(carId) ? null : carId
    if (want) carId = this.randomCarId()
    const v = new Vehicle(this.game, id, carId, opts.color)
    v.place(x, y, z, yaw)
    v.mission = !!opts.mission
    this.list.push(v)
    this.byId.set(id, v)
    if (want && !this.game.isHost) everyVehicleReady().then(() => { if (this.byId.get(id) === v && getCarDef(want)) this._swap(v, want) })
    return v
  }

  _swap(v, carId) {
    const s = v.state(), n = new Vehicle(this.game, v.id, carId, v.color), i = this.list.indexOf(v)
    n.place(v.pos.x, v.pos.y, v.pos.z, v.yaw)
    n.applyState(s)
    n.mission = v.mission
    v.occupants.forEach((a, k) => { if (!a || k >= n.occupants.length) return; v.removeOccupant(a); n.occupants[k] = a; a.vehicle = n; a.seat = k; n.seated(a, k) })
    this.list[i] = n
    this.byId.set(n.id, n)
    v.dispose()
  }

  remove(v) {
    const i = this.list.indexOf(v)
    if (i >= 0) this.list.splice(i, 1)
    this.byId.delete(v.id)
    v.dispose()
  }

  clear() { for (const v of [...this.list]) this.remove(v); this.debris.clear(); for (const w of this.wakes.splice(0)) w.dispose() }

  // distance to the bodywork, seen from above
  distance(v, pos) {
    _iq.copy(v.quat).invert()
    _d.subVectors(pos, v.pos).applyQuaternion(_iq)
    return Math.hypot(Math.max(0, Math.abs(_d.x) - v.def.bodyWidth / 2), Math.max(0, Math.abs(_d.z) - (v.kind === 'heli' ? 2.2 : v.halfLen)))
  }

  nearest(pos, maxDist) {
    let best = null, bd = Math.min(maxDist, 2.6)
    for (const v of this.list) {
      if (v.wrecked || v.sunk || Math.abs(v.pos.x - pos.x) + Math.abs(v.pos.z - pos.z) > 16 || Math.abs(v.pos.y - pos.y) > (v.kind === 'boat' ? 4.4 : 2.5)) continue
      const d = this.distance(v, pos)
      if (d < bd) { bd = d; best = v }
    }
    return best
  }

  // ---- damage and care ------------------------------------------------------------------
  // everything whole again, as a garage does it
  repair(v) {
    if (v.wrecked) return false
    v.hp = 1000
    v.temp = Math.min(v.temp, 0.4); v.boiled = false; v.warned = false
    v.dmg.repair()
    v._told = ''
    v.active = true; v.idle = 0
    this.game.audio?.play('repair', { pos: v.pos })
    return true
  }

  // amount 0..1 of a tank; returns what went in
  refuel(v, amount = 1) { const was = v.fuel; v.fuel = clamp(was + amount, 0, 1); v.active = true; v.idle = 0; return v.fuel - was }

  // last: seconds before it blows up
  onFire(v, last = false) {
    const g = this.game
    v.active = true; v.idle = 0
    if (last) { g.audio?.play('steam', { pos: v.pos, volume: 1 }); if (g.player?.vehicle === v || g.player?.pos.distanceTo(v.pos) < 12) g.ui.hud.notify(t('veh.blow'), 'warn'); g.events.emit('vehicleBlowing', { vehicle: v, seconds: v.dmg.fire }); return }
    g.events.emit('vehicleFire', { vehicle: v, seconds: v.dmg.fire })
    if (g.player?.vehicle === v) g.ui.hud.notify(t('veh.fire'), 'warn')
  }

  onDry(v) { this.game.events.emit('fuelEmpty', { vehicle: v }); if (this.game.player?.vehicle === v) this.game.ui.hud.notify(t('veh.dry'), 'warn') }

  // a wreck damages and shoves what stands next to it
  _chain(w) {
    for (const v of this.list) {
      if (v === w || v.wrecked || !this.isMine(v)) continue
      const d = this.distance(v, w.pos)
      if (d > 8 || Math.abs(v.pos.y - w.pos.y) > 4) continue
      const k = 1 - d / 8
      v.dmg.blast(k * 0.45)
      _p.subVectors(v.pos, w.pos).setY(0).normalize()
      this._wake(v)
      v.vel.addScaledVector(_p, k * 7 * Math.min(1, 1600 / v.def.mass))
      v.yawRate += (Math.random() - 0.5) * 2 * k
      v.damage(Math.min(590, k * 720), w.lastHitBy)
    }
  }

  // Every machine marks the body it sees; the one that owns the vehicle decides what broke.
  onShot(from, to, weapon, by) {
    for (const v of this.list) {
      if (v.wrecked || v === by?.vehicle || v.pos.distanceToSquared(to) > (v.halfLen + 2) ** 2 || v.pos.distanceToSquared(this.game.camera.position) > 160 * 160) continue
      _c.copy(to)
      if (!v.contains(_c, 0.25)) continue
      _p.subVectors(to, from)
      if (_p.lengthSq() < 0.01) continue
      _p.multiplyScalar(1 + 0.5 / _p.length()).add(from)
      v.hitRay(from, _c.copy(_p), Math.min(1.6, (weapon?.dmg ?? 25) * (weapon?.pellets ? 2 : 1) / 25), this.isMine(v), !by?.isPlayer)
      return
    }
  }

  // off the motorcycle, over the handlebars
  throwRiders(v, dv) {
    const g = this.game
    v.fallen = Math.random() < 0.5 ? 1 : -1
    for (const a of [...v.occupants]) {
      if (!a) continue
      _u.copy(v.vel).multiplyScalar(0.4); v.forward(_f); _u.addScaledVector(_f, dv * 0.55); _u.y = 2.4 + dv * 0.12
      if (a === g.player) g.local.entry.thrown(_u, dv)
      else if (!a.isPlayer && g.isHost) {
        const ag = v.ai
        if (ag && ag.npc === a) { ag.npc = null; g.traffic?.drop(ag) }
        v.removeOccupant(a)
        a.brain = null; a.driver = false
        a.pos.copy(v.pos).y += 0.5
        a.vel.copy(_u)
        g.hurt(a, dv * 3.5, { by: v.hit.other?.driver || null, dir: _n.copy(_u).normalize(), zone: 'torso', weapon: 'car' })
        g.knockDown?.(a, _u)
      }
    }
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
    // after a long fight the streets fill up with cars left by their drivers: the oldest goes while nobody looks
    let old = null, n = 0
    for (const v of this.list) if (v.left && !v.bay && !v.ai && !v.mission && !v.owner && !v.occupants.some(Boolean)) {
      n++
      if ((!old || v.left < old.left) && players.every(p => Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) > 45) && !g.traffic?.seen?.(v.pos.x, v.pos.y + 1, v.pos.z)) old = v
    }
    if (old && n > g.quality.cars) { g.net?.sendVehicleRemove(old); this.remove(old) }
  }

  warm() { return carLooks() }

  isMine(v) { return v.owner === (this.game.net?.id ?? null) || (v.owner === null && this.game.isHost) }

  update(dt) {
    dt *= this.timeScale
    const g = this.game, list = this.list, cam = g.camera.position
    const me = g.net?.id ?? null
    for (const v of list) {
      v.near = v.pos.distanceToSquared(cam) < 75 * 75
      for (let i = 0; i < v.occupants.length; i++) { const o = v.occupants[i]; if (o && !o.isPlayer && g.npcs.byId.get(o.id) !== o) v.occupants[i] = null }
      if (v.driver && v.driver === g.player && v.owner !== me) v.owner = me
      if (!this.isMine(v)) { v.interpolate(dt); continue }
      if (v.rail) { if (v.dmg.fire) v.dmg.engine(dt, 0); continue } // the traffic system moves it
      if (v.dmg.fire && !v.active) v.active = true
      if (v.kind === 'boat') {
        if (v.driver && v.driver === g.player) v.simulate(dt, v.hold ? IDLE : g.carControl)
        else if (v.controller) v.simulate(dt, v.controller.control(v, dt))
        else if (v.active && (v.vel.lengthSq() > 0.02 || v.dmg.fire || v.wrecked)) v.simulate(dt, IDLE)
        else { v.active = false; v.vel.set(0, 0, 0); v.speed = 0; if (v.near) Boat.float(v, dt); if (v.owner === me && !g.isHost) v.release = true }
        continue
      }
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
      // held on a starting grid: the engine may roar, the car stays
      if (v.hold) { v.simulate(dt, v.kind === 'heli' ? IDLE : HELD); v.throttle = Math.abs(g.carControl.throttle) } else if (v.driver && v.driver === g.player) v.simulate(dt, v.kind === 'heli' ? this._stick(g) : g.carControl)
      else if (v.controller) { v.active = true; v.idle = 0; v.simulate(dt, v.controller.control(v, dt)) }
      else if (v.active) {
        v.simulate(dt, IDLE)
        if (v.vel.lengthSq() < 0.05 && v.grounded && !v.dmg.fire && !v.dmg.heat && !(v.rotor > 0)) { v.idle += dt; if (v.idle > 1) { v.active = false; v.vel.set(0, 0, 0); v.yawRate = 0; if (v.owner === me && !g.isHost) v.release = true } } else v.idle = 0
      }
    }
    // car against car, each pair once
    let free = 0
    for (const v of list) if (v._free = !v.rail && v.active) free++
    if (free) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const v = list[i], o = list[j]
      if (!v._free && !o._free) continue
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, rr = v.halfLen + o.halfLen
      if (!(dx * dx + dz * dz <= rr * rr) || Math.abs(o.pos.y - v.pos.y) > 2 || (v.sunk || o.sunk)) continue
      const vm = this.isMine(v), om = this.isMine(o)
      if (vm || om) this._contact(v, o, vm, om)
    }
    this._detail()
    for (const v of list) v.syncVisual(dt)
    this._repaint(dt)
    this.debris.update(dt)
    this._wakes(dt)
    this.extras.update(dt)
    if (g.isHost) this.populate(dt)
  }

  // Vehicles share an amount of triangles per level: the nearest in view get the full model, then the middle one, the
  // rest the simplest. One behind a house gets that too, which keeps its shadow.
  _detail() {
    const g = this.game, c = g.camera, e = c.matrixWorld.elements, B = g.renderer.behind, near = this._near ??= []
    const zoom = 1.25 / Math.sqrt(g.zoom), first = g.quality.car[0] * zoom, second = g.quality.car[1] * zoom
    const side = Math.sqrt(1 + (1 + c.aspect ** 2) / c.projectionMatrix.elements[5] ** 2), wide = Math.cos(Math.min(1.5, Math.acos(1 / side) + 0.2))
    near.length = 0
    for (const v of this.list) {
      const x = v.pos.x - e[12], y = v.pos.y - e[13], z = v.pos.z - e[14], d = Math.sqrt(x * x + z * z), r = v.halfLen + 0.4 + Math.abs(v.speed) * 0.1
      const hid = !!B && d > r + 2 && d < 260 && B.hides(v.pos.x - r, v.pos.y - 0.3, v.pos.z - r, v.pos.x + r, v.pos.y + v.def.height + 0.4, v.pos.z + r) === 16
      if (d > second || hid) { v.most = 2; continue }
      // out of the picture: what is there now will do
      if (d > r + 2 && -(x * e[8] + y * e[9] + z * e[10]) < Math.sqrt(d * d + y * y) * wide - r) continue
      v._r = d
      v._d = v.driver === g.player ? -1 : d * (v.most === 0 ? 0.85 : v.most === 1 ? 0.95 : 1)
      near.push(v)
    }
    near.sort(closer)
    let [full, middle] = g.quality.carTris
    for (let i = 0; i < near.length; i++) {
      const v = near[i], n = carTriangles(v.vis, 0), m = carTriangles(v.vis, 1)
      if (!i || (v._r < first && full >= n)) { v.most = 0; if (v._r < first) full -= n } else if (middle >= m) { v.most = 1; middle -= m } else v.most = 2
    }
  }

  // helicopter: jump climbs, crouch or sprint descends; on a touch screen holding back while hovering descends too
  _stick(g) {
    const c = g.carControl, s = STICK, d = g.input.down
    s.throttle = c.throttle; s.steer = c.steer
    s.up = c.handbrake ? 1 : 0
    s.down = d.has('crouch') || g.input._snap?.crouch ? 1 : 0
    if (g.input.touch?.active && c.throttle < -0.6 && g.player.vehicle.speed < 3) { s.down = 1; s.throttle = 0 }
    return s
  }

  // Bending happens in a worker: one vehicle a frame, the nearest first, and each at most four times a second.
  _repaint() {
    const now = this.game.time, cam = this.game.camera.position
    let best = null, bd = 260 * 260
    for (const v of this.list) if (v.dmg.dirty && now - (v._paintT ?? -9) > 0.25) { const d = v.pos.distanceToSquared(cam); if (d < bd) { bd = d; best = v } }
    if (best) { best._paintT = now; best.dmg.apply() }
    for (const v of this.list) if (v.dmg.waiting) v.dmg.bent()
  }

  _wakes(dt) {
    let i = 0
    for (const v of this.list) {
      if (v.kind !== 'boat' || i >= 3 || v.pos.distanceToSquared(this.game.camera.position) > 220 * 220 || (Math.abs(v.speed) < 1.5 && !v.wake)) continue
      if (!v.wake) { v.wake = this.wakes.find(w => !w.boat); if (!v.wake) { if (this.wakes.length >= 3) continue; this.wakes.push(v.wake = new Boat.Wake(this.game)) } v.wake.boat = v; v.wake.n = 0 }
      i++
    }
    for (const w of this.wakes) {
      if (!w.boat) continue
      if (!this.byId.has(w.boat.id)) { w.boat = null; w.n = 0; w.mesh.visible = false; continue }
      w.update(dt, w.boat)
      if (!w.n && Math.abs(w.boat.speed) < 1.5) { w.boat.wake = null; w.boat = null }
    }
  }

  // spheres along both bodies; momentum and spin are shared by mass
  _contact(v, o, vm, om) {
    let hitP = false, worst = 0
    for (const vo of v.def.balls) for (const oo of o.def.balls) {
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
      if (-rel > worst) { worst = -rel; _own.x = _p.x; _own.y = _p.y; _own.z = _p.z; _own.nx = _n.x; _own.nz = _n.z }
    }
    if (!hitP) return
    for (const [a, b] of [[v, o], [o, v]]) if (worst > 0.8 || this.game.time - a.hit.t > 1) { a.hit.other = b; a.hit.impact = worst; a.hit.t = this.game.time }
    if (worst > 2.4) {
      // the lighter one takes more of the blow
      const mv = v.def.mass, mo = o.def.mass, kv = 2 * mo / (mv + mo), ko = 2 * mv / (mv + mo), nx = _own.nx, nz = _own.nz, r = v.radius
      const x = _own.x - nx * r, y = _own.y + 0.5, z = _own.z - nz * r
      if (vm) v._crumple(_d.set(x, y, z), worst * Math.min(1.25, 0.55 * kv + 0.2))
      if (om) o._crumple(_d.set(x, y, z), worst * Math.min(1.25, 0.55 * ko + 0.2))
      if (worst > 3) {
        if (vm) v.damage((worst - 3) * 14 * kv, o.driver)
        if (om) o.damage((worst - 3) * 14 * ko, v.driver)
        ;(vm ? v : o)._impact(_p.set(_own.x, y, _own.z), _n.set(nx, 0, nz), worst)
      }
    }
  }

  _wake(v) { v.active = true; v.idle = 0; if (v.rail) { v.rail = false; v.onWorld = false } }
  _twist(v, off, dv, sign) { v.yawRate = clamp(v.yawRate + sign * off * (_n.x * Math.cos(v.yaw) - _n.z * Math.sin(v.yaw)) * dv / (v.def.length * v.def.length / 9), -3.2, 3.2) }
}

const HOVER = { heli: 1, boat: 1, bike: 1 }
const HELD = { throttle: 0, steer: 0, handbrake: true }
const closer = (a, b) => a._d - b._d
const IDLE = { throttle: 0, steer: 0, handbrake: false }
const STICK = { throttle: 0, steer: 0, up: 0, down: 0 }
