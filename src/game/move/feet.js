// Feet on the ground as it is: on slopes, stairs and kerbs each sole finds its own height and leans with the ground, the hips sink so
// that the lower foot still reaches. Wraps the last step of the rig of a person (src/chars/people/rig.js), whose legs know a flat floor only.
import * as THREE from 'three'
import { J } from '../../chars/people/skeleton.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const LEGS = [[J.LeftUpLeg, J.LeftLeg, J.LeftFoot, J.LeftToeBase], [J.RightUpLeg, J.RightLeg, J.RightFoot, J.RightToeBase]]
const MOST = 0.34                                   // m a foot may stand above or below the middle
const _g = {}, _p = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _o = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0)

function wrap(rig, vis) {
  const last = rig._fingers, F = { on: 0, y: [0, 0], n: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)], a: [0, 0], c: [0, 0], drop: 0, world: null, tick: 0 }
  rig._fingers = function (h, A, dt) {
    if (F.world && h === vis) stand(this, h, F, dt)
    last.call(this, h, A, dt)
  }
  return F
}

function stand(rig, h, F, dt) {
  const b = h.b, s = h.skin?.view?.scale.x || 1, jump = dt > 1, { p, q } = rig
  const free = h.mode || h.ragdollActive || h.deathT >= 0 || h.fallen > 0 || h.shot.type ? 0 : (1 - b.air) * (1 - b.seat)
  F.on += ((F.world.live ? free : 0) - F.on) * (jump ? 1 : 1 - Math.exp(-14 * dt))
  if (F.on < 0.01) { F.drop = F.y[0] = F.y[1] = 0; return }
  h.root.updateWorldMatrix(true, false) // it has moved since the last picture
  const m = h.root.matrixWorld, y0 = m.elements[13], k = jump ? 1 : 1 - Math.exp(-24 * dt); _q.setFromRotationMatrix(m).invert()
  for (let i = 0; i < 2; i++) {
    // on a slope the ground under the heel, on steps the higher of heel and ball
    const [, , f, t] = LEGS[i], low = p[f * 3 + 1] * s
    _p.set(p[f * 3], 0, p[f * 3 + 2]).multiplyScalar(s).applyMatrix4(m); _t.set(p[t * 3], 0, p[t * 3 + 2]).multiplyScalar(s).applyMatrix4(m)
    const a = F.world.ground(_p.x, _p.z, y0 + 0.55, 1.1, _g), ya = a && a.normal.y > 0.55 ? a.y - y0 : null; if (ya !== null) _n.copy(a.normal)
    const c = F.world.ground(_t.x, _t.z, y0 + 0.55, 1.1, _g), yc = c && c.normal.y > 0.55 ? c.y - y0 : null
    const slope = ya !== null && yc !== null && a.normal.y < 0.995 && Math.abs(ya - yc) < 0.16
    let y = ya === null ? yc ?? 0 : yc === null || slope ? ya : Math.max(ya, yc)
    if (low > 0.13 && b.move > 0.3 && !slope) { // a foot on its way: over the edge of the next step in time
      const e = m.elements, r = clamp(b.speed * 0.09, -0.3, 0.34), z = F.world.ground(_t.x + e[8] * r, _t.z + e[10] * r, y0 + 0.55, 1.1, _g); if (z && z.normal.y > 0.55) y = Math.max(y, z.y - y0)
    }
    if (Math.abs(y) > MOST) y = 0
    F.a[i] = ya ?? -9; F.c[i] = yc ?? -9; F.y[i] += (y - F.y[i]) * k
    if (!slope) _n.set(0, 1, 0)
    _n.applyQuaternion(_q); F.n[i].lerp(_n, jump ? 1 : 1 - Math.exp(-14 * dt)).normalize()
  }
  const w = F.on, drop = Math.min(0, F.y[0], F.y[1]); F.drop += (drop - F.drop) * (jump ? 1 : 1 - Math.exp(-14 * dt))
  if (Math.abs(F.y[0]) + Math.abs(F.y[1]) + Math.abs(F.drop) < 0.004 && F.n[0].y > 0.9995 && F.n[1].y > 0.9995) return
  const at = LEGS.map((l) => [p[l[2] * 3], p[l[2] * 3 + 1], p[l[2] * 3 + 2]]), toe = LEGS.map((l) => p[l[3] * 3 + 1]), d = F.drop * w / s
  for (let i = 1; i < p.length; i += 3) p[i] += d
  LEGS.forEach(([u, l, f, t], i) => {
    // whatever the easing says, neither heel nor ball goes into a step
    const heel = F.a[i] - (at[i][1] - rig.m.at[f * 3 + 1]) * s - F.y[i], ball = F.c[i] - (toe[i] - rig.m.at[t * 3 + 1]) * s - F.y[i], up = F.n[i].y > 0.995 ? clamp(Math.max(heel, ball), 0, 0.25) : 0
    rig._reach(u, l, f, at[i][0], at[i][1] + (F.y[i] + up) * w / s, at[i][2], 1)
    const flat = w * clamp(1 - (at[i][1] * s - 0.12) / 0.16, 0, 1)
    if (flat < 0.02 || F.n[i].y > 0.9995) return
    _o.setFromUnitVectors(_up, F.n[i]).slerp(_q.identity(), 1 - flat)
    const e = f * 3, x = p[t * 3] - p[e], y = p[t * 3 + 1] - p[e + 1], z = p[t * 3 + 2] - p[e + 2]
    _p.set(x, y, z).applyQuaternion(_o); p[t * 3] = p[e] + _p.x; p[t * 3 + 1] = p[e + 1] + _p.y; p[t * 3 + 2] = p[e + 2] + _p.z
    for (const j of [f, t]) { _q.fromArray(q, j * 4).premultiply(_o); q[j * 4] = _q.x; q[j * 4 + 1] = _q.y; q[j * 4 + 2] = _q.z; q[j * 4 + 3] = _q.w }
  })
}

// a: an actor near enough to see the feet, or null to let go
export function plant(a, world) {
  const vis = a.vis, rig = vis?.skin?.on && vis.skin.rig
  if (!rig) return
  const F = (rig._ground_ ??= wrap(rig, vis))
  F.world = world
}
export const lift = (a) => { const F = a.vis?.skin?.rig?._ground_; if (F) F.world = null }
