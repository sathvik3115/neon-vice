import * as THREE from 'three'
import { WORLD_FX } from './World.js'

// hour, zenith, horizon, sun colour, sun intensity, hemi sky, hemi ground, hemi intensity, fog colour, exposure
const KEYS = [
  [0.0, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
  [5.0, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
  [6.2, 0x2b4a8c, 0xff9a6b, 0xffb37a, 1.3, 0x8fa8d8, 0x4a3a35, 1.1, 0xe6a184, 1.1],
  [8.0, 0x2f7fd6, 0xa9d8f5, 0xfff1d6, 2.4, 0xbfe0ff, 0x6b6250, 1.35, 0xb5daf2, 1.0],
  [12.5, 0x1f74d9, 0x9fd6f7, 0xfffaee, 2.9, 0xc9e6ff, 0x73695a, 1.45, 0xaedaf5, 1.0],
  [16.5, 0x2a6fcf, 0xb7d9ee, 0xffe9c2, 2.6, 0xc2dcf7, 0x73654f, 1.4, 0xbcd9ea, 1.0],
  [18.2, 0x3a4fa8, 0xff9e7a, 0xffb07a, 1.9, 0xb8a8d8, 0x6a4a40, 1.2, 0xf0a58c, 1.05],
  [19.2, 0x2a2a78, 0xf86c94, 0xff8a86, 1.0, 0x947ac4, 0x4c3444, 1.4, 0xbc6690, 1.18],
  [20.3, 0x14164a, 0x6a3a86, 0x9fa8ff, 0.7, 0x6a66b8, 0x2a2440, 1.35, 0x3a2a66, 1.3],
  [21.5, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
  [24.0, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
]

const _a = new THREE.Color(), _b = new THREE.Color(), _v = new THREE.Vector3()
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp
function lerpKey(hour, idx, out) {
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++
  const k0 = KEYS[i], k1 = KEYS[i + 1]
  const t = clamp((hour - k0[0]) / (k1[0] - k0[0]), 0, 1)
  if (out) return out.copy(_a.setHex(k0[idx])).lerp(_b.setHex(k1[idx]), t)
  return k0[idx] + (k1[idx] - k0[idx]) * t
}

// Tiling noise shared by clouds and water: R and G are two cloud fields spread evenly over 0 to 1,
// B and A the slopes of a third one, used as wave normals.
function noiseTexture(N = 256) {
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const field = (first, octaves, gain) => {
    const out = new Float32Array(N * N)
    let amp = 1
    for (let o = 0, P = first; o < octaves; o++, P *= 2, amp *= gain) {
      const g = Float32Array.from({ length: P * P }, rnd)
      for (let y = 0; y < N; y++) {
        const fy = (y / N) * P, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = (y0 % P) * P, r1 = ((y0 + 1) % P) * P
        for (let x = 0; x < N; x++) {
          const fx = (x / N) * P, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c1 = (x0 + 1) % P
          const u = g[r0 + x0] + (g[r0 + c1] - g[r0 + x0]) * sx, v = g[r1 + x0] + (g[r1 + c1] - g[r1 + x0]) * sx
          out[y * N + x] += (u + (v - u) * sy) * amp
        }
      }
    }
    return out
  }
  const even = (f) => {
    const order = Uint32Array.from(f, (_, i) => i).sort((a, b) => f[a] - f[b])
    const out = new Float32Array(f.length)
    for (let i = 0; i < order.length; i++) out[order[i]] = i / order.length
    return out
  }
  const r = even(field(4, 6, 0.55)), g = even(field(8, 5, 0.6)), w = field(8, 5, 0.55)
  const px = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x
    px[i * 4] = r[i] * 255; px[i * 4 + 1] = g[i] * 255
    px[i * 4 + 2] = clamp(128 + (w[y * N + ((x + 1) % N)] - w[y * N + ((x + N - 1) % N)]) * 420, 0, 255)
    px[i * 4 + 3] = clamp(128 + (w[((y + 1) % N) * N + x] - w[((y + N - 1) % N) * N + x]) * 420, 0, 255)
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const SKY_FRAG = `
uniform vec3 uZenith, uHorizon, uSunPos, uMoonPos, uSunColor, uGlow, uBolt;
uniform float uNight, uDusk, uCloud, uDark, uStorm, uMist, uFlash, uTime, uPhase, uDisc, uFine;
uniform vec2 uDrift;
uniform sampler2D uNoise;
varying vec3 vDir;
float hash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float field( vec2 p ) {
  float n = texture2D( uNoise, p * 0.045 + uDrift ).r * 0.62 + texture2D( uNoise, p * 0.12 + uDrift * 1.7 + 0.31 ).g * 0.28;
  return n + ( uFine > 0.5 ? texture2D( uNoise, p * 0.41 + uDrift * 2.9 ).r : 0.5 ) * 0.1;
}
void main() {
  vec3 d = normalize( vDir );
  float up = max( d.y, 0.0 );
  vec3 col = mix( uHorizon, uZenith, pow( smoothstep( 0.0, 0.75, up ), 0.55 ) );
  float s = max( dot( d, uSunPos ), 0.0 );
  // sunrise and sunset: a burning band on the sun's side, a soft violet one opposite
  float side = dot( normalize( d.xz + 1e-4 ), normalize( uSunPos.xz + 1e-4 ) );
  float band = exp( -up * 7.0 );
  col = mix( col, uGlow * 1.25, uDusk * band * pow( max( side, 0.0 ), 3.0 ) * 0.85 );
  col += vec3( 0.32, 0.1, 0.34 ) * uDusk * exp( -abs( up - 0.16 ) * 9.0 ) * max( -side, 0.0 ) * 0.5;
  float clearSky = 1.0 - max( uDark, uMist );
  float day = 1.0 - uNight;
  vec3 disc = vec3( 0.0 );
  col += uSunColor * ( pow( s, 60.0 ) * 0.4 + pow( s, 7.0 ) * 0.14 ) * clearSky * smoothstep( -0.12, 0.05, uSunPos.y );
  disc += mix( vec3( 1.0, 0.45, 0.2 ), vec3( 1.0, 0.95, 0.82 ), smoothstep( 0.0, 0.35, uSunPos.y ) ) * smoothstep( 0.99925, 0.99955, s ) * 9.0 * uDisc;
  // moon: a lit ball seen from one side
  float m = dot( d, uMoonPos );
  if ( uNight > 0.01 && m > 0.99 ) {
    vec3 mx = normalize( cross( uMoonPos, vec3( 0.0, 1.0, 0.0 ) ) ), my = cross( mx, uMoonPos );
    vec2 q = vec2( dot( d, mx ), dot( d, my ) ) / 0.036;
    float r2 = dot( q, q );
    vec3 n = vec3( q, sqrt( max( 1.0 - r2, 0.0 ) ) );
    float lit = smoothstep( -0.08, 0.12, dot( n, vec3( sin( uPhase ), 0.0, cos( uPhase ) ) ) );
    float sea = texture2D( uNoise, q * 0.16 + 0.4 ).r;
    disc += vec3( 1.0, 0.96, 0.86 ) * ( 0.9 + 0.75 * smoothstep( 0.25, 0.7, sea ) ) * lit * smoothstep( 1.0, 0.93, r2 ) * uNight * uDisc;
    disc += vec3( 0.03, 0.035, 0.06 ) * step( r2, 1.0 ) * uNight * uDisc;
  }
  col += vec3( 0.5, 0.58, 0.8 ) * pow( max( m, 0.0 ), 90.0 ) * 0.22 * uNight * clearSky;
  if ( uNight > 0.01 && d.y > 0.0 && uDisc > 0.5 ) {
    vec3 g = floor( d * 240.0 );
    float h = hash( g + 3.0 );
    col += vec3( 0.85, 0.9, 1.0 ) * step( 0.9962, hash( g ) ) * uNight * clearSky * smoothstep( 0.02, 0.3, d.y ) * ( 0.35 + 0.65 * h ) * ( 0.75 + 0.25 * sin( uTime * ( 2.0 + 4.0 * h ) + h * 40.0 ) );
  }
  // clouds on a flat ceiling, lit from the side the sun or moon stands on
  float dens = 0.0;
  if ( d.y > 0.004 && uCloud > 0.01 ) {
    vec2 p = d.xz / ( d.y + 0.16 ) * 2.2;
    float th = 1.0 - uCloud * 1.06, n = field( p );
    dens = smoothstep( th, th + mix( 0.3, 0.16, uDark ), n );
    dens *= mix( 0.92, 1.0, uDark ) * smoothstep( 0.004, 0.13, d.y );
    vec3 lightDir = uNight > 0.5 ? uMoonPos : uSunPos;
    float shade = clamp( 0.62 + ( n - field( p + lightDir.xz * 0.55 ) ) * 2.4, 0.0, 1.0 );
    shade *= 1.0 - 0.45 * smoothstep( th + 0.15, th + 0.6, n );
    vec3 lit = mix( uSunColor * 1.02 + 0.06, uZenith * 2.0 + uHorizon * 0.7 + 0.012, uNight );
    lit = mix( lit, uGlow * 1.35, uDusk * 0.72 );
    vec3 under = mix( uHorizon, uZenith, 0.45 ) * mix( 0.72, 0.6, uDusk );
    under = mix( under, vec3( 0.42, 0.16, 0.3 ), uDusk * 0.45 );
    vec3 cl = mix( under, lit, shade );
    // a closed ceiling: grey, with darker bellies drifting through
    vec3 roof = uHorizon * mix( 0.62, 1.04, smoothstep( 0.2, 0.95, n + ( shade - 0.5 ) * 0.5 ) ) * ( 1.0 - 0.4 * uStorm * smoothstep( 0.35, 0.9, texture2D( uNoise, p * 0.06 + uDrift * 1.3 + 0.6 ).g ) );
    cl = mix( cl, roof, uDark );
    cl += uSunColor * pow( s, 10.0 ) * ( 1.0 - dens ) * 0.7 * day * clearSky;
    cl += vec3( 0.75, 0.82, 1.0 ) * uFlash * ( 0.12 + 2.2 * pow( max( dot( d, uBolt ), 0.0 ), 10.0 ) ) * ( 0.4 + 0.9 * n );
    col = mix( col, cl, dens );
  }
  col += disc * ( 1.0 - dens ) * ( 1.0 - uMist ) * smoothstep( -0.02, 0.01, d.y );
  col = mix( col, uHorizon, uMist * ( 1.0 - 0.35 * up ) );
  col = mix( col, uHorizon * 0.82, smoothstep( 0.0, -0.18, d.y ) );
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export class Sky {
  constructor(scene, renderer, { shadows = 2048 } = {}) {
    this.scene = scene
    this.renderer = renderer
    this.hour = 16.5
    this.rate = 1 / 60 // game hours per real second: one game minute per second
    this.zenith = new THREE.Color()
    this.horizon = new THREE.Color()
    this.sunColor = new THREE.Color()
    this.fogColor = new THREE.Color()
    this.sunDir = new THREE.Vector3(0.4, 0.8, 0.3) // where the light comes from: the sun, or the moon at night
    this.night = 0
    this.lights = 0 // 0 to 1: street lamps and signs are on; earlier than night, and in dark weather
    this.time = 0
    this.fogNear = 140
    this.fogFar = 520
    // set by src/systems/weather.js: cloud cover, how closed and grey, thunder-dark, mist, share of the usual
    // view distance, wind in m/s, lightning
    this.wx = { cloud: 0.32, dark: 0, storm: 0, mist: 0, vis: 1, rain: 0, wet: 0, wind: new THREE.Vector2(2.2, 0.8), flash: 0, bolt: new THREE.Vector3(0, 0.4, 1).normalize() }
    this.noise = noiseTexture()
    this.sunPos = new THREE.Vector3()
    this.moonPos = new THREE.Vector3()
    this.drift = new THREE.Vector2()

    this.uniforms = {
      uZenith: { value: this.zenith }, uHorizon: { value: this.horizon }, uSunColor: { value: this.sunColor },
      uSunPos: { value: this.sunPos }, uMoonPos: { value: this.moonPos }, uGlow: { value: new THREE.Color(0xff6a3a) },
      uNight: { value: 0 }, uDusk: { value: 0 }, uCloud: { value: 0.3 }, uDark: { value: 0 }, uStorm: { value: 0 }, uMist: { value: 0 },
      uFlash: { value: 0 }, uBolt: { value: this.wx.bolt }, uTime: { value: 0 }, uDrift: { value: this.drift }, uNoise: { value: this.noise },
      // the same phase for everybody, never a new moon
      uPhase: { value: [-1.9, -1.4, -0.9, -0.4, 0.1, 0.6, 1.1, 1.6][Math.floor(Date.now() / 864e5) % 8] },
      uDisc: { value: 1 }, uFine: { value: shadows ? 1 : 0 },
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SKY_FRAG,
    })
    // sky and sea are drawn after everything solid, so that only what shows of them is worked out
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader: SKY_FRAG,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    }))
    this.dome.renderOrder = 9
    this.dome.frustumCulled = false
    scene.add(this.dome)

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.3)
    scene.add(this.hemi)
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5)
    scene.add(this.sun)
    scene.add(this.sun.target)
    this.shadowRange = 85
    if (shadows) {
      this.sun.castShadow = true
      this.sun.shadow.mapSize.set(shadows, shadows)
      const c = this.sun.shadow.camera
      c.left = -this.shadowRange; c.right = this.shadowRange; c.top = this.shadowRange; c.bottom = -this.shadowRange
      c.near = 1; c.far = 600
      this.sun.shadow.bias = -0.0006
      this.sun.shadow.normalBias = 0.35
    }
    scene.fog = new THREE.Fog(0xffffff, 140, 520)
    this.pmrem = new THREE.PMREMGenerator(renderer)
    this._envScene = new THREE.Scene()
    this._envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat)
    this._envScene.add(this._envDome)
    this._envHour = -99
    this._envDark = 0
    this.apply()
  }

  // view distance in clear air; weather shortens it from here
  setFog(near, far) { this.fogNear = near; this.fogFar = far; this._fog() }

  _fog() {
    const w = this.wx, f = this.scene.fog
    f.far = Math.max(60, this.fogFar * w.vis)
    f.near = Math.min(this.fogNear * w.vis * w.vis, f.far * 0.6) * (1 - w.mist * 0.9)
  }

  apply() {
    const h = ((this.hour % 24) + 24) % 24, w = this.wx, u = this.uniforms
    lerpKey(h, 1, this.zenith); lerpKey(h, 2, this.horizon); lerpKey(h, 3, this.sunColor)
    this.sun.intensity = lerpKey(h, 4)
    lerpKey(h, 5, this.hemi.color); lerpKey(h, 6, this.hemi.groundColor)
    this.hemi.intensity = lerpKey(h, 7)
    lerpKey(h, 8, this.fogColor)
    this.renderer.toneMappingExposure = lerpKey(h, 9)

    const day = h > 6 && h < 20
    // sun arc from east (+X) over south to west; at night the same light acts as the moon
    let t = clamp((h - 6) / 14, -0.15, 1.15), el = Math.sin(t * Math.PI) * 1.2 - 0.03, az = Math.PI * t
    this.sunPos.set(Math.cos(az) * Math.cos(el), Math.sin(el), 0.45 * Math.cos(el)).normalize()
    t = clamp((((h + 4) % 24) / 10), 0, 1.1); el = Math.sin(t * Math.PI) * 0.8 + 0.06; az = Math.PI * t
    this.moonPos.set(Math.cos(az) * Math.cos(el), Math.sin(el), 0.45 * Math.cos(el)).normalize()
    // never let the light lie flat: shadows would streak across the whole city
    this.sunDir.copy(day ? this.sunPos : this.moonPos)
    this.sunDir.y = Math.max(this.sunDir.y, 0.16)
    this.sunDir.normalize()
    // the two swap places in the dark moment between them
    this.sun.intensity *= Math.min(1, Math.min(Math.abs(h - 20), Math.abs(h - 6)) / 0.4 + 0.02)
    this.night = day ? 0 : 1
    if (h > 19.2 && h < 20) this.night = (h - 19.2) / 0.8
    if (h > 5.6 && h <= 6) this.night = 1 - (h - 5.6) / 0.4
    const dusk = Math.max(smooth(h, 17.2, 19) * (1 - smooth(h, 19.1, 20.1)), smooth(h, 5.3, 6.1) * (1 - smooth(h, 6.6, 8)))

    // weather: everything slides towards one flat grey that keeps the brightness of the hour
    // twilight under a closed sky is dim: the glow of the horizon does not get through
    const dimmed = (1 - smooth(h, 5.8, 8.2) * (1 - smooth(h, 17.4, 19.6))) * (1 - this.night)
    const grey = mix(1, 0.4, dimmed) * Math.min(0.62, this.horizon.r * 0.3 + this.horizon.g * 0.5 + this.horizon.b * 0.2) * mix(1, 0.42, w.storm)
    const g = w.dark * 0.95, mist = w.mist
    this.horizon.lerp(_a.setRGB(grey * 0.96, grey, grey * 1.06), g)
    this.zenith.lerp(_a.setRGB(grey * 0.6, grey * 0.65, grey * 0.74), g)
    this.fogColor.lerp(this.horizon, Math.max(g, 0.35)).multiplyScalar(1 - 0.12 * w.dark)
    if (mist > 0) {
      const m = mix(0.62, 0.07, this.night) * (1 - dimmed * 0.62)
      _a.setRGB(m * (1 + dusk * 0.1), m, m * (1.04 + this.night * 0.3 + dusk * 0.1))
      this.horizon.lerp(_a, mist * 0.9); this.zenith.lerp(_a, mist * 0.8); this.fogColor.lerp(_a, mist * 0.95)
    }
    this.sunColor.lerp(_a.setRGB(0.85, 0.9, 1), g * 0.7)
    const block = Math.max(w.dark * 0.9, mist * 0.82)
    this.sun.intensity *= 1 - block
    const dim = mix(1, 0.3, Math.max(this.night, dimmed * 0.6))
    this.hemi.color.lerp(_a.setRGB(0.72 * dim, 0.77 * dim, 0.85 * dim), Math.max(g, mist * 0.7))
    this.hemi.groundColor.lerp(_a.setRGB(0.3 * dim, 0.31 * dim, 0.34 * dim), Math.max(g, mist))
    // light that no longer comes from the sun arrives from everywhere, except under thunder clouds
    this.hemi.intensity *= (1 + block * 0.55 * (1 - this.night)) * (1 - block * dimmed * 0.5) * (1 - w.storm * 0.42)
    if (w.flash > 0) {
      this.hemi.intensity += w.flash * mix(2.2, 3.4, this.night)
      this.hemi.color.lerp(_a.setRGB(0.8, 0.88, 1), w.flash * 0.8)
      this.fogColor.lerp(_a.setRGB(0.55, 0.62, 0.78), w.flash * 0.35)
    }
    this.sun.color.copy(this.sunColor)
    this.scene.fog.color.copy(this.fogColor)
    this._fog()
    const gloom = smooth(w.dark + w.storm * 0.8 + mist * 0.9, 0.95, 1.7) * 0.75
    this.lights = Math.max(gloom, h > 12 ? smooth(h, 18.6, 19.6) : 1 - smooth(h, 5.5, 6.5))

    u.uNight.value = this.night
    u.uDusk.value = dusk * (1 - Math.max(w.dark, mist * 0.8))
    u.uCloud.value = w.cloud; u.uDark.value = w.dark; u.uStorm.value = w.storm; u.uMist.value = mist; u.uFlash.value = w.flash
    u.uTime.value = this.time
    u.uGlow.value.setHex(0xff7a3c).lerp(_a.setHex(0xff3f78), h > 12 ? smooth(h, 18.3, 19.6) : 1 - smooth(h, 5.6, 6.4))

    const fx = WORLD_FX
    fx.uNvTime.value = this.time
    fx.uNvNight.value = this.lights
    fx.uNvFx.value.set(w.wet, w.rain, mix(1, 0.32, h > 12 ? smooth(h, 22, 24) * 0.7 : 0.7 + 0.3 * smooth(h, 0, 2.5)), u.uFine.value)
    fx.uNvWind.value.copy(w.wind)
    fx.uNvHorizon.value.copy(this.horizon); fx.uNvZenith.value.copy(this.zenith)
    fx.uNvSunDir.value.copy(this.sunDir)
    fx.uNvSunCol.value.copy(this.sunColor).multiplyScalar(this.sun.intensity * 0.8)
  }

  update(dt, focus) {
    this.hour = (this.hour + dt * this.rate) % 24
    this.time = (this.time + dt) % 7200
    this.drift.x = (this.drift.x - this.wx.wind.x * dt * 0.00022) % 10
    this.drift.y = (this.drift.y - this.wx.wind.y * dt * 0.00022) % 10
    this.apply()
    this.dome.position.copy(focus)
    // follow the focus with the shadow frustum, snapped to texels to stop shimmer
    const texel = (this.shadowRange * 2) / (this.sun.shadow.mapSize.x || 1024)
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel
    this.sun.target.position.set(fx, focus.y, fz)
    this.sun.position.set(fx, focus.y, fz).addScaledVector(this.sunDir, 300)
    const gloom = this.wx.dark + this.wx.mist + this.wx.storm
    if (this.wx.flash < 0.02 && (Math.abs(this.hour - this._envHour) > 0.35 || Math.abs(gloom - this._envDark) > 0.25)) {
      this._envHour = this.hour
      this._envDark = gloom
      const old = this._env
      this.uniforms.uDisc.value = 0
      this._env = this.pmrem.fromScene(this._envScene, 0, 1, 100)
      this.uniforms.uDisc.value = 1
      this.scene.environment = this._env.texture
      this.scene.environmentIntensity = this.indoor ? this.indoor.env : 0.55
      old?.dispose()
    }
    if (this.indoor) this._inside(focus)
  }

  // Inside a building the hour and the weather no longer light people: the interiors system fills in what the room
  // gives them. The sun becomes a soft lamp from above with a small, sharp shadow. null: outside again.
  // { hemi, ground, sun: Color, hemiI, sunI, env, exposure, frame() }
  setIndoor(o) {
    if (!!o !== !!this.indoor) {
      const c = this.sun.shadow.camera, r = o ? 11 : this.shadowRange
      c.left = c.bottom = -r; c.right = c.top = r
      c.updateProjectionMatrix()
      this.sun.shadow.normalBias = o ? 0.03 : 0.35
      this.dome.visible = !o
    }
    this.indoor = o
    this.scene.environmentIntensity = o ? o.env : 0.55
  }

  _inside(focus) {
    const o = this.indoor, f = this.scene.fog
    o.frame()
    this.hemi.color.copy(o.hemi); this.hemi.groundColor.copy(o.ground); this.hemi.intensity = o.hemiI
    this.sun.color.copy(o.sun); this.sun.intensity = o.sunI
    this.scene.environmentIntensity = o.env
    this.renderer.toneMappingExposure = o.exposure
    f.near = 400; f.far = 900
    const texel = 22 / (this.sun.shadow.mapSize.x || 1024), x = Math.round(focus.x / texel) * texel, z = Math.round(focus.z / texel) * texel
    this.sun.target.position.set(x, focus.y, z)
    this.sun.position.set(x + 34, focus.y + 80, z + 22)
  }

  get clock() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60)
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
}
