// Compact file: positions in decimetres, delta coded along each lane. src/world/Roads.js reads it back.
import fs from 'node:fs'
import { thin } from './lanes.mjs'
export function save(R, file) {
  const q = (v) => Math.round(v * 10)
  const code = (pts, tol) => { const p = thin(pts, tol), o = []; let x = 0, y = 0, z = 0; for (const v of p) { const a = q(v[0]), b = q(v[1]), c = q(v[2]); o.push(a - x, b - y, c - z); x = a; y = b; z = c } return o }
  const f = (n) => +n.toFixed(1), kind = { S: 1, L: 2, R: 3, U: 4 }
  const out = {
    v: 1,
    // junction: [x, y, z, lit, dead, approaches [edge, end, x, y, z, yaw, width, phase, priority, lanes in, lanes out]]
    j: R.J.map(j => [f(j.x), f(j.y), f(j.z), j.lit, j.dead || 0, j.ap.map(a => [a.e, a.end, f(a.x), f(a.y), f(a.z), +a.yaw.toFixed(3), a.w, a.phase, a.pri, a.in, a.lanesOut])]),
    // edge: [junction a, junction b, width, one-way, parking, speed limit, length, lanes, approach at a, approach at b]
    e: R.E.map(e => [...e.j, e.w, e.one, e.park, e.lim, e.len, e.lanes, ...e.ap]),
    // lane: [edge, direction, index from the centre, lanes this way, dead, next, points]; turn: [-kind, junction, approach, lane before, dead, next, points]
    l: R.lanes.map(l => l.turn ? [-kind[l.turn], l.j, l.ap, l.prev, l.dead || 0, l.next, code(l.pts, 0.06)] : [l.e, l.dir, l.k, l.n, l.dead || 0, l.next, code(l.pts, 0.1)]),
    // crossing: [junction, approach, x, y, z, yaw, width]
    c: R.crossings.map(c => [c.j, c.ap, f(c.x), f(c.y), f(c.z), +c.yaw.toFixed(3), c.w]),
    // parking bay: x, y, z in decimetres, yaw in hundredths, kind (0 half on the pavement, 1 kerb, 2 angled)
    p: R.parking.flatMap(p => [q(p[0]), q(p[1]), q(p[2]), Math.round(p[3] * 100), p[4]]),
    // signal head of the city: junction, approach, x, y, z in centimetres (middle lamp), yaw it faces in hundredths
    s: R.signals.flatMap(({ j, a, h }) => [j, a, Math.round(h.x * 100), Math.round(h.y * 100), Math.round(h.z * 100), Math.round(Math.atan2(h.n[0], h.n[1]) * 100)]),
  }
  fs.writeFileSync(file, JSON.stringify(out))
  console.log('wrote', file, (fs.statSync(file).size / 1024).toFixed(0) + ' kB')
}
