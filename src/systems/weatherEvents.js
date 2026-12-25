// Things that happen because of the weather: flooded streets, a palm across the road, lightning that hits something, a
// heat wave, a morning in the fog, the evening of a hurricane. The host decides, everybody plays the same data.
// game.weatherEvents: start(kind, at?) -> id or null, stop(kind), active(kind), list, kinds, darkAt(x, z), depthAt(pos)
// game.weather.heat: 0..1. Event: weatherEvent { id, kind, phase, at }. Flag: ?event=flood
import { fetchAsset } from '../core/assets.js'
import { t } from '../ui/i18n.js'
import './weatherEvents/strings.js'
import { Pace, R, flat } from './weatherEvents/base.js'
import { Stalls } from './weatherEvents/stalls.js'
import { Flood } from './weatherEvents/flood.js'
import { Palm } from './weatherEvents/palm.js'
import { Blackout, Strike, darkAt } from './weatherEvents/bolt.js'
import { Heat, Hurricane, Mist } from './weatherEvents/days.js'

const KINDS = { flood: Flood, palm: Palm, strike: Strike, blackout: Blackout, heat: Heat, fog: Mist, hurricane: Hurricane }
const WIDE = new Set(['heat', 'fog', 'hurricane'])   // felt everywhere

export default class WeatherEvents {
  static id = 'weatherEvents'
  static order = 64

  constructor(game) {
    this.game = game
    game.weatherEvents = this
    this.kinds = Object.keys(KINDS)
    this.list = []; this.later = []
    this.pace = new Pace(game); this.stalls = new Stalls(this)
    this.on = false; this.seq = 0; this.data = null
    this.darkAt = darkAt
    this.offs = []
  }

  async init() {
    const g = this.game
    this.data = await fetchAsset(g.world.baseUrl + 'boards.json?v=' + (g.manifest?.v || ''), { as: 'json' })
  }

  start(kind, at) { return typeof kind === 'string' ? this.play(kind, at, at || undefined) : this._start() }
  _start() {
    this.stop()
    const g = this.game, q = new URLSearchParams(location.search).get('event')
    this.on = true
    g.weather.heat = 0
    this.soak = 0; this.blow = 0; this.t = 3; this.next = { palm: 0, bolt: 0 }; this.fogDay = 0
    this.flag = KINDS[q] ? q : null
  }
  stop(kind) {
    if (typeof kind === 'string') { for (const e of [...this.list]) if (e.kind === kind && this.game.isHost) this._end(e); return }
    if (!this.on) return
    this.on = false
    for (const e of [...this.list]) this._drop(e)
    this.pace.rules.clear(); this.pace.free(); this.stalls.clear()
    this.later.length = 0
    this.game.weather.heat = 0
  }

  // story: before a scene starts, water, fallen palms and a power cut leave the set; the sky stays as it is
  calm(at, r = 90) { if (this.game.isHost) for (const e of [...this.list]) if (e.at && flat(e.at, at) < r + (e.kind === 'blackout' ? 200 : 0)) this._end(e) }
  active(kind) { return this.list.some((e) => e.kind === kind) }
  depthAt(p) { let d = 0; for (const e of this.list) if (e.kind === 'flood') d = Math.max(d, e.depth(p)); return d }

  // ---- host ----
  play(kind, near = null, opts) {
    const g = this.game, K = KINDS[kind]
    if (!K || !this.on || !g.isHost || (WIDE.has(kind) && this.active(kind))) return null
    const l = g.playerList().filter((p) => p.alive && p.pos.y < 500), p = l[Math.floor(R() * l.length)]
    if (!near && !p) return null
    const data = K.plan(this, near || p.pos, !!near, opts)
    if (!data) return null
    const m = { i: 'wx' + ++this.seq, k: kind, d: data, t: 0, p: 'start' }
    g.sysSend('weatherEvents', { s: m })
    this._begin(m)
    return m.i
  }
  turn(e, phase) { this.game.sysSend('weatherEvents', { p: [e.id, phase] }); this._turn(e, phase) }
  _end(e) { this.game.sysSend('weatherEvents', { e: e.id }); this._drop(e, true) }

  // quiet hours for the story and the missions with a plan of their own
  get _busy() { const g = this.game; return !!g.story?.run || !!g.mission?.def?.stages?.length || !!g.mission?.def?.lts }

  _decide() {
    const g = this.game, W = g.weather, h = g.sky.hour, S = g.seasons
    if (this.flag) { const k = this.flag; if (this.play(k, k === 'flood' || k === 'palm' ? g.player.pos : null)) this.flag = null }
    if (this._busy) return
    // the calendar brings two of them
    for (const k of ['heat', 'hurricane']) {
      const e = this.list.find((q) => q.kind === k)
      if (S?.is(k)) { if (!e) this.play(k, null, { cal: true }) } else if (e?.data.cal) e.over = true
    }
    // long rain fills the low streets, long wind brings a tree down
    this.soak = Math.max(0, this.soak + (W.rain > 0.45 ? W.rain : -0.35))
    this.blow = W.now.wind > 11 ? this.blow + 1 : Math.max(0, this.blow - 0.2)
    const floods = this.list.filter((e) => e.kind === 'flood').length
    if (this.soak > 70 && floods < 3 && R() < 0.12) this.play('flood')
    if (this.blow > 50 && !this.active('palm') && g.time > this.next.palm && R() < 0.05) { if (this.play('palm')) this.next.palm = g.time + 260 }
    if (W.now.storm > 0.8 && g.time > this.next.bolt && R() < 0.03) { const k = g.sky.night > 0.35 && R() < 0.55 && !this.active('blackout') ? 'blackout' : 'strike'; if (this.play(k)) this.next.bolt = g.time + 110 }
    // one morning in five starts in the fog
    const day = S?.day || 1
    if (h > 4.6 && h < 5.4 && this.fogDay !== day) { this.fogDay = day; if (!W.locked && !S?.active.length && R() < 0.2) this.play('fog') }
  }

  // ---- everybody ----
  _begin({ i, k, d, t: age, p }) {
    const K = KINDS[k]
    if (!K || this.list.some((e) => e.id === i)) return
    const e = new K(this, i, k, d, age, p)
    try { e.show() } catch (err) { console.warn('[weatherEvents]', k, err); e.over = true }
    this.list.push(e)
    if (age < 5) this._say(e, k)
    this._emit(e)
  }
  _turn(e, phase) { e.phase = phase; e.pt = 0; e.turned(); this._emit(e); const k = { fall: 'floodEnd', done: 'palmEnd', back: 'blackoutEnd' }[phase]; if (k) this._say(e, k) }
  _drop(e, tell = false) {
    const i = this.list.indexOf(e)
    if (i >= 0) this.list.splice(i, 1)
    try { e.end() } catch (err) { console.warn('[weatherEvents]', e.kind, err) }
    e.phase = 'end'; this._emit(e)
    if (tell && WIDE.has(e.kind) && e.kind !== 'heat') this._say(e, e.kind + 'End')
  }
  _emit(e) { this.game.events.emit('weatherEvent', { id: e.id, kind: e.kind, phase: e.phase, at: e.at }) }

  // in a car it is on the radio, on foot it is a message
  _say(e, key) {
    const g = this.game, me = g.player
    if (!me || (e.at && !(flat(me.pos, e.at) < 420))) return
    const zone = e.at ? g.nav.zoneAt(e.at.x, e.at.z) : '', text = t('wev.' + key, { zone: zone || 'Neon City' }), from = t('wev.station')
    if (me.vehicle && !g.story?.cinema.active) g.ui.hud.subtitle(from, text, 6); else g.ui.phone.message({ from, text })
  }

  update(dt) {
    if (!this.on) return
    const g = this.game
    if (g.isHost && (this.t -= dt) <= 0) { this.t = 1; if (g.state === 'playing') this._decide(); this._tidy() }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]
      e.t += dt; e.pt += dt
      try { if (g.isHost && !e.over) e.host(dt); e.frame(dt) } catch (err) { if (!e.bad) console.warn('[weatherEvents]', e.kind, err); e.bad = true; e.over = true }
      if (e.over && g.isHost) this._end(e)
    }
    this.pace.update(dt)
    this.stalls.update(dt)
  }

  // vans whose crew has gone leave when nobody is there to see it
  _tidy() {
    const g = this.game
    for (let i = this.later.length - 1; i >= 0; i--) {
      const v = this.later[i]
      if (!g.vehicles.byId.has(v.id) || v.ai || v.occupants.some(Boolean)) { this.later.splice(i, 1); continue }
      if (g.playerList().some((p) => flat(p.pos, v.pos) < 130)) continue
      g.net?.sendVehicleRemove(v); g.vehicles.remove(v); this.later.splice(i, 1)
    }
  }

  // ---- net ----
  onNet(from, m) {
    if (this.game.isHost || !this.on) return
    if (m.s) this._begin(m.s)
    if (m.p) { const e = this.list.find((q) => q.id === m.p[0]); if (e) this._turn(e, m.p[1]) }
    if (m.e) { const e = this.list.find((q) => q.id === m.e); if (e) this._drop(e, true) }
    if (m.st) { const v = this.game.vehicles.byId.get(m.st[0]); if (v) this.stalls.steam(v, m.st[1], m.st[2]) }
  }
  snapshot() { return this.list.map((e) => ({ i: e.id, k: e.kind, d: e.data, t: +e.t.toFixed(1), p: e.phase, pt: +e.pt.toFixed(1) })) }
  restore(l) { if (this.on && Array.isArray(l)) for (const m of l) { this._begin(m); const e = this.list.find((q) => q.id === m.i); if (e) e.pt = m.pt || 0 } }
}
