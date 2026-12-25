import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

export const QUALITY = {
  low: { name: 'low', pr: 1, minPr: 0.55, shadows: 0, post: false, loTex: true, load: 360, peds: 8, cars: 5, aniso: 1 },
  medium: { name: 'medium', pr: 1.25, minPr: 0.6, shadows: 1024, post: true, loTex: false, load: 500, peds: 14, cars: 7, aniso: 4 },
  high: { name: 'high', pr: 1.5, minPr: 0.7, shadows: 2048, post: true, loTex: false, load: 680, peds: 20, cars: 9, aniso: 8 },
}

export function pickQuality(setting) {
  if (QUALITY[setting]) return QUALITY[setting]
  const touch = matchMedia('(pointer: coarse)').matches
  const mem = navigator.deviceMemory || 4
  let gpu = ''
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { /* ignored */ }
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return QUALITY.low
  if (touch) return mem >= 6 ? QUALITY.medium : QUALITY.low
  const cores = navigator.hardwareConcurrency || 4
  const integrated = /intel|uhd|iris|mali|adreno|powervr/i.test(gpu) && !/arc/i.test(gpu)
  if (integrated) return QUALITY.medium
  return cores >= 8 && mem >= 8 ? QUALITY.high : QUALITY.medium
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.22 }, uSat: { value: 1.1 }, uHurt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVignette, uSat, uHurt; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = max(mix(vec3(l), c.rgb, uSat), 0.0);
      vec2 d = vUv - 0.5; float v = dot(d, d);
      c.rgb *= 1.0 - uVignette * smoothstep(0.12, 0.6, v);
      c.rgb = mix(c.rgb, vec3(l * 1.4, l * 0.15, l * 0.1), uHurt * smoothstep(0.05, 0.5, v));
      gl_FragColor = c; }`,
}

export class Renderer {
  constructor(canvas, quality) {
    this.q = quality
    this.three = new THREE.WebGLRenderer({ canvas, antialias: !quality.post, powerPreference: 'high-performance', stencil: false })
    const r = this.three
    r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.shadowMap.enabled = quality.shadows > 0
    r.shadowMap.type = THREE.PCFSoftShadowMap
    r.info.autoReset = false
    this.maxPr = Math.min(window.devicePixelRatio || 1, quality.pr)
    this.pr = this.maxPr
    this.hurt = 0
    this._acc = 0
    this._frames = 0
    this._slow = 0
    this._fast = 0
    this.fps = 60
    r.setPixelRatio(this.pr)
    r.setSize(innerWidth, innerHeight, false)
    if (quality.post) {
      const rt = new THREE.WebGLRenderTarget(innerWidth * this.pr, innerHeight * this.pr, { type: THREE.HalfFloatType, samples: 4 })
      this.composer = new EffectComposer(r, rt)
      this.renderPass = new RenderPass(null, null)
      this.composer.addPass(this.renderPass)
      this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.55, 0.92)
      this.composer.addPass(this.bloom)
      this.grade = new ShaderPass(GradeShader)
      this.composer.addPass(this.grade)
      this.composer.addPass(new OutputPass())
      this.composer.setPixelRatio(this.pr)
      this.composer.setSize(innerWidth, innerHeight)
    }
    window.addEventListener('resize', () => this.resize())
  }

  resize() {
    this.three.setPixelRatio(this.pr)
    this.three.setSize(innerWidth, innerHeight, false)
    if (this.composer) { this.composer.setPixelRatio(this.pr); this.composer.setSize(innerWidth, innerHeight) }
    this.onResize?.()
  }

  render(scene, camera, dt) {
    // resolution changes are applied before drawing, so no frame is shown blank
    if (this._resizeNext) { this._resizeNext = false; this.resize() }
    this.three.info.reset()
    // every 20th frame, wait for the GPU so the real cost of a frame is known
    const probe = (this._n = (this._n || 0) + 1) % 20 === 0
    const t0 = probe ? performance.now() : 0
    if (this.composer) {
      this.renderPass.scene = scene
      this.renderPass.camera = camera
      this.grade.uniforms.uHurt.value = this.hurt
      this.composer.render(dt)
    } else {
      this.three.render(scene, camera)
    }
    if (probe) {
      this.three.getContext().finish()
      const ms = performance.now() - t0
      this.gpuMs = this.gpuMs ? this.gpuMs * 0.6 + ms * 0.4 : ms
    }
    // dynamic resolution: trade pixels for frame rate, but only when our own frame cost is the cause.
    // A low frame rate with a cheap frame means the browser or the desktop is throttling us.
    this._acc += dt; this._frames++
    if (this._acc >= 1) {
      this.fps = this._frames / this._acc
      this._acc = 0; this._frames = 0
      const cost = (this.gpuMs || 0) + (this.cpuMs || 0)
      const slow = this.fps < 50 && cost > 13
      const fast = this.fps > 57 || cost < 8
      if (slow) { this._slow++; this._fast = 0 } else if (fast) { this._fast++; this._slow = 0 } else { this._slow = 0; this._fast = 0 }
      if (this._slow >= 2 && this.pr > this.q.minPr) { this.pr = Math.max(this.q.minPr, this.pr - 0.12); this._slow = 0; this._resizeNext = true }
      else if (this._slow >= 4 && this.fps < 42 && cost > 22 && !this.struggling) { this.struggling = true; this.onStruggle?.() }
      if (this._fast >= 5 && this.pr < this.maxPr) { this.pr = Math.min(this.maxPr, this.pr + 0.1); this._fast = 0; this._resizeNext = true }
    }
  }
}
