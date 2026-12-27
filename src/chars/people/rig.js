// One person's skeleton. The character engine (../Humanoid.js) works out where 25 joints are, for everything the game can do; pose()
// carries that over to the 54 joints of the models, lays recorded motions over walking, running and standing, and lets hands and feet
// reach exactly what the engine's hands and feet touch. All in metres of the person's own model, feet at y = 0.
import * as THREE from 'three'
import { B } from '../bodyMesh.js'
import { J, COUNT, FINGERS, NAMES, mul, mulInv, toward, place } from './skeleton.js'
import { handPoses } from './fingers.js'

const R = Math.SQRT1_2, ANKLE = 0.085, ENGINE_HIP = 0.95
// engine limbs hang down at rest, those of the models stand out sideways
const TURN = { 1: Float32Array.of(0, 0, -R, R), [-1]: Float32Array.of(0, 0, R, R) }
const BACK = { 1: Float32Array.of(0, 0, R, R), [-1]: Float32Array.of(0, 0, -R, R) }
const ARM = [[1, B.armL, B.foreL, B.handL, J.LeftShoulder, J.LeftArm, J.LeftForeArm, J.LeftForeArmTwist, J.LeftHand], [-1, B.armR, B.foreR, B.handR, J.RightShoulder, J.RightArm, J.RightForeArm, J.RightForeArmTwist, J.RightHand]]
const LEG = [[1, B.thighL, B.shinL, B.footL, B.toeL, J.LeftUpLeg, J.LeftLeg, J.LeftFoot, J.LeftToeBase], [-1, B.thighR, B.shinR, B.footR, B.toeR, J.RightUpLeg, J.RightLeg, J.RightFoot, J.RightToeBase]]
const TRUNK = [J.Hips, J.Spine, J.Spine1, J.Spine2, J.Neck, J.Head]
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const _e = new Float32Array(4), _t = new Float32Array(4), _s = new Float32Array(4), _v = new Float32Array(3), _hip = new Float32Array(3), _clip = new Float32Array(COUNT * 4), _eng = new Float32Array(COUNT * 4), _cr = new Float32Array(COUNT * 4), _chip = new Float32Array(3)
const set = (o, i, q) => { o[i] = q.x; o[i + 1] = q.y; o[i + 2] = q.z; o[i + 3] = q.w }
const shared = new WeakMap()

// measurements of a body, once per model
function measure(bones, look) {
  let m = shared.get(bones)
  if (m) return m
  const rest = new Float32Array(COUNT * 3), at = new Float32Array(COUNT * 3), parent = new Int8Array(COUNT)
  bones.forEach((b, i) => {
    if (b.n !== NAMES[i]) throw new Error('unknown skeleton')
    parent[i] = b.p
    for (let k = 0; k < 3; k++) { rest[i * 3 + k] = b.t[k]; at[i * 3 + k] = b.t[k] + (b.p < 0 ? 0 : at[b.p * 3 + k]) }
  })
  const hands = FINGERS.map((f, s) => handPoses(Array.from({ length: 15 }, (_, i) => { const w = ARM[s][8] * 3, o = (f + i) * 3; return new THREE.Vector3(at[o] - at[w], at[o + 1] - at[w + 1], at[o + 2] - at[w + 2]) }), s ? -1 : 1))
  // under the heel, under the ball and under the tip of the toes, measured from the joint that carries them
  const sole = LEG.map(([, , , , , , , f, t]) => { const y = at[f * 3 + 1], ty = at[t * 3 + 1]; return [[f, 0, -y, -0.055], [f, 0, -y, at[t * 3 + 2] - at[f * 3 + 2] - 0.01], [t, 0, -ty, 0.06]] })
  m = { rest, at, parent, hands, sole, head: look.head, hip: at[1], inv: bones.map((_, i) => new THREE.Matrix4().makeTranslation(-at[i * 3], -at[i * 3 + 1], -at[i * 3 + 2])) }
  shared.set(bones, m)
  return m
}

// how somebody moves when nothing else is going on
export const STYLE = {
  '04': { idle: 'idle_m', walk: 'stride', run: 'run' }, '09': { idle: 'idle', walk: 'walk_swag', run: 'run' }, 11: { idle: 'idle_m', walk: 'walk_swag', run: 'run' }, 13: { idle: 'idle_m', walk: 'walk', run: 'run' },
  15: { idle: 'idle_shift', walk: 'walk', run: 'run' }, '06': { idle: 'idle_f', walk: 'walk_f', run: 'run' }, '07': { idle: 'idle_f', walk: 'walk_f', run: 'run' }, '08': { idle: 'idle_f', walk: 'walk_f', run: 'run' },
  14: { idle: 'idle_f', walk: 'walk_f', run: 'run' }, 17: { idle: 'idle_shift', walk: 'walk_f', run: 'run' },
}

const WOMEN = new Set('r003 r022 r024 r026 r032 r035 r040 r043 r045 r053'.split(' '))

// shoulders of the broadest models, brought in on either side: they were drawn wider than anybody's, and coats come on top
const NARROW = { 13: 0.026, 11: 0.016, 15: 0.016, '09': 0.014 }

export class Rig {
  constructor(body, seed = 0) {
    this.m = measure(body.bones, body.look)
    this.style = STYLE[body.id] || (body.id === '20' || WOMEN.has(body.id) ? STYLE['06'] : { idle: 'idle_m', walk: ['stride', 'walk', 'walk_swag'][+body.id % 3], run: 'run' })
    this.f = this.m.head / 1.8                        // engine lengths to lengths of this model
    this.l = new Float32Array(COUNT * 4)              // turns against the joint above
    this.q = new Float32Array(COUNT * 4); this.p = new Float32Array(COUNT * 3) // turn and place in the character's space
    this.phase = 0; this.wl = 0; this.wt = 0; this.wa = [0, 0]; this.off = 0; this.seed = seed
    this.pose_ = [null, null]; this.wh = [0, 0]
    // real joints, for cloth and accessories; their world is the character's own space
    this.group = new THREE.Group()
    this.bones = NAMES.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(this.m.rest, i * 3); b.userData.rest = b.position.clone(); b.matrixAutoUpdate = false; return b })
    const nar = NARROW[body.id]
    if (nar) { this.m = { ...this.m, rest: this.m.rest.slice() }; this.m.rest[J.LeftArm * 3] -= nar; this.m.rest[J.RightArm * 3] += nar } // in every pose but the first, where the mesh was made
    this.bones.forEach((b, i) => (this.m.parent[i] < 0 ? this.group : this.bones[this.m.parent[i]]).add(b))
    this.skeleton = new THREE.Skeleton(this.bones, this.m.inv)
    this.tpose()
  }

  tpose() {
    for (let i = 0; i < COUNT * 4; i++) this.l[i] = this.q[i] = (i & 3) === 3 ? 1 : 0
    this.p.set(this.m.at)
    this._write()
  }

  // h: the Humanoid after its step. clips: Clips or null. dt over 1: jump there.
  pose(h, clips, dt) {
    const { l, q, p, m, f } = this, b = h.b, eq = h.q, ep = h.p, jump = dt > 1, k9 = jump ? 1 : 1 - Math.exp(-9 * dt), k14 = jump ? 1 : 1 - Math.exp(-14 * dt), rag = h.ragdollActive
    this._engine(eq)
    // ---- how much of the recorded motions shows
    const free = clips && !h.mode && !rag && h.deathT < 0 && h.fallen <= 0 && !h.state.inVehicle
    const still = 1 - b.move, stance = Math.max(b.aim, b.guard, b.cower, b.tired) * still
    const legs = free ? (1 - b.air) * (1 - b.seat) * (1 - b.limp) * (1 - stance) : 0
    const busy = Math.max(b.aim, b.guard, b.cower, b.tired, b.support * 0.85, b.box * 0.6, h.act.type && h.act.type !== 'reload' ? 1 : 0, h.lay.type ? 1 : 0, h.state.emote && h.state.emote !== 'talk' ? 0.8 : 0, Math.min(1, (Math.abs(h.flinchX.x) + Math.abs(h.flinchZ.x)) * 6))
    if (!free && (h.deathT >= 0 || rag || h.fallen > 0)) this.wl = this.wt = this.wa[0] = this.wa[1] = 0
    this.wl += (legs - this.wl) * (legs < this.wl ? k14 : k9)
    this.wt += (legs * (1 - busy) - this.wt) * k9
    const A = [h.armL, h.armR], reach = [Math.max(h.armL.w, b.support), h.armR.w]
    for (let s = 0; s < 2; s++) this.wa[s] += (legs * (1 - reach[s]) * (1 - b.bag * s) - this.wa[s]) * k14
    const wl = this.wl < 0.002 ? 0 : this.wl
    let lift = 0
    if (wl) {
      this._gait(h, clips, jump ? 0 : dt)
      const wt = this.wt * (1 - h.lk.w * 0.9)
      toward(l, 0, _clip, 0, wl)
      for (const j of [J.Spine, J.Spine1, J.Spine2]) toward(l, j * 4, _clip, j * 4, this.wt)
      toward(l, J.Neck * 4, _clip, J.Neck * 4, wt); toward(l, J.Head * 4, _clip, J.Head * 4, wt)
      ARM.forEach((a, s) => { for (let i = 4; i < 9; i++) toward(l, a[i] * 4, _clip, a[i] * 4, this.wa[s]) })
      for (const a of LEG) for (let i = 5; i < 9; i++) toward(l, a[i] * 4, _clip, a[i] * 4, wl)
      // a trunk that is not in the motion must not inherit the turn of the hips
      if (this.wt < 0.98) this._keepChest(1 - this.wt)
    }
    // ---- hips
    place(_v, 0, _engHip(eq[B.hips]), 0, 0, m.hip - ENGINE_HIP * f, m.at[2], ZERO, 0)
    const P0 = ep[B.hips]
    for (let k = 0; k < 3; k++) p[k] = (k === 0 ? P0.x : k === 1 ? P0.y : P0.z) * f + _v[k]
    if (wl) for (let k = 0; k < 3; k++) p[k] += (_hip[k] * m.hip - p[k]) * wl
    this._solve()
    if (wl) { // soles on the ground
      const low = Math.min(this._low(0), this._low(1)), run = smooth(2.2, 3.2, this.v || 0), want = -(run > 0 ? low * (1 - run) + Math.min(0, low) * run : low) * wl
      this.off += (want - this.off) * (jump ? 1 : 1 - Math.exp(-30 * dt))
      lift = this.off + h.land.x * f * wl
    } else this.off = 0
    if (lift) {
      const feet = wl > 0.5 && Math.abs(h.land.x) > 0.004 ? LEG.map((a) => Array.from(p.subarray(a[7] * 3, a[7] * 3 + 3))) : null
      for (let i = 1; i < p.length; i += 3) p[i] += lift
      if (feet) LEG.forEach((a, s) => this._reach(a[5], a[6], a[7], feet[s][0], feet[s][1] + this.off, feet[s][2], 1))
    }
    // ---- hands and feet to where the engine has them
    if (!rag) {
      if (wl < 0.998 && h.deathT < 0) LEG.forEach((a) => {
        const e = ep[a[3]]
        place(_v, 0, _engHip(eq[a[3]]), 0, 0, m.at[a[7] * 3 + 1] - ANKLE * f, 0, ZERO, 0)
        this._reach(a[5], a[6], a[7], e.x * f + _v[0], e.y * f + _v[1], e.z * f + _v[2], 1 - wl)
      })
      ARM.forEach((a, s) => { const w = Math.min(1, h.mode ? 1 : reach[s]) * (1 - h.deathW); if (w > 0.003) { const e = ep[a[3]], g = s ? 0 : 0.02 * b.support; place(_v, 0, q, a[8] * 4, 0, -g, 0, ZERO, 0); this._reach(a[5], a[6], a[8], e.x * f + _v[0], e.y * f + _v[1], e.z * f + _v[2], w) } }) // the palm right against the barrel
    }
    this._fingers(h, A, jump ? 9 : dt)
    this._write()
    this._tell(ep, eq)
  }

  // the engine's pose as turns of the 54 joints, each against the one above it
  _engine(eq) {
    const E = _eng
    set(E, 0, eq[B.hips]); set(_e, 0, eq[B.chest])
    for (const [j, t] of [[J.Spine, 0.34], [J.Spine1, 0.68]]) { E.copyWithin(j * 4, 0, 4); toward(E, j * 4, _e, 0, t) }
    set(E, J.Spine2 * 4, eq[B.chest]); set(E, J.Neck * 4, eq[B.neck]); set(E, J.Head * 4, eq[B.head])
    for (const [sd, u, fo, ha, cl, ju, jf, jt, jh] of ARM) {
      const T = TURN[sd]
      set(_e, 0, eq[u]); mul(E, ju * 4, _e, 0, T, 0)
      set(_e, 0, eq[fo]); mul(E, jf * 4, _e, 0, T, 0)
      set(_e, 0, eq[ha]); mul(E, jh * 4, _e, 0, T, 0)
      // the shoulder blade comes along a little when the arm goes up
      E.copyWithin(cl * 4, J.Spine2 * 4, J.Spine2 * 4 + 4); toward(E, cl * 4, E, ju * 4, 0.14)
      // half the turn of the wrist happens in the lower arm
      mulInv(_t, 0, E, jf * 4, E, jh * 4)
      const n = Math.hypot(_t[0], _t[3]) || 1; _s[0] = _t[0] / n; _s[1] = _s[2] = 0; _s[3] = _t[3] / n
      _t[0] = _t[1] = _t[2] = 0; _t[3] = 1; toward(_t, 0, _s, 0, 0.6)
      mul(E, jt * 4, E, jf * 4, _t, 0)
    }
    for (const [, u, s, fo, to, ju, js, jf, jt] of LEG) { set(E, ju * 4, eq[u]); set(E, js * 4, eq[s]); set(E, jf * 4, eq[fo]); set(E, jt * 4, eq[to]) }
    for (const j of TRUNK) this._local(j)
    for (const a of ARM) for (let i = 4; i < 9; i++) this._local(a[i])
    for (const a of LEG) for (let i = 5; i < 9; i++) this._local(a[i])
  }
  _local(j) { const p = this.m.parent[j]; if (p < 0) { for (let k = 0; k < 4; k++) this.l[k] = _eng[k] } else mulInv(this.l, j * 4, _eng, p * 4, _eng, j * 4) }

  // the chest keeps facing where the engine has it, w: how strictly
  _keepChest(w) {
    const { l, q } = this
    for (let k = 0; k < 4; k++) q[k] = l[k]
    for (const j of [J.Spine, J.Spine1, J.Spine2]) mul(q, j * 4, q, (j - 1) * 4, l, j * 4)
    mulInv(_t, 0, q, J.Spine2 * 4, _eng, J.Spine2 * 4) // still to turn, seen from the chest
    _s[0] = _s[1] = _s[2] = 0; _s[3] = 1; toward(_s, 0, _t, 0, w)
    mul(_t, 0, l, J.Spine2 * 4, _s, 0); for (let k = 0; k < 4; k++) l[J.Spine2 * 4 + k] = _t[k]
  }

  // the recorded step or stand for this speed, into _clip and _hip (hips in hip heights)
  _gait(h, clips, dt) {
    const b = h.b, S = this.style, v = (Math.hypot(b.speed, b.strafe) * this.f) / this.m.hip, back = b.speed < -0.2 * Math.abs(b.strafe) - 0.05
    this.v = v
    const get = (k, d) => clips.all[k] || clips.all[d]
    const T = back ? [get('walk_back', 'walk')] : [get(S.walk, 'walk'), get('jog', 'run'), get(S.run === 'run' ? 'run_f' : S.run, 'run'), get('sprint', 'run')]
    // the two whose own speeds lie on either side
    let i = 0
    while (i < T.length - 1 && v > T[i + 1].speed) i++
    const x = T[i], y = T[Math.min(T.length - 1, i + 1)], t = x === y ? 0 : i === 0 ? smooth(x.speed * 1.15, y.speed * 0.92, v) : clamp((v - x.speed) / (y.speed - x.speed), 0, 1)
    const stride = x.stride + (y.stride - x.stride) * t
    this.phase = (this.phase + (v * dt) / Math.max(0.2, stride)) % 1
    const mv = b.move
    let first = true
    const put = (c, u, w) => { clips.put(c, u, w, _clip, _hip, first); first = false }
    if (mv < 0.999) { const c = get(S.idle, 'idle'); put(c, h.time / c.dur + this.seed, 1) }
    if (mv > 0.001) { put(x, x.start + this.phase, mv); if (t > 0.001) put(y, y.start + this.phase, mv * t) }
    if (b.crouch > 0.01 && clips.all.crouch_walk) {
      const c = clips.all.crouch_idle, w = clips.all.crouch_walk
      clips.put(c, h.time / c.dur, 1, _cr, _chip, true)
      if (mv > 0.001) clips.put(w, w.start + this.phase * (stride / w.stride), mv, _cr, _chip, false)
      for (let j = 0; j < COUNT; j++) toward(_clip, j * 4, _cr, j * 4, b.crouch)
      for (let k = 0; k < 3; k++) _hip[k] += (_chip[k] - _hip[k]) * b.crouch
    }
    // walking sideways: the hips face the way, the chest looks ahead
    if (Math.abs(b.hipYaw) > 0.01) {
      const a = b.hipYaw / 2
      _e[0] = _e[2] = 0; _e[1] = Math.sin(a); _e[3] = Math.cos(a); mul(_t, 0, _e, 0, _clip, 0); for (let k = 0; k < 4; k++) _clip[k] = _t[k]
      const c = Math.cos(b.hipYaw), s = Math.sin(b.hipYaw), hx = _hip[0], hz = _hip[2]; _hip[0] = hx * c + hz * s; _hip[2] = hz * c - hx * s
      for (const j of [J.Spine, J.Spine1, J.Spine2]) { const r = -b.hipYaw * 0.25 / 2; _e[1] = Math.sin(r); _e[3] = Math.cos(r); mul(_t, 0, _e, 0, _clip, j * 4); for (let k = 0; k < 4; k++) _clip[j * 4 + k] = _t[k] }
    }
  }

  // places and turns from the turns against each other
  _solve(from = 0) {
    const { l, q, p, m } = this, P = m.parent
    for (let j = from; j < COUNT; j++) {
      const a = P[j]
      if (j === 0) { for (let k = 0; k < 4; k++) q[k] = l[k]; continue }
      mul(q, j * 4, q, a * 4, l, j * 4)
      place(p, j * 3, q, a * 4, m.rest[j * 3], m.rest[j * 3 + 1], m.rest[j * 3 + 2], p, a * 3)
    }
  }
  // how far the lowest point of a shoe is above the ground
  _low(s) { let y = 9; for (const [j, a, b, c] of this.m.sole[s]) { place(_v, 0, this.q, j * 4, a, b, c, this.p, j * 3); if (_v[1] < y) y = _v[1] } return y }

  // Bends a limb so that its end comes to a point (share w of the way); the end keeps its direction.
  _reach(a, b, c, x, y, z, w) {
    const { p, q, m } = this, A = a * 3, M = b * 3, C = c * 3
    x = p[C] + (x - p[C]) * w; y = p[C + 1] + (y - p[C + 1]) * w; z = p[C + 2] + (z - p[C + 2]) * w
    let dx = x - p[A], dy = y - p[A + 1], dz = z - p[A + 2], d = Math.hypot(dx, dy, dz)
    const l1 = Math.hypot(p[M] - p[A], p[M + 1] - p[A + 1], p[M + 2] - p[A + 2]), l2 = Math.hypot(p[C] - p[M], p[C + 1] - p[M + 1], p[C + 2] - p[M + 2])
    if (d < 1e-5) return
    dx /= d; dy /= d; dz /= d
    d = clamp(d, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.9985)
    let ex = p[M] - p[A], ey = p[M + 1] - p[A + 1], ez = p[M + 2] - p[A + 2]
    const s = ex * dx + ey * dy + ez * dz; ex -= dx * s; ey -= dy * s; ez -= dz * s
    let e = Math.hypot(ex, ey, ez)
    if (e < 1e-4) { ex = 0; ey = 0; ez = c === J.LeftHand || c === J.RightHand ? -1 : 1; const g = ez * dz; ex -= dx * g; ey -= dy * g; ez -= dz * g; e = Math.hypot(ex, ey, ez) || 1 }
    const u = clamp((l1 * l1 + d * d - l2 * l2) / (2 * d), -l1, l1), v = Math.sqrt(Math.max(0, l1 * l1 - u * u)) / e
    const kx = p[A] + dx * u + ex * v, ky = p[A + 1] + dy * u + ey * v, kz = p[A + 2] + dz * u + ez * v, tx = p[A] + dx * d, ty = p[A + 1] + dy * d, tz = p[A + 2] + dz * d
    this._swing(a, p[M] - p[A], p[M + 1] - p[A + 1], p[M + 2] - p[A + 2], kx - p[A], ky - p[A + 1], kz - p[A + 2])
    this._swing(b, p[C] - p[M], p[C + 1] - p[M + 1], p[C + 2] - p[M + 2], tx - kx, ty - ky, tz - kz)
    p[M] = kx; p[M + 1] = ky; p[M + 2] = kz
    if (m.parent[c] !== b) { // the joint in the middle of the lower arm
      const t = m.parent[c]
      place(p, t * 3, q, b * 4, m.rest[t * 3], m.rest[t * 3 + 1], m.rest[t * 3 + 2], p, M)
      _s[0] = this.dq[0]; _s[1] = this.dq[1]; _s[2] = this.dq[2]; _s[3] = this.dq[3]
      mul(_t, 0, _s, 0, q, t * 4); for (let k = 0; k < 4; k++) q[t * 4 + k] = _t[k]
    }
    const ox = tx - p[C], oy = ty - p[C + 1], oz = tz - p[C + 2]
    p[C] = tx; p[C + 1] = ty; p[C + 2] = tz
    if (c === J.LeftFoot || c === J.RightFoot) { const t = (c + 1) * 3; p[t] += ox; p[t + 1] += oy; p[t + 2] += oz }
  }
  dq = new Float32Array(4)
  // turns joint j by the shortest way from one direction to another
  _swing(j, ax, ay, az, bx, by, bz) {
    const n = 1 / Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz) + 1e-20), dot = (ax * bx + ay * by + az * bz) * n, D = this.dq
    D[0] = (ay * bz - az * by) * n; D[1] = (az * bx - ax * bz) * n; D[2] = (ax * by - ay * bx) * n; D[3] = 1 + dot
    if (D[3] < 1e-5) { D[0] = 1; D[1] = D[2] = D[3] = 0 }
    const l = 1 / Math.hypot(D[0], D[1], D[2], D[3]); for (let k = 0; k < 4; k++) D[k] *= l
    mul(_t, 0, D, 0, this.q, j * 4); for (let k = 0; k < 4; k++) this.q[j * 4 + k] = _t[k]
  }

  _fingers(h, A, dt) {
    const { q, p, m } = this, st = h.state, w = h.weaponMesh && !h.stow ? h.weapon : null, two = w && h.b.support > 0.4
    const hold = h.mode === 'climb' || h.mode === 'hang' || h.mode === 'ride' || (h.b.wheel > 0.5)
    const fist = h.b.guard > 0.3 || h.act.type === 'punch'
    for (let s = 0; s < 2; s++) {
      const want = s && w ? (w === 'bat' ? 'bar' : 'pistol') : !s && two ? 'support' : hold ? 'bar' : fist ? 'fist' : st.emote === 'phone' && s ? 'phone' : A[s].w > 0.5 ? (A[s].curl > 1.2 ? 'bar' : A[s].curl > 0.8 ? 'loose' : A[s].curl < 0.16 ? 'flat' : 'relax') : this.v > 2.2 && this.wl > 0.5 ? 'loose' : 'relax'
      if (want !== this.pose_[s]) { this.wh[s] -= dt * 8; if (this.wh[s] <= 0) { this.wh[s] = 0; this.pose_[s] = want } } else this.wh[s] = Math.min(1, this.wh[s] + dt * 8)
      if (dt > 1) { this.pose_[s] = want; this.wh[s] = 1 }
      const F = m.hands[s][this.pose_[s]], k = this.wh[s], o = FINGERS[s], ha = ARM[s][8]
      for (let i = 0; i < 15; i++) {
        _s[0] = _s[1] = _s[2] = 0; _s[3] = 1
        if (F) toward(_s, 0, F, i * 4, 0.25 + 0.75 * k)
        const j = o + i, a = i % 3 ? j - 1 : ha
        mul(q, j * 4, q, a * 4, _s, 0)
        place(p, j * 3, q, a * 4, m.rest[j * 3], m.rest[j * 3 + 1], m.rest[j * 3 + 2], p, a * 3)
      }
    }
  }

  _write() {
    const { q, p, bones } = this
    for (let j = 0; j < COUNT; j++) {
      const i = j * 4, x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3], e = bones[j].matrixWorld.elements, x2 = x + x, y2 = y + y, z2 = z + z
      e[0] = 1 - y * y2 - z * z2; e[1] = x * y2 + w * z2; e[2] = x * z2 - w * y2
      e[4] = x * y2 - w * z2; e[5] = 1 - x * x2 - z * z2; e[6] = y * z2 + w * x2
      e[8] = x * z2 + w * y2; e[9] = y * z2 - w * x2; e[10] = 1 - x * x2 - y * y2
      e[12] = p[j * 3]; e[13] = p[j * 3 + 1]; e[14] = p[j * 3 + 2]
    }
  }

  // The engine learns what is really shown: weapons, hit shapes, falls start from there.
  _tell(ep, eq) {
    const { q, p } = this, g = 1 / this.f
    const back = (i, j) => { ep[i].set(p[j * 3] * g, p[j * 3 + 1] * g, p[j * 3 + 2] * g) }, turn = (i, j) => eq[i].set(q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3])
    for (const [sd, u, fo, ha, , ju, jf, , jh] of ARM) for (const [i, j] of [[u, ju], [fo, jf], [ha, jh]]) { back(i, j); mul(_t, 0, q, j * 4, BACK[sd], 0); eq[i].set(_t[0], _t[1], _t[2], _t[3]) }
    for (const [, u, s, fo, , ju, js, jf] of LEG) { back(u, ju); back(s, js); back(fo, jf); turn(u, ju); turn(s, js); turn(fo, jf) }
    turn(B.hips, 0); turn(B.chest, J.Spine2); turn(B.head, J.Head)
    back(B.head, J.Head)
  }
}
const ZERO = new Float32Array(3)
const _eh = new Float32Array(4)
const _engHip = (q) => { set(_eh, 0, q); return _eh }
