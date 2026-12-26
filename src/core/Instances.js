// Instanced things drawn only where they can be seen. A system fills its InstancedMesh as usual (setMatrixAt, count,
// needsUpdate) but hands it over with add() instead of putting it in the scene; what is drawn is a second mesh with
// just the instances in view, and a third one, for the shadow map only, with those close to the player. Kinds with the
// same vertex coloured material are drawn together (Slots.js), and so are all their shadows.
import * as THREE from 'three'
import { Slots, fits } from './Slots.js'

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Vector3()
const bare = new THREE.MeshBasicMaterial()

export class Instances {
  constructor(renderer) {
    this.renderer = renderer
    this.list = new Map()
    this.groups = new Map()
    this.at = new THREE.Vector3(1e9, 0, 0); this.turn = new THREE.Quaternion(); this.lens = 0
    this.focus = new THREE.Vector3()
  }

  // far: metres at which a thing of this kind is too small to matter; worked out from its size when left out
  add(scene, src, { far = 0, cast = src.castShadow, reach = 0 } = {}) {
    const g = src.geometry, q = this.renderer.q
    if (!g.boundingSphere) g.computeBoundingSphere()
    const r = g.boundingSphere.radius, k = q.small
    const e = {
      src, scene, opts: { far, reach }, view: null, shade: null, kind: null, dark: null, seen: -1, seenC: -1, n: -1, r,
      far: far || Math.min(230, Math.max(34, r * 170 + 20)) * k, reach: reach || q.propShade + Math.min(40, r * 10),
    }
    const together = fits(src), cap = src.instanceMatrix.count
    if (together) e.kind = this._join(e, `${src.material.uuid} ${src.receiveShadow} ${src.renderOrder}`, src.material, src.geometry.attributes.uv && src.material.map ? ['position', 'normal', 'color', 'uv'] : ['position', 'normal', 'color'], cap)
    else {
      e.view = this._view(src, src.material)
      e.view.receiveShadow = src.receiveShadow; e.view.renderOrder = src.renderOrder; e.view.name = src.name
      scene.add(e.view)
    }
    if (cast && q.shadows && !src.customDepthMaterial) e.dark = this._join(e, 'shadow', bare, ['position'], cap)
    else if (cast && q.shadows) {
      e.shade = this._view(src, bare)
      e.shade.name = src.name + '-shadow'
      if (src.customDepthMaterial) e.shade.customDepthMaterial = src.customDepthMaterial
      this.renderer.shadowOnly(e.shade)
      scene.add(e.shade)
    }
    this.list.set(src, e)
    return src
  }

  // a place in the mesh that draws all things of one sort
  _join(e, key, material, names, cap) {
    const all = this.groups.get(key) || []
    this.groups.set(key, all)
    let G = all.find((g) => g.scene === e.scene && !g.full)
    if (!G) {
      all.push(G = new Slots(material, names))
      G.scene = e.scene; G.name = key === 'shadow' ? 'things-shadow' : 'things'; G.dim = key === 'shadow'
      G.receiveShadow = !G.dim && e.src.receiveShadow; G.renderOrder = e.src.renderOrder; G.visible = false
      if (G.dim) this.renderer.shadowOnly(G)
      e.scene.add(G)
    }
    const k = G.join(e.src.geometry, cap)
    k.group = G; k.key = key
    return k
  }

  _leave(k) {
    const G = k.group, all = this.groups.get(k.key)
    G.leave(k)
    if (G.used) return
    all.splice(all.indexOf(G), 1)
    if (!all.length) this.groups.delete(k.key)
    G.removeFromParent(); this.renderer.stand.delete(G); G.dispose()
  }

  _view(src, material) {
    const v = new THREE.InstancedMesh(src.geometry, material, src.instanceMatrix.count)
    v.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    if (src.instanceColor && material !== bare) v.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(src.instanceColor.array.length), 3).setUsage(THREE.DynamicDrawUsage)
    v.count = 0; v.visible = false; v.frustumCulled = false; v.raycast = () => {}
    return v
  }

  remove(src) {
    const e = this.list.get(src)
    if (!e) return
    this.list.delete(src)
    for (const v of [e.view, e.shade]) if (v) { v.removeFromParent(); this.renderer.stand.delete(v); v.dispose() }
    for (const k of [e.kind, e.dark]) if (k) this._leave(k)
  }

  // another quality level: other distances, and shadows for what was made without them on low
  refit(casts) {
    for (const [src, e] of [...this.list]) {
      const m = src.material
      if (casts?.test(src.name) && e.r > 0.35 && !m.transparent) src.castShadow = true
      this.remove(src); this.add(e.scene, src, { ...e.opts, cast: src.castShadow })
    }
  }

  // before every picture
  update(camera, focus) {
    if (!this.list.size) return
    camera.updateMatrixWorld()
    camera.matrixWorld.decompose(_p, _q, _s)
    const lens = camera.projectionMatrix.elements[5], moved = _p.distanceToSquared(this.at) > 0.36 || Math.abs(_q.dot(this.turn)) < 0.99985 || Math.abs(lens - this.lens) > 0.01
    if (moved) { this.at.copy(_p); this.turn.copy(_q); this.lens = lens }
    if (focus) this.focus.copy(focus)
    let planes = false
    for (const e of this.list.values()) {
      const S = e.src, v = S.instanceMatrix.version, c = S.instanceColor ? S.instanceColor.version : 0, n = S.visible ? S.count : 0
      if (!moved && v === e.seen && c === e.seenC && n === e.n) continue
      if (!planes) { _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); planes = true }
      e.seen = v; e.seenC = c; e.n = n
      this._pick(e, n)
    }
    for (const all of this.groups.values()) for (const G of all) { G.pack(); if (G.dim) G.userData.off = G.empty; else G.visible = !G.empty }
  }

  _pick(e, n) {
    const A = e.src.instanceMatrix.array, C = e.src.instanceColor?.array, V = e.view, B = V?.instanceMatrix.array, D = V?.instanceColor?.array, T = e.shade?.instanceMatrix.array, K = e.kind, H = e.dark, o = e.src.geometry.boundingSphere.center
    const zoom = Math.max(1, this.lens / 1.43), far = (e.far * zoom) ** 2, reach = e.reach ** 2, P = _f.planes, eye = this.at, F = this.focus
    let k = 0, s = 0
    for (let i = 0, a = 0; i < n; i++, a += 16) {
      const x = A[a + 12], y = A[a + 13], z = A[a + 14], d = (x - eye.x) ** 2 + (z - eye.z) ** 2 + (y - eye.y) ** 2
      if ((T || H) && (x - F.x) ** 2 + (z - F.z) ** 2 < reach) { const b = s++ * 16; if (H) rows(H.d, b, A, a); else for (let j = 0; j < 16; j++) T[b + j] = A[a + j] }
      if (!(d < far)) continue
      const size = Math.sqrt(Math.max(A[a] ** 2 + A[a + 1] ** 2 + A[a + 2] ** 2, A[a + 4] ** 2 + A[a + 5] ** 2 + A[a + 6] ** 2, A[a + 8] ** 2 + A[a + 9] ** 2 + A[a + 10] ** 2))
      _c.set(x + A[a] * o.x + A[a + 4] * o.y + A[a + 8] * o.z, y + A[a + 1] * o.x + A[a + 5] * o.y + A[a + 9] * o.z, z + A[a + 2] * o.x + A[a + 6] * o.y + A[a + 10] * o.z)
      // some room for a camera that turns a little without a new pick
      const r = -(e.r * size + 0.8 + Math.sqrt(d) * 0.045)
      let out = false
      for (let j = 0; j < 6 && !out; j++) out = P[j].normal.dot(_c) + P[j].constant < r
      if (out) continue
      const b = k * 16
      if (K) {
        rows(K.d, b, A, a)
        if (C) { K.d[b + 12] = C[i * 3]; K.d[b + 13] = C[i * 3 + 1]; K.d[b + 14] = C[i * 3 + 2] } else K.d[b + 12] = K.d[b + 13] = K.d[b + 14] = 1
        k++
        continue
      }
      for (let j = 0; j < 16; j++) B[b + j] = A[a + j]
      if (D) { D[k * 3] = C[i * 3]; D[k * 3 + 1] = C[i * 3 + 1]; D[k * 3 + 2] = C[i * 3 + 2] }
      k++
    }
    if (K && (k || K.n)) { K.n = k; K.group.dirty = true }
    if (H && (s || H.n)) { H.n = s; H.group.dirty = true }
    if (V) { V.count = k; V.visible = k > 0 }
    if (V && k) { send(V.instanceMatrix, k * 16); if (D) send(V.instanceColor, k * 3) }
    if (e.shade) { e.shade.count = s; e.shade.userData.off = !s; if (s) send(e.shade.instanceMatrix, s * 16) }
  }
}

// the first three rows of a column by column matrix
function rows(d, b, A, a) {
  d[b] = A[a]; d[b + 1] = A[a + 4]; d[b + 2] = A[a + 8]; d[b + 3] = A[a + 12]
  d[b + 4] = A[a + 1]; d[b + 5] = A[a + 5]; d[b + 6] = A[a + 9]; d[b + 7] = A[a + 13]
  d[b + 8] = A[a + 2]; d[b + 9] = A[a + 6]; d[b + 10] = A[a + 10]; d[b + 11] = A[a + 14]
}
function send(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true }
