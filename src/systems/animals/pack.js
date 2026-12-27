// Dogs and cats from the owner's packs (tools/animals): a mesh with bones and a coat per breed, fetched when the first one
// comes into the street and dropped again when none has been about for a while.
import * as THREE from 'three'
import { MeshoptDecoder } from 'meshoptimizer'
import { fetchAsset } from '../../core/assets.js'

const PARENT = [-1, 0, 1, 2, 3, 4, 0, 6, 7, 2, 9, 10, 2, 12, 13, 0, 15, 16, 17, 0, 19, 20, 21], KEEP = 45
const VERSION = 1

export class Zoo {
  constructor() { this.shapes = new Map(); this.coats = new Map(); this.t = 0 }

  // { shape, mat } once both are here, null while they are on their way, false when they will not come
  want(id, coat = id) {
    const s = this._get(this.shapes, id, readShape), c = this._get(this.coats, coat, readCoat)
    if (s.v && c.v) { s.at = c.at = this.t; return c.set?.shape === s.v ? c.set : (c.set = { shape: s.v, mat: c.v }) }
    return s.v === false || c.v === false ? false : null
  }
  _get(map, id, read) {
    let e = map.get(id)
    if (!e) {
      map.set(id, e = { v: null, at: this.t })
      read(id).then((v) => { if (map.get(id) === e) e.v = v; else free(v) }).catch((err) => { console.warn('[animals]', id, err?.message || err); e.v = false })
    }
    return e
  }
  // once a second or so: what has not been wanted for a while goes
  sweep(dt) {
    this.t += dt
    for (const map of [this.shapes, this.coats]) for (const [k, e] of map) if (e.v && this.t - e.at > KEEP) { free(e.v); map.delete(k) }
  }
  dispose() { for (const map of [this.shapes, this.coats]) { for (const e of map.values()) if (e.v) free(e.v); map.clear() } }
}
function free(v) { if (v.near) { v.near.dispose(); v.far.dispose() } else { v.map?.dispose(); v.dispose() } }

async function readShape(id) {
  const raw = new Uint8Array(await new Response(new Blob([await fetchAsset(`animals/${id}.bin?v=${VERSION}`, { rounds: 2 })]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  await MeshoptDecoder.ready
  const l = new DataView(raw.buffer).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + l))), at = ([o, n]) => raw.subarray(4 + l + o, 4 + l + o + n)
  const v = new Uint8Array(h.n * 24)
  MeshoptDecoder.decodeVertexBuffer(v, h.n, 24, at(h.v))
  const I16 = new THREE.InterleavedBuffer(new Int16Array(v.buffer), 12), I8 = new THREE.InterleavedBuffer(new Int8Array(v.buffer), 24), U16 = new THREE.InterleavedBuffer(new Uint16Array(v.buffer), 12), U8 = new THREE.InterleavedBuffer(v, 24)
  // positions in metres: skinning wants them unscaled
  const p = new Float32Array(h.n * 3)
  for (let i = 0; i < h.n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = I16.array[i * 12 + k] / 16000
  const att = { position: new THREE.BufferAttribute(p, 3), normal: own(I8, 3, 8, Int8Array, true), uv: own(U16, 2, 6, Uint16Array, true), skinIndex: own(U8, 4, 16, Uint8Array, false), skinWeight: own(U8, 4, 20, Uint8Array, true) }
  const geo = (n, b) => { const ib = new Uint8Array(n * 4), g = new THREE.BufferGeometry(); MeshoptDecoder.decodeIndexBuffer(ib, n, 4, at(b)); for (const k in att) g.setAttribute(k, att[k]); g.setIndex(new THREE.BufferAttribute(new Uint16Array(new Uint32Array(ib.buffer)), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h.H * 0.6, 0), h.H * 2); return g }
  return { id, near: geo(h.near, h.a), far: geo(h.far, h.b), H: h.H, chest: h.chest, at: h.bones, end: h.ends, inv: h.bones.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z)) }
}
function own(b, size, off, T, norm) {
  const n = b.count, a = new T(n * size)
  for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) a[i * size + k] = b.array[i * b.stride + off + k]
  return new THREE.BufferAttribute(a, size, norm)
}

async function readCoat(id) {
  const im = new Image(), url = URL.createObjectURL(await fetchAsset(`animals/${id}.webp?v=${VERSION}`, { as: 'blob', rounds: 2 }))
  im.src = url
  await im.decode()
  URL.revokeObjectURL(url)
  const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.needsUpdate = true
  return material(t)
}
export const material = (map) => new THREE.MeshLambertMaterial({ map })

// a body to be posed: bones whose axes at rest are those of the world
export function body(shape, mat) {
  const bones = shape.at.map((a, i) => { const b = new THREE.Bone(), p = PARENT[i] < 0 ? [0, 0, 0] : shape.at[PARENT[i]]; b.position.set(a[0] - p[0], a[1] - p[1], a[2] - p[2]); return b })
  for (let i = 1; i < bones.length; i++) bones[PARENT[i]].add(bones[i])
  const m = new THREE.SkinnedMesh(shape.near, mat)
  m.name = 'animal-' + shape.id
  m.add(bones[0])
  m.bind(new THREE.Skeleton(bones, shape.inv), new THREE.Matrix4())
  m.boundingSphere = shape.near.boundingSphere
  m.receiveShadow = true
  m.raycast = () => {}
  return m
}
