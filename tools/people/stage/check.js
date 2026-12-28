// Every person in every movement with every weapon, looked at the way a viewer does: on the drawn skin, not on the joints, because the
// weapon is hung on the joints and would always agree with them. Run by tools/people/check.mjs; the limits are at the top.
// Lengths are metres of a person's own size, angles degrees.
import * as THREE from 'three'
import { Humanoid, randomLook, WEAPON_GRIP, SEAT } from '/src/chars/Humanoid.js'
import * as WM from '/src/chars/WeaponModels.js'
import { J, NAMES, COUNT } from '/src/chars/people/skeleton.js'
import { loadClips } from '/src/chars/people/store.js'

export const LIMIT = { hold: 0.03, move: 0.05, palm: 40, wrist: 65, side: 40, twist: 105, elbow: 70, knee: 60, over: 8, tear: 2.4, tearBy: 0.06, groin: 0.12, thin: 0.45, slide: 0.22, sink: 0.035, float: 0.05, miss: 0.03, open: 0.86, hole: 0.012,
  // running: roll of trunk and pelvis and lean in degrees, head to either side, standing foot from the middle line (m), hands: forwards against across
  trunk: 4, pelvis: 5, head: 0.03, track: 0.09, lean: [2, 26], sprintLean: 9, swing: 1.3, elbows: [60, 130] }
const D = 180 / Math.PI, V = THREE.Vector3, S2 = [['Left', 1], ['Right', -1]]
const GUNS = { pistol: ['pistol', 'revolver', 'heavy', 'sawnoff', 'service'], smg: ['smg'], shotgun: ['shotgun'], rifle: ['rifle', 'sniper', 'patrol', 'militia', 'marksman', 'carbine'] }
export const SHAPES = Object.values(GUNS).flat(), MELEE = ['bat', 'knife', 'machete', 'sword', 'axe', 'hammer', 'spade', 'baton', 'pan']
const base = { speed: 0, strafe: 0, grounded: true, vy: 0, crouch: false, aiming: false, aimPitch: 0, weapon: null, inVehicle: null, steer: 0, dead: false, emote: null, swim: 0, climb: null, climbSpeed: 0, hang: false, slide: false, limp: 0, carry: null, stamina: 1, sit: null, seatHeight: null, ride: null, lean: 0 }

// name, state, what to do at the start, seconds before looking, seconds of looking, what to expect
export function movements(shapes = SHAPES, melee = MELEE) {
  const L = [], add = (n, s = {}, o = {}) => L.push({ n, s, ...o })
  add('stand'); add('walk', { speed: 1.4 }, { feet: 1 }); add('walk slowly', { speed: 0.8 }, { feet: 1 }); add('jog', { speed: 3.2 }, { feet: 1 }); add('run', { speed: 5 }, { feet: 1 }); add('sprint', { speed: 7 }, { feet: 1 })
  add('walk back', { speed: -1.3 }, { feet: 1 }); add('step left', { strafe: 1.4 }, { feet: 1 }); add('step right', { strafe: -1.4 }, { feet: 1 })
  add('crouch', { crouch: true }); add('crouch walk', { crouch: true, speed: 1.5 }, { feet: 1 }); add('limp', { limp: 0.7, speed: 1 }, { feet: 0 }); add('out of breath', { stamina: 0.05 })
  add('jump', { grounded: false, vy: 3 }, { air: 1 }); add('fall', { grounded: false, vy: -9 }, { air: 1 })
  add('swim', { swim: 1, speed: 1.5 }, { air: 1 }); add('tread water', { swim: 1 }, { air: 1 }); add('swim under', { swim: 2, speed: 1.5 }, { air: 1 })
  add('ladder', { climb: 'ladder', climbSpeed: 1 }, { air: 1 }); add('fence', { climb: 'fence', climbSpeed: 1 }, { air: 1 }); add('hang', { hang: true }, { air: 1 }); add('slide', { slide: true, speed: 5 }, { air: 1 })
  add('drive', { inVehicle: 'driver' }, { air: 1, wheel: 1 }); add('drive left', { inVehicle: 'driver', steer: 0.9 }, { air: 1, wheel: 1 }); add('drive right', { inVehicle: 'driver', steer: -0.9 }, { air: 1, wheel: 1 }); add('passenger', { inVehicle: 'passenger' }, { air: 1 })
  add('ride a bike', { ride: 'driver' }, { air: 1 }); add('ride leaning', { ride: 'driver', lean: 0.5, steer: 0.5 }, { air: 1 }); add('pillion', { ride: 'passenger' }, { air: 1 })
  for (const k of ['chair', 'bench', 'stool', 'ground']) add('sit ' + k, { sit: k }, { air: 1 })
  for (const k of ['phone', 'text', 'photo', 'smoke', 'drink', 'eat', 'read', 'point', 'clap', 'shrug', 'watch', 'sweep', 'hail', 'argue', 'wave', 'handsup', 'cower', 'talk', 'dance', 'lean']) add(k, { emote: k }, { look: 3, air: k === 'dance' || k === 'lean' || k === 'cower' })
  add('phone walking', { emote: 'phone', speed: 1.4 }, { feet: 1 }); add('carry a box', { carry: 'box', speed: 1.2 }, { feet: 1 }); add('carry a bag', { carry: 'bag', speed: 1.2 }, { feet: 1 })
  add('fists', {}, { go: (h) => h.punch(), wait: 0.1, look: 0.4 }); add('left and right', {}, { go: (h) => { h.punch(); setTimeout(() => {}, 0) }, again: (h) => h.punch(), wait: 0.4, look: 0.8 }); add('kick', {}, { go: (h) => h.kick(), wait: 0.02, look: 0.6, air: 1 }); add('block', {}, { go: (h) => { h.punch(); h.block(true) }, wait: 0.5, look: 0.5, end: (h) => h.block(false) })
  add('reach', {}, { go: (h) => h.reach(1), wait: 0.05, look: 0.6 }); add('throw', {}, { go: (h) => h.reach(-1), wait: 0.05, look: 0.6 }); add('stagger', {}, { go: (h) => h.stagger({ x: 0, z: -1 }), wait: 0.05, look: 0.6 }); add('dodge', {}, { go: (h) => h.dodge({ x: 1, z: 0 }), wait: 0.05, look: 0.5 })
  add('vault', { speed: 4 }, { go: (h) => h.vault(1), wait: 0.02, look: 0.5, air: 1 }); add('climb up', {}, { go: (h) => h.mantle(1.6), wait: 0.02, look: 0.9, air: 1 }); add('roll', { speed: 4 }, { go: (h) => h.roll(), wait: 0.02, look: 0.7, air: 1 })
  add('hit', {}, { go: (h) => h.hit({ x: 0, z: -1 }), wait: 0.02, look: 0.4 })
  for (const [k, d] of [['back', { x: 0, z: -1 }], ['forward', { x: 0, z: 1 }], ['side', { x: 1, z: 0.2 }]]) add('fall dead ' + k, {}, { go: (h) => h.die(d), wait: 0.15, look: 1.6, air: 1, end: (h) => h.revive() })
  add('knocked down', {}, { go: (h) => h.ragdoll({ impulse: new V(1, 2, -3), ground: () => 0 }), wait: 0.1, look: 2, air: 1, then: (h) => h.getUp() }); add('get up', {}, { wait: 0.05, look: 1.6, air: 1, end: (h) => { h.revive(); h.snap() } })
  for (const w of shapes) {
    const g = { gun: w }
    add(w + ' carried', {}, g); add(w + ' aimed', { aiming: true }, g)
    if (w === GUNS[WM.holdOf(w)][0]) {
      add(w + ' walking', { speed: 1.4 }, { ...g, feet: 1 }); add(w + ' running', { speed: 5 }, { ...g, feet: 1 }); add(w + ' crouched', { crouch: true }, g); add(w + ' aimed crouched', { crouch: true, aiming: true }, g); add(w + ' aimed walking', { aiming: true, speed: 1.4 }, { ...g, feet: 1 }); add(w + ' aimed sideways', { aiming: true, strafe: 1.4 }, { ...g, feet: 1 })
      add(w + ' aimed up', { aiming: true, aimPitch: 0.7 }, g); add(w + ' aimed down', { aiming: true, aimPitch: -0.6 }, g); add(w + ' firing', { aiming: true }, { ...g, go: (h) => h.fire(), again: (h) => h.fire(), look: 0.5 }); add(w + ' reloading', {}, { ...g, go: (h) => h.reload(), wait: 0.1, look: 1.5, free: 1 }); add(w + ' hitting', {}, { ...g, go: (h) => h.punch(), wait: 0.02, look: 0.35, free: 1 })
    }
  }
  for (const w of melee) { const g = { club: w }; add(w + ' held', {}, g); add(w + ' ready', { aiming: true }, g); if (w === 'bat' || w === 'knife') { add(w + ' walking', { speed: 1.4 }, { ...g, feet: 1 }); add(w + ' running', { speed: 5 }, { ...g, feet: 1 }) } add(w + ' swung', { aiming: true }, { ...g, go: (h) => h.punch(), wait: 0.05, look: 0.5 }) }
  return L
}

const _m = new THREE.Matrix4(), _a = new V(), _b = new V(), _c = new V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion()
const quat = (r, j, o = new THREE.Quaternion()) => o.fromArray(r.q, j * 4), at = (r, j, o = new V()) => o.fromArray(r.p, j * 3)
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b) / (a.length() * b.length() + 1e-12)))) * D

// the skin of one person, with what is needed at every look
export function skinOf(skin) {
  const r = skin.rig, g = skin.now.mesh.geometry, P = g.attributes.position.array, SJ = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, I = g.index.array, n = P.length / 3, rest = r.m.at, sum = new Float32Array(n)
  const has = (v, set) => { let q = 0; for (let k = 0; k < 4; k++) if (set.has(SJ[v * 4 + k])) q += W[v * 4 + k]; return q / 255 }
  const hand = S2.map(([s]) => { const set = new Set(NAMES.map((b, i) => (b.startsWith(s + 'Hand') ? i : -1)).filter((i) => i >= 0)), L = []; for (let v = 0; v < n; v++) if (has(v, set) > 0.6) L.push(v); return L })
  // one corner for every place: edges between places of different joints, for tears
  const key = new Map(), one = new Int32Array(n); for (let v = 0; v < n; v++) { const k = `${Math.round(P[v * 3] * 5000)},${Math.round(P[v * 3 + 1] * 5000)},${Math.round(P[v * 3 + 2] * 5000)}`; if (!key.has(k)) key.set(k, v); one[v] = key.get(k) }
  const top = (v) => { let b = 0; for (let k = 1; k < 4; k++) if (W[v * 4 + k] > W[v * 4 + b]) b = k; return SJ[v * 4 + b] }, seen = new Set(), edges = []
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = one[I[t + k]], b = one[I[t + (k + 1) % 3]]; if (a === b) continue; const id = a < b ? a * 1e6 + b : b * 1e6 + a; if (seen.has(id)) continue; seen.add(id); let same = top(a) === top(b); if (same) for (let q = 0; q < 4 && same; q++) if (SJ[a * 4 + q] !== SJ[b * 4 + q] || Math.abs(W[a * 4 + q] - W[b * 4 + q]) > 12) same = false; if (!same) edges.push(a, b, Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])) }
  // rings of skin round the big joints, for limbs that fall in
  const rings = []
  for (const [s, sg] of S2) for (const [name, j, ax, reach, lo] of [['elbow', J[s + 'ForeArm'], 0, 0.035, 0], ['knee', J[s + 'Leg'], 1, 0.035, 0], ['wrist', J[s + 'Hand'], 0, 0.025, 0]]) {
    const c = [rest[j * 3], rest[j * 3 + 1], rest[j * 3 + 2]], L = []; for (let v = 0; v < n; v++) if (one[v] === v && Math.abs(P[v * 3 + ax] - c[ax]) < reach && Math.hypot(...[0, 1, 2].filter((k) => k !== ax).map((k) => P[v * 3 + k] - c[k])) < 0.16 && (ax === 0 || P[v * 3] * sg > 0)) L.push(v)
    if (L.length > 5) rings.push({ name: s.toLowerCase() + ' ' + name, j, L, r: L.reduce((q, v) => q + Math.hypot(P[v * 3] - c[0], P[v * 3 + 1] - c[1], P[v * 3 + 2] - c[2]), 0) / L.length })
  }
  const need = new Set([...hand.flat(), ...edges.filter((_, i) => i % 3 < 2), ...rings.flatMap((q) => q.L)])
  const S = { r, n, P, SJ, W, hand, edges, rings, one, top, need: Int32Array.from(need), out: new Float32Array(n * 3), body: null }
  // how each hand lies on its joints while the arms stand out: this never shows in distances
  S.still = S2.map(([s, sg], k) => {
    const w = J[s + 'Hand'] * 3, L = hand[k]; if (L.length < 6) return { points: L.length }
    let far = 0, near = 9; const mid = [0, 0]; for (const v of L) { const x = (P[v * 3] - rest[w]) * sg; far = Math.max(far, x); near = Math.min(near, x) }
    const band = (a, b) => { const Q = L.filter((v) => { const x = ((P[v * 3] - rest[w]) * sg - near) / (far - near); return x >= a && x <= b }), c = [0, 0]; for (const v of Q) { c[0] += P[v * 3 + 1]; c[1] += P[v * 3 + 2] } return [c[0] / Q.length - rest[w + 1], c[1] / Q.length - rest[w + 2]] }
    const a = band(0, 0.35), b = band(0.65, 1), run = (far - near) * 0.65; void mid
    return { points: L.length, near, far, up: Math.atan2(b[0] - a[0], run) * D, aside: Math.atan2(b[1] - a[1], run) * D, y: a[0], z: a[1], bone: Math.abs(rest[J[s + 'HandMiddle3'] * 3] - rest[w]) }
  })
  return S
}
function pose(S) {
  const { r, P, SJ, W, out } = S, M = r.bones.map((b, i) => _m.multiplyMatrices(b.matrixWorld, r.m.inv[i]).elements.slice())
  for (const v of S.need) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let a = 0, b = 0, c = 0; for (let k = 0; k < 4; k++) { const w = W[v * 4 + k] / 255; if (!w) continue; const m = M[SJ[v * 4 + k]]; a += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); b += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); c += w * (m[2] * x + m[6] * y + m[10] * z + m[14]) } out[v * 3] = a; out[v * 3 + 1] = b; out[v * 3 + 2] = c }
}
const toSeg = (p, a, b) => { const d = _b.subVectors(b, a), t = Math.max(0, Math.min(1, _c.subVectors(p, a).dot(d) / (d.lengthSq() + 1e-12))); return _c.copy(a).addScaledVector(d, t).distanceTo(p) }

export function look(h, S, mv, F, w) {
  const { r, out } = S, s = h.skin.view.scale.x, inv = 1 / s
  const add = (what, by, more) => { const o = F.get(what); if (!o || by > o.by) F.set(what, { by, more, n: (o?.n || 0) + 1 }); else o.n++ }
  pose(S)
  // ---- arms
  S2.forEach(([sd, sg], k) => {
    const U = J[sd + 'Arm'], E = J[sd + 'ForeArm'], H = J[sd + 'Hand'], qu = quat(r, U), qe = quat(r, E), qh = quat(r, H), out1 = new V(sg, 0, 0), side = sd.toLowerCase()
    const fore = out1.clone().applyQuaternion(qe).applyQuaternion(_q.copy(qu).invert()), bend = deg(fore, out1)
    if (bend > 15) { const off = Math.atan2(Math.abs(fore.y), fore.z) * D; if (off > LIMIT.elbow) add(side + ' elbow the wrong way', off, `bent ${bend.toFixed(0)}`) }
    const hd = out1.clone().applyQuaternion(qh).applyQuaternion(_q.copy(qe).invert()), flex = Math.atan2(Math.hypot(hd.y), hd.x * sg) * D, lat = Math.atan2(Math.abs(hd.z), Math.hypot(hd.x, hd.y)) * D
    if (hd.x * sg < 0) add(side + ' wrist folded back', deg(hd, out1)); else { if (flex > LIMIT.wrist) add(side + ' wrist bent', flex); if (lat > LIMIT.side) add(side + ' wrist sideways', lat) }
    // turn of the hand against the upper arm, about the arm: palms go from facing up to facing out and back, no further
_q2.copy(qe).invert().multiply(qh); const y_ = new V(0, 1, 0).applyQuaternion(_q2), tw = Math.atan2(y_.z, y_.y) * D, t = Math.abs(((tw + 65 + 540) % 360) - 180); if (t > LIMIT.twist) add(side + ' lower arm wrung', t)
    // hands and elbows inside the body
    if (!mv.air) for (const [n, j] of [['elbow', E], ['hand', H]]) { const p = at(r, j, _a), hip = at(r, 0, _b), nk = at(r, J.Neck, _c), y = (p.y - hip.y) / (nk.y - hip.y); if (y > 0.05 && y < 0.95) { const cx = hip.x + (nk.x - hip.x) * y, cz = hip.z + (nk.z - hip.z) * y, q = Math.hypot((p.x - cx) / 0.105, (p.z - cz) / 0.075); if (q < 1) add(`${side} ${n} inside the body`, 1 - q) } }
    if (r.miss && r.miss[k] > LIMIT.miss) add(side + ' hand cannot reach', r.miss[k])
  })
  // ---- legs
  S2.forEach(([sd], k) => {
    const U = J[sd + 'UpLeg'], K = J[sd + 'Leg'], Ft = J[sd + 'Foot'], qu = quat(r, U), qk = quat(r, K), dn = new V(0, -1, 0), side = sd.toLowerCase(), shin = dn.clone().applyQuaternion(qk).applyQuaternion(_q.copy(qu).invert()), bend = deg(shin, dn)
    if (bend > 15) { const off = Math.atan2(Math.abs(shin.x), -shin.z) * D; if (off > LIMIT.knee) add(side + ' knee the wrong way', off, `bent ${bend.toFixed(0)}`) } else if (shin.z > Math.sin(LIMIT.over / D)) add(side + ' knee overstretched', bend)
    const ft = new V(0, 0, 1).applyQuaternion(quat(r, Ft)).applyQuaternion(_q.copy(qk).invert()), an = Math.atan2(ft.y, ft.z) * D; if (an < -75 || an > 50) add(side + ' ankle bent', Math.abs(an)); const tn = Math.asin(Math.min(1, Math.abs(ft.x))) * D; if (tn > 40) add(side + ' foot turned', tn)
  })
  // ---- skin: torn edges, limbs that fall in
  const e = S.edges; let worst = 0, wi = -1, nTorn = 0
  for (let i = 0; i < e.length; i += 3) { const a = e[i] * 3, b = e[i + 1] * 3, l = Math.hypot(out[a] - out[b], out[a + 1] - out[b + 1], out[a + 2] - out[b + 2]), more = l - e[i + 2]; if (more > LIMIT.tearBy && l > e[i + 2] * LIMIT.tear && (more > LIMIT.groin || !/groin/.test(place(S, e[i], e[i + 1])))) { nTorn++; if (more > worst) { worst = more; wi = i } } }
  if (wi >= 0) add('torn at ' + place(S, e[wi], e[wi + 1]), worst, `${nTorn} edges`)
  for (const q of S.rings) { const c = at(r, q.j, _a); let m = 0; for (const v of q.L) m += Math.hypot(out[v * 3] - c.x, out[v * 3 + 1] - c.y, out[v * 3 + 2] - c.z); m /= q.L.length * q.r; if (m < LIMIT.thin) add(q.name + ' falls in', 1 - m) }
  // ---- hands on what they hold
  const mesh = h.weaponMesh, moving = !!(mv.s.speed || mv.s.strafe || mv.go), lim = moving ? LIMIT.move : LIMIT.hold, C = S.hand.map((L) => { const c = new V(); for (const v of L) c.add(_a.fromArray(out, v * 3)); return c.multiplyScalar(1 / L.length) })
  const res = {}
  if (mesh && w && !h.stow) {
    const g = mesh.userData.grip || WEAPON_GRIP[WM.holdOf(w)] || {}, M = mesh.matrix, P = (x, y, z) => new V(x, y, z).applyMatrix4(M).multiplyScalar(inv), club = !!mv.club
    const near = (k, a, b) => { let m = 9; for (const v of S.hand[k]) m = Math.min(m, toSeg(_a.fromArray(out, v * 3), a, b)); return m }
    // right: the hand sits round the grip, and is closed
    const R0 = club ? P(0, -0.045, 0) : P(0, 0.005, 0.005), R1 = club ? P(0, 0.045, 0) : P(0, -0.075, -0.02), rd = toSeg(C[1], R0, R1); res.right = rd
    if (S.hand[1].length > 5) { if (rd > lim + 0.012) add('right hand off the grip', rd); shut(S, r, 1, add) }
    if (WEAPON_GRIP[WM.holdOf(w)]?.twoHanded && !mv.free && h.b.support > 0.9 && S.hand[0].length > 5) {
      const f = g.support, L0 = P(f[0], f[1], Math.max(0.1, f[2] - 0.12)), L1 = P(f[0], f[1], f[2] + 0.05), ld = toSeg(C[0], L0, L1); res.left = ld; res.point = C[0].distanceTo(P(...f))
      if (ld > lim + 0.02) add('left hand off the fore-end', ld)
      if (near(0, L0, L1) > 0.035) add('left hand does not touch', near(0, L0, L1))
      // the palm looks at the weapon
      const pn = new V(0, -1, 0).applyQuaternion(quat(r, J.LeftHand)), to = P(...f).sub(at(r, J.LeftHandMiddle1)); if (to.length() > 0.02) { const a = deg(pn, to); if (a > LIMIT.palm + 45) add('left palm looks away', a) }
      shut(S, r, 0, add)
    }
  }
  if (mv.wheel) S2.forEach(([sd], k) => { const c = C[k].clone().multiplyScalar(s / h.scale), W = SEAT.wheel, n = new V(0, -Math.sin(W.tilt), Math.cos(W.tilt)), d = c.sub(new V(...W.center)), off = d.dot(n), rad = Math.hypot(d.addScaledVector(n, -off).length() - W.radius, off); res[sd] = rad; if (rad > 0.045) add(sd.toLowerCase() + ' hand off the wheel', rad) })
  return res
}
// a closed hand is shorter than an open one
function shut(S, r, k, add) {
  const [sd, sg] = S2[k], st = S.still[k], x = new V(sg, 0, 0).applyQuaternion(quat(r, J[sd + 'Hand'])), o = at(r, J[sd + 'Hand']); let far = -9; for (const v of S.hand[k]) if (!/Index|Thumb/.test(NAMES[S.top(v)])) far = Math.max(far, _a.fromArray(S.out, v * 3).sub(o).dot(x))
  if (far / st.far > LIMIT.open) add(sd.toLowerCase() + ' hand open', far / st.far)
}
function place(S, a, b) {
  const n = (v) => NAMES[S.top(v)], t = [n(a), n(b)].join(' '), sd = /Left/.test(t) ? 'left' : /Right/.test(t) ? 'right' : 'middle'
  return `${sd} ${/Hand/.test(t) ? (/Leg|Hips|Spine/.test(t) ? 'hand and body' : 'hand') : /ForeArm/.test(t) && !/Leg|Hips|Spine/.test(t) ? 'elbow' : /Arm|Shoulder/.test(t) ? 'shoulder' : /Foot|Toe/.test(t) ? 'ankle' : /\bLeft?Leg|(Left|Right)Leg/.test(t) ? 'knee' : /UpLeg|Hips/.test(t) ? 'groin' : 'trunk'}`
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let armed = false
async function weapons() { // every shape must be there, or a sniper rifle is tried out as the plain rifle
  if (armed) return; WM.openWeapons(); const L = [...SHAPES, ...MELEE].map((n) => WM.createWeaponModel(n)); for (const [i, n] of [...SHAPES, ...MELEE].entries()) WM.setShape(L[i], n)
  for (let i = 0; i < 400 && L.some((m) => !m.userData.grip); i++) await sleep(50)
  const no = L.filter((m) => !m.userData.grip).map((m) => m.userData.shape); if (no.length) throw new Error('weapons that did not load: ' + no.join(', ')); armed = true
}
export async function person(scene, id, o = {}) {
  await weapons()
  const f = /^(06|07|08|14|17|20)$/.test(id), look_ = o.role ? o.role : { ...randomLook(3, 'civilian'), person: id, sex: f ? 'f' : 'm', height: f ? 1.7 : 1.82, hat: 'none' }
  const h = new Humanoid(look_); h.setGround(() => 0); scene.add(h.root); for (let i = 0; i < 200 && !h.skin?.on; i++) { h.update(1 / 60); await sleep(25) }
  if (!h.skin?.on) throw new Error('no model for ' + id)
  h.skin.want = () => {}; const t = o.tier || 'low'; if (h.skin.sets[h.skin.tier].tier !== t && !h.skin.plain) { await h.skin._make(t); h.skin._use(t) } else if (h.skin.plain && id[0] !== 'r') { await h.skin._make('low'); h.skin._use('low') }
  h.skin.clips = await loadClips(); for (let i = 0; i < 100 && !h.skin.clips.all.swim; i++) await sleep(60)
  return h
}
export function put(h, mv) {
  h.setState({ ...base, ...mv.s, weapon: mv.gun ? WM.holdOf(mv.gun) : mv.club ? 'bat' : null }); const w = mv.gun || mv.club
  if (w) WM.setShape(h.weaponMesh, w)
  return w
}
const step = (h, t) => { for (let i = 0; i < Math.round(t * 60); i++) h.update(1 / 60) }
export function settle(h) { h.setState({ ...base }); h.act.type = null; h.lay.type = null; h.shot.type = null; h.guardT = 0; h.blocking = false; h.snap?.(); step(h, 0.5) }

// Holes: the share of the outline where only the inside of a surface shows, that is where one sees through the person. From the front, the side and behind.
const flat = [THREE.DoubleSide, THREE.FrontSide].map((side) => new THREE.MeshBasicMaterial({ color: 0xffffff, side })), HW = 110, HH = 150
let _t, _px, _cam, _sc
export function holes(st, h) {
  _t ||= new THREE.WebGLRenderTarget(HW, HH); _px ||= [0, 1].map(() => new Uint8Array(HW * HH * 4)); _cam ||= new THREE.PerspectiveCamera(30, HW / HH, 0.1, 30); if (!_sc) { _sc = new THREE.Scene(); _sc.background = null }
  const from = h.root.parent, arm = h.weaponMesh, was = arm?.visible; if (arm) arm.visible = false; _sc.add(h.root); h.root.updateMatrixWorld(true); const c = new V().setFromMatrixPosition(h.skin.rig.bones[J.Spine].matrixWorld).multiplyScalar(1); if (c.y < 0.05) c.set(0, 1, 0); let worst = 0
  for (const [x, z] of [[0.6, 3.9], [-3.9, 0.3], [0.8, -3.9]]) {
    _cam.position.set(x, 1.3, z); _cam.lookAt(0, 0.85, 0); const n = [0, 0]; flat.forEach((m, k) => { _sc.overrideMaterial = m; st.r.setRenderTarget(_t); st.r.setClearColor(0, 0); st.r.clear(); st.r.render(_sc, _cam); st.r.readRenderTargetPixels(_t, 0, 0, HW, HH, _px[k]) })
    for (let i = 0; i < HW * HH * 4; i += 4) if (_px[0][i]) { n[0]++; if (!_px[1][i]) n[1]++ }
    if (n[0] > 300) worst = Math.max(worst, n[1] / n[0])
  }
  st.r.setRenderTarget(null); if (arm) arm.visible = was; from.add(h.root); return worst
}

// one moment of somebody running, in metres and degrees
const lay = (r, s) => { const P = (j) => new V().fromArray(r.p, j * 3).multiplyScalar(s), H = P(J.Hips), N = P(J.Neck), ax = new V(1, 0, 0).applyQuaternion(quat(r, J.Hips)), A = ['Left', 'Right'].map((x) => { const a = P(J[x + 'Arm']), e = P(J[x + 'ForeArm']), w = P(J[x + 'Hand']); return { x: w.x - N.x, z: w.z - N.z, bend: deg(e.clone().sub(a), w.clone().sub(e)) } }); return { trunk: Math.atan2(N.x - H.x, N.y - H.y) * D, lean: Math.atan2(N.z - H.z, N.y - H.y) * D, pelvis: Math.asin(Math.max(-1, Math.min(1, ax.y))) * D, head: P(J.Head).x, feet: [[J.LeftToeBase, 0], [J.RightToeBase, 1]].filter(([, i]) => r._low(i) < 0.02).map(([j]) => P(j).x - H.x), A } }
function gait(L, fast, F) {
  const span = (f) => { const v = L.map(f); return [Math.min(...v), Math.max(...v), v.reduce((a, b) => a + b, 0) / v.length] }, bad = (what, by) => F.set(what, { by, n: 1 }), far = (q) => Math.max(-q[0], q[1])
  const t = far(span((q) => q.trunk)), p = far(span((q) => q.pelvis)), h = span((q) => q.head), l = span((q) => q.lean), hd = (h[1] - h[0]) / 2, tr = Math.max(0, ...L.flatMap((q) => q.feet.map(Math.abs)))
  if (t > LIMIT.trunk) bad('trunk rolls', t); if (p > LIMIT.pelvis) bad('pelvis rolls', p); if (hd > LIMIT.head) bad('head sways', hd); if (tr > LIMIT.track) bad('feet apart', tr); if (l[2] > LIMIT.lean[1] || l[2] < LIMIT.lean[0] || (fast && l[2] < LIMIT.sprintLean)) bad('lean of the run', l[2])
  const s = [0, 1].map((i) => { const x = span((q) => q.A[i].x), z = span((q) => q.A[i].z), e = span((q) => q.A[i].bend); return { k: (z[1] - z[0]) / (x[1] - x[0]), e: e[2], cross: i ? x[1] : -x[0] } })
  for (const q of s) { if (q.k < LIMIT.swing) bad('hands swing across', q.k); if (q.cross > 0) bad('hand crosses the middle', q.cross); if (q.e < LIMIT.elbows[0] || q.e > LIMIT.elbows[1]) bad('elbows of the run', q.e) }
  return { trunk: +t.toFixed(1), pelvis: +p.toFixed(1), head: +(hd * 100).toFixed(1), lean: +l[2].toFixed(0), track: +(tr * 100).toFixed(0), swing: s.map((q) => +q.k.toFixed(1)) }
}
const RUNNING = { jog: 0, run: 0, sprint: 1 }

export function run(h, S, list, only, st) {
  const out = []
  for (const mv of list) {
    if (only && !only.test(mv.n)) continue
    if (mv.n !== 'get up') settle(h)
    const w = put(h, mv), F = new Map(); if (mv.go) { step(h, w ? 0.8 : 0.3); mv.go(h) } step(h, mv.wait ?? 1.2)
    const T = mv.look ?? (mv.feet ? 1.4 : 0.8), N = Math.round(T * 60), every = Math.max(1, Math.round(N / 10)), hold = [], G = mv.n in RUNNING ? [] : null; let slid = 0, down = 0, low = 9, again = 0; const prev = [null, null]
    for (let i = 0; i < N; i++) {
      if (mv.again && i > 0 && i % 18 === 0) mv.again(h)
      h.update(1 / 60); if (G) G.push(lay(S.r, h.skin.view.scale.x))
      if (i % every === 0) hold.push(look(h, S, mv, F, w))
      if (st && h.skin.plain && i === N >> 1) { const by = holes(st, h); if (by > LIMIT.hole) F.set('hole in the clothes', { by, n: 1 }) }
      // feet: a sole on the ground must stand still while the body goes on
      const r = S.r, s = h.skin.view.scale.x; if (!mv.air) { const y = [r._low(0), r._low(1)]; low = Math.min(low, Math.min(...y)); if (mv.feet) { let still = 9, any = 0; for (let k = 0; k < 2; k++) { const j = k ? J.RightToeBase : J.LeftToeBase, x = r.p[j * 3] * s + (mv.s.strafe || 0) * i / 60, z = r.p[j * 3 + 2] * s + (mv.s.speed || 0) * i / 60, on = y[k] < 0.02; if (on && prev[k]) { any = 1; still = Math.min(still, Math.hypot(x - prev[k][0], z - prev[k][1])) } prev[k] = on ? [x, z] : null } if (any) { slid += still; down++ } } }
      again++
    }
    if (mv.feet) { const v = Math.hypot(mv.s.speed || 0, mv.s.strafe || 0), k = down ? slid / (down / 60) / v : 1; if (down < N * 0.08) F.set('feet never stand', { by: 1, n: 1 }); else if (k > LIMIT.slide) F.set('feet slide', { by: k, n: 1 }) }
    if (!mv.air) { if (low < -LIMIT.sink) F.set('feet in the ground', { by: -low, n: 1 }); if (low > LIMIT.float) F.set('floats', { by: low, n: 1 }) }
    const max = (k) => { const v = hold.map((x) => x[k]).filter((x) => x !== undefined); return v.length ? +(Math.max(...v) * 100).toFixed(1) : undefined }
    const gr = G && gait(G, RUNNING[mv.n], F)
    out.push({ n: mv.n, ...(gr && { gait: gr }), left: max('left'), right: max('right'), point: max('point'), faults: [...F].map(([what, q]) => ({ what, by: +q.by.toFixed(3), n: q.n, more: q.more })) })
    mv.then ? mv.then(h) : mv.end?.(h)
  }
  return out
}

// the recorded motions of the library on the bare skeleton
export function clips(h, S) {
  const r = S.r, C = h.skin.clips, q = new Float32Array(COUNT * 4), hip = new Float32Array(3), out = []
  for (const k of Object.keys(C.all)) {
    const F = new Map(), c = C.all[k]; for (let i = 0; i <= 12; i++) { C.put(c, i / 12, 1, q, hip, true); r.l.set(q); for (let e = 0; e < 3; e++) r.p[e] = hip[e] * r.m.hip; r._solve(); r.miss.fill(0); for (const [n, a] of [[0, [1, 0, 0, 0, J.LeftShoulder, J.LeftArm, J.LeftForeArm, J.LeftForeArmTwist, J.LeftHand]], [1, [-1, 0, 0, 0, J.RightShoulder, J.RightArm, J.RightForeArm, J.RightForeArmTwist, J.RightHand]]]) { r._arm(n, a, 0, 0, 0, 0, false, 9); r._refinger?.(n) } r._write(); look(h, S, { n: k, s: {}, air: 1 }, F, null) }
    out.push({ n: 'clip ' + k, faults: [...F].map(([what, v]) => ({ what, by: +v.by.toFixed(3), n: v.n, more: v.more })) })
  }
  return out
}

// ---- pictures of the same movements: front, side, the hands, elbows and shoulders from behind, hips and knees
export async function pictures(st, id, names, o = {}) {
  const { r, scene, cam } = st, W = o.w || 230, H = o.h || 300, h = await person(scene, id, { tier: o.tier || 'full', ...o }), S = skinOf(h.skin), all = movements(), list = names.map((k) => { const [n, u] = k.split('@'), m = all.find((m) => m.n === n) || { n, clip: n.replace('clip ', ''), s: {}, air: 1 }; return { ...m, n: k, u: u ? +u : undefined } }) // 'bat swung@0.7': at 0.7 of its length
  for (const p of st.people) p.root.visible = false
  const views = o.views || ['front', 'side', 'hands', 'back', 'legs'], cols = o.cols || 2, cw = W * views.length + 8, ch = H + 22, c = document.createElement('canvas'); c.width = cw * cols; c.height = ch * Math.ceil(list.length / cols); const x = c.getContext('2d'); x.fillStyle = '#14141e'; x.fillRect(0, 0, c.width, c.height)
  r.setPixelRatio(1); r.setSize(W * 1.5, H * 1.5, false); cam.aspect = W / H
  const q = new Float32Array(COUNT * 4), hip = new Float32Array(3)
  for (const [i, mv] of list.entries()) {
    let w = null
    if (mv.clip) { const k = h.skin.rig, C = h.skin.clips, cl = C.all[mv.clip]; settle(h); C.put(cl, mv.u ?? o.u ?? 0.45, 1, q, hip, true); k.l.set(q); for (let e = 0; e < 3; e++) k.p[e] = hip[e] * k.m.hip; k._solve(); k._write(); for (const e of [h.skin.now.cloth, ...h.skin.now.gar.map((g) => g.cloth)]) if (e) { e.fresh = true; e.update(1 / 60) } }
    else { settle(h); w = put(h, mv); if (mv.go) { step(h, w ? 0.8 : 0.3); mv.go(h); step(h, (mv.wait ?? 0.2) + (mv.look ?? 0.6) * (mv.u ?? 0.4)) } else step(h, 1.35 + (mv.u || 0)) }
    h.root.updateMatrixWorld(true); const s = h.skin.view.scale.x, R = h.skin.rig, P = (n) => at(R, J[n], new V()).multiplyScalar(s), hands = P('LeftHand').add(P('RightHand')).multiplyScalar(0.5), hips = P('Hips'), chest = P('Spine2')
    const X = i % cols * cw, Y = Math.floor(i / cols) * ch; x.fillStyle = 'white'; x.font = 'bold 15px sans-serif'; x.fillText(`${id}  ${mv.n}`, X + 6, Y + 16)
    const apart = Math.max(0.42, P('LeftHand').distanceTo(P('RightHand')) * 0.85 + 0.2), low = Math.min(hips.y, 1.05), tall = Math.max(1.05, hips.y + 0.12)
    const at_ = { front: [[1.5, 1.35, 4.4], [hips.x, tall * 0.98, hips.z], 27], side: [[-4.6, 1.3, 0.3], [hips.x, tall * 0.98, hips.z], 27], hands: [[hands.x + 0.75, hands.y + 0.35, hands.z + 1.15], [hands.x, hands.y, hands.z], Math.min(60, apart * 44)], back: [[-1.2, chest.y + 0.35, chest.z - 1.9], [chest.x, chest.y - 0.05, chest.z], 28], legs: [[1.3, low * 0.75, hips.z + 1.9], [hips.x, low * 0.5, hips.z], 34], right: [[hands.x - 1.1, hands.y + 0.25, hands.z + 0.8], [P('RightHand').x, P('RightHand').y, P('RightHand').z], 22], left: [[P('LeftHand').x + 0.9, P('LeftHand').y - 0.05, P('LeftHand').z + 0.9], P('LeftHand').toArray(), 22] }
    for (const [k, v] of views.entries()) { const [a, b, f] = at_[v]; cam.fov = f; cam.position.set(...a); cam.lookAt(...b); cam.updateProjectionMatrix(); h.d = 0; r.render(scene, cam); x.drawImage(r.domElement, X + k * W, Y + 22, W - 2, H) }
    if (mv.then) mv.then(h); mv.end?.(h)
  }
  scene.remove(h.root); h.dispose(); void S
  return c.toDataURL('image/jpeg', 0.9)
}
