import fs from 'node:fs'
import sharp from 'sharp'
const C = new URL('./.cache/', import.meta.url).pathname
const prims = JSON.parse(fs.readFileSync(C + 'prims.json'))
const texs = JSON.parse(fs.readFileSync(C + 'textures.json'))
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => { const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT); fs.readSync(fd, b, 0, b.length, off); return new T(b.buffer, b.byteOffset, n) }
const info = new Map()
for (const t of texs) {
  const { data, info: im } = await sharp(`${C}tex/${t.sha}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  let r = 0, g = 0, b = 0, w = 0, lowA = 0, midA = 0
  for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]; r += data[i] * a; g += data[i + 1] * a; b += data[i + 2] * a; w += a; if (a < 128) lowA++; else if (a < 250) midA++ }
  const px = data.length / 4
  info.set(t.sha, { ...t, w: im.width, h: im.height, avg: w ? [r / w, g / w, b / w].map(Math.round) : [128, 128, 128], lowA: lowA / px, midA: midA / px, area: 0, prims: 0, up: 0 })
}
// usage area + top-down image
const X0 = -2800, Z0 = -2050, RES = 2.5, W = 1300, H = 1600
const hgt = new Float32Array(W * H).fill(-1e9); const rgb = new Uint8Array(W * H * 3).fill(20)
const ys = []
const out = []
for (const p of prims) {
  const pos = rd(p.pos, p.vcount * 3, Float32Array), idx = rd(p.idx, p.icount, Uint32Array)
  const ti = info.get(p.tex); if (!ti) continue
  ti.prims++
  const cx = (p.min[0] + p.max[0]) / 2, cz = (p.min[2] + p.max[2]) / 2
  if (cx < -2750 || cx > 400 || cz < -2000 || cz > 1900) out.push([p.chunk, ti.names[0], p.min, p.max])
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], bx = pos[b], by = pos[b + 1], bz = pos[b + 2], cx2 = pos[c], cy = pos[c + 1], cz2 = pos[c + 2]
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx2 - ax, vy = cy - ay, vz = cz2 - az
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const ar = Math.hypot(nx, ny, nz) / 2; ti.area += ar; if (Math.abs(ny) / (2 * ar || 1) > 0.7) ti.up += ar
    // raster
    const minx = Math.max(0, Math.floor((Math.min(ax, bx, cx2) - X0) / RES)), maxx = Math.min(W - 1, Math.floor((Math.max(ax, bx, cx2) - X0) / RES))
    const minz = Math.max(0, Math.floor((Math.min(az, bz, cz2) - Z0) / RES)), maxz = Math.min(H - 1, Math.floor((Math.max(az, bz, cz2) - Z0) / RES))
    const den = (bz - cz2) * (ax - cx2) + (cx2 - bx) * (az - cz2); if (Math.abs(den) < 1e-9) continue
    for (let pz = minz; pz <= maxz; pz++) for (let px = minx; px <= maxx; px++) {
      const wx = X0 + (px + 0.5) * RES, wz = Z0 + (pz + 0.5) * RES
      const l1 = ((bz - cz2) * (wx - cx2) + (cx2 - bx) * (wz - cz2)) / den, l2 = ((cz2 - az) * (wx - cx2) + (ax - cx2) * (wz - cz2)) / den, l3 = 1 - l1 - l2
      if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) continue
      const y = l1 * ay + l2 * by + l3 * cy, o = pz * W + px
      if (y > hgt[o]) { hgt[o] = y; const sh = 0.55 + 0.45 * Math.abs(ny) / (2 * ar || 1); rgb[o * 3] = ti.avg[0] * sh; rgb[o * 3 + 1] = ti.avg[1] * sh; rgb[o * 3 + 2] = ti.avg[2] * sh }
    }
  }
}
await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).png().toFile('tools/preview/out/map-top.png')
// height image
const hi = new Uint8Array(W * H); for (let i = 0; i < hi.length; i++) hi[i] = hgt[i] < -1e8 ? 0 : Math.max(1, Math.min(255, (hgt[i] + 60) * 1.2))
await sharp(hi, { raw: { width: W, height: H, channels: 1 } }).png().toFile('tools/preview/out/map-height.png')
const hs = []; for (let i = 0; i < hgt.length; i += 7) if (hgt[i] > -1e8) hs.push(hgt[i]); hs.sort((a, b) => a - b)
console.log('height percentiles', [0, 0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99, 1].map(q => hs[Math.min(hs.length - 1, Math.floor(q * hs.length))].toFixed(1)).join(' '))
console.log('outliers', out.length, JSON.stringify(out.slice(0, 12)))
const list = [...info.values()]
fs.writeFileSync(C + 'texinfo.json', JSON.stringify(list))
const fmt = t => `${t.names.join('|').slice(0, 44).padEnd(44)} ${t.w}x${t.h} area=${Math.round(t.area)} up=${Math.round(100 * t.up / (t.area || 1))}% lowA=${(t.lowA * 100).toFixed(0)}% midA=${(t.midA * 100).toFixed(0)}% rgb=${t.avg}`
console.log('--- top 60 by area'); list.sort((a, b) => b.area - a.area).slice(0, 60).forEach(t => console.log(fmt(t)))
const al = list.filter(t => t.lowA > 0.005 || t.midA > 0.02)
console.log('--- alpha textures', al.length); al.sort((a, b) => b.area - a.area).forEach(t => console.log(fmt(t)))
const multi = list.filter(t => t.names.length > 1).length
console.log('textures with >1 name', multi, 'unused', list.filter(t => !t.prims).length)
