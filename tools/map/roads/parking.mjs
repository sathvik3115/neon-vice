// Kerb-side parking bays: along the kerb of wide streets, half on the pavement in narrow ones, angled where there is room.
import { length, dist } from './graph.mjs'
import { tangent } from './lanes.mjs'

const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const at = (pts, s) => { let acc = 0; for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); if (acc + d >= s || i === pts.length - 1) { const t = d ? Math.min(1, (s - acc) / d) : 0; return [0, 1, 2].map(k => pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * t) } acc += d } }

export function parking(R, W) {
  const out = []
  let refused = 0
  for (const e of R.E) {
    if (e.one || e.lim > 16.5 || e.len < 40 || e.w < 9) continue
    if (e.lanes.every(id => R.lanes[id].dead)) continue
    const L = length(e.pts), half = e.w / 2, angled = e.w >= 23.5, kerb = e.park === 1
    if (e.w > 11.5 && !kerb) continue
    for (const side of [1, -1]) {
      const step = angled ? 4.4 : 7.6
      let s = 9 + hash(e.id, side + 7) * 6
      for (let k = 0; s < L - 9; k++, s += step * (angled ? 1 : 0.94 + hash(e.id * 31 + k, side) * 0.3)) {
        // narrow streets keep long free stretches so two cars can always pass
        if (!kerb && hash(e.id * 17 + (k >> 1), side * 3 + 1) > 0.3) continue
        if (!kerb && side < 0 && hash(e.id * 17 + (k >> 1), 4) <= 0.3) continue
        const p = at(e.pts, s), t = tangent(e.pts, s), rx = -t[1] * side, rz = t[0] * side // towards this kerb
        const off = angled ? half - 2.6 : kerb ? half - 1.5 : half - 0.3
        const x = p[0] + rx * off, z = p[2] + rz * off
        // parked with the traffic of that side; angled bays are entered nose first
        const fx = t[0] * side, fz = t[1] * side, a = angled ? 0.9 : 0
        const dx = fx * Math.cos(a) + rx * Math.sin(a), dz = fz * Math.cos(a) + rz * Math.sin(a)
        const c = W.ground(x, z, p[1] + 1.6, 3)
        let ok = !!c && c.y > 0.2
        if (ok) for (const [f, r] of [[2, 0.95], [2, -0.95], [-2, 0.95], [-2, -0.95]]) { const g = W.ground(x + dx * f - dz * r, z + dz * f + dx * r, c.y + 1, 2); if (!g || Math.abs(g.y - c.y) > 0.45) ok = false }
        if (ok) for (const f of [-1.9, 0, 1.9]) if (W.push(x + dx * f, c.y + 1.5, z + dz * f, 1.15) > 0.03) ok = false
        if (!ok) { refused++; continue }
        out.push([x, c.y, z, Math.atan2(dx, dz), angled ? 2 : kerb ? 1 : 0])
      }
    }
  }
  console.log('parking bays', out.length, 'by kind', [0, 1, 2].map(k => out.filter(p => p[4] === k).length).join('/'), 'refused', refused)
  return out
}
