// Places for side jobs and collectibles: walls that can burn, spots for hidden packages, ramps for unique jumps and a
// yard for the import garage. Writes public/world/activities.json and a picture. usage: node tools/map/activities.mjs
import fs from 'node:fs'
import sharp from 'sharp'
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { solidTriangles, raster, manifest } from './roads/world.mjs'
import { Roads } from '../../src/world/Roads.js'

const OUT = new URL('../../public/world/', import.meta.url).pathname
const PIC = new URL('../preview/out/jobs-places.jpg', import.meta.url).pathname
const n = manifest.nav, g = { x0: n.x0, z0: n.z0, res: 1, w: n.w * n.res, h: n.h * n.res }, N = g.w * g.h
const { pos: P, surf: S, count } = solidTriangles()
const roads = new Roads(JSON.parse(fs.readFileSync(OUT + 'roads.json')))
let seed = 7
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
const src = fs.readFileSync(new URL('../../src/world/Nav.js', import.meta.url), 'utf8')
const ZONES = [...src.matchAll(/\['([^']+)', (-?\d+), (-?\d+), (-?\d+), (-?\d+)\]/g)].map(m => [m[1], +m[2], +m[3], +m[4], +m[5]])
const zoneOf = (x, z) => ZONES.find(([, a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)?.[0]

const top = new Float32Array(N).fill(-99), cls = new Uint8Array(N).fill(255)
for (let t = 0; t < count; t++) raster(P, t, g, (i, y) => { if (y > top[i]) { top[i] = y; cls[i] = S[t] } })
const at = (x, z) => { const ix = Math.floor(x - g.x0), iz = Math.floor(z - g.z0); return ix < 0 || iz < 0 || ix >= g.w || iz >= g.h ? -1 : iz * g.w + ix }
const X = (i) => g.x0 + (i % g.w) + 0.5, Z = (i) => g.z0 + Math.floor(i / g.w) + 0.5
const reach = new Uint8Array(N), queue = new Int32Array(N)
let q0 = 0, q1 = 0
for (const l of roads.lanes) for (let k = 0; k < l.count; k++) { const i = at(l.x[k], l.z[k]); if (i >= 0 && !reach[i] && Math.abs(top[i] - l.y[k]) < 0.6) { reach[i] = 1; queue[q1++] = i } }
while (q0 < q1) { const i = queue[q0++]; for (const d of [1, -1, g.w, -g.w]) { const j = i + d; if (j < 0 || j >= N || reach[j] || top[j] < 0.2 || Math.abs(top[j] - top[i]) > 0.75) continue; reach[j] = 1; queue[q1++] = j } }

const geo = new THREE.BufferGeometry()
geo.setAttribute('position', new THREE.BufferAttribute(P, 3))
const bvh = new MeshBVH(geo, { maxLeafTris: 10 })
const ray = new THREE.Ray()
const cast = (x, y, z, dx, dy, dz, far) => { ray.origin.set(x, y, z); ray.direction.set(dx, dy, dz); return bvh.raycastFirst(ray, THREE.DoubleSide, 0, far) }
const lane = (x, z, y = null, max = 60) => roads.nearestLane(x, z, null, y, max, true)?.d ?? 999
const r = (v, k = 100) => Math.round(v * k) / k

// ---- walls beside the street ---------------------------------------------------------------
const fires = []
for (const l of roads.lanes) {
  if (l.turn || l.dead || l.right >= 0) continue
  for (let s = 12; s < l.length - 12; s += 11) {
    const p = roads.pointAt(l, s), dx = -Math.cos(p.yaw), dz = Math.sin(p.yaw)
    const a = cast(p.x, p.y + 4.6, p.z, dx, 0, dz, 26), b = a && cast(p.x, p.y + 6.6, p.z, dx, 0, dz, 26)
    if (!b || a.distance < 7 || Math.abs(a.distance - b.distance) > 0.4 || Math.abs(a.face.normal.y) > 0.2) continue
    // the same wall two metres to both sides
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw)
    if ([-1.6, 1.6].some(o => { const c = cast(p.x + fx * o, p.y + 5, p.z + fz * o, dx, 0, dz, 28); return !c || Math.abs(c.distance - a.distance) > 0.6 })) continue
    if (fires.some(f => Math.hypot(f[0] - a.point.x, f[2] - a.point.z) < 75)) continue
    fires.push([r(a.point.x), r(p.y + 4.7), r(a.point.z), r(-dx), r(-dz), r(p.x + dx * 1.2), r(p.y), r(p.z + dz * 1.2)])
  }
}
console.log('walls', fires.length)

// ---- hidden packages --------------------------------------------------------------------------
const packs = [], want = 60, per = Math.ceil(want / ZONES.length)
const cand = new Map(ZONES.map(z => [z[0], []]))
for (let k = 0; k < 900000; k++) {
  const i = Math.floor(rnd() * N)
  if (!reach[i] || top[i] < 0.6 || cls[i] === 1 || cls[i] === 255) continue
  const x = X(i), z = Z(i), zone = zoneOf(x, z), list = zone && cand.get(zone)
  if (!list || list.length > 1500) continue
  const dl = lane(x, z, null, 40)
  if (dl < 11) continue
  const y = top[i]
  let shut = 0, tight = 0
  for (let a = 0; a < 12; a++) { const h = cast(x, y + 1.1, z, Math.sin(a * Math.PI / 6), 0, Math.cos(a * Math.PI / 6), 9); if (h) { shut++; if (h.distance < 0.8) tight++ } }
  if (tight || shut < 2 || shut > 10) continue
  const f = cast(x, y + 1.2, z, 0, -1, 0, 2)
  if (!f || Math.abs(f.distance - 1.2) > 0.12 || f.face.normal.y ** 2 < 0.8) continue
  list.push({ x, y, z, s: Math.min(dl, 45) * 0.05 + shut * 0.45 + Math.min(12, Math.max(0, y - 6)) * 0.35 + rnd() * 2.2 })
}
for (const z of ZONES) cand.get(z[0]).sort((a, b) => b.s - a.s)
for (const gap of [130, 90, 60, 40]) for (let round = 0; round < want; round++) for (const z of ZONES) {
  if (packs.length >= want || packs.filter(p => p.zone === z[0]).length >= (gap > 50 ? per : per + 1)) continue
  const c = cand.get(z[0]).find(c => !packs.some(p => Math.hypot(p.x - c.x, p.z - c.z) < gap))
  if (c) packs.push({ ...c, zone: z[0] })
}
console.log('packages', packs.length, ZONES.map(z => `${z[0]} ${packs.filter(p => p.zone === z[0]).length}/${cand.get(z[0]).length}`).join(', '))

// ---- ramps --------------------------------------------------------------------------------------
const RISE = 2.5, LONG = 9, jumps = []
const h = (x, z) => { const i = at(x, z); return i < 0 ? -99 : top[i] }
function jump(x, z, a) {
  const fx = Math.sin(a), fz = Math.cos(a), sx = fz, sz = -fx, y = h(x, z)
  const T = (d, o) => h(x + fx * d + sx * o, z + fz * d + sz * o)
  for (let d = 0; d <= LONG; d += 1.5) for (const o of [-2.6, 0, 2.6]) if (Math.abs(T(d, o) - y) > 0.22) return null
  let prev = y
  for (let d = -1; d >= -58; d -= 1.5) { const c = T(d, 0); if (Math.abs(c - prev) > 0.4) return null; for (const o of [-1.6, 1.6]) if (Math.abs(T(d, o) - c) > 0.4) return null; prev = c }
  if (Math.abs(prev - y) > 4) return null
  // in the air at 24 m/s: nothing in the way, and something below that is worth jumping over
  let gap = 0
  for (let d = LONG + 1; d < 26; d += 1.5) { const t = d - LONG, fly = y + RISE + t * 0.27 - 12 * (t / 24) ** 2; for (const o of [-1.8, 0, 1.8]) { const c = T(d, o); if (c > fly - 0.5) return null; if (c < y - 1.2) gap++; if (c < 0.1) gap += 0.7 } }
  // a place to come down and to stop
  prev = null
  for (let d = 27; d < 78; d += 1.5) { const c = T(d, 0); if (c < 0.3 || c > y + 0.6 || c < y - 9 || !reach[at(x + fx * d, z + fz * d)]) return null; if (prev !== null && Math.abs(c - prev) > 0.45) return null; for (const o of [-1.8, 1.8]) if (Math.abs(T(d, o) - c) > 0.5) return null; prev = c }
  return { gap, y }
}
const found = []
for (let gz = 4; gz < g.h; gz += 7) for (let gx = 4; gx < g.w; gx += 7) {
  const i = gz * g.w + gx
  if (!reach[i] || top[i] < 0.6) continue
  const x = X(i), z = Z(i)
  let d0 = null
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, j = jump(x, z, a)
    if (!j) continue
    d0 ??= lane(x, z, j.y, 30)
    if (d0 < 6 || lane(x + Math.sin(a) * LONG, z + Math.cos(a) * LONG, j.y, 30) < 6) continue
    let clear = true
    for (const o of [-1.8, 0, 1.8]) for (const hy of [0.55, 1.2]) if (cast(x - Math.sin(a) * 58 + Math.cos(a) * o, j.y + hy, z - Math.cos(a) * 58 - Math.sin(a) * o, Math.sin(a), 0, Math.cos(a), 58 + LONG)) clear = false
    for (const o of [-1.6, 1.6]) if (cast(x + Math.sin(a) * LONG + Math.cos(a) * o, j.y + RISE + 1, z + Math.cos(a) * LONG - Math.sin(a) * o, Math.sin(a), 0, Math.cos(a), 45)) clear = false
    if (clear) found.push({ x, y: j.y, z, a, s: j.gap + rnd() * 3 - (cls[i] === 4 ? 4 : 0), gap: j.gap, zone: zoneOf(x, z) || '' })
  }
}
found.sort((a, b) => b.s - a.s)
for (const f of found) { if (jumps.length >= 16) break; if (jumps.some(j => Math.hypot(j.x - f.x, j.z - f.z) < 170) || jumps.filter(j => j.zone === f.zone).length >= 3) continue; jumps.push(f) }
// one stands against a fence it is meant to clear: five metres back
for (const j of jumps) if (Math.hypot(j.x + 713, j.z - 987) < 3) { j.x -= Math.sin(j.a) * 5; j.z -= Math.cos(j.a) * 5 }
console.log('ramps', found.length, '->', jumps.map(j => `${Math.round(j.x)},${Math.round(j.z)} ${j.zone} gap ${j.gap.toFixed(0)}`).join(' | '))

// ---- a yard near the docks -----------------------------------------------------------------------
let yard = null
for (let k = 0; k < 60000; k++) {
  const x = -860 + rnd() * 700, z = 870 + rnd() * 500, i = at(x, z)
  if (!reach[i] || cls[i] === 1) continue
  const d = lane(x, z, top[i], 40)
  if (d < 9 || d > 20) continue
  let ok = true
  for (let a = -6; a <= 6 && ok; a++) for (let b = -6; b <= 6; b++) if (Math.abs(h(x + a, z + b) - top[i]) > 0.2) { ok = false; break }
  if (!ok) continue
  const l = roads.nearestLane(x, z, null, top[i], 40)
  if (!l) continue
  const p = roads.pointAt(l.lane, l.s), dx = p.x - x, dz = p.z - z, m = Math.hypot(dx, dz)
  if (cast(x, top[i] + 0.7, z, dx / m, 0, dz / m, m)) continue
  const s = Math.hypot(x + 540, z - 1120)
  if (!yard || s < yard.s) yard = { x, y: top[i], z, yaw: Math.atan2(dx, dz), s }
}
console.log('yard', yard)

fs.writeFileSync(OUT + 'activities.json', JSON.stringify({
  fires, packages: packs.map(p => [r(p.x), r(p.y), r(p.z)]), jumps: jumps.map(j => [r(j.x), r(j.y), r(j.z), r(j.a, 1000)]),
  yard: yard && [r(yard.x), r(yard.y), r(yard.z), r(yard.yaw)], docks: [-470, 5, 1190], dump: [-820, 5, 1090],
}))
const K = 0.5, W = g.w * K, H = g.h * K, im = Buffer.alloc(W * H * 3)
for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = (z / K) * g.w + x / K, o = (z * W + x) * 3, c = top[i] < 0 ? [30, 60, 120] : cls[i] === 1 ? [70, 70, 70] : reach[i] ? [150, 160, 140] : [105, 100, 95]; im[o] = c[0]; im[o + 1] = c[1]; im[o + 2] = c[2] }
const dot = (x, z, c, q) => `<circle cx="${(x - g.x0) * K}" cy="${(z - g.z0) * K}" r="${q}" fill="${c}"/>`
const svg = fires.map(f => dot(f[0], f[2], '#ff5030', 5)).join('') + packs.map(p => dot(p.x, p.z, '#ffef3a', 8)).join('') + jumps.map(j => dot(j.x, j.z, '#ff40ff', 9) + `<path d="M${(j.x - g.x0) * K} ${(j.z - g.z0) * K}l${Math.sin(j.a) * 40} ${Math.cos(j.a) * 40}" stroke="#ff40ff" stroke-width="5"/>`).join('') + (yard ? dot(yard.x, yard.z, '#40ff60', 12) : '')
await sharp(im, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svg}</svg>`) }]).jpeg({ quality: 80 }).toFile(PIC)
