// Second half: public/plants/plants.bin, one file with every mesh, what each kind is, and where all of them stand.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer'
import { C } from './extract.mjs'

await MeshoptEncoder.ready
const raw = fs.readFileSync(C + 'plants/raw.bin'), J = JSON.parse(fs.readFileSync(C + 'plants/raw.json')), tiles = JSON.parse(fs.readFileSync(C + 'plants/listidx.json')), list = fs.readFileSync(C + 'plants/list.bin'), blobs = []
let off = 0
const put = (u8) => { const at = off, pad = (4 - (u8.byteLength % 4)) % 4; blobs.push(Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength), Buffer.alloc(pad)); off += u8.byteLength + pad; return [at, u8.byteLength] }
const kinds = J.info.map((e) => ({ name: e.name, h: +e.h.toFixed(3), r: +e.r.toFixed(3), stem: +e.stem.toFixed(3), crown: +e.crown.toFixed(3), ...(e.pl ? { pic: [e.pl, e.pu, e.pv, +e.px.toFixed(3), +e.py.toFixed(3)], panes: e.panes } : {}), ...(e.trunk ? { trunk: e.trunk.map((r) => r.map((v) => +v.toFixed(3))) } : {}), mesh: [] }))
let V = 0, T = 0
for (const p of J.parts) {
  const f = new Float32Array(raw.buffer.slice(raw.byteOffset + p.at, raw.byteOffset + p.at + p.n * 44)), map = new Map(), rows = [], index = new Uint32Array(p.n)
  let big = 0; for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) big = Math.max(big, Math.abs(f[i * 11 + k]))
  const step = big / 32000
  for (let i = 0; i < p.n; i++) {
    const o = i * 11, r = [f[o] / step, f[o + 1] / step, f[o + 2] / step, f[o + 8] + (f[o + 9] ? 128 : 0), f[o + 3] * 127, f[o + 4] * 127, f[o + 5] * 127, f[o + 10] * 127, f[o + 6] * 2048, (1 - f[o + 7]) * 2048].map(Math.round), key = r.join()
    let v = map.get(key); if (v === undefined) { map.set(key, v = rows.length); rows.push(r) } index[i] = v
  }
  const [remap, n] = MeshoptEncoder.reorderMesh(index, true, true), dv = new DataView(new ArrayBuffer(n * 16))
  rows.forEach((r, i) => { const o = remap[i] * 16; for (let k = 0; k < 3; k++) dv.setInt16(o + k * 2, r[k], true); dv.setUint16(o + 6, r[3], true); for (let k = 0; k < 4; k++) dv.setInt8(o + 8 + k, r[4 + k]); dv.setInt16(o + 12, Math.max(-32768, Math.min(32767, r[8])), true); dv.setInt16(o + 14, Math.max(-32768, Math.min(32767, r[9])), true) })
  const vb = put(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(dv.buffer), n, 16)), ib = put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4))
  kinds.find((k) => k.name === p.name).mesh.push({ n, i: index.length, step, v: vb, x: ib }); V += n; T += index.length / 3
}
const at = put(list), head = Buffer.from(JSON.stringify({ kinds, layers: J.layers, cols: J.cols, tiles, list: at })), pad = (4 - (head.length % 4)) % 4, len = Buffer.alloc(4)
len.writeUInt32LE(head.length + pad)
const gz = zlib.gzipSync(Buffer.concat([len, head, Buffer.alloc(pad, 0x20), ...blobs]), { level: 9 })
fs.writeFileSync(new URL('../../../public/plants/plants.bin', import.meta.url), gz)
console.log(kinds.length, 'kinds', V, 'vertices', T, 'triangles', (gz.length / 1024).toFixed(0), 'KB')
