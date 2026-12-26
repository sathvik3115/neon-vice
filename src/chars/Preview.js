import * as THREE from 'three'
import { Humanoid } from './Humanoid.js'
import { characterLook } from './presets.js'
import { patchVertexRoughness } from './WeaponModels.js'

const TURN = 0.45 // rad/s
const FRAME = 1 / 45

// A character on a small stage, with its own renderer, for menus.
export class CharacterPreview {
  constructor(canvas, { background = null } = {}) {
    this.canvas = canvas
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: background == null, powerPreference: 'low-power' }))
    r.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.75))
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = 1.05
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFSoftShadowMap
    if (background == null) r.setClearColor(0, 0)

    const scene = (this.scene = new THREE.Scene())
    if (background != null) scene.background = new THREE.Color(background)
    scene.add(new THREE.HemisphereLight(0xd8e6ff, 0xb87a92, 1.5))
    const key = new THREE.DirectionalLight(0xfff0dc, 2.9)
    key.position.set(1.6, 3.4, 2.8)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.radius = 5
    key.shadow.normalBias = 0.02
    Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 1.6, bottom: -1.6, near: 0.5, far: 8 })
    const pink = new THREE.DirectionalLight(0xff4fa3, 2.2)
    pink.position.set(-2.6, 1.8, -2.2)
    const cyan = new THREE.DirectionalLight(0x35d6ff, 1.5)
    cyan.position.set(2.8, 1.2, -2)
    scene.add(key, pink, cyan)
    this.key = key

    this.floorMat = new THREE.MeshStandardMaterial({ color: 0x2a1d4a, roughness: 0.55 })
    this.floor = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.05, 48).translate(0, -0.025, 0), this.floorMat)
    this.floor.receiveShadow = true
    this.rimMat = new THREE.MeshBasicMaterial({ color: 0xff5fae })
    this.rim = new THREE.Mesh(new THREE.TorusGeometry(0.735, 0.008, 6, 64).rotateX(Math.PI / 2), this.rimMat)
    scene.add(this.floor, this.rim)

    this.bodyMat = patchVertexRoughness(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0 }), 0.55)
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30)
    this.turn = 0.25
    this.spin = TURN
    this.drag = null
    this.char = null
    this.size = [0, 0]
    this.raf = 0
    this.acc = 0

    this._tick = (now) => {
      this.raf = requestAnimationFrame(this._tick)
      const dt = Math.min(0.1, (now - this.last) / 1000)
      this.last = now
      this.acc += dt
      if (this.acc < FRAME - 0.002 && !this.drag) return
      this._frame(Math.min(this.acc, 0.05))
      this.acc = 0
    }
    this._down = (e) => {
      if (e.button) return
      this.drag = { id: e.pointerId, x: e.clientX }
      this.spin = 0
      canvas.setPointerCapture?.(e.pointerId)
      canvas.style.cursor = 'grabbing'
    }
    this._move = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return
      const d = (e.clientX - this.drag.x) * 0.012
      this.drag.x = e.clientX
      this.turn += d
      this.spin = this.spin * 0.6 + d * 60 * 0.4
    }
    this._up = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return
      this.drag = null
      this.spin = THREE.MathUtils.clamp(this.spin, -9, 9)
      canvas.style.cursor = 'grab'
    }
    canvas.style.cursor = 'grab'
    canvas.style.touchAction = 'pan-y'
    canvas.addEventListener('pointerdown', this._down)
    canvas.addEventListener('pointermove', this._move)
    canvas.addEventListener('pointerup', this._up)
    canvas.addEventListener('pointercancel', this._up)
  }

  // A look object, a character from CHARACTERS, or a character id
  setLook(look) {
    if (this.disposed) return
    look = typeof look === 'string' || look == null ? characterLook(look) : look.look ?? look
    this._clear()
    this.look = look
    const h = (this.char = new Humanoid({ ...look, full: true }))
    h.stage = [this.renderer, this.scene, this.camera]
    h.onSkin = () => { if (!this.raf && this.char === h) this._frame(0) }
    h.mesh.material = this.bodyMat
    h.lookAt(this.camera.position)
    this.scene.add(h.root)
    h.snap()
    if (!this.raf) this._frame(0)
  }

  setSize(w, h) {
    if (this.disposed || !(w > 0) || !(h > 0)) return
    if (w === this.size[0] && h === this.size[1]) return
    this.size = [w, h]
    this.renderer.setSize(w, h, false)
    const c = this.camera
    c.aspect = w / h
    // Whole figure and stage in view, whatever the shape
    const f = Math.tan((c.fov * Math.PI) / 360)
    this.far = { d: Math.max(1.13 / f, 0.8 / (f * c.aspect)) + 0.35, y: 1.25, t: 0.97 }
    this.near = Math.max(0.36 / f, 0.33 / (f * c.aspect)) + 0.2
    c.updateProjectionMatrix()
    this._aim(1)
    if (!this.raf) this._frame(0)
  }

  // 'body' turns round slowly; 'head' comes close and only sways, so the face stays in sight
  view(name) {
    if (this.close === (name === 'head')) return
    this.close = name === 'head'
    this.sway = 0
    if (this.close) { this.turn = Math.atan2(Math.sin(this.turn), Math.cos(this.turn)); this.spin = 0 }
    if (!this.raf) { this._aim(1); this._frame(0) }
  }

  _aim(k) {
    if (!this.far) return
    const c = this.camera, h = this.look?.height ?? 1.8, to = this.close ? { d: this.near, y: h * 0.945, t: h * 0.925 } : this.far, a = (this.at ??= { ...to })
    for (const q in to) a[q] += (to[q] - a[q]) * k
    c.position.set(0, a.y, a.d)
    c.lookAt(0, a.t, 0)
    this.char?.lookAt(c.position)
  }

  start() {
    if (this.raf || this.disposed) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this._tick)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.drag = null
  }

  _frame(dt) {
    const h = this.char
    if (h) {
      if (dt > 0) this._aim(1 - Math.exp(-dt * 7))
      if (!this.drag && this.close) {
        this.sway += dt
        this.turn += (Math.sin(this.sway * 0.7) * 0.75 + 0.2 - this.turn) * (1 - Math.exp(-dt * 2.2))
      } else if (!this.drag) {
        this.spin += (TURN - this.spin) * (1 - Math.exp(-dt * 1.4))
        this.turn += this.spin * dt
      }
      h.root.rotation.y = this.turn
      if (dt > 0) h.update(dt)
    }
    if (this.size[0]) this.renderer.render(this.scene, this.camera)
  }

  _clear() {
    if (!this.char) return
    this.scene.remove(this.char.root)
    this.char.dispose()
    this.char = null
  }

  dispose() {
    if (this.disposed) return
    this.stop()
    this._clear()
    this.disposed = true
    const c = this.canvas
    c.removeEventListener('pointerdown', this._down)
    c.removeEventListener('pointermove', this._move)
    c.removeEventListener('pointerup', this._up)
    c.removeEventListener('pointercancel', this._up)
    this.floor.geometry.dispose(); this.rim.geometry.dispose()
    this.floorMat.dispose(); this.rimMat.dispose(); this.bodyMat.dispose()
    this.key.shadow.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
