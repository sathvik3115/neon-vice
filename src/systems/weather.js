// Weather: the host picks a state now and then and every machine fades towards it. Look and feel live in
// src/world/Sky.js (sky.wx) and the world shader (WORLD_FX); this file decides, blends and calls the
// thunder. The sound of rain and wind follows game.weather.rain and .wind in src/audio/weather.js.
import * as THREE from 'three'
import { buildFields } from './weather/fields.js'
import { Rain } from './weather/Rain.js'

// cloud cover, closed grey sky, thunder-dark, mist, share of the view distance, rain, wind in m/s
const STATES = {
  clear: { cloud: 0.26, dark: 0, storm: 0, mist: 0, vis: 1, rain: 0, wind: 2.4 },
  cloudy: { cloud: 0.62, dark: 0.12, storm: 0, mist: 0, vis: 1, rain: 0, wind: 4 },
  overcast: { cloud: 1, dark: 0.8, storm: 0.08, mist: 0.02, vis: 0.9, rain: 0, wind: 5.5 },
  rain: { cloud: 1, dark: 0.95, storm: 0.28, mist: 0.12, vis: 0.68, rain: 0.6, wind: 7.5 },
  storm: { cloud: 1, dark: 1, storm: 1, mist: 0.1, vis: 0.58, rain: 1, wind: 15 },
  hurricane: { cloud: 1, dark: 1, storm: 1, mist: 0.22, vis: 0.5, rain: 1, wind: 26 },   // only on the calendar's order
  fog: { cloud: 0.7, dark: 0.45, storm: 0, mist: 1, vis: 0.24, rain: 0, wind: 0.8 },
}
const KEYS = Object.keys(STATES.clear)
const ALIAS = { thunderstorm: 'storm', thunder: 'storm', rainy: 'rain', foggy: 'fog', sunny: 'clear' }
// what tends to follow what: sunny spells, short hard showers in the afternoon
const NEXT = {
  clear: { clear: 4, cloudy: 5, fog: 0.4 },
  cloudy: { clear: 6, overcast: 3, rain: 0.8 },
  overcast: { cloudy: 4, rain: 3, storm: 1, fog: 0.5 },
  rain: { cloudy: 4, overcast: 2, storm: 1.6, clear: 1 },
  storm: { rain: 4, cloudy: 2, overcast: 2 },
  hurricane: { rain: 1 },
  fog: { clear: 4, cloudy: 3, overcast: 1 },
}
const LASTS = { clear: [240, 480], cloudy: [150, 330], overcast: [100, 200], rain: [110, 220], storm: [100, 190], hurricane: [100, 200], fog: [120, 220] }

export default class Weather {
  static id = 'weather'
  static order = 10

  constructor(game) {
    this.game = game
    game.weather = this
    this._state = 'clear'
    this.rain = 0
    this.wetness = 0
    this.wind = new THREE.Vector3(2, 0, 1) // m/s, gusts included
    this.visibility = 500 // metres until the fog closes
    this.covered = false // a roof over the camera
    this.locked = false
    this.heat = 0 // 0..1 on the days of a heat wave (weatherEvents.js)
    this.now = { ...STATES.clear }
    this._from = { ...STATES.clear }
    this._t = 1
    this._len = 1
    this._ang = 0.5
    this._left = 300
    this._bolts = []
    this._up = new THREE.Vector3(0, 1, 0)
    this._hit = {}
  }

  async init() { buildFields(this.game.nav, this.game.water, this.game.sky, this.game.renderer.three.domElement) }

  // a hurricane is a storm to everybody who asks
  get state() { return this._state === 'hurricane' ? 'storm' : this._state }
  get raining() { return this.rain > 0.15 }

  start() {
    this.fx = new Rain(this.game.scene, this.game.quality)
    const sky = this.game.sky, fit = () => { if (sky.quality !== this.game.quality) sky.setQuality(this.game.quality) }
    fit() // picked in the menu
    this._off = this.game.events.on('quality', fit)
    this.time = 0
    this._left = 200 + Math.random() * 200
    this._gap = 4
    this._coverT = 0
    this._flash = 0
    this._bolts.length = 0
    this.locked = false
    if (this.game.isHost) {
      this._ang = Math.random() * Math.PI * 2
      const want = new URLSearchParams(location.search).get('weather')
      if (want) { this._apply(ALIAS[want] || want, 0); this.locked = true } else this._apply(Math.random() < 0.62 ? 'clear' : 'cloudy', 0)
      this._send()
    } else this._apply('clear', 0)
  }

  stop() {
    this.fx?.dispose()
    this.fx = null
    this._off?.(); this._off = null
    this._apply('clear', 0)
    this.wetness = 0
    this._flash = 0
    this._push(0)
  }

  // For missions and tests. seconds: length of the cross-fade; hold: keep it until release() or the next set().
  // Only the host decides; a call on a guest is ignored.
  set(name, { seconds = 0, hold = true } = {}) {
    name = ALIAS[name] || name
    if (!STATES[name] || !this.game.isHost) return false
    this._apply(name, seconds)
    this.locked = hold
    this._left = this._span(name)
    this._send()
    return true
  }

  // hand the sky back to chance
  release() { this.locked = false }

  _span(name) { const [a, b] = LASTS[name]; return a + Math.random() * (b - a) }

  _apply(name, seconds) {
    if (!STATES[name]) name = 'clear'
    const from = this._state
    Object.assign(this._from, this.now)
    this._state = name
    this._len = Math.max(0.001, seconds)
    this._t = seconds > 0 ? 0 : 1
    if (seconds <= 0) { Object.assign(this.now, STATES[name]); this.wetness = this.now.rain > 0 ? Math.min(1, 0.45 + this.now.rain) : 0 }
    if (from !== name) this.game.events.emit('weatherChanged', { state: this.state, from, seconds })
  }

  // cur: the blend as it stands, so a late joiner starts from the same sky
  _pack() { return { s: this._state, l: this._len, t: this._t, f: KEYS.map(k => +this._from[k].toFixed(3)), w: +this.wetness.toFixed(2), a: +this._ang.toFixed(2) } }

  _unpack(m) {
    const from = this._state
    this._state = STATES[m.s] ? m.s : 'clear'
    this._len = m.l; this._t = m.t; this._ang = m.a
    KEYS.forEach((k, i) => { this._from[k] = m.f[i] })
    this.wetness = m.w
    if (from !== this._state) this.game.events.emit('weatherChanged', { state: this.state, from, seconds: m.l * (1 - m.t) })
  }

  _send() { this.game.sysSend('weather', this._pack()) }
  snapshot() { return this._pack() }
  restore(d) { this._unpack(d) }

  onNet(from, m) {
    if (this.game.isHost) return
    if (m.b) this._bolt(m.b)
    else this._unpack(m)
  }

  update(dt) {
    const g = this.game, now = this.now, to = STATES[this._state]
    this.time += dt
    if (g.isHost) this._decide(dt)
    if (this._t < 1) {
      this._t = Math.min(1, this._t + dt / this._len)
      // clouds close in first, then it gets dark, and only then does it rain; the other way round when it clears
      const t = this._t, wetter = to.rain > this._from.rain, ease = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x) }
      for (const k of KEYS) {
        const p = k === 'rain' ? (wetter ? ease(t * 1.8 - 0.8) : ease(t * 2)) : k === 'cloud' ? (wetter ? ease(t * 1.6) : ease(t * 1.4 - 0.4)) : ease(t * 1.15)
        now[k] = this._from[k] + (to[k] - this._from[k]) * p
      }
    } else if (now.cloud !== to.cloud || now.rain !== to.rain) Object.assign(now, to)

    this.rain = now.rain
    // streets fill in half a minute of hard rain and take a couple of minutes to dry, faster in the sun
    if (this.rain > 0.03) this.wetness = Math.min(1, this.wetness + dt * this.rain / 28)
    else this.wetness = Math.max(0, this.wetness - dt / (100 + 90 * now.dark + 40 * g.sky.night))

    const t = this.time
    const gust = now.wind * (1 + 0.28 * Math.sin(t * 0.43) + 0.2 * Math.sin(t * 1.13 + 2) + 0.18 * THREE.MathUtils.smoothstep(now.storm, 0.3, 0.7) * Math.sin(t * 2.9))
    const ang = this._ang + 0.25 * Math.sin(t * 0.07)
    this.wind.set(Math.cos(ang) * gust, 0, Math.sin(ang) * gust)

    this._lightning(dt)
    this._push(dt)
    this.fx?.update(dt, g.interiors?.current ? 0 : this.rain, g.sky.wx.wind, g.sky, g.camera, g.renderer.height)

    this._coverT -= dt
    if (this._coverT <= 0) {
      this._coverT = 0.35
      this.covered = !!g.world.raycast(g.camera.position, this._up, 40, this._hit)
    }
  }

  _decide(dt) {
    if (this.locked) return
    this._left -= dt
    if (this._left > 0) return
    const odds = NEXT[this._state], h = this.game.sky.hour
    let sum = 0, pick = 'clear'
    // fog belongs to the small hours, thunder to the late afternoon and evening
    const weight = (k) => odds[k] * (k === 'fog' ? (h > 2 && h < 9 ? 5 : 0.3) : k === 'storm' ? (h > 14 && h < 23 ? 1.6 : 0.7) : 1)
    for (const k in odds) sum += weight(k)
    let r = Math.random() * sum
    for (const k in odds) { r -= weight(k); if (r <= 0) { pick = k; break } }
    this._left = this._span(pick)
    this._apply(pick, 60 + Math.random() * 45)
    this._send()
  }

  // the host places the bolts, so everyone counts the same seconds until the thunder, each from their own spot
  _lightning(dt) {
    const g = this.game
    if (g.isHost && this.now.storm > 0.7) {
      this._gap -= dt
      if (this._gap <= 0) {
        this._gap = 4 + Math.random() * 11
        const a = Math.random() * Math.PI * 2, d = 160 + Math.random() * 800, p = g._focus
        const b = [Math.round(p.x + Math.cos(a) * d), Math.round(p.z + Math.sin(a) * d), +Math.random().toFixed(4)]
        g.sysSend('weather', { b })
        this._bolt(b)
      }
    }
    for (let i = this._bolts.length - 1; i >= 0; i--) {
      const b = this._bolts[i]
      b.age += dt
      if (!b.heard && b.age > b.delay) {
        b.heard = true
        g.audio?.play('thunder', { pos: b.pos, volume: THREE.MathUtils.clamp(1.15 - b.dist / 1100, 0.25, 1) })
        if (b.dist < 260) g.cam.shake = Math.max(g.cam.shake, 0.12 * (1 - b.dist / 260))
      }
      if (b.heard) this._bolts.splice(i, 1)
    }
    // two or three quick strokes, then an afterglow
    this._age = (this._age ?? 9) + dt
    const a = this._age
    this._flash = a < 0.9 ? (Math.exp(-a * 16) + 0.75 * Math.exp(-Math.abs(a - 0.16) * 24) + 0.5 * Math.exp(-Math.abs(a - 0.31) * 18)) * this._power : 0
    this.fx?.flash(a < 0.42 && this._show ? this._flash : 0)
  }

  _bolt([x, z, seed]) {
    const cam = this.game.camera.position, dist = Math.hypot(x - cam.x, z - cam.z)
    this._bolts.push({ age: 0, dist, delay: dist / 343, heard: false, pos: new THREE.Vector3(x, 60, z) })
    this._age = 0
    this._power = THREE.MathUtils.clamp(1.25 - dist / 1100, 0.35, 1)
    // some only light the clouds from inside
    this._show = seed > 0.35
    this.game.sky.wx.bolt.set(x - cam.x, 220, z - cam.z).normalize()
    if (this.fx) { this.fx.eye = cam; this.fx.strike(x, 330, z, seed) }
    this.game.events.emit('lightning', { x, z, distance: dist })
  }

  _push(dt) {
    const w = this.game.sky.wx, n = this.now
    w.cloud = n.cloud; w.dark = n.dark; w.storm = n.storm; w.mist = n.mist; w.vis = n.vis
    w.rain = this.rain; w.wet = this.wetness; w.flash = this._flash || 0; w.heat = this.heat
    // the wind the eye sees is a little slower than the gusts
    const k = dt ? Math.min(1, dt * 0.9) : 1
    w.wind.x += (this.wind.x - w.wind.x) * k
    w.wind.y += (this.wind.z - w.wind.y) * k
    this.visibility = this.game.sky.fogFar * n.vis
  }

}
