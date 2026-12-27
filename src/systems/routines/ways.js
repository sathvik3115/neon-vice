// From a door to the pavement when there is no straight line: a small search round planters, stairs and forecourts,
// a few steps per frame. Gives points from the door outwards; the last one lies on the walking grid.
import { Vector3 } from 'three'
import { G } from '../peds/grid.js'

const C = 0.6, N = 140, FAR = 40, MOST = 5500, _o = new Vector3(), _v = new Vector3(), _h = {}
const wall = (W, x, y, z, dx, dz, l) => { _o.set(x, y + 0.65, z); _v.set(dx / l, 0, dz / l); return W.raycast(_o, _v, l, _h) }

// a walk without a wall beside the shoulders or a gap in the floor
function clear(W, ax, ay, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz)
  if (l < 0.01) return true
  for (const o of [0.24, -0.24]) if (wall(W, ax - dz / l * o, ay, az + dx / l * o, dx, dz, l)) return false
  for (let q = 0, y = ay; ; q = Math.min(l, q + 0.5)) { const f = W.ground(ax + dx / l * q, az + dz / l * q, y + 0.9, 2, _h); if (!f || Math.abs(f.y - y) > 0.55) return false; y = f.y; if (q === l) return true }
}

// a car park or a drive may be crossed, a street not
const street = (c) => c === G.road || c === G.crossing

export function* search(W, grid, d) {
  const x0 = d.x + Math.sin(d.yaw) * 0.6, z0 = d.z + Math.cos(d.yaw) * 0.6, H = N >> 1, from = new Map(), floor = new Map(), q = [H * N + H]
  from.set(q[0], -1); floor.set(q[0], d.y)
  const X = (i) => x0 + (i % N - H) * C, Z = (i) => z0 + (Math.floor(i / N) - H) * C
  for (let n = 0; n < q.length && n < MOST; n++) {
    const i = q[n], x = X(i), z = Z(i), y = floor.get(i), c = grid.at(x, z)
    if (n && c && !grid.isRoad(c) && grid.roomy(x, z)) {
      const line = []; for (let k = i; k >= 0; k = from.get(k)) line.unshift(k)
      const out = []; let a = 0
      while (a < line.length - 1) { let b = line.length - 1; while (b > a + 1 && !clear(W, X(line[a]), floor.get(line[a]), Z(line[a]), X(line[b]), Z(line[b]))) { b--; yield } out.push([X(line[b]), Z(line[b])]); a = b }
      return out
    }
    for (const [u, w] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = i + u + w * N, bx = X(j), bz = Z(j)
      if (from.has(j) || Math.hypot(bx - x0, bz - z0) > FAR || street(grid.at(bx, bz))) continue
      const f = W.ground(bx, bz, y + 0.9, 2, _h), fy = f?.y
      if (!f || fy < 0.15 || Math.abs(fy - y) > 0.62 || wall(W, x, y, z, u, w, C)) continue
      from.set(j, i); floor.set(j, fy); q.push(j)
    }
    yield
  }
  return null
}
