import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { BASES, fetchAsset } from '../core/assets.js'

export const SURF = { other: 0, road: 1, pave: 2, grass: 3, sand: 4, dirt: 5, water: 6, tarmac: 7 }

const _box = new THREE.Box3()
const _ray = new THREE.Ray()
const _v = new THREE.Vector3()
const _tri = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }

class WorkerPool {
  constructor(n) {
    this.workers = []
    this.pending = new Map()
    this.queue = []
    this.seq = 0
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worldWorker.js', import.meta.url), { type: 'module' })
      w.busy = 0
      w.onmessage = (e) => {
        const { id, ok, result, error } = e.data
        const p = this.pending.get(id)
        this.pending.delete(id)
        w.busy--
        if (p) ok ? p.resolve(result) : p.reject(new Error(error))
        this._pump()
      }
      this.workers.push(w)
    }
  }
  broadcast(type, payload) {
    return Promise.all(this.workers.map(w => new Promise((resolve, reject) => {
      const id = ++this.seq
      this.pending.set(id, { resolve, reject })
      w.busy++
      w.postMessage({ id, type, payload })
    })))
  }
  run(type, payload) {
    return new Promise((resolve, reject) => {
      this.queue.push({ type, payload, resolve, reject })
      this._pump()
    })
  }
  _pump() {
    while (this.queue.length) {
      const w = this.workers.reduce((a, b) => (a.busy <= b.busy ? a : b))
      if (w.busy >= 2) return
      const job = this.queue.shift()
      const id = ++this.seq
      this.pending.set(id, job)
      w.busy++
      w.postMessage({ id, type: job.type, payload: job.payload })
    }
  }
}

export const WORLD_GLOW = { value: 0 }

function makeWorldMaterial(arrayTex, cutout) {
  const dummy = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  dummy.needsUpdate = true
  const mat = new THREE.MeshLambertMaterial({ map: dummy })
  if (cutout) {
    mat.alphaTest = 0.45
    mat.side = THREE.DoubleSide
    mat.polygonOffset = true
    mat.polygonOffsetFactor = -1
    mat.polygonOffsetUnits = -2
  }
  mat.userData.uArr = { value: arrayTex }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uArr = mat.userData.uArr
    shader.uniforms.uGlow = WORLD_GLOW
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float layer;\nvarying float vLayer;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = layer;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uArr;\nuniform float uGlow;\nvarying float vLayer;')
      .replace('#include <map_fragment>', `
        vec4 texel = texture( uArr, vec3( vMapUv, floor( vLayer + 0.5 ) ) );
        float lum = dot( texel.rgb, vec3( 0.299, 0.587, 0.114 ) );
        texel.rgb = max( mix( vec3( lum ), texel.rgb, 1.22 ), 0.0 );
        totalEmissiveRadiance += texel.rgb * smoothstep( 0.5, 0.95, lum ) * uGlow;
        diffuseColor *= texel;`)
  }
  mat.customProgramCacheKey = () => 'nv-world-' + (cutout ? 'c' : 'o')
  return mat
}

export class World {
  constructor(scene, { baseUrl = 'world/', lowTextures = false, workers = 3 } = {}) {
    this.scene = scene
    this.baseUrl = baseUrl
    this.lowTextures = lowTextures
    this.group = new THREE.Group()
    this.group.name = 'world'
    scene.add(this.group)
    this.pool = new WorkerPool(workers)
    this.tiles = new Map()
    this.colliders = []
    this.strips = []
    this.loadRadius = 520
    this.unloadRadius = 680
    this.shadowRadius = 150
    this.maxAnisotropy = 4
    this.stats = { loaded: 0, loading: 0 }
    this.hiRes = false
    this._lastShadowUpdate = 0
  }

  async init() {
    this.manifest = await fetchAsset(this.baseUrl + 'manifest.json', { as: 'json' })
    const m = this.manifest
    await this.pool.broadcast('init', { bases: BASES, strips: m.strips.map(s => ({ solid: s.solid, surf: s.surf })) })
    this.strips = m.strips.map((s, id) => {
      const data = new Uint8Array(s.n * 4)
      for (let i = 0; i < s.n; i++) {
        data[i * 4] = s.avg[i] >> 16; data[i * 4 + 1] = (s.avg[i] >> 8) & 255; data[i * 4 + 2] = s.avg[i] & 255; data[i * 4 + 3] = 255
      }
      const tex = this._arrayTexture(data, 1, s.n)
      return { id, def: s, material: makeWorldMaterial(tex, s.cutout), state: 0, refs: 0 }
    })
    this.tileDefs = m.tiles.map(t => ({
      key: t.k,
      box: new THREE.Box3(new THREE.Vector3(t.b[0], t.b[1], t.b[2]), new THREE.Vector3(t.b[3], t.b[4], t.b[5])),
      strips: t.s,
      state: 0,
    }))
    return m
  }

  _arrayTexture(data, size, n) {
    const tex = new THREE.DataArrayTexture(data, size, size, n)
    tex.format = THREE.RGBAFormat
    tex.type = THREE.UnsignedByteType
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.magFilter = THREE.LinearFilter
    tex.minFilter = size > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
    tex.generateMipmaps = size > 1
    tex.anisotropy = size > 1 ? this.maxAnisotropy : 1
    tex.needsUpdate = true
    return tex
  }

  // Low-resolution sheet first (about 90 kB); the full one replaces it later when the line is idle.
  _loadStrip(strip, hi = false) {
    if (hi ? strip.state !== 2 : strip.state !== 0) return
    strip.state = hi ? 3 : 1
    const s = strip.def
    const size = hi ? s.size : s.size / 2
    const url = `${this.baseUrl}tex/s${strip.id}${hi ? '' : '_lo'}.webp?v=${this.manifest.v}`
    this.pool.run('strip', { url, size, cols: s.cols, n: s.n }).then((r) => {
      const old = strip.material.userData.uArr.value
      const tex = this._arrayTexture(r.data, r.size, r.n)
      tex.onUpdate = () => { tex.image.data = null }
      strip.material.userData.uArr.value = tex
      old.dispose()
      strip.state = hi ? 4 : 2
    }).catch((e) => { console.warn('[world] strip failed', strip.id, e.message); strip.state = hi ? 2 : 0 })
  }

  // one full-resolution sheet at a time, nearest tiles first, only while nothing else is downloading
  _upgradeStrip(focus) {
    if (!this.hiRes || this.lowTextures || this.stats.loading > 0 || this.pool.queue.length) return
    for (const st of this.strips) if (st.state === 1 || st.state === 3) return
    let best = null, bd = Infinity
    for (const t of this.tiles.values()) {
      const d = this._dist(t.def, focus.x, focus.z)
      if (d >= bd) continue
      for (const id of t.def.strips) if (this.strips[id].state === 2) { best = this.strips[id]; bd = d; break }
    }
    if (best) this._loadStrip(best, true)
  }

  _loadTile(def) {
    def.state = 1
    this.stats.loading++
    for (const s of def.strips) this._loadStrip(this.strips[s])
    const url = `${this.baseUrl}tiles/${def.key}.bin?v=${this.manifest.v}`
    this.pool.run('tile', { url, key: def.key }).then((r) => {
      this.stats.loading--
      if (def.state !== 1) return
      const meshes = []
      for (const b of r.batches) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(b.nrm, 3, true))
        g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2))
        g.setAttribute('layer', new THREE.BufferAttribute(b.layer, 1))
        g.setIndex(new THREE.BufferAttribute(b.index, 1))
        g.computeBoundingSphere()
        g.computeBoundingBox()
        const strip = this.strips[b.strip]
        const mesh = new THREE.Mesh(g, strip.material)
        mesh.matrixAutoUpdate = false
        mesh.receiveShadow = true
        mesh.castShadow = false
        mesh.userData.cutout = strip.def.cutout
        this.group.add(mesh)
        meshes.push(mesh)
      }
      let collider = null
      if (r.collision) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(r.collision.pos, 3))
        const bvh = MeshBVH.deserialize({ roots: r.collision.roots, index: r.collision.index }, g, { setIndex: true })
        g.boundsTree = bvh
        const box = new THREE.Box3()
        bvh.getBoundingBox(box)
        collider = { bvh, geometry: g, box, surf: r.collision.surf, index: g.index.array, key: def.key }
        this.colliders.push(collider)
      }
      this.tiles.set(def.key, { def, meshes, collider })
      def.state = 2
      this.stats.loaded++
      this._lastShadowUpdate = 0
    }).catch((e) => {
      this.stats.loading--
      console.warn('[world] tile failed', def.key, e.message)
      def.state = 0
      def.retryAt = performance.now() + 3000
    })
  }

  _unloadTile(def) {
    const t = this.tiles.get(def.key)
    def.state = 0
    if (!t) return
    for (const m of t.meshes) { this.group.remove(m); m.geometry.dispose() }
    if (t.collider) {
      const i = this.colliders.indexOf(t.collider)
      if (i >= 0) this.colliders.splice(i, 1)
      t.collider.geometry.dispose()
    }
    this.tiles.delete(def.key)
    this.stats.loaded--
  }

  _dist(def, x, z) {
    const b = def.box
    const dx = Math.max(b.min.x - x, 0, x - b.max.x), dz = Math.max(b.min.z - z, 0, z - b.max.z)
    return Math.hypot(dx, dz)
  }

  update(focus) {
    if (!this.tileDefs) return
    const now = performance.now()
    const want = []
    for (const def of this.tileDefs) {
      const d = this._dist(def, focus.x, focus.z)
      if (def.state === 0 && d < this.loadRadius && !(def.retryAt > now)) want.push([d, def])
      else if (def.state === 2 && d > this.unloadRadius) this._unloadTile(def)
      else if (def.state === 1 && d > this.unloadRadius * 1.3) def.state = 0
    }
    if (want.length && this.stats.loading < 5) {
      want.sort((a, b) => a[0] - b[0])
      for (let i = 0; i < want.length && this.stats.loading < 5; i++) this._loadTile(want[i][1])
    }
    if (now - this._lastShadowUpdate > 400) {
      this._lastShadowUpdate = now
      this._upgradeStrip(focus)
      for (const t of this.tiles.values()) {
        const cast = this._dist(t.def, focus.x, focus.z) < this.shadowRadius
        for (const m of t.meshes) m.castShadow = cast && !m.userData.cutout
      }
    }
  }

  // true when every tile that could touch the given circle is loaded
  ready(x, z, r = 60) {
    if (!this.tileDefs) return false
    for (const def of this.tileDefs) if (def.state !== 2 && this._dist(def, x, z) < r) return false
    return true
  }

  // fraction of tiles within r that are loaded (for the loading bar)
  progress(x, z, r = 200) {
    let n = 0, ok = 0
    for (const def of this.tileDefs) if (this._dist(def, x, z) < r) { n++; if (def.state === 2) ok++ }
    return n ? ok / n : 1
  }

  // first hit along a ray; returns shared result object or null
  raycast(origin, dir, maxDist = 1000, out = {}) {
    _ray.origin.copy(origin)
    _ray.direction.copy(dir)
    let best = null, bestD = maxDist, bestC = null
    for (const c of this.colliders) {
      if (!_ray.intersectsBox(c.box)) continue
      const hit = c.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, bestD)
      if (hit && hit.distance < bestD) { best = hit; bestD = hit.distance; bestC = c }
    }
    if (!best) return null
    out.point = (out.point || new THREE.Vector3()).copy(best.point)
    out.normal = (out.normal || new THREE.Vector3()).copy(best.face.normal)
    if (out.normal.dot(dir) > 0) out.normal.negate()
    out.distance = best.distance
    out.surf = bestC.surf[bestC.index[best.faceIndex * 3]]
    return out
  }

  // ground below (x, fromY, z); returns { y, normal, surf } or null
  ground(x, z, fromY = 400, maxDrop = 1000, out = {}) {
    _v.set(x, fromY, z)
    const hit = this.raycast(_v, DOWN, maxDrop, out)
    if (!hit) return null
    out.y = hit.point.y
    return out
  }

  // calls cb(collider) for colliders whose bounds intersect box
  forEachCollider(box, cb) {
    for (const c of this.colliders) if (c.box.intersectsBox(box)) cb(c)
  }

  dispose() {
    for (const def of this.tileDefs || []) if (def.state === 2) this._unloadTile(def)
    for (const w of this.pool.workers) w.terminate()
    this.scene.remove(this.group)
  }
}

const DOWN = new THREE.Vector3(0, -1, 0)
export { _box, _tri }
