// The minimap. The ground is one square picture that the browser turns and shifts by itself; it is only drawn again when
// the player has moved out of its middle or something on it has changed. Signs lie on a canvas of their own.
import { h, clamp } from '../dom.js'
import { t } from '../i18n.js'
import { icon } from '../icons.js'
import { MapState } from './state.js'
import { onRim, rank, stamp, drawBlip } from './blips.js'
import { metres, minutes } from './info.js'
import { plan as floor } from './floor.js'

const TAU = Math.PI * 2
const BG = '#111a4d'
const FOOT = 95, ROOM = 15
const SPARE = 1.35              // how much larger the ground picture is than what can be seen

export class Minimap {
  constructor(ui) {
    this.ui = ui
    this.state = { x: 0, z: 0, heading: 0, blips: [] }
    this.img = null
    this.bounds = null
    this.bg = BG
    this.range = this._want = FOOT
    this.version = 0
    this.map = new MapState(ui, this)
    this.base = h('canvas.radarb')
    this.canvas = h('canvas.radarc')
    this.ring = h('canvas.radarr')
    this.gps = h('b')
    this.gpsEl = h('div.gps', { hidden: true }, icon('pin'), this.gps)
    this.turnIc = h('i')
    this.turnTx = h('span')
    this.turnEl = h('div.mapturn', { hidden: true }, this.turnIc, this.turnTx)
    this.box = h('div.radarin', null, h('div.radarclip', null, this.base), this.ring, this.canvas, h('div.radarwarn'), this.gpsEl, this.turnEl)
    this.el = h('div.radar', null, this.box)
    this.ctx = this.canvas.getContext('2d')
    this.bctx = this.base.getContext('2d', { alpha: false })
    this.b = null
    this.c = {}
    this.ms = 0
    this.draws = 0
    this._last = 0
    new ResizeObserver(() => this._size()).observe(this.box)
    this.look()
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyZ' && !e.repeat && !e.ctrlKey && !e.metaKey && ui.screen === 'game' && !ui.nav?.active && !(document.activeElement instanceof HTMLInputElement)) this.enlarge(true) })
    window.addEventListener('keyup', (e) => { if (e.code === 'KeyZ') this.enlarge(false) })
    window.addEventListener('blur', () => this.enlarge(false))
  }

  // shape and size as the settings have them
  look() {
    const s = this.ui.settings
    this.square = s.get('mapShape') === 'square'
    this.north = !!s.get('mapNorth')
    this.el.classList.toggle('nv-square', this.square)
    for (const k of ['small', 'large']) this.ui.root.classList.toggle('nv-map-' + k, s.get('mapSize') === k)
    this._size()
  }

  enlarge(on) {
    if (this.big === on) return
    this.big = on
    this.el.classList.toggle('nv-big', on)
    this._size()
  }

  _size() {
    const w = this.box.clientWidth
    if (!w) return
    const dpr = Math.min(2, window.devicePixelRatio || 1), S = Math.round(w * dpr)
    if (this.S === S && this.dpr === dpr && this._sq === this.square) { this.b = null; return }
    this.S = S; this.dpr = dpr; this._sq = this.square
    this.canvas.width = this.canvas.height = this.ring.width = this.ring.height = S
    this.R = S / 2 - 9 * dpr
    const B = Math.ceil(this.R * 2 * (this.square ? Math.SQRT2 : 1) * SPARE)
    this.base.width = this.base.height = B
    this.base.style.width = this.base.style.height = B / dpr + 'px'
    this.base.style.margin = `${-B / dpr / 2}px 0 0 ${-B / dpr / 2}px`
    this.b = null
    this._ring()
    this.wake()
  }

  _ring() {
    const c = this.ring.getContext('2d'), { S, R, dpr } = this, m = S / 2
    const line = () => { c.beginPath(); if (this.square) c.roundRect(m - R, m - R, R * 2, R * 2, R * 0.16); else c.arc(m, m, R, 0, TAU) }
    c.clearRect(0, 0, S, S)
    c.lineWidth = 7 * dpr; c.strokeStyle = 'rgba(8,6,28,.85)'; line(); c.stroke()
    const g = c.createLinearGradient(0, 0, S, S)
    g.addColorStop(0, '#22e6ff'); g.addColorStop(1, '#ff2e93')
    c.lineWidth = 2.5 * dpr; c.strokeStyle = g; line(); c.stroke()
  }

  setMap(image, bounds) {
    this.bounds = bounds
    this.map.load()
    const ready = (img) => { this.img = img; this.map.touch() }
    if (typeof image !== 'string') { if (image) ready(image); return }
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => { if (this._req === img) ready(img) }
    img.onerror = () => console.warn('[ui] map image failed to load')
    this._req = img
    img.src = image
  }

  // for other systems; what they do is described in state.js
  get areas() { return this.map.areas }
  get hidden() { return this.map.hidden }
  addArea(o) { return this.map.addArea(o) }
  setFilter(id, on) { this.map.setGroup(id, on) }
  shows(b) { return this.map.shows(b) }
  setRoute(points) { this.map.setPath(points) }

  // Called for every picture of the game: a wider view the faster the vehicle goes, and the minimap itself.
  setSpeed(kmh) {
    this._want = FOOT + clamp(kmh, 0, 180) * 0.75
    const g = this.ui.link?.game
    if (g?.state === 'playing' && g._focus && g.player) {
      const car = g.player.vehicle
      this.frame(performance.now(), g._focus.x, g._focus.z, car ? car.yaw : g.cam.viewYaw)
    }
  }

  // Ten times a second: all signs, and where the player is.
  update(s) {
    this.state = s
    this.version++
    const now = performance.now()
    this.map.tick(s, now)
    this._words()
    if (now - this._last > 60) this.frame(now, s.x, s.z, s.heading)
  }

  relang() { this.c = {}; this._words(); this.wake() }
  wake() { this._last = 0 }

  // the straight distance, from the HUD; along the road when a way is known
  setGps(m) { this.far = m; this._words() }

  _words() {
    const w = this.map.way, c = this.c, on = !!w.pts
    const text = on ? metres(w.left) + (w.time > 20 ? '  ' + minutes(w.time) : '') : this.far === null || this.far === undefined ? '' : metres(this.far)
    if (c.gps !== text) { c.gps = text; this.gps.textContent = text; this.gpsEl.hidden = !text }
    const q = on && w.turn && w.turn.m < 400 && this.ui.link?.game?.player?.vehicle ? w.turn : null
    const tt = q ? t('map.turn', { d: metres(q.m), turn: t('map.turn.' + q.dir) }) : ''
    if (c.turn !== tt) {
      c.turn = tt
      this.turnEl.hidden = !tt
      this.turnTx.textContent = tt
      if (q && c.dir !== q.dir) { c.dir = q.dir; this.turnIc.replaceChildren(icon(q.dir === 'L' ? 'left' : q.dir === 'R' ? 'right' : 'reload')) }
    }
    const g = this.ui.link?.game, stars = g?.player?.wanted | 0
    const warn = !stars ? '' : this.map.flashes(false) ? 'nv-hunt' : 'nv-seen'
    if (c.warn !== warn) { this.el.classList.remove('nv-hunt', 'nv-seen'); if (warn) this.el.classList.add(warn); c.warn = warn }
  }

  frame(now, x, z, heading) {
    if (!this.S || (this.ui.bigMap?.isOpen && this.ui.bigMap.covers)) return
    const t0 = performance.now(), { S, R, dpr, ctx } = this, map = this.map
    const dt = Math.min(200, now - (this._at || 0))
    this._at = this._last = now
    const room = this._room()
    const want = room ? ROOM * (this.big ? 1.5 : 1) : this._want * (this.big ? 1.9 : 1)
    if (room !== this._was || Math.abs(want - this.range) > 400) { this._was = room; this.range = want; this.b = null } else this.range += (want - this.range) * (1 - Math.exp(-dt / 350))
    const k = R / this.range, a = this.north ? 0 : Math.PI + heading, cos = Math.cos(a), sin = Math.sin(a)

    // the ground
    const reach = this.range * (this.square ? Math.SQRT2 : 1), flash = map.flashes(false) ? Math.floor(now / 420) : 0
    let b = this.b
    const key = room ? room.key : map.version + '|' + (this.ui.settings.get('mapStyle') || '') + '|' + flash
    const out = !b || Math.max(Math.abs(x - b.x), Math.abs(z - b.z)) + reach > b.half || k / b.k > 1.3 || k / b.k < 0.72
    if (out || b.key !== key || (!b.full && map.tiles.version !== b.tiles)) b = this._ground(x, z, k, key, now, room)
    const s = k / b.k, u = b.k / dpr
    this.base.style.transform = `rotate(${a.toFixed(4)}rad) scale(${s.toFixed(4)}) translate(${((b.x - x) * u).toFixed(2)}px,${((b.z - z) * u).toFixed(2)}px)`

    // the signs
    const m = S / 2, br = Math.max(5.2 * dpr, S * 0.028) * (this.big ? 0.62 : 1), edge = R - br * 0.4
    ctx.clearRect(0, 0, S, S)
    this._cone(ctx, m, this.north ? Math.PI - heading : 0, R)
    if (!room) {
      const l = this._list
      if (this._lv !== this.version || this._pv !== map.pins.length) {
        this._lv = this.version; this._pv = map.pins.length
        l.length = 0
        for (const q of this.state.blips || []) if (q.kind !== 'player' && map.shows(q)) l.push(q)
        for (const q of map.pinBlips()) l.push(q)
        l.sort((p, q) => rank(p.kind) - rank(q.kind))
      }
      for (const q of l) {
        const dx = (q.x - x) * k, dz = (q.z - z) * k
        let px = dx * cos - dz * sin, py = dx * sin + dz * cos
        const d = this.square ? Math.max(Math.abs(px), Math.abs(py)) : Math.hypot(px, py), far = d > edge
        if (far && !onRim(q)) continue
        if (far) { px *= edge / d; py *= edge / d }
        stamp(ctx, q, m + px, m + py + (far && (q.kind === 'waypoint' || q.kind === 'pin') ? br * 1.2 : 0), br * (far ? 0.8 : 1), now)
      }
    }
    this._north(ctx, m, Math.sin(a), -Math.cos(a), R)
    drawBlip(ctx, 'player', m, m, br * 1.1, null, this.north ? Math.PI - heading : 0)
    const ms = performance.now() - t0
    this.ms += (ms - this.ms) * 0.02
    if (this.log) this.log.push(ms)
  }
  _list = []

  _ground(x, z, k, key, now, room) {
    const c = this.bctx, B = this.base.width, half = B / 2 / k
    this.draws++
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = room ? '#0d0a2a' : this.map.aerial ? this.bg : BG
    c.fillRect(0, 0, B, B)
    c.setTransform(k, 0, 0, k, B / 2 - x * k, B / 2 - z * k)
    const b = this.b = { x, z, k, half, key, tiles: this.map.tiles.version, full: true }
    if (room) floor(c, room, k)
    else {
      b.full = this.map.ground(c, x - half, z - half, x + half, z + half, k, 2 * this.dpr, now, false)
      this.map.routes(c, k, Math.max(3 * this.dpr, this.S * 0.018))
    }
    return b
  }

  // the room the player is in, and which storey
  _room() {
    const I = this.ui.link?.game?.interiors, p = I?.current
    if (!p) return null
    const r = I.rooms?.get(p.id)
    if (!r?.grids?.length) return null
    const y = this.ui.link.game.player.pos.y - r.y
    let n = 0
    r.grids.forEach((g, i) => { if (Math.abs(g.y - y) < Math.abs(r.grids[n].y - y)) n = i })
    if (this._rm?.r === r && this._rm.n === n) return this._rm
    return this._rm = { r, n, key: 'room' + p.id + n }
  }

  _cone(ctx, m, a, R) {
    if (!this._cn || this._cn.width !== Math.ceil(R * 1.3)) {
      const W = Math.ceil(R * 1.3), cv = this._cn = Object.assign(document.createElement('canvas'), { width: W, height: W }), c = cv.getContext('2d')
      const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2)
      g.addColorStop(0, 'rgba(255,255,255,.36)'); g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.beginPath(); c.moveTo(W / 2, W / 2); c.arc(W / 2, W / 2, W / 2, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); c.fill()
    }
    const w = this._cn.width
    if (a) { ctx.save(); ctx.translate(m, m); ctx.rotate(a); ctx.drawImage(this._cn, -w / 2, -w / 2); ctx.restore() } else ctx.drawImage(this._cn, m - w / 2, m - w / 2)
  }

  _north(ctx, m, dx, dy, R) {
    const letter = t('hud.north'), r = Math.max(7 * this.dpr, this.S * (this.big ? 0.024 : 0.04))
    if (!this._nn || this._nk !== letter + r) {
      this._nk = letter + r
      const W = Math.ceil(r * 2), cv = this._nn = Object.assign(document.createElement('canvas'), { width: W, height: W }), c = cv.getContext('2d')
      c.fillStyle = '#0b0a24'; c.beginPath(); c.arc(W / 2, W / 2, W / 2, 0, TAU); c.fill()
      c.fillStyle = '#fff'; c.font = `700 ${r * 1.5}px Rajdhani, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillText(letter, W / 2, W / 2 + r * 0.1)
    }
    if (this.square) { const q = Math.max(Math.abs(dx), Math.abs(dy)); dx /= q; dy /= q }
    ctx.drawImage(this._nn, m + dx * R - this._nn.width / 2, m + dy * R - this._nn.width / 2)
  }
}
