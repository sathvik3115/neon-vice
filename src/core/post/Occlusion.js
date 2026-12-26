// Corners and gaps get less light from the sky than open ground. Read from the picture's own depth at half size: how
// much of the space in front of a surface is taken by what stands near it. Sunlit and glowing things are left mostly alone.
import * as THREE from 'three'

export class Occlusion {
  constructor(nv) {
    this.nv = nv
    this.strength = 1
    const n = nv.q.name === 'high' ? 10 : 6
    this.quad = nv.quad({
      name: 'occlusion', fragment: nv.chunks.depth + nv.chunks.noise + `
        uniform highp sampler2D nvSolid;
        const float R = 0.8;
        vec3 at( vec2 uv ) { return viewRay( uv ) * viewZ( nvDepth, uv ); }
        void main() {
          // the middle of a spot here lies between four of the depth picture: take one of them, and stay with it
          vec2 e = 1.0 / vec2( textureSize( nvDepth, 0 ) ), half2 = vec2( textureSize( nvSolid, 0 ) ), uv = ( floor( vUv / e - 0.25 ) + 0.5 ) * e;
          float z = viewZ( nvDepth, uv ); gl_FragColor = vec4( 0.0, z, 0.0, 1.0 );
          if ( z > 90.0 ) return;
          vec3 p = viewRay( uv ) * z;
          // the way the surface faces: from the neighbour on whichever side belongs to it
          vec3 r = at( uv + vec2( e.x, 0.0 ) ) - p, l = p - at( uv - vec2( e.x, 0.0 ) ), t = at( uv + vec2( 0.0, e.y ) ) - p, b = p - at( uv - vec2( 0.0, e.y ) );
          vec3 face = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( t.z ) < abs( b.z ) ? t : b ) );
          vec2 reach = 0.5 * R * nvLens.xy / z; reach *= min( 1.0, 0.12 / reach.y );
          float turn = grainAt( gl_FragCoord.xy ) * 6.2832, sum = 0.0;
          for ( int i = 0; i < ${n}; i ++ ) {
            float k = ( float( i ) + 0.5 ) / ${n}.0, a = turn + float( i ) * 2.4;
            vec2 q = ( floor( ( vUv + vec2( cos( a ), sin( a ) ) * k * reach ) * half2 ) + 0.5 ) / half2; vec3 v = viewRay( q ) * textureLod( nvSolid, q, 0.0 ).r - p; float d = dot( v, v );
            sum += max( 0.0, 1.0 - d / ( R * R ) ) * max( 0.0, dot( v, face ) - 0.015 - z * 0.004 ) / ( sqrt( d ) + 0.001 );
          }
          gl_FragColor.r = min( 1.0, sum * 3.0 / ${n}.0 ) * smoothstep( 90.0, 50.0, z );
        }`,
    })
    this.smooth = nv.quad({
      name: 'occlusion-smooth', uniforms: { tFrom: { value: null }, tScene: { value: null }, tNear: { value: null }, uToNear: { value: new THREE.Matrix4() }, uSun: { value: 0 }, uAmount: { value: 0 } },
      fragment: nv.chunks.depth + `uniform sampler2D tScene; uniform highp sampler2D tFrom; uniform highp sampler2DShadow tNear; uniform highp mat4 uToNear; uniform float uSun, uAmount;
        void main() {
          vec2 e = 1.0 / vec2( textureSize( tFrom, 0 ) ), c = textureLod( tFrom, vUv, 0.0 ).rg; float sum = c.r, w = 1.0;
          gl_FragColor = vec4( 0.0 );
          if ( c.g > 90.0 ) return;
          for ( int i = 0; i < 4; i ++ ) {
            vec2 o = i == 0 ? vec2( -2.0, -1.0 ) : i == 1 ? vec2( 1.0, -2.0 ) : i == 2 ? vec2( 2.0, 1.0 ) : vec2( -1.0, 2.0 );
            vec2 s = textureLod( tFrom, vUv + o * e, 0.0 ).rg; float k = max( 0.0, 1.0 - abs( s.g - c.g ) / ( 0.15 + c.g * 0.02 ) );
            sum += s.r * k; w += k;
          }
          sum /= w;
          float sun = 0.0;
          if ( uSun > 0.0 && sum > 0.02 ) {
            vec3 q = ( uToNear * ( nvEye * vec4( viewRay( vUv ) * c.g, 1.0 ) ) ).xyz;
            sun = max( abs( q.x - 0.5 ), abs( q.y - 0.5 ) ) < 0.48 ? texture( tNear, vec3( q.xy, q.z - 0.0002 ) ) * uSun : uSun;
          }
          vec3 seen = textureLod( tScene, vUv, 0.0 ).rgb;
          gl_FragColor.a = sum * uAmount * ( 1.0 - 0.6 * sun ) * ( 1.0 - smoothstep( 0.8, 1.8, max( seen.r, max( seen.g, seen.b ) ) ) );
        }`,
    })
    this.raw = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    this.layer = nv.layer({ name: 'ao', order: 4, scale: 0.5, blend: 'over', level: 2 /* high only: 0.7 ms is too much for integrated graphics */, cost: 0.75, format: { type: THREE.UnsignedByteType }, rest: () => this.raw.dispose(), draw: (r, x) => this.draw(r, x) })
  }

  draw(r, x) {
    const S = this.nv.shadows, u = this.smooth.uniforms, m = S.maps[0]
    if (this.raw.width !== x.size.x || this.raw.height !== x.size.y) this.raw.setSize(x.size.x, x.size.y)
    r.setRenderTarget(this.raw); this.quad.render(r)
    u.tFrom.value = this.raw.texture; u.tScene.value = x.scene
    u.tNear.value = m.target.depthTexture; u.uToNear.value.copy(m.M)
    u.uSun.value = m.drawn && S.sun?.castShadow ? Math.min(1, S.sun.intensity / 1.6) : 0
    u.uAmount.value = this.strength * 0.85
    r.setRenderTarget(x.target); this.smooth.render(r)
  }

  dispose() { this.layer.remove(); this.raw.dispose(); this.quad.dispose(); this.smooth.dispose() }
}
