// Stage 1 of the street map: the city seen from above at one metre a cell, straight from the cached geometry of extract.mjs.
// Writes .cache/atlas.bin (height, class) for atlas.mjs. usage: node tools/map/atlas-raster.mjs
import fs from 'node:fs'

const C = new URL('./.cache/', import.meta.url).pathname
const M = JSON.parse(fs.readFileSync(new URL('../../public/world/manifest.json', import.meta.url)))
const prims = JSON.parse(fs.readFileSync(C + 'prims.json'))
const texinfo = JSON.parse(fs.readFileSync(C + 'texinfo.json'))
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => { const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT); fs.readSync(fd, b, 0, b.length, off); return new T(b.buffer, b.byteOffset, n) }

export const K = { other: 0, road: 1, pave: 2, grass: 3, sand: 4, dirt: 5, water: 6, tarmac: 7, runway: 8, fairway: 9, green: 10, path: 11, none: 255 }
const kind = new Map()
for (const t of texinfo) {
  const n = t.names.join('|').toUpperCase(), flat = t.area > 0 && t.up / t.area > 0.6
  const sea = /WATERCLEAR/.test(n), cut = t.lowA >= 0.02
  let k = K.other
  if (/WATER/.test(n)) k = K.water
  else if (/RUNWAY/.test(n)) k = K.runway
  else if (/FAIRWAY/.test(n)) k = K.fairway
  else if (/GOLF_GREEN/.test(n)) k = K.green
  else if (/GOLF_PATH|SANDTRACK|KBPATH|CONCPATH/.test(n)) k = K.path
  else if (/ROAD2|DT_ROAD|YELLOWLINE|TAR_1LINE|ROOSVELTBRIDGE|TARMACPLAIN|STARDRIVE|ROADLINE/.test(n)) k = K.road
  else if (/TARMAC|CARPARK|PARKING/.test(n)) k = K.tarmac
  else if (/PAVE|SIDEWALK|SLAB|COBBLE|PATIO|MARBLE|TILE/.test(n) && flat) k = K.pave
  else if (/GRASS|LAWN|HEDGE/.test(n) && !/PAVE/.test(n)) k = K.grass
  else if (/SAND/.test(n)) k = K.sand
  else if (/DIRT|GRVL|GRAVEL|MUD|ROCK/.test(n)) k = K.dirt
  kind.set(t.sha, { k, sea, drop: t.lowA > 0.97, cut })
}

// the same shift as build.mjs
let seaY = 0, seaW = 0
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], use = []
for (const p of prims) {
  const t = kind.get(p.tex)
  if (!t || t.drop || (p.min[2] + p.max[2]) / 2 > 2100) continue
  if (t.sea) { const w = (p.max[0] - p.min[0]) * (p.max[2] - p.min[2]); seaY += ((p.min[1] + p.max[1]) / 2) * w; seaW += w; continue }
  use.push(p)
  for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p.min[k]); hi[k] = Math.max(hi[k], p.max[k]) }
}
const OFF = [-Math.round((lo[0] + hi[0]) / 20) * 10, -seaY / seaW, -Math.round((lo[2] + hi[2]) / 20) * 10]
const x0 = M.nav.x0, z0 = M.nav.z0, W = M.nav.w * 2, H = M.nav.h * 2
console.log('offset', OFF, 'against manifest', lo[0] + OFF[0], M.bounds.min[0])

const top = new Float32Array(W * H).fill(-1e9), cls = new Uint8Array(W * H).fill(255)
const low = new Float32Array(W * H).fill(1e9)
for (const p of use) {
  const t = kind.get(p.tex)
  if (t.cut) continue
  const pos = rd(p.pos, p.vcount * 3, Float32Array), ind = rd(p.idx, p.icount, Uint32Array)
  for (let i = 0; i < ind.length; i += 3) {
    const a = ind[i] * 3, b = ind[i + 1] * 3, c = ind[i + 2] * 3
    const ax = pos[a] + OFF[0], ay = pos[a + 1] + OFF[1], az = pos[a + 2] + OFF[2], bx = pos[b] + OFF[0], by = pos[b + 1] + OFF[1], bz = pos[b + 2] + OFF[2], cx = pos[c] + OFF[0], cy = pos[c + 1] + OFF[1], cz = pos[c + 2] + OFF[2]
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
    if (Math.abs(den) < 1e-6) continue
    const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az
    const ny = uz * wx - ux * wz
    if (Math.abs(ny) / (Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx) || 1) < 0.45) continue
    const px0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - x0)), px1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - x0))
    const pz0 = Math.max(0, Math.floor(Math.min(az, bz, cz) - z0)), pz1 = Math.min(H - 1, Math.floor(Math.max(az, bz, cz) - z0))
    for (let z = pz0; z <= pz1; z++) for (let x = px0; x <= px1; x++) {
      const X = x0 + x + 0.5, Z = z0 + z + 0.5
      const l1 = ((bz - cz) * (X - cx) + (cx - bx) * (Z - cz)) / den, l2 = ((cz - az) * (X - cx) + (ax - cx) * (Z - cz)) / den, l3 = 1 - l1 - l2
      if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) continue
      const y = l1 * ay + l2 * by + l3 * cy, o = z * W + x
      if (y > top[o]) { top[o] = y; cls[o] = t.k }
      if (y < low[o]) low[o] = y
    }
  }
}
fs.writeFileSync(C + 'atlas.bin', Buffer.concat([Buffer.from(top.buffer), Buffer.from(low.buffer), Buffer.from(cls.buffer)]))
fs.writeFileSync(C + 'atlas.json', JSON.stringify({ x0, z0, w: W, h: H, K }))
console.log(W, H)
