// Depth of field for staged moments (renderer.focus): what is not at the right distance goes soft. Costs nothing otherwise.
import * as THREE from 'three'
import { quad } from './chunks.js'

// at: distance, range that stays sharp, strength. 0 sharp to 1 fully soft.
export const BLUR = `
float nvBlur( float z, vec4 at ) { return at.z * clamp( ( abs( z - at.x ) - at.y ) / ( at.x * 0.6 + at.y + max( 0.0, z - at.x ) * 0.25 ), 0.0, 1.0 ); }
`

export class Lens {
  constructor(mix, scene) {
    this.at = new THREE.Vector4(5, 2, 0, 0)
    this.want = null
    this.w = this.h = 2
    const make = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })
    this.a = make(); this.b = make()
    this.pick = quad({
      name: 'lens-pick', uniforms: { ...mix.uniforms, tScene: { value: scene }, uFocus: { value: this.at } },
      fragment: mix.glsl + BLUR + `uniform sampler2D tScene; uniform vec4 uFocus;
        void main() { gl_FragColor = vec4( min( mixLayers( vUv, texture2D( tScene, vUv ).rgb ), vec3( 12.0 ) ), nvBlur( viewZ( nvDepth, vUv ), uFocus ) ); }`,
    })
    // sharp things must not leak into the blur around them: a spot counts only as far as its own blur reaches
    const blur = (name, n, wide) => quad({
      name, uniforms: { tFrom: { value: null } },
      fragment: `uniform sampler2D tFrom;
        void main() {
          vec4 c = texture2D( tFrom, vUv ); vec3 sum = c.rgb; float all = 1.0, big = ${wide}; vec2 e = vec2( float( textureSize( tFrom, 0 ).y ) / float( textureSize( tFrom, 0 ).x ), 1.0 );
          for ( int i = 1; i <= ${n}; i ++ ) {
            float k = sqrt( float( i ) / ${n}.0 ), a = float( i ) * 2.4; vec4 s = texture2D( tFrom, vUv + vec2( cos( a ), sin( a ) ) * k * big * max( c.a, 0.15 ) * e );
            float w = smoothstep( k * 0.5 - 0.1, k * 0.5 + 0.1, s.a ); sum += s.rgb * w; all += w;
          }
          gl_FragColor = vec4( sum / all, c.a );
        }`,
    })
    this.first = blur('lens-wide', 16, '0.016'); this.second = blur('lens-fine', 8, '0.006')
  }

  get result() { return this.b.texture }
  setSize(w, h) { this.w = Math.max(2, w >> 1); this.h = Math.max(2, h >> 1); if (this.a.width > 2) this._fit(this.w, this.h) }
  _fit(w, h) { this.a.setSize(w, h); this.b.setSize(w, h) }

  // eases towards what was asked for; true while everything is sharp
  update(dt, may) {
    const A = this.at, W = may ? this.want : null, k = 1 - Math.exp(-dt * 5)
    if (W) {
      if (A.z < 0.01) { A.x = W.distance; A.y = W.range }
      A.x += (W.distance - A.x) * k; A.y += (W.range - A.y) * k
    }
    A.z += ((W ? W.strength : 0) - A.z) * k
    if (A.z > 0.01) { if (this.a.width !== this.w || this.a.height !== this.h) this._fit(this.w, this.h); return false }
    A.z = 0
    if (!W && this.a.width > 2) this._fit(2, 2)
    return true
  }

  draw(r) {
    r.setRenderTarget(this.a); this.pick.render(r)
    this.first.uniforms.tFrom.value = this.a.texture; r.setRenderTarget(this.b); this.first.render(r)
    this.second.uniforms.tFrom.value = this.b.texture; r.setRenderTarget(this.a); this.second.render(r)
    const t = this.a; this.a = this.b; this.b = t
  }

  dispose() { for (const x of [this.a, this.b, this.pick, this.first, this.second]) x.dispose() }
}
