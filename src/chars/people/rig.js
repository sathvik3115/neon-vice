// One person's skeleton. The character engine (../Humanoid.js) works out where 25 joints are, for everything the game can do; pose()
// carries that over to the 54 joints of the models, lays recorded motions over walking, running and standing, and lets hands and feet
// reach exactly what the engine's hands and feet touch. All in metres of the person's own model, feet at y = 0.
import * as THREE from 'three'
import { B } from '../bodyMesh.js'
import { J, COUNT, FINGERS, NAMES, mul, mulInv, toward, place } from './skeleton.js'
import { handPoses } from './fingers.js'
import { WEAPON_GRIP } from '../WeaponModels.js'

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
  const arm = ARM.map((a) => [Math.hypot(...[0, 1, 2].map((k) => at[a[6] * 3 + k] - at[a[5] * 3 + k])), Math.hypot(...[0, 1, 2].map((k) => at[a[8] * 3 + k] - at[a[6] * 3 + k]))])
  // where a thing lies in the closed hand, against where the engine thinks it does (HAND_GRIP in Humanoid.js)
  const grip = ARM.map((a, s) => fist(hands[s][s ? 'pistol' : 'support'], FINGERS[s], a[8], at, a[0]).map((v, k) => v - [a[0] * 0.088, -0.03, 0][k] * look.head / 1.8 - FIST_OWN[k] * (k ? 1 : a[0])))
  const nom = ARM.map((a) => [a[0] * 0.088 * look.head / 1.8, -0.03 * look.head / 1.8, 0])
  m = { arm, grip, nom, rest, at, parent, hands, sole, head: look.head, hip: at[1], inv: bones.map((_, i) => new THREE.Matrix4().makeTranslation(-at[i * 3], -at[i * 3 + 1], -at[i * 3 + 2])) }
  shared.set(bones, m)
  return m
}

// the middle of a closed hand, seen from the wrist, arm stretched out sideways
function fist(F, o, w, at, sg) {
  const c = [0, 0, 0]; let n = 0
  for (const f of [1, 2]) { // middle and ring finger
    const j = o + 3 + f * 3; let px = 0, py = 0, pz = 0; const Q = new Float32Array(4); Q[3] = 1
    for (let k = 0; k < 3; k++) {
      const a = (j + k) * 3, b = (k ? j + k - 1 : w) * 3; place(_v, 0, Q, 0, at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2], ZERO, 0); px += _v[0]; py += _v[1]; pz += _v[2]
      c[0] += px; c[1] += py; c[2] += pz; n++; mul(_t, 0, Q, 0, F, (f * 3 + 3 + k) * 4); Q.set(_t)
    }
    c[0] += (at[j * 3] - at[w * 3]) * 0.55; c[1] += -0.016; n++
  }
  void sg
  return c.map((v) => v / n)
}
const FIST_OWN = [0, 0, 0]
const TWIST_MID = -65 * Math.PI / 180 // half way between a palm turned up and one turned out
const sq = (x) => x * x, wrapA = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a)
const _un = new Float32Array(4)
const HELD = 0.11 // m a standing foot may be away from where the recording has it
const STEP = NAMES.map((n, i) => (/^(Hips|Spine|Left(Up)?Leg|Right(Up)?Leg|(Left|Right)(Foot|ToeBase))/.test(n) ? i : -1)).filter((i) => i >= 0)
const TILT = 0.36 // a grip leans back: the hand points a little higher than the barrel
const hd = new Float32Array(3), _b0 = new Float32Array(3), _b1 = new Float32Array(3), _b2 = new Float32Array(3), _hx = new Float32Array(3), _hy = new Float32Array(3), _hz = new Float32Array(3)
function _ax(q, j, k, r) { const o = j * 4, x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3]; if (k === 0) { r[0] = 1 - 2 * (y * y + z * z); r[1] = 2 * (x * y + w * z); r[2] = 2 * (x * z - w * y) } else if (k === 1) { r[0] = 2 * (x * y - w * z); r[1] = 1 - 2 * (x * x + z * z); r[2] = 2 * (y * z + w * x) } else { r[0] = 2 * (x * z + w * y); r[1] = 2 * (y * z - w * x); r[2] = 1 - 2 * (x * x + y * y) } }
// the turn of joint j from its x and y axes
function basis(q, j, a, b, c, d, e, f) {
  const g = b * f - c * e, h = c * d - a * f, i = a * e - b * d, t = a + e + i, o = j * 4; let x, y, z, w
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); w = 0.25 / s; x = (f - h) * s; y = (g - c) * s; z = (b - d) * s } else if (a > e && a > i) { const s = 2 * Math.sqrt(1 + a - e - i); w = (f - h) / s; x = 0.25 * s; y = (d + b) / s; z = (g + c) / s } else if (e > i) { const s = 2 * Math.sqrt(1 + e - a - i); w = (g - c) / s; x = (d + b) / s; y = 0.25 * s; z = (h + f) / s } else { const s = 2 * Math.sqrt(1 + i - a - e); w = (b - d) / s; x = (g + c) / s; y = (h + f) / s; z = 0.25 * s }
  const l = 1 / Math.hypot(x, y, z, w); q[o] = x * l; q[o + 1] = y * l; q[o + 2] = z * l; q[o + 3] = w * l
}

// how far clothes and belly stand out in front of the spine, between the hips and the breast
function belly(geo, m) {
  if (!geo) return 0
  const P = geo.attributes.position.array, y0 = m.at[1] + 0.04, y1 = m.at[J.Spine2 * 3 + 1], z = []
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] > y0 && P[i + 1] < y1 && Math.abs(P[i]) < 0.17) z.push(P[i + 2])
  z.sort((a, b) => a - b); return z.length ? z[Math.floor(z.length * 0.97)] - m.at[J.Spine1 * 3 + 2] : 0
}

// how somebody moves when nothing else is going on
export const STYLE = {
  '04': { idle: 'idle_m', walk: 'stride', run: 'run' }, '09': { idle: 'idle_m', walk: 'walk_swag', run: 'run' }, 11: { idle: 'idle_m', walk: 'walk_swag', run: 'run' }, 13: { idle: 'idle_m', walk: 'walk', run: 'run' },
  15: { idle: 'idle_shift', walk: 'walk', run: 'run' }, '06': { idle: 'idle_f', walk: 'walk_f', run: 'run' }, '07': { idle: 'idle_f', walk: 'walk_f', run: 'run' }, '08': { idle: 'idle_f', walk: 'walk_f', run: 'run' },
  14: { idle: 'idle_f', walk: 'walk_f', run: 'run' }, 17: { idle: 'idle_shift', walk: 'walk_f', run: 'run' },
}

const WOMEN = new Set('r003 r022 r024 r026 r032 r035 r040 r043 r045 r053'.split(' '))

// shoulders of the broadest models, brought in on either side: they were drawn wider than anybody's, and coats come on top
const NARROW = { 13: 0.026, 11: 0.016, 15: 0.016, '09': 0.014 }

export class Rig {
  constructor(body, seed = 0) {
    this.m = measure(body.bones, body.look)
    this.m.front ??= belly(body.geo, this.m)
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
    for (let s = 0; s < 2; s++) this.wa[s] += (legs * (1 - reach[s]) * (1 - b.bag * s) * (1 - 0.9 * b.crouch) - this.wa[s]) * k14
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
      // the foot that stands carries the height, not the one that swings past it
      const l0 = this._low(0), l1 = this._low(1), a0 = this.held[0].on, a1 = this.held[1].on, low = a0 && !a1 ? Math.max(l0 - 0.03, Math.min(l0, l1 + 0.05)) : a1 && !a0 ? Math.max(l1 - 0.03, Math.min(l1, l0 + 0.05)) : a0 && a1 ? Math.min(Math.max(l0, l1), Math.min(l0, l1) + 0.06) : Math.min(l0, l1), run = smooth(2.2, 3.2, this.v || 0), want = -(run > 0 ? low * (1 - run) + Math.min(0, low) * run : low) * wl
      this.off += (want - this.off) * (jump ? 1 : 1 - Math.exp(-30 * dt))
      lift = this.off + h.land.x * f * wl
    } else this.off = 0
    if (lift) {
      const feet = wl > 0.5 && Math.abs(h.land.x) > 0.004 ? LEG.map((a) => Array.from(p.subarray(a[7] * 3, a[7] * 3 + 3))) : null
      for (let i = 1; i < p.length; i += 3) p[i] += lift
      if (feet) LEG.forEach((a, s) => this._reach(a[5], a[6], a[7], feet[s][0], feet[s][1] + this.off, feet[s][2], 1))
    }
    this._hold(h, wl, jump ? 0 : dt)
    // a foot points and turns no further than an ankle lets it
    LEG.forEach(([, , , , , , k, ft, to]) => { mulInv(_t, 0, q, k * 4, q, ft * 4); place(_b0, 0, _t, 0, 0, 0, 1, ZERO, 0); const an = Math.atan2(_b0[1], _b0[2]), si = Math.asin(clamp(_b0[0], -1, 1)), a2 = clamp(an, -1.05, 0.7), s2 = clamp(si, -0.5, 0.5); if (a2 === an && s2 === si) return
      const c = Math.cos(s2); place(_b1, 0, q, k * 4, Math.sin(s2), Math.sin(a2) * c, Math.cos(a2) * c, ZERO, 0); place(_b2, 0, q, k * 4, _b0[0], _b0[1], _b0[2], ZERO, 0); this._swing(ft, _b2[0], _b2[1], _b2[2], _b1[0], _b1[1], _b1[2]); mul(q, to * 4, q, ft * 4, l, to * 4); place(p, to * 3, q, ft * 4, m.rest[to * 3], m.rest[to * 3 + 1], m.rest[to * 3 + 2], p, ft * 3) })
    // ---- hands and feet to where the engine has them
    if (!rag) {
      if (wl < 0.998 && h.deathT < 0) LEG.forEach((a) => {
        const e = ep[a[3]]
        place(_v, 0, _engHip(eq[a[3]]), 0, 0, m.at[a[7] * 3 + 1] - ANKLE * f, 0, ZERO, 0)
        this._reach(a[5], a[6], a[7], e.x * f + _v[0], e.y * f + _v[1], e.z * f + _v[2], 1 - wl)
        if (b.limp > 0.02 && free) { const lo = this._low(a[0] > 0 ? 0 : 1), c = a[7] * 3; if (lo < 0) this._reach(a[5], a[6], a[7], p[c], p[c + 1] - Math.max(lo, -0.08) * Math.min(1, b.limp * 2) * (1 - b.air), p[c + 2], 1) } // a dragged foot stays above the ground
      })
      const gun = h.weaponMesh && !h.stow && h.weapon !== 'bat' && A[1].w > 0.5, two = gun && b.support > 0.4, push = this._stance(h, gun, two, jump ? 9 : dt)
      const club = this.club = h.weaponMesh && !h.stow && h.weapon === 'bat'
      // the hand leans on the grip as far as the wrist asks for it, within what a fist allows
      const bare = this.side - this.tilt, lean = clamp(clamp(bare + TILT, -0.6, 0.6) - bare, -0.4, 0.75)
      this.tilt += ((gun ? lean : 0) - this.tilt) * k14
      ARM.forEach((a, s) => {
        let w = Math.min(1, h.mode ? 1 : reach[s]) * (1 - h.deathW)
        const e = ep[a[3]], H = a[8] * 4, N = m.nom[s], g = m.grip[s], low = free ? b.crouch * (1 - w) * (1 - b.bag * s) : 0
        if (low > 0.02) { // crouching with empty hands: they are held ready in front, clear of the thighs
          const sg = a[0], c = J.Spine2 * 4, t = this.phase * 6.283; place(_v, 0, q, c, sg * 0.2 * f, (-0.2 + 0.015 * Math.sin(t)) * f, (0.3 + sg * 0.05 * Math.cos(t) * b.move) * f, p, J.Spine2 * 3); const x = _v[0], y = _v[1], z = _v[2]
          _s[0] = _s[2] = 0; _s[1] = -sg * Math.sin(0.5); _s[3] = Math.cos(0.5); mul(_t, 0, q, c, _s, 0); _s[0] = -Math.sin(0.35); _s[1] = 0; _s[3] = Math.cos(0.35); mul(_un, 0, _t, 0, _s, 0); toward(q, H, _un, 0, smooth(0, 0.8, low))
          return this._arm(s, a, x, y, z, smooth(0, 0.9, low), false, dt)
        }
        if (w <= 0.003) return this._arm(s, a, 0, 0, 0, 0, false, dt)
        place(_v, 0, q, H, N[0], N[1], N[2], ZERO, 0); let x = e.x * f + _v[0], y = e.y * f + _v[1], z = e.z * f + _v[2] // where the thing is
        if (s && club) { // a swing across the body: the fist passes far enough in front for the elbow to follow
          const c = J.Spine2, o = c * 3; _ax(q, c, 0, _b0); _ax(q, c, 2, _b2); const dx = x - p[o], dy = y - p[o + 1], dz = z - p[o + 2], k = smooth(-0.26, -0.06, (dx * _b0[0] + dy * _b0[1] + dz * _b0[2]) / f), more = Math.max(0, 0.4 * f * k - (dx * _b2[0] + dy * _b2[1] + dz * _b2[2]))
          x += _b2[0] * more; y += _b2[1] * more; z += _b2[2] * more
        }
        if (s && Math.abs(this.tilt) > 0.001) { _s[0] = _s[2] = 0; _s[1] = Math.sin(this.tilt / 2); _s[3] = Math.cos(this.tilt / 2); mul(_t, 0, q, H, _s, 0); for (let k = 0; k < 4; k++) q[H + k] = _t[k] }
        place(_v, 0, q, H, N[0] + g[0], N[1] + g[1], N[2] + g[2], ZERO, 0)
        const i = s ? 0 : 3, o = s || two ? 1 : 0, put = (dt) => this._arm(s, a, x - _v[0] + push[i] * o, y - _v[1] + push[i + 1] * o, z - _v[2] + push[i + 2] * o, w, s ? !!gun : two, dt, s && gun)
        if (put(dt) && w > 0.5) { place(_v, 0, q, H, N[0] + g[0], N[1] + g[1], N[2] + g[2], ZERO, 0); put(0) } // the wrist gave in: the fist, not the wrist, stays where it was
      })
    } else ARM.forEach((a, s) => this._arm(s, a, 0, 0, 0, 0, false, dt))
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
    const own = get(S.walk, 'walk'), T = back ? [get('walk_back', 'walk')] : [own, ...(own.speed < 1.2 && clips.all.walk_swag ? [clips.all.walk_swag] : []), get('jog', 'run'), get(S.run === 'run' ? 'run_f' : S.run, 'run'), get('sprint', 'run')]
    // the two whose own speeds lie on either side
    let i = 0
    while (i < T.length - 1 && v > T[i + 1].speed) i++
    const x = T[i], y = T[Math.min(T.length - 1, i + 1)], t = x === y ? 0 : y.name === 'jog' ? smooth(x.speed * 1.15, y.speed * 0.92, v) : clamp((v - x.speed) / (y.speed - x.speed), 0, 1)
    const stride = x.stride + (y.stride - x.stride) * t
    this.phase = (this.phase + (v * dt) / Math.max(0.2, stride)) % 1
    const mv = b.move
    let first = true
    const put = (c, u, w) => { clips.put(c, u, w, _clip, _hip, first); first = false }
    if (mv < 0.999) { const c = get(S.idle, 'idle'); put(c, h.time / c.dur + this.seed, 1) }
    if (mv > 0.001) { put(x, x.start + this.phase, mv); if (t > 0.001) put(y, y.start + this.phase, mv * t) }
    if (b.crouch > 0.01 && clips.all.crouch_walk) {
      const c = clips.all.crouch_idle, w = clips.all.crouch_walk
      this.lowPhase = (this.lowPhase + (v * dt) / Math.max(0.2, w.stride)) % 1
      clips.put(c, h.time / c.dur, 1, _cr, _chip, true)
      if (mv > 0.001) clips.put(w, w.start + this.lowPhase, mv, _cr, _chip, false)
      for (let j = 0; j < COUNT; j++) toward(_clip, j * 4, _cr, j * 4, b.crouch)
      for (let k = 0; k < 3; k++) _hip[k] += (_chip[k] - _hip[k]) * b.crouch
    }
    // stepping aside with the hips ahead, as it was recorded; running aside and slanting: the hips face the way, the chest looks ahead
    const side = clips.all[b.strafe > 0 ? 'strafe_l' : 'strafe_r'], aside = side && mv > 0.001 ? smooth(1.2, 2.2, Math.abs(b.strafe) / (Math.abs(b.speed) + 0.05)) * (1 - smooth(3.4, 4.4, v)) * (1 - b.crouch) : 0
    this.aside += (aside - this.aside) * (dt ? 1 - Math.exp(-9 * dt) : 1)
    const hy = b.hipYaw * (1 - this.aside)
    if (this.aside > 0.005 && side) {
      this.sidePhase = (this.sidePhase + (v * dt) / Math.max(0.2, side.stride)) % 1
      clips.put(side, side.start + this.sidePhase, 1, _cr, _chip, true); const w = this.aside * mv
      for (const j of STEP) toward(_clip, j * 4, _cr, j * 4, w) // not the arms: they held something
      for (let k = 0; k < 3; k++) _hip[k] += (_chip[k] - _hip[k]) * w
    }
    if (Math.abs(hy) > 0.01) {
      const a = hy / 2
      _e[0] = _e[2] = 0; _e[1] = Math.sin(a); _e[3] = Math.cos(a); mul(_t, 0, _e, 0, _clip, 0); for (let k = 0; k < 4; k++) _clip[k] = _t[k]
      const c = Math.cos(hy), s = Math.sin(hy), hx = _hip[0], hz = _hip[2]; _hip[0] = hx * c + hz * s; _hip[2] = hz * c - hx * s
      for (const j of [J.Spine, J.Spine1, J.Spine2]) { const r = -hy * 0.25 / 2; _e[1] = Math.sin(r); _e[3] = Math.cos(r); mul(_t, 0, _e, 0, _clip, j * 4); for (let k = 0; k < 4; k++) _clip[j * 4 + k] = _t[k] }
    }
  }

  // A foot stands when it is low and goes back under the body about as fast as the body goes on: a swinging foot passes low as well.
  // a foot that stands stays where it came down while the body goes on over it; once lifted it finds back into the recording
  _hold(h, wl, dt) {
    const { p } = this, st = h.state, g = this.f, dx = (st.strafe || 0) * g * dt, dz = (st.speed || 0) * g * dt, way = Math.hypot(dx, dz)
    LEG.forEach((a, i) => {
      const o = this.held[i], t = a[8] * 3, f = a[7] * 3, off = dt > 0 ? Math.hypot(p[t] - o.px + dx, p[t + 2] - o.pz + dz) : 9, on = way > 0.004 * dt * 60 && wl > 0.5 && h.b.air < 0.2 && this._low(i) < (o.on ? 0.05 : 0.03) && off < way * (o.on ? 0.7 : 0.5)
      o.px = p[t]; o.pz = p[t + 2]
      if (on) {
        if (!o.on) { o.on = true; o.x = p[t] + o.dx; o.z = p[t + 2] + o.dz } else { o.x -= dx; o.z -= dz }
        o.dx = o.x - p[t]; o.dz = o.z - p[t + 2]; const d = Math.hypot(o.dx, o.dz)
        if (d > HELD) { o.dx *= HELD / d; o.dz *= HELD / d; o.x = p[t] + o.dx; o.z = p[t + 2] + o.dz }
      } else { o.on = false; const k = dt && wl > 0.5 ? Math.exp(-(wl > 0.95 ? 13 : 45) * dt) : 0; o.dx *= k; o.dz *= k }
      // the one that swings clears the ground
      const up = way > 0.004 * dt * 60 && wl > 0.5 && h.b.air < 0.2 ? clamp((on ? 0 : 0.016) - this._low(i), 0, 0.07) : 0; o.up += (up - o.up) * (dt ? 1 - Math.exp(-(up > o.up ? 40 : 22) * dt) : 1)
      if (wl > 0.5 && Math.abs(o.dx) + Math.abs(o.dz) + o.up > 0.001) this._reach(a[5], a[6], a[7], p[f] + o.dx, p[f + 1] + o.up, p[f + 2] + o.dz, wl)
    })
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
    if (e < 0.05 && c !== J.LeftHand && c !== J.RightHand) { // a nearly straight leg bends to where its foot points
      place(_b0, 0, q, C / 3 * 4, 0, 0, 1, ZERO, 0); const g = _b0[0] * dx + _b0[1] * dy + _b0[2] * dz, k = (1 - e / 0.05) * 0.05; ex += (_b0[0] - dx * g) * k; ey += (_b0[1] - dy * g) * k; ez += (_b0[2] - dz * g) * k; e = Math.hypot(ex, ey, ez)
    }
    if (e < 1e-4) { ex = 0; ey = 0; ez = c === J.LeftHand || c === J.RightHand ? -1 : 1; const g = ez * dz; ex -= dx * g; ey -= dy * g; ez -= dz * g; e = Math.hypot(ex, ey, ez) || 1 }
    const u = clamp((l1 * l1 + d * d - l2 * l2) / (2 * d), -l1, l1), v = Math.sqrt(Math.max(0, l1 * l1 - u * u)) / e
    const kx = p[A] + dx * u + ex * v, ky = p[A + 1] + dy * u + ey * v, kz = p[A + 2] + dz * u + ez * v, tx = p[A] + dx * d, ty = p[A + 1] + dy * d, tz = p[A + 2] + dz * d
    this._swing(a, p[M] - p[A], p[M + 1] - p[A + 1], p[M + 2] - p[A + 2], kx - p[A], ky - p[A + 1], kz - p[A + 2])
    this._swing(b, p[C] - p[M], p[C + 1] - p[M + 1], p[C + 2] - p[M + 2], tx - kx, ty - ky, tz - kz)
    p[M] = kx; p[M + 1] = ky; p[M + 2] = kz
    if (m.parent[c] !== b) {
      const t = m.parent[c]
      place(p, t * 3, q, b * 4, m.rest[t * 3], m.rest[t * 3 + 1], m.rest[t * 3 + 2], p, M)
      _s[0] = this.dq[0]; _s[1] = this.dq[1]; _s[2] = this.dq[2]; _s[3] = this.dq[3]
      mul(_t, 0, _s, 0, q, t * 4); for (let k = 0; k < 4; k++) q[t * 4 + k] = _t[k]
    }
    const ox = tx - p[C], oy = ty - p[C + 1], oz = tz - p[C + 2]
    p[C] = tx; p[C + 1] = ty; p[C + 2] = tz
    if (c === J.LeftFoot || c === J.RightFoot) { const t = (c + 1) * 3; p[t] += ox; p[t + 1] += oy; p[t + 2] += oz }
  }
  // One arm: shoulder, elbow, lower arm and wrist, the way they can go. The hand (its turn is given) comes to a point, share w of the way.
  // Of all places where the elbow could be, it takes the one that leaves the wrist and the turn of the lower arm most at ease.
  _arm(s, row, x, y, z, w, tool, dt, gun = false) {
    const { p, q, m } = this, sg = row[0], cl = row[4], U = row[5], E = row[6], Tw = row[7], H = row[8], A = U * 3, M = E * 3, C = H * 3, jump = dt > 1
    const tx0 = p[C] + (x - p[C]) * w, ty0 = p[C + 1] + (y - p[C + 1]) * w, tz0 = p[C + 2] + (z - p[C + 2]) * w
    const l1 = m.arm[s][0], l2 = m.arm[s][1], L = l1 + l2
    let dx = tx0 - p[A], dy = ty0 - p[A + 1], dz = tz0 - p[A + 2], d = Math.hypot(dx, dy, dz)
    // too far: the shoulder comes along
    const want = Math.min(0.055, Math.max(0, d - L * 0.985)) * w
    this.give[s] += (want - this.give[s]) * (jump ? 1 : 1 - Math.exp(-14 * dt))
    if (this.give[s] > 0.0005) {
      const c = cl * 3, k = this.give[s] / d, ax = p[A] - p[c], ay = p[A + 1] - p[c + 1], az = p[A + 2] - p[c + 2], n = Math.hypot(ax, ay, az), bx = ax + dx * k, by = ay + dy * k, bz = az + dz * k, e = 1.02 * n / Math.hypot(bx, by, bz)
      this._swing(cl, ax, ay, az, bx, by, bz); const mx = p[c] + bx * e - p[A], my = p[c + 1] + by * e - p[A + 1], mz = p[c + 2] + bz * e - p[A + 2]
      for (const o of [A, M]) { p[o] += mx; p[o + 1] += my; p[o + 2] += mz }
      dx = tx0 - p[A]; dy = ty0 - p[A + 1]; dz = tz0 - p[A + 2]; d = Math.hypot(dx, dy, dz)
    }
    this.miss[s] = Math.max(0, d - L)
    if (d < 1e-5) return
    dx /= d; dy /= d; dz /= d; d = clamp(d, Math.abs(l1 - l2) + 0.03, L * 0.9985)
    const along = clamp((l1 * l1 + d * d - l2 * l2) / (2 * d), -l1, l1), out = Math.sqrt(Math.max(0, l1 * l1 - along * along)), Tx = p[A] + dx * d, Ty = p[A + 1] + dy * d, Tz = p[A + 2] + dz * d
    // where the elbow points now; when the arm is straight, from the turn of the upper arm
    let ex = p[M] - p[A], ey = p[M + 1] - p[A + 1], ez = p[M + 2] - p[A + 2], t = ex * dx + ey * dy + ez * dz; ex -= dx * t; ey -= dy * t; ez -= dz * t
    let n = Math.hypot(ex, ey, ez), k = Math.min(1, n / 0.035)
    _ax(q, U, 2, _b0); t = _b0[0] * dx + _b0[1] * dy + _b0[2] * dz
    n = n || 1; ex = ex / n * k - (_b0[0] - dx * t) * (1 - k); ey = ey / n * k - (_b0[1] - dy * t) * (1 - k); ez = ez / n * k - (_b0[2] - dz * t) * (1 - k); n = Math.hypot(ex, ey, ez) || 1; ex /= n; ey /= n; ez /= n
    if (w > 0.003) {
      _ax(q, H, 0, _hx); _ax(q, H, 1, _hy); _ax(q, H, 2, _hz)
      const ch = J.Spine2; _ax(q, ch, 0, _b0); _ax(q, ch, 1, _b1); _ax(q, ch, 2, _b2)
      const wx = _b0[0] * sg * 0.45 - _b1[0] * 0.85 - _b2[0] * 0.25, wy = _b0[1] * sg * 0.45 - _b1[1] * 0.85 - _b2[1] * 0.25, wz = _b0[2] * sg * 0.45 - _b1[2] * 0.85 - _b2[2] * 0.25
      const pe = this.elbow[s], P = pe[3] ? [_b0[0] * pe[0] + _b1[0] * pe[1] + _b2[0] * pe[2], _b0[1] * pe[0] + _b1[1] * pe[1] + _b2[1] * pe[2], _b0[2] * pe[0] + _b1[2] * pe[1] + _b2[2] * pe[2]] : null, S1 = J.Spine1 * 3
      place(hd, 0, q, J.Head * 4, 0, 0.07, 0.01, p, J.Head * 3)
      const cost = (cx, cy, cz) => {
        const Kx = dx * along + cx * out, Ky = dy * along + cy * out, Kz = dz * along + cz * out, fx = (dx * d - Kx) / l2, fy = (dy * d - Ky) / l2, fz = (dz * d - Kz) / l2, ux = Kx / l1, uy = Ky / l1, uz = Kz / l1
        const co = (fx * _hx[0] + fy * _hx[1] + fz * _hx[2]) * sg, fl = Math.atan2(Math.abs(fx * _hy[0] + fy * _hy[1] + fz * _hy[2]), Math.max(co, 0.02)), si = fx * _hz[0] + fy * _hz[1] + fz * _hz[2], la = Math.asin(Math.min(1, Math.abs(si)))
        let v = co < 0 ? 6 - 4 * co : 0; v += sq(Math.max(0, fl - 0.45) / 0.5) + 1.5 * sq(Math.max(0, la - 0.3) / 0.3) + 0.15 * (fl + la)
        // the turn of the lower arm: hinge axis against the back of the hand
        const g = cx * ux + cy * uy + cz * uz; let zx = -(cx - ux * g), zy = -(cy - uy * g), zz = -(cz - uz * g); const zn = Math.hypot(zx, zy, zz) || 1; zx /= zn; zy /= zn; zz /= zn
        const Yx = (zy * uz - zz * uy) * sg, Yy = (zz * ux - zx * uz) * sg, Yz = (zx * uy - zy * ux) * sg, Fx = (fy * Yz - fz * Yy) * sg, Fy = (fz * Yx - fx * Yz) * sg, Fz = (fx * Yy - fy * Yx) * sg
        const tw = wrapA(Math.atan2(_hy[0] * Fx + _hy[1] * Fy + _hy[2] * Fz, _hy[0] * Yx + _hy[1] * Yy + _hy[2] * Yz) - TWIST_MID); v += 2 * sq(Math.max(0, Math.abs(tw) - 1.15) / 0.45) + 0.1 * Math.abs(tw)
        // out of the body, preferably down and outwards, and no jumping about
        const rx = p[A] + Kx - p[S1], ry = p[A + 1] + Ky - p[S1 + 1], rz = p[A + 2] + Kz - p[S1 + 2], sx = Math.abs(rx * _b0[0] + ry * _b0[1] + rz * _b0[2]), sz = Math.abs(rx * _b2[0] + ry * _b2[1] + rz * _b2[2] + 0.02); if (sz < 0.14 && sx < 0.19) v += (0.19 - sx) * (tool ? 40 : 160) * (1 - sz / 0.14)
        // clear of the head and the neck: the elbow and the middle of the lower arm
        for (const u of [1, 0.55]) { const hx = p[A] + Kx + (dx * d - Kx) * (1 - u) - hd[0], hy = p[A + 1] + Ky + (dy * d - Ky) * (1 - u) - hd[1], hz = p[A + 2] + Kz + (dz * d - Kz) * (1 - u) - hd[2], r = Math.hypot(hx, hy * 0.8, hz); if (r < 0.17) v += (0.17 - r) * 22 }
        const bk = Kx * _b2[0] + Ky * _b2[1] + Kz * _b2[2], hi = dx * d * _b1[0] + dy * d * _b1[1] + dz * d * _b1[2]; if (!tool && hi > -0.12 && bk < 0.03) v += (0.03 - bk) * 26 * Math.min(1, (hi + 0.12) / 0.15) // a raised hand has its elbow in front, not up behind the back
        const ku = Kx * _b1[0] + Ky * _b1[1] + Kz * _b1[2] - Math.max(0, dx * d * _b1[0] + dy * d * _b1[1] + dz * d * _b1[2]); if (ku > 0) v += ku * (tool ? 10 : s && this.club ? 220 : 45) // nor higher than both shoulder and hand
        v += 0.7 * (1 - (cx * wx + cy * wy + cz * wz)) + (tool ? 0.2 : 0.5) * (1 - (cx * ex + cy * ey + cz * ez)); if (P) v += 0.3 * (1 - (cx * P[0] + cy * P[1] + cz * P[2]))
        return v
      }
      const gx = dy * ez - dz * ey, gy = dz * ex - dx * ez, gz = dx * ey - dy * ex; let best = 9e9, ba = 0
      const at = (a) => { const c = Math.cos(a), i = Math.sin(a), v = cost(ex * c + gx * i, ey * c + gy * i, ez * c + gz * i); if (v < best) { best = v; ba = a } }
      for (let i = 0; i < 16; i++) at(i * Math.PI / 8)
      for (const h of [0.2, 0.1, 0.05]) { const a = ba; at(a - h); at(a + h) }
      const c = Math.cos(ba), i = Math.sin(ba); let bx = ex * c + gx * i, by = ey * c + gy * i, bz = ez * c + gz * i
      if (P && !jump) { const r = 1 - Math.exp((s && this.club ? -40 : -16) * dt), dot = P[0] * bx + P[1] * by + P[2] * bz; if (dot > -0.95) { bx = P[0] + (bx - P[0]) * r; by = P[1] + (by - P[1]) * r; bz = P[2] + (bz - P[2]) * r } else { bx = P[0] + gx * r * 2; by = P[1] + gy * r * 2; bz = P[2] + gz * r * 2 } }
      if (P && !jump && s && this.club) { // on its way in a quick swing the elbow does not take the short cut through the chest
        const c = Math.cos(ba), i = Math.sin(ba), n = Math.hypot(bx, by, bz) || 1, Kx = p[A] + dx * along + bx / n * out - p[S1], Ky = p[A + 1] + dy * along + by / n * out - p[S1 + 1], Kz = p[A + 2] + dz * along + bz / n * out - p[S1 + 2]
        if (Math.abs(Kx * _b0[0] + Ky * _b0[1] + Kz * _b0[2]) < 0.15 && Math.abs(Kx * _b2[0] + Ky * _b2[1] + Kz * _b2[2] + 0.02) < 0.12) { bx = ex * c + gx * i; by = ey * c + gy * i; bz = ez * c + gz * i }
      }
      const sw = smooth(0, 0.7, w); ex += (bx - ex) * sw; ey += (by - ey) * sw; ez += (bz - ez) * sw; t = ex * dx + ey * dy + ez * dz; ex -= dx * t; ey -= dy * t; ez -= dz * t; n = Math.hypot(ex, ey, ez) || 1; ex /= n; ey /= n; ez /= n
      pe[0] = ex * _b0[0] + ey * _b0[1] + ez * _b0[2]; pe[1] = ex * _b1[0] + ey * _b1[1] + ez * _b1[2]; pe[2] = ex * _b2[0] + ey * _b2[1] + ez * _b2[2]; pe[3] = 1
    } else this.elbow[s][3] = 0
    // bones from the three points: the elbow is a hinge, its axis square to both
    const Kx = dx * along + ex * out, Ky = dy * along + ey * out, Kz = dz * along + ez * out, ux = Kx / l1, uy = Ky / l1, uz = Kz / l1, fx = (dx * d - Kx) / l2, fy = (dy * d - Ky) / l2, fz = (dz * d - Kz) / l2
    const g = ex * ux + ey * uy + ez * uz; let zx = -(ex - ux * g), zy = -(ey - uy * g), zz = -(ez - uz * g); n = Math.hypot(zx, zy, zz) || 1; zx /= n; zy /= n; zz /= n
    const Yx = (zy * uz - zz * uy) * sg, Yy = (zz * ux - zx * uz) * sg, Yz = (zx * uy - zy * ux) * sg
    basis(q, U, ux * sg, uy * sg, uz * sg, Yx, Yy, Yz); basis(q, E, fx * sg, fy * sg, fz * sg, Yx, Yy, Yz)
    p[M] = p[A] + Kx; p[M + 1] = p[A + 1] + Ky; p[M + 2] = p[A + 2] + Kz; p[C] = Tx; p[C + 1] = Ty; p[C + 2] = Tz
    let gave = false
    mulInv(_t, 0, q, E * 4, q, H * 4)
    if (s) { place(_b0, 0, _t, 0, sg, 0, 0, ZERO, 0); this.side = gun ? Math.atan2(_b0[2], Math.hypot(_b0[0], _b0[1])) : this.tilt }
    if (!gun) {
      // the lower arm turns so far and no further, and a wrist that would go too far gives in; a hand that points a gun is left alone
      place(_b0, 0, _t, 0, 0, 1, 0, ZERO, 0); const tw = Math.hypot(_b0[1], _b0[2]) > 0.3 ? wrapA(Math.atan2(_b0[2], _b0[1]) - TWIST_MID) : 0, over = tw - clamp(tw, -1.62, 1.62)
      if (over) { gave = true; _s[0] = Math.sin(-over / 2); _s[1] = _s[2] = 0; _s[3] = Math.cos(over / 2); mul(_un, 0, _s, 0, _t, 0); mul(q, H * 4, q, E * 4, _un, 0); mulInv(_t, 0, q, E * 4, q, H * 4) }
      place(_b0, 0, _t, 0, sg, 0, 0, ZERO, 0)
      const fl = Math.atan2(_b0[1], _b0[0] * sg), la = Math.atan2(_b0[2], Math.hypot(_b0[0], _b0[1])), F = 1.05, S = 0.55, f2 = clamp(Math.abs(fl) > 2.6 ? Math.sign(fl) * F : fl, -F, F), l3 = clamp(la, -S, S)
      if (f2 !== fl || l3 !== la) { gave = true; const c = Math.cos(l3); place(_b1, 0, q, E * 4, sg * Math.cos(f2) * c, Math.sin(f2) * c, Math.sin(l3), ZERO, 0); place(_b2, 0, q, E * 4, _b0[0], _b0[1], _b0[2], ZERO, 0); this._swing(H, _b2[0], _b2[1], _b2[2], _b1[0], _b1[1], _b1[2]); mulInv(_t, 0, q, E * 4, q, H * 4) }
    }
    // the lower arm shares the turn of the hand
    n = Math.hypot(_t[0], _t[3]) || 1; _s[0] = _t[0] / n; _s[1] = _s[2] = 0; _s[3] = _t[3] / n; _t[0] = _t[1] = _t[2] = 0; _t[3] = 1; toward(_t, 0, _s, 0, 0.6); mul(q, Tw * 4, q, E * 4, _t, 0)
    place(p, Tw * 3, q, E * 4, m.rest[Tw * 3], m.rest[Tw * 3 + 1], m.rest[Tw * 3 + 2], p, M)
    return gave
  }
  // How far in front of the shoulder a gun is held: as far as this person's arms like it. Too near folds the wrists, too far leaves the
  // other hand short of the fore-end.
  _stance(h, gun, two, dt) {
    const { p, q, m } = this, b = h.b, ep = h.p, f = this.f, o = this.push; let want = 0, back = 0
    if (gun && b.aim > 0.3 && !(b.seat > 0.5) && !h.mode) {
      const e = ep[B.handR], S = J.RightArm * 3, L = m.arm[1][0] + m.arm[1][1]; _ax(q, J.RightHand, 0, _hx); const dx = -_hx[0], dy = -_hx[1], dz = -_hx[2]
      // along the barrel until the hand is `far` from the shoulder
      const run = (X, Y, Z, far) => { const c = X * dx + Y * dy + Z * dz, k = c * c - (X * X + Y * Y + Z * Z) + far * far; return k > 0 ? -c + Math.sqrt(k) : 0 }
      want = run(e.x * f - p[S], e.y * f - p[S + 1], e.z * f - p[S + 2], L * (two ? 0.66 : 0.93))
      if (two) { const l = ep[B.handL], T = J.LeftArm * 3, l2 = m.arm[0][0] + m.arm[0][1], most = run(l.x * f - p[T], l.y * f - p[T + 1], l.z * f - p[T + 2], l2 * 0.95 + 0.03)
        // short arms: the left hand takes the fore-end nearer to the grip
        const z = (h.weaponMesh.userData.grip || WEAPON_GRIP[h.weapon])?.support?.[2] || 0; back = clamp(want - most, 0, Math.max(0, z - 0.165) * f); want = Math.min(want, most + back) }
      want = clamp(want, -0.08, 0.14) * smooth(0.3, 0.9, b.aim); o[0] = dx; o[1] = dy; o[2] = dz
    }
    else if (two && !h.mode && b.seat < 0.5) { _ax(q, J.Spine2, 2, o); want = clamp(this.m.front - 0.125 * f, 0, 0.12) } // carried: in front of coat and belly
    this.far += (want - this.far) * (dt > 1 ? 1 : 1 - Math.exp(-12 * dt))
    this.back += (back - this.back) * (dt > 1 ? 1 : 1 - Math.exp(-12 * dt)); const k = this.far - this.back
    return [o[0] * this.far, o[1] * this.far, o[2] * this.far, o[0] * k, o[1] * k, o[2] * k]
  }
  push = [0, 0, 1]; far = 0; back = 0; tilt = 0; side = 0; aside = 0; sidePhase = 0; lowPhase = 0; held = [0, 1].map(() => ({ on: false, x: 0, z: 0, dx: 0, dz: 0, px: 0, pz: 0, up: 0 }))
  give = [0, 0]; elbow = [new Float32Array(4), new Float32Array(4)]
  dq = new Float32Array(4)
  miss = new Float32Array(2) // how far each hand fell short of what it reaches for, for tools/people/check.mjs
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
    const back = (i, j) => { ep[i].set(p[j * 3] * g, p[j * 3 + 1] * g, p[j * 3 + 2] * g) }, G = this.m.grip, turn = (i, j) => eq[i].set(q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3])
    for (const [sd, u, fo, ha, , ju, jf, , jh] of ARM) for (const [i, j] of [[u, ju], [fo, jf], [ha, jh]]) {
      back(i, j); let k = j * 4, Qh = q
      if (i === ha) { // the thing lies in the fist; the engine hangs it on a hand that does not lean
        const s = sd > 0 ? 0 : 1, o = G[s], N = this.m.nom[s]; place(_v, 0, q, k, N[0] + o[0], N[1] + o[1], N[2] + o[2], ZERO, 0); ep[i].x += _v[0] * g; ep[i].y += _v[1] * g; ep[i].z += _v[2] * g
        if (s && Math.abs(this.tilt) > 0.001) { _s[0] = _s[2] = 0; _s[1] = -Math.sin(this.tilt / 2); _s[3] = Math.cos(this.tilt / 2); mul(_un, 0, q, k, _s, 0); Qh = _un; k = 0 }
        place(_v, 0, Qh, k, N[0], N[1], N[2], ZERO, 0); ep[i].x -= _v[0] * g; ep[i].y -= _v[1] * g; ep[i].z -= _v[2] * g
      }
      mul(_t, 0, Qh, k, BACK[sd], 0); eq[i].set(_t[0], _t[1], _t[2], _t[3])
    }
    for (const [, u, s, fo, , ju, js, jf] of LEG) { back(u, ju); back(s, js); back(fo, jf); turn(u, ju); turn(s, js); turn(fo, jf) }
    turn(B.hips, 0); turn(B.chest, J.Spine2); turn(B.head, J.Head)
    back(B.head, J.Head)
  }
}
const ZERO = new Float32Array(3)
const _eh = new Float32Array(4)
const _engHip = (q) => { set(_eh, 0, q); return _eh }
