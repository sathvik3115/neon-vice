// Instanced things drawn only where they can be seen. A system fills its InstancedMesh as usual (setMatrixAt, count,
// needsUpdate) but hands it over with add() instead of putting it in the scene; what is drawn is a second mesh with
// just the instances in view, and a third one, for the shadow map only, with those close to the player.
import * as THREE from 'three'

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Vector3()
const bare = new THREE.MeshBasicMaterial()

export class Instances {
  constructor(renderer) {
    this.renderer = renderer
    this.list = new Map()
    this.at = new THREE.Vector3(1e9, 0, 0); this.turn = new THREE.Quaternion(); this.lens = 0
    this.focus = new THREE.Vector3()
  }

  // far: metres at which a thing of this kind is too small to matter; worked out from its size when left out
  add(scene, src, { far = 0, cast = src.castShadow, reach = 0 } = {}) {
    const g = src.geometry, q = this.renderer.q
    if (!g.boundingSphere) g.computeBoundingSphere()
    const r = g.boundingSphere.radius, k = q.small
    const e = {
      src, scene, view: this._view(src, src.material), shade: null, seen: -1, seenC: -1, n: -1, r,
      far: far || Math.min(230, Math.max(34, r * 170 + 20)) * k, reach: reach || q.propShade + Math.min(40, r * 10),
    }
    e.view.receiveShadow = src.receiveShadow; e.view.renderOrder = src.renderOrder; e.view.name = src.name
    scene.add(e.view)
    if (cast && q.shadows) {
      e.shade = this._view(src, bare)
      e.shade.name = src.name + '-shadow'
      if (src.customDepthMaterial) e.shade.customDepthMaterial = src.customDepthMaterial
      this.renderer.shadowOnly(e.shade)
      scene.add(e.shade)
    }
    this.list.set(src, e)
    return src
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
  }

  _pick(e, n) {
    const A = e.src.instanceMatrix.array, C = e.src.instanceColor?.array, V = e.view, B = V.instanceMatrix.array, D = V.instanceColor?.array, T = e.shade?.instanceMatrix.array, o = e.src.geometry.boundingSphere.center
    const zoom = Math.max(1, this.lens / 1.43), far = (e.far * zoom) ** 2, reach = e.reach ** 2, P = _f.planes, eye = this.at, F = this.focus
    let k = 0, s = 0
    for (let i = 0, a = 0; i < n; i++, a += 16) {
      const x = A[a + 12], y = A[a + 13], z = A[a + 14], d = (x - eye.x) ** 2 + (z - eye.z) ** 2 + (y - eye.y) ** 2
      if (T && (x - F.x) ** 2 + (z - F.z) ** 2 < reach) { const b = s++ * 16; for (let j = 0; j < 16; j++) T[b + j] = A[a + j] }
      if (!(d < far)) continue
      const size = Math.sqrt(Math.max(A[a] ** 2 + A[a + 1] ** 2 + A[a + 2] ** 2, A[a + 4] ** 2 + A[a + 5] ** 2 + A[a + 6] ** 2, A[a + 8] ** 2 + A[a + 9] ** 2 + A[a + 10] ** 2))
      _c.set(x + A[a] * o.x + A[a + 4] * o.y + A[a + 8] * o.z, y + A[a + 1] * o.x + A[a + 5] * o.y + A[a + 9] * o.z, z + A[a + 2] * o.x + A[a + 6] * o.y + A[a + 10] * o.z)
      // some room for a camera that turns a little without a new pick
      const r = -(e.r * size + 0.8 + Math.sqrt(d) * 0.045)
      let out = false
      for (let j = 0; j < 6 && !out; j++) out = P[j].normal.dot(_c) + P[j].constant < r
      if (out) continue
      const b = k * 16
      for (let j = 0; j < 16; j++) B[b + j] = A[a + j]
      if (D) { D[k * 3] = C[i * 3]; D[k * 3 + 1] = C[i * 3 + 1]; D[k * 3 + 2] = C[i * 3 + 2] }
      k++
    }
    V.count = k; V.visible = k > 0
    if (k) { send(V.instanceMatrix, k * 16); if (D) send(V.instanceColor, k * 3) }
    if (e.shade) { e.shade.count = s; e.shade.userData.off = !s; if (s) send(e.shade.instanceMatrix, s * 16) }
  }
}

function send(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true }
