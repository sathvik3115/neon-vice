import * as THREE from 'three'
import { Post } from './Post.js'
import { Instances } from './Instances.js'
import { benchmark } from './benchmark.js'
import { Effects } from './effects.js'
import { Shadows } from './Shadows.js'
import { Contact } from './post/Contact.js'
import { Occlusion } from './post/Occlusion.js'
import { Grade, teachLow } from './post/Grade.js'
import { chunks, quad, uniforms } from './post/chunks.js'

teachLow()

// body, car: metres at which people and vehicles change to their next detail level. bodyShade, crowdShade: how far
// people cast their own shadow, and the shadow of a stand-in figure. carShade, propShade: the same for vehicles and loose
// things. carTris: triangles for vehicles at full and at middle detail, the nearest in view first. small: reach of small props, as a factor. shadowEvery: the shadow map is drawn every so many frames.
export const QUALITY = {
  low: { name: 'low', pr: 1, minPr: 0.55, shadows: 0, post: false, loTex: true, load: 360, peds: 8, cars: 5, aniso: 1, body: [13, 38], car: [13, 48], carTris: [30000, 24000], atmo: 0, surface: 0, reflect: 0, particles: 3000, cascades: 0, grade: 0, bodyShade: 0, crowdShade: 0, carShade: 0, propShade: 0, small: 0.6, shadowEvery: 1 },
  medium: { name: 'medium', pr: 1.25, minPr: 0.6, shadows: 1024, post: true, loTex: false, load: 500, peds: 14, cars: 7, aniso: 4, body: [24, 58], car: [15, 54], carTris: [40000, 32000], atmo: 1, surface: 1, reflect: 1, particles: 12000, cascades: 2, grade: 1, bodyShade: 14, crowdShade: 60, carShade: 75, propShade: 32, small: 0.78, shadowEvery: 2 },
  high: { name: 'high', pr: 1.5, minPr: 0.7, shadows: 2048, post: true, loTex: false, load: 680, peds: 20, cars: 9, aniso: 8, body: [35, 80], car: [28, 90], carTris: [120000, 90000], atmo: 2, surface: 2, reflect: 2, particles: 40000, cascades: 3, grade: 1, bodyShade: 24, crowdShade: 85, carShade: 85, propShade: 50, small: 1.4, shadowEvery: 1 },
}

// 'auto' asks a short benchmark (core/benchmark.js), once per graphics card and browser
export function pickQuality(setting) { return QUALITY[setting] || QUALITY[benchmark().pick] }

// A canvas can be smoothed or not, once and for all. Without post the picture is drawn into a smoothed buffer of
// the size of the canvas and copied, so that one page can go from any level to any other. ?aa=1: the canvas smooths, to measure that.
const OWN = new URLSearchParams(globalThis.location?.search || '').has('aa')
class Plain {
  constructor() {
    this.target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthBuffer: true, resolveDepthBuffer: false, internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    this.target.isXRRenderTarget = true // three then finishes colours as it does for the screen
    this.copy = quad({ name: 'plain', screen: true, uniforms: { tFrom: { value: this.target.texture }, uTone: { value: this.tone = new THREE.Vector2(0, 1) } },
      fragment: `uniform sampler2D tFrom; uniform vec2 uTone;
        void main() {
          vec3 c = texelFetch( tFrom, ivec2( gl_FragCoord.xy ), 0 ).rgb; c *= c; // near enough to light
          c = mix( c, c * c * ( 3.0 - 2.0 * c ), uTone.x );
          gl_FragColor = vec4( sqrt( max( mix( vec3( dot( c, vec3( 0.299, 0.587, 0.114 ) ) ), c, uTone.y ), 0.0 ) ), 1.0 );
        }` })
  }
  render(r, scene, camera) { r.setRenderTarget(this.target); r.render(scene, camera); r.setRenderTarget(null); this.copy.render(r) }
  dispose() { this.target.dispose(); this.copy.dispose() }
}

export class Renderer {
  constructor(canvas, quality) {
    this.q = quality
    this.three = new THREE.WebGLRenderer({ canvas, antialias: OWN, powerPreference: 'high-performance', stencil: false })
    const r = this.three
    r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.CustomToneMapping // the film curve and the colours in post/Grade.js
    r.nv = this
    this.effects = new Effects(quality)
    this.grade = new Grade(this.effects)
    this.chunks = chunks; this.uniforms = uniforms; this.quad = quad
    r.info.autoReset = false
    // asking whether a shader compiled makes the browser wait for it
    r.debug.checkShaderErrors = !!import.meta.env?.DEV && !new URLSearchParams(location.search).has('nocheck')
    // Things that exist only for the shadow map, and things that change their shape for it. The list of what the camera
    // draws is complete by the time the shadow map is drawn, so switching here does not show.
    this.stand = new Set()
    this.shadowSwaps = new Set()
    this.shadows = new Shadows(r, quality, this.effects)
    this._hook()
    this.instances = new Instances(this)
    this.around = null // where the player is: shadows of small things are drawn around it
    this.maxPr = Math.min(window.devicePixelRatio || 1, quality.pr)
    this.pr = this.maxPr
    this.hurt = 0
    this._acc = 0
    this._frames = 0
    this._slow = 0
    this._fast = 0
    this.fps = 60
    r.setDrawingBufferSize(innerWidth, innerHeight, this.pr)
    this._picture()
    this.resize()
    this.timer = new GpuTimer(r.getContext())
    window.addEventListener('resize', () => this.resize())
    // The card forgot everything it was given. three sends what it still has; what was made on the card is made again.
    canvas.addEventListener('webglcontextrestored', () => {
      this._hook()
      this.timer = new GpuTimer(r.getContext())
      this.shadows.fit(this.q)
      this.grade.texture.needsUpdate = true
      if (this.post) { this.post.uniforms.nvSolid.value = this.post.solid.texture; this.post.behind.drop() }
    })
  }

  // three makes its shadow map drawing anew with every graphics context
  _hook() {
    const r = this.three
    const drawShadows = r.shadowMap.render
    const draw = (lights) => drawShadows.call(r.shadowMap, lights, this._scene, this._eye)
    r.shadowMap.render = (lights, scene, camera) => {
      if (!lights.length || !r.shadowMap.enabled || !this._turn) return
      this._turn = false // once a picture, however often the scene is drawn for it (mirrors)
      this._scene = scene; this._eye = camera
      for (const o of this.stand) o.visible = !o.userData.off
      for (const s of this.shadowSwaps) s.begin()
      this.shadows.render(lights, draw)
      for (const s of this.shadowSwaps) s.end()
      for (const o of this.stand) o.visible = false
    }
  }

  _picture() {
    const q = this.q
    this.contact?.dispose(); this.ao?.dispose(); this.contact = this.ao = null
    if (q.post && !this.post) this.post = new Post(this.three, 4, this)
    else if (!q.post && this.post) { this.post.dispose(); this.post = null }
    this.behind = this.three.behind = this.post?.behind || null
    if (this.post) { this.contact = new Contact(this); this.ao = new Occlusion(this) }
    if (this.post || OWN) { this.plain?.dispose(); this.plain = null } else this.plain ??= new Plain()
  }

  // Another level while playing. Who builds things by level hears `quality` on game.events afterwards (core/Stage.js).
  setQuality(q) {
    this.q = q
    this.effects.setLevel(q)
    this.shadows.fit(q)
    this._picture()
    this.maxPr = Math.min(window.devicePixelRatio || 1, q.pr); this.pr = this.maxPr
    this._slow = this._fast = this._hold = 0; this._tried = this._rest = null; this.struggling = false
    this.resize()
    this._given && this.applySettings(this._given)
  }

  // depth of field for staged moments: { distance, range, strength } in metres and 0 to 1; null ends it
  focus(o) { if (this.post) this.post.lens.want = o }

  // draw this object into the shadow map and nowhere else
  shadowOnly(o) { o.visible = false; o.castShadow = true; this.stand.add(o); return o }

  // Shaders are built the first time something is drawn, and the picture waits for that. This asks for all of them at
  // once, for everything in the scene and for `extra` things that turn up later, while the loading screen is still there.
  async warm(scene, camera, extra = []) {
    const r = this.three, held = r.getRenderTarget(), box = new THREE.Group()
    for (const o of extra) if (o) box.add(o)
    box.position.copy(this.around || camera.position)
    box.traverse((o) => { o.frustumCulled = false; o.castShadow = o.receiveShadow = true })
    scene.add(box)
    if (this.post || this.plain) r.setRenderTarget(this.post?.scene || this.plain.target)
    try { r.compile(scene, camera) } catch (e) { console.warn('[warm]', e) }
    this.post?.compile(camera)
    if (this.plain) { r.setRenderTarget(null); r.compile(this.plain.copy.mesh, camera) }
    r.setRenderTarget(held)
    const until = performance.now() + 6000
    while (performance.now() < until && r.info.programs.some((p) => p.isReady && !p.isReady())) await new Promise((ok) => setTimeout(ok, 40))
    // and a few pictures with everything in them, for what only a real picture brings out
    for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 50))
    box.removeFromParent()
  }

  // a picture of its own, mixed into the frame: see docs/RENDER.md. Without picture effects a handle that does nothing.
  layer(o) {
    if (this.post) return this.post.layer(o)
    if (!this.effects.list.has(o.name)) this.effects.add(o.name, { level: o.level, cost: o.cost, post: true })
    return { name: o.name, order: o.order, scale: o.scale, blend: o.blend, on: false, target: null, remove() {} }
  }

  // what the player chose: gfx. settings in ui/settings.js
  applySettings(s) {
    this._given = s
    this.effects.setMode(s.get('gfxEffects'))
    this.grade.film = s.get('gfxFilm')
    if (this.post) { this.post.glow = s.get('gfxBloom'); this.post.motion = s.get('gfxMotion') }
  }

  get bloom() { return this.post?.bloom }

  // height of the picture that is drawn, in pixels, for things that are sized in pixels
  get height() { return this.post ? this.post.scene.height : this.three.domElement.height }

  // With effects the canvas keeps its size and only the picture behind it changes; without them the canvas itself does.
  resize() {
    const r = this.three, w = innerWidth, h = innerHeight, c = this.post ? this.maxPr : this.pr
    if (r.getPixelRatio() !== c || r.domElement.width !== Math.floor(w * c) || r.domElement.height !== Math.floor(h * c)) r.setDrawingBufferSize(w, h, c)
    this.plain?.target.setSize(r.domElement.width, r.domElement.height)
    this.post?.setSize(Math.round(w * this.pr), Math.round(h * this.pr))
    this.onResize?.()
  }

  render(scene, camera, dt) {
    // resolution changes are applied before drawing, so no frame is shown blank
    if (this._resizeNext) { this._resizeNext = false; this.resize() }
    this.three.info.reset()
    this.instances.update(camera, this.around)
    this.behind?.update(camera)
    const timed = this.timer.begin()
    this.grade.update(dt)
    this.contact?.update()
    this._turn = true
    if (this.post) this.post.render(scene, camera, dt, this.hurt)
    else {
      const r = this.three, n = this.grade.now, was = r.toneMappingExposure
      r.toneMappingExposure = was * n.exposure
      this.plain?.tone.set((n.contrast - 1) * 0.8, n.saturation + n.vibrance * 0.4 - 0.1)
      if (this.plain) this.plain.render(r, scene, camera); else r.render(scene, camera)
      r.toneMappingExposure = was
    }
    if (timed) this.timer.end()
    this._acc += dt; this._frames++
    if (this._acc >= 1) {
      this.fps = this._frames / this._acc
      this._acc = 0; this._frames = 0
      this.gpuMs = this.timer.read(this.gpuMs)
      this._adapt()
    }
  }

  // Dynamic resolution: trade pixels for frame rate, but only when our own picture is the cause. A low frame rate with a
  // cheap frame means the browser or the desktop is throttling us. Where the graphics card cannot be timed, a smaller
  // picture is tried, and taken back when it does not help. Before the picture gets smaller than 0.8 the dearest extra
  // effects go, one at a time; they come back after the picture is that large again.
  _adapt() {
    const known = this.gpuMs !== undefined, cost = Math.max(this.gpuMs || 0, this.cpuMs || 0), was = this._tried
    if (this._hold > 0) this._hold--
    if (was) {
      if (++was.t < 3) return
      this._tried = null
      if (this.fps < was.fps * 1.06 && !known) { this.pr = was.pr; this._resizeNext = true; this._hold = 40; return }
    }
    const slow = this.fps < 50 && (known ? this.gpuMs > 14 : (this.cpuMs || 0) < 16), fast = this.fps > 57 && (known ? this.gpuMs < 9 : true)
    if (slow) { this._slow++; this._fast = 0 } else if (fast) { this._fast++; this._slow = 0 } else this._slow = this._fast = 0
    const low = Math.min(this.maxPr, this.q.minPr), longer = () => { if (this._down) return; this._down = true; this._rest = Math.min(60, (this._rest || 6) * 1.6) }
    if (this._slow >= 2 && this.pr * 0.82 < 0.8 && !(this._hold > 0) && this.effects.tire()) {
      for (let n = this.gpuMs > 28 ? 3 : this.gpuMs > 20 ? 1 : 0; n > 0 && this.effects.tire(); n--); // far too slow: several at once
      this._slow = 0; longer()
    } else if (this._slow >= 2 && this.pr > low + 0.01 && !(this._hold > 0)) {
      this._tried = { pr: this.pr, fps: this.fps, t: 0 }
      this.pr = Math.max(low, this.pr * 0.82); this._slow = 0; this._resizeNext = true
      longer() // the more often things had to go again, the longer until the next try upwards
    } else if (this._slow >= 4 && this.fps < 42 && cost > 20 && !this.struggling) { this.struggling = true; this.onStruggle?.() }
    if (this._fast >= (this._rest || 6) && this.pr >= Math.min(0.8, this.maxPr) - 0.01 && this.effects.rest()) { this._fast = 0; this._down = false }
    else if (this._fast >= (this._rest || 6) && this.pr < this.maxPr - 0.01) { this.pr = Math.min(this.maxPr, this.pr / 0.82); this._fast = 0; this._down = false; this._resizeNext = true }
  }
}

// how long the graphics card works on a picture, asked every eighth frame and read back later, so nobody waits
class GpuTimer {
  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.wait = []; this.n = 0 }
  begin() {
    if (!this.ext || ++this.n % 8 || this.wait.length > 12) return false
    const q = this.gl.createQuery()
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q)
    this.wait.push(q)
    return true
  }
  end() { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT) }
  read(old) {
    if (!this.ext) return undefined
    const gl = this.gl, off = gl.getParameter(this.ext.GPU_DISJOINT_EXT)
    let sum = 0, n = 0
    while (this.wait.length && gl.getQueryParameter(this.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.wait.shift(); if (!off) { sum += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; n++ } gl.deleteQuery(q) }
    return n ? (old ? old * 0.4 + sum / n * 0.6 : sum / n) : old
  }
}
