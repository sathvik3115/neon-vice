// Finds the traffic light heads that stand in the city itself: plates of 1.2 x 0.44 m with three lamp hoods in a row.
import fs from 'node:fs'
import { eachBatch } from './world.mjs'

export function heads() {
  const names = JSON.parse(fs.readFileSync(new URL('../.cache/texnames.json', import.meta.url)))
  const T = []
  eachBatch((b) => {
    const nm = names[b.stripId]
    for (let i = 0; i < b.idx.length; i += 3) if (nm[b.layer[b.idx[i]]] === 'TAFFICLIGHTS') T.push([0, 1, 2].map(k => [0, 1, 2].map(a => b.pos[b.idx[i + k] * 3 + a])))
  })
  const plates = [], small = []
  for (const t of T) {
    const e = [[0, 1], [1, 2], [2, 0]].map(([i, j]) => [t[j][0] - t[i][0], t[j][1] - t[i][1], t[j][2] - t[i][2]]), len = e.map(v => Math.hypot(...v)), m = Math.max(...len)
    const nx = e[0][1] * e[1][2] - e[0][2] * e[1][1], ny = e[0][2] * e[1][0] - e[0][0] * e[1][2], nz = e[0][0] * e[1][1] - e[0][1] * e[1][0], area = Math.hypot(nx, ny, nz) / 2
    if (m > 1.15 && m < 1.45 && area > 0.2) { const c = e[len.indexOf(m)]; plates.push({ c: mean3(t), t, n: [nx, nz], u: c }) } else if (m < 0.45) small.push(mean3(t))
  }
  const out = []
  for (const p of plates) {
    const i = [0, 1, 2].map(a => (Math.min(...p.t.map(v => v[a])) + Math.max(...p.t.map(v => v[a]))) / 2)
    if (out.some(o => Math.hypot(o.x - i[0], o.z - i[2]) < 0.35 && Math.abs(o.y - i[1]) < 0.35)) continue
    const l = Math.hypot(...p.n) || 1
    let n = [p.n[0] / l, p.n[1] / l], s = 0
    for (const q of small) { const dx = q[0] - i[0], dz = q[2] - i[2]; if (Math.abs(q[1] - i[1]) < 0.3 && Math.hypot(dx, dz) < 0.8) s += Math.sign(dx * n[0] + dz * n[1]) * (Math.abs(dx * n[0] + dz * n[1]) < 0.3 ? 1 : 0) }
    if (s < 0) n = [-n[0], -n[1]]
    out.push({ x: i[0], y: i[1], z: i[2], n, tall: Math.max(...p.t.map(v => v[1])) - Math.min(...p.t.map(v => v[1])) > 0.8 ? 1 : 0, s })
  }
  return out
}
const mean3 = (t) => [0, 1, 2].map(a => (t[0][a] + t[1][a] + t[2][a]) / 3)

// hang every head on the approach whose drivers look at it; junctions without heads have no lights
export function assign(J, log) {
  const H = heads(), list = []
  for (const h of H) {
    let best = null
    for (const j of J) {
      if (Math.hypot(j.x - h.x, j.z - h.z) > 48 || Math.abs(j.y - h.y) > 14) continue
      j.ap.forEach((a, i) => {
        if (!a.in.length) return
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), face = -(fx * h.n[0] + fz * h.n[1])
        if (face < 0.7) return
        const along = (h.x - a.x) * fx + (h.z - a.z) * fz, side = Math.abs((h.x - a.x) * fz - (h.z - a.z) * fx)
        if (along < -8 || along > 48) return
        const cost = side + Math.abs(along - 12) * 0.35 + (1 - face) * 30
        if (side < 16 && (!best || cost < best.cost)) best = { cost, j, i }
      })
    }
    if (best) list.push({ j: best.j.id, a: best.i, h })
  }
  let was = 0, now = 0
  for (const j of J) {
    const n = new Set(list.filter(s => s.j === j.id).map(s => s.a)).size
    const crosses = j.ap.some(a => a.phase === 0 && a.in.length) && j.ap.some(a => a.phase === 1 && a.in.length)
    was += j.lit
    // 1: the city hangs lights here; 2: a big crossing without any, which gets masts from the game
    const lit = n >= 1 && j.ap.length >= 3 && crosses ? 1 : !n && j.lit && j.ap.filter(a => a.in.length).length >= 3 ? 2 : 0
    if (n && !lit) log('heads but no lights', j.id, n, Math.round(j.x), Math.round(j.z))
    j.lit = lit
    now += lit ? 1 : 0
  }
  console.log('signal heads', H.length, 'assigned', list.length, 'lit junctions', was, '->', now, 'approaches with a head', new Set(list.map(s => s.j + ':' + s.a)).size, 'of', J.filter(j => j.lit).reduce((n, j) => n + j.ap.filter(a => a.in.length).length, 0))
  return list.filter(s => J[s.j].lit === 1)
}
