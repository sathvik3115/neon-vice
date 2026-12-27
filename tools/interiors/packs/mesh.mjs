// A simplified pack piece, ready for the kit: per material its corners with normals (hard edges kept) and long edges
// split, so that light baked at the corners can vary across large faces.
import fs from 'node:fs'
import zlib from 'node:zlib'
const HERE = new URL('./items/', import.meta.url)
export const PACK = JSON.parse(fs.readFileSync(new URL('index.json', HERE)))
// pictures that are no pack's own (surfaces, lettering): tools/interiors/packs/extra*.json { name: { avg, cut } }
for (const f of fs.readdirSync(new URL('./', import.meta.url)).filter(f => /^extra.*\.json$/.test(f))) Object.assign(PACK.textures, JSON.parse(fs.readFileSync(new URL(f, import.meta.url))))
const cache = new Map(), CREASE = Math.cos(50 * Math.PI / 180), LONG = 0.65

export function piece(name) {
  if (cache.has(name)) return cache.get(name)
  const it = PACK.items[name]
  if (!it) throw new Error('no piece ' + name)
  const b = zlib.inflateRawSync(fs.readFileSync(new URL(name + '.bin', HERE))), len = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + len))
  const at = 4 + len, f32 = (o, n) => new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4))
  const P = f32(at, h.nv * 3), U = f32(at + h.nv * 12, h.nv * 2), I = new Uint32Array(b.buffer.slice(b.byteOffset + at + h.nv * 20, b.byteOffset + at + h.nv * 20 + h.ni * 4)), S = b.subarray(at + h.nv * 20 + h.ni * 4)
  const groups = it.mats.map((_, s) => build(P, U, I, S, s)).map((g) => split(g))
  const out = { ...it, groups }
  cache.set(name, out)
  return out
}

// corners of one material, one copy for every group of faces that are smooth with each other
function build(P, U, I, S, s) {
  const faces = []
  for (let t = 0; t < I.length / 3; t++) {
    if (S[t] !== s) continue
    const v = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]], [a, b, c] = v.map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n)
    if (l > 1e-10) faces.push({ v, n: n.map(q => q / l), w: l })
  }
  const around = new Map(), key = (i) => `${Math.round(P[i * 3] * 1000)},${Math.round(P[i * 3 + 1] * 1000)},${Math.round(P[i * 3 + 2] * 1000)}`
  faces.forEach((f) => f.v.forEach((i) => { const k = key(i); (around.get(k) || around.set(k, []).get(k)).push(f) }))
  const out = { P: [], N: [], U: [], I: [] }, ids = new Map()
  for (const f of faces) for (const i of f.v) {
    const n = [0, 0, 0]
    for (const g of around.get(key(i))) if (g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] > CREASE) for (let c = 0; c < 3; c++) n[c] += g.n[c] * g.w
    const l = Math.hypot(...n) || 1, N = n.map(q => q / l), k = `${i},${N.map(q => q.toFixed(2))}`
    let v = ids.get(k)
    if (v === undefined) { v = ids.size; ids.set(k, v); out.P.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); out.N.push(...N); out.U.push(U[i * 2], U[i * 2 + 1]) }
    out.I.push(v)
  }
  return out
}

// halve edges longer than LONG, the same way on both sides of an edge
function split(g) {
  const { P, N, U } = g
  let I = g.I
  const len = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])
  for (let pass = 0; pass < 6; pass++) {
    const mids = new Map(), mid = (a, b) => {
      const k = a < b ? a + ',' + b : b + ',' + a
      let v = mids.get(k)
      if (v === undefined) {
        v = P.length / 3; mids.set(k, v)
        for (let c = 0; c < 3; c++) P.push((P[a * 3 + c] + P[b * 3 + c]) / 2)
        const n = [0, 1, 2].map(c => N[a * 3 + c] + N[b * 3 + c]), l = Math.hypot(...n) || 1
        N.push(...n.map(q => q / l)); U.push((U[a * 2] + U[b * 2]) / 2, (U[a * 2 + 1] + U[b * 2 + 1]) / 2)
      }
      return v
    }
    const out = []
    let cut = 0
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2], A = len(a, b) > LONG, B = len(b, c) > LONG, C = len(c, a) > LONG, n = A + B + C
      if (!n) { out.push(a, b, c); continue }
      cut++
      if (n === 3) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); out.push(a, x, z, x, b, y, z, y, c, x, y, z) } else if (n === 1) {
        const [p, q, r] = A ? [a, b, c] : B ? [b, c, a] : [c, a, b], x = mid(p, q); out.push(p, x, r, x, q, r)
      } else { // two long edges: p is the corner they share
        const [p, q, r] = !A ? [c, a, b] : !B ? [a, b, c] : [b, c, a], x = mid(p, q), z = mid(r, p); out.push(p, x, z, x, q, r, x, r, z)
      }
    }
    I = out
    if (!cut) break
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), U: Float32Array.from(U), I: Uint32Array.from(I) }
}
