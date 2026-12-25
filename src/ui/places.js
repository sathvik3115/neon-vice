// Puts on the maps what the newer systems keep to themselves: building sites, closed lanes, stands, weather and the city's
// calendar. Reads their data a few times a second and never changes it. Also shows the weather warnings on the HUD.
import { addStrings, hasKey, t } from './i18n.js'
import { SITES, FIRMS } from '../systems/roadworks/data.js'
import { CALENDAR } from '../systems/seasons/calendar.js'
import { od } from '../systems/seasons/street.js'

const S = {
  'map.kind.mall': ['Shopping mall', 'Winkelcentrum'], 'map.kind.vendor': ['Street stand', 'Straatkraam'], 'map.kind.fireStation': ['Fire station', 'Brandweerkazerne'],
  'map.kind.site': ['Building site', 'Bouwplaats'], 'map.kind.roadworks': ['Road works', 'Wegwerkzaamheden'], 'map.kind.weather': ['Weather trouble', 'Weerhinder'], 'map.kind.event': ['City event', 'Stadsevenement'],
  'map.filter.works': ['Works', 'Werk'], 'map.filter.events': ['Events', 'Evenementen'],
  'map.site': ['{name}, building site', 'Bouwplaats {name}'], 'map.works.lamp': ['Street light repair', 'Reparatie straatlamp'], 'map.works.lane': ['Lane closed', 'Rijstrook dicht'],
  'map.stand': ['Something to buy', 'Iets te koop'],
  'wx.flood': ['Flooded street', 'Straat onder water'], 'wx.palm': ['Fallen palm', 'Omgevallen palm'], 'wx.strike': ['Lightning strike', 'Blikseminslag'], 'wx.blackout': ['Power cut', 'Stroomuitval'],
  'wx.heat': ['Heat wave', 'Hittegolf'], 'wx.fog': ['Thick fog', 'Dichte mist'], 'wx.hurricane': ['Hurricane warning', 'Orkaanwaarschuwing'],
  'wx.d.near': ['{zone}, {n} m away', '{zone}, op {n} m'], 'wx.d.heat': ['Watch your engine', 'Let op je motor'], 'wx.d.fog': ['Keep your distance', 'Houd afstand'], 'wx.d.hurricane': ['Go indoors', 'Ga naar binnen'],
  'wx.over.flood': ['The water is going down', 'Het water zakt'], 'wx.over.palm': ['Road clear again', 'Weg weer vrij'], 'wx.over.blackout': ['Power is back', 'Weer stroom'], 'wx.over.fog': ['The fog is lifting', 'De mist trekt op'], 'wx.over.hurricane': ['The hurricane has passed', 'De orkaan is voorbij'],
}
for (const [lang, i] of [['en', 0], ['nl', 1]]) addStrings(lang, Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v[i]])))

const HEAR = 420          // how far the radio station reaches, the same as in weatherEvents
const SEE = 150           // a stand you could spot yourself
const EVERY = 450
const RADIUS = { flood: 34, palm: 13, strike: 9, blackout: 175 }
const LOOK = { flood: ['#4aa8ff', 0.3], palm: ['#7de07a', 0.35], strike: ['#ff8a4c', 0.4], blackout: ['#3b2f6b', 0.42] }
const OVER = { fall: 'flood', done: 'palm', back: 'blackout' }
const name = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())

// a stretch of the beach street between two heights on the map, from `a` to `b` metres beside its middle line
const strip = (z0, z1, a, b) => {
  const l = []
  for (let z = z0; z < z1; z += 24) l.push(od(z, a))
  l.push(od(z1, a), od(z1, b))
  for (let z = z1 - 24; z > z0; z -= 24) l.push(od(z, b))
  l.push(od(z0, b))
  return l.map(({ x, z }) => ({ x, z }))
}
const GROUND = {
  carnival: () => ({ polygon: strip(796, 984, -13, 44) }), festival: () => ({ polygon: strip(888, 964, 13, 48) }), holiday: () => ({ polygon: strip(930, 990, 13, 48) }),
  carshow: () => ({ polygon: strip(770, 832, 13, 50) }), marathon: () => ({ polygon: strip(765, 1060, -9, 9) }),
  fireworks: () => ({ x: -60, z: 640, r: 70 }), newyear: () => ({ x: -60, z: 640, r: 70 }),
}

export class Places {
  constructor(ui) {
    this.ui = ui
    this.game = null
    this.areas = new Map()
    this.last = -1e9
    this.list = []
  }

  connect(game) {
    if (this.game || !game?.blipSources) return
    this.game = game
    game.blipSources.add((l) => this._blips(l))
    game.events?.on('weatherEvent', (e) => this._warn(e))
    game.events?.on('robbed', (e) => {
      if (!e.place || e.by !== game.player || !(e.amount > 0)) return
      this.ui.hud.banner(t('rob.done', { n: e.amount }), t('rob.after', { name: game.interiors?.byId?.get(e.place)?.name || t('rob.shop') }), 'passed')
    })
  }

  clear() {
    for (const a of this.areas.values()) a.area?.remove()
    this.areas.clear()
    this.list.length = 0
    this.last = -1e9
  }

  _blips(l) {
    const now = performance.now()
    if (now - this.last > EVERY || this.lang !== this.ui.settings.get('lang')) { this.last = now; this.lang = this.ui.settings.get('lang'); this._read() }
    for (const b of this.list) l.push(b)
  }

  _read() {
    const g = this.game
    this.ui.news.ensure()
    this.ui.bag.ensure()
    const l = this.list = []
    const keep = new Set()
    const area = (id, make) => { keep.add(id); if (!this.areas.has(id)) this.areas.set(id, { area: this.ui.minimap.addArea(make()) }) }
    try {
      if (g.roadworks?.on) this._works(g, l, area)
      if (g.vendors?.on) this._stands(g, l)
      if (g.weatherEvents?.on) this._weather(g, l, area)
      if (g.seasons?.on) this._calendar(g, l, area)
    } catch (e) { if (!this.bad) console.warn('[ui] places', e); this.bad = true }
    for (const [id, a] of this.areas) if (!keep.has(id)) { a.area?.remove(); this.areas.delete(id) }
  }

  _works(g, l, area) {
    for (const s of SITES) l.push({ x: s.x, z: s.z, kind: 'site', label: t('map.site', { name: name(FIRMS[s.firm].name) }) })
    for (const w of g.roadworks.works?.list?.values() || []) {
      if (!Number.isFinite(w.x + w.z)) continue
      l.push({ x: w.x, z: w.z, kind: 'roadworks', label: t(w.lamp ? 'map.works.lamp' : 'map.works.lane') })
      const lane = g.roads?.lanes?.[w.lane]
      if (lane) area('w' + w.id, () => ({ polygon: this._lane(g.roads, lane, w.s0, w.s1), colour: '#ff9d2e', alpha: 0.55, line: 0.8, kind: 'roadworks' }))
    }
  }

  // the closed piece of a lane, a little wider than it is
  _lane(roads, lane, s0, s1) {
    const left = []
    const right = []
    const n = Math.max(1, Math.ceil((s1 - s0) / 8))
    for (let i = 0; i <= n; i++) {
      const p = roads.pointAt(lane, s0 + ((s1 - s0) * i) / n, {})
      const dx = -Math.cos(p.yaw) * 2.2
      const dz = Math.sin(p.yaw) * 2.2
      left.push({ x: p.x - dx, z: p.z - dz })
      right.unshift({ x: p.x + dx, z: p.z + dz })
    }
    return [...left, ...right]
  }

  // The street map from the souvenir stand shows them all; without it only those close by.
  _stands(g, l) {
    if (g.time < (g.vendors.mapT || 0)) return
    const p = g.player?.pos
    if (!p) return
    for (const s of g.vendors.shared || []) if (Math.hypot(s.x - p.x, s.z - p.z) < SEE) l.push({ x: s.x, z: s.z, kind: 'vendor', label: this._stand(s) })
  }

  _stand(s) {
    const k = 'vend.' + (s.id === 'van' ? 'van' : s.kind)
    return hasKey(k) ? t(k).replace(/^./, (c) => c.toUpperCase()) : t('map.stand')
  }

  _weather(g, l, area) {
    for (const e of g.weatherEvents.list) {
      const r = RADIUS[e.kind]
      if (!r || !e.at || e.phase === 'end') continue
      l.push({ x: e.at.x, z: e.at.z, kind: 'weather', label: t('wx.' + e.kind) })
      const [colour, alpha] = LOOK[e.kind]
      area('x' + e.id, () => ({ x: e.at.x, z: e.at.z, r, colour, alpha, kind: 'weather' }))
    }
  }

  _calendar(g, l, area) {
    for (const id of g.seasons.active) {
      const spot = CALENDAR.find((c) => c.id === id)?.spot
      if (!spot || !GROUND[id]) continue
      const s = id === 'marathon' ? od(912, 0) : { x: spot[0], z: spot[1] }
      l.push({ x: s.x, z: s.z, kind: 'event', label: t('season.n.' + id) })
      area('c' + id, () => ({ ...GROUND[id](), colour: id === 'marathon' ? '#5cf0ff' : '#f39bff', alpha: 0.32, kind: 'event' }))
    }
  }

  // ---- warnings on the HUD
  _warn(e) {
    const g = this.game
    const me = g.player
    if (!me || g.state !== 'playing' || !(('wx.' + e.kind) in S)) return
    const d = e.at ? Math.hypot(e.at.x - me.pos.x, e.at.z - me.pos.z) : 0
    if (!(d < HEAR)) return
    const hud = this.ui.hud
    const over = OVER[e.phase] === e.kind || (e.phase === 'end' && !e.at && 'wx.over.' + e.kind in S)
    if (over) return hud.warn({ icon: 'check', title: t('wx.' + e.kind), text: t('wx.over.' + e.kind), kind: 'ok', seconds: 5 })
    if (e.phase !== 'start') return
    const text = e.at ? t('wx.d.near', { zone: g.nav?.zoneAt?.(e.at.x, e.at.z) || '', n: Math.max(10, Math.round(d / 10) * 10) }) : t('wx.d.' + e.kind)
    hud.warn({ icon: e.kind === 'fog' ? 'wx-fog' : e.kind === 'heat' ? 'wx-clear' : e.kind === 'flood' ? 'wx-rain' : e.kind === 'palm' ? 'warn' : 'wx-storm', title: t('wx.' + e.kind), text })
  }
}
