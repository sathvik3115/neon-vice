import * as THREE from 'three'
import { B, BONE_COUNT, TOE_Z, bodyDims, bindJoints } from './bodyMesh.js'
import { takeBody, lowBody, dropBody } from '../core/bodies.js'
import { createWeaponModel, patchVertexRoughness, WEAPON_GRIP } from './WeaponModels.js'
import { randomLook, KINDS } from './looks.js'
import { createPropModel } from './Props.js'
import { Ragdoll, RB, COM } from './Ragdoll.js'
import { personOf } from './people/who.js'
import { MODES, SHOTS, O, SIZE, track, rollAngle, ANKLE, RIDE, SIT_HEIGHT, REACHES } from './poses.js'

export { randomLook, KINDS, WEAPON_GRIP, RIDE, SIT_HEIGHT, REACHES }

// Seated layout, root-local, for a 1.8 m character: multiply by `humanoid.scale` for metres.
// While seated the root origin is on the cabin floor directly under the hips.
export const SEAT = {
  hipHeight: 0.3,
  wheel: { center: [0, 0.71, 0.45], radius: 0.165, tilt: 0.45 },
  pedals: [0, 0.1, 0.66],
}

const PI = Math.PI, TAU = PI * 2
const L_UP = 0.27, L_FORE = 0.25, L_THIGH = 0.415, L_SHIN = 0.415
const BALL_Z = TOE_Z, HEEL_Z = -0.065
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

// Modes whose hands follow the pose exactly; the others let weapons and emotes use the arms.
const HARD = { swim1: 1, swim2: 1, climb: 1, hang: 1, dance: 1, lean: 1, vault: 1, mantle: 1, roll: 1, kick: 1, upBack: 1, upFront: 1 }
// Seconds to blend into a mode
const BLEND = { swim1: 0.4, swim2: 0.4, climb: 0.22, hang: 0.18, slide: 0.2, sit: 0.5, ride: 0.45, lean: 0.55, dance: 0.35, vault: 0.12, mantle: 0.14, roll: 0.12, kick: 0.12, upBack: 0.01, upFront: 0.01 }
const OLD_EMOTES = { wave: 1, handsup: 1, cower: 1, talk: 1 }
// prop, where it is held (R, L, head, both, broom), offset and rotation in that frame
const PROP_AT = {
  phone: ['handset', 'R', 0, 0, 0.012, 0, 0, 0], text: ['handset', 'R', 0.004, 0, 0.03, PI / 2, 0, 0], photo: ['camera', 'head', 0, 0.137, 0.165, 0, 0, 0],
  smoke: ['cigarette', 'R', 0.018, 0.03, 0.075, 0, -PI / 2, 0], drink: ['cup', 'R', 0.012, 0, 0.012, 0, 0, 0], eat: ['burger', 'R', 0.03, 0.0, 0.03, 0, 0, PI / 2],
  read: ['newspaper', 'both', 0, 0.05, 0.02, 0.35, 0, 0], sweep: ['broom', 'broom', 0, 0, 0, 0, 0, 0],
  box: ['box', 'both', 0, 0.035, 0, 0, 0, 0], bag: ['bag', 'R', 0, 0, 0, 0, 0, 0],
}
const SPEED_LIMIT = 15 // m/s, relative to the root: anything faster is smoothed away
const RB_BONE = [B.hips, B.chest, B.head, B.armL, B.foreL, B.armR, B.foreR, B.thighL, B.shinL, B.thighR, B.shinR]
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const w0 = V(), w1 = V(), w2 = V(), wq = Q(), wq1 = Q(), wq2 = Q(), IDQ = Q()
const ARMS = [[1, B.armL, B.foreL, B.handL, B.fingL, B.idxL], [-1, B.armR, B.foreR, B.handR, B.fingR, B.idxR]]
const LEGS = [[1, B.thighL, B.shinL, B.footL, B.toeL], [-1, B.thighR, B.shinR, B.footR, B.toeR]]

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

const NOTHING = new THREE.BufferGeometry()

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
  return { w: 0, pos: new THREE.Vector3(0, -0.4, 0.2), q: Q(), pole: new THREE.Vector3(0, -1, -0.3), curl: 0.4, tw: 0, tpos: V(), tq: Q(), tpole: V(), tcurl: 0.4, point: 0, tpoint: 0, prev: [Q(), Q(), Q()] }
}

// The modelled people (people/Person.js) come with their own code and files; until they are here, or if they never come, the body
// made in bodyMesh.js is drawn.
let people = null
const askPeople = () => (people ??= import('./people/Person.js').catch((e) => { people = null; throw e }))

// src/game/Actor.js tells which renderer the game draws with
// Humanoid.stage = [WebGLRenderer, scene, camera, () => the target the scene is drawn into, or null for the screen]

const BODY_NAMES = { head: B.head, chest: B.chest, handR: B.handR, handL: B.handL, hips: B.hips }

export class Humanoid {
  static stage = null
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
      swim: 0, climb: null, climbSpeed: 0, hang: false, slide: false, limp: 0, carry: null, stamina: 1,
      sit: null, seatHeight: null, ride: null, lean: 0,
    }
    this.lod = 0
    this.full = !!look.full // always in every detail, for the menus
    this.stage = Humanoid.stage // where shaders are made ready for
    this._ask = !!personOf(this.look)
    this._patience = this._ask ? Infinity : 0 // until when the old body is held back: nobody changes shape before the player's eyes
    this.stale = false // nobody has looked at the pose since the state changed
    this.gone = false
    this._shown = () => this._show() // the mesh has arrived from the worker
    this._geo = takeBody(this.look, this._shown)
    this.mesh = new THREE.SkinnedMesh(NOTHING, characterMaterial())
    this.mesh.bindMode = THREE.DetachedBindMode
    this.mesh.bind(this.skeleton, new THREE.Matrix4())
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5)
    this.mesh.raycast = () => {} // use hitCapsules()
    this.root.add(this.mesh)
    this._show()

    this.weapon = null
    this.weaponMesh = null
    this._muzzle = V()

    // Smoothed blend weights
    this.b = { speed: 0, strafe: 0, move: 0, hipYaw: 0, crouch: 0, aim: 0, pitch: 0, air: 0, seat: 0, steer: 0, fall: 0, long: 0, guard: 0, cower: 0, talk: 0, idle: 1, lean: 0, wheel: 0, support: 0, limp: 0, box: 0, bag: 0, tired: 0, block: 0 }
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
    this.blinkT = Math.random() * 3
    this.breath = 0
    // Full-body modes
    this.mode = null; this.modeKey = null
    this.m = new Float64Array(SIZE)
    this.shot = { type: null, t: 0, dur: 1, arg: 0 }
    const c = (this.c = { ph: 0, rel: false, variant: Math.abs((look.seed ?? 0) | 0), bike: RIDE.bike })
    c.advance = (d) => { c.ph += d; c.ph -= Math.floor(c.ph) }
    this.anchor = V(); this.anchored = false; this.startY = 0
    // Blend from the last shown pose
    this.lp = Array.from({ length: BONE_COUNT }, V); this.lq = Array.from({ length: BONE_COUNT }, Q)
    this.off = Array.from({ length: BONE_COUNT }, Q); this.offP = V()
    this.inert = { t: 1, dur: 0, pending: false }
    this.fresh = false
    // Layered moves and emotes
    this.lay = { type: null, t: 0, dur: 1, x: 0, z: 0, side: 1 }
    this.blocking = false
    this.em = { p: 0, y: 0, r: 0, hp: 0, hy: 0, hr: 0, hip: 0, shrug: 0 }
    this.emT = 0; this.emName = null
    this.lookPos = null; this.lookV = V(); this.lk = { w: 0, y: 0, p: 0, ey: 0, ep: 0 }
    this.propMesh = null; this.propKey = null; this.stow = false
    this.ground = null
    this.rag = null
    this.sy = [0.195, 0.195]
    this._acc = 0
    this._skip = (Math.random() * 2) | 0
    this._capsules = ['head', 'torso', 'legs'].map((name) => ({ name, a: V(), b: V(), r: 0.2 }))
    this.skin = null
    this.snap()
  }

  // ---- public API ----------------------------------------------------------
  setState(s) {
    Object.assign(this.state, s)
    if (s.weapon !== undefined && s.weapon !== this.weapon) this.setWeapon(s.weapon)
    if (s.dead !== undefined && s.dead !== this.deathT >= 0) s.dead ? this.die() : this.revive()
    if (this.lod === 2 && !this.stale && !this.ragdollActive && (this._pick() !== this.modeKey || !!this.state.inVehicle !== this.b.seat > 0.5)) this.stale = true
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
    this.shot.type = this.lay.type = null
    const d = this.deathDir.set(dirLocal?.x ?? 0, 0, dirLocal?.z ?? -1)
    if (d.lengthSq() < 1e-6) d.set(0, 0, -1)
    d.normalize()
    if (this.ragdollActive) return
    if (this.ground) {
      const st = this.state
      this.root.updateWorldMatrix(true, false)
      const push = dirLocal ? 2.4 + Math.random() * 0.9 : 0.5
      w0.set(d.x * push + st.strafe, dirLocal ? 0.5 : 0, d.z * push + st.speed).transformDirection(this.root.matrixWorld)
      w0.multiplyScalar(Math.hypot(d.x * push + st.strafe, dirLocal ? 0.5 : 0, d.z * push + st.speed))
      if (!st.grounded) w0.y += st.vy
      this.ragdoll({ impulse: w0, ground: this.ground })
    } else if (this.mode) this._cut(0.25)
  }

  revive() {
    this.state.dead = false
    this.deathT = -1
    if (this.ragdollActive) this.getUp()
    if (this.lod === 2) this.snap()
  }

  // ground(x, z, y): floor height under a world point, or null where nothing is loaded.
  // Once set, deaths fall as ragdolls.
  setGround(fn) { this.ground = fn ?? null }

  // ---- one-shots; each returns its length in seconds
  _shot(type, arg = 0) {
    const S = SHOTS[type]
    if (this.lod === 2 || this.state.dead || this.ragdollActive) return S.dur
    this.shot = { type, t: 0, dur: S.dur, arg }
    this.act.type = null
    this.lay.type = null
    this.anchored = false
    this.root.updateWorldMatrix(true, false)
    this.startY = this.root.matrixWorld.elements[13]
    this.modeKey = '' // restart even when the same move is repeated
    return S.dur
  }
  vault(height = 1) { return this._shot('vault', height) }
  mantle(height = 1.6) {
    const d = clamp(0.45 + height * 0.3, 0.6, 1.25)
    this._shot('mantle', height)
    this.shot.dur = d
    return d
  }
  roll() { return this._shot('roll') }
  kick() { return this._shot('kick') }

  _layer(type, dur, x = 0, z = 0, side = 1) {
    if (!this.state.dead) this.lay = { type, t: 0, dur, x, z, side }
    return dur
  }
  // dirLocal: the way the body is pushed
  stagger(dirLocal) {
    const x = dirLocal?.x ?? 0, z = dirLocal?.z ?? -1, l = Math.hypot(x, z) || 1
    this.flinchX.v += (z / l) * 4; this.flinchZ.v += (-x / l) * 4
    return this._layer('stagger', 0.75, x / l, z / l)
  }
  dodge(dirLocal) {
    const x = dirLocal?.x ?? 1, z = dirLocal?.z ?? 0, l = Math.hypot(x, z) || 1
    return this._layer('dodge', 0.45, x / l, z / l)
  }
  // -1 left, 1 right
  reach(side = 1) { return this._layer('reach', 0.7, 0, 0, side < 0 ? 1 : -1) }
  block(on = true) { this.blocking = !!on; return 0.15 }

  // Head and eyes follow a world position (a Vector3 is copied) until called with null.
  lookAt(pos) { this.lookPos = pos ? this.lookV.copy(pos) : null }

  // ---- ragdoll
  get ragdollActive() { return !!this.rag?.active }
  get ragdollSettled() { return !!this.rag?.active && this.rag.settled }

  // impulse: starting velocity of the body, world space, m/s. point: where it was hit, optional.
  ragdoll({ impulse, ground, point } = {}) {
    const r = (this.rag ??= new Ragdoll(this.dims, this.scale, { up: L_UP, fore: L_FORE, thigh: L_THIGH, shin: L_SHIN }))
    const s = this.scale
    // read the impulse first: callers may pass one of the scratch vectors used below
    const vx = impulse?.x ?? 0, vy = impulse?.y ?? 0, vz = impulse?.z ?? 0
    this.root.updateWorldMatrix(true, false)
    this.root.matrixWorld.decompose(w0, wq, w1)
    for (let i = 0; i < 11; i++) {
      const bone = RB_BONE[i], k = i * 3, com = COM[i]
      wq1.copy(wq).multiply(this.q[bone])
      r.Q[i * 4] = wq1.x; r.Q[i * 4 + 1] = wq1.y; r.Q[i * 4 + 2] = wq1.z; r.Q[i * 4 + 3] = wq1.w
      w1.fromArray(com).applyQuaternion(this.q[bone]).add(this.p[bone]).multiplyScalar(s).applyQuaternion(wq).add(w0)
      r.X[k] = w1.x; r.X[k + 1] = w1.y; r.X[k + 2] = w1.z
      // The upper body takes more of a push than the feet, so a hit topples rather than slides
      let f = 0.6 + 0.5 * clamp((w1.y - w0.y) / (1.5 * s), 0, 1.2)
      if (point) f = f * 0.8 + 0.9 * Math.exp(-w1.distanceToSquared(point) / 0.07)
      r.V[k] = vx * f; r.V[k + 1] = vy; r.V[k + 2] = vz * f
    }
    // Knees give way
    if (this.state.grounded && !this.mode) {
      w1.set(0, 0, 1).applyQuaternion(wq)
      for (const i of [RB.thighL, RB.thighR]) { r.V[i * 3] += w1.x * 0.7; r.V[i * 3 + 1] -= 0.4; r.V[i * 3 + 2] += w1.z * 0.7 }
    }
    this.relH = this.relH ?? [Q(), Q(), Q(), Q()]
    ARMS.forEach((a, i) => this.relH[i].copy(this.q[a[2]]).conjugate().multiply(this.q[a[3]]))
    LEGS.forEach((a, i) => this.relH[i + 2].copy(this.q[a[2]]).conjugate().multiply(this.q[a[3]]))
    r.start(ground ?? this.ground, ground || this.ground ? (ground ?? this.ground)(w0.x, w0.z, w0.y + 0.3) ?? w0.y : w0.y)
    r.W[RB.chest * 3 + 1] = (Math.random() - 0.5) * 2.5
    this.shot.type = this.lay.type = this.act.type = null
    this.inert.t = 1; this.inert.dur = 0
    this._ragKey = null
  }

  // World position of the hips.
  ragdollRoot(out) {
    if (this.rag?.active) return out.set(this.rag.X[0], this.rag.X[1], this.rag.X[2])
    return this.boneWorld('hips', out)
  }

  // Heading the character will face after getUp(). Turning the root to it is optional.
  ragdollYaw() {
    const f = this._lieFacing(w0)
    return Math.atan2(f.x, f.z)
  }

  _lieFacing(out) {
    const Qr = this.rag.Q
    wq2.set(Qr[4], Qr[5], Qr[6], Qr[7])
    this.onBack = w1.set(0, 0, 1).applyQuaternion(wq2).y > 0
    out.set(0, this.onBack ? -1 : 1, 0).applyQuaternion(wq2)
    out.y = 0
    if (out.lengthSq() < 1e-4) out.set(0, 0, 1)
    return out.normalize()
  }

  // Stand up from the ragdoll pose. Place the root on the floor under ragdollRoot() first.
  getUp() {
    if (!this.ragdollActive) {
      if (this.deathT < 0) return 0
      this.revive()
      return 0.53
    }
    this.gyaw = this.ragdollYaw()
    this.gpos = (this.gpos ?? V()).set(this.rag.X[0], 0, this.rag.X[2])
    this.root.updateWorldMatrix(true, false)
    this.root.matrixWorld.decompose(w0, wq, w1)
    this.gq = this.gq ?? Array.from({ length: BONE_COUNT }, Q)
    this.gp = (this.gp ?? V()).copy(this.p[0]).multiplyScalar(this.scale).applyQuaternion(wq).add(w0)
    for (let i = 0; i < BONE_COUNT; i++) this.gq[i].copy(wq).multiply(this.q[i])
    this.rag.active = false
    this.gfirst = true
    this.deathT = -1; this.fallen = 0; this.deathW = 0
    this.state.dead = false
    this.mesh.boundingSphere.center.set(0, 0.9, 0)
    const d = this._shot(this.onBack ? 'upBack' : 'upFront')
    if (this.lod === 2) this.snap()
    return d
  }

  // 0 = full, 1 = simplified mesh at half update rate, 2 = not drawn and not posed.
  setLOD(level) {
    if (level === this.lod) return
    this.lod = level
    if (this.stale) this.snap()
    this._show()
    this._writeWeapon()
    if (this.propMesh) this.propMesh.visible = level < 2
    this._acc = 0
  }

  // The mesh for the level in use. At level 2 the game draws a small figure instead (src/game/Figures.js).
  _show() {
    const e = this._geo
    if (!e) return
    const g = this.lod === 0 ? e.high || e.low : lowBody(e) || e.high
    this.mesh.visible = !!g && this.lod < 2 && !this.skin?.on && !(this._patience > performance.now())
    this.skin?.show()
    if (g) this.mesh.geometry = g
  }

  setTeamColor(hex) {
    const team = hex ?? null
    if (team === (this.look.team ?? null)) return
    this.look.team = team
    this.skin?.dress()
    const old = this._geo
    this._geo = takeBody(this.look, this._shown)
    if (this._geo.high) this._show()
    dropBody(old, this._shown)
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
    if (this.stale) this.snap()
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
    this.gone = true
    dropBody(this._geo, this._shown)
    this._geo = null
    this.skeleton.dispose()
    this.skin?.dispose()
    this._setProp(null)
  }

  // Jump straight to the settled pose for the current state (spawn, teleport, enter vehicle).
  snap() {
    this.stale = false
    if (this.ragdollActive) {
      if (this.state.dead) {
        for (let i = 0; i < 160 && !this.rag.settled; i++) this.rag.step(0.05)
        this._ragdollPose(1)
        return
      }
      this.rag.active = false
      this.mesh.boundingSphere.center.set(0, 0.9, 0)
    }
    this.shot.type = this.lay.type = null
    const act = this.act.type
    this.act.type = null
    if (this.deathT >= 0) this.deathT = 5
    for (let i = 0; i < 3; i++) this._step(4)
    this.act.type = act
    this._write()
  }

  update(dt) {
    dt = dt > 0 ? Math.min(dt, 0.1) : 0 // the first animation frame can come out negative
    if (this.ragdollActive) { this._ragdollPose(dt); return }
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

    const key = this._pick()
    if (key !== this.modeKey) {
      const shot = this.shot.type
      this.mode = shot && key === shot ? shot : key ? key.split(':')[0] : null
      if (dt <= 1) this._cut(this.mode ? BLEND[this.mode] : this.modeKey === '' ? 0.15 : 0.3)
      if (!this.mode && this.modeKey) for (const A of [this.armL, this.armR]) A.w = 0
      this.modeKey = key
      this.c.ph = 0
      this.fresh = true
    }
    const mode = this.mode, hard = HARD[mode]
    if (st.emote !== this.emName) { this.emName = st.emote; this.emT = 0 }
    this.emT += dt > 1 ? 0 : dt

    // ---- blend weights
    const seated = !!st.inVehicle && !dead
    const emote = !dead && !hard && !seated && mode !== 'slide' && mode !== 'ride' ? st.emote : null
    const busy = !!emote && !OLD_EMOTES[emote], carry = !dead && !mode && !seated ? st.carry : null
    let armed = !!this.weapon && !hard && !busy && !carry
    if (armed && (mode === 'sit' || mode === 'ride') && !(st.aiming && !WEAPON_GRIP[this.weapon].twoHanded)) armed = false
    this.stow = !!this.weapon && !armed && !dead
    const hasGun = armed && this.weapon !== 'bat'
    const grip = armed ? this.weaponMesh?.userData.grip || WEAPON_GRIP[this.weapon] : null
    const aiming = st.aiming && !dead && !hard && !busy && !carry
    this._setProp(PROP_AT[carry] ? carry : PROP_AT[emote] ? emote : null)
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
    const guardOn = (this.guardT > 0 || this.blocking || (aiming && !this.weapon)) && !armed && !dead && !mode && !seated
    b.guard += ((guardOn ? 1 : 0) - b.guard) * kFast

    b.block += ((this.blocking && !dead && !mode && !seated ? 1 : 0) - b.block) * damp(18, dt)
    b.limp += ((dead || mode || seated ? 0 : clamp(st.limp || 0, 0, 1)) - b.limp) * kSlow
    b.box += ((carry === 'box' ? 1 : 0) - b.box) * kMid
    b.bag += ((carry === 'bag' ? 1 : 0) - b.bag) * kMid
    const worn = 1 - clamp(st.stamina ?? 1, 0, 1)
    b.tired += ((worn > 0.85 && v < 0.25 && !armed && !st.emote && !carry && !mode && !seated && !dead && !crouching && !airborne && !this.lay.type ? 1 : 0) - b.tired) * kSlow
    if (dt < 1) this.breath = (this.breath + dt * (1.7 + 4.6 * worn * worn)) % TAU
    this._emoteBody(emote, dt)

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
    const lay = this.lay
    if (lay.type) { lay.t += dt / lay.dur; if (lay.t >= 1) lay.type = null }
    const breathe = Math.sin(this.breath), puff = 1 + worn * 3.2

    if (mode) {
      this._modeStep(dt, { ph: this.phase * TAU, run: 0, mv: 0, still: 1, hasGun, armed, grip, aiming, seated: false, dead: false, dw: 0, rec, hitPhase: 0, breathe, puff, v: 0, leanF: 0, cr: 0, mode, hard, emote, carry: null, fx, fz })
      return
    }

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
    const sway = Math.sin(time * 0.55)
    const bob = Math.cos(2 * (ph - PI * duty)) * lerp(0.02, -0.034, run) * mv
    const drop = lerp(0.012, lerp(0.034, 0.066, run) + (1 - Math.max(0, dirZ)) * 0.025, mv)
    // Favour the left leg: sink whenever the right foot carries the weight
    const bad = b.limp > 0.01 ? Math.sin(PI * clamp(((this.phase + 0.5) % 1) / duty, 0, 1)) * mv * b.limp : 0
    const dodge = lay.type === 'dodge' ? Math.sin(PI * clamp(lay.t * 1.15, 0, 1)) : 0
    const stag = lay.type === 'stagger' ? smooth(0, 0.18, lay.t) * (1 - smooth(0.45, 1, lay.t)) : 0
    const reachW = lay.type === 'reach' ? smooth(0, 0.35, lay.t) * (1 - smooth(0.7, 1, lay.t)) : 0
    const em = this.em
    let hy = 0.95 - drop + bob - cr * 0.33 + landY - 0.02 * b.guard - 0.012 * b.aim * still - bad * 0.05 - dodge * 0.17 - stag * 0.06 - b.tired * 0.07 - b.block * 0.03
    const hx = still * (sway * 0.014 * (1 - cr) + b.limp * 0.035) + mv * (1 - run) * Math.cos(ph - PI * duty) * 0.018 + (lay.x * (dodge * 0.13 + stag * 0.08))
    hy = lerp(hy, SEAT.hipHeight, b.seat)
    const hz = -cr * 0.05 * still + lay.z * (dodge * 0.1 + stag * 0.08) - b.tired * 0.1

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
    let hipP = (leanF * 0.5 + cr * 0.32 + lay.z * (dodge * 0.25 + stag * 0.22) + b.tired * 0.42 + em.hip) * alive
    let chP = (leanF + cr * 0.5 + breathe * 0.012 * puff + worn * 0.07 + b.guard * 0.1 + aimLong * 0.06 + lay.z * (dodge * 0.4 + stag * 0.42) + b.tired * 0.8 + em.p + b.block * 0.1 - b.box * 0.07 + bad * 0.05) * alive
    let chY = 0, hpY = b.hipYaw
    const twist = Math.cos(ph) * mv
    hpY += -twist * lerp(0.08, 0.16, run) * (dirZ >= 0 ? 1 : -1)
    chY += twist * lerp(0.07, 0.22, run) * (1 - b.aim) * (dirZ >= 0 ? 1 : -1)
    chY += b.hipYaw * 0.35 * (1 - b.aim) - aimLong * 0.55 + aimOne * 0.38 - b.long * (1 - b.aim) * 0.15 - b.guard * 0.25
    hpY += (-aimLong * 0.3 + aimOne * 0.2 - b.guard * 0.2) * still
    let chR = still * sway * 0.018 + mv * (1 - run) * Math.sin(ph) * 0.02
    chR += -lay.x * (dodge * 0.42 + stag * 0.4) - bad * 0.09 - b.bag * 0.07 + em.r - b.limp * still * 0.05
    chY += em.y + reachW * lay.side * 0.3 + this.lk.y * this.lk.w * 0.22 * (1 - b.aim)
    const hpR = -lay.x * (dodge * 0.25 + stag * 0.18) + still * sway * -0.03 + mv * Math.cos(ph - PI * duty) * lerp(0.04, 0.03, run)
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
    this._shrug = em.shrug + b.block * 0.02 + breathe * 0.004 * worn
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
      -b.pitch * 0.8 + lx + em.hp - b.tired * 0.5 + b.block * 0.12 + aimLong * 0.1 + b.cower * 0.55 + b.talk * Math.sin(time * 3.3) * 0.06 + fx * 0.5 + rec * 0.02 + cr * 0.04,
      ly + em.hy + b.hipYaw * 0.1 * (1 - b.aim) + b.talk * Math.sin(time * 1.9) * 0.12 + swingY * 0.15,
      aimLong * 0.12 + fz * 0.5 + em.hr)
    this._look(dt, q0, !dead)
    if (dw > 0) {
      setE(q1, this.deathOnBack ? 0.02 : -0.12, this.deathOnBack ? 0.55 : 1.1, 0)
      q1.premultiply(q[2])
      nlerp(q0, q1, dw)
    }
    q[4].copy(q0)
    q[3].copy(q[2]); nlerp(q[3], q[4], 0.5)
    p[4].set(0, 0.09, 0.005).applyQuaternion(q[3]).add(p[3])

    this._legs(dt, { duty, travel, v, cr, mv, still, dirX, dirZ, dw, buckle })
    this._arms(dt, { ph, run, mv, still, hasGun, armed, grip, aiming, seated, dead, dw, rec, hitPhase, breathe, v, leanF, cr, emote, carry, reachW, stag, dodge })
    this._finish(dt)
  }

  // Which full-body mode the state asks for, as a key that changes when a blend is needed
  _pick() {
    const st = this.state
    if (this.deathT >= 0 || this.fallen > 0.35) return null
    if (this.shot.type) return this.shot.type
    if (st.inVehicle) return null
    if (st.ride) return 'ride'
    if (st.swim) return st.swim === 2 ? 'swim2' : 'swim1'
    if (st.climb) return st.climb === 'fence' ? 'climb:fence' : 'climb:ladder'
    if (st.hang) return 'hang'
    if (st.slide) return 'slide'
    if (st.sit) return st.sit === 'chair' ? 'sit:chair' : `sit:${st.sit}`
    if ((st.emote === 'dance' || st.emote === 'lean') && st.grounded && Math.abs(st.speed) + Math.abs(st.strafe) < 0.35) return st.emote
    return null
  }

  // Blend from the pose shown last to whatever comes next
  _cut(seconds) { this.inert.pending = true; this.inert.dur = seconds }

  _modeStep(dt, g) {
    const { m, c, p, q, b, state: st, scale: s, mode } = this
    c.rel = false; c.look = 0
    if (MODES[mode]) {
      c.t = this.time; c.dt = dt > 1 ? 0 : dt; c.s = s
      c.speed = st.speed; c.strafe = st.strafe; c.vy = st.vy; c.steer = b.steer; c.breathe = g.breathe * g.puff; c.sway = Math.sin(this.time * 0.55)
      c.lean += ((st.lean || 0) - c.lean) * damp(9, dt)
      if (!(c.lean === c.lean)) c.lean = 0
      c.climbSpeed = st.climbSpeed || 0; c.kind = mode === 'climb' ? st.climb : st.sit; c.seatHeight = st.seatHeight
      c.spd = 0
      MODES[mode](m, c)
    } else {
      const shot = this.shot
      shot.t += dt
      const u = Math.min(1, shot.t / shot.dur)
      track(m, SHOTS[mode].keys, u)
      if (mode === 'vault' || mode === 'mantle') this._plantHands(u)
      if (shot.t >= shot.dur) shot.type = null
    }
    const em = this.em, soft = mode === 'sit' ? 1 : 0
    p[0].set(m[0], m[1], m[2])
    this._shrug = em.shrug * soft + (mode === 'hang' ? 0.035 : 0)
    setE(q[0], m[3], m[4], m[5])
    setE(q[2], m[6] + g.fx * 0.7 + em.p * soft - b.pitch * 0.4 * b.aim, m[7] + em.y * soft + this.lk.y * this.lk.w * 0.22 * soft, m[8] + g.fz * 0.7 + em.r * soft)
    q[1].copy(q[0]); nlerp(q[1], q[2], 0.5)
    p[1].set(0, 0.09, 0).applyQuaternion(q[0]).add(p[0])
    p[2].set(0, 0.16, 0).applyQuaternion(q[1]).add(p[1])
    p[3].set(0, 0.25, -0.015).applyQuaternion(q[2]).add(p[2])
    const idle = mode === 'sit' || mode === 'lean' ? (g.emote ? 0.3 : 1) : 0
    setE(q0, m[9] + em.hp * soft + g.fx * 0.4, m[10] + em.hy * soft + idle * (Math.sin(this.time * 0.37) * 0.4 + Math.sin(this.time * 0.83 + 1) * 0.15), m[11] + em.hr * soft)
    this._look(dt, q0, soft || c.look)
    q[4].copy(q0)
    q[3].copy(q[2]); nlerp(q[3], q[4], 0.5)
    p[4].set(0, 0.09, 0.005).applyQuaternion(q[3]).add(p[3])

    for (const [side, it, is, iff, ito] of LEGS) {
      const o = side > 0 ? O.footL : O.footR
      const S = p[it].set(side * this.dims.hipX, -0.035, 0).applyQuaternion(q[0]).add(p[0])
      t1.set(m[o], m[o + 1], m[o + 2])
      setE(q[iff], m[o + 3], m[o + 4], 0)
      t2.set(m[o + 5], m[o + 6], m[o + 7])
      solve(S, t1, t2, L_THIGH, L_SHIN, -1, q[it], q[is], p[is])
      p[is].set(0, -L_THIGH, 0).applyQuaternion(q[it]).add(S)
      p[iff].set(0, -L_SHIN, 0).applyQuaternion(q[is]).add(p[is])
      const flat = mode === 'swim1' || mode === 'swim2' ? 0 : m[o + 3] > 0 && m[o + 3] < 1.3 ? 0.9 : 0
      p[ito].set(0, -ANKLE, TOE_Z).applyQuaternion(q[iff]).add(p[iff])
      q[ito].copy(q[iff]).multiply(q1.setFromAxisAngle(X, -Math.max(0, m[o + 3]) * flat))
    }
    this._arms(dt, g)
    if (mode === 'roll') this._tumble(rollAngle(Math.min(1, this.shot.t / this.shot.dur)))
    if (mode === 'upBack' || mode === 'upFront') { this._rise(Math.min(1, this.shot.t / this.shot.dur)); this._finish(dt, true) } else this._finish(dt)
  }

  // Hands stay on the obstacle, in world space, however the caller moves the root
  _plantHands(u) {
    const { m, scale: s, shot } = this
    const mantle = shot.type === 'mantle'
    const root = this.root
    root.updateWorldMatrix(true, false)
    const y = (this.startY + shot.arg - root.matrixWorld.elements[13]) / s
    const ahead = mantle ? REACHES.mantleWall / s + 0.05 : 0.36
    if (!this.anchored) {
      this.anchor.set(0, y * s, ahead * s).applyMatrix4(root.matrixWorld)
      if (u > (mantle ? 0.2 : 0.14)) this.anchored = true
    }
    const a = root.worldToLocal(w0.copy(this.anchor)).multiplyScalar(1 / s)
    const w = mantle ? 1 - smooth(0.6, 0.76, u) : smooth(0.02, 0.14, u) * (1 - smooth(0.56, 0.68, u))
    const set = (o, sd) => {
      const v = [a.x + sd * (mantle ? 0.21 : 0.17), a.y + 0.03, a.z, 0, mantle && u < 0.3 ? 0.2 : -0.15, 1, 0, -1, 0.1, sd * 0.7, mantle && u > 0.3 ? 0.5 : -0.6, -0.6, mantle && u < 0.3 ? 0.9 : 0.15]
      for (let i = 0; i < 13; i++) m[o + i] = lerp(m[o + i], v[i], w)
    }
    set(O.handL, 1)
    if (mantle) set(O.handR, -1)
  }

  // Turn the finished pose about its middle and rest it on the ground
  _tumble(angle) {
    const { p, q } = this
    q3.setFromAxisAngle(X, angle)
    const k = smooth(0.05, 0.6, angle) * smooth(TAU - 0.05, TAU - 0.9, angle)
    let low = 9
    for (let i = 0; i < BONE_COUNT; i++) {
      p[i].y -= 0.38; p[i].z -= 0.02
      p[i].applyQuaternion(q3)
      p[i].y += 0.38; p[i].z += 0.02
      q[i].premultiply(q3)
    }
    const at = (i, y, z, r) => { t0.set(0, y, z).applyQuaternion(q[i]).add(p[i]); low = Math.min(low, t0.y - r) }
    at(B.head, 0.13, 0.01, 0.13); at(B.chest, 0.13, -0.02, 0.12); at(B.chest, 0.2, -0.02, 0.11); at(B.hips, -0.02, -0.02, 0.12)
    for (const i of [B.shinL, B.shinR]) at(i, 0, 0, 0.06)
    for (const i of [B.footL, B.footR]) { at(i, -ANKLE, 0.12, 0.005); at(i, -ANKLE, -0.05, 0.005) }
    for (let i = 0; i < BONE_COUNT; i++) p[i].y -= low * k
  }

  // Get-up keyframes play where the body lies, then turn and slide home to the root
  _rise(u) {
    const { p, q, scale: s } = this
    this.root.updateWorldMatrix(true, false)
    this.root.matrixWorld.decompose(w0, wq, w1)
    w1.set(0, 0, 1).applyQuaternion(wq)
    const yaw = wrap(this.gyaw - Math.atan2(w1.x, w1.z)) * (1 - smooth(0.5, 0.95, u))
    wq.conjugate()
    w1.copy(this.gpos).setY(w0.y).sub(w0).applyQuaternion(wq).multiplyScalar((1 - smooth(0.2, 0.9, u)) / s)
    if (w1.lengthSq() > 4) w1.setLength(2)
    q3.setFromAxisAngle(Y, yaw)
    for (let i = 0; i < BONE_COUNT; i++) { p[i].applyQuaternion(q3).add(w1); q[i].premultiply(q3) }
    const w = 1 - smooth(0, 0.34, u)
    if (w <= 0) return
    w1.copy(this.gp).sub(w0).applyQuaternion(wq).multiplyScalar(1 / s)
    p[0].lerp(w1, w)
    // Keep every joint turning the way it started, however far the keyframes move meanwhile
    this.gl = this.gl ?? Array.from({ length: BONE_COUNT }, Q)
    const first = this.gfirst
    this.gfirst = false
    for (let i = 0; i < BONE_COUNT; i++) {
      wq1.copy(wq).multiply(this.gq[i])
      const a = q[i], l = this.gl[i]
      if (a.dot(first ? wq1 : l) < 0) a.set(-a.x, -a.y, -a.z, -a.w)
      l.copy(a)
      const d = clamp(a.dot(wq1), -0.9995, 0.9995), th = Math.acos(d), sn = Math.sin(th)
      const ka = Math.sin((1 - w) * th) / sn, kb = Math.sin(w * th) / sn
      a.set(a.x * ka + wq1.x * kb, a.y * ka + wq1.y * kb, a.z * ka + wq1.z * kb, a.w * ka + wq1.w * kb).normalize()
    }
    this._fk()
  }

  // Joint positions from rotations
  _fk() {
    const { p, q, dims: d } = this
    p[1].set(0, 0.09, 0).applyQuaternion(q[0]).add(p[0])
    p[2].set(0, 0.16, 0).applyQuaternion(q[1]).add(p[1])
    p[3].set(0, 0.25, -0.015).applyQuaternion(q[2]).add(p[2])
    p[4].set(0, 0.09, 0.005).applyQuaternion(q[3]).add(p[3])
    for (const [sd, u, f, h, g, x] of ARMS) {
      p[u].set(sd * d.shX, this.sy[sd > 0 ? 0 : 1], -0.01).applyQuaternion(q[2]).add(p[2])
      p[f].set(0, -L_UP, 0).applyQuaternion(q[u]).add(p[u])
      p[h].set(0, -L_FORE, 0).applyQuaternion(q[f]).add(p[f])
      p[g].set(0, -0.09, 0).applyQuaternion(q[h]).add(p[h])
      p[x].copy(p[g])
    }
    for (const [sd, t, sh, f, o] of LEGS) {
      p[t].set(sd * d.hipX, -0.035, 0).applyQuaternion(q[0]).add(p[0])
      p[sh].set(0, -L_THIGH, 0).applyQuaternion(q[t]).add(p[t])
      p[f].set(0, -L_SHIN, 0).applyQuaternion(q[sh]).add(p[sh])
      p[o].set(0, -ANKLE, TOE_Z).applyQuaternion(q[f]).add(p[f])
    }
  }

  // Last stage of a step: carry the previous pose over into a new one, then eyes
  _finish(dt, skip = false) {
    const { p, q, lp, lq, off, inert: I } = this
    if (dt > 1 || skip) { I.pending = false; I.t = 1; I.dur = 0 } else {
      if (!I.pending) {
        const lim = Math.max(0.1, SPEED_LIMIT * dt), l2 = lim * lim
        const extra = I.t < I.dur ? 1 - smooth(0, I.dur, I.t) : 0
        if (extra === 0 && (p[B.handL].distanceToSquared(lp[B.handL]) > l2 || p[B.handR].distanceToSquared(lp[B.handR]) > l2 || p[B.footL].distanceToSquared(lp[B.footL]) > l2 || p[B.footR].distanceToSquared(lp[B.footR]) > l2 || p[4].distanceToSquared(lp[4]) > l2)) this._cut(0.18)
      }
      if (I.pending) {
        I.pending = false
        I.t = 0
        for (let i = 0; i < B.eyes; i++) off[i].copy(q[i]).conjugate().premultiply(lq[i])
        this.offP.subVectors(lp[0], p[0])
        // Long ways take longer
        let far = 0
        for (const i of [B.head, B.handL, B.handR, B.footL, B.footR]) far = Math.max(far, p[i].distanceToSquared(lp[i]))
        I.dur = Math.max(I.dur, Math.min(0.45, Math.sqrt(far) * 0.15))
      }
      if (I.t < I.dur) {
        I.t += dt
        const w = 1 - smooth(0, I.dur, I.t)
        if (w > 0) {
          for (let i = 0; i < B.eyes; i++) { wq2.copy(IDQ); nlerp(wq2, off[i], w); q[i].premultiply(wq2) }
          p[0].addScaledVector(this.offP, w)
          this._fk()
        }
      }
    }
    for (let i = 0; i < B.eyes; i++) { lp[i].copy(p[i]); lq[i].copy(q[i]) }
    this.fresh = false
    this._eyes(dt)
  }

  _ragdollPose(dt) {
    const r = this.rag, { p, q, root, scale: s } = this
    const moving = !r.settled
    r.step(dt)
    const e = root.position, f = root.quaternion
    const key = e.x + e.y * 3.1 + e.z * 7.7 + f.x * 1.3 + f.y * 1.7 + f.w * 2.3
    if (!moving && key === this._ragKey) return
    this._ragKey = key
    root.updateWorldMatrix(true, false)
    root.matrixWorld.decompose(w0, wq, w1)
    wq.conjugate()
    for (let i = 0; i < 11; i++) q[RB_BONE[i]].set(r.Q[i * 4], r.Q[i * 4 + 1], r.Q[i * 4 + 2], r.Q[i * 4 + 3]).premultiply(wq)
    p[0].set(r.X[0], r.X[1], r.X[2]).sub(w0).applyQuaternion(wq).multiplyScalar(1 / s)
    q[1].copy(q[0]); nlerp(q[1], q[2], 0.5)
    q[3].copy(q[2]); nlerp(q[3], q[4], 0.5)
    // Wrists and ankles go slack
    const w = smooth(0, 0.4, r.t)
    ARMS.forEach(([sd, , fo, h, g, x], i) => {
      wq1.copy(this.relH[i]); nlerp(wq1, IDQ, w)
      q[h].copy(q[fo]).multiply(wq1)
      const c = -sd * 0.55
      q[g].copy(q[h]).multiply(q1.set(0, 0, Math.sin(c / 2), Math.cos(c / 2))); q[x].copy(q[g])
    })
    LEGS.forEach(([, , sh, fo, to], i) => {
      wq1.copy(this.relH[i + 2]); nlerp(wq1, q1.setFromAxisAngle(X, 0.5), w)
      q[fo].copy(q[sh]).multiply(wq1); q[to].copy(q[fo])
    })
    this.sy[0] = this.sy[1] = 0.195
    this._fk()
    for (let i = 0; i < B.eyes; i++) { this.lp[i].copy(p[i]); this.lq[i].copy(q[i]) }
    this._eyes(dt)
    this.mesh.boundingSphere.center.copy(p[0]).multiplyScalar(s)
    this._write()
  }

  // Head turn towards lookPos; out is the head rotation in root space and is changed in place
  _look(dt, out, allow) {
    const k = this.lk
    let w = 0, ty = 0, tp = 0
    if (this.lookPos && allow) {
      this.root.updateWorldMatrix(true, false)
      w1.set(0, 0.12, 0).add(this.p[4])
      this.root.worldToLocal(w0.copy(this.lookPos)).multiplyScalar(1 / this.scale).sub(w1)
      ty = Math.atan2(w0.x, w0.z); tp = Math.atan2(w0.y, Math.hypot(w0.x, w0.z))
      if (Math.abs(ty) < 2.2) w = 1
      else ty = k.y
    } else { ty = k.y; tp = k.p }
    k.w += (w - k.w) * damp(5, dt)
    const hy = clamp(ty, -1.15, 1.15), hp = clamp(tp, -0.65, 0.6)
    k.y += (hy - k.y) * damp(8, dt); k.p += (hp - k.p) * damp(8, dt)
    if (k.w > 0.002) nlerp(out, setE(wq, -k.p * 0.85, k.y * 0.92, 0), k.w)
    // Eyes lead the head
    k.ey = clamp(ty - k.y * 0.92, -0.5, 0.5) * k.w; k.ep = clamp(tp - k.p * 0.85, -0.4, 0.4) * k.w
  }

  _eyes(dt) {
    const { p, q } = this
    if (dt < 1) this.blinkT -= dt
    if (this.blinkT < -0.13) this.blinkT = 1.6 + Math.random() * 3.6
    const shut = this.state.dead || this.blinkT < 0
    q[B.eyes].copy(q[B.head]); q[B.lids].copy(q[B.head])
    const glance = Math.sin(this.time * 0.9 + Math.sin(this.time * 0.31) * 3) * (1 - this.lk.w)
    p[B.eyes].set(clamp(this.lk.ey * 0.012 + (glance > 0.8 ? 0.003 : glance < -0.8 ? -0.003 : 0), -0.005, 0.005), this.lk.ep * 0.008, 0).applyQuaternion(q[B.head]).add(p[B.head])
    // Open lids sit inside the head
    if (shut) p[B.lids].copy(p[B.head])
    else p[B.lids].set(0, 0.015, -0.05).applyQuaternion(q[B.head]).add(p[B.head])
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
        fx = lerp(fx, side * lerp(0.13, 0.1, drv), b.seat)
        y = lerp(y, SEAT.pedals[1] + (side < 0 ? 0.015 : 0), b.seat)
        fz = lerp(fz, SEAT.pedals[2] - (side > 0 ? 0.05 : 0), b.seat)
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
    L.tpoint = R.tpoint = 0
    L.direct = R.direct = false
    this._target(R, 0, -0.2, -0.45, 0.12, -0.5, -0.4, -1, g.armed ? 1.35 : lerp(0.4, 1.05, run * mv))
    this._target(L, 0, 0.2, -0.45, 0.12, 0.5, -0.4, -1, lerp(0.4, 1.05, run * mv))
    R.tq.copy(q[B.handR]); L.tq.copy(q[B.handL])

    if (g.mode) {
      const m = this.m, o = this.c.rel ? ZERO : C
      for (const [A, sd, i] of [[L, 1, O.handL], [R, -1, O.handR]]) {
        this._put(A, sd, 1, t0.set(m[i] - o.x, m[i + 1] - o.y, m[i + 2] - o.z), null, m[i + 3], m[i + 4], m[i + 5], m[i + 6], m[i + 7], m[i + 8], m[i + 9], m[i + 10], m[i + 11], m[i + 12])
        A.direct = !!g.hard || g.mode === 'ride'
      }
      if (g.mode === 'ride' && hasGun) R.direct = false
    }
    if (!dead && !g.hard) {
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
      } else if (g.armed) {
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
      if (b.guard > 0.05 && !g.armed && !g.mode) {
        const sw = Math.sin(time * 5) * 0.012
        this._target(R, guardW(b), -0.11, -0.08 + sw, 0.24, -0.5, -1, 0, 1.45)
        handQuat(R.tq, -1, 0.15, 0.75, 0.65, 0.8, -0.1, -0.35)
        this._target(L, guardW(b), 0.09, -0.05 - sw, 0.33, 0.5, -1, 0, 1.45)
        handQuat(L.tq, 1, -0.15, 0.7, 0.7, -0.8, -0.1, -0.35)
        if (this.blocking) {
          this._target(R, guardW(b), -0.1, 0.02, 0.23, -0.5, -1, 0.3, 1.45)
          handQuat(R.tq, -1, 0.2, 1, 0.12, 0.5, 0, -0.85)
          this._target(L, guardW(b), 0.085, 0.045, 0.27, 0.5, -1, 0.3, 1.45)
          handQuat(L.tq, 1, -0.2, 1, 0.12, -0.5, 0, -0.85)
          rate = 20
        }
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

      if (g.emote) {
        const free = g.armed ? L : R, sd = g.armed ? 1 : -1
        if (st.emote === 'wave') {
          const w = Math.sin(time * 9)
          this._target(free, 1, sd * (0.33 + w * 0.05), 0.27, 0.1, sd * 1, -0.6, -0.2, 0.05)
          handQuat(free.tq, sd, sd * (0.1 + w * 0.4), 1, 0.05, 0, 0, 1)
        } else if (st.emote === 'handsup') {
          for (const [A, k] of [[L, 1], [R, -1]]) {
            this._target(A, 1, k * 0.3, 0.25 + g.breathe * 0.006, 0.08, k * 1, -0.7, 0, k < 0 && g.armed ? 1.35 : 0.08)
            handQuat(A.tq, k, k * 0.12, 1, 0.08, 0, -0.05, 1)
          }
          support = 0
        } else if (st.emote === 'cower') {
          const j = Math.sin(time * 23) * 0.004
          for (const [A, k] of [[L, 1], [R, -1]]) {
            this._target(A, 1, k * 0.13 + j, 0.21, 0.2, k * 1, -0.35, 0.5, k < 0 && g.armed ? 1.35 : 0.5)
            handQuat(A.tq, k, -k * 0.55, 0.65, -0.35, -k * 0.6, -0.8, -0.1)
          }
          support = 0
        } else if (st.emote === 'talk') {
          for (const [A, k] of [[L, 1], [R, -1]]) {
            if (g.armed && (k < 0 || support)) continue
            const n = Math.sin(time * 2.3 + k) * 0.5 + Math.sin(time * 3.7 + k * 2) * 0.5
            const on = smooth(-0.5, 0.4, Math.sin(time * 0.8 + k * 0.9))
            this._target(A, on, k * (0.2 + n * 0.03), -0.2 + n * 0.07, 0.29, k * 0.7, -1, -0.4, 0.3)
            handQuat(A.tq, k, k * 0.1 * n, 0.25 + n * 0.3, 0.9, -k * 0.55, 0.7, 0)
          }
        } else rate = this._emoteArms(g.emote, L, R, C, g) || rate
      }
      if (g.carry) { this._carryArms(g, L, R, C); rate = 15 }
      const lay = this.lay
      if (g.stag > 0.02) {
        const w = Math.sin(time * 17) * 0.05
        if (!g.armed) this._put(R, -1, g.stag * 0.85, t0.set(-0.46, -0.08 + w, 0.12 - lay.z * 0.1), null, -0.9, 0.15, 0.4, 0.2, -1, 0, -0.6, -0.8, -0.4, 0.15)
        if (!support) this._put(L, 1, g.stag * 0.85, t0.set(0.46, -0.03 - w, 0.15 - lay.z * 0.1), null, 0.9, 0.2, 0.4, -0.2, -1, 0, 0.6, -0.8, -0.4, 0.15)
      }
      if (g.dodge > 0.05 && !g.armed) {
        this._put(R, -1, g.dodge, t0.set(-0.15, -0.12, 0.24), null, 0.2, 0.75, 0.55, 0.8, 0, -0.4, -0.6, -1, 0, 1.2)
        this._put(L, 1, g.dodge, t0.set(0.13, -0.08, 0.28), null, -0.2, 0.75, 0.55, -0.8, 0, -0.4, 0.6, -1, 0, 1.2)
      }
      if (g.reachW > 0.01) {
        const A = lay.side > 0 ? L : R, sd = lay.side, pull = smooth(0.4, 0.75, lay.t)
        this._put(A, sd, g.reachW, t0.set(sd * lerp(0.2, 0.3, pull), lerp(-0.42, -0.4, pull), lerp(0.46, 0.24, pull)), null, -sd * 0.1, -0.1, 1, -sd * 0.25, lerp(-1, -0.3, pull), 0, sd * 0.7, -0.5, -0.7, lerp(0.3, 1.35, smooth(0.25, 0.4, lay.t)))
        if (sd > 0) support = 0
        rate = 20
      }
      if (b.tired > 0.02 && !g.armed) {
        for (const [A, sd, i] of [[L, 1, B.shinL], [R, -1, B.shinR]]) {
          t0.copy(p[i]).sub(C); t0.y += 0.11; t0.z += 0.07; t0.x += sd * 0.02
          this._put(A, sd, b.tired, t0, null, -sd * 0.45, -0.8, 0.35, 0, -0.45, -0.9, sd * 1, 0.1, -0.5, 0.4)
        }
      } else if (b.limp > 0.25 && !g.armed && !g.emote && !g.carry && run < 0.4) {
        t0.set(-0.045, -0.17, 0.1).applyQuaternion(q[B.thighR]).add(p[B.thighR]).sub(C)
        this._put(R, -1, smooth(0.25, 0.7, b.limp), t0, null, 0.35, -0.9, 0.2, 0.5, -0.2, -0.85, -0.8, 0, -0.7, 0.5)
      }
    }

    // ---- smooth towards targets
    const k = damp(rate, dt)
    for (const A of [R, L]) {
      A.point += (A.tpoint - A.point) * damp(14, dt)
      if (A.direct || this.fresh) {
        A.w = A.tw; A.pos.copy(A.tpos); A.q.copy(A.tq); A.pole.copy(A.tpole)
        A.curl += (A.tcurl - A.curl) * (dt > 1 ? 1 : damp(18, dt))
        continue
      }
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
    if (g.hard) b.support = 0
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
    const w = SEAT.wheel
    const turn = this.b.steer * side, a = side > 0 ? 0.15 + turn * (turn > 0 ? 0.62 : 1.15) : PI - 0.15 - turn * (turn > 0 ? 0.62 : 1.15)   // the hand that goes over the top lets the rim slide through
    const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(w.tilt), sn = Math.sin(w.tilt)
    // Rim point; the wheel plane leans back by tilt
    const rx = ca * w.radius, ry = sa * w.radius
    t0.set(w.center[0] + rx, w.center[1] + ry * ct, w.center[2] + ry * sn)
    // Thumb side follows the rim, palm faces the wheel's front
    handQuat(A.tq, side, -ca * 0.55, -sa * 0.55 * ct + 0.35, 0.75, -ca * 0.8, -sa * 0.8 * ct, -sa * 0.8 * sn + 0.25)
    t1.set(-side * HAND_GRIP, HAND_GRIP_Y + 0.005, 0).applyQuaternion(A.tq)
    this._target(A, 1, t0.x - t1.x - C.x, t0.y - t1.y - C.y, t0.z - t1.z - C.z, side * 0.75, -1, -0.1, 1.25)
  }

  _lapHand(A, side, C) {
    this._target(A, 1, side * 0.15 - C.x, this.p[0].y + 0.165 - C.y, 0.22 - C.z, side * 0.9, -0.5, -0.5, 0.35)
    handQuat(A.tq, side, -side * 0.3, -0.12, 0.95, 0, -1, -0.1)
  }

  // Hand target: grip point (or a point of a held prop, P in prop space) at `at`, relative to the
  // shoulder centre; finger direction, palm normal, elbow pole, curl.
  _put(A, side, w, at, P, fx, fy, fz, nx, ny, nz, px, py, pz, curl) {
    if (w <= 0.001) return
    handQuat(wq, side, fx, fy, fz, nx, ny, nz)
    w2.set(-side * HAND_GRIP + (P ? P[0] : 0), HAND_GRIP_Y - (P ? P[2] : 0), P ? P[1] : 0).applyQuaternion(wq)
    w2.subVectors(at, w2)
    if (w >= 0.999 || A.tw <= 0.001) {
      this._target(A, w, w2.x, w2.y, w2.z, px, py, pz, curl)
      A.tq.copy(wq)
    } else { // on top of another target
      A.tpos.lerp(w2, w); nlerp(A.tq, wq, w)
      A.tpole.lerp(w2.set(px, py, pz), w); A.tcurl = lerp(A.tcurl, curl, w); A.tw = Math.max(A.tw, w)
    }
  }

  // Hand closed round a shaft: thumb and finger directions
  _hold(A, side, w, at, tx, ty, tz, fx, fy, fz, px, py, pz) {
    const nx = side * (fy * tz - fz * ty), ny = side * (fz * tx - fx * tz), nz = side * (fx * ty - fy * tx)
    const d = fx * tx + fy * ty + fz * tz
    this._put(A, side, w, at, null, fx - tx * d, fy - ty * d, fz - tz * d, nx, ny, nz, px, py, pz, 1.4)
  }

  _mouth(C, out) { return out.set(0, 0.052, 0.122).applyQuaternion(this.q[B.head]).add(this.p[B.head]).sub(C) }

  // How far the hand is at the mouth, 0 to 1, for smoke, drink and eat
  _sip(period, a, b, c, d) {
    const u = (this.emT + 0.5) % period
    return smooth(a, b, u) * (1 - smooth(c, d, u))
  }

  // Torso and head part of an emote
  _emoteBody(e, dt) {
    const E = this.em, t = this.time
    let p = 0, y = 0, r = 0, hp = 0, hy = 0, hr = 0, hip = 0, sh = 0
    if (e === 'phone') { hr = 0.13 + Math.sin(t * 0.9) * 0.03; hp = 0.05 + Math.sin(t * 1.7) * 0.05; y = Math.sin(t * 0.5) * 0.08 }
    else if (e === 'text') { hp = 0.42; p = 0.04 } else if (e === 'photo') { p = 0.05; hp = -0.03 } else if (e === 'smoke') hp = -0.12 * this._sip(6, 2, 2.5, 3.6, 4.4)
    else if (e === 'drink') hp = 0.1 * this._sip(4.6, 0.5, 1, 2.2, 2.7)
    else if (e === 'eat') { hp = 0.16 * this._sip(3.4, 0.4, 0.8, 1.2, 1.6) + 0.06 + Math.sin(t * 9) * 0.02 } else if (e === 'argue') { p = 0.1 + 0.05 * Math.max(0, Math.sin(t * 5.2)); hp = -0.04; y = Math.sin(t * 1.3) * 0.14; hy = -y * 0.7; hr = Math.sin(t * 2.1) * 0.07 }
    else if (e === 'point') y = 0.14
    else if (e === 'clap') hp = 0.03
    else if (e === 'shrug') { const w = this._shrugW(); sh = 0.045 * w; hr = 0.16 * w; hp = -0.03 * w } else if (e === 'read') { hp = 0.26; hy = Math.sin(t * 0.7) * 0.1 } else if (e === 'watch') { hp = 0.4; hy = 0.12; p = 0.03 } else if (e === 'sweep') { const a = Math.sin((t * TAU) / 1.5); p = 0.3; hp = 0.12; y = a * 0.16; hip = 0.12; hy = a * 0.1 } else if (e === 'hail') { r = -0.07; hp = -0.06 } else if (e === 'talk') { hp = Math.sin(t * 2.6) * 0.04; hr = Math.sin(t * 1.1) * 0.04 }
    const k = damp(8, dt)
    E.p += (p - E.p) * k; E.y += (y - E.y) * k; E.r += (r - E.r) * k; E.hip += (hip - E.hip) * k
    E.hp += (hp - E.hp) * k; E.hy += (hy - E.hy) * k; E.hr += (hr - E.hr) * k; E.shrug += (sh - E.shrug) * k
  }

  _shrugW() { const u = this.emT % 2.6; return smooth(0, 0.25, u) * (1 - smooth(1.1, 1.6, u)) }

  _emoteArms(e, L, R, C, g) {
    const t = this.time, p = this.p, q = this.q
    if (e === 'phone') {
      t0.set(-0.128, 0.05, 0.03).applyQuaternion(q[4]).add(p[4]).sub(C)
      this._put(R, -1, 1, t0, null, 0.15, 0.55, 0.8, 1, -0.05, -0.1, -0.7, -1, 0.15, 1.05)
      const on = smooth(-0.2, 0.5, Math.sin(t * 0.7)), n = Math.sin(t * 2.6) * 0.5 + Math.sin(t * 4.1) * 0.5
      this._put(L, 1, on, t0.set(0.2, -0.24 + n * 0.05, 0.28), null, 0, 0.2 + n * 0.3, 0.9, -0.4, 0.8, 0, 0.6, -1, -0.4, 0.35)
      return 12
    }
    if (e === 'text') {
      this._put(R, -1, 1, t0.set(-0.045, -0.19, 0.29), null, 0.25, 0.5, 0.8, 0.1, 0.8, -0.6, -0.7, -1, -0.2, 0.75)
      const tap = Math.max(0, Math.sin(t * 11) * Math.sin(t * 2.3))
      this._put(L, 1, 1, t0.set(0.055, -0.15 - tap * 0.012, 0.265), null, -0.55, -0.3, 0.75, -0.2, -0.75, -0.55, 0.8, -0.9, -0.2, 1.0)
      L.tpoint = 0.75
      return 12
    }
    if (e === 'photo') {
      for (const [A, sd] of [[L, 1], [R, -1]]) {
        t0.set(sd * 0.057, 0.127, 0.165).applyQuaternion(q[4]).add(p[4]).sub(C)
        this._put(A, sd, 1, t0, null, -sd * 0.12, 0.45, 0.85, -sd, 0.05, 0.1, sd * 0.6, -1, 0.1, 1.15)
      }
      return 14
    }
    if (e === 'smoke') {
      const w = this._sip(6, 2, 2.6, 3.5, 4.2)
      this._put(R, -1, 1, t0.set(-0.2, -0.27, 0.25), null, 0.25, 0.45, 0.8, 0.8, 0.2, -0.45, -0.6, -1, -0.4, 0.3)
      this._put(R, -1, w, this._mouth(C, t0), [0.05, 0.03, 0.078], 0.75, 0.62, -0.02, 0.15, -0.1, -1, -0.8, -1, 0.1, 0.3)
      return 11
    }
    if (e === 'drink') {
      const w = this._sip(4.6, 0.5, 1.1, 2.1, 2.7)
      this._put(R, -1, 1, t0.set(-0.17, -0.23, 0.28), null, 0.35, 0.02, 0.93, 0.9, 0, -0.35, -0.6, -1, -0.4, 1.05)
      this._put(R, -1, w, this._mouth(C, t0), [0.022, 0.134, 0.02], 0.6, 0.02, 0.8, 0.8, 0, -0.6, -0.9, -0.9, 0, 1.05)
      return 11
    }
    if (e === 'eat') {
      const w = this._sip(3.4, 0.4, 0.9, 1.2, 1.7)
      this._put(R, -1, 1, t0.set(-0.09, -0.19, 0.3), null, 0.75, 0.15, 0.6, 0, 0.9, -0.35, -0.8, -1, -0.2, 0.75)
      this._mouth(C, t0); t0.z += 0.035; t0.y -= 0.012
      this._put(R, -1, w, t0, [0.03, 0, 0.03], 0.92, 0.25, 0.15, -0.05, 0.75, -0.62, -0.9, -0.9, 0.1, 0.75)
      return 12
    }
    if (e === 'point') {
      const y = this.lk.y * this.lk.w, a = this.lk.p * this.lk.w
      t1.set(Math.sin(y) * Math.cos(a), Math.sin(a), Math.cos(y) * Math.cos(a))
      t0.copy(t1).multiplyScalar(0.6); t0.x -= this.dims.shX - 0.02
      this._put(R, -1, 1, t0, null, t1.x, t1.y, t1.z, 0.75, -0.65, 0, -0.7, -0.9, 0, 1.5)
      R.tpoint = 1
      return 12
    }
    if (e === 'clap') {
      const gap = Math.abs(Math.sin(t * PI * 3.1)) ** 0.8
      for (const [A, sd] of [[L, 1], [R, -1]]) this._put(A, sd, 1, t0.set(sd * (gap * 0.075 - 0.024), -0.15 + sd * 0.008, 0.31), null, -sd * 0.2, sd < 0 ? 0.7 : 0.4, 0.75, -sd, 0, sd * 0.05, sd * 0.7, -1, -0.2, 0.1)
      return 40
    }
    if (e === 'shrug') {
      const w = this._shrugW()
      for (const [A, sd] of [[L, 1], [R, -1]]) this._put(A, sd, w, t0.set(sd * 0.4, -0.27, 0.25), null, sd * 0.75, 0.05, 0.65, 0, 1, 0.05, sd * 0.35, -1, -0.5, 0.15)
      return 13
    }
    if (e === 'read') {
      for (const [A, sd] of [[L, 1], [R, -1]]) this._put(A, sd, 1, t0.set(sd * 0.235, -0.2 + Math.sin(t * 0.8 + sd) * 0.004, 0.33), null, -sd * 0.15, 0.55, 0.8, -sd, 0, -0.15, sd * 0.7, -1, -0.3, 1.1)
      return 11
    }
    if (e === 'watch') {
      const w = smooth(0, 0.35, this.emT)
      this._put(L, 1, w, t0.set(-0.075, -0.1, 0.29), null, -0.97, 0.12, 0.05, 0, -0.75, 0.65, 1, -0.55, 0, 0.8)
      return 12
    }
    if (e === 'sweep') {
      const a = Math.sin((t * TAU) / 1.5), up = Math.max(0, Math.cos((t * TAU) / 1.5)) * 0.05
      const top = w0.set(-0.13 - a * 0.04, 0, 0.3), end = w1.set(0.06 + a * 0.3, up + 0.012, 0.68)
      top.y = end.y + Math.sqrt(Math.max(0.2, 1.36 * 1.36 - (end.x - top.x) ** 2 - (end.z - top.z) ** 2))
      const d = this.broomD = (this.broomD ?? V()).subVectors(end, top).normalize()
      ;(this.broomAt ??= V()).copy(top)
      t0.copy(top).addScaledVector(d, 0.13).sub(C)
      this._hold(R, -1, 1, t0, -d.x, -d.y, -d.z, 0.8, 0, 0.6, -0.9, -0.5, -0.4)
      t0.copy(top).addScaledVector(d, 0.42).sub(C)
      this._hold(L, 1, 1, t0, -d.x, -d.y, -d.z, -0.85, 0, 0.5, 0.9, -0.6, -0.3)
      L.direct = R.direct = this.emT > 0.5
      return 14
    }
    if (e === 'hail') {
      const w = Math.sin(t * 6.5) * Math.max(0, Math.sin(t * 1.6))
      this._put(R, -1, 1, t0.set(-0.24 + w * 0.06, 0.47, 0.17), null, -0.12 + w * 0.3, 1, 0.12, 0.1, -0.1, 1, -1, 0.1, -0.1, 0.12)
      return 11
    }
    if (e === 'argue') {
      const j = Math.max(0, Math.sin(t * 5.2)), k = smooth(-0.3, 0.3, Math.sin(t * 0.9))
      this._put(R, -1, 1, t0.set(-0.13, lerp(-0.1, -0.24, k) - j * 0.03, 0.34 + j * 0.1), null, 0.1, lerp(0.1, 0.25, k), 1, lerp(0.85, 0.3, k), lerp(-0.5, 0.9, k), 0, -0.7, -1, -0.2, lerp(1.5, 0.25, k))
      R.tpoint = 1 - k
      this._put(L, 1, 1, t0.set(0.27, -0.24 + j * 0.05 * k, 0.24 + j * 0.05), null, 0.35, 0.15, 0.85, -0.2, 0.95, 0, 0.6, -1, -0.5, 0.2)
      return 16
    }
    return 0
  }

  _carryArms(g, L, R, C) {
    if (g.carry === 'box') {
      const y = -0.33 + Math.sin(g.ph * 2) * 0.012 * g.mv
      for (const [A, sd] of [[L, 1], [R, -1]]) this._put(A, sd, 1, t0.set(sd * 0.172, y, 0.315), null, 0, -0.12, 1, -sd, 0.2, 0, sd * 0.8, -0.7, -0.7, 0.1)
    } else {
      const sw = -Math.cos(g.ph) * g.mv * 0.05
      this._put(R, -1, 1, t0.set(-0.335, -0.565, 0.03 + sw), null, -0.05, -1, 0.02, 1, 0, 0, -0.3, 0.1, -1, 1.4)
    }
  }

  _setProp(key) {
    if (key === this.propKey) return
    this.propKey = key
    if (this.propMesh) this.root.remove(this.propMesh)
    this.propMesh = null
    if (!key || !PROP_AT[key]) return
    this.propMesh = createPropModel(PROP_AT[key][0])
    this.propMesh.matrixAutoUpdate = false
    this.propMesh.raycast = () => {}
    this.root.add(this.propMesh)
  }

  _writeProp() {
    if (!this.propMesh) return
    const [, where, x, y, z, rx, ry, rz] = PROP_AT[this.propKey], { p, q, scale: s } = this
    const at = w0, r = wq
    if (where === 'head') { at.copy(p[4]); r.copy(q[4]) } else if (where === 'broom') {
      const d = this.broomD
      if (!d) return
      at.copy(this.broomAt); r.setFromUnitVectors(w1.set(0, -1, 0), d)
    } else {
      at.set(HAND_GRIP, HAND_GRIP_Y, 0).applyQuaternion(q[B.handR]).add(p[B.handR])
      if (where === 'both') {
        w1.set(-HAND_GRIP, HAND_GRIP_Y, 0).applyQuaternion(q[B.handL]).add(p[B.handL])
        bx.subVectors(w1, at).normalize()
        at.lerp(w1, 0.5)
        bz.set(0, 0, 1).applyQuaternion(q[2]); if (this.propKey === 'box') bz.y = 0
        bz.addScaledVector(bx, -bz.dot(bx)).normalize()
        by.crossVectors(bz, bx)
        r.setFromRotationMatrix(mat.makeBasis(bx, by, bz))
      } else r.copy(q[B.handR]).multiply(PROP_FRAME)
    }
    at.add(w1.set(x, y, z).applyQuaternion(r))
    r.multiply(setE(wq1, rx, ry, rz))
    this.propMesh.matrix.compose(at.multiplyScalar(s), r, w1.copy(UNIT).multiplyScalar(s))
    this.propMesh.matrixWorldNeedsUpdate = true
  }

  _supPos = V()
  _supQ = Q()
  _wp = V()
  _wq = Q()

  _arm(side, A, C, pitchQ, g, kick, sup) {
    const { p, q, b } = this
    const [iu, ifo, ih, ifi] = side > 0 ? [B.armL, B.foreL, B.handL, B.fingL] : [B.armR, B.foreR, B.handR, B.fingR]
    const shrug = b.cower * 0.03 + kick * 0.008 * (side < 0 ? 1 : 0)
    const sy = (this.sy[side > 0 ? 0 : 1] = 0.195 + shrug + this._shrug)
    const S = p[iu].set(side * this.dims.shX, sy, -0.01).applyQuaternion(q[2]).add(p[2])
    const w = Math.max(A.w, sup) * (1 - g.dw)

    // Free arm: swings with the gait, hangs with a slight bend otherwise
    if (w < 0.999) {
      const { mv, run, dw } = g
      const armed = side < 0 && g.armed ? 1 : 0
      const swing = Math.cos(g.ph) * side * mv * lerp(0.42, 0.85, run) * (armed ? 0.55 : 1)
      let ax = swing - g.leanF * 0.8 - g.cr * 0.35 + lerp(0.02, 0.18, run * mv)
      let az = side * (0.1 + armed * 0.05 + 0.02 * g.breathe * g.still + run * mv * 0.06)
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
      if (step < PI && !A.direct && !this.fresh && Math.abs(prev.dot(q1)) < cosStep) {
        prev.rotateTowards(q1, step)
        bone.copy(q[2]).multiply(prev)
      } else prev.copy(q1)
    }
    p[ifo].set(0, -L_UP, 0).applyQuaternion(q[iu]).add(S)
    p[ih].set(0, -L_FORE, 0).applyQuaternion(q[ifo]).add(p[ifo])
    p[ifi].set(0, -0.09, 0).applyQuaternion(q[ih]).add(p[ih])
    const curl = lerp(A.curl, 1.25, sup) * side * -1
    q[ifi].copy(q[ih]).multiply(q1.set(0, 0, Math.sin(curl / 2), Math.cos(curl / 2)))
    const ii = side > 0 ? B.idxL : B.idxR, ci = curl * (1 - A.point)
    p[ii].copy(p[ifi])
    q[ii].copy(q[ih]).multiply(q1.set(0, 0, Math.sin(ci / 2), Math.cos(ci / 2)))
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
    this.weaponMesh.visible = this.lod < 2 && !this.stow && (this.b.wheel < 0.5 || this.b.aim > 0.3 || this.state.aiming)
    this._muzzle.fromArray((this.weaponMesh.userData.grip || WEAPON_GRIP[this.weapon]).muzzle).applyMatrix4(this.weaponMesh.matrix)
  }

  // somebody in the scene and near enough to be drawn: now the model is worth having
  _callPerson() {
    this._ask = false
    this._patience = performance.now() + 2500
    setTimeout(() => { if (!this.gone) this._show() }, 2520)
    askPeople().then((m) => { if (!this.gone) this.skin = new m.Skin(this) }).catch((e) => { this._patience = 0; this._show(); console.warn('people: ' + e.message) })
  }

  _write() {
    if (this._ask && this.root.parent && this.lod < 2) this._callPerson()
    if (this.skin?.on) { this.skin.write(); this._writeWeapon(); this._writeProp(); return }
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
    this._writeProp()
  }
}

const ZERO = V()
const PROP_FRAME = Q().setFromAxisAngle(X, PI / 2)
const guardW = (b) => smooth(0, 0.6, b.guard)
