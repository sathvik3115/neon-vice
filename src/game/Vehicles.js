import { setCarLod } from '../vehicles/CarLOD.js'
import * as THREE from 'three'
import { setBender, carLooks, carShade, carProbe, createCarVisual, carTriangles, getCarDef, listCars, disposeCarVisual } from '../vehicles/CarModels.js'
import { contacts } from '../physics/contacts.js'
import { Physics } from '../physics/world.js'
import { steerLock } from '../physics/car.js'
import { SURF } from '../world/World.js'
import { t } from '../ui/i18n.js'
import { helper } from '../core/helper.js'
import './vehicles/strings.js'
import { BEACONS, defOf, doorFor } from './vehicles/kinds.js'
import { Damage, listen } from './vehicles/Damage.js'
import { Body } from './vehicles/Body.js'
import { Motion, NEAR } from './vehicles/Motion.js'
import { Debris } from './vehicles/Debris.js'
import { Extras } from './vehicles/Extras.js'
import * as Bike from './vehicles/bike.js'
import * as Boat from './vehicles/boat.js'
import * as Heli from './vehicles/heli.js'
import * as Plane from './vehicles/plane.js'
import * as Machine from './vehicles/machine.js'
import * as Engine from './vehicles/Engine.js'

const UP = new THREE.Vector3(0, 1, 0)
const _f = new THREE.Vector3(), _u = new THREE.Vector3()
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3()
const _wy = [0, 0, 0, 0], _m = new THREE.Matrix4()
const _q = new THREE.Quaternion(), _iq = new THREE.Quaternion()
const _hit = {}
const MOVES = { bike: Bike, boat: Boat, heli: Heli, plane: Plane }
// what flies: helicopters and aeroplanes
const AIR = { heli: 1, plane: 1 }
const _ray = new THREE.Raycaster(), _seen = []
const shown = (o, not) => { if (!o.visible || o === not) return; if (o.isMesh && !o.isInstancedMesh) _seen.push(o); for (const c of o.children) shown(c, not) }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const r2 = (n) => Math.round(n * 100) / 100, r4 = (n) => Math.round(n * 1e4) / 1e4
const wrap = (a) => (a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a)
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
    this.vis.userData.onDress = () => this._dressed()   // a stand-in gives way to the real model
    game.scene.add(this.vis)
    this.shade = null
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
    this.rail = false          // moved along the road graph by the traffic system instead of by tyres
    this.ai = null             // the traffic agent that drives this car
    this.bay = null            // parking bay it stands in
    this.left = 0              // since when traffic has given it up; 0 again once a player has used it
    this.near = true
    this.burn = 0
    this.spinR = 0
    this.hit = { other: null, impact: 0, t: -99 }   // last collision with another car
    this._impT = 0
    this.acc = { ax: 0, ay: 0 }      // m/s2 forward and to the left
    this.angVel = new THREE.Vector3()
    this.rpm = 0; this.shift = 0
    this._wk = Object.keys(this.def.wheels || {})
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
    this.wreckT = 0
    this.dmg = new Damage(this)
    this.body = new Body(this)
    this.move = MOVES[this.kind] || null
    this.motion = new Motion(this)
    this.wheels = this.motion.car?.wheels || []
    this._dressed()
    this.move?.init(this)
  }

  // what is kept of the model that stands for this vehicle
  _dressed() {
    const g = this.game
    if (this.shade) g.renderer.stand.delete(this.shade)
    this.shade = g.quality.shadows ? carShade(this.vis) : null
    if (this.shade) g.renderer.shadowOnly(this.shade)
    this._model = this.vis.userData.rt.model
    this._ms = this._model.scale.y || 1
    this._wb = {}
    for (const k of this._wk) { const w = this.vis.userData.wheels[k]; if (w) { w.rotation.order = 'YXZ'; this._wb[k] = w.position.y } }
    this.dmg.holes?.dispose(); this.dmg.holes = null
    this.rebase()
  }

  get indicator() { return this.alarm > 0 ? 3 : this.signal }
  // the pose the body rests in; flat tyres change it
  rebase() { const m = this._model; this._my = m.position.y; this._rx = m.rotation.x; this._rz = m.rotation.z }

  // the body in the physics, and how fast it turns about the vertical
  get rb() { return this.motion.rb }
  get yawRate() { return this.motion.rb.V[4] }
  set yawRate(w) { this.motion.rb.V[4] = w }

  get driver() { return this.occupants[0] || null }
  forward(out) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)) }

  place(x, y, z, yaw) {
    this.motion.put(x, y, z, yaw)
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
    if (seat === 0) { this.active = true; this.idle = 0; if (this.fallen) this._pickUp(); if (!this.ai) this.signal = 0 }
    if (actor !== this.game.player) this.knock(seat)
    this.seated(actor, seat)
  }

  // also for people who are put at the wheel without getting in
  seated(actor, seat = 0) { if (this.kind === 'bike') Bike.mount(this, actor, seat) }

  // a motorcycle that lay on its side
  _pickUp() { this.fallen = 0; const c = this.motion.car; if (c && !c.spec.quad && c.body.R[4] < 0.8) this.motion.put(this.pos.x, this.pos.y + 0.05, this.pos.z, this.yaw) }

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
    out.set(side * (this.def.width / 2 + 0.75), 0.15, this.def.seats[Math.min(seat, this.def.seats.length - 1)][2])
    // out of a car on its side or roof one climbs level with the street
    if (this.rb.R[4] < 0.6 && this.kind !== 'bike') out.applyAxisAngle(UP, this.yaw).add(this.pos).setY(this.rb.gy - this.rb.ay + 0.2); else out.applyQuaternion(this.quat).add(this.pos)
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
  // of no use to anybody any more: burnt, sunk, or with an engine that is finished
  get lost() { return this.wrecked || !!this.sunk || this.dmg.dead }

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
    if (this.driver?.isPlayer || AIR[this.kind]) {
      const was = this.fuel
      // a tank lasts about nine minutes of full throttle, heavy vehicles have larger ones
      if (!this.hotwire && was > 0) this.fuel = Math.max(0, was - dt * (0.00018 + t * 0.0018) * (def.kind === 'heli' ? 1.2 : def.accel > 9 ? 1.35 : 1))
      if (was > 0 && this.fuel === 0) this.game.vehicles.onDry(this)
    }
    this.dmg.engine(dt, t)
    Engine.heat(this, dt)
    if (this.kind === 'boat' || AIR[this.kind]) this.gear = null
  }

  // height of the drivable ground under a point: real geometry where it is loaded, the road graph and map grid elsewhere
  _ground(x, z) {
    if (this.near && this.onWorld) return this.game.world.ground(x, z, this.pos.y + 1.1, 3.2, _hit)
    const h = this.game.nav.heightAt(x, z)
    _hit.y = h !== null && Math.abs(h - this.pos.y) < 1.2 ? h : this.pos.y
    _hit.surf = SURF.road
    return _hit
  }

  // stand on the ground at the current x, z and yaw (for cars the traffic system moves itself)
  rest(dt) {
    let hits = 0, sum = 0
    const Y = _wy
    for (let i = 0; i < 4; i++) {
      const w = this.def.feet[i]
      _p.set(w[0], 0, w[2]).applyQuaternion(this.quat).add(this.pos)
      const g = this._ground(_p.x, _p.z)
      if (g) { Y[i] = g.y; hits++; sum += g.y; if (i === 0) this.surf = g.surf }
    }
    if (hits < 4 || !(Math.abs(sum / 4 - this.pos.y) < 1.6)) return false
    this.pos.y += (sum / 4 - this.pos.y) * Math.min(1, dt * 14)
    this.grounded = true
    const def = this.def, sx = Math.sin(this.yaw), cz = Math.cos(this.yaw)
    _u.set(sx * def.wheelBase, (Y[0] + Y[1] - Y[2] - Y[3]) / 2, cz * def.wheelBase).normalize()
    _c.set(cz * def.track, this.kind === 'bike' ? 0 : (Y[0] + Y[2] - Y[1] - Y[3]) / 2, -sx * def.track).normalize()
    _n.crossVectors(_u, _c).normalize(); _c.crossVectors(_n, _u).normalize()
    _q.setFromRotationMatrix(_m.makeBasis(_c, _n, _u))
    if (this.kind === 'bike') Bike.pose(this, dt, _q)
    this.quat.slerp(_q, Math.min(1, dt * 10))
    return true
  }

  // what the driver wants, once a frame; ctl = { throttle -1..1, steer -1..1 (left positive), handbrake }. The physics does the rest.
  simulate(dt, ctl) {
    if (this.kind === 'boat' || AIR[this.kind]) { this.move.simulate(this, dt, ctl); this._engine(dt); return }
    const c = this.motion.car
    c.ctl = ctl; c.dead = this.wrecked; c.wet = this.game.weather?.wetness ?? 0; c.act = this.dmg.drive
    c.power = this.engineOn(ctl)
    c.parked = !this.driver && !this.controller && !this.fallen && !this.game.systems.get('ropes')?.towedBy?.(this)      // what is towed rolls
    c.ridden = this.kind === 'bike' && !!(this.driver || this.ai) && !this.fallen
    c.fallen = !!this.fallen
    this._engine(dt)
  }

  // the physics has moved us
  _moved(dt) {
    const c = this.motion.car
    if (!c) return
    this.angVel.set(c.body.V[3], c.body.V[4], c.body.V[5])
    if (c.sink > 0 && this.pos.y < -0.7 && !this.sunk) { this.sunk = true; this.game.onVehicleSunk(this) }
    if (this.kind === 'bike' && !this.fallen && !c.spec.quad && c.body.R[4] < 0.35) this.game.vehicles.throwRiders(this, 3)
    // on its roof or its side and still
    this.over = c.body.R[4] < 0.45 && this.kind !== 'bike' && this.vel.lengthSq() < 0.6 ? (this.over || 0) + dt : 0
  }

  // run into, by something heavy: nobody leads it along a line any more. False when that is not ours to decide
  onTouched() {
    if (!this.game.vehicles.isMine(this)) return false
    this.game.vehicles._wake(this)
    this.onWorld = true
    this.motion.set(this.motion.car ? 'full' : 'own')
    return true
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
    if (n.age < 0.6) {
      n.p.addScaledVector(n.v, dt)
      const w = n.w, a = w.length() * dt
      if (a > 1e-4 && a < 1) n.q.premultiply(_q.setFromAxisAngle(_f.copy(w).normalize(), a))
    }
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
    if (this.kind === 'bike') { _u.set(1, 0, 0).applyQuaternion(this.quat); this.lean = Math.asin(clamp(_u.y, -1, 1)) } else if (this.kind === 'heli') { this.rotor += clamp((n.ro ?? this.rotor) - this.rotor, -dt, dt); this.grounded = Math.abs(n.v.y) < 0.2 } else if (this.kind === 'plane') { this.pw = n.ro || 0; this.grounded = Math.abs(n.v.y) < 0.2 && Math.abs(this.speed) < 24 } else if (this.kind === 'boat') this.plane += (clamp(this.speed / this.def.topSpeed * 2 - 0.5, 0, 1) - this.plane) * dt
    if (this.dmg.fire) this.dmg.fire = Math.max(0.01, this.dmg.fire - dt)
  }

  // wheels on their springs: up and down in the body as the road and the load ask
  _springs() {
    const c = this.motion.car, full = this.motion.mode === 'full'
    if (!c) return
    const W = c.wheels, w = this.vis.userData.wheels
    if (this.kind === 'bike') { this.move.springs?.(this, W, full); return }
    for (const q of W) {
      const k = NAMES[q.i], m = w[k]
      if (!m || this._wb[k] === undefined) continue
      const t = full ? clamp(q.c - c.spec.sag, -0.2, 0.2) : 0, y = this._wb[k] + t / this._ms
      if (Math.abs(m.position.y - y) > 1e-4) m.position.y += (y - m.position.y) * 0.6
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
    this.vis.visible = d2 < (AIR[this.kind] || this.def.length > 24 ? 420 * 420 : 260 * 260)
    // far away and not seen closely: wheels, springs and doors move every fourth frame
    this._late = (this._late || 0) + dt
    if (lod === 2 && !HOVER[this.kind] && (this._turn = (this._turn ?? Math.random() * 4 | 0) + 1) & 3 && this._late < 0.12) return
    dt = this._late; this._late = 0
    if (this.shade) { const f = this.game._focus; this.shade.userData.off = (this.pos.x - f.x) ** 2 + (this.pos.z - f.z) ** 2 > this.game.quality.carShade ** 2 }
    const w = this.vis.userData.wheels
    const c = this.motion.car, a = c && this.motion.mode === 'full' ? c.angle || 0 : this.steer * steerLock(this.def, this.speed)
    if (this.kind === 'bike') {
      const f = this.vis.userData.nodes.fork
      if (f) f.rotation.y = a * 0.8
      if (w.f) w.f.rotation.x = this.spin
      if (w.r) w.r.rotation.x += this.spinR
      if (w.xf) { w.xf.rotation.x = this.spin; if (f) w.xf.rotation.y = f.rotation.y } if (w.xr) w.xr.rotation.x += this.spinR      // the other two wheels of a quad
    } else for (const k of this._wk) {
      const wh = w[k]
      if (!wh) continue
      if (k[0] === 'f') { wh.rotation.x = this.spin; wh.rotation.y = a } else wh.rotation.x += this.spinR
    }
    this.spinR = 0
    if (dt > 0) {
      this._springs()
      this.move?.visual?.(this, dt)
      if (this.def.arms || this.def.hitch) Machine.visual(this, dt)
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
    const w = this.rb.V
    if (this.motion.mode === 'full' && Math.abs(w[3]) + Math.abs(w[4]) + Math.abs(w[5]) > 0.02) s.av = [r2(w[3]), r2(w[4]), r2(w[5])]
    if (this.fallen) s.fl = this.fallen
    if (m.any) s.x = m.pack()
    if (m.fire) { s.fi = r2(m.fire); if (m.boom) s.fb = 1 }
    if (doors) s.dr = doors
    if (this.signal) s.in = this.signal
    if (this.temp > 0.75) s.tp = this.boiled ? 2 : r2(this.temp)
    if (this.locked) s.lk = 1
    if (this.hotwire) s.hw = 1
    if (this.alarm > 0) s.al = Math.ceil(this.alarm)
    if (this.rotor || this.pw) s.ro = r2(this.rotor || this.pw)
    if (this.throttle && !this.ai) s.th = r2(this.throttle)
    return s
  }

  applyState(s) {
    if (!this.net) this.net = { p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), st: 0, age: 0, w: new THREE.Vector3() }
    this.net.p.fromArray(s.p); this.net.q.fromArray(s.q); this.net.v.fromArray(s.v); this.net.st = s.st; this.net.age = 0; this.net.ro = s.ro || 0
    if (s.av) this.net.w.fromArray(s.av); else this.net.w.set(0, 0, 0)
    this.fallen = s.fl || 0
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
    this.motion.dispose()
    this.body.dispose()
    this.dmg.dispose()
    if (this.kind === 'heli') Heli.dispose(this); else if (this.kind === 'plane') Plane.dispose(this)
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
    game.physics = new Physics(game)
    contacts.on((e) => { if (e.a?.car) this._hit(e, e.a.car, e.b, e.dvA, 1); if (e.b?.car) this._hit(e, e.b.car, e.a, e.dvB, -1) }, ['hit', 'touch', 'scrape'])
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
    // The model may still be on its way: something of its kind stands in, inside the vehicle. An id nobody knows becomes an ordinary car.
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
      _p.y = 0.35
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
    v.fallen = v.lean < 0 ? -1 : 1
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
      if (v.mission || v.keep || v.ai || v.owner || v.occupants.some(Boolean)) continue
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
    const g = this.game, list = this.list, cam = g.camera.position, P = g.physics, S = P.solver
    const me = g.net?.id ?? null, players = g.playerList()
    S.cars.length = 0; P.sleepers.length = 0
    for (const v of list) {
      v.near = v.pos.distanceToSquared(cam) < 75 * 75
      for (let i = 0; i < v.occupants.length; i++) { const o = v.occupants[i]; if (o && !o.isPlayer && g.npcs.byId.get(o.id) !== o) v.occupants[i] = null }
      if (v.driver && v.driver === g.player && v.owner !== me) v.owner = me
      const mine = this.isMine(v)
      if (mine) this._drive(v, dt, me); else v.interpolate(dt)
      let close = false
      for (const p of players) if ((p.pos.x - v.pos.x) ** 2 + (p.pos.z - v.pos.z) ** 2 < NEAR * NEAR) { close = true; break }
      const mode = v.motion.before(dt, mine, close)
      if (mode === 'sleep') P.sleepers.push(v.rb); else if (mode !== 'off') S.cars.push(v.rb)
    }
    P.update(dt)
    const a = P.clock.alpha
    for (const v of list) {
      const m = v.motion
      if (m.mode !== 'full' && m.mode !== 'own') { if (v.near && m.car) m.guess(dt); continue }
      m.after(a, dt)
      v._moved(dt)
      // nobody at the wheel and nothing left to do: it rests until it is touched
      // (a machine at work, v.rotor or v.pw above 0, stays awake: its arms move and others have to be told)
      if (v.driver?.isPlayer || v.controller || v.hold || !m.car || v.rotor > 0 || v.pw > 0) continue
      if (m.car.rest(dt)) { v.active = false; v.vel.set(0, 0, 0); v.speed = 0; v.slip = 0; m.car.throttle = v.throttle = 0; v.brake = false; m._write(); if (v.owner === me && !g.isHost) v.release = true }
    }
    this._detail()
    for (const v of list) v.syncVisual(dt)
    this._repaint(dt)
    this.debris.update(dt)
    this._wakes(dt)
    this.extras.update(dt)
    if (g.isHost) this.populate(dt)
  }

  // what moves a vehicle of ours this frame
  _drive(v, dt, me) {
    const g = this.game
    if (v.rail) { if (v.dmg.fire) v.dmg.engine(dt, 0); return }      // the traffic system moves it
    if (v.kind === 'boat') {
      if (v.driver && v.driver === g.player) v.simulate(dt, v.hold ? IDLE : g.carControl)
      else if (v.controller) v.simulate(dt, v.controller.control(v, dt))
      else if (v.active && (v.vel.lengthSq() > 0.02 || v.dmg.fire || v.wrecked)) v.simulate(dt, IDLE)
      else { v.active = false; v.vel.set(0, 0, 0); v.speed = 0; if (v.near) Boat.float(v, dt); if (v.owner === me && !g.isHost) v.release = true }
      return
    }
    if ((v._rdT = (v._rdT ?? 0) - dt) <= 0) { v._rdT = 0.3; v.onWorld = g.world.ready(v.pos.x, v.pos.z, 16) }
    if (!v.settled && (v._setT = (v._setT ?? 0) - dt) <= 0) {
      // drop onto the real ground once the tile has streamed in
      v._setT = 0.25
      if (g.world.ready(v.pos.x, v.pos.z, 20)) {
        const gr = g.world.ground(v.pos.x, v.pos.z, v.pos.y + 2.5, 8, _hit)
        if (gr) { v.motion.put(v.pos.x, gr.y, v.pos.z, v.yaw); v.settled = true; v.active = true; v.onWorld = true }
      }
    }
    const air = AIR[v.kind]
    // held on a starting grid: the engine may roar, the car stays
    if (v.hold) { v.simulate(dt, air ? IDLE : HELD); v.throttle = Math.abs(g.carControl.throttle) } else if (v.driver && v.driver === g.player) { v.active = true; v.simulate(dt, air ? this._stick(g) : g.carControl) } else if (v.controller) { v.active = true; v.idle = 0; v.simulate(dt, v.controller.control(v, dt)) } else if (v.active) {
      v.simulate(dt, IDLE)
      if (air && v.vel.lengthSq() < 0.05 && v.grounded && !v.dmg.fire && !(v.rotor > 0) && !(v.pw > 0) && (v.idle += dt) > 1) { v.active = false; v.vel.set(0, 0, 0); if (v.owner === me && !g.isHost) v.release = true }
    } else if (v.dmg.fire || v.dmg.spark > 0) v.dmg.engine(dt, 0)
  }

  // Something touched a vehicle. Damage and sound have ears of their own; here it is told to traffic, police, crowd and camera.
  _hit(e, v, o, dv, side) {
    const g = this.game, other = o?.car || null
    if (other && (e.kind !== 'scrape' || g.time - v.hit.t > 1)) { v.hit.other = other; v.hit.impact = e.kind === 'hit' ? e.speed : 0.5; v.hit.t = g.time }
    if (e.kind !== 'hit' || !this.isMine(v) || o && o.mass < 40) return
    if (dv > 2.5) v._impact(_p.set(e.pos.x, e.pos.y, e.pos.z), _n.set(e.normal.x * side, e.normal.y * side, e.normal.z * side), Math.max(dv, Math.min(e.speed, dv * 1.6)))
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
    if (g.input.touch?.active && g.player.vehicle.kind === 'heli' && c.throttle < -0.6 && g.player.vehicle.speed < 3) { s.down = 1; s.throttle = 0 }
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

  _wake(v) { v.active = true; v.idle = 0; if (v.rail) { v.rail = false; v.onWorld = this.game.world.ready(v.pos.x, v.pos.z, 12) } }

  // turned over: whoever stands beside it can heave it back
  right(v) {
    const g = this.game, me = g.net?.id ?? null
    if (!v.motion.car || v.kind === 'bike') return false
    if (!v.driver) v.owner = me
    v.active = true; v.idle = 0; v.over = 0
    v.motion.car.push = 4 + v.def.mass / 4000
    g.audio?.play('metal', { pos: v.pos, weight: 'heavy', volume: 0.5 })
    return true
  }
}

const NAMES = ['fl', 'fr', 'rl', 'rr']
const HOVER = { heli: 1, boat: 1, bike: 1 }
const HELD = { throttle: 0, steer: 0, handbrake: true }
const closer = (a, b) => a._d - b._d
const IDLE = { throttle: 0, steer: 0, handbrake: false }
const STICK = { throttle: 0, steer: 0, up: 0, down: 0 }
