// Tiles as they were at commit 705a05f (copied to .cache/plants/tiles) as flat triangles: which tile, which texture,
// nine floats. Everything in the frame of the game.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptDecoder } from 'meshoptimizer'

export const C = new URL('../.cache/', import.meta.url).pathname, SRC = C + 'plants/tiles/'
await MeshoptDecoder.ready
export function readTile(file) {
  const raw = zlib.gunzipSync(fs.readFileSync(file)), n = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + n)), base = 4 + n
  for (const b of head.batches) {
    b.vb = new Uint8Array(b.vcount * 20); MeshoptDecoder.decodeVertexBuffer(b.vb, b.vcount, 20, raw.subarray(base + b.vOff, base + b.vOff + b.vLen))
    const ib = new Uint8Array(b.icount * 4); MeshoptDecoder.decodeIndexBuffer(ib, b.icount, 4, raw.subarray(base + b.iOff, base + b.iOff + b.iLen))
    b.index = new Uint32Array(ib.buffer); b.dv = new DataView(b.vb.buffer)
    b.layer = (i) => b.dv.getUint16(i * 20 + 6, true)
    b.at = (i, k) => b.origin[k] + b.dv.getUint16(i * 20 + k * 2, true) * b.step
  }
  return head.batches
}
if (process.argv[1].endsWith('extract.mjs')) {
  const man = JSON.parse(fs.readFileSync(SRC + 'manifest.json')), ids = [], pos = [], uvs = []
  man.tiles.forEach((t, ti) => {
    for (const b of readTile(`${SRC}tiles/${t.k}.bin`)) for (let i = 0; i < b.index.length; i += 3) {
      ids.push(ti, b.strip * 256 + b.layer(b.index[i]))
      for (let k = 0; k < 3; k++) { const v = b.index[i + k]; pos.push(b.at(v, 0), b.at(v, 1), b.at(v, 2)); uvs.push(b.dv.getFloat32(v * 20 + 12, true), b.dv.getFloat32(v * 20 + 16, true)) }
    }
  })
  fs.writeFileSync(C + 'plants/ids.bin', Buffer.from(Int32Array.from(ids).buffer))
  fs.writeFileSync(C + 'plants/pos.bin', Buffer.from(Float32Array.from(pos).buffer))
  fs.writeFileSync(C + 'plants/uv.bin', Buffer.from(Float32Array.from(uvs).buffer))
  console.log(man.tiles.length, 'tiles', ids.length / 2, 'triangles')
}
