// Fewer triangles for the props: colour-only pieces are welded and simplified by shape, pictured ones keep their seams.
// Writes public/props/props.bin: positions, normals (sharp edges stay sharp), colours, places on the sheet.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
await MeshoptSimplifier.ready; await MeshoptEncoder.ready
const MORE = process.argv[2] === 'more', O = new URL(`../map/.cache/props/build${MORE ? '-more' : ''}/`, import.meta.url).pathname, raw = fs.readFileSync(O + 'raw.bin'), parts = JSON.parse(fs.readFileSync(O + 'raw.json')), out = new Map(), CREASE = Math.cos(0.75)
for (const p of parts) {
  const f = new Float32Array(raw.buffer.slice(raw.byteOffset + p.at, raw.byteOffset + p.at + p.n * 32)), map = new Map(), pos = [], att = [], index = new Uint32Array(p.n)
  for (let i = 0; i < p.n; i++) {
    const o = i * 8, key = [0, 1, 2].map((k) => Math.round(f[o + k] * 2000)).join() + (p.pic ? ',' + Math.round(f[o + 3] * 2048) + ',' + Math.round(f[o + 4] * 2048) + (MORE ? ',' + [5, 6, 7].map((k) => Math.round(f[o + k] * 50)).join() : '') : '')
    let v = map.get(key); if (v === undefined) { map.set(key, v = pos.length / 3); pos.push(f[o], f[o + 1], f[o + 2]); att.push(f[o + 3], f[o + 4], f[o + 5], f[o + 6], f[o + 7]) } index[i] = v
  }
  const P = new Float32Array(pos), A = new Float32Array(att), want = Math.min(p.n, p.want * 3)
  let ix = index.filter((_, i) => { const t = i - i % 3; return index[t] !== index[t + 1] && index[t + 1] !== index[t + 2] && index[t] !== index[t + 2] }), err = 0
  if (ix.length > want) [ix, err] = MeshoptSimplifier.simplifyWithAttributes(ix, P, 3, A, 5, p.pic ? [2, 2, 0, 0, 0] : [0, 0, 0.15, 0.15, 0.15], null, want, 0.06, ['Prune'])
  if (ix.length > want * 1.5) { const [b, e] = MeshoptSimplifier.simplifySloppy(ix, P, 3, null, want, 0.05); if (!p.pic && b.length > want * 0.4) { ix = b; err = e } }
  const T = ix.length / 3, fn = new Float32Array(T * 3), at = new Map(), spot = (v) => [0, 1, 2].map((k) => Math.round(P[v * 3 + k] * 2000)).join()
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]].map((v) => P.subarray(v * 3, v * 3 + 3)), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    fn.set([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], t * 3)
    for (let k = 0; k < 3; k++) { const s = spot(ix[t * 3 + k]); at.set(s, [...(at.get(s) || []), t]) }
  }
  const e = out.get(p.id) || { v: [] }; out.set(p.id, e)
  const len = (t) => Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const v = ix[t * 3 + k]; let n = [0, 0, 0]
    for (const s of at.get(spot(v))) if ((fn[s * 3] * fn[t * 3] + fn[s * 3 + 1] * fn[t * 3 + 1] + fn[s * 3 + 2] * fn[t * 3 + 2]) / len(s) / len(t) >= CREASE) for (let q = 0; q < 3; q++) n[q] += fn[s * 3 + q]
    const l = Math.hypot(...n) || 1
    e.v.push([P[v * 3], P[v * 3 + 1], P[v * 3 + 2], n[0] / l, n[1] / l, n[2] / l, A[v * 5], A[v * 5 + 1], A[v * 5 + 2], A[v * 5 + 3], A[v * 5 + 4]])
  }
  console.log(p.id.padEnd(9), String(p.n / 3).padStart(5), '->', String(T).padStart(4), 'error', err.toFixed(4))
}
const blobs = [], items = {}; let off = 0
const put = (u) => { const at = off, pad = (4 - (u.byteLength % 4)) % 4; blobs.push(Buffer.from(u.buffer, u.byteOffset, u.byteLength), Buffer.alloc(pad)); off += u.byteLength + pad; return [at, u.byteLength] }
for (const [id, { v }] of out) {
  const map = new Map(), rows = [], index = new Uint32Array(v.length)
  v.forEach((r, i) => { const q = [...r.slice(0, 3).map((x) => x * 8000), 0, ...r.slice(3, 6).map((x) => x * 127), 0, r[6] * 65535, r[7] * 65535, ...r.slice(8).map((x) => Math.sqrt(Math.max(0, x)) * 255), 0].map(Math.round), k = q.join(); let n = map.get(k); if (n === undefined) { map.set(k, n = rows.length); rows.push(q) } index[i] = n })
  const [remap, n] = MeshoptEncoder.reorderMesh(index, true, true), d = new DataView(new ArrayBuffer(n * 20))
  rows.forEach((r, i) => { const o = remap[i] * 20; for (let k = 0; k < 4; k++) d.setInt16(o + k * 2, r[k], true); for (let k = 0; k < 4; k++) d.setInt8(o + 8 + k, r[4 + k]); d.setUint16(o + 12, r[8], true); d.setUint16(o + 14, r[9], true); for (let k = 0; k < 4; k++) d.setUint8(o + 16 + k, r[10 + k]) })
  items[id] = { n, i: index.length, v: put(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(d.buffer), n, 20)), x: put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4)) }
}
const head = Buffer.from(JSON.stringify({ items })), pad = (4 - (head.length % 4)) % 4, l = Buffer.alloc(4); l.writeUInt32LE(head.length + pad)
const gz = zlib.gzipSync(Buffer.concat([l, head, Buffer.alloc(pad, 0x20), ...blobs]), { level: 9 })
fs.writeFileSync(new URL(`../../public/props/${MORE ? 'more' : 'props'}.bin`, import.meta.url), gz); fs.writeFileSync(O + 'done.json', JSON.stringify([...out].map(([id, e]) => [id, e.v])))
console.log(Object.entries(items).map(([k, i]) => k + ' ' + i.i / 3).join(', '), (gz.length / 1024).toFixed(1), 'KB')
