// Drives a car-sized probe along every lane through the shipped collision geometry.
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { solidTriangles } from './world.mjs'

export function buildWorld() {
  const T = solidTriangles()
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(T.pos, 3))
  const idx = new Uint32Array(T.count * 3); for (let i = 0; i < idx.length; i++) idx[i] = i
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  const bvh = new MeshBVH(g, { maxLeafTris: 10 })
  const ray = new THREE.Ray(), sph = new THREE.Sphere(), tp = new THREE.Vector3()
  return {
    ground(x, z, y, drop) { ray.origin.set(x, y, z); ray.direction.set(0, -1, 0); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, drop); return h ? { y: h.point.y, surf: T.surf[g.index.array[h.faceIndex * 3] / 3 | 0] } : null },
    // deepest sideways push on a sphere, ignoring floors
    push(x, y, z, r) {
      sph.center.set(x, y, z); sph.radius = r
      let worst = 0
      bvh.shapecast({
        intersectsBounds: (b) => b.intersectsSphere(sph),
        intersectsTriangle: (t) => { t.closestPointToPoint(sph.center, tp); const d = tp.distanceTo(sph.center); if (d >= r) return; const h = Math.hypot(tp.x - x, tp.z - z); if (Math.abs(tp.y - y) > h * 1.2) return; worst = Math.max(worst, r - d) },
      })
      return worst
    },
  }
}

// lifts lane heights onto the real ground and reports what a car would hit
export function checkLanes(R, W, log) {
  let holes = 0, walls = 0, steep = 0
  const bad = new Map()
  // a pole or wall close to the kerb: move the lane towards the middle of the road by what is missing
  for (const l of R.lanes) for (let pass = 0; pass < 3; pass++) {
    const mv = new Float32Array(l.pts.length); let any = false
    for (let i = 1; i < l.pts.length - 1; i++) {
      const p = l.pts[i], a = l.pts[i - 1], b = l.pts[i + 1], d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, lx = (b[2] - a[2]) / d, lz = -(b[0] - a[0]) / d
      const g = W.ground(p[0], p[2], p[1] + 1.4, 3.4), y = (g ? g.y : p[1]) + 1.55
      if (W.push(p[0], y, p[2], 1.5) < 0.05) continue
      for (const o of [0.4, 0.8, 1.2, -0.4, -0.8]) if (W.push(p[0] + lx * o, y, p[2] + lz * o, 1.5) < 0.05) { mv[i] = o; any = true; break }
    }
    if (!any) break
    for (let i = 1; i < l.pts.length - 1; i++) {
      const o = (mv[i - 1] + 2 * mv[i] + mv[i + 1]) / 4 || 0, p = l.pts[i], a = l.pts[i - 1], b = l.pts[i + 1], d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
      if (o) l.mv = [p[0] + (b[2] - a[2]) / d * o, p[1], p[2] - (b[0] - a[0]) / d * o], l.pts[i] = l.mv
    }
  }
  for (const l of R.lanes) {
    for (let i = 0; i < l.pts.length; i++) {
      const p = l.pts[i]
      const g = W.ground(p[0], p[2], p[1] + 1.4, 3.4)
      if (!g) { holes++; l.hole = true; log('no ground', l.id, l.turn || '', p.map(v => v.toFixed(1)).join(' ')); continue }
      p[1] = g.y
    }
    let hit = 0, where = null, acc = 0
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1], b = l.pts[i], d = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(d / 1.5))
      if (d > 1 && Math.abs(b[1] - a[1]) / d > 0.35) { steep++; log('step', l.id, l.turn || '', d.toFixed(1), (b[1] - a[1]).toFixed(2), b.map(v => v.toFixed(0)).join(' ')) }
      for (let k = 0; k < n; k++) { const t = k / n, w = W.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 1.55, a[2] + (b[2] - a[2]) * t, 1.2); if (w > hit) { hit = w; where = a } }
      acc += d
    }
    if (hit > 0.1) { walls++; l.wall = hit; bad.set(l.id, 1); log('wall', l.id, l.turn || 'lane', hit.toFixed(2), 'j' + l.j, where.map(v => v.toFixed(0)).join(' ')) }
  }
  console.log('check: points without ground', holes, ', lanes touching walls', walls, ', steps', steep)
}
