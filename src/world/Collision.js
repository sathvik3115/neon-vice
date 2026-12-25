import * as THREE from 'three'

const _seg = new THREE.Line3()
const _box = new THREE.Box3()
const _tp = new THREE.Vector3()
const _cp = new THREE.Vector3()
const _d = new THREE.Vector3()
const _start0 = new THREE.Vector3()
const _n = new THREE.Vector3()
const _sphere = new THREE.Sphere()

// Pushes a vertical capsule (feet at pos) out of the world. Returns the shared result:
// { dx, dy, dz, grounded, hit, nx, ny, nz } where n is the averaged push direction.
const _res = { dx: 0, dy: 0, dz: 0, grounded: false, hit: false, nx: 0, ny: 1, nz: 0 }
export function resolveCapsule(world, pos, radius, height) {
  _seg.start.set(pos.x, pos.y + radius, pos.z)
  _seg.end.set(pos.x, pos.y + Math.max(height - radius, radius + 0.01), pos.z)
  _start0.copy(_seg.start)
  _box.makeEmpty()
  _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end)
  _box.min.addScalar(-radius); _box.max.addScalar(radius)
  let hit = false, maxUp = 0
  world.forEachCollider(_box, (c) => {
    c.bvh.shapecast({
      intersectsBounds: (b) => b.intersectsBox(_box),
      intersectsTriangle: (tri) => {
        const dist = tri.closestPointToSegment(_seg, _tp, _cp)
        if (dist >= radius) return
        const depth = radius - dist
        if (dist > 1e-5) _d.subVectors(_cp, _tp).multiplyScalar(1 / dist)
        else { tri.getNormal(_d); if (_d.y < 0) _d.negate() }
        _seg.start.addScaledVector(_d, depth)
        _seg.end.addScaledVector(_d, depth)
        if (_d.y > maxUp) maxUp = _d.y
        hit = true
      },
    })
  })
  _res.dx = _seg.start.x - _start0.x
  _res.dy = _seg.start.y - _start0.y
  _res.dz = _seg.start.z - _start0.z
  _res.hit = hit
  _res.grounded = hit && maxUp > 0.62
  const l = Math.hypot(_res.dx, _res.dy, _res.dz)
  if (l > 1e-6) { _res.nx = _res.dx / l; _res.ny = _res.dy / l; _res.nz = _res.dz / l } else { _res.nx = 0; _res.ny = 1; _res.nz = 0 }
  return _res
}

// Pushes a sphere out of the world; returns { dx, dy, dz, hit, depth }.
const _sres = { dx: 0, dy: 0, dz: 0, hit: false }
export function resolveSphere(world, center, radius) {
  _sphere.center.copy(center)
  _sphere.radius = radius
  _box.min.copy(center).addScalar(-radius)
  _box.max.copy(center).addScalar(radius)
  let hit = false
  world.forEachCollider(_box, (c) => {
    c.bvh.shapecast({
      intersectsBounds: (b) => b.intersectsSphere(_sphere),
      intersectsTriangle: (tri) => {
        tri.closestPointToPoint(_sphere.center, _tp)
        _d.subVectors(_sphere.center, _tp)
        const dist = _d.length()
        if (dist >= radius) return
        if (dist > 1e-5) _d.multiplyScalar(1 / dist)
        else { tri.getNormal(_d) }
        _sphere.center.addScaledVector(_d, radius - dist)
        hit = true
      },
    })
  })
  _sres.dx = _sphere.center.x - center.x
  _sres.dy = _sphere.center.y - center.y
  _sres.dz = _sphere.center.z - center.z
  _sres.hit = hit
  return _sres
}

// line of sight between two points
const _dir = new THREE.Vector3()
const _hit = {}
export function lineOfSight(world, a, b) {
  _dir.subVectors(b, a)
  const len = _dir.length()
  if (len < 1e-4) return true
  _dir.multiplyScalar(1 / len)
  return !world.raycast(a, _dir, len - 0.05, _hit)
}
export { _n }
