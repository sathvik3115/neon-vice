// Finds the billboards and the palm trunks in the cached map geometry and writes public/world/boards.json:
// boards: [x, y, z, yaw, width, height] middle of the face that carries the picture, yaw = the way it looks
// posts, screens: [x, y, z, yaw] of new boards beside main roads and of digital screens at busy crossings
// pools: [x, y, z] of road where rain water collects
// palms: [x, foot, z, height of the lights, radius below, lean x, lean z, radius above] in world metres. usage: node tools/map/boards.mjs   (needs tools/map/.cache)
import fs from 'node:fs'
import sharp from 'sharp'
import { Roads } from '../../src/world/Roads.js'

const C = new URL('./.cache/', import.meta.url).pathname
const OUT = new URL('../../public/world/', import.meta.url).pathname
const prims = JSON.parse(fs.readFileSync(C + 'prims.json'))
const texinfo = JSON.parse(fs.readFileSync(C + 'texinfo.json'))
const manifest = JSON.parse(fs.readFileSync(OUT + 'manifest.json'))
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => {
  const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT)
  fs.readSync(fd, b, 0, b.length, off)
  return new T(b.buffer, b.byteOffset, n)
}

// same frame as build.mjs: centre of the land bounds, sea level at zero
const tex = new Map(texinfo.map(t => [t.sha, t]))
const land = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }
let seaY = 0, seaW = 0
for (const p of prims) {
  const t = tex.get(p.tex)
  if (!t || (p.min[2] + p.max[2]) / 2 > 2100) continue
  if (/WATERCLEAR/i.test(t.names.join('|'))) {
    const w = (p.max[0] - p.min[0]) * (p.max[2] - p.min[2])
    seaY += ((p.min[1] + p.max[1]) / 2) * w; seaW += w
    continue
  }
  if (t.lowA > 0.97) continue
  for (let k = 0; k < 3; k++) { land.min[k] = Math.min(land.min[k], p.min[k]); land.max[k] = Math.max(land.max[k], p.max[k]) }
}
seaY /= seaW
const OFF = [-Math.round((land.min[0] + land.max[0]) / 20) * 10, -seaY, -Math.round((land.min[2] + land.max[2]) / 20) * 10]
for (let k = 0; k < 3; k++) if (Math.abs(land.min[k] + OFF[k] - manifest.bounds.min[k]) > 0.11) throw new Error('world frame does not match manifest.json')

// connected pieces of all geometry using a texture whose first name matches
function pieces(re, points = false) {
  const out = []
  for (const p of prims) {
    if (!re.test(tex.get(p.tex)?.names[0] || '') || (p.min[2] + p.max[2]) / 2 > 2100) continue
    const pos = rd(p.pos, p.vcount * 3, Float32Array), ind = rd(p.idx, p.icount, Uint32Array)
    const ids = new Map(), rep = new Int32Array(p.vcount), par = []
    const find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i }
    for (let i = 0; i < p.vcount; i++) {
      const k = `${Math.round(pos[i * 3] * 50)},${Math.round(pos[i * 3 + 1] * 50)},${Math.round(pos[i * 3 + 2] * 50)}`
      let q = ids.get(k)
      if (q === undefined) { q = par.length; par.push(q); ids.set(k, q) }
      rep[i] = q
    }
    for (let i = 0; i < ind.length; i += 3) {
      const a = find(rep[ind[i]])
      par[find(rep[ind[i + 1]])] = a
      par[find(rep[ind[i + 2]])] = a
    }
    const by = new Map()
    for (let i = 0; i < ind.length; i++) {
      const v = ind[i], r = find(rep[v])
      let c = by.get(r)
      if (!c) by.set(r, c = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], tris: 0, at: [] })
      c.tris += 1 / 3
      for (let a = 0; a < 3; a++) { const w = pos[v * 3 + a] + OFF[a]; c.min[a] = Math.min(c.min[a], w); c.max[a] = Math.max(c.max[a], w) }
    }
    if (points) for (let i = 0; i < p.vcount; i++) by.get(find(rep[i]))?.at.push([0, 1, 2].map(a => pos[i * 3 + a] + OFF[a]))
    for (const c of by.values()) {
      c.tris = Math.round(c.tris)
      c.size = c.max.map((v, a) => v - c.min[a])
      c.w = Math.max(c.size[0], c.size[2]); c.h = c.size[1]
      out.push(c)
    }
  }
  return out
}

const near = (v, a, b) => v >= a && v <= b
// single upright quads with their middle, size and the way they face
function quads(test, h0, h1, w0) {
  const out = []
  for (const p of prims) {
    if (p.icount > 60000 || !test(p) || (p.min[2] + p.max[2]) / 2 > 2100) continue
    const pos = rd(p.pos, p.vcount * 3, Float32Array), ind = rd(p.idx, p.icount, Uint32Array), at = (i) => [0, 1, 2].map(a => pos[ind[i] * 3 + a] + OFF[a])
    for (let i = 0; i + 5 < ind.length; i += 3) {
      const l = [0, 1, 2, 3, 4, 5].map(k => at(i + k)), min = [0, 1, 2].map(a => Math.min(...l.map(v => v[a]))), max = [0, 1, 2].map(a => Math.max(...l.map(v => v[a])))
      const h = max[1] - min[1], w = Math.hypot(max[0] - min[0], max[2] - min[2])
      if (!near(h, h0, h1) || w < w0 || w > 30) continue
      const u = l[1].map((v, a) => v - l[0][a]), v = l[2].map((q, a) => q - l[0][a])
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = Math.hypot(...n)
      if (!(s > 1) || Math.abs(n[1] / s) > 0.35) continue
      // both triangles have to lie in one plane
      if (l.some(q => Math.abs(q.reduce((a, c, k) => a + (c - l[0][k]) * n[k] / s, 0)) > 0.1)) continue
      out.push({ x: (min[0] + max[0]) / 2, y: (min[1] + max[1]) / 2, z: (min[2] + max[2]) / 2, w, h, yaw: Math.atan2(n[0], n[2]), art: tex.get(p.tex)?.names[0] || '' })
    }
  }
  return out
}
const backs = quads(p => tex.get(p.tex)?.names[0] === 'BBOARDBACK', 5.2, 7, 10)
const wide = quads(p => backs.some(b => b.x > p.min[0] + OFF[0] - 3 && b.x < p.max[0] + OFF[0] + 3 && b.z > p.min[2] + OFF[2] - 3 && b.z < p.max[2] + OFF[2] + 3), 5, 7, 10)
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100
const boards = []
for (const b of backs) {
  // the picture hangs a hand's breadth in front of the back plate; the frame behind it does not count
  const c = wide.map(q => [q, Math.sin(q.yaw) * (q.x - b.x) + Math.cos(q.yaw) * (q.z - b.z)]).filter(([q, d]) => q.art !== 'BBOARDBACK' && Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < 1.5 && Math.cos(q.yaw - b.yaw) < -0.8 && d > 0.1 && d < 1)
  const yaw = Math.atan2(-Math.sin(b.yaw), -Math.cos(b.yaw)), d = (c.length ? Math.max(...c.map(q => q[1])) : 0.3) + 0.07
  if (boards.some(o => Math.hypot(o[0] - b.x, o[2] - b.z) < 4 && Math.cos(o[3] - yaw) > 0.8)) continue
  boards.push([r2(b.x + Math.sin(yaw) * d), r2(b.y), r2(b.z + Math.cos(yaw) * d), r2(yaw), r1(b.w), r1(b.h)])
}
for (const b of quads(p => tex.get(p.tex)?.names[0] === 'SUNSHINEBILLBOARD', 5, 7, 10)) boards.push([r2(b.x + Math.sin(b.yaw) * 0.07), r2(b.y), r2(b.z + Math.cos(b.yaw) * 0.07), r2(b.yaw), r1(b.w), r1(b.h)])
// a trunk: foot, thickness and how far it leans at the height the lights reach
const palms = pieces(/^TWALLVEGETACIJA$/, true).filter(c => c.h > 5 && c.w < 3.4).map(c => {
  const reach = Math.min(c.h * 0.62, 9), ring = (y) => { const near = Math.min(...c.at.map(v => Math.abs(v[1] - y))), l = c.at.filter(v => Math.abs(v[1] - y) < near + 0.4), m = [0, 1, 2].map(a => l.reduce((n, v) => n + v[a], 0) / l.length); return [...m, Math.max(...l.map(v => Math.hypot(v[0] - m[0], v[2] - m[2])))] }
  const lo = ring(c.min[1]), hi = ring(c.min[1] + reach), k = hi[1] - lo[1] > 1 ? reach / (hi[1] - lo[1]) : 0
  return [r1(lo[0]), r1(c.min[1]), r1(lo[2]), r1(reach), r2(lo[3]), r1((hi[0] - lo[0]) * k), r1((hi[2] - lo[2]) * k), r2(hi[3])]
}).sort((a, b) => a[2] - b[2])

// new places, worked out from the navigation grid and the roads: boards on posts beside the main roads, screens at busy crossings
const N = manifest.nav, px = await sharp(OUT + N.file).removeAlpha().raw().toBuffer()
const at = (x, z) => Math.floor((z - N.z0) / N.res) * N.w + Math.floor((x - N.x0) / N.res)
const surf = (x, z) => { const v = px[at(x, z) * 3]; return v === 255 ? 255 : v & 0x3f }, wall = (x, z) => { const v = px[at(x, z) * 3]; return v !== 255 && (v & 0x40) !== 0 }
const height = (x, z) => { const i = at(x, z) * 3; return ((px[i + 1] << 8) | px[i + 2]) / N.yScale - N.yBias }
const roads = new Roads(JSON.parse(fs.readFileSync(OUT + 'roads.json')))
const free = (x, z, rad, kinds) => { const y = height(x, z); for (let a = -rad; a <= rad; a += 2) for (let b = -rad; b <= rad; b += 2) if (!kinds.includes(surf(x + a, z + b)) || wall(x + a, z + b) || Math.abs(height(x + a, z + b) - y) > 0.5) return false; return true }
const clear = (x0, z0, x1, z1, y) => { const l = Math.hypot(x1 - x0, z1 - z0); for (let d = 3; d < l - 3; d += 2) { const x = x0 + (x1 - x0) * d / l, z = z0 + (z1 - z0) * d / l; if (wall(x, z) || height(x, z) > y + 2.2) return false } return true }
const posts = []
const ways = []
for (const l of roads.lanes) if (!l.turn && !l.dead && l.limit >= 12) for (let s = 60; s < l.length; s += 12) ways.push([l, s])
for (const reach of [420, 300]) for (const [l, s] of ways) {
  const p = roads.pointAt(l, s, {}), q = roads.pointAt(l, s - 55, {})
  for (const side of [1, -1]) for (const off of [11, 14, 17]) {
    const x = p.x - Math.cos(p.yaw) * off * side, z = p.z + Math.sin(p.yaw) * off * side
    if (posts.length >= 14 || posts.some(o => Math.hypot(o[0] - x, o[2] - z) < reach) || boards.some(o => Math.hypot(o[0] - x, o[2] - z) < 170)) continue
    if (!free(x, z, 6, [0, 2, 3, 5]) || Math.abs(height(x, z) - p.y) > 1.6 || palms.some(o => Math.hypot(o[0] - x, o[2] - z) < 8) || !clear(q.x, q.z, x, z, p.y)) continue
    posts.push([r1(x), r1(height(x, z)), r1(z), r2(Math.atan2(q.x - x, q.z - z))])
  }
}
const screens = []
for (const j of roads.junctions.filter(j => j.lit).map(j => [j, j.approaches.length * 2 + j.approaches.reduce((n, a) => n + a.width / 7, 0)]).sort((a, b) => b[1] - a[1]).map(a => a[0])) {
  if (screens.length >= 12 || screens.some(o => Math.hypot(o[0] - j.x, o[2] - j.z) < 190)) continue
  let best = null, bs = 1e9
  for (let a = -28; a <= 28; a += 2) for (let b = -28; b <= 28; b += 2) {
    const x = j.x + a, z = j.z + b, d = Math.hypot(a, b)
    if (d < 9 || !free(x, z, 2, [0, 2, 3]) || Math.abs(height(x, z) - j.y) > 0.8 || !clear(j.x, j.z, x, z, j.y)) continue
    const c = d + (surf(x, z) === 3 ? 4 : 0)
    if (c < bs) { bs = c; best = [r1(x), r1(height(x, z)), r1(z), r2(Math.atan2(j.x - x, j.z - z)), j.id] }
  }
  if (best) screens.push(best)
}
// where rain water collects: road that lies lower than the road around it, or hardly above the sea
const low = []
for (const l of roads.lanes) if (!l.turn && !l.dead) for (let s = 14; s < l.length - 14; s += 6) {
  const p = roads.pointAt(l, s, {}), h = height(p.x, p.z)
  if (Math.abs(h - p.y) > 0.4 || p.y > 9) continue
  let n = 0, sum = 0, wide = 0
  for (let a = -44; a <= 44; a += 4) for (let b = -44; b <= 44; b += 4) { const x = p.x + a, z = p.z + b; if (surf(x, z) === 1 && Math.abs(height(x, z) - p.y) < 4) { n++; sum += height(x, z); if (Math.hypot(a, b) < 26) wide++ } }
  if (n) low.push([sum / n - p.y + (p.y < 3.75 ? 0.35 : 0) + Math.min(0.2, wide / 300), p])
}
low.sort((a, b) => b[0] - a[0])
const pools = []
for (const [score, p] of low) if (score > 0.3 && pools.length < 40 && !pools.some(o => Math.hypot(o[0] - p.x, o[2] - p.z) < 130)) pools.push([r1(p.x), r2(p.y), r1(p.z)])
fs.writeFileSync(OUT + 'boards.json', JSON.stringify({ v: manifest.v, boards, posts, screens, palms, pools }))
console.log('pools', pools.length, pools.map(p => p.join(' ')).join(' | '))
console.log('boards', boards.length, 'posts', posts.length, 'screens', screens.length, 'palms', palms.length)
console.log(posts.map(p => p.join(' ')).join(' | ')); console.log(screens.map(p => p.join(' ')).join(' | '))
