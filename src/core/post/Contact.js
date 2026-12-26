// Small shadows right where things touch: a wheel on the road, a foot on the pavement, a sill on its wall. The shadow maps
// are too coarse for them, so the picture's own depth is followed a short way towards the light.
import * as THREE from 'three'

export class Contact {
  constructor(nv) {
    this.nv = nv
    this.strength = 0.75
    const steps = nv.q.name === 'high' ? 12 : 7
    this.quad = nv.quad({
      name: 'contact', uniforms: { tNear: { value: null }, uToNear: { value: new THREE.Matrix4() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uAmount: { value: 0 } },
      fragment: nv.chunks.depth + nv.chunks.noise + `uniform highp sampler2DShadow tNear; uniform highp mat4 uToNear; uniform vec3 uSun; uniform float uAmount;
        void main() {
          float z = viewZ( nvDepth, vUv ); gl_FragColor = vec4( 0.0 );
          if ( z > 45.0 ) return;
          vec3 at = viewRay( vUv ) * z;
          // the way the surface faces, from its own slope: nothing to do where it looks away from the light
          vec3 n = normalize( cross( dFdx( at ), dFdy( at ) ) );
          float faces = dot( n, uSun );
          if ( faces < 0.02 ) return;
          // already in shadow: once is enough
          vec3 q = ( uToNear * ( nvEye * vec4( at + n * 0.05, 1.0 ) ) ).xyz;
          float lit = max( abs( q.x - 0.5 ), abs( q.y - 0.5 ) ) < 0.48 ? texture( tNear, vec3( q.xy, q.z - 0.0001 ) ) : 1.0;
          if ( lit < 0.05 ) return;
          float reach = 0.35 + z * 0.02, room = 0.12 + z * 0.012, dark = 0.0, grain = grainAt( gl_FragCoord.xy );
          vec3 start = at + n * ( 0.008 + z * 0.0025 );
          for ( int i = 0; i < ${steps}; i ++ ) {
            float k = ( float( i ) + 0.3 + 0.7 * grain ) / ${steps}.0; vec3 p = start + uSun * reach * k * k;
            vec2 uv = ( p.xy * nvLens.xy / -p.z ) * 0.5 + 0.5;
            if ( p.z > -0.1 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) break;
            float over = -p.z - viewZ( nvDepth, uv );
            dark = max( dark, smoothstep( 0.012, 0.03, over / ( 1.0 + z * 0.15 ) ) * smoothstep( room, room * 0.6, over ) * ( 1.0 - k * 0.8 ) );
          }
          gl_FragColor.a = dark * lit * uAmount * smoothstep( 0.02, 0.25, faces ) * smoothstep( 45.0, 25.0, z );
        }`,
    })
    // the grain of the search repeats every few pixels: the mean of a small square takes it away
    this.smooth = nv.quad({ name: 'contact-smooth', uniforms: { tFrom: { value: null } }, fragment: `uniform sampler2D tFrom;
        void main() { vec2 e = 1.0 / vec2( textureSize( tFrom, 0 ) ); gl_FragColor = 0.25 * ( texture2D( tFrom, vUv + e * vec2( -1.0, -0.33 ) ) + texture2D( tFrom, vUv + e * vec2( 0.33, -1.0 ) ) + texture2D( tFrom, vUv + e * vec2( 1.0, 0.33 ) ) + texture2D( tFrom, vUv + e * vec2( -0.33, 1.0 ) ) ); }` })
    this.raw = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })
    this.layer = nv.layer({ name: 'contact', order: 5, scale: 0.5, blend: 'over', level: 2, cost: 0.9, format: { type: THREE.UnsignedByteType }, rest: () => this.raw.dispose(), draw: (r, x) => this.draw(r, x) })
  }

  dispose() { this.layer.remove(); this.raw.dispose(); this.quad.dispose(); this.smooth.dispose() }

  // before the picture is mixed: is there light to cast them?
  update() {
    const S = this.nv.shadows, l = S.sun
    this.layer.on = !!l && l.castShadow && l.intensity > 0.15
  }

  draw(r, x) {
    const S = this.nv.shadows, u = this.quad.uniforms
    if (!S.used || !S.maps[0].drawn) return
    u.tNear.value = S.maps[0].target.depthTexture; u.uToNear.value.copy(S.maps[0].M)
    u.uSun.value.copy(S.dir).transformDirection(x.camera.matrixWorldInverse)
    u.uAmount.value = this.strength * Math.min(1, S.sun.intensity / 1.6)
    if (this.raw.width !== x.size.x || this.raw.height !== x.size.y) this.raw.setSize(x.size.x, x.size.y)
    r.setRenderTarget(this.raw); this.quad.render(r)
    this.smooth.uniforms.tFrom.value = this.raw.texture
    r.setRenderTarget(x.target); this.smooth.render(r)
  }
}
