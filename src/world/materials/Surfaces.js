// Runs what makes the city's surfaces answer light: which shader the city uses, the maps it needs, how wet it is.
// game.surfaces.wet is 0 (dry) to 1; game.mirror.texture and .matrix hold the reflected city on high.
import * as THREE from 'three'
import { WORLD_FX, SURFACE, makeWorldMaterial } from '../World.js'
import { CARS, setCarLevel } from './cars.js'
import { Mirror } from './Mirror.js'
import { Bulbs } from './Bulbs.js'
import { PARTS } from './city.js'
import { bakeDetail, bakeGlow, bakeTown, SkyPicture } from './index.js'

// The parts of 'surface', each an effect 'surface.<name>' that can be switched alone. [lowest level it runs on (1 medium,
// 2 high), ms on medium, Intel UHD, the dearest scene]. To take one out of medium write 2 instead of 1; nothing else has to change.
const SPLIT = {
  grain: [1, 0.2],    // small relief close by
  wear: [1, 0.1],     // stains, streaks of dirt on walls
  repeat: [1, 0.1],   // the second, turned copy that hides the tiling
  glint: [1, 0.3],    // highlight of the sun
  reflect: [1, 0.2],  // sky and houses in glass, wet ground and polished stone
  streaks: [1, 0.9],  // lamps on wet streets
  ripples: [1, 0.3],  // rings of rain in puddles
  rooms: [1, 0.1],    // rooms behind lit windows
  leaves: [1, 0.7],   // light through leaves, their tones and shine
  sea: [1, 0],      // the richer water
}

const NONE = {}
for (const k of ['uNvDetail', 'uNvNeon', 'uNvTown', 'uNvSky']) NONE[k] = WORLD_FX[k].value

export class Surfaces {
  constructor(game) {
    this.game = game
    this.top = 0             // what the quality allows: 0 plain, 1 medium, 2 high
    this.wet = 0
    this.mirror = new Mirror(game)
    this.bulbs = new Bulbs(game)
    this._t = 0
    WORLD_FX.uNvNoise.value = game.sky.noise
    const E = game.renderer.effects
    E.add('surface', { level: 1, cost: 1.8, change: (on) => { this.on = on; this._level(on ? this.top : 0) } })
    // the governor leaves them alone: each change builds shaders
    for (const [n, [level, cost]] of Object.entries(SPLIT)) E.add('surface.' + n, { level, cost, keep: true, change: (on) => this._part(n, on) })
    E.add('carpaint', { level: 1, cost: 0.1, keep: true, change: (on) => { this.cars = on; setCarLevel(on && this.top ? 1 : 0) } })
    E.add('ssr', { level: 2, cost: 0.5, post: true })
    this.fit()
    game.events.on('quality', () => this.fit())
    game.renderer.three.domElement.addEventListener('webglcontextrestored', () => { this._free(); this.fit() })
  }

  get level() { return SURFACE.level }

  // to the quality of the moment
  fit() {
    this.top = this.game.quality.surface | 0
    if (this.top && !this.sky) {
      this._detail()
      this.sky = new SkyPicture()
      WORLD_FX.uNvSky.value = this.sky.texture
      this._env = null
      this._glow()
    } else if (!this.top) this._free()
    setCarLevel(this.cars && this.top ? 1 : 0)
    this._level(this.on ? this.top : 0)
  }

  async _detail() {
    const n = this._d = (this._d || 0) + 1, t = await bakeDetail(this.game.renderer.three)
    if (n !== this._d || !this.top) return t.dispose()
    this.detail = t
    WORLD_FX.uNvDetail.value = t.texture
  }

  _free() {
    this._d = (this._d || 0) + 1 // what is still being made is not wanted any more
    this.detail?.dispose(); this.sky?.dispose(); this.neon?.dispose(); this.town?.dispose()
    this.detail = this.sky = this.neon = this.town = null
    this.mirror._drop()
    WORLD_FX.uNvLast.value = WORLD_FX.uNvBehind.value = null; WORLD_FX.uNvSsr.value = 0
    for (const k in NONE) WORLD_FX[k].value = NONE[k]
  }

  // the street lamps, from systems/citylights.js: their light and that of the signs in one map
  lights(lamps, kinds) { this.lamps = lamps; this.kinds = kinds; return this._glow() }
  async _glow() {
    if (!this.top || !this.lamps) return
    const n = this._n = (this._n || 0) + 1, t = await bakeGlow(this.game.nav, this.lamps, this.kinds)
    if (n !== this._n || !this.top) return t.dispose()
    this.neon?.dispose()
    WORLD_FX.uNvNeon.value = this.neon = t
  }

  _level(n) {
    if (SURFACE.level === n) return
    SURFACE.level = n
    this._again()
    this._sea()
  }
  _part(name, on) {
    if (name === 'sea') { this.noSea = !on; return this._sea() }
    const bit = 1 << PARTS.indexOf(name), off = on ? SURFACE.off & ~bit : SURFACE.off | bit
    if (off === SURFACE.off) return
    SURFACE.off = off
    if (SURFACE.level) this._again()
  }
  _sea() { this.game.water.setLevel(this.noSea ? 0 : SURFACE.level) }
  _again() { for (const s of this.game.world?.strips || []) s.material.needsUpdate = true }

  // every version of the city's shader, so that neither rain nor nightfall nor the governor stops the picture
  warm() {
    const proto = this.game.world.batches.sheets.find((s) => s)?.mesh
    if (!this.top || !proto) return []
    this._spare ??= [{ level: 0 }, ...[0, 1, 2, 3].map((i) => ({ level: this.top, night: !!(i & 1), wet: !!(i & 2), off: SURFACE.off }))].flatMap((as) => [false, true].map((cutout) => makeWorldMaterial(WORLD_FX.uNvDetail.value, cutout, as)))
    return this._spare.map((m) => new proto.constructor(new THREE.BufferGeometry(), m))
  }

  update(dt) {
    const g = this.game, w = g.sky.wx, R = g.renderer
    this.wet = w.wet
    CARS.wet.value = g.sky.indoor ? 0 : w.wet
    if (!this.top) return
    const night = g.sky.lights > 0.001, wet = w.wet > 0.004
    if (night !== SURFACE.night || wet !== SURFACE.wet) { SURFACE.night = night; SURFACE.wet = wet; if (SURFACE.level) this._again() }
    if (g.nav?.h && !this.town) WORLD_FX.uNvTown.value = this.town = bakeTown(g.nav)
    const gust = WORLD_FX.uNvGust.value
    gust.x = (gust.x + w.wind.x * dt * 1.6) % 1e4; gust.y = (gust.y + w.wind.y * dt * 1.6) % 1e4
    if (!SURFACE.level) return
    this.bulbs.update(dt)
    const env = g.scene.environment
    this._t -= dt
    if (env && (this._t <= 0 || env !== this._env) && !g.sky.indoor) { this._t = 0.4; this._env = env; this.sky.draw(R.three, env) }
    // wet ground reads the picture before this one; the city is not drawn indoors
    const last = SURFACE.level > 1 && R.effects.has('ssr') && !g.sky.indoor && R.post
    WORLD_FX.uNvSsr.value = last ? 1 : 0
    WORLD_FX.uNvLast.value = last ? R.post.last : null; WORLD_FX.uNvBehind.value = last ? R.post.solidDepth : null
    if (last) WORLD_FX.uNvWas.value = R.uniforms.nvWas.value
    this.mirror.update(dt)
  }
}
