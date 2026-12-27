// Decodes world tiles and texture sheets off the main thread and builds collision BVHs.
import { BufferGeometry, BufferAttribute } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { MeshoptDecoder } from 'meshoptimizer'
import { fetchAsset } from '../core/assets.js'
import { buildCharacterGeometry } from '../chars/bodyMesh.js'
import { unpackBody, densify, deform } from '../vehicles/bend.js'

let strips = null
let bases = ['/']

async function gunzip(buf) {
  const ds = new DecompressionStream('gzip')
  const stream = new Blob([buf]).stream().pipeThrough(ds)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const CELLS = 4 // per side of a tile

// Sorts the triangles of every piece by cell, so that a cell can be drawn or left out as a whole. Returns the boxes.
function cut(parts) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const { pos } of parts) for (let i = 0; i < pos.length; i += 3) { if (pos[i] < x0) x0 = pos[i]; if (pos[i] > x1) x1 = pos[i]; if (pos[i + 2] < z0) z0 = pos[i + 2]; if (pos[i + 2] > z1) z1 = pos[i + 2] }
  const n = CELLS * CELLS, boxes = Array(n).fill(null), kx = CELLS / Math.max(1, x1 - x0), kz = CELLS / Math.max(1, z1 - z0)
  // a winding order through the cells: neighbours in space stay neighbours in the buffer
  const order = Array.from({ length: n }, (_, i) => { const z = Math.floor(i / CELLS), x = i % CELLS; return z * CELLS + (z & 1 ? CELLS - 1 - x : x) })
  for (const p of parts) {
    const { pos, index } = p, tris = index.length / 3, cell = new Uint8Array(tris), count = new Uint32Array(n), at = new Uint32Array(n)
    for (let t = 0; t < tris; t++) {
      const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3
      const i = Math.min(CELLS - 1, Math.floor(((pos[a] + pos[b] + pos[c]) / 3 - x0) * kx)), j = Math.min(CELLS - 1, Math.floor(((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 - z0) * kz))
      const k = cell[t] = order[j * CELLS + i], q = (boxes[k] ??= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
      count[k]++
      for (const v of [a, b, c]) for (let d = 0; d < 3; d++) { if (pos[v + d] < q[d]) q[d] = pos[v + d]; if (pos[v + d] > q[d + 3]) q[d + 3] = pos[v + d] }
    }
    p.runs = new Uint32Array(n * 2)
    for (let k = 0, o = 0; k < n; k++) { p.runs[2 * k] = at[k] = o; p.runs[2 * k + 1] = count[k] * 3; o += count[k] * 3 }
    const out = new index.constructor(index.length)
    for (let t = 0; t < tris; t++) { const o = at[cell[t]]; at[cell[t]] += 3; out[o] = index[t * 3]; out[o + 1] = index[t * 3 + 1]; out[o + 2] = index[t * 3 + 2] }
    p.index = out
  }
  return boxes
}

// Tight boxes round what stands in each cell, for the question whether houses hide it: a tree in one corner does not
// make the whole cell as high as itself. Large pieces, mostly ground, get a box of their own.
const SPOTS = 4
function spots(parts, boxes) {
  const m = SPOTS * SPOTS + 1, all = boxes.map((b) => b && new Float32Array(m * 6).map((_, i) => (i % 6 < 3 ? Infinity : -Infinity)))
  for (const { pos, index, runs } of parts) for (let k = 0; k < boxes.length; k++) {
    const b = boxes[k], w = b && Math.max(1, b[3] - b[0]), l = b && Math.max(1, b[5] - b[2]), big = b && Math.max(w, l) / SPOTS * 1.2
    for (let t = runs[2 * k], e = t + runs[2 * k + 1]; t < e; t += 3) {
      const p = index[t] * 3, q = index[t + 1] * 3, r = index[t + 2] * 3
      const x0 = Math.min(pos[p], pos[q], pos[r]), x1 = Math.max(pos[p], pos[q], pos[r]), z0 = Math.min(pos[p + 2], pos[q + 2], pos[r + 2]), z1 = Math.max(pos[p + 2], pos[q + 2], pos[r + 2])
      const i = x1 - x0 > big || z1 - z0 > big ? m - 1 : Math.min(SPOTS - 1, ((x0 + x1) / 2 - b[0]) / w * SPOTS | 0) + SPOTS * Math.min(SPOTS - 1, ((z0 + z1) / 2 - b[2]) / l * SPOTS | 0)
      const a = all[k], o = i * 6
      a[o] = Math.min(a[o], x0); a[o + 1] = Math.min(a[o + 1], pos[p + 1], pos[q + 1], pos[r + 1]); a[o + 2] = Math.min(a[o + 2], z0)
      a[o + 3] = Math.max(a[o + 3], x1); a[o + 4] = Math.max(a[o + 4], pos[p + 1], pos[q + 1], pos[r + 1]); a[o + 5] = Math.max(a[o + 5], z1)
    }
  }
  return all.map((a) => { if (!a) return null; const out = []; for (let i = 0; i < a.length; i += 6) if (a[i] <= a[i + 3]) out.push(...a.subarray(i, i + 6)); return Float32Array.from(out) })
}

// What casts shadows: every solid sheet in one piece, positions only. The shadow map draws the sides that face away from
// the sun, so level ground and flat roofs seen from above never show in it and are left out.
function shadeOf(parts) {
  const n = CELLS * CELLS, total = parts.reduce((s, p) => s + p.index.length, 0), pos = [], index = new Uint32Array(total), runs = new Uint32Array(n * 2), maps = parts.map(p => new Int32Array(p.pos.length / 3).fill(-1))
  let o = 0
  for (let k = 0; k < n; k++) {
    runs[2 * k] = o
    parts.forEach((p, q) => {
      const P = p.pos, map = maps[q]
      for (let i = p.runs[2 * k], e = i + p.runs[2 * k + 1]; i < e; i += 3) {
        const a = p.index[i] * 3, b = p.index[i + 1] * 3, c = p.index[i + 2] * 3
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
        if (ny > 0 && ny * ny > 0.998 * (nx * nx + ny * ny + nz * nz)) continue
        for (const v of [a, b, c]) { const j = v / 3; if (map[j] < 0) { map[j] = pos.length / 3; pos.push(P[v], P[v + 1], P[v + 2]) } index[o++] = map[j] }
      }
    })
    runs[2 * k + 1] = o - runs[2 * k]
  }
  return { pos: new Float32Array(pos), index: index.slice(0, o), runs }
}

async function loadTile({ url, key }) {
  const raw = await gunzip(await fetchAsset(url, { bases }))
  await MeshoptDecoder.ready
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const headLen = dv.getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + headLen)))
  const base = 4 + headLen
  const out = []
  const transfer = []
  let colVerts = 0, colTris = 0
  const decoded = []
  for (const b of head.batches) {
    const vb = new Uint8Array(b.vcount * 20)
    MeshoptDecoder.decodeVertexBuffer(vb, b.vcount, 20, raw.subarray(base + b.vOff, base + b.vOff + b.vLen))
    const ib = new Uint8Array(b.icount * 4)
    MeshoptDecoder.decodeIndexBuffer(ib, b.icount, 4, raw.subarray(base + b.iOff, base + b.iOff + b.iLen))
    const idx32 = new Uint32Array(ib.buffer)
    const vdv = new DataView(vb.buffer)
    const pos = new Float32Array(b.vcount * 3)
    const nrm = new Int8Array(b.vcount * 4)
    const uv = new Float32Array(b.vcount * 2)
    const layer = new Uint8Array(b.vcount)
    const [ox, oy, oz] = b.origin
    for (let i = 0, o = 0; i < b.vcount; i++, o += 20) {
      pos[i * 3] = ox + vdv.getUint16(o, true) * b.step
      pos[i * 3 + 1] = oy + vdv.getUint16(o + 2, true) * b.step
      pos[i * 3 + 2] = oz + vdv.getUint16(o + 4, true) * b.step
      layer[i] = vdv.getUint16(o + 6, true)
      nrm[i * 4] = vdv.getInt8(o + 8); nrm[i * 4 + 1] = vdv.getInt8(o + 9); nrm[i * 4 + 2] = vdv.getInt8(o + 10)
      uv[i * 2] = vdv.getFloat32(o + 12, true); uv[i * 2 + 1] = vdv.getFloat32(o + 16, true)
    }
    const index = b.vcount < 65536 ? Uint16Array.from(idx32) : idx32
    const solid = strips[b.strip].solid
    let tris = 0
    for (let i = 0; i < idx32.length; i += 3) if (solid[layer[idx32[i]]]) tris++
    decoded.push({ b, pos, idx32, layer, tris })
    colVerts += b.vcount; colTris += tris
    out.push({ strip: b.strip, pos, nrm, uv, layer, index })
  }
  const cells = cut(out), inside = spots(out, cells), shade = shadeOf(out.filter(p => !strips[p.strip].cutout))
  for (const p of out) transfer.push(p.pos.buffer, p.nrm.buffer, p.uv.buffer, p.layer.buffer, p.index.buffer, p.runs.buffer)
  transfer.push(shade.pos.buffer, shade.index.buffer, shade.runs.buffer)

  let collision = null
  if (colTris > 0) {
    const cpos = new Float32Array(colVerts * 3)
    const csurf = new Uint8Array(colVerts)
    const cidx = new Uint32Array(colTris * 3)
    let vo = 0, io = 0
    for (const d of decoded) {
      cpos.set(d.pos, vo * 3)
      const st = strips[d.b.strip]
      for (let i = 0; i < d.layer.length; i++) csurf[vo + i] = st.surf[d.layer[i]]
      for (let i = 0; i < d.idx32.length; i += 3) {
        if (!st.solid[d.layer[d.idx32[i]]]) continue
        cidx[io++] = d.idx32[i] + vo; cidx[io++] = d.idx32[i + 1] + vo; cidx[io++] = d.idx32[i + 2] + vo
      }
      vo += d.b.vcount
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(cpos, 3))
    g.setIndex(new BufferAttribute(cidx, 1))
    const bvh = new MeshBVH(g, { maxLeafTris: 8 })
    const ser = MeshBVH.serialize(bvh, { cloneBuffers: false })
    collision = { pos: cpos, surf: csurf, index: ser.index, roots: ser.roots }
    transfer.push(cpos.buffer, csurf.buffer, ser.index.buffer, ...ser.roots)
  }
  return [{ key, batches: out, cells, inside, shade, collision }, transfer]
}

async function loadStrip({ url, size, cols, n }) {
  const bmp = await createImageBitmap(await fetchAsset(url, { bases, as: 'blob' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const cv = new OffscreenCanvas(bmp.width, bmp.height)
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(bmp, 0, 0)
  bmp.close?.()
  const src = ctx.getImageData(0, 0, cv.width, cv.height).data
  const out = new Uint8Array(n * size * size * 4)
  const W = cv.width
  for (let k = 0; k < n; k++) {
    const ox = (k % cols) * size, oy = Math.floor(k / cols) * size
    for (let y = 0; y < size; y++) {
      const s = ((oy + y) * W + ox) * 4
      out.set(src.subarray(s, s + size * 4), (k * size + y) * size * 4)
    }
  }
  return [{ data: out, size, n }, [out.buffer]]
}

// both meshes of a person, packed small
function body({ look }) {
  const transfer = [], out = {}
  const pack = (src, T, k) => { const a = new T(src.length); for (let i = 0; i < a.length; i++) a[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * k); transfer.push(a.buffer); return a }
  for (const d of ['high', 'low']) {
    const g = buildCharacterGeometry(look, d), A = g.attributes
    const position = Float32Array.from(A.position.array), skinIndex = Uint8Array.from(A.skinIndex.array), index = Uint16Array.from(g.index.array)
    transfer.push(position.buffer, skinIndex.buffer, index.buffer)
    out[d] = { position, normal: pack(A.normal.array, Int16Array, 32767), color: pack(A.color.array, Uint16Array, 65535), skinIndex, skinWeight: pack(A.skinWeight.array, Uint16Array, 65535), index }
  }
  return [out, transfer]
}

// dented car bodies: the model is sent once and split once
const cars = new Map()
function bend({ id, src, groups, need, seed, zones, forget }) {
  if (forget) { cars.delete(id); return [null, []] }
  if (src) cars.set(id, { src: unpackBody(src), dense: {} })
  const c = cars.get(id), out = {}, dense = {}, transfer = []
  for (const g of groups) {
    const D = (c.dense[g] ??= densify(c.src, g))
    if (need.includes(g)) dense[g] = { count: D.count, uv: D.uv, col: D.col, index: D.index, ranges: D.ranges }
    out[g] = deform(D, g, c.src.body, seed, zones)
    for (const k in out[g]) if (out[g][k]) transfer.push(out[g][k].buffer)
  }
  return [{ out, dense }, transfer]
}

self.onmessage = async (e) => {
  const { id, type, payload } = e.data
  try {
    if (type === 'init') { strips = payload.strips; bases = payload.bases || bases; self.postMessage({ id, ok: true }); return }
    const [result, transfer] = type === 'body' ? body(payload) : type === 'bend' ? bend(payload) : type === 'tile' ? await loadTile(payload) : await loadStrip(payload)
    self.postMessage({ id, ok: true, result }, transfer)
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) })
  }
}
