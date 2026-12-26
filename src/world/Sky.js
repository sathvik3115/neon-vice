// Time of day, light and air. The colours of the sky come from a model of light in the air (atmo/air.js); the light on
// the city, the haze in front of it and the light the sky throws on things all follow from the same model.
import * as THREE from 'three'
import { AIR, AIR_LIGHT, teachHaze, toScreen, HAZE_GLSL } from './atmo/haze.js' // first: it changes three's fog before any material is built
import { airGrade, airSky, airSun, airTune } from './atmo/air.js'
import { SkyTable, domeMaterial, SKY_GLSL } from './atmo/dome.js'
import { EnvLight } from './atmo/envlight.js'
import { VolFog } from './atmo/volfog.js'
import { Shafts } from './atmo/shafts.js'
import { Looks } from './atmo/looks.js'
import { WORLD_FX } from './World.js'

// What the model does not say, by the hour: soft light from above and from the ground, how much of it, exposure, and how
// strongly cars and glass take the light of the sky.
const KEYS = [
  [0.0, 0x6f7fd6, 0x2c2c4a, 1.3, 1.35, 1.15],
  [5.0, 0x6f7fd6, 0x2c2c4a, 1.3, 1.35, 1.15],
  [6.2, 0x8fa8d8, 0x4a3a35, 1.1, 1.1, 0.85],
  [8.0, 0xbfe0ff, 0x6b6250, 1.35, 1.0, 0.7],
  [12.5, 0xc9e6ff, 0x73695a, 1.45, 1.0, 0.65],
  [16.5, 0xc2dcf7, 0x73654f, 1.55, 1.0, 0.68],
  [18.2, 0xb8a8d8, 0x6a4a40, 1.65, 1.05, 0.78],
  [19.2, 0x947ac4, 0x4c3444, 1.55, 1.13, 0.85],
  [20.3, 0x6a66b8, 0x2a2440, 1.35, 1.28, 1.05],
  [21.5, 0x6f7fd6, 0x2c2c4a, 1.3, 1.35, 1.15],
  [24.0, 0x6f7fd6, 0x2c2c4a, 1.3, 1.35, 1.15],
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

const NIGHT_LOW = new THREE.Color(0.017, 0.022, 0.1), NIGHT_TOP = new THREE.Color(0.0026, 0.0045, 0.036)
const CITY = new THREE.Color(0.95, 0.42, 0.5) // what all lamps and signs together give the air
const MOON = new THREE.Color(0x9fb4ff)
const tone = (r, g, b) => { const c = new THREE.Color(r, g, b); return c.multiplyScalar(1 / (r * 0.2126 + g * 0.7152 + b * 0.0722)) }
const GOLD = tone(1, 0.56, 0.2), PALE = tone(0.4, 0.45, 0.85)
const LUM = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
const ROOM = new THREE.Vector3(34, 80, 22).normalize() // where the light of a room comes from
const envSize = (shadows) => ({ size: shadows > 1024 ? 128 : 64, rest: shadows ? 1 : 4 })
const _s = [0, 0, 0], _t = [0, 0, 0]

export class Sky {
  constructor(scene, renderer, { shadows = 2048 } = {}) {
    this.scene = scene
    this.renderer = renderer
    teachHaze(renderer.nv && !renderer.nv.post)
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
    // view distance, wind in m/s, lightning, heat
    this.wx = { cloud: 0.32, dark: 0, storm: 0, mist: 0, vis: 1, rain: 0, wet: 0, heat: 0, wind: new THREE.Vector2(2.2, 0.8), flash: 0, bolt: new THREE.Vector3(0, 0.4, 1).normalize() }
    this.noise = noiseTexture()
    this.sunPos = new THREE.Vector3()
    this.moonPos = new THREE.Vector3()
    this.drift = new THREE.Vector2()
    this.veil = 0 // how much cloud stands before the sun or the moon

    const C = () => new THREE.Color(0, 0, 0)
    this.tune = { a: new THREE.Vector4(1, 1, 0, 0), warm: C(), cool: C(), nightLow: C(), nightTop: C(), greyLow: C(), greyTop: C() }
    this.table = new SkyTable(renderer, this.tune)
    this.uniforms = {
      uZenith: { value: this.zenith }, uHorizon: { value: this.horizon }, uSkyMap: { value: this.table.target.texture }, uSkySun: { value: this.sunPos },
      uMoonPos: { value: this.moonPos }, uSunLit: { value: C() }, uSunDisc: { value: C() }, uHalo: { value: C() }, uCity: { value: C() }, uGround: { value: C() },
      uNight: { value: 0 }, uStars: { value: 0 }, uCloud: { value: 0.3 }, uDark: { value: 0 }, uStorm: { value: 0 }, uMist: { value: 0 },
      uFlash: { value: 0 }, uBolt: { value: this.wx.bolt }, uTime: { value: 0 }, uDrift: { value: this.drift }, uNoise: { value: this.noise },
      // the same phase for everybody, never a new moon
      uPhase: { value: [-1.9, -1.4, -0.9, -0.4, 0.1, 0.6, 1.1, 1.6][Math.floor(Date.now() / 864e5) % 8] },
      uDisc: { value: 1 }, uFine: { value: shadows ? 1 : 0 },
    }
    // for every shader that wants to agree with the air: docs/RENDER.md. glsl.haze needs nvAir (uAir), glsl.sky needs
    // uSkyMap and uSkySun. Colours are light, before tone mapping.
    this.atmo = {
      uSunDir: { value: this.sunDir }, uSunColor: { value: C() }, uSkyColor: { value: this.zenith }, uFogColor: { value: C() },
      uHeat: { value: 0 }, // 0 to 1: how much the air shimmers over hot streets
      uFogDensity: { value: 0 }, uFogHeight: { value: 0 }, uFogFall: { value: 120 }, uInscatter: { value: 0 },
      uSkyMap: this.uniforms.uSkyMap, uSkySun: this.uniforms.uSkySun, uAir: { value: AIR }, uAirLight: { value: AIR_LIGHT }, // on low uAir holds colours of the screen
      glsl: { haze: HAZE_GLSL, sky: SKY_GLSL },
      uShore: { value: null }, // red: metres to land / 64, green: height of the streets / 64 (src/systems/weather/fields.js)
      low: 0, lowFall: 7, share: 1, // the ground fog: per metre, height it thins over, how much of it the materials draw
    }
    // sky and sea are drawn after everything solid, so that only what shows of them is worked out
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), domeMaterial(this.uniforms, true))
    this.dome.renderOrder = 9
    this.dome.frustumCulled = false
    scene.add(this.dome)

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.3)
    scene.add(this.hemi)
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5)
    scene.add(this.sun)
    scene.add(this.sun.target)
    this.shade = renderer.nv?.shadows // core/Shadows.js draws them
    if (shadows) this.shade?.attach(this.sun)
    scene.fog = new THREE.Fog(0xffffff, 140, 520)
    this.env = new EnvLight(renderer, domeMaterial(this.uniforms, false), envSize(shadows))
    this._drawn = [9, 9, 9, 9]
    this.apply()
    this._table()
    this.env.now()
    this._envHour = this.hour; this._envDark = 0
    scene.environment = this.env.texture
    const nv = renderer.nv
    this.setQuality(nv?.q)
    renderer.domElement.addEventListener('webglcontextrestored', () => { this._again = true })
    if (nv?.grade) this.looks = new Looks(this, nv.grade)
    nv?.effects?.add('haze', { level: 0, cost: 0.05, keep: true })
  }

  // what depends on the level: at the start, and when the player picks another one
  setQuality(q) {
    const nv = this.renderer.nv
    if (q && this.quality && q.name !== this.quality.name) {
      const o = envSize(q.shadows)
      teachHaze(!nv.post)
      this.uniforms.uFine.value = q.shadows ? 1 : 0
      if (this.env.fit(o.size, o.rest)) { this.env.now(); this.scene.environment = this.env.texture }
    }
    this.quality = q
    this.fogLayer?.dispose(); this.shafts?.dispose()
    this.fogLayer = this.shafts = null
    this.atmo.share = 1
    if (!nv?.post || !q?.atmo) return
    this.fogLayer = new VolFog(this, nv, q.atmo > 1)
    this.shafts = new Shafts(this, nv)
  }

  // the graphics card forgot everything it was given: draw the maps of the sky again
  _restore() { this._drawn.fill(9); this._table(); this.env.now(); this.shafts?.forget(); if (this.fogLayer) this.fogLayer.fresh = true }

  // view distance in clear air; weather shortens it from here
  setFog(near, far) { this.fogNear = near; this.fogFar = far; this._fog() }

  _fog() {
    const w = this.wx, f = this.scene.fog
    f.far = Math.max(60, this.fogFar * w.vis)
    f.near = Math.min(this.fogNear * w.vis * w.vis, f.far * 0.6) * (1 - w.mist * 0.9)
  }

  // colour of the clear sky at sine `up`, with cosine `side` of the bearing to the sun
  _air(up, side, out) {
    const s = this.sunPos.y, mu = Math.max(-1, Math.min(1, up * s + Math.sqrt((1 - up * up) * (1 - s * s)) * side)), w = 0.5 + 0.5 * side
    return airGrade(airSky(up, s, mu, out), up, w * w, this.tune)
  }

  apply() {
    const h = ((this.hour % 24) + 24) % 24, w = this.wx, u = this.uniforms, T = this.tune, mist = w.mist
    // sun arc from east (+X) over south to west; it lingers low in the morning and the evening
    let t = clamp((h - 6) / 14, -0.15, 1.15), el = Math.sin(t * Math.PI), az = Math.PI * t
    el = Math.sign(el) * Math.pow(Math.abs(el), 1.35) * 1.2 - 0.03
    this.sunPos.set(Math.cos(az) * Math.cos(el), Math.sin(el), 0.45 * Math.cos(el)).normalize()
    const sunEl = Math.asin(this.sunPos.y)
    t = clamp((((h + 4) % 24) / 10), 0, 1.1); const mel = Math.sin(t * Math.PI) * 0.8 + 0.06; az = Math.PI * t
    this.moonPos.set(Math.cos(az) * Math.cos(mel), Math.sin(mel), 0.45 * Math.cos(mel)).normalize()
    // the same light is the sun by day and the moon by night; the two change places while neither shines
    const byDay = this.byDay = h > 5.97 && h < 20
    this.sunDir.copy(byDay ? this.sunPos : this.moonPos)
    this.sunDir.y = Math.max(this.sunDir.y, 0.16) // never flat: shadows would streak across the whole city
    this.sunDir.normalize()
    this.night = h > 19.2 && h < 20 ? (h - 19.2) / 0.8 : h > 5.6 && h <= 6 ? 1 - (h - 5.6) / 0.4 : h > 6 && h < 20 ? 0 : 1
    const dusk = Math.max(smooth(h, 17.2, 19) * (1 - smooth(h, 19.1, 20.1)), smooth(h, 5.3, 6.1) * (1 - smooth(h, 6.6, 8)))
    const gloom = smooth(w.dark + w.storm * 0.8 + mist * 0.9, 0.95, 1.7) * 0.75
    this.lights = Math.max(gloom, h > 12 ? smooth(h, 18.6, 19.6) : 1 - smooth(h, 5.5, 6.5))
    const deep = h > 12 ? smooth(h, 19.4, 21) : 1 - smooth(h, 4.8, 6.2) // how much of the night's own light shows

    // the clear sky of the hour
    airTune(sunEl, T)
    // mornings are golden where evenings are pink: same brightness, other hues
    const early = h < 12 ? 1 - smooth(h, 7, 9.5) : 0
    if (early > 0) { T.warm.lerp(GOLD, early * 0.55); T.cool.lerp(PALE, early * 0.6) }
    const city = this.lights * (0.25 + 0.75 * deep)
    T.nightLow.copy(NIGHT_LOW).multiplyScalar(0.25 + 0.75 * deep).add(_a.copy(CITY).multiplyScalar(0.03 * city))
    T.nightTop.copy(NIGHT_TOP).multiplyScalar(0.25 + 0.75 * deep)
    T.a.w = 0
    this._air(0.03, 0, _s)
    // weather: everything slides towards one flat grey that keeps the brightness of the hour
    // twilight under a closed sky is dim: the glow of the horizon does not get through
    const dimmed = (1 - smooth(h, 5.8, 8.2) * (1 - smooth(h, 17.4, 19.6))) * (1 - this.night)
    const grey = mix(1, 0.4, dimmed) * Math.min(0.62, LUM(_s) * 1.05) * mix(1, 0.27, w.storm)
    const g = w.dark * 0.95, m = mix(0.62, 0.07, this.night) * (1 - dimmed * 0.62), mk = Math.min(1, mist * 0.95)
    T.greyLow.setRGB(grey * 0.96, grey, grey * 1.06); T.greyTop.setRGB(grey * 0.6, grey * 0.65, grey * 0.74)
    if (mist > 0) {
      _a.setRGB(m * (1 + dusk * 0.1), m, m * (1.04 + this.night * 0.3 + dusk * 0.1))
      const share = mk / Math.max(1e-4, 1 - (1 - g) * (1 - mk)) // of the grey, how much is mist
      T.greyLow.lerp(_a, share); T.greyTop.lerp(_a, share * 0.9)
    }
    T.a.w = 1 - (1 - g) * (1 - mk)

    // and in the directions the rest of the game needs
    this._air(0.03, 0, _s); this._air(0.03, -0.95, _t)
    const far = _t[0], fg = _t[1], fb = _t[2]
    this.horizon.setRGB(_s[0], _s[1], _s[2])
    this._air(0.97, 0, _t); this.zenith.setRGB(_t[0], _t[1], _t[2])

    // sunlight as the air lets it through, against noon
    airSun(Math.max(this.sunPos.y, -0.03), _s)
    const top = Math.max(_s[0], 1e-4), bright = Math.pow(LUM(_s) / 0.84, 0.55), up = byDay ? smooth(sunEl, -0.028, 0.05) : 0
    _b.setRGB(Math.pow(_s[0] / top, 0.7), Math.pow(_s[1] / top, 0.7), Math.pow(_s[2] / top, 0.7))
    if (byDay) { this.sunColor.copy(_b).lerp(_a.copy(T.warm).multiplyScalar(0.72), T.a.z * 0.6); this.sun.intensity = 2.9 * bright * up } else {
      this.sunColor.copy(MOON)
      this.sun.intensity = 0.85 * (h > 12 ? smooth(h, 20, 20.9) : 1 - smooth(h, 5.1, 5.95))
    }
    this.sunColor.lerp(_a.setRGB(0.85, 0.9, 1), g * 0.7)
    const block = Math.max(w.dark * 0.9, mist * 0.82), open = 1 - block
    // a cloud before the sun takes the edge off it
    this.sun.intensity *= open * (1 - 0.6 * this.veil * (1 - w.dark))
    const lit = this.sun.intensity

    // light that comes from everywhere: the hour's own tint and the colour of the sky above
    lerpKey(h, 1, this.hemi.color); lerpKey(h, 2, this.hemi.groundColor)
    this.hemi.intensity = lerpKey(h, 3)
    _b.copy(this.zenith).lerp(this.horizon, 0.45)
    _b.multiplyScalar(Math.max(this.hemi.color.r, this.hemi.color.g, this.hemi.color.b) / Math.max(_b.r, _b.g, _b.b, 1e-4))
    this.hemi.color.lerp(_b, 0.4)
    const dim = mix(1, 0.3, Math.max(this.night, dimmed * 0.6))
    this.hemi.color.lerp(_a.setRGB(0.72 * dim, 0.77 * dim, 0.85 * dim), Math.max(g, mist * 0.7))
    this.hemi.groundColor.lerp(_a.setRGB(0.3 * dim, 0.31 * dim, 0.34 * dim), Math.max(g, mist))
    // light that no longer comes from the sun arrives from everywhere, except under thunder clouds
    this.hemi.intensity *= (1 + block * 0.55 * (1 - this.night)) * (1 - block * dimmed * 0.5) * (1 - w.storm * 0.42)
    this.renderer.toneMappingExposure = lerpKey(h, 4)
    this.envLevel = lerpKey(h, 5) * (1 - w.storm * 0.25)

    this._haze(h, far, fg, fb, open, deep)
    if (w.flash > 0) {
      this.hemi.intensity += w.flash * mix(2.2, 3.4, this.night)
      this.hemi.color.lerp(_a.setRGB(0.8, 0.88, 1), w.flash * 0.8)
      this.fogColor.lerp(_a.setRGB(0.55, 0.62, 0.78), w.flash * 0.35)
    }
    this.sun.color.copy(this.sunColor)
    this.scene.fog.color.copy(this.fogColor)
    this._fog()
    this.scene.environmentIntensity = this.envLevel * (1 + w.flash * 1.5)

    // clouds stand higher than we do and keep the sun a little longer
    airSun(Math.sin(sunEl + 0.035), _s)
    const last = smooth(sunEl, -0.1, 0.02), k = 0.85 * Math.pow(Math.max(LUM(_s), 1e-5) / 0.84, 0.3) * last / Math.max(_s[0], 1e-4)
    u.uSunLit.value.setRGB(_s[0] * k, _s[1] * k, _s[2] * k).lerp(_b.copy(T.warm).multiplyScalar(0.72 * last), T.a.z * 0.7).add(_a.copy(MOON).multiplyScalar(0.05 * deep))
    airSun(Math.max(this.sunPos.y, 0), _s)
    const d = 60 / Math.max(_s[0], 1e-3) * smooth(sunEl, -0.03, 0.02)
    u.uSunDisc.value.setRGB(_s[0] * d, _s[1] * d + d * 0.03, _s[2] * d + d * 0.008)
    u.uHalo.value.copy(this.sunColor).lerp(T.warm, T.a.z * 0.45).multiplyScalar(byDay ? mix(0.75, 1.15, dusk) * smooth(sunEl, -0.028, 0.03) : 0)
    u.uCity.value.copy(CITY).multiplyScalar(0.055 * this.lights * (0.35 + 0.65 * deep) * (1 - 0.35 * mist))
    // the ground as seen by a car's flank: what light falls on it, in the colour of asphalt and pale walls
    const fall = Math.max(0, this.sunDir.y) * lit * 0.32
    u.uGround.value.setRGB(this.hemi.color.r, this.hemi.color.g, this.hemi.color.b).multiplyScalar(this.hemi.intensity * 0.2)
    u.uGround.value.r = (u.uGround.value.r + this.sunColor.r * fall) * 0.34; u.uGround.value.g = (u.uGround.value.g + this.sunColor.g * fall) * 0.32; u.uGround.value.b = (u.uGround.value.b + this.sunColor.b * fall) * 0.29
    u.uNight.value = this.night
    u.uStars.value = this.night * deep * (1 - Math.max(w.dark, mist)) * (1 - 0.3 * w.cloud)
    u.uCloud.value = w.cloud; u.uDark.value = w.dark; u.uStorm.value = w.storm; u.uMist.value = mist; u.uFlash.value = w.flash
    u.uTime.value = this.time

    const fx = WORLD_FX
    fx.uNvTime.value = this.time
    fx.uNvNight.value = this.lights
    fx.uNvFx.value.set(w.wet, w.rain, mix(1, 0.32, h > 12 ? smooth(h, 22, 24) * 0.7 : 0.7 + 0.3 * smooth(h, 0, 2.5)), u.uFine.value)
    fx.uNvWind.value.copy(w.wind)
    fx.uNvHorizon.value.copy(this.horizon); fx.uNvZenith.value.copy(this.zenith)
    fx.uNvSunDir.value.copy(this.sunDir)
    fx.uNvSunCol.value.copy(this.sunColor).multiplyScalar(lit * 0.8)
    this.atmo.uSunColor.value.copy(this.sunColor).multiplyScalar(lit)
  }

  // The numbers of atmo/haze.js: colours of the air by direction, how much of it there is, and the fog on the ground.
  _haze(h, r, g, b, open, deep) {
    const w = this.wx, A = this.atmo, H = AIR, d = this.sunDir
    H[0] = d.x; H[1] = d.y; H[2] = d.z
    // away from the sun: between straight across and straight behind
    H[4] = (r + this.horizon.r) / 2; H[5] = (g + this.horizon.g) / 2; H[6] = (b + this.horizon.b) / 2
    this._air(0.03, 0.96, _s)
    H[8] = _s[0]; H[9] = _s[1]; H[10] = _s[2]
    const flat = 1 / Math.max(1e-3, Math.hypot(this.sunPos.x, this.sunPos.z)); H[22] = this.sunPos.x * flat; H[23] = this.sunPos.z * flat // the last of the dusk stays there when the moon takes over
    this._air(0.62, 0.1, _s); H[12] = _s[0]; H[13] = _s[1]; H[14] = _s[2]
    // the glow in front of the light
    const s = this.sunColor, k = Math.min(1.1, this.sun.intensity * 0.42) * open, by = h > 5.97 && h < 20 ? 1 : 0.16, at = by < 1 ? 4 : 8
    H[16] = H[at] + s.r * k * by; H[17] = H[at + 1] + s.g * k * by; H[18] = H[at + 2] + s.b * k * by
    H[3] = A.uInscatter.value = 0.7 * open * Math.min(1, this.sun.intensity * 3) // gone while sun and moon change places
    if (w.flash > 0) for (const i of [4, 8, 12]) { const q = w.flash * 0.3; H[i] += (0.55 - H[i]) * q; H[i + 1] += (0.62 - H[i + 1]) * q; H[i + 2] += (0.78 - H[i + 2]) * q }
    this.fogColor.setRGB(H[4], H[5], H[6])
    A.uFogColor.value.copy(this.fogColor)
    // Haze: thin after rain, thick in the heat of the afternoon. Ground fog: before and after sunrise, and in mist.
    const washed = smooth(w.wet, 0.1, 0.6) * (1 - smooth(w.rain, 0, 0.1)), noon = smooth(h, 12, 15) * (1 - smooth(h, 17.5, 19.5)), dawn = smooth(h, 3.4, 5.4) * (1 - smooth(h, 7.2, 9.4))
    H[7] = A.uFogDensity.value = (0.0003 + noon * 0.0002 + w.heat * 0.0011 + dawn * (1 - w.mist) * 0.0004) * (1 - 0.6 * washed) + w.mist * 0.0022 + w.rain * 0.001 + w.storm * 0.0005
    H[11] = A.uFogFall.value = mix(110, 55, w.mist)
    // hot streets: from late morning to early evening, under an open sky, dry; full only in a heat wave
    A.uHeat.value = smooth(h, 10.5, 13.5) * (1 - smooth(h, 16.5, 18.6)) * open * (1 - w.dark) * (1 - smooth(w.wet, 0, 0.3)) * (0.5 + 0.5 * w.heat)
    A.low = dawn * (1 - w.mist) * 0.0075 * (1 - 0.8 * smooth(w.wind.length(), 3, 8)) * (1 - w.rain) + w.mist * w.mist * 0.009 + w.storm * 0.002
    H[15] = A.low
    H[19] = A.lowFall = mix(5.5, 9, w.mist)
    H[20] = A.uFogHeight.value; H[21] = A.share
    if (this.renderer.nv?.effects && !this.renderer.nv.effects.has('haze')) H[7] = H[15] = 0
    AIR_LIGHT.set(H)
    if (!this.renderer.nv || this.renderer.nv.post) return
    // straight to the screen: colours as they come out of the tone mapping
    const n = this.renderer.nv.grade?.now, e = this.renderer.toneMappingExposure * (n ? n.exposure : 1)
    for (const i of [4, 8, 12, 16]) toScreen(H, i, e, n ? n.contrast : 1, n ? n.saturation + n.vibrance * 0.4 - 0.1 : 1)
  }

  _table() {
    const D = this._drawn, w = this.wx, y = this.sunPos.y, T = this.tune
    if (Math.abs(D[0] - y) < 2e-4 && Math.abs(D[1] - T.a.w) < 0.004 && Math.abs(D[2] - T.greyLow.g) < 0.002 && Math.abs(D[3] - T.nightLow.b) < 4e-4 && Math.abs(D[4] - w.storm) < 0.01) return
    D[0] = y; D[1] = T.a.w; D[2] = T.greyLow.g; D[3] = T.nightLow.b; D[4] = w.storm
    this.table.draw(y)
  }

  // cloud in the direction of the light: the pattern of the shader, read from the same picture
  _cover() {
    const d = this.byDay ? this.sunPos : this.moonPos, w = this.wx, B = this.noise.image.data, N = this.noise.image.width
    if (d.y < 0.02) return 0
    const x = d.x / (d.y + 0.16) * 2.2, z = d.z / (d.y + 0.16) * 2.2
    const at = (u, v, c) => { u = (u - Math.floor(u)) * N; v = (v - Math.floor(v)) * N; return B[(((v | 0) % N) * N + ((u | 0) % N)) * 4 + c] / 255 }
    const n = at(x * 0.045 + this.drift.x, z * 0.045 + this.drift.y, 0) * 0.62 + at(x * 0.12 + this.drift.x * 1.7 + 0.31, z * 0.12 + this.drift.y * 1.7 + 0.31, 1) * 0.28 + 0.05
    const th = 1 - w.cloud * 1.06
    return smooth(n, th, th + mix(0.3, 0.16, w.dark)) * smooth(d.y, 0.004, 0.13)
  }

  update(dt, focus) {
    this.hour = (this.hour + dt * this.rate) % 24
    this.time = (this.time + dt) % 7200
    this.drift.x = (this.drift.x - this.wx.wind.x * dt * 0.00022) % 10
    this.drift.y = (this.drift.y - this.wx.wind.y * dt * 0.00022) % 10
    if (this._again) { this._again = false; this._restore() }
    this.veil += (this._cover() - this.veil) * Math.min(1, dt * 0.5)
    this.apply()
    this.dome.position.copy(focus)
    this.shade?.update(focus, this.sunDir)
    this.sun.target.position.copy(focus)
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 300)
    this.fogLayer?.update(dt); this.shafts?.update(dt); this.looks?.update(dt)
    if (this.indoor) this._inside(focus)
    else {
      this._table()
      const gloom = this.wx.dark + this.wx.mist + this.wx.storm, off = Math.abs(((this.hour - this._envHour + 36) % 24) - 12)
      if (off > 0.3 || Math.abs(gloom - this._envDark) > 0.4) { if (this.wx.flash < 0.02) this.env.now() } else this.env.update(dt, this.wx.flash > 0.02)
      if (this.wx.flash < 0.02) { this._envHour = this.hour; this._envDark = gloom }
    }
  }

  // Inside a building the hour and the weather no longer light people: the interiors system fills in what the room
  // gives them. The sun becomes a soft lamp from above with a small, sharp shadow. null: outside again.
  // { hemi, ground, sun: Color, hemiI, sunI, env, exposure, frame() }
  setIndoor(o) {
    this.shade?.indoor(o)
    this.dome.visible = !o
    this.indoor = o
    this.scene.environmentIntensity = o ? o.env : this.envLevel
  }

  _inside(focus) {
    const o = this.indoor, f = this.scene.fog
    o.frame()
    this.hemi.color.copy(o.hemi); this.hemi.groundColor.copy(o.ground); this.hemi.intensity = o.hemiI
    this.sun.color.copy(o.sun); this.sun.intensity = o.sunI
    this.scene.environmentIntensity = o.env
    this.renderer.toneMappingExposure = o.exposure
    f.near = 400; f.far = 900
    AIR[7] = AIR[15] = this.atmo.uHeat.value = 0 // no haze in a room
    this.shade?.update(focus, ROOM)
    this.sun.target.position.copy(focus)
    this.sun.position.copy(focus).addScaledVector(ROOM, 90)
  }

  get clock() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60)
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
}
