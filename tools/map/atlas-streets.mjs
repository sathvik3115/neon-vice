// Joins the edges of the road graph into streets: at every junction the two arms that run straightest on belong together.
import fs from 'node:fs'
import { Roads } from '../../src/world/Roads.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export function edgeLine(R, e) {
  // the middle of all lanes, measured along the first one
  const L = e.lanes.map((i) => R.lanes[i]), n = Math.max(2, Math.ceil(L[0].length / 6)), out = []
  for (let i = 0; i <= n; i++) {
    let x = 0, z = 0, y = 0, lo = null, hi = null
    const at = (l) => R.pointAt(l, l.length * (l.dir > 0 ? i / n : 1 - i / n), {})
    const f = L.filter((l) => l.dir > 0), b = L.filter((l) => l.dir < 0)
    const mean = (S) => { const p = S.map(at); return [p.reduce((s, q) => s + q.x, 0) / p.length, p.reduce((s, q) => s + q.z, 0) / p.length, p.reduce((s, q) => s + q.y, 0) / p.length] }
    if (f.length && b.length) { lo = mean(f); hi = mean(b); x = (lo[0] + hi[0]) / 2; z = (lo[1] + hi[1]) / 2; y = (lo[2] + hi[2]) / 2 } else { [x, z, y] = mean(L) }
    out.push([x, z, y])
  }
  return out
}

export function streets(file = new URL('../../public/world/roads.json', import.meta.url)) {
  const R = new Roads(JSON.parse(fs.readFileSync(file)))
  const lines = R.edges.map((e) => (e.lanes.length ? edgeLine(R, e) : null))
  // partner[edge][end] = [edge, end]
  const partner = R.edges.map(() => [null, null])
  for (const j of R.junctions) {
    const arms = []
    R.edges.forEach((e, i) => { if (!lines[i]) return; for (const end of [0, 1]) if ((end ? e.b : e.a) === j.id) { const p = lines[i], a = end ? p[p.length - 1] : p[0], q = end ? p[Math.max(0, p.length - 4)] : p[Math.min(p.length - 1, 3)]; arms.push({ i, end, yaw: Math.atan2(q[0] - a[0], q[1] - a[1]), w: e.width }) } })
    const pairs = []
    for (let a = 0; a < arms.length; a++) for (let b = a + 1; b < arms.length; b++) { if (arms[a].i === arms[b].i) continue; const bend = Math.abs(wrap(arms[a].yaw - arms[b].yaw + Math.PI)); pairs.push([bend + Math.abs(arms[a].w - arms[b].w) * 0.03, bend, arms[a], arms[b]]) }
    pairs.sort((p, q) => p[0] - q[0])
    const used = new Set()
    for (const [, bend, a, b] of pairs) { if (used.has(a) || used.has(b) || bend > (arms.length === 2 ? 2.2 : 0.75)) continue; used.add(a); used.add(b); partner[a.i][a.end] = [b.i, b.end]; partner[b.i][b.end] = [a.i, a.end] }
  }
  const seen = new Set(), out = []
  for (let s = 0; s < R.edges.length; s++) {
    if (seen.has(s) || !lines[s]) continue
    // walk back to one end, then forward
    let i = s, end = 0, guard = 0
    while (partner[i][end] && guard++ < 400) { const [n, ne] = partner[i][end]; if (n === s) break; i = n; end = 1 - ne }
    const chain = [], start = i
    end = 1 - end
    for (guard = 0; guard < 400; guard++) { seen.add(i); chain.push([i, end === 1]); const p = partner[i][end]; if (!p || p[0] === start || seen.has(p[0])) break; i = p[0]; end = 1 - p[1] }
    const pts = [], parts = []
    for (const [e, fwd] of chain) { const l = fwd ? lines[e] : [...lines[e]].reverse(); parts.push({ e, from: pts.length, to: pts.length + l.length - 1 }); pts.push(...l) }
    let len = 0
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])
    out.push({ id: out.length, edges: chain.map((c) => c[0]), parts, pts, len, w: Math.max(...chain.map((c) => R.edges[c[0]].width)), lim: Math.max(...chain.map((c) => R.edges[c[0]].limit)) })
  }
  return { R, lines, list: out }
}
