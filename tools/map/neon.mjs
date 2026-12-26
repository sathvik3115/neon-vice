// Finds every neon sign and lit board in the cached map geometry, with the colour of its light, and writes
// src/world/materials/signs.js: [x, y, z, '#rgb', strength]. The game bakes them into a light map.
// usage: node tools/map/neon.mjs   (after build.mjs and layers.mjs; same frame as lamps.mjs)
import fs from 'node:fs'
import sharp from 'sharp'

const C = new URL('./.cache/', import.meta.url).pathname, ROOT = new URL('../../', import.meta.url).pathname, OUT = ROOT + 'public/world/'
const read = (f) => JSON.parse(fs.readFileSync(f))
const prims = read(C + 'prims.json'), texinfo = read(C + 'texinfo.json'), manifest = read(OUT + 'manifest.json'), names = read(C + 'texnames.json'), layers = read(OUT + 'layers.json')
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => { const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT); fs.readSync(fd, b, 0, b.length, off); return new T(b.buffer, b.byteOffset, n) }
const tex = new Map(texinfo.map((t) => [t.sha, t]))
const land = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }
let seaY = 0, seaW = 0
for (const p of prims) {
  const t = tex.get(p.tex)
  if (!t || (p.min[2] + p.max[2]) / 2 > 2100) continue
  if (/WATERCLEAR/i.test(t.names.join('|'))) { const w = (p.max[0] - p.min[0]) * (p.max[2] - p.min[2]); seaY += ((p.min[1] + p.max[1]) / 2) * w; seaW += w; continue }
  if (t.lowA > 0.97) continue
  for (let k = 0; k < 3; k++) { land.min[k] = Math.min(land.min[k], p.min[k]); land.max[k] = Math.max(land.max[k], p.max[k]) }
}
seaY /= seaW
const OFF = [-Math.round((land.min[0] + land.max[0]) / 20) * 10, -seaY, -Math.round((land.min[2] + land.max[2]) / 20) * 10]
for (let k = 0; k < 3; k++) if (Math.abs(land.min[k] + OFF[k] - manifest.bounds.min[k]) > 0.11) throw new Error('world frame does not match manifest.json')

// colour of the light a sign gives: its bright, strong colours count, dark ground does not
const glow = new Map()
for (const [i, s] of manifest.strips.entries()) {
  const row = layers.strips[i].split('|').map((l) => l.split(' ').map(Number)), want = row.map((l, j) => [l, j]).filter(([l]) => l[0] === 4 || l[0] === 5)
  if (!want.length) continue
  const { data, info } = await sharp(`${OUT}tex/s${i}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (const [[kind, amount], j] of want) {
    const z = s.size, ox = (j % s.cols) * z, oy = Math.floor(j / s.cols) * z, sum = [0, 0, 0]
    let w = 0, bright = 0
    for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) {
      const o = ((oy + y) * info.width + ox + x) * 4
      if (data[o + 3] < 128) continue
      const c = [0, 1, 2].map((q) => (data[o + q] / 255) ** 2.2), hi = Math.max(...c), k = hi * hi * (0.15 + (hi - Math.min(...c)))
      for (let q = 0; q < 3; q++) sum[q] += c[q] * k
      w += k; bright += hi
    }
    const m = Math.max(...sum) / (w || 1) || 1
    glow.set(names[i][j], { kind, amount: amount / 255, c: sum.map((v) => v / (w || 1) / m), bright: bright / (z * z) })
  }
}

const signs = []
for (const p of prims) {
  const g = (tex.get(p.tex)?.names || []).map((n) => glow.get(n)).find(Boolean)
  if (!g || (g.kind === 5 && g.amount < 0.6) || (p.min[2] + p.max[2]) / 2 > 2100) continue
  const pos = rd(p.pos, p.vcount * 3, Float32Array), ind = rd(p.idx, p.icount, Uint32Array)
  // triangles of one sign lie together: gather them in squares of 5 m
  const by = new Map()
  for (let i = 0; i < ind.length; i += 3) {
    const v = [0, 1, 2].map((k) => [0, 1, 2].map((a) => pos[ind[i + k] * 3 + a] + OFF[a])), mid = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3)
    const e = v[1].map((q, a) => q - v[0][a]), f = v[2].map((q, a) => q - v[0][a]), area = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2
    if (area < 0.02) continue
    const k = mid.map((q) => Math.floor(q / 5)).join()
    const s = by.get(k) || by.set(k, { a: 0, m: [0, 0, 0] }).get(k)
    s.a += area
    for (let a = 0; a < 3; a++) s.m[a] += mid[a] * area
  }
  for (const s of by.values()) {
    if (s.a < 0.4) continue
    const [x, y, z] = s.m.map((v) => v / s.a)
    if (signs.some((o) => Math.abs(o[0] - x) < 2 && Math.abs(o[1] - y) < 2 && Math.abs(o[2] - z) < 2)) continue
    const power = Math.min(1, Math.sqrt(s.a / 12) * (0.35 + g.bright * 1.4) * (g.kind === 4 ? 1.25 : 0.8))
    if (power < 0.12) continue
    signs.push([+x.toFixed(1), +y.toFixed(1), +z.toFixed(1), '#' + g.c.map((v) => Math.round(Math.min(1, v) * 15).toString(16)).join(''), +power.toFixed(2)])
  }
}
fs.writeFileSync(ROOT + 'src/world/materials/signs.js', `// Written by tools/map/neon.mjs: every neon sign and lit board, [x, y, z, colour of its light, strength].\nexport const SIGNS = ${JSON.stringify(signs).replace(/\],\[/g, '],\n  [')}\n`)
const box = [0, 2].map((a) => [Math.min(...signs.map((s) => s[a])), Math.max(...signs.map((s) => s[a]))])
console.log(signs.length, 'signs', JSON.stringify(box), fs.statSync(ROOT + 'src/world/materials/signs.js').size, 'bytes')
