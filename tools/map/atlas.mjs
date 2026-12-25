// Stage 2 of the street map: turns the one metre raster and the road graph into outlines, streets and names.
// Writes public/world/atlas.json for src/ui/map/. Run atlas-raster.mjs first (it needs the cache of extract.mjs).
// usage: node tools/map/atlas.mjs
import fs from 'node:fs'
import zlib from 'node:zlib'
import crypto from 'node:crypto'
import { rings, simple, line, area, open, close, grow, shrink, drop } from './atlas-lib.mjs'
import { streets } from './atlas-streets.mjs'
import { nameOf, classOf, PLACES, DISTRICTS } from './atlas-names.mjs'

const C = new URL('./.cache/', import.meta.url).pathname
const { x0, z0, w: W, h: H, K } = JSON.parse(fs.readFileSync(C + 'atlas.json'))
const N = W * H, raw = fs.readFileSync(C + 'atlas.bin')
const top = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + N * 4))
const cls = new Uint8Array(raw.subarray(N * 8))
const Q = 2 // steps in a metre
const cell = (x, z) => Math.floor(z - z0) * W + Math.floor(x - x0)

// ---- street level: a low height per block, spread over the blocks without one
const B = 32, bw = Math.ceil(W / B), bh = Math.ceil(H / B), level = new Float32Array(bw * bh).fill(NaN)
for (let bz = 0; bz < bh; bz++) for (let bx = 0; bx < bw; bx++) {
  const l = []
  for (let z = bz * B; z < Math.min(H, bz * B + B); z += 2) for (let x = bx * B; x < Math.min(W, bx * B + B); x += 2) { const o = z * W + x; if (cls[o] !== 255 && cls[o] !== K.other && top[o] > -0.2) l.push(top[o]) }
  if (l.length > 12) { l.sort((a, b) => a - b); level[bz * bw + bx] = l[Math.floor(l.length * 0.2)] }
}
for (let pass = 0; pass < 6; pass++) { const c = level.slice(); for (let z = 0; z < bh; z++) for (let x = 0; x < bw; x++) if (Number.isNaN(c[z * bw + x])) { let s = 0, n = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = x + dx >= 0 && x + dx < bw && z + dz >= 0 && z + dz < bh ? c[(z + dz) * bw + x + dx] : NaN; if (!Number.isNaN(v)) { s += v; n++ } } if (n) level[z * bw + x] = s / n } }
// a block that is all roofs takes the lowest of its neighbours
const base = (o) => { const bx = Math.floor((o % W) / B), bz = Math.floor(Math.floor(o / W) / B); let m = level[bz * bw + bx]; if (Number.isNaN(m)) m = 4; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = level[(bz + dz) * bw + bx + dx]; if (v < m && v > m - 40) m = Math.min(m, Math.max(v, 0.5)) } return m }

// ---- roads and bridges
const { R, lines, list } = streets()
const over = (x, z) => { const o = cell(x, z); return o < 0 || o >= N || cls[o] === 255 || top[o] < -0.2 }
const bridge = new Uint8Array(N)
const spans = lines.map((p, i) => p.map(([x, z], k) => {
  const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, w = R.edges[i].width / 2
  return [16, 26].every((d) => over(x + nx * (w + d), z + nz * (w + d)) || over(x - nx * (w + d), z - nz * (w + d))) && [16, 26].filter((d) => over(x + nx * (w + d), z + nz * (w + d)) && over(x - nx * (w + d), z - nz * (w + d))).length > 0
}))
lines.forEach((p, i) => { const s = spans[i]; for (let k = 0; k < p.length; k++) { if (!s[k]) continue; const r = R.edges[i].width / 2 + 11; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r) { const o = cell(p[k][0] + dx, p[k][1] + dz); if (o >= 0 && o < N) bridge[o] = 1 } } })

// ---- masks
const mask = (f) => { const m = new Uint8Array(N); for (let o = 0; o < N; o++) if (f(cls[o], top[o], o)) m[o] = 1; return m }
const dry = (c, y) => c !== 255 && c !== K.water && y > -0.2
let land = mask((c, y, o) => dry(c, y) && !bridge[o])
// jetties and the wires over the water are not land
const wide = open(close(land, W, H, 2), W, H, 5)
const thin = new Uint8Array(N); for (let o = 0; o < N; o++) thin[o] = land[o] && !wide[o] && !bridge[o] ? 1 : 0
drop(wide, W, H, 260); drop(wide, W, H, 700, 0)
land = wide
const near = grow(land, W, H, 3)
const shallow = drop(drop(close(mask((c, y, o) => c !== 255 && !bridge[o] && y <= 0.4 && y > -9 && (c === K.sand || c === K.dirt || c === K.grass) || near[o]), W, H, 6), W, H, 900), W, H, 5000, 0)
const soft = (m, r, min) => drop(drop(open(close(m, W, H, r), W, H, r), W, H, min), W, H, min, 0)
const on = (m) => { for (let o = 0; o < N; o++) if (!land[o]) m[o] = 0; return m }

// ---- buildings: cells well above the street, split where the roof makes a step
const built = mask((c, y, o) => c !== 255 && !bridge[o] && c !== K.road && c !== K.runway && c !== K.fairway && c !== K.green && c !== K.path && y - base(o) > (c === K.sand || c === K.dirt || c === K.grass ? 9 : 2.7))
{ const o2 = drop(open(built, W, H, 1), W, H, 28); built.set(o2) }
const lab = new Int32Array(N).fill(-1), regions = []
{
  const st = new Int32Array(N)
  for (let s = 0; s < N; s++) {
    if (!built[s] || lab[s] >= 0) continue
    const id = regions.length, r = { n: 0, y: 0, cells: [] }
    let k = 0
    st[k++] = s; lab[s] = id
    while (k) { const c = st[--k]; r.n++; r.y += top[c]; r.cells.push(c); for (const d of [1, -1, W, -W]) { const q = c + d; if (q < 0 || q >= N || !built[q] || lab[q] >= 0 || Math.abs(top[q] - top[c]) > 2.2) continue; lab[q] = id; st[k++] = q } }
    r.y /= r.n; regions.push(r)
  }
  // small pieces join the neighbour they touch most
  const order = regions.map((_, i) => i).sort((a, b) => regions[a].n - regions[b].n)
  for (const i of order) {
    const r = regions[i]
    if (r.n >= 90) break
    const touch = new Map()
    for (const c of r.cells) for (const d of [1, -1, W, -W]) { const q = lab[c + d]; if (q >= 0 && q !== i) touch.set(q, (touch.get(q) || 0) + 1) }
    let best = -1, n = 0
    for (const [q, v] of touch) if (v > n) { n = v; best = q }
    if (best < 0) continue
    const t = regions[best]
    for (const c of r.cells) { lab[c] = best; t.cells.push(c) }
    t.y = (t.y * t.n + r.y * r.n) / (t.n + r.n); t.n += r.n; r.n = 0; r.cells = []
  }
}

// ---- outlines
const total = {}
const trace = (name, m, tol, min) => {
  const l = rings(m, W, H).filter((r) => Math.abs(area(r)) >= min).map((r) => simple(r, tol)).filter((r) => r.length > 2)
  total[name] = l
  return l
}
const out = { v: 1, x: Math.round(x0 * 10) / 10, z: Math.round(z0 * 10) / 10, w: W, h: H, q: Q, areas: {}, b: [], s: [], n: {} }
const code = (r) => { const o = []; let x = 0, y = 0; for (const p of r) { const a = Math.round(p[0] * Q), b = Math.round(p[1] * Q); o.push(a - x, b - y); x = a; y = b } return o }
const put = (name, m, tol, min) => { out.areas[name] = trace(name, m, tol, min).map(code) }

const flat = (c, y, o) => !built[o]
put('shallow', shallow, 5, 900)
put('land', land, 1.6, 200)
put('sand', on(grow(soft(mask((c) => c === K.sand), 3, 260), W, H, 4)), 2.2, 300) // a little under what lies beside it
put('grass', on(grow(soft(mask((c, y, o) => (c === K.grass || c === K.fairway || c === K.green) && flat(c, y, o)), 2, 160), W, H, 1)), 1.8, 160)
put('fairway', on(soft(mask((c) => c === K.fairway || c === K.green), 2, 120)), 1.8, 120)
put('green', on(soft(mask((c) => c === K.green), 1, 50)), 1.4, 60)
put('dirt', on(soft(mask((c, y, o) => c === K.dirt && flat(c, y, o)), 2, 200)), 2, 200)
put('pave', on(soft(mask((c, y, o) => c === K.pave && flat(c, y, o)), 1, 90)), 1.6, 110)
put('tarmac', on(soft(mask((c, y, o) => (c === K.tarmac || c === K.runway) && flat(c, y, o)), 2, 160)), 1.8, 160)
put('runway', soft(mask((c) => c === K.runway), 3, 700), 1.6, 700)
put('path', on(grow(drop(close(mask((c, y, o) => c === K.path && flat(c, y, o)), W, H, 1), W, H, 90), W, H, 1)), 1.2, 90)
// one garden pool in the model has the shape of a trademark: a plain pool takes its place
const pools = drop(open(mask((c, y) => c === K.water && y > 0.3), W, H, 1), W, H, 14)
const plain = [-157, 162, -128, 193]
{ let n = 0, a = 1e9, b = 1e9, e = -1, f = -1
  for (let z = plain[1]; z < plain[3]; z++) for (let x = plain[0]; x < plain[2]; x++) { const i = Math.round(x - x0), j = Math.round(z - z0), q = j * W + i; if (pools[q]) { n++; a = Math.min(a, i); e = Math.max(e, i); b = Math.min(b, j); f = Math.max(f, j); pools[q] = 0 } }
  for (let j = b + 2; j <= f - 2; j++) for (let i = a + 1; i <= e - 1; i++) pools[j * W + i] = 1
  console.log('plain pool', n, 'cells,', e - a + 1, 'x', f - b + 1, 'm') }
put('pool', pools, 0.8, 14)
put('pier', drop(thin, W, H, 40), 0.9, 40)

// one pass over all regions: outlines per building, tallest last
{
  const M = new Uint8Array(N)
  let n = 0
  for (const r of regions.filter((q) => q.n >= 36).sort((a, b) => a.y - b.y)) {
    let ax = W, az = H, bx = 0, bz = 0
    for (const c of r.cells) { const x = c % W, z = (c - x) / W; if (x < ax) ax = x; if (x > bx) bx = x; if (z < az) az = z; if (z > bz) bz = z }
    ax--; az--; bx++; bz++
    const w = bx - ax + 1, h = bz - az + 1, m = new Uint8Array(w * h)
    for (const c of r.cells) { const x = c % W; m[((c - x) / W - az) * w + x - ax] = 1 }
    const up = Math.max(1, Math.round(r.y - base(r.cells[r.cells.length >> 1])))
    for (const ring of rings(m, w, h)) { const a = area(ring); if (Math.abs(a) < 36 || a < 0 && -a < 60) continue; const s = simple(ring, r.n > 1500 ? 1.5 : 1.15).map(([x, z]) => [x + ax, z + az]); if (s.length > 2) { out.b.push([a < 0 ? -1 : Math.min(250, up), ...code(s)]); n++ } }
  }
  console.log('buildings', n)
}

// ---- streets: [name, class, width, [pieces: 0 or 1 for a bridge, points]]; class 3 main, 2 through, 1 side
const names = []
const nameId = (s) => { let i = names.indexOf(s); if (i < 0) { i = names.length; names.push(s) } return i }
if (list.length !== 71) console.warn('the road graph has changed:', list.length, 'streets instead of 71, check the names')
out.e = []
for (const s of list) for (const part of s.parts) {
  const e = R.edges[part.e], p = s.pts.slice(part.from, part.to + 1).map(([x, z]) => [x - x0, z - z0]), m = p[p.length >> 1]
  const n = nameOf(s.id, m[0] + x0, m[1] + z0)
  if (!n) console.warn('no name for street', s.id, 'at', m[0] + x0, m[1] + z0)
  // reach into the junctions, so that the arms meet: half way to the piece this street goes on with, else to the street it runs into
  const i = s.parts.indexOf(part)
  const side = (first) => {
    const own = first ? p[0] : p[p.length - 1], next = s.parts[i + (first ? -1 : 1)]
    if (next) { const q = s.pts[first ? next.to : next.from], m = [(own[0] + q[0] - x0) / 2, (own[1] + q[1] - z0) / 2]; return Math.hypot(m[0] - own[0], m[1] - own[1]) < 45 ? m : null }
    const q = [e.a, e.b].map((j) => R.junctions[j]).sort((a, b) => Math.hypot(own[0] + x0 - a.x, own[1] + z0 - a.z) - Math.hypot(own[0] + x0 - b.x, own[1] + z0 - b.z))[0]
    if (Math.hypot(own[0] + x0 - q.x, own[1] + z0 - q.z) > 45) return null
    let best = [q.x - x0, q.z - z0], bd = 1e9
    for (const o of list) for (let k = 1; k < o.pts.length; k++) {
      if (o === s && Math.abs(k - (first ? part.from : part.to)) < 6) continue
      const a = o.pts[k - 1], b = o.pts[k], bx = b[0] - a[0], bz = b[1] - a[1], t = Math.max(0, Math.min(1, ((own[0] + x0 - a[0]) * bx + (own[1] + z0 - a[1]) * bz) / (bx * bx + bz * bz || 1)))
      const x = a[0] + bx * t, z = a[1] + bz * t, d = Math.hypot(x - own[0] - x0, z - own[1] - z0)
      if (d < bd && Math.hypot(x - q.x, z - q.z) < 32) { bd = d; best = [x - x0, z - z0] }
    }
    return best
  }
  const h0 = side(true), h1 = side(false)
  if (h0) p.unshift(h0)
  if (h1) p.push(h1)
  const deck = spans[part.e], share = deck.filter(Boolean).length / deck.length
  const c = classOf(n)
  out.e[part.e] = [nameId(n || ''), c, Math.round(e.width * 2) / 2, share > 0.35 ? 1 : 0, code(line(p, 0.7))]
}
// the same streets as unbroken lines, one for each stretch with one name, for the lettering
out.l = []
for (const s of list) {
  let run = null
  const end = () => { if (run) out.l.push([run.n, run.c, code(line(run.p, 0.9))]) }
  for (const part of s.parts) {
    const p = s.pts.slice(part.from, part.to + 1).map(([x, z]) => [x - x0, z - z0]), [n, c] = out.e[part.e]
    if (run?.n === n) { run.p.push(...p); run.c = Math.max(run.c, c) } else { end(); run = { n, c, p } }
  }
  end()
}
out.n = names
out.d = DISTRICTS
out.p = PLACES

const text = JSON.stringify(out)
fs.writeFileSync(new URL('../../public/world/atlas.json', import.meta.url), text)
fs.writeFileSync(new URL('../../src/ui/map/version.js', import.meta.url), `// written by tools/map/atlas.mjs\nexport const ATLAS = '${crypto.createHash('sha1').update(text).digest('hex').slice(0, 8)}'\n`)
for (const k in out.areas) console.log(k.padEnd(9), out.areas[k].length, 'outlines', (JSON.stringify(out.areas[k]).length / 1024).toFixed(1), 'kB')
console.log('buildings', (JSON.stringify(out.b).length / 1024).toFixed(1), 'kB; streets', (JSON.stringify(out.e).length / 1024).toFixed(1), 'kB,', names.length, 'names')
console.log('atlas.json', (text.length / 1024).toFixed(0), 'kB,', (zlib.gzipSync(text).length / 1024).toFixed(0), 'kB zipped')
