// Takes the plant triangles out of the tiles and leaves everything else as it is: other pieces keep their exact numbers,
// boxes and the rest of the manifest stay. The removed triangles go to public/plants/old, same format, for when the new
// plants cannot be loaded. Reads the tiles of commit 705a05f from .cache/plants/tiles, so it can run again and again.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer'
import { SRC, readTile } from './extract.mjs'

await MeshoptEncoder.ready
const OUT = new URL('../../../public/', import.meta.url).pathname
// strip, layer: the same list as TRUNK, LEAF and LOW in common.py
const GONE = new Set([[17, 0], [6, 71], [15, 75], [23, 0], [23, 3], [23, 1], [23, 2], [21, 2], [7, 110], [21, 84], [10, 42], [10, 65], [10, 58], [10, 52]].map(([s, l]) => s * 256 + l))

function write(file, list) {
  const blobs = [], batches = []; let off = 0
  for (const { b, tris } of list) {
    const map = new Map(), index = new Uint32Array(tris.length)
    for (let i = 0; i < tris.length; i++) { let v = map.get(tris[i]); if (v === undefined) map.set(tris[i], v = map.size); index[i] = v }
    const [remap, n] = MeshoptEncoder.reorderMesh(index, true, true), vb = new Uint8Array(n * 20)
    for (const [from, to] of map) vb.set(b.vb.subarray(from * 20, from * 20 + 20), remap[to] * 20)
    const V = MeshoptEncoder.encodeVertexBuffer(vb, n, 20), I = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4)
    batches.push({ strip: b.strip, vcount: n, icount: index.length, origin: b.origin, step: b.step, vOff: off, vLen: V.length, iOff: off + V.length, iLen: I.length })
    blobs.push(V, I); off += V.length + I.length
  }
  const head = Buffer.from(JSON.stringify({ batches })), pad = (4 - (head.length % 4)) % 4, len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad)
  const gz = zlib.gzipSync(Buffer.concat([len, head, Buffer.alloc(pad, 0x20), ...blobs.map((u) => Buffer.from(u.buffer, u.byteOffset, u.byteLength))]), { level: 9 })
  fs.writeFileSync(file, gz)
  return gz.length
}
const man = JSON.parse(fs.readFileSync(SRC + 'manifest.json')), sum = { tiles: 0, cut: 0, left: 0, before: 0, after: 0, old: 0 }
fs.mkdirSync(OUT + 'plants/old', { recursive: true })
for (const t of man.tiles) {
  const src = `${SRC}tiles/${t.k}.bin`, out = `${OUT}world/tiles/${t.k}.bin`, stay = [], go = []
  for (const b of readTile(src)) {
    const a = [], c = []
    for (let i = 0; i < b.index.length; i += 3) (GONE.has(b.strip * 256 + b.layer(b.index[i])) ? c : a).push(b.index[i], b.index[i + 1], b.index[i + 2])
    if (a.length) stay.push({ b, tris: a }); if (c.length) go.push({ b, tris: c })
    sum.cut += c.length / 3; sum.left += a.length / 3
  }
  sum.before += t.n
  if (!go.length) { fs.copyFileSync(src, out); sum.after += t.n; continue }
  sum.tiles++
  t.n = write(out, stay); t.s = stay.map((s) => s.b.strip); sum.after += t.n
  sum.old += write(`${OUT}plants/old/${t.k}.bin`, go)
}
man.v += 'p'
fs.writeFileSync(OUT + 'world/manifest.json', JSON.stringify(man))
console.log(sum)
