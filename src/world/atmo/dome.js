// The picture of the sky. The light in the air is worked out for a small table (one half of the sky, the other is its
// mirror image about the sun) whenever the sun or the weather moves; the dome reads it and adds what has edges:
// sun, moon, stars, clouds, lightning.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { AIR_GLSL } from './air.js'
import { AIR_LIGHT, HAZE_GLSL } from './haze.js'

const W = 64, H = 48
// reading the table: works in any shader that has uSkyMap and uSkySun (the sun's direction, unclamped)
export const SKY_GLSL = `
uniform sampler2D uSkyMap; uniform vec3 uSkySun;
vec3 skyAt( vec3 d ) {
  float az = acos( clamp( dot( d.xz, uSkySun.xz ) * inversesqrt( max( dot( d.xz, d.xz ) * dot( uSkySun.xz, uSkySun.xz ), 1e-9 ) ), -1.0, 1.0 ) ) * 0.3183099;
  float v = sqrt( asin( clamp( d.y, 0.0, 1.0 ) ) * 0.6366198 );
  return texture2D( uSkyMap, vec2( az * ${((W - 1) / W).toFixed(5)} + ${(0.5 / W).toFixed(6)}, v * ${((H - 1) / H).toFixed(5)} + ${(0.5 / H).toFixed(6)} ) ).rgb;
}`

export class SkyTable {
  constructor(three, tune) {
    this.r = three
    this.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false })
    this.uniforms = {
      uSun: { value: 0 }, uTune: { value: tune.a }, uWarm: { value: tune.warm }, uCool: { value: tune.cool },
      uNightLow: { value: tune.nightLow }, uNightTop: { value: tune.nightTop }, uGreyLow: { value: tune.greyLow }, uGreyTop: { value: tune.greyTop },
    }
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      name: 'sky-table', uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `varying vec2 vUv; uniform float uSun;` + AIR_GLSL + `
        void main() {
          vec2 q = clamp( ( vUv * vec2( ${W}.0, ${H}.0 ) - 0.5 ) / vec2( ${W - 1}.0, ${H - 1}.0 ), 0.0, 1.0 );
          float el = q.y * q.y * 1.5707963, side = cos( q.x * 3.1415927 ), up = sin( el ), w = 0.5 + 0.5 * side;
          float mu = clamp( up * uSun + cos( el ) * sqrt( 1.0 - uSun * uSun ) * side, -1.0, 1.0 );
          gl_FragColor = vec4( airGrade( airSky( up, uSun, mu ), up, w * w ), 1.0 );
        }`,
    }))
  }

  draw(sun) {
    const r = this.r, was = r.getRenderTarget()
    this.uniforms.uSun.value = sun
    r.setRenderTarget(this.target)
    this.quad.render(r)
    r.setRenderTarget(was)
  }
}

const FRAG = `
uniform vec3 uZenith, uHorizon, uMoonPos, uSunLit, uSunDisc, uCity, uGround, uBolt, uHalo;
uniform float uNight, uCloud, uDark, uStorm, uMist, uFlash, uTime, uPhase, uDisc, uFine, uStars, uMirror;
uniform vec2 uDrift;
uniform sampler2D uNoise;
varying vec3 vDir;
${HAZE_GLSL}
${SKY_GLSL}
float hash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float field( vec2 p ) {
  float n = texture2D( uNoise, p * 0.045 + uDrift ).r * 0.62 + texture2D( uNoise, p * 0.12 + uDrift * 1.7 + 0.31 ).g * 0.28;
  return n + ( uFine > 0.5 ? texture2D( uNoise, p * 0.41 + uDrift * 2.9 ).r : 0.5 ) * 0.1;
}
void main() {
  vec3 d = normalize( vDir );
  float up = max( d.y, 0.0 ), clearSky = 1.0 - max( uDark, uMist );
  // at the horizon the sky is the air over the sea, so that the two meet without a line
  vec3 col = mix( nvAirColor( d ), skyAt( d ), smoothstep( 0.0, 0.07, d.y ) );
  float s = max( dot( d, uSkySun ), 0.0 );
  // the narrow glow round the sun, and the disc itself far brighter than white
  col += uHalo * ( pow( s, 900.0 ) * 1.6 + pow( s, 140.0 ) * 0.32 + pow( s, 24.0 ) * 0.07 ) * clearSky;
  vec3 disc = uSunDisc * smoothstep( 0.99905, 0.99945, s ) * uDisc;
  // moon: a lit ball seen from one side
  float m = dot( d, uMoonPos );
  if ( uNight > 0.01 && m > 0.99 ) {
    vec3 mx = normalize( cross( uMoonPos, vec3( 0.0, 1.0, 0.0 ) ) ), my = cross( mx, uMoonPos );
    vec2 q = vec2( dot( d, mx ), dot( d, my ) ) / 0.036;
    float r2 = dot( q, q );
    vec3 n = vec3( q, sqrt( max( 1.0 - r2, 0.0 ) ) );
    float lit = smoothstep( -0.08, 0.12, dot( n, vec3( sin( uPhase ), 0.0, cos( uPhase ) ) ) );
    float sea = texture2D( uNoise, q * 0.16 + 0.4 ).r;
    disc += vec3( 1.0, 0.95, 0.84 ) * ( 1.1 + 1.1 * smoothstep( 0.25, 0.7, sea ) ) * lit * smoothstep( 1.0, 0.93, r2 ) * uNight * uDisc;
    disc += vec3( 0.03, 0.035, 0.06 ) * step( r2, 1.0 ) * uNight * uDisc;
  }
  float ring = max( m, 0.0 );
  col += vec3( 0.5, 0.58, 0.8 ) * ( pow( ring, 90.0 ) * 0.2 + pow( ring, 12.0 ) * 0.035 ) * uNight * clearSky;
  if ( uStars > 0.01 && d.y > 0.0 && uDisc > 0.5 ) {
    vec3 q = d * 210.0, g = floor( q );
    float h = hash( g + 3.0 ), big = hash( g );
    float dot_ = smoothstep( 0.42, 0.08, length( fract( q ) - 0.5 ) ) * step( 0.9925, big );
    col += mix( vec3( 1.0, 0.82, 0.66 ), vec3( 0.75, 0.86, 1.0 ), h ) * dot_ * uStars * smoothstep( 0.03, 0.35, d.y ) * ( 0.25 + 2.2 * h * h * h ) * ( 0.75 + 0.25 * sin( uTime * ( 2.0 + 4.0 * h ) + h * 40.0 ) );
  }
  // clouds on a flat ceiling, lit from the side the sun or moon stands on
  float dens = 0.0;
  if ( d.y > 0.004 && uCloud > 0.01 ) {
    vec2 p = d.xz / ( d.y + 0.16 ) * 2.2;
    float th = 1.0 - uCloud * 1.06, n = field( p );
    dens = smoothstep( th, th + mix( 0.3, 0.16, uDark ), n );
    dens *= mix( 0.92, 1.0, uDark ) * smoothstep( 0.004, 0.13, d.y );
    vec3 lightDir = nvAir[ 0 ].xyz;
    float shade = clamp( 0.62 + ( n - field( p + lightDir.xz * 0.55 ) ) * 2.4, 0.0, 1.0 );
    shade *= 1.0 - 0.45 * smoothstep( th + 0.15, th + 0.6, n );
    // skylight from above and round about, sunlight on the near side, light through the thin edges in front of the sun
    vec3 cl = mix( col, uZenith * 0.6 + uHorizon * 0.5, 0.6 ) * mix( 0.82, 1.0, shade ) + uSunLit * shade * ( 1.0 + 1.6 * pow( s, 10.0 ) * ( 1.0 - dens ) );
    // a closed ceiling: grey, with darker bellies drifting through
    vec3 roof = uHorizon * mix( 0.62, 1.04, smoothstep( 0.2, 0.95, n + ( shade - 0.5 ) * 0.5 ) ) * ( 1.0 - 0.4 * uStorm * smoothstep( 0.35, 0.9, texture2D( uNoise, p * 0.06 + uDrift * 1.3 + 0.6 ).g ) );
    cl = mix( cl, roof, uDark );
    // the city shines on them from below, most where it is thickest: low over the roofs
    cl += uCity * ( 0.35 + 0.65 * exp( -up * 2.2 ) ) * ( 0.6 + 0.6 * n );
    cl += vec3( 0.75, 0.82, 1.0 ) * uFlash * ( 0.12 + 2.2 * pow( max( dot( d, uBolt ), 0.0 ), 10.0 ) ) * ( 0.4 + 0.9 * n );
    col = mix( col, cl, dens );
  }
  col += disc * ( 1.0 - dens ) * ( 1.0 - uMist ) * smoothstep( -0.02, 0.01, d.y );
  col = mix( col, nvAirColor( d ), uMist * ( 1.0 - 0.35 * up ) );
  // for the light on things: under the horizon lies the city, not more sky
  if ( uMirror > 0.5 ) {
    col = mix( col, uGround, smoothstep( 0.02, -0.12, d.y ) );
    col += uCity * exp( -abs( d.y + 0.05 ) * 5.0 ) * 1.4;
  }
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// far: behind everything that has been drawn, for the game; otherwise a dome of its own for the environment map
export function domeMaterial(uniforms, far) {
  return new THREE.ShaderMaterial({
    name: far ? 'sky' : 'sky-light', side: THREE.BackSide, depthWrite: false, depthTest: far, fog: false, fragmentShader: FRAG,
    uniforms: { ...uniforms, nvAir: { value: AIR_LIGHT }, uMirror: { value: far ? 0 : 1 }, ...(far ? {} : { uDisc: { value: 0 } }) },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );${far ? ' gl_Position.z = gl_Position.w;' : ''} }`,
  })
}
