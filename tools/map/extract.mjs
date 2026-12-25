// Stage 1: read the six source GLBs, drop duplicate meshes, write a compact cache.
import { NodeIO } from '@gltf-transform/core'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const SRC = process.env.NV_MAP_SRC || path.join(process.env.HOME, 'Downloads/assets-vc')
const CACHE = new URL('./.cache/', import.meta.url).pathname
const SCALE = 100
fs.mkdirSync(CACHE + 'tex', { recursive: true })

const io = new NodeIO()
const textures = new Map() // sha -> { id, names:Set }
const seenGeo = new Set()
const prims = []
const geomFd = fs.openSync(CACHE + 'geom.bin', 'w')
let geomOff = 0
const write = (typed) => {
  const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength)
  fs.writeSync(geomFd, buf)
  const off = geomOff
  geomOff += buf.byteLength
  return off
}

let dropped = 0
for (let n = 1; n <= 6; n++) {
  const doc = await io.read(`${SRC}/bolum${n}.glb`)
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const m = node.getWorldMatrix()
    for (const prim of mesh.listPrimitives()) {
      const posA = prim.getAttribute('POSITION')?.getArray()
      const nrmA = prim.getAttribute('NORMAL')?.getArray()
      const uvA = prim.getAttribute('TEXCOORD_0')?.getArray()
      if (!posA || prim.getMode() !== 4) continue
      const vcount = posA.length / 3
      const pos = new Float32Array(vcount * 3)
      const nrm = new Float32Array(vcount * 3)
      const uv = new Float32Array(vcount * 2)
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < vcount; i++) {
        const x0 = posA[i * 3], y0 = posA[i * 3 + 1], z0 = posA[i * 3 + 2]
        const x = (m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12]) * SCALE
        const y = (m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13]) * SCALE
        const z = (m[2] * x0 + m[6] * y0 + m[10] * z0 + m[14]) * SCALE
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z
        if (x < mn[0]) mn[0] = x; if (y < mn[1]) mn[1] = y; if (z < mn[2]) mn[2] = z
        if (x > mx[0]) mx[0] = x; if (y > mx[1]) mx[1] = y; if (z > mx[2]) mx[2] = z
        if (nrmA) {
          const a = nrmA[i * 3], b = nrmA[i * 3 + 1], c = nrmA[i * 3 + 2]
          let nx = m[0] * a + m[4] * b + m[8] * c
          let ny = m[1] * a + m[5] * b + m[9] * c
          let nz = m[2] * a + m[6] * b + m[10] * c
          const l = Math.hypot(nx, ny, nz) || 1
          nrm[i * 3] = nx / l; nrm[i * 3 + 1] = ny / l; nrm[i * 3 + 2] = nz / l
        }
        if (uvA) { uv[i * 2] = uvA[i * 2]; uv[i * 2 + 1] = uvA[i * 2 + 1] }
      }
      const idxSrc = prim.getIndices()?.getArray()
      const idx = idxSrc ? Uint32Array.from(idxSrc) : Uint32Array.from({ length: vcount }, (_, i) => i)

      const mat = prim.getMaterial()
      const tex = mat?.getBaseColorTexture()
      const img = tex?.getImage()
      let texKey = 'none'
      if (img) {
        texKey = createHash('sha1').update(img).digest('hex')
        let t = textures.get(texKey)
        if (!t) {
          t = { id: textures.size, sha: texKey, names: new Set() }
          textures.set(texKey, t)
          fs.writeFileSync(`${CACHE}tex/${texKey}.png`, img)
        }
        t.names.add((mat.getName() || '').replace(/\.\d+$/, ''))
      }
      const q = new Int32Array(pos.length)
      for (let i = 0; i < pos.length; i++) q[i] = Math.round(pos[i] * 20)
      const gh = createHash('sha1').update(Buffer.from(q.buffer)).update(texKey).digest('hex')
      if (seenGeo.has(gh)) { dropped++; continue }
      seenGeo.add(gh)
      const factor = mat?.getBaseColorFactor() || [1, 1, 1, 1]
      prims.push({
        chunk: n, tex: texKey, vcount, icount: idx.length,
        min: mn.map(v => +v.toFixed(2)), max: mx.map(v => +v.toFixed(2)),
        factor: factor.map(v => +v.toFixed(3)),
        pos: write(pos), nrm: write(nrm), uv: write(uv), idx: write(idx),
      })
    }
  }
  console.log(`bolum${n}: prims so far ${prims.length}, dropped duplicates ${dropped}, textures ${textures.size}`)
}
fs.closeSync(geomFd)
fs.writeFileSync(CACHE + 'prims.json', JSON.stringify(prims))
fs.writeFileSync(CACHE + 'textures.json', JSON.stringify([...textures.values()].map(t => ({ id: t.id, sha: t.sha, names: [...t.names] }))))
console.log('done', prims.length, 'prims', (geomOff / 1e6).toFixed(1), 'MB geometry', textures.size, 'textures')
