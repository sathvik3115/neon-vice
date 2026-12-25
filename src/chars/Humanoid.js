import * as THREE from 'three'
import { B, BONE_COUNT, TOE_Z, bodyDims, bindJoints, buildCharacterGeometry } from './bodyMesh.js'
import { createWeaponModel, patchVertexRoughness, WEAPON_GRIP } from './WeaponModels.js'
import { randomLook, KINDS } from './looks.js'

export { randomLook, KINDS, WEAPON_GRIP }

// Seated layout, metres, root-local for a 1.8 m character. While seated the root origin
// is on the cabin floor directly under the hips.
export const SEAT = {
  hipHeight: 0.3,
  wheel: { center: [0, 0.71, 0.45], radius: 0.165, tilt: 0.45 },
  pedals: [0, 0.1, 0.66],
}

const PI = Math.PI, TAU = PI * 2
const L_UP = 0.27, L_FORE = 0.25, L_THIGH = 0.415, L_SHIN = 0.415
const ANKLE = 0.085, BALL_Z = TOE_Z, HEEL_Z = -0.065
const ARM_TURN = 20 // rad/s
const HAND_GRIP = 0.03, HAND_GRIP_Y = -0.088

const V = () => new THREE.Vector3()
const Q = () => new THREE.Quaternion()
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

function table(rows) {
  return (x) => {
    if (x <= rows[0][0]) return rows[0][1]
    for (let i = 1; i < rows.length; i++) {
      if (x <= rows[i][0]) return lerp(rows[i - 1][1], rows[i][1], (x - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]))
    }
    return rows[rows.length - 1][1]
  }
}

// Gait parameters by ground speed (m/s).
const CADENCE = table([[0, 0.5], [0.5, 0.75], [1, 0.95], [1.6, 1.15], [2.5, 1.35], [4, 1.52], [5.5, 1.75], [7, 2.0], [9, 2.4]])
const DUTY = table([[0, 0.68], [1, 0.63], [1.6, 0.59], [2.5, 0.47], [4, 0.33], [5.5, 0.27], [7, 0.22], [9, 0.18]])
const LIFT = table([[0, 0.03], [1.6, 0.05], [2.5, 0.12], [4, 0.24], [7, 0.36], [9, 0.4]])
const FRONT = table([[0, 0.5], [1.6, 0.44], [2.5, 0.45], [4, 0.45], [7, 0.38]])

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0)
const eul = new THREE.Euler(0, 0, 0, 'YXZ')
const mat = new THREE.Matrix4()
const t0 = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V()
const bx = V(), by = V(), bz = V()
const q0 = Q(), q1 = Q(), q2 = Q(), q3 = Q()
const footOut = { along: 0, roll: 0, y: 0, pitch: 0, toe: 1 }
const Q_GUN_TO_HAND = new THREE.Quaternion().setFromAxisAngle(X, -PI / 2)
const UNIT = new THREE.Vector3(1, 1, 1)

const setE = (q, x, y, z) => q.setFromEuler(eul.set(x, y, z))
const damp = (rate, dt) => 1 - Math.exp(-rate * dt)
// Shortest-arc normalised lerp, cheaper than slerp and smooth enough here.
function nlerp(out, b, t) {
  if (t <= 0) return out
  const d = out.x * b.x + out.y * b.y + out.z * b.z + out.w * b.w < 0 ? -t : t
  const u = 1 - t
  out.set(out.x * u + b.x * d, out.y * u + b.y * d, out.z * u + b.z * d, out.w * u + b.w * d)
  return out.normalize()
}

// Orientation of a hand from its finger direction and palm normal (root space).
function handQuat(out, side, fx, fy, fz, px, py, pz) {
  by.set(-fx, -fy, -fz).normalize()
  bx.set(px, py, pz).multiplyScalar(side > 0 ? -1 : 1)
  bx.addScaledVector(by, -bx.dot(by)).normalize()
  bz.crossVectors(bx, by)
  return out.setFromRotationMatrix(mat.makeBasis(bx, by, bz))
}

// Two-bone IK. Limbs run along local -Y and flex towards local +Z (bend = 1) or -Z (bend = -1).
function solve(S, T, pole, l1, l2, bend, qa, qb, mid) {
  const d = t4.subVectors(T, S)
  let len = d.length()
  const max = (l1 + l2) * 0.998, min = Math.abs(l1 - l2) + 0.06
  if (len < 1e-5) { d.set(0, -1, 0); len = 1 }
  d.multiplyScalar(1 / len)
  len = clamp(len, min, max)
  const p = t5.copy(pole).addScaledVector(d, -pole.dot(d))
  if (p.lengthSq() < 1e-8) p.set(d.y, -d.x, 0.01)
  p.normalize()
  const ca = clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1)
  const sa = Math.sqrt(1 - ca * ca)
  mid.copy(S).addScaledVector(d, l1 * ca).addScaledVector(p, l1 * sa)
  // Hinge axis is shared by both bones.
  bx.crossVectors(d, p).multiplyScalar(bend).normalize()
  by.subVectors(S, mid).multiplyScalar(1 / l1)
  bz.crossVectors(bx, by)
  qa.setFromRotationMatrix(mat.makeBasis(bx, by, bz))
  t6.copy(S).addScaledVector(d, len)
  by.subVectors(mid, t6).multiplyScalar(1 / l2)
  bz.crossVectors(bx, by)
  qb.setFromRotationMatrix(mat.makeBasis(bx, by, bz))
}

const dummyBones = Array.from({ length: BONE_COUNT }, () => new THREE.Bone())
const dummyInverses = dummyBones.map(() => new THREE.Matrix4())

// Matrices are written directly by Humanoid, in root-local space, so the renderer's
// per-frame skeleton update has nothing to do.
class PoseSkeleton extends THREE.Skeleton {
  constructor() {
    super(dummyBones, dummyInverses)
    this.computeBoneTexture()
  }
  update() {}
}

let bodyMat = null
export function characterMaterial() {
  if (!bodyMat) {
    bodyMat = patchVertexRoughness(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0 }), 0.55)
    bodyMat.name = 'nv-character'
  }
  return bodyMat
}

const geoCache = new Map()
function acquireGeometry(look, detail) {
  const key = `${detail}|${JSON.stringify(look)}`
  let e = geoCache.get(key)
  if (!e) geoCache.set(key, (e = { key, refs: 0, geometry: buildCharacterGeometry(look, detail) }))
  e.refs++
  return e
}
function releaseGeometry(e) {
  if (!e || --e.refs > 0) return
  e.geometry.dispose()
  geoCache.delete(e.key)
}

class Spring {
  constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0 }
  step(dt) {
    const n = dt > 0.02 ? Math.ceil(dt / 0.02) : 1, h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * this.x - this.c * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}

function armState() {
  return { w: 0, pos: new THREE.Vector3(0, -0.4, 0.2), q: Q(), pole: new THREE.Vector3(0, -1, -0.3), curl: 0.4, tw: 0, tpos: V(), tq: Q(), tpole: V(), tcurl: 0.4, prev: [Q(), Q(), Q()] }
}

const BODY_NAMES = { head: B.head, chest: B.chest, handR: B.handR, handL: B.handL, hips: B.hips }

export class Humanoid {
  constructor(look = randomLook(0, 'civilian')) {
    this.look = { ...look }
    this.root = new THREE.Group()
    this.root.name = `humanoid-${look.kind}`
    this.dims = bodyDims(look)
    this.scale = this.dims.scale
    this.bind = bindJoints(this.dims)
    this.p = Array.from({ length: BONE_COUNT }, V)
    this.q = Array.from({ length: BONE_COUNT }, Q)
    this.skeleton = new PoseSkeleton()

    this.state = {
      speed: 0, strafe: 0, grounded: true, vy: 0, crouch: false, aiming: false, aimPitch: 0,
      weapon: null, inVehicle: null, steer: 0, dead: false, emote: null,
    }
    this.lod = 0
    this._geo = { high: acquireGeometry(this.look, 'high'), low: null }
    this.mesh = new THREE.SkinnedMesh(this._geo.high.geometry, characterMaterial())
    this.mesh.bindMode = THREE.DetachedBindMode
    this.mesh.bind(this.skeleton, new THREE.Matrix4())
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5)
    this.mesh.raycast = () => {} // use hitCapsules()
    this.root.add(this.mesh)

    this.weapon = null
    this.weaponMesh = null
    this._muzzle = V()

    // Smoothed blend weights
    this.b = { speed: 0, strafe: 0, move: 0, hipYaw: 0, crouch: 0, aim: 0, pitch: 0, air: 0, seat: 0, steer: 0, fall: 0, long: 0, guard: 0, cower: 0, talk: 0, idle: 1, lean: 0, wheel: 0, support: 0 }
    this.armL = armState()
    this.armR = armState()
    this.phase = 0
    this.time = (Math.abs(Math.sin((look.seed ?? 1) * 12.9898 || 1)) * 50) % 50
    this.land = new Spring(180, 20)
    this.flinchX = new Spring(140, 14)
    this.flinchZ = new Spring(140, 14)
    this.recoil = new Spring(420, 30)
    this.wasGrounded = true
    this.lastVy = 0
    this.act = { type: null, t: 0, dur: 1, side: 1 }
    this.guardT = 0
    this.pumpT = 9
    this.deathT = -1
    this.deathDir = new THREE.Vector3(0, 0, -1)
    this.deathW = 0
    this.fallen = 0
    this._acc = 0
    this._skip = (Math.random() * 2) | 0
    this._capsules = ['head', 'torso', 'legs'].map((name) => ({ name, a: V(), b: V(), r: 0.2 }))
    this.snap()
  }

  // ---- public API ----------------------------------------------------------
  setState(s) {
    const prev = this.state.inVehicle
    Object.assign(this.state, s)
    if (s.weapon !== undefined && s.weapon !== this.weapon) this.setWeapon(s.weapon)
    if (s.dead !== undefined && s.dead !== this.deathT >= 0) s.dead ? this.die() : this.revive()
    if (this.lod === 2 && this.state.inVehicle !== prev) this.snap()
    return this
  }

  setWeapon(type) {
    type = type || null
    this.state.weapon = type
    if (type === this.weapon) return
    if (this.weaponMesh) this.root.remove(this.weaponMesh)
    this.weapon = type
    this.weaponMesh = null
    if (type) {
      this.weaponMesh = createWeaponModel(type)
      this.weaponMesh.matrixAutoUpdate = false
      this.weaponMesh.raycast = () => {}
      this.root.add(this.weaponMesh)
    }
    if (this.act.type === 'reload') this.act.type = null
    this._writeWeapon()
    if (this.lod === 2) this.snap()
  }

  fire() {
    if (this.weapon === 'bat') return this.punch()
    const kick = this.weapon ? WEAPON_GRIP[this.weapon].kick : 0
    this.recoil.v += kick * 34
    if (this.weapon && WEAPON_GRIP[this.weapon].pump) this.pumpT = 0
  }

  reload(duration) {
    if (!this.weapon || this.weapon === 'bat') return 0
    const dur = duration ?? WEAPON_GRIP[this.weapon].reload
    this.act = { type: 'reload', t: 0, dur, side: 1 }
    return dur
  }

  punch() {
    const bat = this.weapon === 'bat'
    this.act = { type: bat ? 'swing' : this.weapon && WEAPON_GRIP[this.weapon].twoHanded ? 'butt' : 'punch', t: 0, dur: bat ? 0.55 : 0.36, side: this.weapon ? -1 : -this.act.side }
    this.guardT = 1.6
    return this.act.dur
  }

  // dirLocal: direction the force travels, in character space.
  hit(dirLocal) {
    const d = dirLocal ?? t0.set(0, 0, -1)
    const l = Math.hypot(d.x, d.z) || 1
    this.flinchX.v += (d.z / l) * 5
    this.flinchZ.v += (-d.x / l) * 5
  }

  die(dirLocal) {
    if (this.deathT >= 0) return
    this.state.dead = true
    this.deathT = 0
    this.act.type = null
    const d = this.deathDir.set(dirLocal?.x ?? 0, 0, dirLocal?.z ?? -1)
    if (d.lengthSq() < 1e-6) d.set(0, 0, -1)
    d.normalize()
  }

  revive() {
    this.state.dead = false
    this.deathT = -1
    if (this.lod === 2) this.snap()
  }

  // 0 = full, 1 = simplified mesh at half update rate, 2 = simplified mesh with a frozen pose.
  setLOD(level) {
    if (level === this.lod) return
    this.lod = level
    if (level > 0 && !this._geo.low) this._geo.low = acquireGeometry(this.look, 'low')
    this.mesh.geometry = (level > 0 ? this._geo.low : this._geo.high).geometry
    this._acc = 0
  }

  setTeamColor(hex) {
    const team = hex ?? null
    if (team === (this.look.team ?? null)) return
    this.look.team = team
    const old = this._geo
    this._geo = { high: acquireGeometry(this.look, 'high'), low: old.low ? acquireGeometry(this.look, 'low') : null }
    this.mesh.geometry = (this.lod > 0 ? this._geo.low : this._geo.high).geometry
    releaseGeometry(old.high)
    releaseGeometry(old.low)
  }

  muzzleWorld(out) {
    this.root.updateWorldMatrix(true, false)
    if (!this.weapon) return this._toWorld(this.p[B.handR], out)
    return out.copy(this._muzzle).applyMatrix4(this.root.matrixWorld)
  }

  boneWorld(name, out) {
    const i = BODY_NAMES[name] ?? B[name]
    this.root.updateWorldMatrix(true, false)
    if (name === 'head') return this._toWorld(t0.set(0, 0.12, 0.01).applyQuaternion(this.q[i]).add(this.p[i]), out)
    if (name === 'chest') return this._toWorld(t0.set(0, 0.11, 0).applyQuaternion(this.q[i]).add(this.p[i]), out)
    return this._toWorld(this.p[i], out)
  }

  // The returned array and vectors are reused by the next call on this character.
  hitCapsules() {
    this.root.updateWorldMatrix(true, false)
    const c = this._capsules, s = this.scale
    const head = this.q[B.head], ph = this.p[B.head]
    this._toWorld(t0.set(0, 0.07, 0.0).applyQuaternion(head).add(ph), c[0].a)
    this._toWorld(t0.set(0, 0.16, 0.0).applyQuaternion(head).add(ph), c[0].b)
    c[0].r = 0.135 * s
    this._toWorld(t0.copy(this.p[B.hips]), c[1].a)
    this._toWorld(t0.set(0, 0.12, 0).applyQuaternion(this.q[B.chest]).add(this.p[B.chest]), c[1].b)
    c[1].r = (0.19 + this.dims.b * 0.03) * s
    this._toWorld(t0.addVectors(this.p[B.thighL], this.p[B.thighR]).multiplyScalar(0.5), c[2].a)
    this._toWorld(t0.addVectors(this.p[B.footL], this.p[B.footR]).multiplyScalar(0.5), c[2].b)
    c[2].r = 0.17 * s
    return c
  }

  dispose() {
    this.root.removeFromParent()
    releaseGeometry(this._geo.high)
    releaseGeometry(this._geo.low)
    this._geo = { high: null, low: null }
    this.skeleton.dispose()
  }

  // Jump straight to the settled pose for the current state (spawn, teleport, enter vehicle).
  snap() {
    const act = this.act.type
    this.act.type = null
    if (this.deathT >= 0) this.deathT = 5
    for (let i = 0; i < 3; i++) this._step(4)
    this.act.type = act
    this._write()
  }

  update(dt) {
    dt = Math.min(dt, 0.1)
    if (this.deathT > 2.5) return
    if (this.lod === 2 && this.deathT < 0) return
    if (this.lod === 1) {
      this._acc += dt
      if ((this._skip ^= 1)) return
      dt = Math.min(this._acc, 0.1)
      this._acc = 0
    }
    this._step(dt)
    this._write()
  }

  // ---- internals -----------------------------------------------------------
  _toWorld(v, out) { return out.copy(v).multiplyScalar(this.scale).applyMatrix4(this.root.matrixWorld) }

  // Foot path for gait phase p: along (travel direction), ankle height, pitch (+ = heel up).
  _foot(p, duty, travel, v, crouch, fwd) {
    const run = smooth(1.8, 4, v)
    const front = travel * lerp(lerp(0.5, FRONT(v), Math.max(0, fwd)), 0.5, crouch * 0.6)
    const k = Math.abs(fwd)
    let off = lerp(0.72, 1.0, run) * smooth(0.1, 1.2, v) * k, strike = lerp(-0.28, 0.02, run) * smooth(0.3, 1.4, v) * k
    if (fwd < 0) { off = -0.12 * k; strike = 0.42 * k * smooth(0.3, 1.4, v) } // walking backwards lands on the toes
    let along, lift = 0, pitch, toe = 1
    if (p < duty) {
      const s = p / duty
      along = front - travel * s
      pitch = s < 0.22 ? strike * (1 - s / 0.22) : 0
      const h = clamp((s - 0.45) / 0.55, 0, 1)
      pitch += off * h * h
    } else {
      const u = (p - duty) / (1 - duty), u2 = u * u, u3 = u2 * u
      const back = front - travel, m0 = -travel * 0.5, m1 = -travel * lerp(0.3, 0.6, run)
      along = (2 * u3 - 3 * u2 + 1) * back + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * front + (u3 - u2) * m1
      toe = 1 - 0.85 * smooth(0, 0.35, u)
      lift = LIFT(v) * (1 - 0.6 * crouch) * Math.sin(PI * Math.pow(u, lerp(0.85, 0.8, run)))
      const e = u2 * (3 - 2 * u)
      pitch = lerp(off, strike, e) + run * 0.55 * Math.max(0, fwd) * Math.sin(PI * Math.min(1, u * 1.35)) * (u < 0.74 ? 1 : 0)
    }
    // Roll about the ball when the heel lifts, about the heel at strike, so the contact stays put.
    const pz = pitch > 0 ? BALL_Z : HEEL_Z
    const c = Math.cos(pitch), s = Math.sin(pitch)
    footOut.along = along
    footOut.roll = pz - pz * c + ANKLE * s
    footOut.y = ANKLE * c + pz * s + lift
    footOut.pitch = pitch
    footOut.toe = toe
    return footOut
  }

  _step(dt) {
    const st = this.state, b = this.b, p = this.p, q = this.q, d = this.dims
    const s = this.scale
    this._dt = dt
    this.time += dt > 1 ? 0 : dt
    const time = this.time
    const dead = this.deathT >= 0
    if (dead) this.deathT += dt > 1 ? 0 : dt

    // ---- blend weights
    const seated = !!st.inVehicle && !dead
    const hasGun = this.weapon && this.weapon !== 'bat'
    const grip = this.weapon ? WEAPON_GRIP[this.weapon] : null
    const aiming = st.aiming && !dead
    const kFast = damp(14, dt), kMid = damp(9, dt), kSlow = damp(5, dt)
    const airborne = !st.grounded && !seated && !dead
    const tv = seated || dead ? 0 : st.speed / s, ts = seated || dead ? 0 : st.strafe / s
    b.lean += (clamp((tv - b.speed) * 0.06, -0.22, 0.22) - b.lean) * kMid
    b.speed += (tv - b.speed) * kFast
    b.strafe += (ts - b.strafe) * kFast
    const v = Math.hypot(b.speed, b.strafe)
    const crouching = (st.crouch || st.emote === 'cower') && !airborne && !seated && !dead
    b.move += (smooth(0.08, 0.5, v) - b.move) * kFast
    b.crouch += ((crouching ? 1 : 0) - b.crouch) * kMid
    b.aim += ((aiming && hasGun ? 1 : 0) - b.aim) * kFast
    b.long += ((grip?.twoHanded ? 1 : 0) - b.long) * kMid
    b.pitch += ((aiming ? clamp(st.aimPitch, -1.2, 1.2) : 0) - b.pitch) * damp(30, dt)
    b.air += ((airborne ? 1 : 0) - b.air) * (airborne ? kMid : kFast)
    b.seat += ((seated ? 1 : 0) - b.seat) * kMid
    b.steer += (clamp(st.steer || 0, -1, 1) - b.steer) * kMid
    b.cower += ((st.emote === 'cower' && !dead ? 1 : 0) - b.cower) * kMid
    b.talk += ((st.emote === 'talk' && !dead ? 1 : 0) - b.talk) * kSlow
    this.guardT = Math.max(0, this.guardT - (dt > 1 ? 9 : dt))
    const guardOn = (this.guardT > 0 || (aiming && !this.weapon)) && !this.weapon && !dead
    b.guard += ((guardOn ? 1 : 0) - b.guard) * kFast

    // ---- one-shots
    if (dt > 1) for (const sp of [this.land, this.flinchX, this.flinchZ, this.recoil]) { sp.x = 0; sp.v = 0 }
    if (st.grounded && !this.wasGrounded && !dead) this.land.v -= clamp(Math.abs(this.lastVy), 1.5, 9) * 0.32
    this.wasGrounded = st.grounded
    if (!st.grounded) this.lastVy = st.vy
    const landY = clamp(dt > 1 ? 0 : this.land.step(dt), -0.3, 0.05)
    const fx = dt > 1 ? 0 : clamp(this.flinchX.step(dt), -0.5, 0.5)
    const fz = dt > 1 ? 0 : clamp(this.flinchZ.step(dt), -0.5, 0.5)
    const rec = dt > 1 ? 0 : clamp(this.recoil.step(dt), -0.4, 1.6)
    this.pumpT += dt
    const act = this.act
    if (act.type) { act.t += dt / act.dur; if (act.t >= 1) act.type = null }

    // ---- gait
    const dirX = v > 0.01 ? b.strafe / v : 0, dirZ = v > 0.01 ? b.speed / v : 1
    let yawT = 0
    if (v > 0.15) {
      const back = dirZ < -0.2
      yawT = clamp(Math.atan2(back ? -dirX : dirX, Math.abs(dirZ)), -1.05, 1.05) * b.move
    }
    b.hipYaw += (yawT - b.hipYaw) * kMid
    const cr = b.crouch
    const cad = CADENCE(v) * (1 + cr * 0.35) * (1 + 0.12 * Math.abs(dirX) * (dirZ < 0.5 ? 1 : 0))
    const duty = Math.min(lerp(DUTY(v), Math.max(DUTY(v), 0.5), cr), v > 0.1 ? (0.92 * cad) / v : 1)
    if (dt < 1) this.phase = (this.phase + cad * dt) % 1
    this._duty = duty
    const ph = this.phase * TAU
    const travel = (v * duty) / cad
    const run = smooth(1.8, 4.2, v)
    const mv = b.move * (1 - b.air) * (1 - b.seat)
    const still = (1 - b.move) * (1 - b.air) * (1 - b.seat)

    // ---- hips
    const breathe = Math.sin(time * 1.7)
    const sway = Math.sin(time * 0.55)
    const bob = Math.cos(2 * (ph - PI * duty)) * lerp(0.02, -0.034, run) * mv
    const drop = lerp(0.012, lerp(0.034, 0.066, run) + (1 - Math.max(0, dirZ)) * 0.025, mv)
    let hy = 0.95 - drop + bob - cr * 0.33 + landY - 0.02 * b.guard - 0.012 * b.aim * still
    const hx = still * sway * 0.014 * (1 - cr) + mv * (1 - run) * Math.cos(ph - PI * duty) * 0.018
    hy = lerp(hy, SEAT.hipHeight / s + 0.0, b.seat)
    const hz = -cr * 0.05 * still

    // ---- death transform: tip over about the feet, turning so the body lands on its back or front
    let kx = 0, buckle = 0, gx = 0, gy = 0, gz = 0
    if (!dead && this.fallen > 0) this.fallen = Math.max(0, this.fallen - dt * 1.9)
    const down = dead || this.fallen > 0
    if (down) {
      // Falling follows deathT; getting up after revive() runs the same path back
      const T = dead ? clamp(this.deathT / 0.72, 0, 1) : this.fallen
      const e = dead ? (T < 1 ? T * T * (1.6 - 0.6 * T) : 1) : smooth(0, 1, T)
      if (dead) this.fallen = Math.max(this.fallen, T)
      const bounce = dead && this.deathT > 0.72 ? Math.exp(-(this.deathT - 0.72) * 9) * Math.sin((this.deathT - 0.72) * 24) * 0.05 : 0
      const onBack = this.deathDir.z <= 0.35
      const target = (onBack ? -1 : 1) * (PI / 2) * (onBack ? 0.985 : 0.97)
      kx = target * (e - Math.abs(bounce))
      buckle = Math.sin(PI * clamp(T / 0.95, 0, 1))
      const yaw = onBack ? Math.atan2(-this.deathDir.x, -this.deathDir.z) : Math.atan2(this.deathDir.x, this.deathDir.z)
      setE(q3, kx, yaw * smooth(0, 0.6, T), 0)
      gx = -this.deathDir.x * 0.35 * e; gz = -this.deathDir.z * 0.35 * e
      gy = (onBack ? 0.122 : 0.118) * Math.abs(Math.sin(kx)) * smooth(0, 1, T)
      this.deathOnBack = onBack
    }
    // Getting up: hand the limbs back to IK only once nearly upright
    this.deathW = dead ? this.deathW + (1 - this.deathW) * damp(16, dt) : Math.min(this.deathW, smooth(0, 0.45, this.fallen))
    const dw = this.deathW > 0.999 ? 1 : this.deathW < 0.001 ? 0 : this.deathW
    if (down) hy = lerp(hy, 0.95 - L_THIGH * (1 - Math.cos(0.7 * buckle)) * 1.6, dw)

    // ---- spine
    const leanF = b.lean + lerp(0.02, lerp(0.05, 0.2, smooth(2, 7, v)), mv) * (b.speed >= 0 ? 1 : -0.35)
    const aimLong = b.aim * b.long, aimOne = b.aim * (1 - b.long)
    const alive = 1 - dw
    let hipP = (leanF * 0.5 + cr * 0.32) * alive
    let chP = (leanF + cr * 0.5 + breathe * 0.012 + b.guard * 0.1 + aimLong * 0.06) * alive
    let chY = 0, hpY = b.hipYaw
    const twist = Math.cos(ph) * mv
    hpY += -twist * lerp(0.08, 0.16, run) * (dirZ >= 0 ? 1 : -1)
    chY += twist * lerp(0.07, 0.22, run) * (1 - b.aim) * (dirZ >= 0 ? 1 : -1)
    chY += b.hipYaw * 0.35 * (1 - b.aim) - aimLong * 0.55 + aimOne * 0.38 - b.long * (1 - b.aim) * 0.15 - b.guard * 0.25
    hpY += (-aimLong * 0.3 + aimOne * 0.2 - b.guard * 0.2) * still
    let chR = still * sway * 0.018 + mv * (1 - run) * Math.sin(ph) * 0.02
    const hpR = still * sway * -0.03 + mv * Math.cos(ph - PI * duty) * lerp(0.04, 0.03, run)
    chP += -b.pitch * 0.45 - rec * 0.05 + b.cower * 0.45
    hipP = lerp(hipP, -0.26, b.seat)
    chP = lerp(chP, -0.16 - b.pitch * 0.35 * b.aim, b.seat)
    hpY *= 1 - b.seat
    chY = lerp(chY, aimOne * 0.3 - aimLong * 0.3, b.seat)
    chR += b.seat * b.steer * -0.05
    chP += b.talk * Math.sin(time * 2.1) * 0.03
    chY += b.talk * Math.sin(time * 1.3) * 0.08

    // Punches and swings turn the shoulders
    let swingY = 0, hitPhase = 0
    if (act.type === 'punch' || act.type === 'butt') {
      hitPhase = act.t < 0.35 ? smooth(0, 0.35, act.t) : 1 - smooth(0.45, 1, act.t)
      swingY = hitPhase * 0.55 * (act.side > 0 ? -1 : 1)
    } else if (act.type === 'swing') {
      swingY = act.t < 0.35 ? -0.75 * smooth(0, 0.35, act.t) : act.t < 0.62 ? lerp(-0.75, 0.75, smooth(0.35, 0.62, act.t)) : 0.75 * (1 - smooth(0.68, 1, act.t))
    }
    chY += swingY

    p[0].set(hx, hy, hz)
    setE(q[0], hipP + fx * 0.25, hpY, hpR)
    setE(q[2], chP + fx, chY, chR + fz)
    if (down) {
      p[0].applyQuaternion(q3)
      p[0].x += gx; p[0].y += gy; p[0].z += gz
      q[0].premultiply(q3)
      q[2].premultiply(q3)
    }
    q[1].copy(q[0]); nlerp(q[1], q[2], 0.5)
    p[1].set(0, 0.09, 0).applyQuaternion(q[0]).add(p[0])
    p[2].set(0, 0.16, 0).applyQuaternion(q[1]).add(p[1])

    // ---- head: mostly looks where the character faces
    p[3].set(0, 0.25, -0.015).applyQuaternion(q[2]).add(p[2])
    const look = still * (1 - b.aim) * (1 - b.guard) * (1 - b.cower)
    const ly = look * (Math.sin(time * 0.37) * 0.28 + Math.sin(time * 0.83 + 1) * 0.12) + b.seat * -b.steer * 0.18
    const lx = look * Math.sin(time * 0.51) * 0.05
    setE(q0,
      -b.pitch * 0.8 + lx + aimLong * 0.1 + b.cower * 0.55 + b.talk * Math.sin(time * 3.3) * 0.06 + fx * 0.5 + rec * 0.02 + cr * 0.04,
      ly + b.hipYaw * 0.1 * (1 - b.aim) + b.talk * Math.sin(time * 1.9) * 0.12 + swingY * 0.15,
      aimLong * 0.12 + fz * 0.5)
    if (dw > 0) {
      setE(q1, this.deathOnBack ? 0.02 : -0.12, this.deathOnBack ? 0.55 : 1.1, 0)
      q1.premultiply(q[2])
      nlerp(q0, q1, dw)
    }
    q[4].copy(q0)
    q[3].copy(q[2]); nlerp(q[3], q[4], 0.5)
    p[4].set(0, 0.09, 0.005).applyQuaternion(q[3]).add(p[3])

    this._legs(dt, { duty, travel, v, cr, mv, still, dirX, dirZ, dw, buckle })
    this._arms(dt, { ph, run, mv, still, hasGun, grip, aiming, seated, dead, dw, rec, hitPhase, breathe, v, leanF, cr })
  }

  _legs(dt, g) {
    const p = this.p, q = this.q, b = this.b, st = this.state
    const { cr, dw } = g
    const cy = Math.cos(b.hipYaw), sy = Math.sin(b.hipYaw)
    // Travel direction in the pelvis frame
    const dx = g.dirX * cy - g.dirZ * sy, dz = g.dirX * sy + g.dirZ * cy
    const stance = g.still * Math.max(b.aim, b.guard, cr * 0.9)
    for (const side of [1, -1]) {
      const [it, is, iff, ito] = side > 0 ? [B.thighL, B.shinL, B.footL, B.toeL] : [B.thighR, B.shinR, B.footR, B.toeR]
      const S = p[it].set(side * this.dims.hipX, -0.035, 0).applyQuaternion(q[0]).add(p[0])

      // Moving
      const f = this._foot((this.phase + (side > 0 ? 0 : 0.5)) % 1, g.duty, g.travel, g.v, cr, dz)
      const lat = side * lerp(lerp(0.085, 0.06, smooth(2, 5, g.v)), 0.13, Math.max(cr * 0.6, Math.abs(dx) * 0.5))
      let x = lat + dx * f.along, z = dz * f.along + f.roll, y = f.y
      let fp = f.pitch
      const toe = lerp(1, f.toe, g.mv) * (1 - 0.8 * b.air) * (1 - dw)
      let fx = x * cy + z * sy, fz = -x * sy + z * cy
      let fy = b.hipYaw + side * 0.08

      // Standing: slightly staggered in a fighting or aiming stance
      const m = g.mv
      const lead = side > 0 ? 1 : -1
      const kneel = cr * (side < 0 ? 1 : 0)
      const ix = side * (0.105 + 0.045 * stance), iz = lead * 0.12 * stance + side * 0.012
      const iPitch = kneel * 0.75
      const iy = ANKLE + kneel * 0.075
      fx = lerp(ix, fx, m); fz = lerp(iz, fz, m); y = lerp(iy, y, m); fp = lerp(iPitch, fp, m)
      fy = lerp(side * (0.16 + 0.2 * stance * (side < 0 ? 1 : 0)) - 0.12 * stance, fy, m)

      // Airborne
      if (b.air > 0.001) {
        const up = smooth(-3, 3, st.vy)
        const ay = p[0].y - lerp(0.74, side > 0 ? 0.48 : 0.66, up)
        const az = p[0].z + lerp(side > 0 ? 0.1 : -0.12, side > 0 ? 0.2 : -0.24, up)
        fx = lerp(fx, side * 0.12, b.air); fz = lerp(fz, az, b.air); y = lerp(y, ay, b.air)
        fp = lerp(fp, side > 0 ? 0.2 : 0.7, b.air)
      }

      // Seated
      if (b.seat > 0.001) {
        const drv = b.wheel
        const o = 1 / this.scale
        fx = lerp(fx, side * lerp(0.13, 0.1, drv), b.seat)
        y = lerp(y, SEAT.pedals[1] * o + (side < 0 ? 0.015 : 0), b.seat)
        fz = lerp(fz, (SEAT.pedals[2] - (side > 0 ? 0.05 : 0)) * o, b.seat)
        fp = lerp(fp, -0.38, b.seat)
        fy = lerp(fy, side * 0.12, b.seat)
      }

      t1.set(fx, y, fz)
      setE(q[iff], fp, fy, 0)
      t2.set(Math.sin(fy + side * (0.12 + cr * 0.25)), 1.2 * b.seat, Math.cos(fy))
      solve(S, t1, t2, L_THIGH, L_SHIN, -1, q[it], q[is], p[is])

      if (dw > 0) {
        const bk = g.buckle
        const back = this.deathOnBack
        const bent = side < 0 ? 1 : 0
        setE(q0, -bk * 0.75 - (back ? bent * 0.47 + 0.04 : 0.1), side * (0.25 + bent * (back ? 0.12 : 0.5)) * (1 - bk * 0.5), side * (0.12 + bent * 0.2) * (1 - bk * 0.4))
        q1.copy(q[0]).multiply(q0)
        nlerp(q[it], q1, dw)
        q2.setFromAxisAngle(X, bk * 1.3 + (back ? bent * 0.86 : 0) + (back ? bent * 0.04 : 0.02))
        q1.copy(q[it]).multiply(q2)
        nlerp(q[is], q1, dw)
        q2.setFromAxisAngle(X, back ? 0.45 : 1.2)
        q1.copy(q[is]).multiply(q2)
        nlerp(q[iff], q1, dw)
      }
      p[is].set(0, -L_THIGH, 0).applyQuaternion(q[it]).add(S)
      p[iff].set(0, -L_SHIN, 0).applyQuaternion(q[is]).add(p[is])
      // Toes stay flat on the ground while the heel is up
      p[ito].set(0, -ANKLE, TOE_Z).applyQuaternion(q[iff]).add(p[iff])
      q[ito].copy(q[iff]).multiply(q1.setFromAxisAngle(X, -Math.max(0, fp) * toe))
    }
  }

  // Set an arm target as an offset from the shoulder centre (root axes).
  _target(arm, w, x, y, z, px, py, pz, curl) {
    arm.tw = w
    arm.tpos.set(x, y, z)
    arm.tpole.set(px, py, pz)
    arm.tcurl = curl
  }

  _gunTarget(px, py, pz, yaw, pitch, roll) {
    const R = this.armR
    setE(q0, -pitch, yaw, roll)
    R.tq.copy(q0).multiply(Q_GUN_TO_HAND)
    t0.set(HAND_GRIP, HAND_GRIP_Y, 0).applyQuaternion(R.tq)
    this._target(R, 1, px - t0.x, py - t0.y, pz - t0.z, -0.65, -0.8, -0.15, 1.35)
  }

  _arms(dt, g) {
    const { p, q, b, state: st, act, time, armL: L, armR: R } = this
    const { grip, hasGun, dead, ph, mv, run } = g
    const C = t3.set(0, 0.195, -0.01).applyQuaternion(q[2]).add(p[2])
    const driver = g.seated && st.inVehicle === 'driver'
    let support = 0
    let rate = 13

    // ---- choose targets
    this._target(R, 0, -0.2, -0.45, 0.12, -0.5, -0.4, -1, hasGun || this.weapon ? 1.35 : lerp(0.4, 1.05, run * mv))
    this._target(L, 0, 0.2, -0.45, 0.12, 0.5, -0.4, -1, lerp(0.4, 1.05, run * mv))
    R.tq.copy(q[B.handR]); L.tq.copy(q[B.handL])

    if (!dead) {
      if (g.seated) {
        rate = 18
        if (driver) this._wheelHand(L, 1, C)
        else this._lapHand(L, 1, C)
        if (driver) this._wheelHand(R, -1, C)
        else this._lapHand(R, -1, C)
      }
      if (hasGun) {
        const reloading = act.type === 'reload'
        const sway = Math.sin(ph * 2) * mv
        if (b.aim > 0.5 || (g.aiming && !reloading)) {
          const a = grip.aim
          this._gunTarget(a[0], a[1], a[2] + (g.seated && grip.twoHanded ? 0.04 : 0), 0, 0, 0)
          support = grip.twoHanded ? 1 : 0
          rate = 16
        } else if (grip.low) {
          const l = grip.low, r = run * mv
          this._gunTarget(l.pos[0], l.pos[1] + sway * 0.012 + r * 0.05, l.pos[2] + r * 0.03, l.yaw + Math.cos(ph) * mv * 0.08, l.pitch + r * 0.25 + sway * 0.03, 0)
          support = 1
          if (g.seated) { this._gunTarget(-0.16, -0.36, 0.3, 0.5, 0.5, 0); support = driver ? 0 : 1 }
        } else if (g.seated) {
          if (driver) { /* keeps both hands on the wheel */ } else this._gunTarget(-0.15, -0.36, 0.3, 0.2, -0.2, 0)
        }
        if (reloading) {
          const t = act.t
          const up = smooth(0, 0.14, t) * (1 - smooth(0.84, 1, t))
          const two = grip.twoHanded
          this._gunTarget(lerp(R.tpos.x, -0.12, 1), two ? -0.16 : -0.1, two ? 0.22 : 0.34, 0.35, 0.35 + 0.12 * Math.sin(t * 20) * up, 0.35)
          const atMag = smooth(0.08, 0.2, t) * (1 - smooth(0.3, 0.42, t)) + smooth(0.55, 0.68, t) * (1 - smooth(0.84, 0.92, t))
          const gunQ = q0.copy(R.q).multiply(q1.copy(Q_GUN_TO_HAND).invert())
          t0.fromArray(grip.mag); t0.y -= 0.05
          t0.applyQuaternion(gunQ).add(R.pos)
          t1.set(HAND_GRIP, HAND_GRIP_Y, 0).applyQuaternion(R.q)
          t0.add(t1)
          t0.x += 0.05; t0.y -= 0.03; t0.z -= 0.05
          t2.set(0.17, -0.42, 0.08)
          t0.lerpVectors(t2, t0, clamp(atMag, 0, 1))
          this._target(L, 1, t0.x, t0.y, t0.z, 0.6, -0.7, -0.4, 1.1)
          handQuat(L.tq, 1, -0.35, 0.45, 0.8, -0.8, 0.3, -0.3)
          support = t > 0.88 && two ? 1 : 0
          rate = 16
        }
      } else if (this.weapon === 'bat') {
        if (act.type === 'swing') {
          const t = act.t
          const w = t < 0.35 ? 0 : smooth(0.35, 0.62, t)
          const back = t < 0.35 ? smooth(0, 0.35, t) : 1
          const ang = lerp(-1.9, 1.1, w)
          const rr = 0.4
          this._target(R, 1, Math.sin(ang) * rr * 0.75 - 0.08, lerp(0.05, -0.1, w), Math.max(0.05, Math.cos(ang) * rr) + 0.05 * (1 - back), -0.6, -0.5, -0.4, 1.45)
          // The bat follows the fingers' thumb side: from over the shoulder, flat through the hit, across the body
          const bxd = lerp(-0.7, 0.95, w), bzd = lerp(-0.6, 0.45, w) + Math.sin(w * PI) * 0.9, byd = lerp(0.75, 0.05, smooth(0, 0.5, w))
          this._batQuat(R.tq, bxd, byd, bzd)
          rate = 30
        } else if (g.aiming || this.guardT > 0) {
          this._target(R, 1, -0.2, -0.02, 0.2, -0.8, -0.6, -0.2, 1.45)
          this._batQuat(R.tq, -0.15, 1, -0.35)
        } else if (!g.seated && mv * run < 0.5) {
          this._target(R, 1, -0.185, -0.13, 0.17, -0.5, -0.8, -0.5, 1.45)
          this._batQuat(R.tq, -0.1, 0.62, -0.78)
        }
      }
      if (b.guard > 0.05 && !this.weapon) {
        const sw = Math.sin(time * 5) * 0.012
        this._target(R, guardW(b), -0.11, -0.08 + sw, 0.24, -0.5, -1, 0, 1.45)
        handQuat(R.tq, -1, 0.15, 0.75, 0.65, 0.8, -0.1, -0.35)
        this._target(L, guardW(b), 0.09, -0.05 - sw, 0.33, 0.5, -1, 0, 1.45)
        handQuat(L.tq, 1, -0.15, 0.7, 0.7, -0.8, -0.1, -0.35)
      }
      if (act.type === 'punch') {
        const A = act.side > 0 ? L : R, sd = act.side > 0 ? 1 : -1
        const h = g.hitPhase
        this._target(A, 1, lerp(sd * 0.12, -sd * 0.02, h), lerp(-0.1, 0.06, h), lerp(0.2, 0.62, h), sd * 0.8, -0.6, 0, 1.45)
        if (this.weapon) A.tq.copy(setE(q0, 0.5 * h, 0, 0)).multiply(Q_GUN_TO_HAND)
        else handQuat(A.tq, sd, -sd * 0.05, 0.05, 1, -sd * lerp(0.9, 0.2, h), -0.9 * h, 0)
        rate = 34
      } else if (act.type === 'butt') {
        const h = g.hitPhase
        this._gunTarget(lerp(-0.14, -0.02, h), lerp(-0.12, 0.02, h), lerp(0.2, 0.42, h), lerp(0.7, 1.45, h), 0.25, 0)
        support = 1
        rate = 28
      }

      if (st.emote && !g.seated) {
        const free = this.weapon ? L : R, sd = this.weapon ? 1 : -1
        if (st.emote === 'wave') {
          const w = Math.sin(time * 9)
          this._target(free, 1, sd * (0.33 + w * 0.05), 0.27, 0.1, sd * 1, -0.6, -0.2, 0.05)
          handQuat(free.tq, sd, sd * (0.1 + w * 0.4), 1, 0.05, 0, 0, 1)
        } else if (st.emote === 'handsup') {
          for (const [A, k] of [[L, 1], [R, -1]]) {
            this._target(A, 1, k * 0.3, 0.25 + g.breathe * 0.006, 0.08, k * 1, -0.7, 0, k < 0 && this.weapon ? 1.35 : 0.08)
            handQuat(A.tq, k, k * 0.12, 1, 0.08, 0, -0.05, 1)
          }
          support = 0
        } else if (st.emote === 'cower') {
          const j = Math.sin(time * 23) * 0.004
          for (const [A, k] of [[L, 1], [R, -1]]) {
            this._target(A, 1, k * 0.13 + j, 0.21, 0.2, k * 1, -0.35, 0.5, k < 0 && this.weapon ? 1.35 : 0.5)
            handQuat(A.tq, k, -k * 0.55, 0.65, -0.35, -k * 0.6, -0.8, -0.1)
          }
          support = 0
        } else if (st.emote === 'talk') {
          for (const [A, k] of [[L, 1], [R, -1]]) {
            if (this.weapon && (k < 0 || support)) continue
            const n = Math.sin(time * 2.3 + k) * 0.5 + Math.sin(time * 3.7 + k * 2) * 0.5
            const on = smooth(-0.5, 0.4, Math.sin(time * 0.8 + k * 0.9))
            this._target(A, on, k * (0.2 + n * 0.03), -0.2 + n * 0.07, 0.29, k * 0.7, -1, -0.4, 0.3)
            handQuat(A.tq, k, k * 0.1 * n, 0.25 + n * 0.3, 0.9, -k * 0.55, 0.7, 0)
          }
        }
      }
    }

    // ---- smooth towards targets
    const k = damp(rate, dt)
    for (const A of [R, L]) {
      const fresh = A.w < 0.02
      A.w += (A.tw - A.w) * damp(rate * 0.8, dt)
      let kk = fresh ? 1 : k
      if (!fresh && dt < 1) {
        // Cap hand speed so a new pose starts gently
        const far = A.pos.distanceTo(A.tpos) * k, max = rate * 0.5 * dt
        if (far > max) kk *= max / far
      }
      A.pos.lerp(A.tpos, kk)
      nlerp(A.q, A.tq, kk)
      A.pole.lerp(A.tpole, k)
      A.curl += (A.tcurl - A.curl) * k
    }
    b.support += (support - b.support) * damp(12, dt)
    b.wheel += ((driver ? 1 : 0) - b.wheel) * damp(12, dt)

    // Pitch the whole weapon hold about the shoulder centre
    const pitchQ = q3.setFromAxisAngle(X, -b.pitch * b.aim)
    const kick = Math.max(0, g.rec)

    this._arm(-1, R, C, pitchQ, g, kick, 0)
    this._weaponPose()
    if (grip?.twoHanded && b.support > 0.01) {
      // Left hand cups the fore-end from below
      const hq = q0.copy(this._wq)
      const pump = grip.pump ? smooth(0.12, 0.24, this.pumpT) * (1 - smooth(0.3, 0.44, this.pumpT)) * 0.11 : 0
      t0.set(grip.support[0], grip.support[1], grip.support[2] - pump).applyQuaternion(hq).add(this._wp)
      t1.set(-0.75, 0.25, 0.45).applyQuaternion(hq)
      t2.set(0.15, 1, 0).applyQuaternion(hq)
      handQuat(q1, 1, t1.x, t1.y, t1.z, t2.x, t2.y, t2.z)
      t1.set(-0.036, -0.07, 0).applyQuaternion(q1)
      t0.sub(t1).sub(C)
      this._supPos.copy(t0); this._supQ.copy(q1)
    }
    // After a weapon change the last support point is kept while the hand lets go
    this._arm(1, L, C, pitchQ, g, 0, b.support > 0.01 ? b.support : 0)
  }

  _batQuat(out, x, y, z) {
    // Palm inwards, thumb side along the bat
    bz.set(x, y, z).normalize()
    by.set(0, -0.6, -0.8)
    by.addScaledVector(bz, -by.dot(bz)).normalize()
    bx.crossVectors(by, bz)
    return out.setFromRotationMatrix(mat.makeBasis(bx, by, bz))
  }

  _wheelHand(A, side, C) {
    const w = SEAT.wheel, o = 1 / this.scale
    const a = (side > 0 ? 0.15 : PI - 0.15) - this.b.steer * -1.15
    const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(w.tilt), sn = Math.sin(w.tilt)
    // Rim point; the wheel plane leans back by tilt
    const rx = ca * w.radius, ry = sa * w.radius
    t0.set((w.center[0] + rx) * o, (w.center[1] + ry * ct) * o, (w.center[2] + ry * sn) * o)
    // Thumb side follows the rim, palm faces the wheel's front
    handQuat(A.tq, side, -ca * 0.55, -sa * 0.55 * ct + 0.35, 0.75, -ca * 0.8, -sa * 0.8 * ct, -sa * 0.8 * sn + 0.25)
    t1.set(-side * HAND_GRIP, HAND_GRIP_Y + 0.005, 0).applyQuaternion(A.tq)
    this._target(A, 1, t0.x - t1.x - C.x, t0.y - t1.y - C.y, t0.z - t1.z - C.z, side * 0.75, -1, -0.1, 1.25)
  }

  _lapHand(A, side, C) {
    this._target(A, 1, side * 0.15 - C.x, this.p[0].y + 0.165 - C.y, 0.22 - C.z, side * 0.9, -0.5, -0.5, 0.35)
    handQuat(A.tq, side, -side * 0.3, -0.12, 0.95, 0, -1, -0.1)
  }

  _supPos = V()
  _supQ = Q()
  _wp = V()
  _wq = Q()

  _arm(side, A, C, pitchQ, g, kick, sup) {
    const { p, q, b } = this
    const [iu, ifo, ih, ifi] = side > 0 ? [B.armL, B.foreL, B.handL, B.fingL] : [B.armR, B.foreR, B.handR, B.fingR]
    const shrug = b.cower * 0.03 + kick * 0.008 * (side < 0 ? 1 : 0)
    const S = p[iu].set(side * this.dims.shX, 0.195 + shrug, -0.01).applyQuaternion(q[2]).add(p[2])
    const w = Math.max(A.w, sup) * (1 - g.dw)

    // Free arm: swings with the gait, hangs with a slight bend otherwise
    if (w < 0.999) {
      const { mv, run, dw } = g
      const armed = side < 0 && this.weapon ? 1 : 0
      const swing = Math.cos(g.ph) * side * mv * lerp(0.42, 0.85, run) * (armed ? 0.55 : 1)
      let ax = swing - g.leanF * 0.8 - g.cr * 0.35 + lerp(0.02, 0.18, run * mv)
      let az = side * (0.1 + armed * 0.05 + 0.03 * g.breathe * g.still + run * mv * 0.06)
      let ay = 0
      let el = lerp(0.22, lerp(0.35, 1.55, run), mv) - swing * lerp(0.25, 0.3, run) + g.cr * 0.45
      el = Math.max(0.08, el)
      if (b.air > 0.001) {
        ax = lerp(ax, side > 0 ? -0.5 : 0.35, b.air); az = lerp(az, side * 0.85, b.air); el = lerp(el, 0.8, b.air)
      }
      if (dw > 0) {
        const back = this.deathOnBack
        const f = g.dead ? clamp(this.deathT / 0.6, 0, 1) : 1
        const flail = Math.sin(PI * f)
        const up = side > 0 ? 1 : 0
        if (back) { ax = lerp(ax, lerp(0.2, 0.17, f) - flail * 0.9, dw); az = lerp(az, side * (0.75 + up * 0.75), dw); el = lerp(el, 0.12 + up * 0.35, dw); ay = lerp(ay, side * 1.35, dw) }
        else { ax = lerp(ax, -0.12 - flail * 1.0, dw); az = lerp(az, side * (0.8 + up * 1.2), dw); el = lerp(el, 0.3 + up * 0.7, dw); ay = lerp(ay, -side * 1.2 * (1 - up) - side * 1.3 * up, dw) }
      }
      // Order: twist about the arm, then swing out, then forward
      q0.setFromAxisAngle(X, ax)
      q1.set(0, 0, Math.sin(az / 2), Math.cos(az / 2))
      q0.multiply(q1)
      q1.setFromAxisAngle(Y, ay - side * run * mv * 0.35)
      q0.multiply(q1)
      q[iu].copy(q[2]).multiply(q0)
      q1.setFromAxisAngle(X, -el)
      q[ifo].copy(q[iu]).multiply(q1)
      q[ih].copy(q[ifo])
    }
    if (w > 0.001) {
      const T = t0.copy(A.pos)
      const hq = q2.copy(A.q)
      if (kick > 0) {
        T.z -= kick * lerp(0.05, 0.035, b.long)
        T.y += kick * lerp(0.03, 0.012, b.long)
        hq.premultiply(q1.setFromAxisAngle(X, -kick * lerp(0.3, 0.09, b.long)))
      }
      T.applyQuaternion(pitchQ)
      hq.premultiply(pitchQ)
      if (sup > 0) { T.lerp(this._supPos, sup); nlerp(hq, this._supQ, sup) }
      T.add(C)
      t2.copy(A.pole)
      if (sup > 0) t2.lerp(t1.set(0.45, -1, 0), sup)
      solve(S, T, t2, L_UP, L_FORE, 1, q0, q1, t1)
      nlerp(q[iu], q0, w >= 0.999 ? 1 : w)
      nlerp(q[ifo], q1, w >= 0.999 ? 1 : w)
      nlerp(q[ih], hq, w >= 0.999 ? 1 : w)
    }
    // Limit how fast each joint can turn relative to the chest, so no transition can pop
    const step = this._dt * ARM_TURN, cosStep = Math.cos(Math.min(step, PI) / 2)
    q0.copy(q[2]).conjugate()
    for (let i = 0; i < 3; i++) {
      const bone = q[i === 0 ? iu : i === 1 ? ifo : ih], prev = A.prev[i]
      q1.copy(q0).multiply(bone)
      if (step < PI && Math.abs(prev.dot(q1)) < cosStep) {
        prev.rotateTowards(q1, step)
        bone.copy(q[2]).multiply(prev)
      } else prev.copy(q1)
    }
    p[ifo].set(0, -L_UP, 0).applyQuaternion(q[iu]).add(S)
    p[ih].set(0, -L_FORE, 0).applyQuaternion(q[ifo]).add(p[ifo])
    p[ifi].set(0, -0.09, 0).applyQuaternion(q[ih]).add(p[ih])
    const curl = lerp(A.curl, 1.25, sup) * side * -1
    q[ifi].copy(q[ih]).multiply(q1.set(0, 0, Math.sin(curl / 2), Math.cos(curl / 2)))
  }

  _weaponPose() {
    const h = this.q[B.handR]
    this._wq.copy(h).multiply(q1.copy(Q_GUN_TO_HAND).invert())
    this._wp.set(HAND_GRIP, HAND_GRIP_Y, 0).applyQuaternion(h).add(this.p[B.handR])
  }

  _writeWeapon() {
    if (!this.weaponMesh) return
    this._weaponPose()
    const s = this.scale
    t0.copy(this._wp).multiplyScalar(s)
    t1.copy(UNIT).multiplyScalar(s)
    this.weaponMesh.matrix.compose(t0, this._wq, t1)
    this.weaponMesh.matrixWorldNeedsUpdate = true
    // Stowed while both hands are on the wheel
    this.weaponMesh.visible = this.b.wheel < 0.5 || this.b.aim > 0.3 || this.state.aiming
    this._muzzle.fromArray(WEAPON_GRIP[this.weapon].muzzle).applyMatrix4(this.weaponMesh.matrix)
  }

  _write() {
    const m = this.skeleton.boneMatrices, s = this.scale
    for (let i = 0, o = 0; i < BONE_COUNT; i++, o += 16) {
      const { x, y, z, w } = this.q[i], P = this.p[i], b = this.bind[i]
      const x2 = x + x, y2 = y + y, z2 = z + z
      const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2
      const wx = w * x2, wy = w * y2, wz = w * z2
      const a0 = 1 - (yy + zz), a1 = xy + wz, a2 = xz - wy
      const b0 = xy - wz, b1 = 1 - (xx + zz), b2 = yz + wx
      const c0 = xz + wy, c1 = yz - wx, c2 = 1 - (xx + yy)
      m[o] = a0 * s; m[o + 1] = a1 * s; m[o + 2] = a2 * s
      m[o + 4] = b0 * s; m[o + 5] = b1 * s; m[o + 6] = b2 * s
      m[o + 8] = c0 * s; m[o + 9] = c1 * s; m[o + 10] = c2 * s
      m[o + 12] = (P.x - (a0 * b[0] + b0 * b[1] + c0 * b[2])) * s
      m[o + 13] = (P.y - (a1 * b[0] + b1 * b[1] + c1 * b[2])) * s
      m[o + 14] = (P.z - (a2 * b[0] + b2 * b[1] + c2 * b[2])) * s
      m[o + 15] = 1
    }
    this.skeleton.boneTexture.needsUpdate = true
    this._writeWeapon()
  }
}

const guardW = (b) => smooth(0, 0.6, b.guard)
