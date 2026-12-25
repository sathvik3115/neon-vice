// The city's calendar. It follows the day counter of the economy: some days have a carnival, a marathon, lights in the
// palms, fireworks, and afterwards the city looks the way it did. The host's day counts; everybody decorates alone.
// game.seasons: day, active (ids), adverts (ids for the boards), is(id), crowd(id, factor), setDay(n), next(n)
// Event: season { id, on }. Flag: ?day=24. Parts live in seasons/.
import { t } from '../ui/i18n.js'
import './seasons/strings.js'
import { CALENDAR, YEAR, active, adverts, ahead } from './seasons/calendar.js'
import { Decor, HAS } from './seasons/decor.js'
import { Fireworks } from './seasons/fireworks.js'
import { Troupe } from './seasons/troupe.js'
import { closeLanes, od, openLanes, sweep, withTurns } from './seasons/street.js'

const R = Math.random, pick = (l) => l[Math.floor(R() * l.length)]
const within = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b)
const OCEAN = [375, 376, 377, 378]              // the lanes of Ocean Drive between the two crossings
const BEACH = { x0: 640, x1: 800, z0: 690, z1: 1300 }
const hhmm = (h) => String(Math.floor(h) % 24).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0')

export default class Seasons {
  static id = 'seasons'
  static order = 62

  constructor(game) {
    this.game = game
    game.seasons = this
    this.on = false; this.told = 0; this.active = []; this.adverts = []
    this.factors = new Map()
    game.save?.register('seasons', { get: () => ({ v: 1, told: this.told }), set: (d) => { this.told = Number.isInteger(d?.told) ? d.told : 0 } })
  }

  start() {
    this.stop()
    const g = this.game, q = new URLSearchParams(location.search)
    this.on = true
    this.remote = null; this.t = 0; this.toldT = 4; this.day_ = 0
    this.decor = new Map(); this.troupes = new Map(); this.base = g.pedDensity; this.gift = 0
    this.flag = q.has('day') ? +q.get('day') : 0
    this.appOff = g.phoneApps?.add({ id: 'calendar', icon: 'calendar', label: () => t('season.app'), open: () => this._page() })
  }

  stop() {
    if (!this.on) return
    this.on = false
    const g = this.game
    for (const id of [...this.active]) this._leave(id)
    for (const d of this.decor.values()) d.dispose()
    for (const T of this.troupes.values()) T.leave(false)
    this.show?.dispose(); this.show = null
    this.decor.clear(); this.troupes.clear(); this.factors.clear()
    this.active = []; this.adverts = []
    if (Number.isFinite(this.base)) g.pedDensity = this.base
    this.appOff?.(); this.appOff = null
  }

  get day() { const g = this.game; return g.isHost ? g.economy?.day || 1 : this.remote || 1 }
  setDay(n) { if (this.game.isHost && this.game.economy && n >= 1) { this.game.economy.day = Math.floor(n); this.t = 0 } }
  is(id) { return this.active.includes(id) }
  next(n = 6) { return ahead(this.day, this.game.sky.hour, n) }
  // more or fewer people in the streets; several reasons can count at once, 1 or null takes yours away
  crowd(id, factor) { if (!Number.isFinite(factor) || factor === 1) this.factors.delete(id); else this.factors.set(id, factor) }

  // ---- the hour changes something ----
  _look() {
    const g = this.game, h = g.sky.hour, day = this.day, now = active(day, h).map((e) => e.id), ads = adverts(day, h)
    if (g.isHost && day !== this.day_) g.sysSend('seasons', { d: day })
    this.day_ = day
    for (const id of this.active) if (!now.includes(id)) this._leave(id)
    for (const id of now) if (!this.active.includes(id)) this._enter(id)
    this.active = now
    if (ads.join() !== this.adverts.join()) { this.adverts = ads; g.adverts?._plan?.() }
    // one message in the morning, about what the day brings
    if (h > 6 && this.told !== day && g.state === 'playing' && this.toldT <= 0) {
      this.told = day
      const today = CALENDAR.filter((e) => (day - 1) % YEAR + 1 === e.days[0])
      today.forEach((e) => g.ui.phone.message({ from: t('season.from'), text: t('season.d.' + e.id) }))
    }
  }

  _enter(id) {
    const g = this.game
    if (id === 'marathon') { this.lanes = withTurns(g, OCEAN); closeLanes(g, this.lanes, 'marathon') }
    const roles = ROLES[id], e = CALENDAR.find((c) => c.id === id)
    if (id === 'fireworks' || id === 'newyear') this.show ??= new Fireworks(g, [{ x: -60, y: 2, z: 640 }, { x: -60, y: 2, z: 640 }, { x: 1010, y: 1, z: 930 }])
    if (roles) this.troupes.set(id, null)
    if (e.spot && roles) this.spots = null
    if (id === 'carnival' || id === 'festival') this.music = id
    g.events.emit('season', { id, on: true })
  }
  _leave(id) {
    const g = this.game
    if (id === 'marathon' && this.lanes) { openLanes(g, this.lanes, 'marathon'); this.lanes = null }
    this.troupes.get(id)?.leave(this.on); this.troupes.delete(id)
    this._sound(id, false)
    this.crowd(id, 1)
    g.events.emit('season', { id, on: false })
  }

  // music and voices of a street party: the soundscape already has a bed for it
  _sound(id, on) {
    if (on === (this.playing === id)) return
    if (!on && this.playing !== id) return
    this.playing = on ? id : null
    const p = od(925, 34), g = this.game
    g.events.emit('worldEvent', { id: 'season-' + id, kind: 'parade', at: { x: p.x, y: 5, z: p.z }, phase: on ? 'start' : 'end', by: null })
  }

  // decorations appear and go one theme per look, and only in a frame with time to spare
  _dress() {
    const g = this.game
    const want = new Set(this.active.filter(HAS))
    if (this.active.includes('newyear')) want.add('fireworks')
    for (const [id, d] of this.decor) if (!want.has(id)) { d.dispose(); this.decor.delete(id); return }
    if (!g.nav || (g.citylights && !g.citylights.lamps.length && this.t0++ < 20) || (want.has('holiday') && !g.adverts?.data && this.t0++ < 40)) return
    for (const id of want) if (!this.decor.has(id)) { if (!g.room('seasons')) return; this.decor.set(id, new Decor(g, id)); return }
  }
  t0 = 0

  update(dt) {
    if (!this.on) return
    const g = this.game, h = g.sky.hour
    if ((this.t -= dt) <= 0) {
      this.t = 0.5
      if (this.flag) { this.setDay(this.flag); this.flag = 0 }
      if (this.toldT > 0) this.toldT -= 0.5
      this._look(); this._dress()
      for (const d of this.decor.values()) d.see(g.camera.position)
      const me = g.player?.pos, beach = me && me.x > BEACH.x0 && me.x < BEACH.x1 && me.z > BEACH.z0 && me.z < BEACH.z1
      const party = this.is('carnival') && within(h, 10, 4) || this.is('festival') && within(h, 18, 5)
      this.party = !!party
      const id = this.is('carnival') ? 'carnival' : 'festival'
      this._sound(id, !!party && !!me && Math.abs(me.x - 700) < 260 && Math.abs(me.z - 900) < 320)
      for (const k of ['carnival', 'festival']) this.crowd(k, party && k === id && beach ? 1.7 : 1)
      this.crowd('carshow', this.is('carshow') && beach && within(h, 9, 21) ? 1.3 : 1)
      if (g.isHost) { let f = this.base; for (const v of this.factors.values()) f *= v; g.pedDensity = Math.min(2, f) }
      if (this.lanes && g.isHost) sweep(g, this.lanes)
    }
    for (const [id, T] of this.troupes) {
      if (!T) { const d = this.decor.get(id), e = CALENDAR.find((c) => c.id === id); if (d) this.troupes.set(id, new Troupe(g, id, { x: e.spot[0], z: e.spot[1] }, () => ROLES[id](d, g), d.cars)) } else T.update(dt, OPEN[id](h) && !(g.weather?.now?.storm > 0.5))
    }
    if (this.party) this._confetti(dt)
    if (this.show) {
      const y = this.is('newyear'), going = this.is('fireworks') && within(h, 21, 22.8) || y && within(h, 21, 0.5)
      this.show.update(dt, going, within(h, 22.4, 22.8) || within(h, 23.8, 0.5) ? 0.8 : 0)
      if (!going && !this.is('fireworks') && !y) { this.show.dispose(); this.show = null }
    }
  }

  _confetti(dt) {
    const g = this.game, c = g.camera.position
    if (g.story?.cinema.active /* story */ || !(Math.abs(c.x - 690) < 60) || !(Math.abs(c.z - 895) < 125) || g.player.pos.y > 500) return
    this.gift += dt * (g.quality.name === 'low' ? 10 : 26)
    while (this.gift > 1) { this.gift--; const a = R() * 6.28, r = 3 + R() * 16; g.fx.particle(c.x + Math.cos(a) * r, c.y + 3 + R() * 4, c.z + Math.sin(a) * r, (R() - 0.5) * 1.2, -0.7 - R(), (R() - 0.5) * 1.2, 4, 0.1, pick([0xff3d7f, 0xffd23e, 0x2ec4b6, 0x7a5cff, 0x38c8ff]), 1, 0.1) }
  }

  // ---- the calendar on the phone ----
  _page() {
    const g = this.game
    // ui: on the phone's own screen; the wide list stays as the fallback
    if (g.ui.phone.page) return g.ui.phone.page(() => ({
      title: t('season.title') + '  ' + t('season.sub', { n: this.day }),
      rows: this.next(6).map(({ e, day }) => {
        const n = day - this.day, now = this.is(e.id)
        return { icon: e.spot ? 'pin' : 'calendar', head: t('season.n.' + e.id), meta: now ? t('season.now') : n <= 0 ? t('season.today', { h: hhmm(e.from) }) : n === 1 ? t('season.tomorrow') : t('season.indays', { n }), text: t('season.d.' + e.id), now, fn: e.spot ? () => { g.waypoint = { x: e.spot[0], z: e.spot[1] }; g.ui.hud.notify(t('season.route'), 'info') } : null }
      }),
    }))
    g.economy.menu.open(() => ({
      title: t('season.title'), subtitle: t('season.sub', { n: this.day }), cash: null,
      items: this.next(6).map(({ e, day }) => {
        const n = day - this.day, on = this.is(e.id)
        return { icon: 'star', label: t('season.n.' + e.id), detail: (on ? t('season.now') : n <= 0 ? t('season.today', { h: hhmm(e.from) }) : n === 1 ? t('season.tomorrow') : t('season.indays', { n })) + '. ' + t('season.d.' + e.id), fn: () => { if (e.spot) { g.waypoint = { x: e.spot[0], z: e.spot[1] }; g.ui.hud.notify(t('season.route'), 'ok') } } }
      }),
    }), { back: () => g.phoneApps.open() })
  }

  onNet(from, m) { if (!this.game.isHost && Number.isInteger(m?.d)) { this.remote = m.d; this.t = 0 } }
  snapshot() { return { d: this.day } }
  restore(m) { this.onNet(null, m) }
}

// ---- who comes along, and when ----
const OPEN = { carnival: (h) => within(h, 10, 3.5), festival: (h) => within(h, 18, 4.5), holiday: (h) => within(h, 9, 1), carshow: (h) => within(h, 9, 21), marathon: (h) => h >= 6.4 && h < 11 }
const LOOKS = ['tourist', 'dancer', 'clubber', 'local', 'beachgoer', 'shopper']
const keepers = (d) => d.stalls.map((s) => ({ kind: pick(['labourer', 'local', 'shopper']), x: s.x - Math.sin(s.yaw) * 0.15, z: s.z - Math.cos(s.yaw) * 0.15, yaw: s.yaw, acts: () => [[null, 6 + R() * 6], ['wave', 2.5], ['talk', 5], [null, 5], ['point', 2]] }))
const guests = (d) => d.stalls.map((s, i) => ({ kind: pick(LOOKS), x: s.x + Math.sin(s.yaw) * 1.9 + Math.cos(s.yaw) * (i % 2 ? 0.7 : -0.7), z: s.z + Math.cos(s.yaw) * 1.9 - Math.sin(s.yaw) * (i % 2 ? 0.7 : -0.7), yaw: s.yaw + Math.PI, acts: () => [['talk', 5], ['eat', 9 + R() * 6], ['drink', 6], ['watch', 4]] }))
const dancers = (n, z0, z1, d0, d1) => Array.from({ length: n }, () => { const p = od(z0 + R() * (z1 - z0), d0 + R() * (d1 - d0)); return { kind: pick(['dancer', 'clubber', 'tourist']), x: p.x, z: p.z, yaw: p.yaw + Math.PI / 2 + (R() - 0.5), acts: () => [['dance', 14 + R() * 14], ['clap', 4], ['dance', 12], ['handsup', 2]] } })
const ROLES = {
  carnival: (d) => [...keepers(d), ...guests(d).slice(0, 4), ...dancers(9, 915, 935, 22, 29)],
  festival: (d) => [...keepers(d), ...guests(d), ...dancers(13, 912, 938, 21, 29)],
  holiday: (d) => { const c = od(960, 30); return [...keepers(d), ...guests(d), ...Array.from({ length: 5 }, (_, i) => { const a = -1.5 + i * 0.5, x = c.x - Math.cos(a) * 7.4, z = c.z + Math.sin(a) * 7.4; return { kind: pick(LOOKS), x, z, yaw: Math.atan2(c.x - x, c.z - z), acts: () => [['watch', 6], ['photo', 5], ['point', 3], ['clap', 4]] } })] },
  carshow: (d) => d.cars.map((c, i) => { const p = { x: c.x + Math.sin(c.yaw) * 4, z: c.z + Math.cos(c.yaw) * 4 }; return { kind: pick(LOOKS), ...p, yaw: c.yaw + Math.PI, acts: () => [['watch', 7], ['photo', 5], ['point', 3], ['talk', 5], ['watch', 6 + i]] } }),
  marathon: () => [
    ...Array.from({ length: 12 }, (_, i) => runner(i)),
    ...Array.from({ length: 6 }, (_, i) => { const p = od(870 + i * 14, i % 2 ? 11.2 : -11); return { kind: pick(LOOKS), x: p.x, z: p.z, yaw: p.yaw + (i % 2 ? -1.57 : 1.57), acts: () => [['clap', 8], ['handsup', 3], ['wave', 3], ['clap', 9]] } }),
  ],
}
// up the street on one side and back on the other
function runner(i) {
  const side = 1.5 + (i % 4) * 1.3, pace = 3 + (i * 0.37 % 1) * 0.9
  let down = i % 2 === 0, z = 830 + (i * 53) % 150
  const p = od(z, down ? -side : side)
  return {
    kind: 'jogger', x: p.x, z: p.z, yaw: down ? p.yaw : p.yaw + Math.PI,
    run: (n, dt, npcs) => {
      z = n.pos.z
      if (down && z > 1036) down = false; else if (!down && z < 790) down = true
      const q = od(Math.max(765, Math.min(1060, z + (down ? 9 : -9))), down ? -side : side)
      n.emote = null
      npcs.face(n, npcs.approach(n, q.x, q.z, pace, dt), dt, 7)
    },
  }
}
