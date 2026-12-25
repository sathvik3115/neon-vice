// The streamed city as few draws: one mesh per texture sheet, which holds the pieces of all loaded tiles and draws the
// ones in view with a single multi-draw. Every tile is cut into cells; whole cells are left out when out of sight.
// A second mesh without materials casts the shadows of all solid sheets at once.
import * as THREE from 'three'

const _frustum = new THREE.Frustum(), _m = new THREE.Matrix4()

// Three draws anything marked as a batched mesh with WEBGL_multi_draw. This one keeps its vertices in world space and
// has no use for the per-item matrices, so shaders switch that part off (plainBatch).
class DrawList extends THREE.Mesh {
  constructor(geometry, material) {
    super(geometry, material)
    this.isBatchedMesh = true
    this._multiDrawInstances = null
    this._multiDrawCount = 0
    this._room(64)
    this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = null
    this.frustumCulled = false
    this.matrixAutoUpdate = false
    this.raycast = () => {}
  }

  _room(n) {
    const s = this._multiDrawStarts, c = this._multiDrawCounts
    this._multiDrawStarts = new Int32Array(n); this._multiDrawCounts = new Int32Array(n)
    if (s) { this._multiDrawStarts.set(s); this._multiDrawCounts.set(c) }
  }

  reset() { this._multiDrawCount = 0; this._end = -1 }
  // first index and number of indices; joined to the one before when they touch
  range(first, count) {
    const n = this._multiDrawCount
    if (n && first === this._end) this._multiDrawCounts[n - 1] += count
    else {
      if (n === this._multiDrawStarts.length) this._room(n * 2)
      this._multiDrawStarts[n] = first * 4; this._multiDrawCounts[n] = count
      this._multiDrawCount = n + 1
    }
    this._end = first + count
  }
}

export const plainBatch = (shader) => { shader.vertexShader = '#undef USE_BATCHING\n#undef USE_BATCHING_COLOR\n' + shader.vertexShader }

// free stretches of a buffer, sorted by position
class Free {
  constructor(size) { this.size = size; this.l = [[0, size]] }
  take(n) {
    for (let i = 0; i < this.l.length; i++) {
      const s = this.l[i]
      if (s[1] < n) continue
      const at = s[0]
      s[0] += n; s[1] -= n
      if (!s[1]) this.l.splice(i, 1)
      return at
    }
    return -1
  }
  give(at, n) {
    if (!n) return
    let i = 0
    while (i < this.l.length && this.l[i][0] < at) i++
    this.l.splice(i, 0, [at, n])
    const b = this.l[i + 1], a = this.l[i - 1]
    if (b && at + n === b[0]) { this.l[i][1] += b[1]; this.l.splice(i + 1, 1) }
    if (a && a[0] + a[1] === at) { a[1] += this.l[i][1]; this.l.splice(i, 1) }
  }
  grow(size) { this.give(this.size, size - this.size); this.size = size }
}

// vertices and indices of many pieces in one geometry
export class Arena {
  constructor(mesh, layout, vertices, indices) {
    this.mesh = mesh; this.layout = layout
    this.v = new Free(vertices); this.i = new Free(indices)
    this._build(vertices, indices)
  }

  _build(nv, ni) {
    const old = this.mesh.geometry, g = new THREE.BufferGeometry()
    for (const [name, T, size, norm] of this.layout) {
      const a = new THREE.BufferAttribute(new T(nv * size), size, norm)
      a.setUsage(THREE.DynamicDrawUsage)
      if (old?.attributes[name]) a.array.set(old.attributes[name].array)
      g.setAttribute(name, a)
    }
    const ix = new THREE.BufferAttribute(new Uint32Array(ni), 1).setUsage(THREE.DynamicDrawUsage)
    if (old?.index) ix.array.set(old.index.array)
    g.setIndex(ix)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    this.mesh.geometry = g
    this.fresh = true
    old?.dispose()
  }

  add(data, index) {
    const nv = data.position.length / 3, ni = index.length
    let v = this.v.take(nv), i = this.i.take(ni)
    if (v < 0 || i < 0) {
      if (v >= 0) this.v.give(v, nv)
      if (i >= 0) this.i.give(i, ni)
      const V = v < 0 ? Math.ceil((this.v.size + nv) * 1.4) : this.v.size, N = i < 0 ? Math.ceil((this.i.size + ni) * 1.4) : this.i.size
      this.v.grow(V); this.i.grow(N)
      this._build(V, N)
      v = this.v.take(nv); i = this.i.take(ni)
    }
    const g = this.mesh.geometry
    for (const [name, , size] of this.layout) { const a = g.attributes[name]; a.array.set(data[name], v * size); this._send(a, v * size, nv * size) }
    const ix = g.index.array
    for (let k = 0; k < ni; k++) ix[i + k] = index[k] + v
    this._send(g.index, i, ni)
    return { v, nv, i, ni }
  }

  _send(a, start, count) { a.addUpdateRange(start, count); a.needsUpdate = true }
  remove(s) { this.v.give(s.v, s.nv); this.i.give(s.i, s.ni) }
}

const CITY = [['position', Float32Array, 3, false], ['normal', Int8Array, 4, true], ['uv', Float32Array, 2, false], ['layer', Uint8Array, 1, false]]

export class Batches {
  constructor(group) {
    this.group = group
    this.sheets = []
    this.tiles = []
    this.frame = -1
    this.reach = 1e9
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    depth.onBeforeCompile = plainBatch
    depth.customProgramCacheKey = () => 'nv-city-depth'
    this.shade = new DrawList(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
    this.shade.name = 'city-shadow'
    this.shade.customDepthMaterial = depth
    this.shade.onBeforeShadow = (r, o, camera, light) => this._cast(light)
    this.shadeArena = null
  }

  // the mesh that draws one sheet
  sheet(id, material, cutout) {
    const mesh = new DrawList(new THREE.BufferGeometry(), material)
    mesh.name = 'city-' + id
    mesh.receiveShadow = true
    mesh.userData.cutout = cutout
    mesh.visible = false
    mesh.onBeforeRender = (r, scene, camera) => { this._look(r, camera, scene.fog); this._fill(this.sheets[id]) }
    this.group.add(mesh)
    this.sheets[id] = { mesh, arena: null, parts: 0 }
  }

  // tile: { cells: [box...], batches: [{ strip, pos, nrm, uv, layer, index, runs: [first, count per cell...] }], shade }
  add(tile) {
    const t = { boxes: tile.cells.map((b) => (b ? new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])) : null)), seen: new Uint8Array(tile.cells.length), hid: new Uint8Array(tile.cells.length), hidN: 0, inside: tile.inside, any: false, d: 0, parts: new Map(), shade: tile.shade, slot: null }
    t.box = new THREE.Box3()
    for (const b of t.boxes) if (b) t.box.union(b)
    for (const b of tile.batches) {
      const s = this.sheets[b.strip], data = { position: b.pos, normal: b.nrm, uv: b.uv, layer: b.layer }
      s.arena ??= new Arena(s.mesh, CITY, Math.max(12000, b.pos.length), Math.max(24000, b.index.length * 2))
      t.parts.set(b.strip, { slot: s.arena.add(data, b.index), runs: b.runs })
      s.parts++
      s.mesh.visible = true
    }
    this.tiles.push(t)
    this.frame = -1
    return t
  }

  remove(t) {
    for (const [id, p] of t.parts) { const s = this.sheets[id]; s.arena.remove(p.slot); if (!--s.parts) s.mesh.visible = false }
    if (t.slot) { this.shadeArena.remove(t.slot); t.slot = null }
    const i = this.tiles.indexOf(t)
    if (i >= 0) this.tiles.splice(i, 1)
    this.frame = -1
  }

  // which tiles near the player may cast shadows; one new tile at a time
  shadows(x, z, reach) {
    let busy = false
    for (const t of this.tiles) {
      const b = t.box, d = Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))
      if (t.slot && d > reach * 1.5) { this.shadeArena.remove(t.slot); t.slot = null }
      else if (!t.slot && d < reach && !busy && t.shade?.index.length) {
        this.shadeArena ??= new Arena(this.shade, [['position', Float32Array, 3, false]], 60000, 90000)
        t.slot = this.shadeArena.add({ position: t.shade.pos }, t.shade.index)
        busy = true
      }
    }
    return busy
  }

  // once per picture: what does this camera see, nearest tiles first
  // Fog hides the ground and low houses at the very end, and leaves of trees a little before that; only what stands up
  // against the sky is still drawn there.
  _look(renderer, camera, fog) {
    const n = renderer.info.render.frame
    if (n === this.frame && camera === this.eye) return
    this.frame = n; this.eye = camera
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const e = camera.matrixWorld.elements, x = e[12], y = e[13], z = e[14], end = fog ? fog.far : 1e9, thick = end * 0.88, leaves = end * 0.8
    const B = renderer.behind?.n && renderer.behind.camera === camera ? renderer.behind : null
    for (const t of this.tiles) {
      const b = t.box
      t.d = away(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))
      t.any = t.d < this.reach && _frustum.intersectsBox(b)
      const deep = away(Math.max(x - b.min.x, b.max.x - x), Math.max(z - b.min.z, b.max.z - z)) > leaves
      if (t.any && B && t.hidN !== B.n) this._hide(t, B)
      if (t.any) for (let i = 0; i < t.boxes.length; i++) {
        const c = t.boxes[i]
        t.seen[i] = c && !(B && t.hid[i] && !(t.hid[i] & B.fresh)) && _frustum.intersectsBox(c) ? 1 : 0
        if (!deep || !t.seen[i]) continue
        const d = away(Math.max(c.min.x - x, 0, x - c.max.x), Math.max(c.min.z - z, 0, z - c.max.z)), up = c.max.y - y
        if (d > thick && up < d * (d > end ? 0.07 : 0.045)) t.seen[i] = 0
        else if (d > leaves) t.seen[i] = 2 // without leaves
      }
    }
    this.tiles.sort(nearer)
  }

  // cells behind houses, asked once for every new depth map (core/Behind.js)
  _hide(t, B) {
    t.hidN = B.n
    for (let i = 0; i < t.boxes.length; i++) { const c = t.boxes[i]; t.hid[i] = c ? B.hides(c.min.x, c.min.y, c.min.z, c.max.x, c.max.y, c.max.z) || this._within(t.inside?.[i], B) : 0 }
  }

  // hidden when all that stands in it is. The part that was seen last is asked first.
  _within(a, B) {
    if (!a) return 0
    let sides = 16
    for (let o = 0; o < a.length; o += 6) {
      const h = B.hides(a[o], a[o + 1], a[o + 2], a[o + 3], a[o + 4], a[o + 5])
      if (h) { sides |= h; continue }
      if (o) for (let k = 0; k < 6; k++) { const v = a[k]; a[k] = a[o + k]; a[o + k] = v }
      return 0
    }
    return sides
  }

  _fill(s) {
    const m = s.mesh, id = this.sheets.indexOf(s)
    m.reset()
    for (const t of this.tiles) {
      if (!t.any) continue
      const p = t.parts.get(id)
      if (p) this._runs(m, p.runs, p.slot.i, t.seen, m.userData.cutout ? 1 : 2)
    }
  }

  _runs(mesh, runs, at, seen, most) { for (let i = 0; i < seen.length; i++) if (seen[i] && seen[i] <= most && runs[2 * i + 1]) mesh.range(at + runs[2 * i], runs[2 * i + 1]) }

  _cast(light) {
    this.shade.reset()
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse))
    for (const t of this.tiles) {
      if (!t.slot || !_frustum.intersectsBox(t.box)) continue
      for (let i = 0; i < t.boxes.length; i++) if (t.boxes[i] && t.shade.runs[2 * i + 1] && _frustum.intersectsBox(t.boxes[i])) this.shade.range(t.slot.i + t.shade.runs[2 * i], t.shade.runs[2 * i + 1])
    }
  }

  dispose() { for (const s of this.sheets) s?.mesh.geometry.dispose(); this.shade.geometry.dispose() }
}
const nearer = (a, b) => a.d - b.d
const away = (x, z) => Math.sqrt(x * x + z * z) // Math.hypot makes an object for every number
