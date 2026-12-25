// Finds open lots beside the road for the building sites: lists them, draws a picture and leaves them in .cache/lots.json.
// The chosen ones are in src/systems/roadworks/data.js. usage: node tools/map/sites.mjs
import fs from 'node:fs'
import sharp from 'sharp'
import { solidTriangles, raster, manifest } from './roads/world.mjs'
import { Roads } from '../../src/world/Roads.js'

const OUT = new URL('../../public/world/', import.meta.url).pathname
const PIC = new URL('../preview/out/sites-map.jpg', import.meta.url).pathname
const n = manifest.nav, g = { x0: n.x0, z0: n.z0, w: n.w * n.res, h: n.h * n.res, res: 1 }, N = g.w * g.h
const read = (f) => JSON.parse(fs.readFileSync(OUT + f))
const roads = new Roads(read('roads.json')), doors = read('doors.json'), places = read('places.json'), acts = read('activities.json')
const src = fs.readFileSync(new URL('../../src/world/Nav.js', import.meta.url), 'utf8')
const ZONES = [...src.matchAll(/\['([^']+)', (-?\d+), (-?\d+), (-?\d+), (-?\d+)\]/g)].map(m => [m[1], +m[2], +m[3], +m[4], +m[5]])
const zoneOf = (x, z) => ZONES.find(([, a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)?.[0] || '-'
const { pos: P, surf: S, count } = solidTriangles()
const top = new Float32Array(N).fill(-99), cls = new Uint8Array(N).fill(255)
for (let t = 0; t < count; t++) raster(P, t, g, (i, y) => { if (y > top[i]) { top[i] = y; cls[i] = S[t] } })
const at = (x, z) => { const ix = Math.floor(x - g.x0), iz = Math.floor(z - g.z0); return ix < 0 || iz < 0 || ix >= g.w || iz >= g.h ? -1 : iz * g.w + ix }
// everything that stands on the ground, bushes and thin walls included: 1 where something reaches up from it
const thing = new Uint8Array(N)
{
  const C = new URL('./.cache/', import.meta.url).pathname, prims = JSON.parse(fs.readFileSync(C + 'prims.json')), tex = new Map(JSON.parse(fs.readFileSync(C + 'texinfo.json')).map(t => [t.sha, t])), fd = fs.openSync(C + 'geom.bin', 'r')
  const rd = (off, k, T) => { const b = Buffer.alloc(k * T.BYTES_PER_ELEMENT); fs.readSync(fd, b, 0, b.length, off); return new T(b.buffer, b.byteOffset, k) }
  const land = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }
  let seaY = 0, seaW = 0
  const use = prims.filter(p => tex.get(p.tex) && (p.min[2] + p.max[2]) / 2 <= 2100)
  for (const p of use) {
    const t = tex.get(p.tex)
    if (/WATERCLEAR/i.test(t.names.join('|'))) { const w = (p.max[0] - p.min[0]) * (p.max[2] - p.min[2]); seaY += (p.min[1] + p.max[1]) / 2 * w; seaW += w; continue }
    if (t.lowA > 0.97) continue
    for (let k = 0; k < 3; k++) { land.min[k] = Math.min(land.min[k], p.min[k]); land.max[k] = Math.max(land.max[k], p.max[k]) }
  }
  const OX = -Math.round((land.min[0] + land.max[0]) / 20) * 10, OY = -seaY / seaW, OZ = -Math.round((land.min[2] + land.max[2]) / 20) * 10
  for (const p of use) {
    if (tex.get(p.tex).lowA > 0.97) continue
    const q = rd(p.pos, p.vcount * 3, Float32Array), ind = rd(p.idx, p.icount, Uint32Array)
    for (let i = 0; i < ind.length; i++) {
      const a = ind[i] * 3, b = ind[i % 3 === 2 ? i - 2 : i + 1] * 3, l = Math.hypot(q[a] - q[b], q[a + 1] - q[b + 1], q[a + 2] - q[b + 2]), n = Math.min(400, Math.ceil(l / 0.7) + 1)
      for (let k = 0; k <= n; k++) { const u = k / n, j = at(q[a] + (q[b] - q[a]) * u + OX, q[a + 2] + (q[b + 2] - q[a + 2]) * u + OZ), h = q[a + 1] + (q[b + 1] - q[a + 1]) * u + OY; if (j >= 0 && h > top[j] - 7 && Math.abs(h - ground(j)) > 0.7 && h - ground(j) < 11 && h > ground(j)) thing[j] = 1 }
    }
  }
}
// the lowest solid surface around a cell stands for the ground
function ground(j) { let m = 1e9; for (const d of [0, 2, -2, 2 * g.w, -2 * g.w]) { const t = top[j + d]; if (t > -90 && t < m) m = t } return m }
const keep = []      // [x, z, distance] of things a lot must stay clear of
for (const d of [...doors.places, ...(doors.homes || [])]) { const p = d.at || d; if (typeof p[0] === 'number') keep.push([p[0], p[2], 9]) }
for (const b of [...places.berths, ...places.pads]) keep.push([b[0], b[2], 14])
for (const f of places.fuel) keep.push([f[0], f[2], 16])
for (const p of acts.packages) keep.push([p[0], p[2], 2])
for (const j of acts.jumps) { keep.push([j[0], j[2], 12]); for (const d of [15, 30, 45, 60]) for (const s of [1, -1]) keep.push([j[0] + Math.sin(j[3]) * d * s, j[2] + Math.cos(j[3]) * d * s, 7]) }
for (const f of acts.fires) keep.push([f[0], f[2], 5])
for (const y of [acts.yard, acts.docks, acts.dump]) keep.push([y[0], y[2], 22])
for (const b of roads.bays) keep.push([b.x, b.z, 3])

const lots = []
for (const l of roads.lanes) {
  if (l.turn || l.dead || l.right >= 0) continue
  for (let s = 12; s < l.length - 12; s += 4) {
    const p = roads.pointAt(l, s), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = -fz, rz = fx
    // where the open ground beside the lane begins
    for (let off = 4; off <= 16; off += 1.5) for (const [W, D] of [[40, 30], [34, 26], [28, 22], [24, 18]]) {
      const cx = p.x + rx * (off + D / 2), cz = p.z + rz * (off + D / 2)
      let ok = true, lo = 1e9, hi = -1e9, sum = 0, c = 0, soft = 0
      for (let a = -W / 2; a <= W / 2 && ok; a += 1) for (let b = -D / 2; b <= D / 2; b += 1) {
        const j = at(cx + fx * a + rx * b, cz + fz * a + rz * b), h = j < 0 ? -99 : top[j]
        if (j < 0 || Math.abs(h - p.y) > 1.6 || cls[j] === 1 || cls[j] === 255 || cls[j] === 6) { ok = false; break }
        lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; c++
        if (cls[j] === 3 || cls[j] === 5 || cls[j] === 4) soft++
      }
      if (!ok || hi - lo > 0.9) continue
      // the way in: from the kerb to the fence nothing stands
      for (let b = 2; b < off && ok; b++) for (let a = -3; a <= 3; a++) { const j = at(p.x + rx * b + fx * a, p.z + rz * b + fz * a); if (j < 0 || Math.abs(top[j] - p.y) > 0.7) { ok = false; break } }
      if (!ok) continue
      let things = 0
      for (let a = -W / 2 - 1; a <= W / 2 + 1; a++) for (let b = -D / 2 - off + 3; b <= D / 2 + 1; b++) { const j = at(cx + fx * a + rx * b, cz + fz * a + rz * b); if (j >= 0 && thing[j]) things++ }
      if (things > 3) continue
      for (const [x, z, d] of keep) { const ax = (x - cx) * fx + (z - cz) * fz, ay = (x - cx) * rx + (z - cz) * rz; if (Math.hypot(Math.max(0, Math.abs(ax) - W / 2), Math.max(0, Math.abs(ay) - D / 2)) < d) { ok = false; break } }
      if (!ok) continue
      for (const [a, b] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, D / 2], [0, 0], [W / 2, 0], [-W / 2, 0]]) { const q = roads.nearestLane(cx + fx * a + rx * b, cz + fz * a + rz * b, null, p.y, 30, true); if (q && q.d < 3.6) { ok = false; break } }
      if (!ok) continue
      lots.push({ x: cx, y: sum / c, z: cz, yaw: p.yaw, w: W, d: D, off, lane: l.id, s, soft: soft / c, uneven: hi - lo, zone: zoneOf(cx, cz), things, score: W * D / 40 + soft / c * 14 - (hi - lo) * 12 - off * 0.6 })
      break
    }
  }
}
lots.sort((a, b) => b.score - a.score)
const best = []
for (const o of lots) if (!best.some(b => Math.hypot(b.x - o.x, b.z - o.z) < 90)) best.push(o)
const r = (v, k = 100) => Math.round(v * k) / k
console.log(lots.length, 'fits,', best.length, 'apart')
best.forEach((b, i) => { if (i < 90) console.log(i, b.zone, 'at', r(b.x, 10), r(b.y, 10), r(b.z, 10), 'yaw', r(b.yaw), `${b.w}x${b.d}`, 'off', b.off, 'soft', r(b.soft), 'uneven', r(b.uneven), 'things', b.things) })
fs.writeFileSync(new URL('../map/.cache/lots.json', import.meta.url), JSON.stringify(best))
const K = 0.5, W = Math.floor(g.w * K), H = Math.floor(g.h * K), im = Buffer.alloc(W * H * 3)
const COL = { 0: [120, 118, 112], 1: [60, 60, 66], 2: [150, 146, 140], 3: [70, 120, 60], 4: [214, 196, 140], 5: [128, 100, 66], 6: [50, 90, 150], 7: [92, 92, 98], 255: [34, 60, 100] }
for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = (z / K) * g.w + x / K, c = COL[cls[i]] || COL[0], k = 0.7 + Math.min(1, Math.max(0, top[i] / 40)) * 0.6, o = (z * W + x) * 3; for (let j = 0; j < 3; j++) im[o + j] = Math.min(255, c[j] * k) }
await sharp(im, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: Buffer.from(`<svg width="${W}" height="${H}">${best.slice(0, 90).map((b, i) => `<circle cx="${(b.x - g.x0) * K}" cy="${(b.z - g.z0) * K}" r="9" fill="none" stroke="#ff3090" stroke-width="3"/><text x="${(b.x - g.x0) * K + 11}" y="${(b.z - g.z0) * K + 5}" font-size="20" font-weight="bold" fill="#fff">${i}</text>`).join('')}</svg>`) }]).jpeg({ quality: 80 }).toFile(PIC)
