// The sea: one large plane that follows the player, with waves, glitter, shore foam and the lamps of the city on it.
import * as THREE from 'three'
import { WORLD_FX, SURFACE } from './World.js'

const _v = new THREE.Vector3()

const WATER_FRAG = `
uniform float uTime, uRain, uStorm, uNight, uWindF;
uniform vec2 uWindD;
uniform vec3 uSunDir, uSunColor, uSky, uHorizon, uDeep, uShallow;
uniform sampler2D uNoise, uShore, uLamps;
uniform vec4 uRect;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
float hash2( vec2 p ) { p = fract( p * vec2( 0.12334, 0.45621 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y * 7.31 ); }
vec2 swell( vec2 p, vec2 d, float f, float sp ) { return d * cos( dot( p, d ) * f + uTime * sp ) * f; }
vec2 ring( vec2 p, float k ) {
  vec2 c = floor( p ); float t = uTime * 1.5 + hash2( c + k ) * 7.0;
  vec2 o = 0.3 + 0.4 * vec2( hash2( c + floor( t ) + 1.7 + k ), hash2( c.yx + floor( t ) + 4.1 + k ) );
  vec2 d = fract( p ) - o; float r = length( d ) + 1e-4, a = fract( t );
  return d / r * sin( ( r - a * 0.42 ) * 50.0 ) * smoothstep( 0.08, 0.0, abs( r - a * 0.42 ) ) * ( 1.0 - a );
}
#if NV_SURF > 0
#define LAMPLIGHT 0.2
uniform sampler2D uNvSky, uNvNeon, uNvTown;
uniform highp vec4 uNvBulbs[ 16 ];
uniform vec3 uNvBulbC[ 16 ];
#if NV_SURF > 1
uniform sampler2D uNvMirror;
uniform mat4 uNvMirrorM;
uniform float uNvMirrorK;
#endif
#else
#define LAMPLIGHT 1.0
#endif
void main() {
  vec2 p = vWorld.xz;
  float dist = length( cameraPosition - vWorld );
  float fade = 1.0 / ( 1.0 + dist * 0.01 ), rough = 0.35 + uWindF * 0.085;
  vec2 w = uWindD, x = vec2( -w.y, w.x );
  float shore = texture2D( uShore, ( p - uRect.xy ) * uRect.zw ).r * 64.0;
  // long swell with the wind, cross chop, then fine ripples from the noise slopes
  vec2 g = swell( p, w, 0.19, 0.9 ) * 0.34 + swell( p, normalize( w + x * 0.7 ), 0.37, 1.3 ) * 0.15 + swell( p, normalize( w - x * 0.9 ), 0.71, 1.9 ) * 0.06;
  g *= rough * smoothstep( 0.0, 26.0, shore + 6.0 );
  vec4 n1 = texture2D( uNoise, p * 0.021 - w * uTime * 0.02 ), n2 = texture2D( uNoise, p * 0.083 + ( x * 0.3 - w ) * uTime * 0.043 );
  g += ( n1.ba - 0.5 ) * 0.36 * rough + ( n2.ba - 0.5 ) * 0.42 * rough * ( 0.35 + 0.65 * fade );
  if ( uRain > 0.03 && dist < 70.0 ) g += ( ring( p * 0.9, 0.0 ) + ring( p * 1.7 + 3.1, 5.0 ) ) * 0.5 * uRain * ( 1.0 - dist / 70.0 );
  vec3 n = normalize( vec3( -g.x, 1.0, -g.y ) );
  vec3 v = normalize( cameraPosition - vWorld );
  float fres = 0.03 + 0.97 * pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 5.0 );
  float light = dot( mix( uHorizon, uSky, 0.5 ), vec3( 0.333 ) );
  // turquoise over the sand, deep blue further out, lighter through the crests
  vec3 base = mix( uShallow, uDeep, smoothstep( 1.0, 46.0, shore + ( n1.r - 0.5 ) * 16.0 ) );
  base = mix( base, vec3( dot( base, vec3( 0.333 ) ) ) * vec3( 0.75, 0.95, 1.0 ), uStorm * 0.65 );
  base *= ( 0.75 + 0.6 * clamp( dot( g, w ) * 0.9 + 0.4, 0.0, 1.2 ) ) * ( 0.12 + 1.5 * light );
  vec3 r = reflect( -v, n );
#if NV_SURF > 0
  // far off, waves smaller than a pixel tilt the surface: less mirror at a low angle, and a softer one
  float soft = clamp( 0.05 + rough * 0.05 + dist * 0.0007 * rough, 0.0, 0.5 );
  fres = 0.02 + 0.98 * pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 5.0 ) / ( 1.0 + soft * 2.4 );
  r.y = abs( r.y ) + 0.012;
  r = normalize( r );
  // clear water over sand: the bottom shows for the first metres, with a net of light on it
  vec2 cp = p * 0.16 + g * 0.35;
  float net = 1.0 - abs( texture2D( uNoise, cp + uTime * 0.012 ).r - texture2D( uNoise, cp * 1.13 - uTime * 0.014 + 0.4 ).g ) * 3.2;
  vec3 sand = vec3( 0.62, 0.55, 0.4 ) * ( 0.85 + 0.7 * pow( clamp( net, 0.0, 1.0 ), 4.0 ) * ( 1.0 - uStorm ) * min( light * 2.0, 1.0 ) ) * ( 0.12 + 1.5 * light );
  float clear = exp( -max( shore - 0.6 + ( n1.g - 0.5 ) * 2.0, 0.0 ) * 0.2 ) * ( 1.0 - 0.7 * uStorm );
  base = mix( base, mix( sand, sand * vec3( 0.35, 0.95, 0.9 ), smoothstep( 0.0, 5.0, shore ) ), clear * 0.8 );
  base *= 1.0 - 0.55 * uNight;
  // light through the crests when one looks towards the sun
  base += uShallow * uSunColor * pow( clamp( dot( v, -uSunDir ), 0.0, 1.0 ), 3.0 ) * clamp( dot( g, w ) * 1.6 + 0.1, 0.0, 0.7 ) * 0.16;
  vec3 seen = textureLod( uNvSky, r.xz / ( 1.0 + r.y ) * 0.485 + 0.5, soft * 6.0 ).rgb;
  // the skyline: how high the city stands along the mirrored ray
  vec2 at = ( p - uRect.xy ) * uRect.zw, dir = r.xz * uRect.zw;
  vec4 H = 200.0 * vec4( texture2D( uNvTown, at + dir * 24.0 ).r, texture2D( uNvTown, at + dir * 60.0 ).r, texture2D( uNvTown, at + dir * 120.0 ).r, texture2D( uNvTown, at + dir * 230.0 ).r );
  vec2 inside = step( vec2( 0.0 ), at + dir * 230.0 ) * step( at + dir * 230.0, vec2( 1.0 ) );
  H = ( H - 2.0 - r.y * vec4( 24.0, 60.0, 120.0, 230.0 ) ) / vec4( 6.0, 12.0, 20.0, 34.0 );
  H.w *= inside.x * inside.y;
  float town = clamp( max( max( H.x, H.y ), max( H.z, H.w ) ), 0.0, 1.0 );
  vec3 front = uHorizon * 0.32;
  if ( uNight > 0.01 ) front += vec3( 1.0, 0.66, 0.36 ) * smoothstep( 0.62, 0.9, texture2D( uNoise, vec2( atan( r.z, r.x ) * 9.0, r.y * 1.4 ) ).r ) * 0.5 * uNight;
  seen = mix( seen, front, town * 0.75 );
  #if NV_SURF > 1
  if ( uNvMirrorK > 0.0 ) {
    vec4 m = uNvMirrorM * vec4( p.x, 0.0, p.y, 1.0 );
    vec2 q = m.xy / m.w + n.xz * vec2( 0.32, 0.5 ) * ( 0.35 + 0.65 * fade );
    float edge = smoothstep( 0.0, 0.05, min( min( q.x, 1.0 - q.x ), min( q.y, 1.0 - q.y ) ) ) * step( 0.0, m.w );
    seen = mix( seen, textureLod( uNvMirror, q, soft * 6.0 ).rgb, edge * uNvMirrorK );
  }
  #endif
  vec3 col = mix( base, seen, clamp( fres, 0.0, 0.92 ) );
#else
  vec3 col = mix( base, mix( uHorizon, uSky, clamp( abs( r.y ) * 1.5, 0.0, 1.0 ) ), clamp( fres, 0.0, 0.85 ) );
#endif
  // glitter: tight sparkles inside a broad path towards the sun or moon
  float sd = max( dot( r, uSunDir ), 0.0 );
  float sparkle = smoothstep( 0.62, 0.95, texture2D( uNoise, p * 0.19 + w * uTime * 0.05 ).g * texture2D( uNoise, p * 0.23 - x * uTime * 0.04 ).r * 1.6 );
  col += uSunColor * ( pow( sd, 260.0 ) * 1.8 + pow( sd, 26.0 ) * ( 0.05 + sparkle * 0.9 ) );
  if ( uNight > 0.01 ) {
    vec4 a = texture2D( uLamps, ( p + r.xz / max( r.y, 0.1 ) * 5.0 - uRect.xy ) * uRect.zw );
    col += mix( vec3( 1.0, 0.6, 0.27 ), vec3( 0.86, 0.92, 1.0 ), a.b ) * a.r * ( 0.15 + 1.4 * fres ) * uNight * LAMPLIGHT;
#if NV_SURF > 0
    // long wavering streaks of the lamps and signs along the shore
    vec2 q = ( p - uRect.xy ) * uRect.zw, o = r.xz / max( r.y, 0.05 ) * uRect.zw;
    vec3 far = texture2D( uNvNeon, q + o * 6.0 ).rgb;
    col += far * far * ( 0.1 + 1.6 * fres ) * 2.0 * uNight;
    for ( int i = 0; i < 16; i++ ) {
      vec4 b = uNvBulbs[ i ];
      if ( b.w == 0.0 ) break;
      vec3 l = b.xyz - vWorld; float d2 = dot( l, l ); l *= inversesqrt( d2 );
      vec3 h = normalize( l + v );
      float nh = max( dot( n, h ), 0.0 ), a2 = 0.0022, d = nh * nh * ( a2 - 1.0 ) + 1.0;
      col += uNvBulbC[ i ] * min( a2 / ( d * d ) * 0.22, 5.0 ) * ( 0.03 + 0.97 * pow( 1.0 - max( dot( l, h ), 0.0 ), 5.0 ) ) * b.w / ( 1.0 + d2 * 0.001 );
    }
#endif
  }
  // foam: lines rolling in on the beach, and white horses when it blows
  float ragged = ( n2.r - 0.5 ) * 5.0 + ( n1.g - 0.5 ) * 6.0;
  float roll = fract( ( shore + ragged ) * 0.085 + uTime * 0.075 );
  float foam = smoothstep( 0.78, 0.97, roll ) * ( 1.0 - smoothstep( 6.0, 19.0, shore ) ) * smoothstep( 0.35, 0.95, n2.g * 0.6 + texture2D( uNoise, p * 0.31 ).r * 0.6 );
  foam = max( foam, ( 1.0 - smoothstep( 0.4, 2.8 + 0.9 * sin( uTime * 0.6 + n1.r * 9.0 ), shore + ragged * 0.25 ) ) * 0.75 );
  foam = max( foam, smoothstep( 0.86, 0.99, n2.g * 0.55 + n1.r * 0.55 ) * smoothstep( 6.0, 15.0, uWindF ) * 0.8 );
  col = mix( col, vec3( 0.94, 0.98, 1.0 ) * ( 0.12 + 1.35 * light ), foam * 0.72 );
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

export class Water {
  constructor(scene, sky) {
    this.sky = sky
    const far = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat)
    far.needsUpdate = true
    this.uniforms = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color(0x053a5c) }, uShallow: { value: new THREE.Color(0x1fb4bd) },
      uRain: { value: 0 }, uStorm: { value: 0 }, uNight: { value: 0 }, uWindF: { value: 2 }, uWindD: { value: new THREE.Vector2(1, 0) },
      uNoise: { value: sky.noise }, uShore: { value: far }, uLamps: WORLD_FX.uNvLamps, uRect: WORLD_FX.uNvRect,
    }
    for (const k of ['uNvSky', 'uNvNeon', 'uNvTown', 'uNvBulbs', 'uNvBulbC', 'uNvMirror', 'uNvMirrorM', 'uNvMirrorK']) this.uniforms[k] = WORLD_FX[k]
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, fog: true, defines: { NV_SURF: SURFACE.level },
      vertexShader: `
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: WATER_FRAG,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1), mat)
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.position.y = -0.03
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 8
    scene.add(this.mesh)
  }

  // distance to land in metres / 64, same rectangle as WORLD_FX.uNvRect (built by the weather system)
  setShore(texture) { this.uniforms.uShore.value = texture }

  // 0 as it always was, 1 sky and skyline in the water, 2 the mirror picture as well (materials/Surfaces.js)
  setLevel(n) { const m = this.mesh.material; m.defines.NV_SURF = n; m.needsUpdate = true }

  update(dt, focus) {
    const u = this.uniforms, s = this.sky, w = s.wx
    u.uTime.value = s.time
    u.uSunDir.value.copy(s.sunDir)
    u.uSunColor.value.copy(s.sunColor).multiplyScalar(s.sun.intensity * 0.5)
    u.uSky.value.copy(s.zenith)
    u.uHorizon.value.copy(s.horizon)
    u.uRain.value = w.rain; u.uStorm.value = Math.max(w.storm, w.dark * 0.6); u.uNight.value = s.lights
    // the sea answers slowly, and never turns on the spot
    const f = w.wind.length()
    u.uWindF.value += (f - u.uWindF.value) * Math.min(1, dt * 0.2)
    if (f > 0.1) { _v.set(w.wind.x / f, w.wind.y / f, 0); u.uWindD.value.lerp(_v, Math.min(1, dt * 0.05)).normalize() }
    this.mesh.position.x = Math.round(focus.x / 64) * 64
    this.mesh.position.z = Math.round(focus.z / 64) * 64
  }
}
