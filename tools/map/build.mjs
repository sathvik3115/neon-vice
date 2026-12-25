// Stage 2: turn the cached unique meshes into streamed tiles, texture sheets, a top-down map and a nav image.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import sharp from 'sharp'
import { MeshoptEncoder } from 'meshoptimizer'

const C = new URL('./.cache/', import.meta.url).pathname
const OUT = new URL('../../public/world/', import.meta.url).pathname
const TILE = 128
const VERSION = Date.now().toString(36)

await MeshoptEncoder.ready
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT + 'tiles', { recursive: true })
fs.mkdirSync(OUT + 'tex', { recursive: true })

const prims = JSON.parse(fs.readFileSync(C + 'prims.json'))
const texinfo = JSON.parse(fs.readFileSync(C + 'texinfo.json'))
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => {
  const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT)
  fs.readSync(fd, b, 0, b.length, off)
  return new T(b.buffer, b.byteOffset, n)
}

// ---------- texture classification ----------
const SURF = { other: 0, road: 1, pave: 2, grass: 3, sand: 4, dirt: 5, water: 6, tarmac: 7 }
function classify(t) {
  const n = t.names.join('|').toUpperCase()
  const flat = t.area > 0 && t.up / t.area > 0.6
  const alpha = t.lowA + t.midA
  let mode = 'opaque'
  if (t.lowA > 0.97) mode = 'drop'
  else if (t.lowA >= 0.02) mode = 'cutout'
  const isWaterSea = /WATERCLEAR/.test(n)
  if (isWaterSea) mode = 'sea'
  const veg = /VEGETACI|IVY|FERN|PRODGRASS|WATERLILI|KBGRASS_TEST2|BOOSH/.test(n) && mode === 'cutout'
  const wire = /WIRE|CABLE|GLOW|FLAG|NET\b|TENNNET/.test(n) && mode === 'cutout'
  const decal = mode === 'cutout' && flat
  let surf = SURF.other
  if (/WATER/.test(n)) surf = SURF.water
  else if (/ROAD2|DT_ROAD|YELLOWLINE|TAR_1LINE|ROOSVELTBRIDGE|TARMACPLAIN|STARDRIVE|ROADLINE/.test(n)) surf = SURF.road
  else if (/TARMAC|RUNWAY|CARPARK|PARKING/.test(n)) surf = SURF.tarmac
  else if (/PAVE|SIDEWALK|SLAB|KBPATH|COBBLE|PATIO|MARBLE|TILE/.test(n) && flat) surf = SURF.pave
  else if (/GRASS|FAIRWAY|LAWN|GOLF_GREEN|HEDGE/.test(n) && !/PAVE/.test(n)) surf = SURF.grass
  else if (/SAND/.test(n)) surf = SURF.sand
  else if (/DIRT|GRVL|GRAVEL|MUD|ROCK/.test(n)) surf = SURF.dirt
  const maxDim = Math.max(t.w, t.h)
  const size = maxDim >= 512 || (maxDim >= 256 && t.area > 14000) ? 256 : maxDim >= 128 ? 128 : 64
  return { mode, collide: !(veg || wire || decal), surf, size, veg, alpha }
}
const tex = new Map()
for (const t of texinfo) tex.set(t.sha, { ...t, ...classify(t), tiles: new Set(), cx: 0, cz: 0, wsum: 0 })

// ---------- world frame ----------
let seaY = 0, seaW = 0
const land = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }
const usable = []
for (const p of prims) {
  const t = tex.get(p.tex)
  if (!t || t.mode === 'drop') continue
  const cz = (p.min[2] + p.max[2]) / 2
  if (cz > 2100) continue
  if (t.mode === 'sea') {
    const w = (p.max[0] - p.min[0]) * (p.max[2] - p.min[2])
    seaY += ((p.min[1] + p.max[1]) / 2) * w; seaW += w
    continue
  }
  usable.push(p)
  for (let k = 0; k < 3; k++) { land.min[k] = Math.min(land.min[k], p.min[k]); land.max[k] = Math.max(land.max[k], p.max[k]) }
}
seaY /= seaW
const OFF = [-Math.round((land.min[0] + land.max[0]) / 20) * 10, -seaY, -Math.round((land.min[2] + land.max[2]) / 20) * 10]
console.log('sea level', seaY.toFixed(3), 'land bounds', land.min, land.max, 'offset', OFF)
const bounds = { min: land.min.map((v, k) => +(v + OFF[k]).toFixed(1)), max: land.max.map((v, k) => +(v + OFF[k]).toFixed(1)) }

// ---------- assign prims to tiles ----------
const tiles = new Map()
for (const p of usable) {
  const cx = (p.min[0] + p.max[0]) / 2 + OFF[0], cz = (p.min[2] + p.max[2]) / 2 + OFF[2]
  const ix = Math.floor(cx / TILE), iz = Math.floor(cz / TILE)
  const key = ix + '_' + iz
  let t = tiles.get(key)
  if (!t) { t = { key, ix, iz, prims: [] }; tiles.set(key, t) }
  t.prims.push(p)
  const tx = tex.get(p.tex)
  tx.tiles.add(key)
  const w = p.icount
  tx.cx += cx * w; tx.cz += cz * w; tx.wsum += w
}
console.log('tiles', tiles.size, 'prims', usable.length)

// ---------- strips: common textures first, the rest in spatial (Morton) order ----------
const morton = (x, z) => {
  let m = 0
  for (let i = 0; i < 12; i++) m |= ((x >> i) & 1) << (2 * i) | ((z >> i) & 1) << (2 * i + 1)
  return m
}
const used = [...tex.values()].filter(t => t.wsum > 0)
for (const t of used) {
  t.common = t.tiles.size >= 24
  t.mort = morton(Math.floor((t.cx / t.wsum + 4096) / TILE), Math.floor((t.cz / t.wsum + 4096) / TILE))
}
const GRID = { 64: { cols: 16, per: 256 }, 128: { cols: 8, per: 128 }, 256: { cols: 4, per: 32 } }
const strips = []
for (const cutout of [false, true]) {
  for (const size of [128, 64, 256]) {
    const list = used.filter(t => (t.mode === 'cutout') === cutout && t.size === size)
    list.sort((a, b) => (b.common - a.common) || (a.common ? b.tiles.size - a.tiles.size : a.mort - b.mort))
    const per = GRID[size].per
    for (let i = 0; i < list.length; i += per) {
      const s = { id: strips.length, size, cols: GRID[size].cols, cutout, tex: list.slice(i, i + per) }
      s.tex.forEach((t, k) => { t.strip = s.id; t.layer = k })
      strips.push(s)
    }
  }
}
console.log('strips', strips.length, strips.map(s => `${s.size}${s.cutout ? 'c' : ''}x${s.tex.length}`).join(' '))

async function loadRGBA(t, size) {
  const { data } = await sharp(`${C}tex/${t.sha}.png`).ensureAlpha().resize(size, size, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true })
  return data
}
function bleed(px, size) {
  // push colour into fully transparent texels so mip levels do not darken cutout edges
  for (let pass = 0; pass < 6; pass++) {
    const src = Buffer.from(px)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4
      if (src[o + 3] > 8) continue
      let r = 0, g = 0, b = 0, n = 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const q = (((y + dy + size) % size) * size + ((x + dx + size) % size)) * 4
        if (src[q + 3] > 8 || (pass > 0 && (src[q] | src[q + 1] | src[q + 2]))) { r += src[q]; g += src[q + 1]; b += src[q + 2]; n++ }
      }
      if (n) { px[o] = r / n; px[o + 1] = g / n; px[o + 2] = b / n }
    }
  }
}
let texBytes = 0, texBytesLo = 0
for (const s of strips) {
  for (const [suffix, size] of [['', s.size], ['_lo', s.size / 2]]) {
    const rows = Math.ceil(s.tex.length / s.cols)
    const W = s.cols * size, H = rows * size
    const sheet = Buffer.alloc(W * H * 4)
    for (let k = 0; k < s.tex.length; k++) {
      const px = await loadRGBA(s.tex[k], size)
      if (s.cutout) bleed(px, size)
      else for (let i = 3; i < px.length; i += 4) px[i] = 255
      const ox = (k % s.cols) * size, oy = Math.floor(k / s.cols) * size
      for (let y = 0; y < size; y++) px.copy(sheet, ((oy + y) * W + ox) * 4, y * size * 4, (y + 1) * size * 4)
    }
    const file = `tex/s${s.id}${suffix}.webp`
    let img = sharp(sheet, { raw: { width: W, height: H, channels: 4 } })
    if (!s.cutout) img = img.removeAlpha()
    await img.webp({ quality: 84, alphaQuality: 92, effort: 5, smartSubsample: true }).toFile(OUT + file)
    const b = fs.statSync(OUT + file).size
    if (suffix) texBytesLo += b; else texBytes += b
  }
}
console.log('texture sheets', (texBytes / 1e6).toFixed(1), 'MB hi,', (texBytesLo / 1e6).toFixed(1), 'MB lo')

// ---------- top-down map + nav raster ----------
const NAV = 2
const navW = Math.ceil((bounds.max[0] - bounds.min[0] + 200) / NAV), navH = Math.ceil((bounds.max[2] - bounds.min[2] + 200) / NAV)
const navX0 = bounds.min[0] - 100, navZ0 = bounds.min[2] - 100
const navTop = new Float32Array(navW * navH).fill(-1e9)
const navSurf = new Uint8Array(navW * navH).fill(255)
const wallLo = new Float32Array(navW * navH).fill(1e9)
const wallHi = new Float32Array(navW * navH).fill(-1e9)
function wallSample(ax, ay, az, bx, by, bz, cx, cy, cz) {
  const n = Math.min(40, Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az)) / 0.9)))
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const u = i / n, v = j / n
    const x = ax + (bx - ax) * u + (cx - ax) * v, y = ay + (by - ay) * u + (cy - ay) * v, z = az + (bz - az) * u + (cz - az) * v
    const px = Math.floor((x - navX0) / NAV), pz = Math.floor((z - navZ0) / NAV)
    if (px < 0 || pz < 0 || px >= navW || pz >= navH) continue
    const o = pz * navW + px
    if (y < wallLo[o]) wallLo[o] = y
    if (y > wallHi[o]) wallHi[o] = y
  }
}
const MAPRES = 1.5
const mapW = Math.ceil(navW * NAV / MAPRES), mapH = Math.ceil(navH * NAV / MAPRES)
const mapTop = new Float32Array(mapW * mapH).fill(-1e9)
const mapRGB = new Uint8Array(mapW * mapH * 3)
for (let i = 0; i < mapW * mapH; i++) { mapRGB[i * 3] = 22; mapRGB[i * 3 + 1] = 58; mapRGB[i * 3 + 2] = 84 }
function raster(ax, ay, az, bx, by, bz, cx, cy, cz, res, x0, z0, W, H, cb) {
  const minx = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / res)), maxx = Math.min(W - 1, Math.floor((Math.max(ax, bx, cx) - x0) / res))
  const minz = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / res)), maxz = Math.min(H - 1, Math.floor((Math.max(az, bz, cz) - z0) / res))
  const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
  if (Math.abs(den) < 1e-9) return
  for (let pz = minz; pz <= maxz; pz++) for (let px = minx; px <= maxx; px++) {
    const wx = x0 + (px + 0.5) * res, wz = z0 + (pz + 0.5) * res
    const l1 = ((bz - cz) * (wx - cx) + (cx - bx) * (wz - cz)) / den, l2 = ((cz - az) * (wx - cx) + (ax - cx) * (wz - cz)) / den, l3 = 1 - l1 - l2
    if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue
    cb(pz * W + px, l1 * ay + l2 * by + l3 * cy)
  }
}
const sat = (c, k) => { const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return c.map(v => Math.max(0, Math.min(255, l + (v - l) * k))) }

// ---------- tiles ----------
const manifestTiles = []
let totV = 0, totI = 0, totBytes = 0, totSrcV = 0
const sortedTiles = [...tiles.values()].sort((a, b) => a.iz - b.iz || a.ix - b.ix)
for (const tile of sortedTiles) {
  const byStrip = new Map()
  for (const p of tile.prims) {
    const t = tex.get(p.tex)
    if (!byStrip.has(t.strip)) byStrip.set(t.strip, [])
    byStrip.get(t.strip).push(p)
  }
  const tmin = [1e9, 1e9, 1e9], tmax = [-1e9, -1e9, -1e9]
  const batches = []
  const blobs = []
  let blobOff = 0
  for (const [stripId, plist] of [...byStrip.entries()].sort((a, b) => a[0] - b[0])) {
    const bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9]
    for (const p of plist) for (let k = 0; k < 3; k++) { bmin[k] = Math.min(bmin[k], p.min[k] + OFF[k]); bmax[k] = Math.max(bmax[k], p.max[k] + OFF[k]) }
    const ext = Math.max(bmax[0] - bmin[0], bmax[1] - bmin[1], bmax[2] - bmin[2])
    const step = Math.max(1 / 64, ext / 65000)
    const map = new Map()
    const vx = [], idx = []
    for (const p of plist) {
      const t = tex.get(p.tex)
      const pos = rd(p.pos, p.vcount * 3, Float32Array), nrm = rd(p.nrm, p.vcount * 3, Float32Array), uv = rd(p.uv, p.vcount * 2, Float32Array), ind = rd(p.idx, p.icount, Uint32Array)
      totSrcV += p.vcount
      let umin = Infinity, vmin = Infinity
      for (let i = 0; i < p.vcount; i++) { umin = Math.min(umin, uv[i * 2]); vmin = Math.min(vmin, uv[i * 2 + 1]) }
      const us = Math.floor(umin), vs = Math.floor(vmin)
      const local = new Uint32Array(p.vcount)
      const avg = sat(t.avg, 1.25)
      for (let i = 0; i < p.vcount; i++) {
        const qx = Math.round((pos[i * 3] + OFF[0] - bmin[0]) / step), qy = Math.round((pos[i * 3 + 1] + OFF[1] - bmin[1]) / step), qz = Math.round((pos[i * 3 + 2] + OFF[2] - bmin[2]) / step)
        let nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2]
        if (!(nx * nx + ny * ny + nz * nz > 0.25)) { nx = 0; ny = 1; nz = 0 }
        const qnx = Math.round(nx * 127), qny = Math.round(ny * 127), qnz = Math.round(nz * 127)
        const u = Math.round((uv[i * 2] - us) * 2048) / 2048, v = Math.round((uv[i * 2 + 1] - vs) * 2048) / 2048
        const key = `${qx},${qy},${qz},${qnx},${qny},${qnz},${u},${v},${t.layer}`
        let id = map.get(key)
        if (id === undefined) { id = vx.length; map.set(key, id); vx.push([qx, qy, qz, t.layer, qnx, qny, qnz, u, v]) }
        local[i] = id
      }
      for (let i = 0; i < ind.length; i += 3) {
        const a = local[ind[i]], b = local[ind[i + 1]], c = local[ind[i + 2]]
        if (a === b || b === c || a === c) continue
        idx.push(a, b, c)
        if (t.collide) {
          const A = ind[i] * 3, B = ind[i + 1] * 3, Cc = ind[i + 2] * 3
          const ax = pos[A] + OFF[0], ay = pos[A + 1] + OFF[1], az = pos[A + 2] + OFF[2]
          const bx = pos[B] + OFF[0], by = pos[B + 1] + OFF[1], bz = pos[B + 2] + OFF[2]
          const cx = pos[Cc] + OFF[0], cy = pos[Cc + 1] + OFF[1], cz = pos[Cc + 2] + OFF[2]
          const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az
          const ny = uz * wx - ux * wz, nl = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx) || 1
          if (Math.abs(ny) / nl < 0.5) wallSample(ax, ay, az, bx, by, bz, cx, cy, cz)
        }
        if (!t.veg && t.mode !== 'cutout') {
          const A = ind[i] * 3, B = ind[i + 1] * 3, Cc = ind[i + 2] * 3
          const ax = pos[A] + OFF[0], ay = pos[A + 1] + OFF[1], az = pos[A + 2] + OFF[2]
          const bx = pos[B] + OFF[0], by = pos[B + 1] + OFF[1], bz = pos[B + 2] + OFF[2]
          const cx = pos[Cc] + OFF[0], cy = pos[Cc + 1] + OFF[1], cz = pos[Cc + 2] + OFF[2]
          const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az
          const ny = uz * wx - ux * wz, nl = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx) || 1
          const upness = Math.abs(ny) / nl
          const sh = 0.62 + 0.38 * upness
          raster(ax, ay, az, bx, by, bz, cx, cy, cz, MAPRES, navX0, navZ0, mapW, mapH, (o, y) => {
            if (y > mapTop[o]) { mapTop[o] = y; mapRGB[o * 3] = avg[0] * sh; mapRGB[o * 3 + 1] = avg[1] * sh; mapRGB[o * 3 + 2] = avg[2] * sh }
          })
          if (upness > 0.5) raster(ax, ay, az, bx, by, bz, cx, cy, cz, NAV, navX0, navZ0, navW, navH, (o, y) => {
            if (y > navTop[o]) { navTop[o] = y; navSurf[o] = t.surf }
          })
        }
      }
    }
    if (!idx.length) continue
    const indices = new Uint32Array(idx)
    const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true)
    const STRIDE = 20
    const vbuf = new ArrayBuffer(unique * STRIDE), dv = new DataView(vbuf)
    for (let i = 0; i < vx.length; i++) {
      const j = remap[i]
      if (j === 0xffffffff) continue
      const v = vx[i], o = j * STRIDE
      dv.setUint16(o, v[0], true); dv.setUint16(o + 2, v[1], true); dv.setUint16(o + 4, v[2], true); dv.setUint16(o + 6, v[3], true)
      dv.setInt8(o + 8, v[4]); dv.setInt8(o + 9, v[5]); dv.setInt8(o + 10, v[6]); dv.setInt8(o + 11, 0)
      dv.setFloat32(o + 12, v[7], true); dv.setFloat32(o + 16, v[8], true)
    }
    const encV = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(vbuf), unique, STRIDE)
    const encI = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(indices.buffer), indices.length, 4)
    const b = { strip: stripId, vcount: unique, icount: indices.length, origin: bmin.map(v => +v.toFixed(3)), step, vOff: blobOff, vLen: encV.length }
    blobs.push(encV); blobOff += encV.length
    b.iOff = blobOff; b.iLen = encI.length
    blobs.push(encI); blobOff += encI.length
    batches.push(b)
    totV += unique; totI += indices.length
    for (let k = 0; k < 3; k++) { tmin[k] = Math.min(tmin[k], bmin[k]); tmax[k] = Math.max(tmax[k], bmax[k]) }
  }
  if (!batches.length) continue
  const head = Buffer.from(JSON.stringify({ batches }))
  const pad = (4 - (head.length % 4)) % 4
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad)
  const raw = Buffer.concat([len, head, Buffer.alloc(pad, 0x20), ...blobs.map(u => Buffer.from(u.buffer, u.byteOffset, u.byteLength))])
  const gz = zlib.gzipSync(raw, { level: 9 })
  const file = `tiles/${tile.key}.bin`
  fs.writeFileSync(OUT + file, gz)
  totBytes += gz.length
  manifestTiles.push({ k: tile.key, b: [...tmin.map(v => Math.floor(v)), ...tmax.map(v => Math.ceil(v))], s: batches.map(b => b.strip), n: gz.length })
}
console.log('geometry', totSrcV, 'source verts ->', totV, 'verts,', totI / 3, 'tris,', (totBytes / 1e6).toFixed(1), 'MB gz in', manifestTiles.length, 'tiles')

// Collidable triangles are derived at load time from strips[].solid of each triangle's layer.
const manifest = {
  v: VERSION, tile: TILE, sea: 0, bounds,
  map: { file: 'map.webp', minX: navX0, minZ: navZ0, maxX: navX0 + navW * NAV, maxZ: navZ0 + navH * NAV },
  nav: { file: 'nav.png', x0: navX0, z0: navZ0, res: NAV, w: navW, h: navH, yScale: 8, yBias: 64 },
  strips: strips.map(s => ({
    size: s.size, cols: s.cols, n: s.tex.length, cutout: s.cutout,
    surf: s.tex.map(t => t.surf), solid: s.tex.map(t => t.collide ? 1 : 0),
    avg: s.tex.map(t => (t.avg[0] << 16) | (t.avg[1] << 8) | t.avg[2]),
  })),
  tiles: manifestTiles,
}
fs.writeFileSync(OUT + 'manifest.json', JSON.stringify(manifest))

// map image: soften, add coast shading
await sharp(mapRGB, { raw: { width: mapW, height: mapH, channels: 3 } }).webp({ quality: 86 }).toFile(OUT + 'map.webp')
// street level per 32 m block (same rule as Nav.js), then flag cells that hold a wall, fence or trunk at body height
const BL = 16, bw = Math.ceil(navW / BL), bh = Math.ceil(navH / BL)
const level = new Float32Array(bw * bh).fill(NaN)
for (let bz = 0; bz < bh; bz++) for (let bx = 0; bx < bw; bx++) {
  const tmp = []
  let low = Infinity
  for (let z = bz * BL; z < Math.min(navH, (bz + 1) * BL); z++) for (let x = bx * BL; x < Math.min(navW, (bx + 1) * BL); x++) {
    const i = z * navW + x
    if (navTop[i] < -1e8) continue
    if (navTop[i] < low) low = navTop[i]
    const sf = navSurf[i]
    if (sf === 1 || sf === 2 || sf === 7 || sf === 3 || sf === 4) tmp.push(navTop[i])
  }
  if (tmp.length > 6) { tmp.sort((a, b) => a - b); level[bz * bw + bx] = tmp[tmp.length >> 2] } else if (low < Infinity) level[bz * bw + bx] = low
}
let walls = 0
const navImg = Buffer.alloc(navW * navH * 3)
for (let i = 0; i < navW * navH; i++) {
  const has = navTop[i] > -1e8
  const lv = level[Math.floor(Math.floor(i / navW) / BL) * bw + Math.floor((i % navW) / BL)]
  const wall = has && wallHi[i] > lv + 0.55 && wallLo[i] < lv + 1.7
  if (wall) walls++
  navImg[i * 3] = has ? (navSurf[i] | (wall ? 0x40 : 0)) : 255
  const h = has ? Math.max(0, Math.min(65535, Math.round((navTop[i] + 64) * 8))) : 0
  navImg[i * 3 + 1] = h >> 8; navImg[i * 3 + 2] = h & 255
}
await sharp(navImg, { raw: { width: navW, height: navH, channels: 3 } }).png({ compressionLevel: 9 }).toFile(OUT + 'nav.png')
fs.writeFileSync(C + 'texnames.json', JSON.stringify(strips.map(s => s.tex.map(t => t.names[0]))))
const du = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? du(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0)
console.log('wall cells', walls)
console.log('public/world total', (du(OUT) / 1e6).toFixed(1), 'MB; map', mapW, 'x', mapH, 'nav', navW, 'x', navH)
