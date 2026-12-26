// Glow round bright things. The picture is halved a few times and laid over itself on the way back up, so a wide glow
// costs little more than a narrow one. Only what is brighter than the threshold counts, see "emissive" in docs/RENDER.md.
import * as THREE from 'three'
import { quad } from './chunks.js'

const LEVELS = 6

export class Glow {
  constructor(mix) {
    this.enabled = true
    this.threshold = 1; this.knee = 0.35; this.strength = 0.5; this.radius = 0.75
    this.targets = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F', depthBuffer: false }))
    this.first = quad({
      name: 'glow-pick', uniforms: { ...mix.uniforms, tScene: { value: null }, uTexel: { value: new THREE.Vector2() }, uPick: { value: new THREE.Vector2() } },
      fragment: `uniform sampler2D tScene; uniform vec2 uTexel, uPick;` + mix.near + `
        // a single very bright dot must not flicker: every sample counts less the brighter it is
        vec4 take( vec2 uv ) { vec3 c = min( texture2D( tScene, uv ).rgb, vec3( 60.0 ) ); return vec4( c, 1.0 ) / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
        void main() {
          vec4 s = take( vUv + uTexel * vec2( -1.0, -1.0 ) ) + take( vUv + uTexel * vec2( 1.0, -1.0 ) ) + take( vUv + uTexel * vec2( -1.0, 1.0 ) ) + take( vUv + uTexel );
          vec3 c = mixLayers( vUv, s.rgb / s.a );
          float m = max( c.r, max( c.g, c.b ) ), soft = clamp( m - uPick.x + uPick.y, 0.0, 2.0 * uPick.y );
          c *= max( soft * soft / ( 4.0 * uPick.y + 1e-4 ), m - uPick.x ) / max( m, 1e-4 );
          gl_FragColor = vec4( c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 ? c : vec3( 0.0 ), 1.0 );
        }`,
    })
    const tex = { tFrom: { value: null }, uTexel: { value: new THREE.Vector2() } }
    this.down = quad({
      name: 'glow-down', uniforms: tex,
      fragment: `uniform sampler2D tFrom; uniform vec2 uTexel;
        void main() {
          vec3 c = texture2D( tFrom, vUv ).rgb * 0.5;
          c += ( texture2D( tFrom, vUv + uTexel ).rgb + texture2D( tFrom, vUv - uTexel ).rgb + texture2D( tFrom, vUv + vec2( uTexel.x, -uTexel.y ) ).rgb + texture2D( tFrom, vUv + vec2( -uTexel.x, uTexel.y ) ).rgb ) * 0.125;
          gl_FragColor = vec4( c, 1.0 );
        }`,
    })
    this.up = quad({
      name: 'glow-up', uniforms: { ...tex, uAmount: { value: 1 } }, blending: THREE.CustomBlending,
      fragment: `uniform sampler2D tFrom; uniform vec2 uTexel; uniform float uAmount;
        void main() {
          vec2 a = uTexel, b = uTexel * 2.0;
          vec3 c = ( texture2D( tFrom, vUv + a ).rgb + texture2D( tFrom, vUv - a ).rgb + texture2D( tFrom, vUv + vec2( a.x, -a.y ) ).rgb + texture2D( tFrom, vUv + vec2( -a.x, a.y ) ).rgb ) / 6.0;
          c += ( texture2D( tFrom, vUv + vec2( b.x, 0.0 ) ).rgb + texture2D( tFrom, vUv - vec2( b.x, 0.0 ) ).rgb + texture2D( tFrom, vUv + vec2( 0.0, b.y ) ).rgb + texture2D( tFrom, vUv - vec2( 0.0, b.y ) ).rgb ) / 12.0;
          gl_FragColor = vec4( c, uAmount );
        }`,
    })
    Object.assign(this.up.material, { blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation })
  }

  get result() { return this.targets[0].texture }

  setSize(w, h) { for (const t of this.targets) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); t.setSize(w, h) } }

  draw(r, scene) {
    const T = this.targets, f = this.first.uniforms, d = this.down.uniforms, u = this.up.uniforms
    f.tScene.value = scene; f.uTexel.value.set(0.5 / T[0].width, 0.5 / T[0].height); f.uPick.value.set(this.threshold, this.knee)
    r.setRenderTarget(T[0]); this.first.render(r)
    for (let i = 1; i < LEVELS; i++) { d.tFrom.value = T[i - 1].texture; d.uTexel.value.set(1 / T[i - 1].width, 1 / T[i - 1].height); r.setRenderTarget(T[i]); this.down.render(r) }
    const clear = r.autoClear
    r.autoClear = false
    u.uAmount.value = this.radius
    for (let i = LEVELS - 1; i > 0; i--) { u.tFrom.value = T[i].texture; u.uTexel.value.set(0.5 / T[i].width, 0.5 / T[i].height); r.setRenderTarget(T[i - 1]); this.up.render(r) }
    r.autoClear = clear
  }
}
