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
// `base` lifts the bottom of the capsule off the feet, so that steps and kerbs pass underneath it.
const _res = { dx: 0, dy: 0, dz: 0, grounded: false, hit: false, nx: 0, ny: 1, nz: 0 }
export function resolveCapsule(world, pos, radius, height, base = 0) {
  _seg.start.set(pos.x, pos.y + base + radius, pos.z)
  _seg.end.set(pos.x, pos.y + Math.max(height - radius, base + radius + 0.01), pos.z)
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
        if (!(dist < radius)) return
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
        if (!(dist < radius)) return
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

// Is there room for an upright capsule with its feet at (x, y, z)? The bottom `base` metres are ignored.
const _seg2 = new THREE.Line3()
const _box2 = new THREE.Box3()
export function capsuleFree(world, x, y, z, radius, height, base = 0.3) {
  const r = radius - 0.03
  _seg2.start.set(x, y + base + r, z)
  _seg2.end.set(x, y + Math.max(height - r, base + r + 0.01), z)
  _box2.min.set(x - r, _seg2.start.y - r, z - r)
  _box2.max.set(x + r, _seg2.end.y + r, z + r)
  let blocked = false
  world.forEachCollider(_box2, (c) => {
    if (blocked) return
    c.bvh.shapecast({
      intersectsBounds: (b) => b.intersectsBox(_box2),
      intersectsTriangle: (tri) => { if (tri.closestPointToSegment(_seg2, _tp, _cp) < r) { blocked = true; return true } },
    })
  })
  return !blocked
}

// ---- swept sphere -----------------------------------------------------------
// Exact sweep against triangle faces, edges and corners. Nothing is allocated per call.
const _swBox = new THREE.Box3()
const _sw = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0, r: 0, t: 0, nx: 0, ny: 0, nz: 0 }

function sweepPoint(p) {
  const s = _sw
  const mx = s.ox - p.x, my = s.oy - p.y, mz = s.oz - p.z
  const b = mx * s.dx + my * s.dy + mz * s.dz, c = mx * mx + my * my + mz * mz - s.r * s.r
  if (b >= 0) return
  const disc = b * b - c
  if (disc < 0) return
  const t = Math.max(0, -b - Math.sqrt(disc))
  if (t >= s.t) return
  s.t = t
  const l = 1 / s.r
  s.nx = (mx + s.dx * t) * l; s.ny = (my + s.dy * t) * l; s.nz = (mz + s.dz * t) * l
}

function sweepEdge(a, b) {
  const s = _sw
  const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z
  const mx = s.ox - a.x, my = s.oy - a.y, mz = s.oz - a.z
  const ee = ex * ex + ey * ey + ez * ez
  if (ee < 1e-10) return
  const ed = ex * s.dx + ey * s.dy + ez * s.dz, em = ex * mx + ey * my + ez * mz
  const md = mx * s.dx + my * s.dy + mz * s.dz, mm = mx * mx + my * my + mz * mz
  const A = ee - ed * ed, B = ee * md - ed * em, C = ee * (mm - s.r * s.r) - em * em
  if (A < 1e-9 * ee || B >= 0) return
  const disc = B * B - A * C
  if (disc < 0) return
  const t = Math.max(0, (-B - Math.sqrt(disc)) / A)
  if (t >= s.t) return
  const u = (em + t * ed) / ee
  if (u < 0 || u > 1) return
  s.t = t
  const l = 1 / s.r
  s.nx = (mx + s.dx * t - ex * u) * l; s.ny = (my + s.dy * t - ey * u) * l; s.nz = (mz + s.dz * t - ez * u) * l
}

// sweep the sphere in _sw against one triangle; true when it is touched before _sw.t. (fx, fy, fz) gets the face normal.
const _face = { x: 0, y: 0, z: 0 }
function sweepTriangle(a, b, c) {
  const s = _sw
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const nl = Math.hypot(nx, ny, nz)
  if (nl < 1e-9) return false
  nx /= nl; ny /= nl; nz /= nl
  let h = (s.ox - a.x) * nx + (s.oy - a.y) * ny + (s.oz - a.z) * nz
  if (h < 0) { h = -h; nx = -nx; ny = -ny; nz = -nz }
  _face.x = nx; _face.y = ny; _face.z = nz
  const dn = s.dx * nx + s.dy * ny + s.dz * nz
  if (h > s.r && (dn >= -1e-7 || (h - s.r) / -dn >= s.t)) return false
  const before = s.t
  if (dn < -1e-7) {
    const t = Math.max(0, (h - s.r) / -dn)
    if (t < s.t) {
      const reach = Math.min(h, s.r)
      const qx = s.ox + s.dx * t - nx * reach - a.x, qy = s.oy + s.dy * t - ny * reach - a.y, qz = s.oz + s.dz * t - nz * reach - a.z
      const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz
      const qu = qx * ux + qy * uy + qz * uz, qv = qx * vx + qy * vy + qz * vz
      const den = 1 / (uu * vv - uv * uv)
      const w1 = (vv * qu - uv * qv) * den, w2 = (uu * qv - uv * qu) * den
      if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1) { s.t = t; s.nx = nx; s.ny = ny; s.nz = nz; return true }
    }
  }
  sweepEdge(a, b); sweepEdge(b, c); sweepEdge(c, a)
  sweepPoint(a); sweepPoint(b); sweepPoint(c)
  return s.t < before
}

function setSweep(ox, oy, oz, dx, dy, dz, r, max) {
  const s = _sw
  s.ox = ox; s.oy = oy; s.oz = oz; s.dx = dx; s.dy = dy; s.dz = dz; s.r = r; s.t = max
  _swBox.min.set(Math.min(ox, ox + dx * max) - r, Math.min(oy, oy + dy * max) - r, Math.min(oz, oz + dz * max) - r)
  _swBox.max.set(Math.max(ox, ox + dx * max) + r, Math.max(oy, oy + dy * max) + r, Math.max(oz, oz + dz * max) + r)
}

// slab test against a box grown by the sphere radius
function sweepHitsBox(b) {
  const s = _sw, r = s.r
  let t0 = 0, t1 = s.t
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? s.ox : k === 1 ? s.oy : s.oz, d = k === 0 ? s.dx : k === 1 ? s.dy : s.dz
    const lo = (k === 0 ? b.min.x : k === 1 ? b.min.y : b.min.z) - r, hi = (k === 0 ? b.max.x : k === 1 ? b.max.y : b.max.z) + r
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return false; continue }
    let a = (lo - o) / d, e = (hi - o) / d
    if (a > e) { const q = a; a = e; e = q }
    if (a > t0) t0 = a
    if (e < t1) t1 = e
    if (t0 > t1) return false
  }
  return true
}

// Moves a sphere from `origin` along unit `dir`; returns the free distance (maxDist when nothing is in the way).
// With `out`, the contact normal is written to out.nx, ny, nz.
const _sweepCb = { intersectsBounds: sweepHitsBox, intersectsTriangle: (tri) => { sweepTriangle(tri.a, tri.b, tri.c) } }
const _sweepWorld = (c) => { c.bvh.shapecast(_sweepCb) }
export function sphereCast(world, origin, dir, maxDist, radius, out = null) {
  setSweep(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, radius, maxDist)
  _sw.nx = _sw.ny = _sw.nz = 0
  world.forEachCollider(_swBox, _sweepWorld)
  if (out) { out.nx = _sw.nx; out.ny = _sw.ny; out.nz = _sw.nz }
  return _sw.t
}

// What a small sphere dropped at (x, z) from yTop down to yBottom comes to rest on.
// out: { hit, y, walk, nx, ny, nz (surface), cx, cy, cz (contact), surf, thin }. `walk` = flat enough to stand on;
// `thin` = only the upper edge of a steep face (a fence, a rail).
const FLAT = 0.62
const _g = { col: null, any: 0, walk: 0 }
const _gOut = { cur: null }
const _groundCb = {
  intersectsBounds: sweepHitsBox,
  intersectsTriangle: (tri, index) => {
    const s = _sw, o = _gOut.cur, max = s.t
    s.t = _g.any + 0.03 < max ? _g.any + 0.03 : max
    if (sweepTriangle(tri.a, tri.b, tri.c)) {
      const t = s.t
      const flat = _face.y > FLAT
      if (flat ? t < _g.walk : t < _g.any) {
        const wins = flat ? t <= _g.any + 0.03 : t < _g.walk - 0.03
        if (flat) _g.walk = t
        if (t < _g.any) _g.any = t
        if (wins) {
          o.hit = true; o.walk = flat
          o.cx = s.nx; o.cy = s.ny; o.cz = s.nz
          o.nx = _face.x; o.ny = _face.y; o.nz = _face.z
          o.y = s.oy - t - s.r
          // resting on the face itself: use the height of the face under the centre
          if (flat && Math.abs(s.nx - _face.x) + Math.abs(s.nz - _face.z) < 1e-4) o.y = s.oy - t - s.r / Math.max(0.3, _face.y)
          o.surf = _g.col.surf[_g.col.index[index * 3]]
        }
      }
    }
    s.t = max
  },
}
const _groundWorld = (c) => { _g.col = c; c.bvh.shapecast(_groundCb) }
export function groundProbe(world, x, yTop, z, radius, yBottom, out) {
  const max = yTop - yBottom
  out.hit = false; out.walk = false; out.thin = false; out.y = yBottom; out.nx = 0; out.ny = 1; out.nz = 0; out.cx = 0; out.cy = 1; out.cz = 0; out.surf = 0
  if (max <= 0) return out
  setSweep(x, yTop + radius, z, 0, -1, 0, radius, max)
  _g.any = _g.walk = max
  _gOut.cur = out
  world.forEachCollider(_swBox, _groundWorld)
  if (out.hit && !out.walk && out.cy > 0.8) out.thin = true
  return out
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
