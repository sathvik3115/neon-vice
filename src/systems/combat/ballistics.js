// Where a bullet goes: people limb by limb, people in cars, car bodies, the city, thin things it passes through.
import * as THREE from 'three'
import { rayCapsule, rayBox } from '../../game/Weapons.js'
import { missed } from '../../world/World.js'
import { SEAT } from '../../chars/Humanoid.js'

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _back = new THREE.Vector3()
const _ray = new THREE.Ray()
const ARMS = [['armL', 'foreL'], ['foreL', 'handL'], ['armR', 'foreR'], ['foreR', 'handR']]

export const newHit = () => ({ dist: 0, actor: null, zone: null, vehicle: null, world: false, normal: new THREE.Vector3(), surf: 0, collider: null })

function city(world, start, dir, range, out) {
  _ray.origin.copy(start); _ray.direction.copy(dir)
  let d = range, best = null, bc = null
  for (const c of world.colliders) {
    if (missed(_ray, d, c.box) || !_ray.intersectsBox(c.box)) continue
    const h = c.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, d)
    if (h && h.distance < d) { best = h; d = h.distance; bc = c }
  }
  if (!best) return false
  out.dist = d; out.collider = bc
  out.normal.copy(best.face.normal)
  if (out.normal.dot(dir) > 0) out.normal.negate()
  out.surf = bc.surf[bc.index[best.faceIndex * 3]]
  return true
}

function person(t, start, dir, r) {
  for (const c of t.vis.hitCapsules()) {
    const d = rayCapsule(start, dir, c.a, c.b, c.r, r.dist)
    if (d >= 0 && d < r.dist) take(r, t, c.name, d)
  }
  const s = t.vis.scale
  for (const [i, j] of ARMS) {
    t.vis.boneWorld(i, _b); t.vis.boneWorld(j, _c)
    const d = rayCapsule(start, dir, _b, _c, 0.062 * s, r.dist)
    if (d >= 0 && d < r.dist) take(r, t, 'arms', d)
  }
}
function take(r, t, zone, d) { r.dist = d; r.actor = t; r.zone = zone; r.world = false; r.vehicle = null; r.collider = null }

// skip: a vehicle the bullet starts from
export function trace(g, start, dir, range, shooter, r, skip = null) {
  r.actor = r.vehicle = r.zone = r.collider = null
  r.dist = range
  r.world = city(g.world, start, dir, range, r)
  for (const t of g.targets()) {
    if (t === shooter || !t.alive || t.vehicle || !t.vis.root.visible) continue
    _a.set(t.pos.x - start.x, t.pos.y + 1 - start.y, t.pos.z - start.z)
    const along = _a.dot(dir)
    if (!(along >= -1 && along <= r.dist + 1) || _a.lengthSq() - along * along > 2.6) continue
    person(t, start, dir, r)
  }
  for (const v of g.vehicles.list) {
    if (v === skip) continue
    _a.subVectors(v.pos, start)
    const along = _a.dot(dir)
    if (!(along >= -v.halfLen - 1 && along <= r.dist + v.halfLen + 1) || _a.lengthSq() - along * along > (v.halfLen + 2) ** 2) continue
    _b.set(0, v.def.height / 2, 0).applyQuaternion(v.quat).add(v.pos)
    const d = rayBox(start, dir, _b, v.quat, v.def.width / 2, v.def.height / 2, v.halfLen, r.dist)
    const open = v.kind === 'bike' || v.kind === 'boat' || v.kind === 'heli'
    let who = null, wd = r.dist
    if (d >= 0 || open) {
      // through a window: high enough on the body, and close to somebody's head and chest
      _c.copy(start).addScaledVector(dir, Math.max(0, d)).sub(v.pos)
      const high = _s.set(0, 1, 0).applyQuaternion(v.quat).dot(_c) > v.def.height * 0.55
      if (open || high) for (let i = 0; i < v.occupants.length; i++) {
        const o = v.occupants[i], q = v.def.seats[i]
        if (!o || !q || o === shooter || !o.alive) continue
        _b.set(q[0], q[1] + SEAT.hipHeight * 0.4, q[2]).applyQuaternion(v.quat).add(v.pos)
        _c.set(q[0], q[1] + 0.78, q[2]).applyQuaternion(v.quat).add(v.pos)
        const e = rayCapsule(start, dir, _b, _c, 0.27, wd)
        if (e >= 0 && e < wd) { wd = e; who = o }
      }
    }
    if (who) { take(r, who, 'torso', wd); r.through = v } else if (d >= 0 && d < r.dist) { r.dist = d; r.vehicle = v; r.actor = null; r.world = false; r.collider = null }
  }
  return r
}

// How thick is the thing hit at `at`? Only loose props and street furniture count: city walls are shells without a back.
export function thickness(r, at, dir, most) {
  const c = r.collider
  if (!r.world || !c || !(c.props || c.furniture || c.extra)) return Infinity
  _ray.origin.copy(at).addScaledVector(dir, most + 0.02)
  _ray.direction.copy(_back.copy(dir).negate())
  const h = c.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, most + 0.01)
  return h ? most + 0.02 - h.distance : 0
}

// line of sight that only the city, props and (optionally) vehicles block
const _sd = new THREE.Vector3(), _hit = {}
export function clear(g, ax, ay, az, bx, by, bz, cars = false, skipA = null, skipB = null) {
  _s.set(ax, ay, az); _sd.set(bx - ax, by - ay, bz - az)
  const l = _sd.length()
  if (!(l > 0.3)) return true
  _sd.multiplyScalar(1 / l)
  if (g.world.raycast(_s, _sd, l - 0.2, _hit)) return false
  return !cars || !carBetween(g, _s, _sd, l - 0.2, skipA, skipB)
}
export function carBetween(g, from, dir, len, skipA = null, skipB = null) {
  for (const v of g.vehicles.list) {
    if (v === skipA || v === skipB) continue
    _a.subVectors(v.pos, from)
    const along = _a.dot(dir)
    if (!(along >= -v.halfLen && along <= len + v.halfLen) || _a.lengthSq() - along * along > (v.halfLen + 1) ** 2) continue
    _b.set(0, v.def.height * 0.42, 0).applyQuaternion(v.quat).add(v.pos)
    const d = rayBox(from, dir, _b, v.quat, v.def.bodyWidth / 2, v.def.height * 0.42, v.halfLen, len)
    if (d >= 0) { v._rayD = d; return v }
  }
  return null
}
