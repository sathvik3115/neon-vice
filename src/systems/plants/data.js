// Reads public/plants/plants.bin (tools/map/plants/pack.mjs): the meshes of every kind and the list of where they stand.
import * as THREE from 'three'
import { MeshoptDecoder } from 'meshoptimizer'
import { fetchAsset } from '../../core/assets.js'

export const NUM = 12 // numbers for one plant: x, y, z, turn, size, more trunk, where its crown starts, tint, radius, height, kind, solid (2: not in the navigation map)
export const CARD = 2, BANDS = 4, EACH = CARD + BANDS // versions of a kind: 0 near, 1 middle, then a flat picture for each of four distances

export async function loadPlants(version) {
  const buf = await fetchAsset('plants/plants.bin?v=' + version)
  const raw = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  await MeshoptDecoder.ready
  const dv = new DataView(raw.buffer), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), base = 4 + n
  const part = ([at, len]) => raw.subarray(base + at, base + at + len)
  return { ...head, geometry: shapes(head, part), places: places(head, part(head.list), base) }
}

// all versions of all kinds in one geometry; kind.at[v] says which stretch of the index is which
function shapes(head, part) {
  let V = 0, I = 0
  for (const k of head.kinds) { for (const m of k.mesh) { V += m.n; I += m.i } if (k.pic) { V += k.panes.length * 4 * BANDS; I += k.panes.length * 6 * BANDS } }
  const pos = new Float32Array(V * 3), nrm = new Int8Array(V * 4), uv = new Float32Array(V * 2), layer = new Uint8Array(V), sort = new Uint8Array(V * 4), index = new Uint32Array(I)
  let v = 0, i = 0
  head.kinds.forEach((k, id) => {
    k.at = []
    k.mesh.forEach((m, lod) => {
      const vb = new Uint8Array(m.n * 16), ib = new Uint8Array(m.i * 4)
      MeshoptDecoder.decodeVertexBuffer(vb, m.n, 16, part(m.v)); MeshoptDecoder.decodeIndexBuffer(ib, m.i, 4, part(m.x))
      const d = new DataView(vb.buffer), x = new Uint32Array(ib.buffer)
      for (let a = 0, o = 0; a < m.n; a++, o += 16) {
        const q = v + a, l = d.getUint16(o + 6, true)
        pos[q * 3] = d.getInt16(o, true) * m.step; pos[q * 3 + 1] = d.getInt16(o + 2, true) * m.step; pos[q * 3 + 2] = d.getInt16(o + 4, true) * m.step
        nrm[q * 4] = d.getInt8(o + 8); nrm[q * 4 + 1] = d.getInt8(o + 9); nrm[q * 4 + 2] = d.getInt8(o + 10)
        uv[q * 2] = d.getInt16(o + 12, true) / 2048; uv[q * 2 + 1] = d.getInt16(o + 14, true) / 2048
        layer[q] = l & 127; sort[q * 4] = id * EACH + lod; sort[q * 4 + 1] = l >> 7; sort[q * 4 + 3] = d.getInt8(o + 11) * 2
      }
      for (let a = 0; a < m.i; a++) index[i + a] = x[a] + v
      k.at[lod] = [i, m.i]; v += m.n; i += m.i
    })
    if (!k.pic) return
    // the picture: panes that follow its outline from the foot up. [low, high, left, right] of each, in parts of the picture
    const [L, U, W, size, low] = k.pic
    for (let band = 0; band < BANDS; band++) {
    k.panes.forEach(([y0, y1, x0, x1], p) => {
      for (const [n, a, b] of [[0, x0, y0], [1, x1, y0], [2, x0, y1], [3, x1, y1]]) {
        const q = v + p * 4 + n, X = Math.min(0.992, Math.max(0.008, a)), Y = Math.min(0.992, Math.max(0.008, b))
        pos[q * 3] = (X - 0.5) * size; pos[q * 3 + 1] = low + Y * size; nrm[q * 4 + 1] = 127
        uv[q * 2] = U + X * 0.5; uv[q * 2 + 1] = 1 - (W + Y * 0.5) // rows are counted from the top
        layer[q] = L; sort[q * 4] = id * EACH + CARD + band; sort[q * 4 + 1] = 1; sort[q * 4 + 2] = 1; sort[q * 4 + 3] = 254
      }
      for (const [n, a] of [0, 1, 3, 0, 3, 2].entries()) index[i + p * 6 + n] = v + p * 4 + a
    })
    k.at[CARD + band] = [i, k.panes.length * 6]; v += k.panes.length * 4; i += k.panes.length * 6
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('layer', new THREE.BufferAttribute(layer, 1)); g.setAttribute('sort', new THREE.BufferAttribute(sort, 4)); g.setIndex(new THREE.BufferAttribute(index, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
  return g
}

function places(head, list) {
  const d = new DataView(list.buffer, list.byteOffset, list.byteLength), out = new Map()
  let o = 0
  for (const [key, n] of head.tiles) {
    const [a, c] = key.split('_').map((v) => v * 128 - 512), P = new Float32Array(n * NUM)
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9
    for (let i = 0; i < n; i++, o += 12) {
      const k = head.kinds[d.getUint8(o)], q = i * NUM, s = d.getUint8(o + 8) / 80, more = d.getInt8(o + 10) / 10
      P[q] = a + d.getUint16(o + 2, true) / 56; P[q + 2] = c + d.getUint16(o + 4, true) / 56; P[q + 1] = d.getUint16(o + 6, true) / 300 - 20
      P[q + 3] = d.getUint8(o + 9) / 128 * Math.PI; P[q + 4] = s; P[q + 5] = more; P[q + 6] = k.crown; P[q + 7] = d.getUint8(o + 11) / 255
      P[q + 8] = Math.hypot(k.r * s, (k.h * s + more) / 2) + 0.3; P[q + 9] = k.h * s + more; P[q + 10] = d.getUint8(o); P[q + 11] = d.getUint8(o + 1)
      const r = k.r * s
      x0 = Math.min(x0, P[q] - r); x1 = Math.max(x1, P[q] + r); z0 = Math.min(z0, P[q + 2] - r); z1 = Math.max(z1, P[q + 2] + r); y0 = Math.min(y0, P[q + 1]); y1 = Math.max(y1, P[q + 1] + P[q + 9])
    }
    out.set(key, { key, n, P, box: new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)), seen: 0 })
  }
  return out
}

// the trunks of one tile as something solid: six sides, bent at the height of a person's head
export function trunks(tile, kinds) {
  const pos = [], index = []
  for (let i = 0; i < tile.n; i++) {
    const q = i * NUM, P = tile.P, k = kinds[P[q + 10]]
    if (!P[q + 11] || !k.trunk?.length) continue
    const s = P[q + 4], c = Math.cos(P[q + 3]), n = Math.sin(P[q + 3]), R = k.trunk, base = pos.length / 3
    const rows = [[R[0][0], -0.4 / s, R[0][2], R[0][3]], ...R]
    for (const [x, y, z, r] of rows) {
      const Y = P[q + 1] + y * s + P[q + 5] * Math.max(0, Math.min(1, y / (P[q + 6] || 1e9)))
      for (let a = 0; a < 6; a++) { const X = (x + Math.cos(a * 1.0472) * r) * s, Z = (z + Math.sin(a * 1.0472) * r) * s; pos.push(P[q] + X * c + Z * n, Y, P[q + 2] - X * n + Z * c) }
    }
    for (let w = 0; w + 1 < rows.length; w++) for (let a = 0; a < 6; a++) { const e = base + w * 6 + a, f = base + w * 6 + (a + 1) % 6; index.push(e, e + 6, f, f, e + 6, f + 6) }
    const t = base + (rows.length - 1) * 6
    for (let a = 1; a < 5; a++) index.push(t, t + a + 1, t + a)
  }
  if (!index.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1))
  return g
}
