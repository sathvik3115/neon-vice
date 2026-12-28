import * as THREE from 'three'
import { girth } from '../../physics/people.js'

// Vehicles as somebody on foot meets them: an outline with round corners, as wide as the bodywork (no mirrors), and a top one can
// stand on, read once from the model itself along its length.
const N = 40, RADIUS = 0.32, STEP = 0.42
const tops = new Map(), ray = new THREE.Raycaster(), _o = new THREE.Vector3(), _v = new THREE.Vector3(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion()
const DOWN = new THREE.Vector3(0, -1, 0)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const STAND = { car: 1, truck: 1, bus: 1 }

// height of the bodywork over its length, from the tail to the nose; null while the model is still on its way
function profile(v) {
  const known = tops.get(v.carId)
  if (known) return known
  const vis = v.vis, h = v.def.height, len = v.halfLen * 2
  if (!vis?.children.length || v.dmg?.any || vis.userData.waits) return null
  vis.updateMatrixWorld(true); _inv.copy(vis.matrixWorld).invert()
  const dir = _v.copy(DOWN).transformDirection(vis.matrixWorld).clone(), out = new Float32Array(N), x = v.def.bodyWidth * 0.22
  let good = 0
  for (let i = 0; i < N; i++) {
    ray.set(_o.set(x, h + 1.5, ((i + 0.5) / N - 0.5) * len).applyMatrix4(vis.matrixWorld), dir); ray.far = h + 1.5
    const hit = ray.intersectObject(vis, true).find((q) => q.object.visible)
    out[i] = hit ? clamp(_o.copy(hit.point).applyMatrix4(_inv).y, 0, h + 0.3) : 0
    if (hit) good++
  }
  if (good < N * 0.6) return null
  tops.set(v.carId, out)
  return out
}

export function topOf(v, z) {
  const P = profile(v)
  if (!P) return v.def.height
  const f = clamp((z / (v.halfLen * 2) + 0.5) * N - 0.5, 0, N - 1), i = Math.min(N - 2, Math.floor(f))
  return P[i] + (P[i + 1] - P[i]) * (f - i)
}

// distance to the outline (negative inside) and the way out, in the vehicle's own axes
const E = { d: 0, x: 0, z: 0 }
function edge(v, x, z) {
  const w = (v.kind === 'plane' ? girth(v) : v.def.bodyWidth || v.def.width) / 2, l = v.halfLen, tall = v.def.height > 2.3 || v.kind === 'bike'
  const r = Math.min(tall ? 0.22 : 0.62, w * 0.62), qx = Math.abs(x) - (w - r), qz = Math.abs(z) - (l - r), sx = x < 0 ? -1 : 1, sz = z < 0 ? -1 : 1
  if (qx > 0 && qz > 0) { const k = Math.hypot(qx, qz); E.d = k - r; E.x = qx / k * sx; E.z = qz / k * sz } else if (qx > qz) { E.d = qx - r; E.x = sx; E.z = 0 } else { E.d = qz - r; E.x = 0; E.z = sz }
  return E
}

// feet on the bodywork: on the bonnet, the boot or the roof
export function onTop(v, pos) {
  if (!STAND[v.kind || 'car'] || pos.y < v.pos.y + 0.3) return false
  _q.copy(v.quat).invert(); _o.subVectors(pos, v.pos).applyQuaternion(_q)
  return _o.y > topOf(v, _o.z) - STEP
}

// Somebody (feet at pos) too close to a vehicle steps out of it the short way. vel, if given, loses what runs into it.
export function pushOut(v, pos, vel, most = 0.25) {
  _q.copy(v.quat).invert(); _o.subVectors(pos, v.pos).applyQuaternion(_q)
  const e = edge(v, _o.x, _o.z), deep = RADIUS - e.d
  if (deep <= 0) return false
  if (onTop(v, pos)) return false
  _v.set(e.x, 0, e.z).applyQuaternion(v.quat).setY(0).normalize()
  const k = Math.min(deep, most)
  pos.x += _v.x * k; pos.z += _v.z * k
  if (vel) { const into = (vel.x - v.vel.x) * _v.x + (vel.z - v.vel.z) * _v.z; if (into < 0) { vel.x -= _v.x * into; vel.z -= _v.z * into } }
  return true
}

// the highest bodywork under a place, between two heights; null when there is none. For Body.extraGround
export function carFloor(list, x, z, top, bottom) {
  let best = null
  for (const v of list) {
    if (!STAND[v.kind || 'car'] || v.vis?.visible === false) continue
    const dx = x - v.pos.x, dz = z - v.pos.z, r = v.halfLen + 0.3
    if (dx * dx + dz * dz > r * r || v.pos.y > top || v.pos.y + v.def.height + 0.4 < bottom || v.rb.R[4] < 0.8) continue
    _q.copy(v.quat).invert(); _o.set(dx, 0, dz).applyQuaternion(_q)
    if (edge(v, _o.x, _o.z).d > 0.08) continue
    // the slope of the vehicle itself: its up axis leans a little
    const R = v.rb.R, y = v.pos.y + topOf(v, _o.z) * R[4] + _o.z * R[5]
    if (y <= top && y >= bottom && y > v.pos.y + 0.3 && (best === null || y > best)) best = y
  }
  return best
}
