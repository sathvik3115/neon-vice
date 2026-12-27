// Reads the city's tiles without a browser: the same bytes as src/world/worldWorker.js.
import { readFileSync } from 'fs'
import { gunzipSync } from 'zlib'
import { MeshoptDecoder } from 'meshoptimizer'
const DIR = new URL('../../public/world/', import.meta.url)
export const manifest = JSON.parse(readFileSync(new URL('manifest.json', DIR)))
export const lamps = JSON.parse(readFileSync(new URL('lamps.json', DIR)))
await MeshoptDecoder.ready
// [{ strip, pos, index, layer }]
export function tile(key) {
  const raw = new Uint8Array(gunzipSync(readFileSync(new URL('tiles/' + key + '.bin', DIR)))), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), base = 4 + n
  return head.batches.map((b) => {
    const vb = new Uint8Array(b.vcount * 20), ib = new Uint8Array(b.icount * 4)
    MeshoptDecoder.decodeVertexBuffer(vb, b.vcount, 20, raw.subarray(base + b.vOff, base + b.vOff + b.vLen))
    MeshoptDecoder.decodeIndexBuffer(ib, b.icount, 4, raw.subarray(base + b.iOff, base + b.iOff + b.iLen))
    const d = new DataView(vb.buffer), pos = new Float32Array(b.vcount * 3), layer = new Uint8Array(b.vcount), [ox, oy, oz] = b.origin
    for (let i = 0, o = 0; i < b.vcount; i++, o += 20) { pos[i * 3] = ox + d.getUint16(o, true) * b.step; pos[i * 3 + 1] = oy + d.getUint16(o + 2, true) * b.step; pos[i * 3 + 2] = oz + d.getUint16(o + 4, true) * b.step; layer[i] = d.getUint16(o + 6, true) }
    return { strip: b.strip, pos, index: new Uint32Array(ib.buffer), layer, cutout: !!manifest.strips[b.strip].cutout }
  })
}
// pieces that hang together (corners within 2 cm), over all sheets: [{ box, tris: [[batch, first index]], solid, area }]
export function pieces(batches) {
  const at = new Map(), up = [], find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  const id = (x, y, z) => { const k = Math.round(x * 50) + ',' + Math.round(y * 50) + ',' + Math.round(z * 50); let v = at.get(k); if (v === undefined) { v = up.length; up.push(v); at.set(k, v) } return v }
  const tris = []
  batches.forEach((b, q) => { const P = b.pos, solid = manifest.strips[b.strip].solid; for (let t = 0; t < b.index.length; t += 3) { const v = [0, 1, 2].map(k => { const i = b.index[t + k] * 3; return id(P[i], P[i + 1], P[i + 2]) }); up[find(v[0])] = find(v[1]); up[find(v[1])] = find(v[2]); tris.push([q, t, v[0], !!solid[b.layer[b.index[t]]]]) } })
  const out = new Map()
  for (const [q, t, v, solid] of tris) {
    const r = find(v), b = batches[q], P = b.pos
    let c = out.get(r)
    if (!c) out.set(r, c = { box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], tris: [], solid: 0, area: 0 })
    c.tris.push([q, t]); if (solid) c.solid++
    const p = [0, 1, 2].map(k => { const i = b.index[t + k] * 3; return [P[i], P[i + 1], P[i + 2]] })
    for (const a of p) for (let k = 0; k < 3; k++) { c.box[k] = Math.min(c.box[k], a[k]); c.box[k + 3] = Math.max(c.box[k + 3], a[k]) }
    const u = p[1].map((x, k) => x - p[0][k]), w = p[2].map((x, k) => x - p[0][k])
    c.area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2
  }
  return [...out.values()]
}
