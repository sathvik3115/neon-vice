// Finds places for vehicles in the shipped city: berths beside docks, flat pads for helicopters and spots for petrol
// stations. Writes public/world/places.json and an overview picture. usage: node tools/map/places.mjs  (~15 s)
import fs from 'node:fs'
import sharp from 'sharp'
import { solidTriangles, raster, manifest } from './roads/world.mjs'
import { Roads } from '../../src/world/Roads.js'

const OUT = new URL('../../public/world/', import.meta.url).pathname
const PIC = new URL('../preview/out/traffic-places.jpg', import.meta.url).pathname
const n = manifest.nav, g = { x0: n.x0, z0: n.z0, res: 1, w: n.w * n.res, h: n.h * n.res }, N = g.w * g.h
const { pos: P, surf: S, count } = solidTriangles()
const roads = new Roads(JSON.parse(fs.readFileSync(OUT + 'roads.json')))

// height and class of the top surface
const top = new Float32Array(N).fill(-99), cls = new Uint8Array(N).fill(255)
for (let t = 0; t < count; t++) {
  raster(P, t, g, (i, y) => { if (y > top[i]) { top[i] = y; cls[i] = S[t] } })
}
const at = (x, z) => { const ix = Math.floor(x - g.x0), iz = Math.floor(z - g.z0); return ix < 0 || iz < 0 || ix >= g.w || iz >= g.h ? -1 : iz * g.w + ix }
const X = (i) => g.x0 + (i % g.w) + 0.5, Z = (i) => g.z0 + Math.floor(i / g.w) + 0.5

// what a walker can reach from the streets, on the top surface
const reach = new Uint8Array(N), queue = new Int32Array(N)
let q0 = 0, q1 = 0
for (const l of roads.lanes) for (let k = 0; k < l.count; k++) { const i = at(l.x[k], l.z[k]); if (i >= 0 && !reach[i] && Math.abs(top[i] - l.y[k]) < 0.6) { reach[i] = 1; queue[q1++] = i } }
while (q0 < q1) { const i = queue[q0++]; for (const d of [1, -1, g.w, -g.w]) { const j = i + d; if (j < 0 || j >= N || reach[j] || top[j] < 0.2 || Math.abs(top[j] - top[i]) > 0.75) continue; reach[j] = 1; queue[q1++] = j } }

// open, deep water that belongs to the sea
const DEEP = -1.5, open = (i) => i >= 0 && top[i] < DEEP
const sea = new Uint8Array(N)
q0 = q1 = 0
const wide = (i) => { for (const a of [-3, 0, 3]) for (const b of [-3, 0, 3]) if (!open(i + a + b * g.w)) return false; return true }
for (const [x, z] of [[1500, 0], [-100, -480], [0, 900], [100, 1700]]) { const i = at(x, z); if (i >= 0 && open(i)) { sea[i] = 1; queue[q1++] = i } }
while (q0 < q1) { const i = queue[q0++]; for (const d of [1, -1, g.w, -g.w]) { const j = i + d; if (j < 0 || j >= N || sea[j] || !wide(j)) continue; sea[j] = 1; queue[q1++] = j } }

// ---- berths ------------------------------------------------------------------------------
const L = 11.6, W = 4, cand = []
for (let i = g.w * 8; i < N - g.w * 8; i++) {
  if (!reach[i] || top[i] < 0.35 || top[i] > 3.4 || cls[i] === 4) continue
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, ox = Math.sin(a), oz = Math.cos(a)
    if (!open(at(X(i) + ox * 1.2, Z(i) + oz * 1.2))) continue
    const cx = X(i) + ox * (W / 2 + 0.6), cz = Z(i) + oz * (W / 2 + 0.6), yaw = a + Math.PI / 2
    let ok = true, dock = 0
    for (let s = -L / 2; s <= L / 2 && ok; s += 0.9) for (let t = -W / 2 + 0.3; t <= W / 2 + 1; t += 0.9) if (!open(at(cx + Math.sin(yaw) * s + ox * t, cz + Math.cos(yaw) * s + oz * t))) { ok = false; break }
    if (!ok) continue
    for (let s = -4; s <= 4; s++) { const j = at(cx + Math.sin(yaw) * s - ox * (W / 2 + 1.1), cz + Math.cos(yaw) * s - oz * (W / 2 + 1.1)); if (j >= 0 && reach[j] && Math.abs(top[j] - top[i]) < 0.4) dock++ }
    if (dock < 6) continue
    // the way out to sea
    let out = false
    for (let r = 3; r < 16 && !out; r += 2) for (const s of [1, -1]) if (sea[Math.max(0, at(cx + ox * r * 0.4 + Math.sin(yaw) * r * s, cz + oz * r * 0.4 + Math.cos(yaw) * r * s))]) out = s
    if (!out) continue
    cand.push({ x: cx, z: cz, yaw: out > 0 ? yaw : yaw + Math.PI, y: top[i], score: dock - top[i] * 1.5 })
  }
}
cand.sort((a, b) => b.score - a.score)
const berths = []
for (const c of cand) {
  if (berths.some(b => Math.hypot(b.x - c.x, b.z - c.z) < 15)) continue
  if (berths.filter(b => Math.hypot(b.x - c.x, b.z - c.z) < 90).length >= 3) continue
  berths.push(c)
}

// ---- pads --------------------------------------------------------------------------------
// level disc of radius r with nothing higher nearby; the fuselage is 10 m long, the rotor 12 m across
function padAt(x, z, r = 6.5, clear = 9) {
  const c = at(x, z); if (c < 0 || top[c] < 0.5) return null
  const y = top[c]
  for (let a = -clear; a <= clear; a++) for (let b = -clear; b <= clear; b++) {
    const d = Math.hypot(a, b); if (d > clear) continue
    const j = at(x + a, z + b), h = j < 0 ? -99 : top[j]
    if (d <= r ? Math.abs(h - y) > 0.25 : h > y + 1.2) return null
  }
  return y
}
const PADS = [ // wanted places: near x, z, how far to look, lowest height, name
  ['airport', -1010, 660, 260, 5, 3], ['rides', 372, 1362, 70, 1, 1], ['airport', -1200, 1250, 200, 5, 1], ['downtown', -340, -1250, 260, 22, 2],
  ['hospital', -430, -1090, 160, 10, 1], ['starfish', -40, 200, 200, 3, 1], ['vicepoint', 780, -950, 260, 14, 1], ['oceanbeach', 600, 950, 260, 10, 1], ['army', -1250, 200, 260, 4, 1], ['viceport', -520, 1140, 220, 8, 1],
]
const pads = []
for (const [name, px, pz, R, lo, want] of PADS) {
  const found = []
  for (let x = px - R; x <= px + R; x += 3) for (let z = pz - R; z <= pz + R; z += 3) {
    const y = padAt(x, z); if (y === null || y < lo) continue
    const near = roads.nearestLane(x, z, null, y, 40, true)
    if (near && near.d < 13) continue
    const roof = !reach[at(x, z)]
    found.push({ x, y, z, name, roof, score: Math.hypot(x - px, z - pz) - (lo >= 10 ? (roof ? 60 : 0) + Math.min(60, y) : roof ? -400 : 0) })
  }
  found.sort((a, b) => a.score - b.score)
  let k = 0
  for (const f of found) { if (k >= want) break; if (pads.some(p => Math.hypot(p.x - f.x, p.z - f.z) < 24)) continue; pads.push(f); k++ }
  console.log('pad', name, found.length, pads.filter(p => p.name === name).map(p => [p.x, +p.y.toFixed(1), p.z, p.roof]).join(' | '))
}

// ---- petrol ------------------------------------------------------------------------------
// the city has one real station (two rows of pumps); the others get an island on open ground beside a road
const fuel = [{ x: 448.8, y: 3.8, z: 820.3, yaw: Math.PI / 2, built: 1 }, { x: 466.3, y: 3.8, z: 840, yaw: 0, built: 1 }]

const spots = []
for (const l of roads.lanes) {
  if (l.turn || l.dead || l.right >= 0) continue
  for (let s = 14; s < l.length - 14; s += 3) {
    const p = roads.pointAt(l, s), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = -fz, rz = fx
    for (const off of [8.5, 11, 14]) {
      const cx = p.x + rx * off, cz = p.z + rz * off
      let ok = true, road = 0, c = 0, nice = 0
      for (let a = -8; a <= 8 && ok; a += 1) for (let b = -off + 1.5; b <= 4.5; b += 1) {
        const j = at(cx + fx * a + rx * b, cz + fz * a + rz * b), h = j < 0 ? -99 : top[j]
        if (Math.abs(h - p.y) > 0.4 || cls[j] === 255) { ok = false; break }
        c++; if (cls[j] === 1) road++; if (cls[j] === 0 || cls[j] === 7 || cls[j] === 3 || cls[j] === 5) nice++
        if (b > -3.5 && cls[j] === 1) { ok = false; break }
      }
      if (!ok) continue
      // no other street runs through it
      let clash = false
      for (const b of roads.bays) if (Math.hypot(b.x - cx, b.z - cz) < 6) { clash = true; break }
      for (const o of roads.junctions) if (Math.hypot(o.x - cx, o.z - cz) < 18) clash = true
      const nl = roads.nearestLane(cx, cz, null, p.y, 30, true)
      if (clash || (nl && nl.d < 6.5)) continue
      spots.push({ x: cx, y: top[at(cx, cz)], z: cz, yaw: p.yaw, score: nice / c , off })
    }
  }
}
spots.sort((a, b) => b.score - a.score)
console.log('petrol spots', spots.length)
for (const [zx, zz] of [[850, -900], [650, 100], [-500, -1100], [-620, 300], [-620, -300], [-1000, 1000], [-500, 1150], [300, 1300], [780, -1400], [850, -300]]) {
  const s = spots.map(p => [p, Math.hypot(p.x - zx, p.z - zz) - p.score * 150]).filter(([p, d]) => d < 420 && !fuel.some(f => Math.hypot(f.x - p.x, f.z - p.z) < 330)).sort((a, b) => a[1] - b[1])[0]
  if (s) { const p = s[0]; fuel.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, built: 0 }) } else console.log('no petrol near', zx, zz)
}

const r = (v, k = 100) => Math.round(v * k) / k
fs.writeFileSync(OUT + 'places.json', JSON.stringify({
  berths: berths.map(b => [r(b.x), r(b.y), r(b.z), r(b.yaw)]),
  pads: pads.map(p => [r(p.x), r(p.y), r(p.z), p.name, p.roof ? 1 : 0]),
  fuel: fuel.map(f => [r(f.x), r(f.y), r(f.z), r(f.yaw), f.built]),
}))
console.log('candidates', cand.length, 'berths', berths.length, 'pads', pads.length, 'fuel', JSON.stringify(fuel.map(f => [f.x, f.y, f.z].map(v => Math.round(v)))))
const K = 0.5, im = Buffer.alloc((g.w * K) * (g.h * K) * 3)
for (let z = 0; z < g.h * K; z++) for (let x = 0; x < g.w * K; x++) { const i = (z / K) * g.w + x / K, o = (z * g.w * K + x) * 3; const c = sea[i] ? [30, 60, 120] : open(i) ? [60, 100, 160] : cls[i] === 1 ? [70, 70, 70] : reach[i] ? [150, 160, 140] : [105, 100, 95]; im[o] = c[0]; im[o + 1] = c[1]; im[o + 2] = c[2] }
const dots = [...berths.map(b => [b, '#ffef3a']), ...pads.map(b => [b, '#ff40c0']), ...fuel.map(b => [b, '#40ff60'])]
await sharp(im, { raw: { width: g.w * K, height: g.h * K, channels: 3 } }).composite([{ input: Buffer.from(`<svg width="${g.w * K}" height="${g.h * K}">${dots.map(([b, c]) => `<circle cx="${(b.x - g.x0) * K}" cy="${(b.z - g.z0) * K}" r="9" fill="${c}"/>`).join('')}</svg>`) }]).jpeg({ quality: 80 }).toFile(PIC)
