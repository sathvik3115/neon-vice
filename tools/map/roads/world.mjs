// Reads the shipped world tiles (every level, not just the top one) for the road tools.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { MeshoptDecoder } from 'meshoptimizer'

const OUT = new URL('../../../public/world/', import.meta.url).pathname
await MeshoptDecoder.ready
export const manifest = JSON.parse(fs.readFileSync(OUT + 'manifest.json'))

// calls cb(tileKey, pos, idx, surfOf, solidOf) per batch
export function eachBatch(cb) {
  for (const t of manifest.tiles) {
    const raw = zlib.gunzipSync(fs.readFileSync(`${OUT}tiles/${t.k}.bin`))
    const headLen = raw.readUInt32LE(0)
    const head = JSON.parse(raw.subarray(4, 4 + headLen).toString())
    const base = 4 + headLen
    for (const b of head.batches) {
      const vb = new Uint8Array(b.vcount * 20)
      MeshoptDecoder.decodeVertexBuffer(vb, b.vcount, 20, raw.subarray(base + b.vOff, base + b.vOff + b.vLen))
      const ib = new Uint8Array(b.icount * 4)
      MeshoptDecoder.decodeIndexBuffer(ib, b.icount, 4, raw.subarray(base + b.iOff, base + b.iOff + b.iLen))
      const idx = new Uint32Array(ib.buffer), dv = new DataView(vb.buffer)
      const pos = new Float32Array(b.vcount * 3), layer = new Uint16Array(b.vcount)
      for (let i = 0, o = 0; i < b.vcount; i++, o += 20) {
        for (let k = 0; k < 3; k++) pos[i * 3 + k] = b.origin[k] + dv.getUint16(o + k * 2, true) * b.step
        layer[i] = dv.getUint16(o + 6, true)
      }
      const st = manifest.strips[b.strip]
      cb({ key: t.k, stripId: b.strip, pos, idx, layer, surf: st.surf, solid: st.solid })
    }
  }
}

// every solid triangle of the city: positions (9 floats each) and surface class
export function solidTriangles() {
  const pos = [], surf = []
  let n = 0
  const parts = []
  eachBatch((b) => {
    const p = new Float32Array(b.idx.length * 3), s = new Uint8Array(b.idx.length / 3)
    let c = 0
    for (let i = 0; i < b.idx.length; i += 3) {
      const l = b.layer[b.idx[i]]
      if (!b.solid[l]) continue
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) p[c * 9 + k * 3 + a] = b.pos[b.idx[i + k] * 3 + a]
      s[c++] = b.surf[l]
    }
    parts.push([p.subarray(0, c * 9), s.subarray(0, c)]); n += c
  })
  const P = new Float32Array(n * 9), S = new Uint8Array(n)
  let o = 0
  for (const [p, s] of parts) { P.set(p, o * 9); S.set(s, o); o += s.length }
  return { pos: P, surf: S, count: n }
}

// top-down raster of one triangle, cb(cellIndex, y)
export function raster(P, t, g, cb) {
  const o = t * 9
  const ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8]
  const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
  if (Math.abs(den) < 1e-9) return
  const x0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - g.x0) / g.res)), x1 = Math.min(g.w - 1, Math.floor((Math.max(ax, bx, cx) - g.x0) / g.res))
  const z0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - g.z0) / g.res)), z1 = Math.min(g.h - 1, Math.floor((Math.max(az, bz, cz) - g.z0) / g.res))
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const wx = g.x0 + (x + 0.5) * g.res, wz = g.z0 + (z + 0.5) * g.res
    const l1 = ((bz - cz) * (wx - cx) + (cx - bx) * (wz - cz)) / den, l2 = ((cz - az) * (wx - cx) + (ax - cx) * (wz - cz)) / den, l3 = 1 - l1 - l2
    if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) continue
    cb(z * g.w + x, l1 * ay + l2 * by + l3 * cy)
  }
}

export function upness(P, t) {
  const o = t * 9
  const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], wx = P[o + 6] - P[o], wy = P[o + 7] - P[o + 1], wz = P[o + 8] - P[o + 2]
  const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
  return Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1)
}
