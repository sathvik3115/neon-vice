// public/animals/<id>.bin: one mesh with bones for near and, on the same corners, one with few triangles for far
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
await MeshoptSimplifier.ready; await MeshoptEncoder.ready
const O = new URL('../map/.cache/animals/raw/', import.meta.url).pathname, PUB = new URL('../../public/animals/', import.meta.url).pathname
const arr = (f, T) => { const b = fs.readFileSync(O + f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) }
let sum = 0
for (const m of JSON.parse(fs.readFileSync(O + 'raw.json'))) {
  const V = arr(m.id + '.v', Float32Array), F = arr(m.id + '.f', Uint32Array), I = arr(m.id + '.i', Int32Array), S = 16, P = new Float32Array(m.n * 3), A = new Float32Array(m.n * 5)
  for (let i = 0; i < m.n; i++) { P.set(V.subarray(i * S, i * S + 3), i * 3); A.set(V.subarray(i * S + 3, i * S + 8), i * 5) }
  const less = (ix, want, err, w = 1) => ix.length <= want * 3 ? ix : MeshoptSimplifier.simplifyWithAttributes(ix, P, 3, A, 5, [0.25 * w, 0.25 * w, 0.25 * w, w, w], null, want * 3, err, ['Prune'])[0]
  const pick = (f) => { const l = []; for (let t = 0; t < m.t; t++) if (f(I[t])) l.push(F[t * 3], F[t * 3 + 1], F[t * 3 + 2]); return new Uint32Array(l) }
  const top = Math.max(...I), near = [less(pick((p) => p === 0), m.id === 'cat' ? 1900 : 2200, 0.02)]
  const counts = new Map(); for (const p of I) counts.set(p, (counts.get(p) || 0) + 1)
  for (let p = 1; p <= top; p++) { const n = counts.get(p), one = pick((q) => q === p); let r = less(one, Math.max(24, Math.min(70, Math.round(n / 5))), 0.05); if (r.length > 100 * 3) { const s = MeshoptSimplifier.simplifySloppy(one, P, 3, null, 70 * 3, 0.1)[0]; if (s.length > 60) r = s } near.push(r) }
  let N = new Uint32Array(near.reduce((s, a) => s + a.length, 0)), at = 0; for (const a of near) { N.set(a, at); at += a.length }
  let far = less(near[0], 460, 0.08, 0.35); if (far.length > 700 * 3) far = MeshoptSimplifier.simplifySloppy(near[0], P, 3, null, 480 * 3, 0.1)[0]
  // only the corners that are used, in the order they are drawn
  const map = new Map(), use = (ix) => ix.map((v) => { let n = map.get(v); if (n === undefined) map.set(v, n = map.size); return n })
  N = use(N); far = use(far)
  const n = map.size, d = new DataView(new ArrayBuffer(n * 24)), c = (x, a, b) => Math.max(a, Math.min(b, Math.round(x)))
  for (const [v, i] of map) {
    const s = v * S, o = i * 24, w = [0, 1, 2, 3].map((k) => c(V[s + 12 + k] * 255, 0, 255)); w[0] += 255 - w[0] - w[1] - w[2] - w[3]
    for (let k = 0; k < 3; k++) { d.setInt16(o + k * 2, c(V[s + k] * 16000, -32767, 32767), true); d.setInt8(o + 8 + k, c(V[s + 3 + k] * 127, -127, 127)) }
    for (let k = 0; k < 2; k++) d.setUint16(o + 12 + k * 2, c(V[s + 6 + k] * 65535, 0, 65535), true)
    for (let k = 0; k < 4; k++) { d.setUint8(o + 16 + k, V[s + 8 + k]); d.setUint8(o + 20 + k, w[k]) }
  }
  const blobs = [], put = (u) => { const p = (4 - u.byteLength % 4) % 4, a = blobs.reduce((s, b) => s + b.length, 0); blobs.push(Buffer.from(u.buffer, u.byteOffset, u.byteLength), Buffer.alloc(p)); return [a, u.byteLength] }
  const enc = (ix) => { const l = new Uint32Array(ix); return put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(l.buffer), l.length, 4)) }
  const head = { n, near: N.length, far: far.length, bones: m.bones, ends: m.ends, H: m.H, chest: m.chest, v: put(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(d.buffer), n, 24)), a: enc(N), b: enc(far) }
  const h = Buffer.from(JSON.stringify(head)), l = Buffer.alloc(4), pad = (4 - h.length % 4) % 4; l.writeUInt32LE(h.length + pad)
  const gz = zlib.gzipSync(Buffer.concat([l, h, Buffer.alloc(pad, 0x20), ...blobs]), { level: 9 }); fs.writeFileSync(PUB + m.id + '.bin', gz); sum += gz.length
  console.log(m.id.padEnd(12), 'corners', n, 'near', N.length / 3, 'body', near[0].length / 3, 'far', far.length / 3, (gz.length / 1024).toFixed(0) + ' KB')
}
console.log('meshes', (sum / 1024).toFixed(0), 'KB')
