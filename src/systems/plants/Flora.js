// Everything that grows, in one draw: an instanced multi-draw with one item for each version of each kind. Which plants
// are in view, and how close, is worked out here before a picture whenever the camera has moved.
import * as THREE from 'three'
import { ROW, HEAD } from './material.js'
import { NUM, CARD, EACH } from './data.js'

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _c = new THREE.Vector3()

export class Flora extends THREE.Mesh {
  constructor(geometry, material, kinds, room = 1500) {
    super(geometry, material)
    this.kinds = kinds; this.slots = kinds.length * EACH
    this.isBatchedMesh = true
    this._multiDrawCount = 0
    this._multiDrawStarts = this._multiDrawCounts = this._multiDrawInstances = new Int32Array(0)
    this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = null
    this.frustumCulled = false; this.matrixAutoUpdate = false
    this.raycast = () => {}
    this.u = { value: null }
    this.count = new Int32Array(this.slots); this.start = new Int32Array(this.slots)
    this.n = this.tris = 0; this.stamp = 0
    this._room(room)
    this.onAfterRender = this.onAfterShadow = (r) => { if (this._info) { r.info.update = this._info; this._info = null } }
  }

  _room(n) {
    const rows = Math.ceil((n * 2 + HEAD / 4) / ROW)
    this.cap = Math.floor((rows * ROW - HEAD / 4) / 2)
    this.data = new Float32Array(rows * ROW * 4)
    this.pick = new Array(this.cap); this.slot = new Uint8Array(this.cap); this.at = new Int32Array(this.cap)
    this.u.value?.dispose()
    this.u.value = new THREE.DataTexture(this.data, ROW, rows, THREE.RGBAFormat, THREE.FloatType)
    this.full = false
  }

  begin() { if (this.full) this._room(Math.ceil(this.cap * 1.6)); this.n = 0; this.count.fill(0) }
  add(P, q, slot) {
    if (this.n >= this.cap) { this.full = true; return }
    this.pick[this.n] = P; this.at[this.n] = q; this.slot[this.n++] = slot; this.count[slot]++
  }
  // sorted by version into the texture
  end() {
    const { count, start, data, kinds } = this
    let at = 0, items = 0, tris = 0
    for (let s = 0; s < this.slots; s++) { start[s] = data[s] = at; at += count[s]; if (count[s]) items++ }
    for (let i = 0; i < this.n; i++) {
      const P = this.pick[i], q = this.at[i], o = HEAD + start[this.slot[i]]++ * 8
      for (let k = 0; k < 8; k++) data[o + k] = P[q + k]
    }
    if (this._multiDrawCounts.length < items) { this._multiDrawStarts = new Int32Array(this.slots); this._multiDrawCounts = new Int32Array(this.slots); this._multiDrawInstances = new Int32Array(this.slots) }
    let i = 0
    // near ones first, pictures last: what they hide need not be worked out
    for (let v = 0; v < EACH; v++) for (let s = v; s < this.slots; s += EACH) {
      if (!count[s]) continue
      const [from, len] = kinds[(s / EACH) | 0].at[s % EACH]
      this._multiDrawStarts[i] = from * 4; this._multiDrawCounts[i] = len; this._multiDrawInstances[i++] = count[s]
      tris += len / 3 * count[s]
    }
    this._multiDrawCount = items; this.tris = tris
    if (!items) return
    const t = this.u.value, rows = Math.ceil((this.n * 2 + HEAD / 4) / ROW)
    t.clearUpdateRanges?.(); t.addUpdateRange?.(0, rows * ROW * 4); t.needsUpdate = true
  }

  // three counts an instanced multi-draw wrongly
  tell(r) {
    const info = r.info, was = this._info = info.update
    let first = true
    info.update = (n, mode) => { if (first) { first = false; was.call(info, this.tris * 3, mode, 1) } }
  }
}

// near: metres to which a nine metre tree is drawn in full, mid: to which it is a lighter mesh
export const LEVELS = {
  low: { near: 9, mid: 34, small: 0.7, shade: 0, solid: 0 },
  medium: { near: 15, mid: 50, small: 1, shade: 105, solid: 30 },
  high: { near: 28, mid: 105, small: 1.35, shade: 170, solid: 60 },
}

const nearer = (a, b) => a.away - b.away
// what this camera sees of the loaded tiles
export function look(flora, tiles, camera, fogEnd, L, hidden) {
  _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  const e = camera.matrixWorld.elements, x = e[12], y = e[13], z = e[14], planes = _f.planes, zoom = Math.max(1, camera.projectionMatrix.elements[5] / 1.43), end = fogEnd * 0.84, kinds = flora.kinds
  flora.begin()
  for (const t of tiles) { const b = t.box, dx = (b.min.x + b.max.x) / 2 - x, dz = (b.min.z + b.max.z) / 2 - z; t.away = dx * dx + dz * dz }
  tiles.sort(nearer)
  for (const t of tiles) {
    const b = t.box, dx = Math.max(b.min.x - x, 0, x - b.max.x), dz = Math.max(b.min.z - z, 0, z - b.max.z)
    if (!(dx * dx + dz * dz < end * end) || !_f.intersectsBox(b) || hidden?.(b)) continue
    const P = t.P
    for (let i = 0, q = 0; i < t.n; i++, q += NUM) {
      const px = P[q] - x, pz = P[q + 2] - z, h = P[q + 9], d = Math.sqrt(px * px + pz * pz), far = Math.min(end, (h * 52 + 22) * L.small * zoom)
      if (!(d < far)) continue
      _c.set(P[q], P[q + 1] + h / 2, P[q + 2])
      const r = -(P[q + 8] + 0.6 + d * 0.03)
      let out = false
      for (let j = 0; j < 4 && !out; j++) out = planes[j].normal.dot(_c) + planes[j].constant < r
      if (out) continue
      const k = P[q + 10], up = P[q + 1] - y, D = Math.sqrt(d * d + up * up) / zoom, size = Math.min(1.25, Math.max(0.4, h / 9)), at = kinds[k].at
      flora.add(P, q, k * EACH + (D > L.mid * size && at[CARD] ? CARD + (d < 85 ? 0 : d < 135 ? 1 : d < 210 ? 2 : 3) : D > L.near * size && at[1] ? 1 : 0))
    }
  }
  flora.end()
}

// what throws a shadow near the player: a mesh close by, its picture turned to the sun further out
export function shade(flora, tiles, focus, L) {
  const kinds = flora.kinds, R = L.shade
  flora.begin()
  for (const t of tiles) {
    const b = t.box, dx = Math.max(b.min.x - focus.x, 0, focus.x - b.max.x), dz = Math.max(b.min.z - focus.z, 0, focus.z - b.max.z)
    if (!(dx * dx + dz * dz < R * R)) continue
    const P = t.P
    for (let i = 0, q = 0; i < t.n; i++, q += NUM) {
      const px = P[q] - focus.x, pz = P[q + 2] - focus.z, d = Math.sqrt(px * px + pz * pz), h = P[q + 9]
      if (!(d < R) || h < 0.6 || (h < 2 && d > 45)) continue
      const k = P[q + 10], at = kinds[k].at
      flora.add(P, q, k * EACH + (d > L.solid && at[CARD] ? CARD : at[1] ? 1 : 0))
    }
  }
  flora.end()
}
