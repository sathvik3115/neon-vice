// Decodes world tiles and texture sheets off the main thread and builds collision BVHs.
import { BufferGeometry, BufferAttribute } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { MeshoptDecoder } from 'meshoptimizer'

let strips = null

async function gunzip(buf) {
  const ds = new DecompressionStream('gzip')
  const stream = new Blob([buf]).stream().pipeThrough(ds)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function loadTile({ url, key }) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`tile ${key}: HTTP ${res.status}`)
  const raw = await gunzip(await res.arrayBuffer())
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
    const nrm = new Int8Array(b.vcount * 3)
    const uv = new Float32Array(b.vcount * 2)
    const layer = new Uint8Array(b.vcount)
    const [ox, oy, oz] = b.origin
    for (let i = 0, o = 0; i < b.vcount; i++, o += 20) {
      pos[i * 3] = ox + vdv.getUint16(o, true) * b.step
      pos[i * 3 + 1] = oy + vdv.getUint16(o + 2, true) * b.step
      pos[i * 3 + 2] = oz + vdv.getUint16(o + 4, true) * b.step
      layer[i] = vdv.getUint16(o + 6, true)
      nrm[i * 3] = vdv.getInt8(o + 8); nrm[i * 3 + 1] = vdv.getInt8(o + 9); nrm[i * 3 + 2] = vdv.getInt8(o + 10)
      uv[i * 2] = vdv.getFloat32(o + 12, true); uv[i * 2 + 1] = vdv.getFloat32(o + 16, true)
    }
    const index = b.vcount < 65536 ? Uint16Array.from(idx32) : idx32
    const solid = strips[b.strip].solid
    let tris = 0
    for (let i = 0; i < idx32.length; i += 3) if (solid[layer[idx32[i]]]) tris++
    decoded.push({ b, pos, idx32, layer, tris })
    colVerts += b.vcount; colTris += tris
    out.push({ strip: b.strip, pos, nrm, uv, layer, index })
    transfer.push(pos.buffer, nrm.buffer, uv.buffer, layer.buffer, index.buffer)
  }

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
  return [{ key, batches: out, collision }, transfer]
}

async function loadStrip({ url, size, cols, n }) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`strip: HTTP ${res.status}`)
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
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

self.onmessage = async (e) => {
  const { id, type, payload } = e.data
  try {
    if (type === 'init') { strips = payload.strips; self.postMessage({ id, ok: true }); return }
    const [result, transfer] = type === 'tile' ? await loadTile(payload) : await loadStrip(payload)
    self.postMessage({ id, ok: true, result }, transfer)
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) })
  }
}
