// The light the sky throws on cars, people and glass: scene.environment. The sky is photographed one side per frame,
// blurred for rough surfaces in one more, and then faded over the map in use, so nothing jumps and nothing waits.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

export class EnvLight {
  constructor(three, material, { size = 64, fade = 1.6, rest = 1 } = {}) {
    this.r = three; this.fade = fade; this.rest = rest
    this.scene = new THREE.Scene()
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), material))
    this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false })
    this.cam = new THREE.CubeCamera(0.1, 100, this.cube)
    this.cam.coordinateSystem = three.coordinateSystem
    this.cam.updateCoordinateSystem(); this.cam.updateMatrixWorld(true)
    this.blur = new THREE.PMREMGenerator(three)
    this.next = null; this.live = null
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      name: 'sky-light-fade', uniforms: { tNext: { value: null }, uShare: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: 'uniform sampler2D tNext; uniform float uShare; varying vec2 vUv; void main(){ gl_FragColor = vec4( texture2D( tNext, vUv ).rgb, uShare ); }',
    }))
    this.step = 0; this.t = 0; this.done = 0
  }

  get texture() { return this.live.texture }

  // another level: the maps of the old size are given back. Draw it with now() afterwards.
  fit(size, rest) {
    this.rest = rest
    if (size === this.cube.width) return false
    this.cube.setSize(size, size)
    this.next?.dispose(); this.live?.dispose(); this.next = this.live = null
    return true
  }

  _side(i) { this.r.setRenderTarget(this.cube, i); this.r.render(this.scene, this.cam.children[i]) }

  _soften() {
    this.next = this.blur.fromCubemap(this.cube.texture, this.next)
    if (this.live) return
    const a = this.next.texture
    this.live = new THREE.WebGLRenderTarget(this.next.width, this.next.height, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: a.colorSpace, depthBuffer: false })
    this.live.texture.mapping = a.mapping; this.live.texture.name = 'sky-light'
  }

  _lay(share) {
    const r = this.r, auto = r.autoClear, u = this.quad.material.uniforms
    u.tNext.value = this.next.texture; u.uShare.value = share
    r.autoClear = false
    r.setRenderTarget(this.live)
    this.quad.render(r)
    r.autoClear = auto
  }

  // everything at once: at the start, and when somebody sets the clock
  now() {
    const was = this.r.getRenderTarget()
    for (let i = 0; i < 6; i++) this._side(i)
    this._soften(); this._lay(1)
    this.r.setRenderTarget(was)
    this.step = 0; this.t = 0
  }

  update(dt, hold) {
    if (hold && this.step < 7) { this.step = 0; return }
    const r = this.r, was = r.getRenderTarget()
    this.t += dt
    if (this.step === 0 && this.t < this.rest) return
    if (this.step < 6) this._side(this.step++)
    else if (this.step === 6) { this._soften(); this.step = 7; this.t = this.done = 0 } else if (this.odd = !this.odd) {
      // shares that add up to an even fade from the old map to the new one
      const to = Math.min(1, this.t / this.fade)
      this._lay(to >= 1 ? 1 : (to - this.done) / (1 - this.done))
      this.done = to
      if (to >= 1) { this.step = 0; this.t = 0 }
    }
    r.setRenderTarget(was)
  }
}
