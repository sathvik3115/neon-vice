// Simplifies the pieces cut by items.py and writes items/<name>.bin (deflated: positions, uvs, index, material per triangle).
// usage: node tools/interiors/packs/reduce.mjs
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptSimplifier } from 'meshoptimizer'
const HERE = new URL('./', import.meta.url).pathname, OUT = HERE + 'items/'
fs.mkdirSync(OUT, { recursive: true })
await MeshoptSimplifier.ready
const info = JSON.parse(fs.readFileSync(HERE + '.cache/items.json')), blob = fs.readFileSync(HERE + '.cache/items.bin')
const index = { textures: info.textures, items: {} }
let total = 0
for (const [name, it] of Object.entries(info.items)) {
  const n = it.tris, rec = new Float32Array(blob.buffer.slice(blob.byteOffset + it.offset, blob.byteOffset + it.offset + n * 60))
  const slot = blob.subarray(it.offset + n * 60, it.offset + n * 61)
  // weld: a corner is its place (0.5 mm), its picture point and its material
  const ids = new Map(), pos = [], uv = [], vslot = [], idx = []
  for (let t = 0; t < n; t++) {
    const tri = []
    for (let c = 0; c < 3; c++) {
      const o = t * 15, p = [rec[o + c * 3], rec[o + c * 3 + 1], rec[o + c * 3 + 2]], q = [rec[o + 9 + c * 2], rec[o + 10 + c * 2]]
      const k = `${Math.round(p[0] * 2000)},${Math.round(p[1] * 2000)},${Math.round(p[2] * 2000)},${Math.round(q[0] * 2048)},${Math.round(q[1] * 2048)},${slot[t]}`
      let v = ids.get(k)
      if (v === undefined) { v = pos.length / 3; ids.set(k, v); pos.push(...p); uv.push(...q); vslot.push(slot[t]) }
      tri.push(v)
    }
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) idx.push(tri)
  }
  const P = new Float32Array(pos), U = new Float32Array(uv)
  // each material on its own, so that no picture runs into another
  const out = [], outSlot = []
  const target = Math.min(it.target, idx.length)
  for (let s = 0; s < it.mats.length; s++) {
    const tris = idx.filter(t => vslot[t[0]] === s)
    if (!tris.length) continue
    let I = new Uint32Array(tris.flat())
    const want = Math.max(12, Math.round(target * tris.length / idx.length)) * 3
    if (I.length > want) {
      const size = Math.max(...it.size)
      const step = (flags, err) => MeshoptSimplifier.simplifyWithAttributes(I, P, 3, U, 2, [0.6, 0.6], null, want, err, ['ErrorAbsolute', ...flags])[0]
      let r = step(['Prune'], size * 0.012)
      if (r.length > want * 1.35) r = step(['Prune', 'Permissive'], size * 0.03)
      if (r.length > want * 1.8) r = step(['Prune', 'Permissive'], size * 0.08)
      I = r
    }
    for (let k = 0; k < I.length; k += 3) { out.push(I[k], I[k + 1], I[k + 2]); outSlot.push(s) }
  }
  const remap = new Map(), V = [], T = []
  const I2 = out.map(v => { let w = remap.get(v); if (w === undefined) { w = remap.size; remap.set(v, w); V.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); T.push(U[v * 2], U[v * 2 + 1]) } return w })
  const head = Buffer.from(JSON.stringify({ nv: remap.size, ni: I2.length }))
  const pad = Buffer.alloc((4 - (head.length + 4) % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length)
  const file = zlib.deflateRawSync(Buffer.concat([len, head, pad, Buffer.from(new Float32Array(V).buffer), Buffer.from(new Float32Array(T).buffer), Buffer.from(new Uint32Array(I2).buffer), Buffer.from(Uint8Array.from(outSlot))]), { level: 9 })
  fs.writeFileSync(OUT + name + '.bin', file)
  total += file.length
  index.items[name] = { size: it.size, mats: it.mats, col: it.col, tris: I2.length / 3, verts: remap.size, from: n }
}
fs.writeFileSync(OUT + 'index.json', JSON.stringify(index))
const list = Object.entries(index.items)
console.log(list.length, 'pieces,', list.reduce((a, [, i]) => a + i.tris, 0), 'triangles,', Math.round(total / 1024), 'kB')
console.log('far over target:', list.filter(([k, i]) => i.tris > info.items[k].target * 1.6).map(([k, i]) => `${k} ${i.tris}/${info.items[k].target}`).join(', '))
