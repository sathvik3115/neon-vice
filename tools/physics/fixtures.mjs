// Finds what stands loose from the ground in the baked city (lamp posts, signals, signs, poles, bollards, fences) and writes
// public/world/fixtures.json for src/systems/props/fixtures.js: node tools/physics/fixtures.mjs [-v]
// Each entry: [kind, x, y, z, half width x, half height, half depth z, wood, [[batch, first corner, corners, ...], ...]]
// (y = middle). Corner numbers are those of the tile file; the drawn and the solid city both keep that order.
import { writeFileSync } from 'fs'
import { manifest, lamps, tile, pieces } from './tiles.mjs'

export const KINDS = ['lamp', 'signal', 'sign', 'pole', 'stub', 'fence', 'rail']
const surfOf = (b, i) => manifest.strips[b.strip].surf[b.layer[i]]
const STREET = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 7: 1 }
const lights = new Map()
for (const [t, x, y, z] of lamps.lamps) { const k = Math.floor(x / 8) + ',' + Math.floor(z / 8); if (!lights.has(k)) lights.set(k, []); lights.get(k).push([t, x, y, z]) }
const lightNear = (x, y, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const l of lights.get((Math.floor(x / 8) + i) + ',' + (Math.floor(z / 8) + j)) || []) if (Math.hypot(l[1] - x, l[3] - z) < r && Math.abs(l[2] - y) < 4) return l; return null }

// ground under a point: highest level triangle of a street surface below it
function floor(ground, x, y, z) {
  let best = -1e9
  for (const g of ground.get(Math.floor(x / 4) + ',' + Math.floor(z / 4)) || []) {
    const [a, b, c] = g, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
    if (Math.abs(d) < 1e-9) continue
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
    if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue
    const h = u * a[1] + v * b[1] + (1 - u - v) * c[1]
    if (h < y + 0.7 && h > best) best = h
  }
  return best
}

// A post is often several pieces that only touch: foot, shaft, arm, lamp. Small ones whose boxes meet belong together, as
// long as the result is still something that could stand alone.
function join(all) {
  const small = all.filter(c => c.box[3] - c.box[0] < 9 && c.box[5] - c.box[2] < 9 && c.box[4] - c.box[1] < 16 && c.tris.length < 500), rest = all.filter(c => !small.includes(c)), E = 0.03
  small.sort((a, b) => a.box[0] - b.box[0])
  const up = small.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < small.length; i++) { const a = small[i].box; for (let j = i + 1; j < small.length && small[j].box[0] < a[3] + E; j++) { const b = small[j].box; if (b[1] < a[4] + E && a[1] < b[4] + E && b[2] < a[5] + E && a[2] < b[5] + E) up[find(i)] = find(j) } }
  const g = new Map()
  small.forEach((c, i) => { const k = find(i); if (!g.has(k)) g.set(k, []); g.get(k).push(c) })
  for (const l of g.values()) {
    const m = { box: [0, 1, 2].map(k => Math.min(...l.map(c => c.box[k]))).concat([3, 4, 5].map(k => Math.max(...l.map(c => c.box[k])))), tris: l.flatMap(c => c.tris), solid: l.reduce((s, c) => s + c.solid, 0) }
    if (l.length < 2 || l.length > 24 || m.box[3] - m.box[0] > 10 || m.box[5] - m.box[2] > 10 || m.tris.length > 700) rest.push(...l); else rest.push(m)
  }
  return rest
}

const out = { v: manifest.v, tiles: {} }, count = {}, skipped = {}
let total = 0
const skip = (why) => { skipped[why] = (skipped[why] || 0) + 1 }
// the ground of the whole city first: a post at the edge of one tile often stands on the pavement of the next
const ground = new Map()
for (const T of manifest.tiles) {
  const B = tile(T.k)
  for (const b of B) for (let t = 0; t < b.index.length; t += 3) {
    if (!STREET[surfOf(b, b.index[t])]) continue
    const p = [0, 1, 2].map(k => { const i = b.index[t + k] * 3; return [b.pos[i], b.pos[i + 1], b.pos[i + 2]] })
    const u = p[1].map((x, k) => x - p[0][k]), w = p[2].map((x, k) => x - p[0][k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    if (Math.abs(n[1]) < 0.8 * Math.hypot(...n)) continue
    const x0 = Math.min(...p.map(q => q[0])), x1 = Math.max(...p.map(q => q[0])), z0 = Math.min(...p.map(q => q[2])), z1 = Math.max(...p.map(q => q[2]))
    for (let i = Math.floor(x0 / 4); i <= Math.floor(x1 / 4); i++) for (let j = Math.floor(z0 / 4); j <= Math.floor(z1 / 4); j++) { const k = i + ',' + j; if (!ground.has(k)) ground.set(k, []); ground.get(k).push(p) }
  }
}
for (const T of manifest.tiles) {
  const B = tile(T.k), P = join(pieces(B))
  const list = []
  for (const c of P) {
    const [x0, y0, z0, x1, y1, z1] = c.box, wx = x1 - x0, wz = z1 - z0, w = Math.max(wx, wz), h = y1 - y0
    if (h < 0.45 || h > 15 || w > 45 || c.tris.length > 700 || !c.solid) continue
    let fx0 = 1e9, fx1 = -1e9, fz0 = 1e9, fz1 = -1e9
    // the spread straight across, for fences that do not follow the axes: least width over all directions
    const pts = []
    for (const [q, t] of c.tris) for (let k = 0; k < 3; k++) { const b = B[q], i = b.index[t + k] * 3; pts.push([b.pos[i], b.pos[i + 2]]); if (b.pos[i + 1] < y0 + Math.min(1.2, h * 0.4)) { fx0 = Math.min(fx0, b.pos[i]); fx1 = Math.max(fx1, b.pos[i]); fz0 = Math.min(fz0, b.pos[i + 2]); fz1 = Math.max(fz1, b.pos[i + 2]) } }
    const foot = Math.max(fx1 - fx0, fz1 - fz0)
    let thin = 1e9, long = 0, turn = 0
    for (let a = 0; a < 36; a++) { const s = Math.sin(a * Math.PI / 36), e = Math.cos(a * Math.PI / 36); let lo = 1e9, hi = -1e9, l2 = 1e9, h2 = -1e9; for (const [x, z] of pts) { const d = x * s - z * e, f = x * e + z * s; lo = Math.min(lo, d); hi = Math.max(hi, d); l2 = Math.min(l2, f); h2 = Math.max(h2, f) } if (hi - lo < thin) { thin = hi - lo; long = h2 - l2; turn = a } }
    const fx = (fx0 + fx1) / 2, fz = (fz0 + fz1) / 2
    let kind = null
    if (foot < 0.95 && h > 1.5 && w < 9 && h > foot * 1.8) {
      const l = h > 2.6 && lightNear(fx, y1 - 0.4, fz, Math.max(2, w))
      kind = l && l[0] !== 3 ? 'lamp' : h > 7.5 && w < 1.2 ? 'pole' : h > 4.4 && w > 0.9 ? 'signal' : h < 4.4 && w < 2.2 ? 'sign' : h >= 4.4 ? 'pole' : null
    // higher ones are shop fronts and garage doors
    } else if (thin < 0.4 && long > 0.8 && h < 2.3) kind = h < 0.85 ? 'rail' : 'fence'
    else if (w < 0.75 && h < 1.5 && h > foot * 1.1) kind = 'stub'
    if (!kind) continue
    // it has to stand on a street, a pavement or a lawn, where something can hit it
    const g = floor(ground, fx, y0 + Math.min(1.6, h * 0.4), fz)
    if (g < y0 - 0.45) { skip(g < -1e8 ? 'no street under it' : 'hangs above the street'); continue }
    // sunk in: what is above the ground counts
    if (y1 - g < 0.4) { skip('buried'); continue }
    if (kind === 'fence' || kind === 'rail') {
      // standing against a house it is part of the house: something solid close behind both or one side at its middle
      if (long > 40) { skip('too long'); continue }
    }
    // its corners: whole and only its own
    const own = B.map(() => new Set())
    for (const [q, t] of c.tris) for (let k = 0; k < 3; k++) own[q].add(B[q].index[t + k])
    const runs = []
    own.forEach((s, q) => { if (!s.size) return; const l = [...s].sort((a, b) => a - b), r = [q]; let a = l[0], n = 1; for (let i = 1; i <= l.length; i++) { if (l[i] === a + n) n++; else { r.push(a, n); a = l[i]; n = 1 } } runs.push(r) })
    const cols = own.flatMap((s, q) => [...s].map(i => manifest.strips[B[q].strip].avg[B[q].layer[i]])), m = [16, 8, 0].map(k => cols.reduce((s, v) => s + (v >> k & 255), 0) / cols.length)
    const wood = m[0] > m[2] * 1.35 && m[0] > m[1] * 1.08 && m[0] < 190 ? 1 : 0
    const r = (v) => Math.round(v * 100) / 100
    list.push([KINDS.indexOf(kind), r((x0 + x1) / 2), r((y0 + y1) / 2), r((z0 + z1) / 2), r(wx / 2), r(h / 2), r(wz / 2), wood, runs, r(g), kind === 'fence' || kind === 'rail' ? [turn * 5, r(long), r(thin)] : [r(fx), r(fz), r(foot)]])
    count[kind] = (count[kind] || 0) + 1; total++
  }
  if (list.length) out.tiles[T.k] = list
}
const text = JSON.stringify(out)
writeFileSync(new URL('../../public/world/fixtures.json', import.meta.url), text)
console.log(total, 'fixtures', JSON.stringify(count), 'left out', JSON.stringify(skipped), (text.length / 1024).toFixed(0) + ' kB')
if (process.argv.includes('-v')) for (const [i, k] of KINDS.entries()) { const l = Object.entries(out.tiles).flatMap(([t, a]) => a.filter(e => e[0] === i).map(e => [t, ...e.slice(1, 8), 'g' + e[9], JSON.stringify(e[10])])); console.log(k, l.filter((_, j) => j % Math.ceil(l.length / 6) === 0).map(e => e.join(' ')).join('\n     ')) }
