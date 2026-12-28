import * as THREE from 'three'
import { sphereCast } from '../world/Collision.js'

const UP = new THREE.Vector3(0, 1, 0)
const _dir = new THREE.Vector3(), _fwd = new THREE.Vector3(), _want = new THREE.Vector3(), _from = new THREE.Vector3()
const _pivot = new THREE.Vector3(), _axis = new THREE.Vector3(), _right = new THREE.Vector3(), _w = new THREE.Vector3(), _acc = new THREE.Vector3()
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler()
const _hit = {}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const damp = (rate, dt) => 1 - Math.exp(-rate * dt)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (t) => t * t * (3 - 2 * t)
const vec = (v, out) => (Array.isArray(v) ? out.set(v[0], v[1], v[2]) : out.set(v.x, v.y, v.z))

const R = 0.2                 // radius kept free around the lens
const CAR_VIEWS = ['near', 'far', 'bonnet', 'cinematic']
const WHISKERS = [[0.24, 0.3], [-0.24, 0.3], [0.55, 0.62], [-0.55, 0.62]]   // yaw offset, how much of the distance to keep

// Third-person, vehicle, first-person and cutscene camera.
export class CameraRig {
  constructor(camera) {
    this.camera = camera
    this.yaw = Math.PI
    this.pitch = 0.18
    this.dist = 3.7            // wanted distance, eased
    this.sens = 0.0023
    this.invertY = false
    this.baseFov = 70
    this.shake = 0
    this.shakeScale = 1        // 0 with camera shake switched off in the settings
    this.idle = 0
    this.aimDir = new THREE.Vector3(0, 0, 1)
    this.aimOrigin = new THREE.Vector3()
    this.firstPerson = false
    this.carView = 'near'
    this.underwater = 0
    this.close = false         // the lens is nearly inside the followed character
    this.near = 3.7            // free distance after obstacles, eased
    this.indoor = false        // set by the interiors: closer, over the shoulder where a room is tight
    this.tight = 0; this.sideOf = 1; this._feelT = 0; this._fresh = false
    this.height = 1.72
    this.side = 0
    this.lead = new THREE.Vector3()
    this.sway = new THREE.Vector3(); this.swayTo = new THREE.Vector3()
    this.carSp = this.pull = this.pull1 = this.carTurn = this.lean = 0
    this.lastVel = new THREE.Vector3()
    this.lastTarget = new THREE.Vector3(1e9, 0, 0)
    this.followY = 0
    this.bob = 0; this.bobW = 0
    this.dipV = 0; this.dipX = 0
    this.kickP = 0; this.kickR = 0
    this.roll = 0
    this.time = 0
    this.blend = 0; this.blendFor = 0.5
    this.blendOff = new THREE.Vector3(); this.blendQ = new THREE.Quaternion()
    this.lastMode = ''
    this.spot = null
    this.cine = null
    this._looked = false
  }

  // yaw of the view direction on the ground plane (0 = +Z)
  get viewYaw() { return this.yaw + Math.PI }
  get cinematicActive() { return this.cine !== null }

  // V: first person on foot, the next view in a vehicle
  cycle(inCar) {
    if (inCar) this.carView = CAR_VIEWS[(CAR_VIEWS.indexOf(this.carView) + 1) % CAR_VIEWS.length]
    else this.firstPerson = !this.firstPerson
    this.spot = null
    this._startBlend(0.35)
    return inCar ? this.carView : this.firstPerson ? 'first' : 'third'
  }

  // through a door: the next view starts close behind the character and eases out, looking the way that has most room
  door(world, target, indoor) {
    this.indoor = indoor; this._fresh = true; this._feelT = 0; this.firstRoom = true
    if (!world) return
    _axis.set(target.x, target.y + 1.5, target.z)
    let best = 0, score = -1e9
    for (const a of [0, 0.5, -0.5, 0.95, -0.95, 1.35, -1.35]) {
      const y = this.yaw + a, f = Math.min(3.4, sphereCast(world, _axis, _dir.set(Math.sin(y), 0.16, Math.cos(y)).normalize(), 3.4, R)), s = Math.min(f, 2.7) - Math.abs(a) * 0.55
      if (s > score) { score = s; best = a }
    }
    this.yaw += best
  }

  // how much room there is behind the character and on which side the shoulder has more
  _feel(dt, world, target) {
    if ((this._feelT -= dt) > 0) return
    this._feelT = 0.12
    _axis.set(target.x, target.y + 1.5, target.z)
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    this._back = sphereCast(world, _axis, _dir.set(s, 0.12, c).normalize(), 3.6, R)
    // right of the view is (cos, -sin) of the camera yaw
    const r = sphereCast(world, _axis, _dir.set(c, 0, -s), 1.1, R), l = sphereCast(world, _axis, _dir.set(-c, 0, s), 1.1, R)
    if (this.sideOf > 0 ? r < 0.5 && l > r + 0.25 : l < 0.5 && r > l + 0.25) this.sideOf = -this.sideOf
    else if (this.sideOf < 0 && r > 0.95) this.sideOf = 1
  }

  // the view gives at the knees after a landing
  dip(v) { this.dipV -= v * 14 }

  // a push from a nearby impact: world direction it came from and strength 0..1
  impulse(dir, amount) {
    const s = Math.sin(this.viewYaw), c = Math.cos(this.viewYaw)
    this.kickP += (dir.x * s + dir.z * c) * amount * 0.08
    this.kickR += (dir.x * c - dir.z * s) * amount * 0.08
    this.shake = Math.max(this.shake, amount * 0.3)
  }

  // Applies mouse and stick to yaw and pitch. Call it before movement so the frame uses fresh angles; update() does it otherwise.
  look(dt, input, mode) {
    this._looked = true
    if (this.cine) return
    const k = this.sens * (mode === 'aim' ? 0.6 * Math.min(1, this.camera.fov / (this.baseFov - 16)) : 1)
    const moved = Math.abs(input.lookDX) + Math.abs(input.lookDY)
    this.yaw -= input.lookDX * k
    const lo = mode === 'car' ? -0.75 : -1.2
    this.pitch = clamp(this.pitch + input.lookDY * k * (this.invertY ? -1 : 1), lo, 1.25)
    this.idle = moved > 0 ? 0 : this.idle + dt
  }

  _startBlend(seconds) {
    if (this.lastTarget.x > 1e8) return
    this.blend = this.blendFor = seconds
    this.blendOff.copy(this.camera.position).sub(this.lastTarget)
    this.blendQ.copy(this.camera.quaternion)
  }

  /**
   * mode: 'foot' | 'aim' | 'car'; target is the feet of the character or the origin of the car.
   * opts on foot: vel, grounded, pose ('swim' | 'dive' | 'climb' | 'hang' | 'down' | 'low'), armed, eye (Vector3 for first person), sprint
   * opts in a car: vel, speed, yaw, quat, reverse, length, height, lookBack
   */
  update(dt, world, input, target, mode, opts = {}) {
    if (!this._looked) this.look(dt, input, mode)
    this._looked = false
    this.time += dt
    if (this.cine) { this._cinematic(dt, target); return }

    const car = mode === 'car'
    const view = car ? this.carView : 'foot'
    const fp = car ? view === 'bonnet' && !opts.lookBack && !!opts.quat : this.firstPerson && !!opts.eye
    const kind = car ? 'car' : 'foot'
    // jumps in place are cuts, changes of mode are blended
    const jump = this.lastTarget.distanceToSquared(target)
    if (jump > 90) { this._cut(target); if (this.lastMode !== kind) this.blend = 0 } else if (this.lastMode && this.lastMode !== kind) { this._startBlend(0.6); this.swayTo.set(0, 0, 0); this.lead.set(0, 0, 0); this.spot = null }
    this.lastMode = kind

    // momentum: the camera is left behind a little by every change of speed
    const vel = opts.vel
    const sp = car ? opts.speed || 0 : vel ? Math.hypot(vel.x, vel.z) : 0
    if (vel) {
      _acc.subVectors(vel, this.lastVel)
      this.lastVel.copy(vel)
      if (_acc.lengthSq() < 60 && !car) this.swayTo.addScaledVector(_acc.setY(0), -0.075)
    }
    // in a car only a long pull or a long stop is felt: twice smoothed, so that a gear change or a bump never reaches the lens
    if (car) {
      const a = clamp((sp - this.carSp) / Math.max(dt, 0.004), -22, 16); this.carSp = sp
      this.pull1 += (a - this.pull1) * damp(3, dt); this.pull += (this.pull1 - this.pull) * damp(3, dt)
      this.swayTo.set(0, 0, 0)
    } else { this.carSp = sp; this.pull = this.pull1 = this.lean = 0 }
    this.swayTo.multiplyScalar(Math.exp(-dt * (car ? 1.9 : 3.2)))
    this.swayTo.clampLength(0, car ? 1.3 : 0.6)
    this.sway.lerp(this.swayTo, damp(car ? 6 : 9, dt))
    // and looks where the character is heading
    _w.set(0, 0, 0)
    if (vel && !car && mode !== 'aim' && sp > 3) _w.set(vel.x, 0, vel.z).multiplyScalar(0.075)
    this.lead.lerp(_w, damp(2.4, dt))

    // framing
    let dist = 3.7, height = 1.72, side = 0, fov = this.baseFov
    const pose = opts.pose
    if (mode === 'aim') { dist = 2; side = 0.62; fov -= 9 } else if (car) {
      const len = opts.length || 5
      dist = len * 0.82 + 2.3 + Math.min(1.2, sp * 0.022) + clamp(this.pull * 0.022, -0.3, 0.2) + (view === 'far' ? len * 0.62 + 1.2 : 0)
      height = 0.95 + (opts.height || 1.5) * 0.5 + (view === 'far' ? 0.35 : 0)
      fov += Math.min(13, sp * 0.27)
    } else {
      const run = clamp((sp - 4.6) / 2.8, 0, 1)
      dist += run * 0.45
      fov += run * 5
      if (opts.armed) { side = 0.4; dist -= 0.35 }
      if (pose === 'low') { height = 1.2; dist -= 0.3 }
      if (pose === 'swim') { height = 1.85; dist = 4.2 }
      if (pose === 'dive') { height = 1.0; dist = 4.4; fov += 4 }
      if (pose === 'climb') { height = 1.6; dist = 4.3 }
      if (pose === 'hang') { height = 2.75; dist = 4.4 }   // sees over the edge from either side
      if (pose === 'down') { height = 0.75; dist = 4.2 }
    }
    // in a building: nearer, and over the shoulder once there is no room behind
    if (this.indoor && !car && world && !fp) {
      this._feel(dt, world, target)
      const k = pose ? 0 : clamp((3.1 - (this._back ?? 3.6)) / 1.7, 0, 1)
      this.tight += (k - this.tight) * (this.firstRoom ? 1 : damp(5, dt))
      this.firstRoom = false
      const t = ease(this.tight)
      if (mode === 'aim') { side = 0.62 * this.sideOf; dist = 2 - 0.5 * t } else if (!pose || pose === 'low') { dist = Math.min(dist, 3.3) - t * 1.3; side = (opts.armed ? 0.42 : 0.12 + 0.46 * t) * this.sideOf; height -= 0.1 * t; fov += 4 * t }
    } else this.tight = 0
    if (mode === 'aim' && pose === 'low') height = 1.28
    if (opts.shoulder) side = opts.shoulder * (mode === 'aim' ? 0.75 : 0.45)
    if (fp) { fov = this.baseFov + (car ? Math.min(10, sp * 0.2) + 4 : 8 - (mode === 'aim' ? 16 : 0)) }
    if (mode === 'aim' && opts.zoom) fov = Math.max(14, fov - opts.zoom)
    const quick = damp(mode === 'aim' ? 13 : car && !(this.blend > 0) ? 4 : 7, dt)
    this.dist += (dist - this.dist) * quick
    this.height += (height - this.height) * quick
    this.side += (side - this.side) * quick
    this.camera.fov += (fov - this.camera.fov) * damp(6, dt)
    this.camera.updateProjectionMatrix()

    // hanging below the edge the camera stands on: look down at the hands
    if (pose === 'hang' && opts.above && this.idle > 0.15 && this.pitch < 0.72) this.pitch += (0.72 - this.pitch) * damp(3.2, dt)

    // behind the car again once the player lets go of the mouse
    if (car && opts.yaw !== undefined) {
      const bonnet = view === 'bonnet'
      if (this.idle > (bonnet ? 0.7 : 1.1) && (sp > 2 || bonnet)) {
        const back = opts.reverse && !bonnet, go = clamp((opts.speed || 0) / 5, 0, 1)
        // it turns along with the car, looks a little ahead into the bend, and in a slide half towards where the car is going
        this.carTurn += ((opts.turn || 0) - this.carTurn) * damp(9, dt)
        const ahead = bonnet || back ? 0 : clamp(this.carTurn * 0.15, -0.21, 0.21) * go + clamp(opts.slide || 0, -0.9, 0.9) * 0.45 * go
        const d = wrap(opts.yaw + Math.PI + (back ? Math.PI : 0) + ahead - this.yaw), ease1 = clamp((this.idle - (bonnet ? 0.7 : 1.1)) * 1.2, 0, 1)
        if (!back && !bonnet) this.yaw += this.carTurn * dt * ease1 * go * 0.86
        this.yaw += d * damp((bonnet ? 9 : back ? 2.4 : 4.2) * ease1, dt)
        // and leans a little with the bend
        this.lean += ((bonnet || back ? 0 : clamp(this.carTurn * 0.026, -0.04, 0.04) * go) - this.lean) * damp(5, dt)
        this.pitch += ((bonnet ? 0.03 : 0.13) - this.pitch) * damp(1.6, dt)
      }
      // in the car the view turns with it
      if (fp && this._carYaw !== undefined) this.yaw += wrap(opts.yaw - this._carYaw)
      this._carYaw = opts.yaw
    } else this._carYaw = undefined

    this._springs(dt)
    const cp = Math.cos(this.pitch), sn = Math.sin(this.pitch)
    _fwd.set(-Math.sin(this.yaw) * cp, -sn, -Math.cos(this.yaw) * cp)
    const flip = car && opts.lookBack
    if (flip) { _fwd.x = -_fwd.x; _fwd.z = -_fwd.z }
    // to the right of the view
    _right.set(-_fwd.z, 0, _fwd.x).normalize()

    // height follows with a little give so stairs and small drops do not shake the view
    const gap = clamp(target.y - this.followY, -0.55, 0.55)
    this.followY = target.y - gap * (1 - damp(car ? 20 : 13, dt))

    if (car && view === 'cinematic' && !opts.lookBack) this._passing(dt, world, target, opts)
    else if (fp) this._firstPerson(dt, target, opts, car, sp, mode)
    else this._orbit(dt, world, target, car, mode, sp, opts)

    this._finish(dt, world, target, car && view === 'cinematic' && !opts.lookBack ? null : _fwd)
    // shooting uses the real view, without shake or blending
    this.aimDir.copy(_fwd)
    this.aimOrigin.copy(_want)
    this.lastTarget.copy(target)
    const uw = pose === 'dive' && this.camera.position.y < 0 ? 1 : 0
    this.underwater += (uw - this.underwater) * damp(12, dt)
    if (this.underwater < 0.01) this.underwater = 0
  }

  _cut(target) {
    this.sway.set(0, 0, 0); this.swayTo.set(0, 0, 0); this.lead.set(0, 0, 0)
    this.lastVel.set(0, 0, 0)
    this.followY = target.y
    this.near = this._fresh ? 1.15 : this.dist
    if (this._fresh) { this.dist = 2.2; this._fresh = false }
    this.blend = 0
    this.spot = null
  }

  _springs(dt) {
    const h = Math.min(dt, 0.03)
    this.dipV += (-this.dipX * 190 - this.dipV * 19) * h
    this.dipX = clamp(this.dipX + this.dipV * h, -0.35, 0.1)
    const k = Math.exp(-dt * 7)
    this.kickP *= k; this.kickR *= k
  }

  // third person: behind and above, never through a wall
  _orbit(dt, world, target, car, mode, sp, opts) {
    const base = target.y
    _axis.set(target.x, base + Math.min(car ? 1 : 1.0, this.height), target.z)
    if (car) _axis.y = base + Math.min(this.height, (opts.height || 1.5) * 0.75)
    let h = this.height
    if (world) {
      // keep the pivot under low ceilings
      const up = this.followY + h - _axis.y
      if (up > 0) { const free = sphereCast(world, _axis, UP, up + 0.05, 0.16); if (free < up) h -= up - free + 0.02 }
    }
    _pivot.set(target.x, this.followY + h + this.dipX, target.z)
    if (!car && sp > 0.5 && opts.grounded !== false) {
      this.bob += sp * dt * 1.35
      this.bobW += (Math.min(1, sp / 7.4) - this.bobW) * damp(5, dt)
    } else this.bobW += -this.bobW * damp(6, dt)
    _pivot.y += Math.sin(this.bob * 2) * 0.022 * this.bobW * (mode === 'aim' ? 0.3 : 1)
    // sideways offsets are swept too: shoulder, look-ahead and momentum
    _dir.copy(_right).multiplyScalar(this.side).add(this.sway).add(this.lead)
    const off = _dir.length()
    if (off > 1e-3) {
      _dir.multiplyScalar(1 / off)
      _from.set(target.x, _pivot.y, target.z)
      const free = world ? sphereCast(world, _from, _dir, off, R) : off
      _pivot.copy(_from).addScaledVector(_dir, Math.max(0, free - 0.01))
    }
    _dir.copy(_fwd).negate()
    let hard = this.dist, soft = this.dist
    if (world) {
      hard = sphereCast(world, _pivot, _dir, this.dist, R)
      // feelers to either side pull in early, before a corner cuts the view
      if (hard > 0.6) for (const [a, keep] of WHISKERS) {
        _w.copy(_dir).applyAxisAngle(UP, a)
        const f = sphereCast(world, _pivot, _w, this.dist, 0.1)
        if (f < this.dist) soft = Math.min(soft, f + (this.dist - f) * (keep + 0.25))
      }
    }
    const to = Math.min(hard, soft)
    this.near += (to - this.near) * damp(to < this.near ? 13 : 2.6, dt)
    this.near = Math.min(this.near, hard)
    _want.copy(_pivot).addScaledVector(_dir, Math.max(0.05, this.near))
    // stay dry unless diving
    if (opts.pose === 'dive') { if (_want.y > -0.25 && target.y < -1.7) _want.y = -0.25 } else if (_want.y < 0.28) _want.y = 0.28
    // with a shoulder beside the lens the character can stay in the picture much closer
    this.close = !car && (this.indoor ? Math.hypot(this.near, _w.set(_pivot.x - target.x, 0, _pivot.z - target.z).length()) < 0.56 : this.near < 0.75)
  }

  _firstPerson(dt, target, opts, car, sp) {
    if (car) {
      if (opts.lens) _want.copy(opts.lens); else _want.set(0, (opts.height || 1.4) * 0.8, (opts.length || 4.5) * 0.3)
      _want.applyQuaternion(opts.quat).add(target)
      this.close = false
    } else {
      if (sp > 0.5 && opts.grounded !== false) { this.bob += sp * dt * 1.35; this.bobW += (Math.min(1, sp / 7.4) - this.bobW) * damp(5, dt) } else this.bobW -= this.bobW * damp(6, dt)
      _want.copy(opts.eye)
      _want.y += this.dipX * 0.7 + this.followY - target.y + Math.sin(this.bob * 2) * 0.018 * this.bobW
      _want.addScaledVector(_right, Math.sin(this.bob) * 0.014 * this.bobW)
      this.close = false
    }
    this.near = 0.6
  }

  // the car drives past a fixed spot beside the road
  _passing(dt, world, target, opts) {
    const s = this.spot
    let bad = !s
    if (s) {
      s.t += dt
      const d = s.pos.distanceTo(target)
      _w.copy(target); _w.y += 1.1
      _dir.subVectors(_w, s.pos).normalize()
      const blocked = world && world.raycast(s.pos, _dir, d - 2, _hit)
      s.hidden = blocked ? s.hidden + dt : 0
      bad = d > 46 || s.hidden > 0.5 || (s.t > 7 && d > 16)
    }
    if (bad && !(this.spotWait > this.time)) {
      const sp = Math.max(4, opts.speed || 0), dir = opts.reverse ? -1 : 1
      let best = null, score = -1
      for (let i = 0; i < 8; i++) {
        const side = i % 2 ? 1 : -1, ahead = clamp(sp * (1.1 + (i >> 1) * 0.35), 9, 38), out = 3.2 + (i >> 1) * 1.6
        const yaw = opts.yaw ?? 0
        _w.set(target.x + Math.sin(yaw) * ahead * dir + Math.cos(yaw) * out * side, target.y + 1.4, target.z + Math.cos(yaw) * ahead * dir - Math.sin(yaw) * out * side)
        const g = world?.ground(_w.x, _w.z, target.y + 6, 12, _hit)
        _w.y = (g ? g.y : target.y) + [0.7, 1.5, 2.6, 4][(i + (s ? s.n : 0)) % 4]
        if (_w.y < 0.5) _w.y = 0.6
        _from.set(target.x, target.y + 1.2, target.z)
        _dir.subVectors(_w, _from); const d = _dir.length(); _dir.multiplyScalar(1 / d)
        const free = world ? sphereCast(world, _from, _dir, d, R) : d
        const v = free / d + Math.random() * 0.15
        if (v > score) { score = v; best = (best || new THREE.Vector3()).copy(_from).addScaledVector(_dir, free - 0.05) }
      }
      this.spot = { pos: best, t: 0, hidden: 0, n: (s ? s.n : 0) + 1 }
      this.spotWait = this.time + 1.2
      this.blend = 0
    }
    _want.copy(this.spot.pos)
    _w.copy(target); _w.y += 0.9
    _w.addScaledVector(opts.vel || _acc.set(0, 0, 0), 0.05)
    _dir.subVectors(_w, _want)
    const d = _dir.length()
    this.camera.fov += (clamp(780 / (d + 8), 16, 58) - this.camera.fov) * damp(9, dt)
    this.camera.updateProjectionMatrix()
    this.spotLook = (this.spotLook || new THREE.Vector3()).copy(_w)
    this.close = false
  }

  // orientation, shake and blending
  _finish(dt, world, target, fwd) {
    const c = this.camera
    c.position.copy(_want)
    if (fwd) _w.copy(_want).add(fwd); else _w.copy(this.spotLook)
    _m.lookAt(c.position, _w, UP)
    c.quaternion.setFromRotationMatrix(_m)
    if (this.blend > 0) {
      this.blend = Math.max(0, this.blend - dt)
      const k = ease(this.blend / this.blendFor)
      _w.copy(target).add(this.blendOff)
      c.position.lerp(_w, k)
      c.quaternion.slerp(this.blendQ, k)
      if (world && fwd) {
        // the straight line between two safe places may cross a wall
        _axis.set(target.x, target.y + 1.1, target.z)
        _dir.subVectors(c.position, _axis)
        const l = _dir.length()
        if (l > 0.01) { const f = sphereCast(world, _axis, _dir.multiplyScalar(1 / l), l, R); if (f < l) c.position.copy(_axis).addScaledVector(_dir, f) }
      }
    }
    this._applyShake(dt)
  }

  _applyShake(dt) {
    const c = this.camera, s = Math.min(this.shake, 0.9) * this.shakeScale, t = this.time
    let p = this.kickP * this.shakeScale, r = this.kickR * this.shakeScale + this.lean
    if (!s) this.shake = 0
    if (s > 0.001) {
      const n = (f, o) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 1.73 + o * 2.1) * 0.4
      c.position.x += n(47, 0) * s * 0.35
      c.position.y += n(53, 2) * s * 0.35
      c.position.z += n(43, 4) * s * 0.35
      p += n(39, 1) * s * 0.045
      r += n(34, 3) * s * 0.06
      this.shake *= Math.exp(-dt * 7)
    }
    if (Math.abs(p) + Math.abs(r) > 1e-4) c.quaternion.multiply(_q.setFromEuler(_e.set(p, 0, r)))
  }

  /**
   * A cutscene shot. Points are Vector3 or [x, y, z]; lookAt may also be a function returning one.
   * Resolves when the move is over; the last frame is held until the next shot or release().
   * A shot nobody follows up is released by itself after `hold` seconds.
   */
  cinematic({ from, to = from, lookAt, seconds = 3, fov = 50, hold = 6 } = {}) {
    this.cine?.done(false)
    const c = { a: vec(from, new THREE.Vector3()), b: vec(to, new THREE.Vector3()), lookAt, seconds: Math.max(0.01, seconds), fov, hold, t: 0, over: false, done: null }
    const p = new Promise((resolve) => { c.done = (ok = true) => { if (c.over) return; c.over = true; resolve(ok) } })
    this.cine = c
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
    return p
  }

  // back to the player, blended when the camera is close enough for that
  release(blend = 0.7) {
    const c = this.cine
    if (!c) return
    this.cine = null
    c.done(true)
    if (this.camera.position.distanceTo(this.lastTarget) < 40) this._startBlend(blend); else this.blend = 0
    this.camera.fov = this.baseFov
    this.idle = 0
  }

  _cinematic(dt, target) {
    const c = this.cine
    c.t += dt
    const k = ease(Math.min(1, c.t / c.seconds))
    this.camera.position.lerpVectors(c.a, c.b, k)
    const l = typeof c.lookAt === 'function' ? c.lookAt() : c.lookAt
    if (l) vec(l, _w); else _w.copy(target).setY(target.y + 1.4)
    _m.lookAt(this.camera.position, _w, UP)
    this.camera.quaternion.setFromRotationMatrix(_m)
    this._applyShake(dt)
    this.lastTarget.copy(target)
    this.followY = target.y
    this.underwater = 0
    if (c.t >= c.seconds) c.done(true)
    if (c.t > c.seconds + c.hold && this.cine === c) this.release()
  }
}
