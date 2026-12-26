// The air between the eye and everything else. Takes the place of three's fog in every material with fog: true:
//  - the wall: scene.fog.near and .far as before; at .far nothing is left, which the city's streaming relies on
//  - haze: thin, thicker near the ground than on a roof, always there
//  - ground fog: a low layer; the volumetric layer (volfog.js) takes it over where it runs, see `share`
// Its colour is that of the sky behind it: warm towards the sun, cool away from it, darker blue higher up.
// Must be loaded before the first material is built (Sky.js imports it).
import * as THREE from 'three'

// six vec4, shared by all materials: three clones colours and vectors per material, but not a plain typed array
//  0 towards the light, strength of the glow round it    1 colour away from the sun, haze per metre
//  2 colour on the side of the sun, height it thins over 3 colour of the sky higher up, ground fog per metre
//  4 colour of the glow, height the ground fog thins over  5 ground level, share of the ground fog drawn here, bearing of the sun (x, z)
export const AIR = new Float32Array(24)
AIR[1] = AIR[22] = 1; AIR[11] = 120; AIR[19] = 8
// the same before tone mapping, for what is tone mapped itself (the sky): only on low do the two differ
export const AIR_LIGHT = Float32Array.from(AIR)

export const HAZE_GLSL = `
uniform vec4 nvAir[ 6 ];
// colour of the air along a view direction, without the glow round the light
vec3 nvAirBase( vec3 d ) {
  float w = 0.5 + 0.5 * dot( d.xz, nvAir[ 5 ].zw ) * inversesqrt( max( dot( d.xz, d.xz ), 1e-6 ) );
  vec3 c = mix( nvAir[ 1 ].rgb, nvAir[ 2 ].rgb, w * w * w );
  return mix( c, nvAir[ 3 ].rgb, 1.0 - exp( -max( d.y, 0.0 ) * 3.2 ) );
}
vec3 nvAirGlow( vec3 c, vec3 d ) {
  float s = max( dot( d, nvAir[ 0 ].xyz ), 0.0 ); s *= s; s *= s; s *= s;
  return mix( c, nvAir[ 4 ].rgb, s * s * nvAir[ 0 ].w );
}
vec3 nvAirColor( vec3 d ) { return nvAirGlow( nvAirBase( d ), d ); }
// how much air of a layer that thins upwards lies on the way: metres of it at ground level
float nvLayer( float from, float rise, float len, float fall ) {
  float k = clamp( rise / fall, -30.0, 30.0 );
  return len * exp( -max( from, 0.0 ) / fall ) * ( abs( k ) < 0.01 ? 1.0 - 0.5 * k : ( 1.0 - exp( -k ) ) / k );
}
float nvAirThick( vec3 ray, float len ) {
  float y = cameraPosition.y - nvAir[ 5 ].x;
  return nvAir[ 1 ].w * nvLayer( y, ray.y, len, nvAir[ 2 ].w ) + nvAir[ 3 ].w * nvAir[ 5 ].y * nvLayer( y, ray.y, len, nvAir[ 4 ].w );
}
float nvAirCover( vec3 ray, float len, float near, float far ) { return 1.0 - ( 1.0 - smoothstep( near, far, len ) ) * exp( -nvAirThick( ray, len ) ); }`

// Colour and thickness change slowly along a surface, so the corners work them out; each pixel only adds its own
// distance and the glow. What is close and large, where that would be wrong, has next to no air before it. A surface
// that is large and far (the sea is one square) sets the define NV_AIR_FINE and does all of it in the pixel.
const C = THREE.ShaderChunk
const RAY = 'vec3 nvRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;' // from the eye, in metres along the world's axes
const teach = (varyings, vertex, fragment, needs) => {
  C.fog_pars_vertex = `#ifdef USE_FOG
	#ifdef NV_AIR_FINE
	varying vec3 vNvRay;
	#else
	${varyings}
	${HAZE_GLSL}
	#endif
#endif`
  C.fog_vertex = `#ifdef USE_FOG
	{ ${RAY}
	#ifdef NV_AIR_FINE
	vNvRay = nvRay;
	#else
	float nvLen = max( length( nvRay ), 0.01 ); vec3 nvD = nvRay / nvLen;
	${vertex}
	#endif
	}
#endif`
  C.fog_pars_fragment = `#ifdef USE_FOG
	uniform vec3 fogColor;
	uniform float fogNear;
	uniform float fogFar;
	#ifdef NV_AIR_FINE
	varying vec3 vNvRay;
	${HAZE_GLSL}
	#else
	${varyings}
	${needs}
	#endif
#endif`
  C.fog_fragment = `#ifdef USE_FOG
	#ifdef NV_AIR_FINE
	{ float nvLen = max( length( vNvRay ), 0.01 ); gl_FragColor.rgb = mix( gl_FragColor.rgb, nvAirColor( vNvRay / nvLen ), nvAirCover( vNvRay, nvLen, fogNear, fogFar ) ); }
	#else
	{ ${fragment} }
	#endif
#endif`
}
const fullHaze = () => teach('varying vec3 vNvRay; varying vec4 vNvAir; // colour, thickness per metre',
  'vNvRay = nvRay; vNvAir = vec4( nvAirBase( nvD ), nvAirThick( nvRay, nvLen ) / nvLen );',
  'float nvLen = max( length( vNvRay ), 0.01 ); gl_FragColor.rgb = mix( nvAirGlow( vNvAir.rgb, vNvRay / nvLen ), gl_FragColor.rgb, ( 1.0 - smoothstep( fogNear, fogFar, nvLen ) ) * exp( -vNvAir.a * nvLen ) );', HAZE_GLSL)

// The short version for low: the glow at the corners as well, distance along the view
// axis as three has it. The pixel is left with one exponent more than three's own fog.
const shortHaze = () => teach('varying vec4 vNvAir; varying float vNvDepth;',
  'vNvAir = vec4( nvAirGlow( nvAirBase( nvD ), nvD ), nvAirThick( nvRay, nvLen ) / nvLen ); vNvDepth = - mvPosition.z;',
  'gl_FragColor.rgb = mix( vNvAir.rgb, gl_FragColor.rgb, ( 1.0 - smoothstep( fogNear, fogFar, vNvDepth ) ) * exp( -vNvAir.a * vNvDepth ) );', '')

// Before the first material is built, and when the level changes: that draws to another kind of target, for which three
// builds every shader anew, with these pieces in it.
export const teachHaze = (short) => (short ? shortHaze : fullHaze)()
teachHaze(false)

const uAir = { value: AIR }
THREE.UniformsLib.fog.nvAir = uAir
for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms.fogColor) THREE.ShaderLib[k].uniforms.nvAir = uAir

// Without effects the picture goes straight to the screen and the haze is mixed in after tone mapping, so its colours
// have to be tone mapped as well: three's ACES curve and sRGB, once per colour here instead of once per pixel there.
const fit = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)
const srgb = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)
const unit = (v) => Math.min(1, Math.max(0, v))
export function toScreen(a, i, exposure, contrast = 1, saturation = 1) {
  const k = exposure / 0.6, r = a[i] * k, g = a[i + 1] * k, b = a[i + 2] * k
  const x = fit(0.59719 * r + 0.35458 * g + 0.04823 * b), y = fit(0.076 * r + 0.90834 * g + 0.01566 * b), z = fit(0.0284 * r + 0.13383 * g + 0.83777 * b)
  let R = unit(1.60475 * x - 0.53108 * y - 0.07367 * z), G = unit(-0.10208 * x + 1.10813 * y - 0.00605 * z), B = unit(-0.00327 * x - 0.07276 * y + 1.07602 * z)
  // the short colour grading of core/post/Grade.js (teachLow)
  const c = (contrast - 1) * 0.8
  R += (R * R * (3 - 2 * R) - R) * c; G += (G * G * (3 - 2 * G) - G) * c; B += (B * B * (3 - 2 * B) - B) * c
  const l = R * 0.299 + G * 0.587 + B * 0.114
  a[i] = srgb(unit(l + (R - l) * saturation)); a[i + 1] = srgb(unit(l + (G - l) * saturation)); a[i + 2] = srgb(unit(l + (B - l) * saturation))
}
