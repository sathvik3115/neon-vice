// Finds every street lamp, wall light and beacon in the cached map geometry and writes public/world/lamps.json.
// Each lamp is [type, x, y, z, groundY, yaw] in world metres; y is the glass, groundY the foot of the post.
// Type 'post' marks kerbs the map left dark: the game draws a post there, its arm pointing along yaw.
// usage: node tools/map/lamps.mjs   (needs tools/map/.cache, see extract.mjs and analyse.mjs)
import fs from 'node:fs'
import sharp from 'sharp'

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
function pieces(re) {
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
      if (!c) by.set(r, c = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], tris: 0 })
      c.tris += 1 / 3
      for (let a = 0; a < 3; a++) { const w = pos[v * 3 + a] + OFF[a]; c.min[a] = Math.min(c.min[a], w); c.max[a] = Math.max(c.max[a], w) }
    }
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
const iron = pieces(/^(LAMPOST_16CLR|LAMPPOST|LAMPPOSTDETAIL)$/)
const posts = iron.filter(c => c.h > 1.5 && c.w < 4.5)
const TYPES = ['street', 'globe', 'high', 'wall', 'spot', 'pole', 'post']
const lamps = []
function add(type, list) {
  for (const c of list) {
    const x = (c.min[0] + c.max[0]) / 2, y = c.min[1], z = (c.min[2] + c.max[2]) / 2
    if (lamps.some(l => Math.abs(l.x - x) < 0.5 && Math.abs(l.z - z) < 0.5 && Math.abs(l.y - y) < 1)) continue
    let foot = Infinity
    if (type !== 'wall' && type !== 'spot') for (const p of posts) {
      const dx = Math.max(p.min[0] - x, 0, x - p.max[0]), dz = Math.max(p.min[2] - z, 0, z - p.max[2])
      if (dx * dx + dz * dz < 9 && p.min[1] < y && y - p.min[1] < 16) foot = Math.min(foot, p.min[1])
    }
    lamps.push({ type, x, y: type === 'globe' ? (c.min[1] + c.max[1]) / 2 : y, z, foot: foot === Infinity ? null : foot })
  }
}
const post16 = pieces(/^LAMPOST_16CLR$/)
add('street', pieces(/^LAMPHEAD$/))
add('street', post16.filter(c => c.tris === 12 && near(c.h, 0.1, 0.35) && near(c.w, 0.4, 1.4)))
add('globe', post16.filter(c => c.tris === 20 && near(c.h, 0.4, 0.8) && near(c.w, 0.4, 1.4)))
add('high', post16.filter(c => c.tris === 18 && near(c.h, 0.8, 1.2) && near(c.w, 1.4, 2.6)))
add('wall', pieces(/^DT_BULKHEAD_LIGHT1$/).filter(c => c.tris === 33 && near(c.h, 0.6, 1.3)))
add('wall', pieces(/^(LIGHTTOP1)$/).filter(c => c.w < 1.4 && c.h < 0.4))
add('spot', pieces(/^(CEILINGSPOT1_64|DT_STRIPLIGHT|STRIPLIGHTS)$/).filter(c => c.w < 5))
// districts without street lamps get a bulb on their telegraph poles, unless a real lamp is close by
for (const c of pieces(/^TELEPOLE128$/)) {
  if (!near(c.h, 9, 15) || c.w > 1) continue
  const x = (c.min[0] + c.max[0]) / 2, z = (c.min[2] + c.max[2]) / 2
  if (lamps.some(l => (l.x - x) ** 2 + (l.z - z) ** 2 < (l.type === 'pole' ? 14 : 24) ** 2)) continue
  lamps.push({ type: 'pole', x, y: c.min[1] + 7.2, z, foot: c.min[1] })
}

// kerbs that are still dark: walk the navigation grid and drop a post wherever no light is near
const N = manifest.nav
const px = await sharp(OUT + N.file).removeAlpha().raw().toBuffer()
const surf = (i) => (px[i * 3] === 255 ? 255 : px[i * 3] & 0x3f), wall = (i) => px[i * 3] !== 255 && (px[i * 3] & 0x40) !== 0
const height = (i) => ((px[i * 3 + 1] << 8) | px[i * 3 + 2]) / N.yScale - N.yBias
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const kerbs = []
for (let cz = 4; cz < N.h - 4; cz++) for (let cx = 4; cx < N.w - 4; cx++) {
  const i = cz * N.w + cx
  if (surf(i) !== 2 && surf(i) !== 0 && surf(i) !== 3) continue
  const y = height(i)
  if (y < 1 || y > 24) continue
  for (const [dx, dz] of DIRS) {
    // road for 6 m on one side, open pavement for 2 m on the other, all level
    let ok = true
    for (let k = -1; k <= 3 && ok; k++) for (let s = -1; s <= 1 && ok; s++) {
      const j = (cz + dz * k + dx * s) * N.w + cx + dx * k + dz * s
      if (wall(j) || surf(j) === 255 || Math.abs(height(j) - y) > 0.4 || (k > 0) !== (surf(j) === 1)) ok = false
    }
    if (ok) { kerbs.push({ cx, cz, dx, dz, y, pave: surf(i) === 2 }); break }
  }
}
kerbs.sort((a, b) => b.pave - a.pave)
for (const k of kerbs) {
  const x = N.x0 + (k.cx + 0.5 + k.dx * 0.1) * N.res, z = N.z0 + (k.cz + 0.5 + k.dz * 0.1) * N.res
  if (lamps.some(l => (l.x - x) ** 2 + (l.z - z) ** 2 < 32 ** 2)) continue
  lamps.push({ type: 'post', x: x + k.dx * 1.7, y: k.y + 7, z: z + k.dz * 1.7, foot: k.y, yaw: Math.atan2(k.dx, k.dz) })
}

const r = (v) => Math.round(v * 10) / 10
const beacon = pieces(/^LIGHTGLASS$/).map(c => ({ x: r((c.min[0] + c.max[0]) / 2), y: r((c.min[1] + c.max[1]) / 2), z: r((c.min[2] + c.max[2]) / 2) }))
lamps.sort((a, b) => a.z - b.z || a.x - b.x)
const count = {}
for (const l of lamps) count[l.type] = (count[l.type] || 0) + 1
fs.writeFileSync(OUT + 'lamps.json', JSON.stringify({ v: manifest.v, types: TYPES, beacon, lamps: lamps.map(l => [TYPES.indexOf(l.type), r(l.x), r(l.y), r(l.z), l.foot === null ? null : r(l.foot), ...(l.yaw === undefined ? [] : [+l.yaw.toFixed(2)])]) }))
console.log('lamps', lamps.length, count, 'no post', lamps.filter(l => l.foot === null).length, 'beacon', beacon)
