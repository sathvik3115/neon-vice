// What both maps share: the picture of the city, areas, the player's own marks, the way, explored parts, switches.
import { t } from '../i18n.js'
import { FACTIONS, IDS } from '../../systems/gangs/factions.js'
import { Tiles } from './tiles.js'
import { Seen } from './seen.js'
import { Way } from './way.js'
import { FILTERS, PIN_COLOURS } from './blips.js'

const TAU = Math.PI * 2
const PX = 0.4                    // points a metre of the layer that is cut out with the coast
export const MARKS = 10
// the switches that are not a kind of place, and the kind of thing each one covers
export const LAYERS = ['turf', 'police', 'roads', 'happen', 'found', 'own', 'players']

const shapeOf = (a) => {
  const p = new Path2D()
  if (a.polygon) {
    a.polygon.forEach((q, i) => (i ? p.lineTo(q.x, q.z) : p.moveTo(q.x, q.z)))
    p.closePath()
  } else p.arc(a.x, a.z, Math.max(0, a.r || 0), 0, TAU)
  return p
}
const layerOf = (a) => a.layer || (a.kind === 'roadworks' ? 'roads' : a.kind === 'weather' || a.kind === 'event' ? 'happen' : null)

export class MapState {
  constructor(ui, mini) {
    this.ui = ui
    this.mini = mini
    this.tiles = new Tiles()
    this.seen = new Seen()
    this.way = new Way(this)
    this.areas = new Set()
    this.pins = []
    this.path = null            // a line another system wants on the map (setRoute)
    this.jams = []
    this.version = 0            // of everything that is drawn into the ground picture
    this.landV = 0
    this.hidden = new Set(ui.settings.get('mapHide'))
    this._old()
  }

  // the switches of the previous map
  _old() {
    try {
      const old = localStorage.getItem('nv.mapfilter')
      if (!old) return
      for (const f of JSON.parse(old)) for (const k of FILTERS[f] || []) this.hidden.add(k)
      localStorage.removeItem('nv.mapfilter')
      this._keep()
    } catch { /* everything shown */ }
  }
  _keep() { this.ui.settings.set('mapHide', [...this.hidden]) }

  get game() { return this.ui.link?.game || null }
  get aerial() { return this.ui.settings.get('mapStyle') === 'aerial' && !!this.mini.img }
  on(layer) { return !this.hidden.has('+' + layer) }

  load() {
    return this.loading ||= this.tiles.load().then((A) => { this.seen.init(A, this.tiles.land); this.landV++; this.touch() })
      .catch((e) => console.warn('[map] street map:', e.message))
  }

  touch() { this.version++; this.mini.wake(); this.ui.bigMap?.wake() }

  // ---- switches
  setKind(kind, on) { on ? this.hidden.delete(kind) : this.hidden.add(kind); this._switched() }
  setKinds(list, on) { for (const k of list) on ? this.hidden.delete(k) : this.hidden.add(k); this._switched() }
  setLayer(id, on) { this.setKind('+' + id, on) }
  setGroup(id, on) { for (const k of FILTERS[id] || []) on ? this.hidden.delete(k) : this.hidden.add(k); this._switched() }
  _switched() { this.landV++; this._keep(); this.touch() }
  // a running job or race stays visible whatever the switches say
  shows(b) {
    if (b.edge === true) return true
    if (b.kind === 'mate' || b.kind === 'enemy') return this.on('players')
    if (b.kind === 'pin' && b.own) return true
    return !this.hidden.has(b.kind)
  }

  // ---- areas: { x, z, r } or { polygon }, colour (one, or two that alternate), alpha, line, land, on ('both' | 'mini' |
  // 'big'), label (big map), kind (a blip kind: follows its switch), layer (one of LAYERS). Returns { set, remove }.
  addArea(o) {
    const a = { ...o }
    a._path = shapeOf(a)
    this.areas.add(a)
    const news = () => { if (a.land) this.landV++; this.touch() }
    news()
    return {
      set: (p) => {
        Object.assign(a, p)
        if ('x' in p || 'z' in p || 'r' in p || 'polygon' in p) a._path = shapeOf(a)
        news()
      },
      remove: () => { if (this.areas.delete(a)) news() },
    }
  }

  areaOn(a, big) { const l = layerOf(a); return a.on !== (big ? 'mini' : 'big') && !(l && !this.on(l)) && !(a.kind && this.hidden.has(a.kind)) }
  flashes(big) { for (const a of this.areas) if (Array.isArray(a.colour) && this.areaOn(a, big)) return true; return false }

  _area(ctx, a, k, width, now) {
    ctx.fillStyle = ctx.strokeStyle = Array.isArray(a.colour) ? a.colour[Math.floor(now / 420) % a.colour.length] : a.colour || '#ffd02e'
    ctx.globalAlpha = a.alpha ?? 0.26
    ctx.fill(a._path)
    if (a.line !== 0) {
      ctx.globalAlpha = 0.9
      ctx.lineWidth = (width * (a.line || 1)) / k
      ctx.stroke(a._path)
    }
    ctx.globalAlpha = 1
  }

  // ---- the ground: everything that lies flat on the map, in world metres. The context is moved, turned and scaled already.
  ground(ctx, x0, z0, x1, z1, k, width, now, big) {
    const b = this.mini.bounds, img = this.mini.img
    ctx.imageSmoothingEnabled = true
    let full = true
    if (this.aerial || !this.tiles.atlas) {
      if (img && b) {
        const px = (img.naturalWidth || img.width) / (b.maxX - b.minX), pz = (img.naturalHeight || img.height) / (b.maxZ - b.minZ)
        x0 = Math.max(x0, b.minX); z0 = Math.max(z0, b.minZ); x1 = Math.min(x1, b.maxX); z1 = Math.min(z1, b.maxZ)
        ctx.imageSmoothingQuality = big ? 'high' : 'low'
        if (x1 > x0 && z1 > z0) ctx.drawImage(img, (x0 - b.minX) * px, (z0 - b.minZ) * pz, (x1 - x0) * px, (z1 - z0) * pz, x0, z0, x1 - x0, z1 - z0)
        ctx.imageSmoothingQuality = 'low'
      }
    } else full = this.tiles.draw(ctx, x0, z0, x1, z1, k)
    if (big && this.ui.settings.get('mapFog')) this.seen.draw(ctx)
    const L = this._landLayer(big)
    if (L) { const A = this.tiles.atlas || b; ctx.globalAlpha = big ? Math.max(0.55, Math.min(1, 1.25 - k / this.mini.dpr * 0.25)) : 0.8; ctx.drawImage(L, A.minX, A.minZ, A.maxX - A.minX, A.maxZ - A.minZ); ctx.globalAlpha = 1 }
    ctx.lineJoin = ctx.lineCap = 'round'
    if (big && this.edges && this.on('turf') && this.turf) { ctx.lineWidth = (width * 0.8) / k; ctx.globalAlpha = 0.7; for (const [c, p] of this.edges) { ctx.strokeStyle = c; ctx.stroke(p) } ctx.globalAlpha = 1 }
    if (this.on('roads')) this._jams(ctx, k, width)
    for (const a of this.areas) if (!a.land && this.areaOn(a, big)) this._area(ctx, a, k, width, now)
    return full
  }

  // Turf and other areas that keep to the land share one picture, made again only when one of them changes.
  _landLayer(big) {
    const T = this.on('turf') ? this.turf : null, A = this.tiles.atlas || this.mini.bounds
    const list = [...this.areas].filter((a) => a.land && this.areaOn(a, big))
    if (!A || (!T && !list.length)) return null
    const s = (this._land ||= {})[big ? 1 : 0] ||= { v: '' }
    const v = this.landV + '|' + (T ? T.version : '')
    if (s.v === v) return s.cv
    s.v = v
    s.cv ||= Object.assign(document.createElement('canvas'), { width: Math.ceil((A.maxX - A.minX) * PX), height: Math.ceil((A.maxZ - A.minZ) * PX) })
    const c = s.cv.getContext('2d')
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, s.cv.width, s.cv.height)
    c.save()
    c.setTransform(PX, 0, 0, PX, -A.minX * PX, -A.minZ * PX)
    if (this.tiles.land) c.clip(this.tiles.land, 'evenodd')
    if (T) {
      // areas lie over each other here and there: the first one holds
      for (const q of [...T.list].reverse()) { c.clearRect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0); c.fillStyle = FACTIONS[q.owner]?.css || '#fff'; c.globalAlpha = 0.13; c.fillRect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0) }
      c.globalAlpha = 0.6
      c.lineWidth = 8
      if (big) this._borders(s.cv, T, A)
      else for (const q of T.list) { c.save(); c.beginPath(); c.rect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0); c.clip(); c.strokeStyle = FACTIONS[q.owner]?.css || '#fff'; c.stroke(); c.restore() }
      c.globalAlpha = 1
    }
    for (const a of list) this._area(c, a, PX, 1.5, 0)
    c.restore()
    return s.cv
  }

  // The borders as lines, sharp at every zoom: only where there is land under them, which the tinted picture knows.
  _borders(cv, T, A) {
    // the coast and the areas stay as they are, only the owners change: read once
    if (this.shore?.of !== this.tiles.land) {
      const all = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, on = new Uint8Array(cv.width * cv.height)
      for (let i = 0; i < on.length; i++) on[i] = all[i * 4 + 3] ? 1 : 0
      this.shore = { of: this.tiles.land, on }
    }
    const d = this.shore.on, by = new Map(), IN = 1.2, STEP = 5
    const land = (x, z) => d[Math.floor((z - A.minZ) * PX) * cv.width + Math.floor((x - A.minX) * PX)] === 1
    for (const q of T.list) {
      const c = FACTIONS[q.owner]?.css || '#fff', p = by.get(c) || by.set(c, new Path2D()).get(c)
      const a = q.x0 + IN, b = q.z0 + IN, e = q.x1 - IN, f = q.z1 - IN
      for (const [x0, z0, x1, z1] of [[a, b, e, b], [e, b, e, f], [e, f, a, f], [a, f, a, b]]) {
        const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / STEP)
        let on = false
        for (let i = 0; i <= n; i++) {
          const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n
          if (!land(x, z)) { on = false; continue }
          on ? p.lineTo(x, z) : p.moveTo(x, z)
          on = true
        }
      }
    }
    this.edges = by
  }

  get turf() { const G = this.game?.gangs; return G?.on !== false && G?.turf?.list ? G.turf : null }
  // who holds what, for the panel: [{ id, name, colour, n, standing }]
  holders() {
    const T = this.turf
    return T ? IDS.map((f) => ({ id: f, name: t('city.f.' + f), colour: FACTIONS[f].css, n: T.count(f), standing: this.standing(f) })) : []
  }
  standing(f) { const s = this.game?.rep?.status?.(f); return s ? t('city.st.' + s) : '' }

  // ---- queues and closed lanes; only the machine that runs the traffic knows them all
  _readJams() {
    const g = this.game, T = g?.traffic, R = g?.roads, l = []
    if (T?.jams?.load && R) for (const [id, n] of T.jams.load) if (n > 1 && R.lanes[id]) l.push({ id, n })
    const sig = l.map((j) => j.id + (j.n > 3 ? '+' : '')).join()
    if (sig === this._jamSig) return
    this._jamSig = sig
    this.jams = l.map(({ id, n }) => { const q = R.lanes[id], p = new Path2D(); for (let i = 0; i < q.count; i++) i ? p.lineTo(q.x[i], q.z[i]) : p.moveTo(q.x[i], q.z[i]); return { p, heavy: n > 3, n, x: q.x[q.count - 1], z: q.z[q.count - 1] } })
    this.touch()
  }
  _jams(ctx, k, width) { for (const j of this.jams) { ctx.lineWidth = Math.max(4, (width * 1.6) / k); ctx.strokeStyle = j.heavy ? '#ff3b3b' : '#ff9d2e'; ctx.globalAlpha = 0.85; ctx.stroke(j.p) } ctx.globalAlpha = 1 }

  // ---- lines
  setPath(points) {
    this.path = null
    if (points && points.length > 1) {
      const p = this.path = new Path2D()
      p.moveTo(points[0].x, points[0].z)
      for (let i = 1; i < points.length; i++) p.lineTo(points[i].x, points[i].z)
    }
    this.touch()
  }
  routes(ctx, k, width) {
    const line = (p, c) => {
      ctx.lineJoin = ctx.lineCap = 'round'
      ctx.lineWidth = (width * 1.9) / k; ctx.strokeStyle = 'rgba(8,6,28,.85)'; ctx.stroke(p)
      ctx.lineWidth = width / k; ctx.strokeStyle = c; ctx.stroke(p)
    }
    const own = this.way.goal?.own
    if (this.path) line(this.path, '#ffe14d')
    else if (this.way.path && !own) line(this.way.path, '#ffe14d')
    if (this.way.path && own) line(this.way.path, '#ff4fa6')
  }

  // ---- the player's own marks
  addPin(x, z) {
    if (this.pins.length >= MARKS) return null
    const used = new Set(this.pins.map((p) => p.c))
    const p = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, c: PIN_COLOURS.findIndex((_, i) => !used.has(i)) }
    this.pins.push(p)
    this._pinned()
    return p
  }
  dropPin(p) { const i = this.pins.indexOf(p); if (i >= 0) { this.pins.splice(i, 1); this._pinned() } }
  _pinned() { this.mini.wake(); this.ui.bigMap?.wake(true) }
  pinBlips() { return this.pins.map((p, i) => ({ x: p.x, z: p.z, kind: 'pin', color: PIN_COLOURS[p.c], label: t('map.pin', { n: i + 1 }), pin: p })) }

  // ---- the waypoint
  setWay(x, z) { this.ui.emit('mapWaypoint', { x, z }); this.way.next = 0; this.touch() }
  clearWay() { const g = this.game; if (g) g.waypoint = null; this.way.clear(); this.touch() }

  // ---- with the game
  connect(game) {
    if (this.joined || !game?.save) return
    this.joined = true
    game.save.register('map', { get: () => ({ seen: this.seen.pack(), pins: this.pins.map((p) => [p.x, p.z, p.c]) }), set: (d) => this._restore(d) })
    game.events?.on('matchStart', () => { this.loose = !game.systems?.get?.('save')?.on; if (this.loose) this.seen.loadLoose() })
    addEventListener('pagehide', () => this._loose())
  }
  _loose() { if (this.loose) this.seen.saveLoose() }
  _restore(d) {
    if (!d || typeof d !== 'object') return
    this.seen.unpack(d.seen)
    this.pins = (Array.isArray(d.pins) ? d.pins : []).filter((p) => Array.isArray(p) && Number.isFinite(p[0] + p[1])).slice(0, MARKS).map(([x, z, c]) => ({ x, z, c: Math.min(9, Math.max(0, c | 0)) }))
    this._pinned()
  }

  // back in the menu, or on the way to another match
  clear() {
    this._loose()
    this.loose = false
    this.seen.reset()
    this.pins.length = 0
    this.jams = []; this._jamSig = ''
    if (this.game) this.game.waypoint = null
    this.way.clear()
    this.touch()
  }

  // ten times a second, with the player's place
  tick(me, now) {
    const g = this.game
    if (!g || g.state !== 'playing') return
    if (!g.interiors?.current) this.seen.visit(me.x, me.z)
    const v = this.way.version
    this.way.update(g, me, now)
    if (v !== this.way.version) this.touch()
    const w = g.waypoint
    if (w && g.player?.alive && Math.hypot(w.x - me.x, w.z - me.z) < (g.player.vehicle ? 22 : 13) && !this.ui.bigMap?.isOpen) { this.clearWay(); this.ui.hud.notify(t('map.arrived'), 'ok') }
    if (now - (this._slow || 0) > 1000) {
      this._slow = now
      this._readJams()
      const T = this.turf?.version
      if (T !== this._turfV) { this._turfV = T; this.touch() }
      if (this.loose && now - (this._saved || 0) > 30000) { this._saved = now; this._loose() }
    }
  }
}
