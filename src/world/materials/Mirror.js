// The city upside down: a second, smaller picture from below the water, for the sea (quality.reflect 2), drawn while there
// is sea in view. City, sky, lamps and signs only. .texture is the picture, .matrix turns a place in the world
// into a place on it; .size (share of the frame), .every (one in so many frames) and .reach (metres) may be changed.
import * as THREE from 'three'
import { WORLD_FX } from '../World.js'

const _n = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _at = new THREE.Vector3(), _look = new THREE.Vector3(), _up = new THREE.Vector3(), _q = new THREE.Vector4(), _c = new THREE.Vector4(), _plane = new THREE.Plane(), _rot = new THREE.Matrix4(), _size = new THREE.Vector2(), _dir = new THREE.Vector3()
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
const LEVEL = -0.03 // of the sea, metres
const KEEP = new Set(['world', 'adverts', 'signals', 'mall-signs'])

export class Mirror {
  constructor(game) {
    this.game = game
    this.size = 0.35; this.every = 2; this.reach = 400
    this.matrix = WORLD_FX.uNvMirrorM.value
    this.blank = WORLD_FX.uNvMirror.value
    this.texture = this.blank
    this.on = false          // drawn for this picture
    this.stats = { calls: 0, triangles: 0, ms: 0 }
    this.eye = new THREE.PerspectiveCamera()
    this.eye.matrixAutoUpdate = false
    this.n = 0; this.k = 0; this.t = 0; this.sea = false; this.hidden = []
    game.renderer.effects.add('mirror', { level: 2, cost: 2, change: (on) => { this.allowed = on } })
  }

  // is there open water in what the camera looks at?
  _seaAhead(cam) {
    const nav = this.game.nav
    if (!nav?.h) return false
    cam.getWorldDirection(_dir)
    const yaw = Math.atan2(_dir.x, _dir.z)
    for (let a = -2; a <= 2; a++) for (const d of [12, 35, 80, 160, 280]) { const i = nav._i(cam.position.x + Math.sin(yaw + a * 0.3) * d, cam.position.z + Math.cos(yaw + a * 0.3) * d); if (i < 0 || nav.surf[i] === 255) return true }
    return false
  }

  update(dt) {
    const g = this.game, cam = g.camera
    if ((this.t -= dt) <= 0) { this.t = 0.4; this.sea = this.allowed && this._seaAhead(cam) }
    const want = this.allowed && this.sea && g.quality.reflect > 1 && !g.sky.indoor && !g.ui?.bigMap?.covers && cam.position.y > LEVEL + 0.15
    this.k = Math.max(0, Math.min(1, this.k + (want ? dt : -dt) * 3))
    WORLD_FX.uNvMirrorK.value = this.k
    this.on = false
    if (!want) { if (this.k <= 0 && this.texture !== this.blank) this._drop(); return }
    if (this.n++ % this.every) return
    this._draw(cam)
  }

  _drop() { WORLD_FX.uNvMirror.value = this.texture = this.blank; this.rt?.dispose(); this.rt = null }

  _draw(cam) {
    const g = this.game, r = g.renderer.three, scene = g.scene, eye = this.eye, t0 = performance.now()
    r.getDrawingBufferSize(_size)
    const w = Math.max(64, Math.round(_size.x * this.size)), h = Math.max(64, Math.round(_size.y * this.size))
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h)
    cam.updateMatrixWorld()
    // the camera mirrored in the plane, looking up
    _p.setFromMatrixPosition(cam.matrixWorld)
    _rot.extractRotation(cam.matrixWorld)
    _at.set(0, 0, -1).applyMatrix4(_rot)
    eye.position.set(_p.x, 2 * LEVEL - _p.y, _p.z)
    _look.set(_at.x, -_at.y, _at.z).add(eye.position)
    _up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n)
    eye.up.copy(_up)
    eye.lookAt(_look)
    eye.near = cam.near; eye.far = cam.far
    eye.updateMatrix(); eye.matrixWorld.copy(eye.matrix); eye.matrixWorldInverse.copy(eye.matrixWorld).invert()
    eye.projectionMatrix.copy(cam.projectionMatrix)
    // a little more than the eye sees: waves look past the edge
    eye.projectionMatrix.elements[0] *= 0.86; eye.projectionMatrix.elements[5] *= 0.92
    this.matrix.copy(BIAS).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    // nothing below the plane may show: the near side of the view is laid along it (Lengyel)
    _plane.setFromNormalAndCoplanarPoint(_n, _look.set(_p.x, LEVEL - 0.02, _p.z)).applyMatrix4(eye.matrixWorldInverse)
    _c.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant)
    const e = eye.projectionMatrix.elements
    _q.set((Math.sign(_c.x) + e[8]) / e[0], (Math.sign(_c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    _c.multiplyScalar(2 / _c.dot(_q))
    e[2] = _c.x; e[6] = _c.y; e[10] = _c.z + 1; e[14] = _c.w
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()

    const hidden = this.hidden, B = g.world.batches, reach = B.reach, info = r.info.render, calls = info.calls, tris = info.triangles, points = info.points
    hidden.length = 0
    for (const o of scene.children) if (o.visible && !o.isLight && !KEEP.has(o.name) && o !== g.sky.dome && o !== g.citylights?.glow && (o.isMesh || o.isPoints || o.isLine || o.children.length)) { o.visible = false; hidden.push(o) }
    WORLD_FX.uNvMirror.value = this.blank // never read what is being drawn
    const K = WORLD_FX.uNvMirrorK, S = WORLD_FX.uNvSsr, k = K.value, ssr = S.value, shadows = r.shadowMap.render, held = r.getRenderTarget()
    K.value = S.value = 0
    r.shadowMap.render = () => {}    // the shadow map stays as the last picture left it
    B.reach = this.reach
    try {
      r.setRenderTarget(this.rt)
      r.clear()
      r.render(scene, eye)
    } finally {
      r.setRenderTarget(held)
      r.shadowMap.render = shadows
      B.reach = reach
      for (const o of hidden) o.visible = true
      K.value = k; S.value = ssr
    }
    this.stats.calls = info.calls - calls; this.stats.triangles = info.triangles - tris; this.stats.ms = performance.now() - t0
    info.calls = calls; info.triangles = tris; info.points = points
    WORLD_FX.uNvMirror.value = this.texture = this.rt.texture
    this.on = true
  }
}
