// What happens to the picture after the city has been drawn: glow round bright things, colours, tone mapping. The city
// is drawn into one smoothed buffer; all the rest is a chain of small passes and one last one straight to the screen.
import * as THREE from 'three'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { Behind } from './Behind.js'

export class Post {
  constructor(renderer, samples) {
    this.r = renderer
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
    this.behind = new Behind(renderer, this.scene.depthTexture)
    this.bloom = new Glow(new THREE.Vector2(4, 4), 0.32, 0.55, 0.92)
    this.uniforms = { tScene: { value: this.scene.texture }, tGlow: { value: this.bloom.result }, uGlow: { value: 1 }, uVignette: { value: 0.22 }, uSat: { value: 1.1 }, uHurt: { value: 0 } }
    this.last = new FullScreenQuad(new THREE.ShaderMaterial({
      name: 'last', uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tScene, tGlow; uniform float uGlow, uVignette, uSat, uHurt; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tScene, vUv).rgb + texture2D(tGlow, vUv).rgb * uGlow; float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = max(mix(vec3(l), c, uSat), 0.0);
          vec2 d = vUv - 0.5; float v = dot(d, d);
          c *= 1.0 - uVignette * smoothstep(0.12, 0.6, v);
          c = mix(c, vec3(l * 1.4, l * 0.15, l * 0.1), uHurt * smoothstep(0.05, 0.5, v));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
  }

  setSize(w, h) {
    if (this.scene.width === w && this.scene.height === h) return
    this.scene.setSize(w, h)
    this.bloom.setSize(w, h)
  }

  render(scene, camera, hurt) {
    const r = this.r
    r.setRenderTarget(this.scene)
    r.render(scene, camera)
    this.behind.capture(camera)
    this.uniforms.uGlow.value = this.bloom.enabled ? 1 : 0
    if (this.bloom.enabled) this.bloom.draw(r, this.scene.texture)
    this.uniforms.uHurt.value = hurt
    r.setRenderTarget(null)
    this.last.render(r)
  }
}

// three's bloom, without its last step of adding the glow to the full picture
class Glow extends UnrealBloomPass {
  get result() { return this.renderTargetsHorizontal[0].texture }

  draw(r, texture) {
    const quad = this.fsQuad, step = (material, target) => { quad.material = material; r.setRenderTarget(target); quad.render(r) }
    this.highPassUniforms.tDiffuse.value = texture
    this.highPassUniforms.luminosityThreshold.value = this.threshold
    step(this.materialHighPassFilter, this.renderTargetBright)
    let from = this.renderTargetBright
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i], u = m.uniforms
      u.colorTexture.value = from.texture; u.direction.value = UnrealBloomPass.BlurDirectionX
      step(m, this.renderTargetsHorizontal[i])
      u.colorTexture.value = this.renderTargetsHorizontal[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY
      step(m, this.renderTargetsVertical[i])
      from = this.renderTargetsVertical[i]
    }
    const u = this.compositeMaterial.uniforms
    u.bloomStrength.value = this.strength; u.bloomRadius.value = this.radius; u.bloomTintColors.value = this.bloomTintColors
    step(this.compositeMaterial, this.renderTargetsHorizontal[0])
  }
}
