// What makes a car shine: lacquer, chrome and glass that mirror the sky, the road and the houses of the street they are
// in, the lamps they pass at night, and drops when it rains. Laid over three's standard shader by CarModels.js.
import * as THREE from 'three'
import { WORLD_FX } from '../World.js'

export const CARS = { level: 0, wet: { value: 0 } }
const live = new Set()

// every material that was made with shine(): they change together
export function setCarLevel(n) {
  if (CARS.level === n) return
  CARS.level = n
  for (const m of live) { if (m.userData.coat) m.clearcoat = n ? 1 : 0; m.needsUpdate = true }
}

const HEAD = `
uniform sampler2D uNvTown, uNvNoise;
uniform highp sampler2D uNvCover;
uniform highp vec4 uNvRect, uNvBulbs[ 16 ];
uniform vec3 uNvBulbC[ 16 ], uNvHorizon;
uniform float uNvNight, uWetCar;
vec3 nvAt = vec3( 0.0 );
`
// what a mirrored ray meets: sky, houses along the street, or the road; the edge between them as sharp as the surface
const SEEN = `
vec3 nvSeen( vec3 r, float rough ) {
  vec3 low = textureCubeUV( envMap, envMapRotation * normalize( vec3( r.x, 0.06, r.z ) ), max( rough, 0.3 ) ).rgb;
  float w = 0.018 + rough * 0.7, up = smoothstep( -w, w, r.y );
  vec3 c = low * 0.2;
  if ( up > 0.0 ) {
    vec2 a = ( nvAt.xz - uNvRect.xy ) * uNvRect.zw, d = r.xz * uNvRect.zw;
    vec2 h = ( vec2( texture2D( uNvTown, a + d * 26.0 ).r, texture2D( uNvTown, a + d * 75.0 ).r ) * 200.0 - 1.5 - nvAt.y - r.y * vec2( 26.0, 75.0 ) ) / ( vec2( 5.0, 12.0 ) * ( 1.0 + rough * 4.0 ) );
    float town = clamp( max( h.x, h.y ), 0.0, 1.0 );
    vec3 sky = textureCubeUV( envMap, envMapRotation * vec3( r.x, max( r.y, 0.03 ), r.z ), rough ).rgb, front = low * 0.45;
    if ( uNvNight > 0.01 && rough < 0.3 ) front += vec3( 1.0, 0.68, 0.38 ) * smoothstep( 0.5, 1.0, texture2D( uNvNoise, vec2( atan( r.z, r.x ) * 0.9, r.y * 0.7 ) + nvAt.xz * 0.004 ).r ) * 0.35 * uNvNight;
    c = mix( c, mix( sky, front, town * 0.85 ), up );
  }
  return c;
}
`
const LAMPS = `
if ( uNvNight > 0.01 ) {
  vec3 e = normalize( cameraPosition - nvAt ), wn = inverseTransformDirection( nvCoatN, viewMatrix );
  float a = max( nvCoatR * nvCoatR, 0.003 ) + 0.004;
  for ( int i = 0; i < 16; i++ ) {
    vec4 b = uNvBulbs[ i ];
    if ( b.w == 0.0 ) break;
    vec3 l = b.xyz - nvAt; float d2 = dot( l, l ); l *= inversesqrt( d2 );
    if ( dot( wn, l ) <= 0.0 ) continue;
    vec3 h = normalize( l + e );
    float nh = max( dot( wn, h ), 0.0 ), a2 = a * a, d = nh * nh * ( a2 - 1.0 ) + 1.0;
    outgoingLight += uNvBulbC[ i ] * min( a2 / ( d * d ) * 0.05 / ( 0.02 + a ), 12.0 ) * ( nvCoatF + ( 1.0 - nvCoatF ) * pow( 1.0 - max( dot( l, h ), 0.0 ), 5.0 ) ) * b.w / ( 1.0 + d2 * 0.004 );
  }
}
`
// drops that sit on the lacquer and slide down its sides, for cars close by
const DROPS = `
if ( uWetCar > 0.02 ) {
  vec3 wn = inverseTransformDirection( normal, viewMatrix );
  float open = smoothstep( -2.4, -1.2, nvAt.y - texture2D( uNvCover, ( nvAt.xz - uNvRect.xy ) * uNvRect.zw ).r ) * uWetCar;
  nvFilm = open * smoothstep( -0.3, 0.4, wn.y );
  float near = open * ( 1.0 - smoothstep( 7.0, 16.0, length( vViewPosition ) ) );
  if ( near > 0.0 ) {
    vec3 q = vCar * 46.0, tilt = vec3( 0.0 );
    q.y += carNoise( vec3( vCar.xz * 9.0, 1.0 ) ) * 2.0;
    vec3 id = floor( q ), f = fract( q ) - 0.5;
    float k = carHash( id * 0.37 ), size = 0.18 + 0.3 * fract( k * 7.0 );
    f += ( vec3( k, fract( k * 13.0 ), fract( k * 29.0 ) ) - 0.5 ) * 0.4;
    float l = length( f );
    if ( k > 0.52 && l < size ) tilt = f / size * l / size;
    nvCoatN = normalize( nvCoatN + ( viewMatrix * vec4( tilt, 0.0 ) ).xyz * 1.3 * near );
  }
}
`

// kind: coat (paint), trim, glass, far. Call it last in onBeforeCompile; needs vCar and carNoise for drops (coat only).
export function shine(shader, kind) {
  const u = shader.uniforms
  for (const k of ['uNvTown', 'uNvNoise', 'uNvCover', 'uNvRect', 'uNvBulbs', 'uNvBulbC', 'uNvHorizon', 'uNvNight']) u[k] = WORLD_FX[k]
  u.uWetCar = CARS.wet
  const env = THREE.ShaderChunk.envmap_physical_pars_fragment
    .replace('vec3 getIBLRadiance(', SEEN + '\n\tvec3 getIBLRadiance(')
    .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', 'vec4 envMapColor = vec4( nvSeen( reflectVec, roughness ) * mix( 1.6, 0.8, smoothstep( 0.1, 0.4, roughness ) ), 1.0 );')
  let f = shader.fragmentShader
    .replace('#include <envmap_physical_pars_fragment>', env)
    .replace('#include <common>', '#include <common>' + HEAD)
    .replace('void main() {', 'void main() {\nnvAt = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 nvCoatN = normal; float nvCoatR = ${kind === 'coat' || kind === 'glass' ? '0.05' : kind === 'far' ? 'max( roughnessFactor, 0.12 )' : 'roughnessFactor'}, nvFilm = 0.0; vec3 nvCoatF = ${kind !== 'trim' ? 'vec3( 0.05 )' : 'mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor )'};
      ${kind === 'coat' ? DROPS : ''}`)
  if (kind === 'coat') f = f
    .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = nvCoatN;')
    .replace('#include <lights_physical_fragment>', `
      float nvDull = clamp( max( grime * ( 1.0 - 0.45 * nvFilm ), char_ ) + scuff * 0.6, 0.0, 1.0 );
      diffuseColor.rgb *= 1.0 - 0.35 * nvFilm * grime;
      #include <lights_physical_fragment>
      material.clearcoat *= 1.0 - nvDull;
      material.clearcoatRoughness = clamp( material.clearcoatRoughness + 0.25 * nvDull, 0.04, 1.0 );
      nvCoatF *= 1.0 - nvDull;`)
  // glass shows what it mirrors however clear it is, and closes up at a low angle
  if (kind === 'glass') f = f.replace('#include <opaque_fragment>', `
      float nvEdge = 0.04 + 0.96 * pow( 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 5.0 ), nvWas = diffuseColor.a;
      diffuseColor.a = clamp( nvWas + ( 1.0 - nvWas ) * nvEdge, 0.0, 1.0 );
      outgoingLight = ( totalDiffuse * nvWas + totalSpecular * 1.35 + totalEmissiveRadiance ) / max( diffuseColor.a, 0.05 );
      ${LAMPS}
      #include <opaque_fragment>`)
  else f = f.replace('#include <opaque_fragment>', LAMPS + '\n#include <opaque_fragment>')
  shader.fragmentShader = f
}

// a car material that knows how to shine; base(shader) is what it did before
export function shiny(m, kind, base = null, key = '') {
  if (kind === 'coat') { m.userData.coat = true; m.clearcoat = CARS.level ? 1 : 0; m.clearcoatRoughness = 0.05 }
  m.onBeforeCompile = (s) => { base?.(s); if (CARS.level) shine(s, kind) }
  m.customProgramCacheKey = () => key + (CARS.level ? '-shine' : '')
  live.add(m)
  m.addEventListener('dispose', () => live.delete(m))
  return m
}
