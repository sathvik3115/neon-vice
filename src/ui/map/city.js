// The city map over the whole screen. The ground is a picture a little larger than the screen that slides and grows with
// the view, and is painted again only when it has to be; signs and names lie on a second canvas over it.
import { h, clamp, clear } from '../dom.js'
import { t, hasKey } from '../i18n.js'
import { icon } from '../icons.js'
import { COLOURS, MINOR, PIN_COLOURS, PLACE, TOP, rank, stamp, drawBlip, blipScale } from './blips.js'
import { Info, metres, minutes } from './info.js'
import { layout, word, forget } from './labels.js'
import { Panel, NEAR } from './panel.js'
import { showsFrom } from './signs.js'
import { loadKinds } from '../../systems/interiors/kinds.js'

const TAU = Math.PI * 2
const SEA = '#111a4d'
const TOPK = 6                 // the closest look, points a metre
const NEARK = 1.6             // parked cars and loose things show from here on
const TEAM = { 1: '#ff3d7f', 2: '#19d3ff' }
const HOLD = 460               // a finger that rests this long means: a route to here
const PAN = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }
const keyOf = (b) => (b.pin ? 'pin' + b.pin.x + ',' + b.pin.z : b.sort ? b.sort + b.x + ',' + b.z : PLACE.has(b.kind) ? b.kind + Math.round(b.x) + ',' + Math.round(b.z) : b.kind + (b.label || ''))

export class BigMap {
  constructor(ui) {
    this.ui = ui
    this.state = ui.minimap.map
    this.info = new Info(this.state)
    this.isOpen = false
    this.view = { x: 0, z: 0, k: 1 }
    this.ptrs = new Map()
    this.held = new Set()
    this.vel = { x: 0, y: 0 }
    this.items = []            // every sign, the hidden ones too
    this.signs = []            // what is drawn: a sign, or a badge for several
    this.free = []             // signs that never merge
    this.names = new Map()     // lettering on the screen, coming and going
    this.box = { l: 0, r: 0, t: 0, b: 0 }
    this.ms = 0

    this.canvas = h('canvas.bmc')
    this.ctx = this.canvas.getContext('2d')
    this.base = h('canvas.bmg')
    this.bctx = this.base.getContext('2d', { alpha: false })
    this.pic = null            // the view the ground was painted for
    const tool = (ic, key, fn) => h('button.iconbtn', { type: 'button', aria: key, title: key, on: { click: fn } }, icon(ic))
    this.query = h('input.mapquery', { type: 'text', maxlength: 40, ph: 'map.search', aria: 'map.search', autocomplete: 'off', spellcheck: 'false' })
    this.found = h('ul.mapfound', { hidden: true })
    this.wipe = h('button.mapx', { type: 'button', hidden: true, title: 'map.clear', aria: 'map.clear', on: { click: () => { this.query.value = ''; this._search(); this.query.focus() } } }, icon('close'))
    this.clock = h('b')
    this.sky = h('i')
    this.folder = h('button.mapfold', { type: 'button', aria: 'map.panel', title: 'map.panel', on: { click: () => this.panel.fold(!this.panel.shut) } }, icon('map'), h('span', { t: 'map.panel' }))
    this.card = h('section.mapcard', { hidden: true })
    this.tip = h('div.maptip', { hidden: true })
    this.read = h('span')
    this.scale = h('i')
    this.scaleTx = h('b')
    this.routeTx = h('b')
    this.route = h('div.maproute', { hidden: true }, icon('pin'), this.routeTx, h('button', { type: 'button', on: { click: () => this.state.clearWay() } }, h('span', { t: 'map.unroute' })))
    this.panel = new Panel(this)
    const hint = (keys, key) => h('span', null, keys.map((k) => h('kbd', null, k)), h('em', { t: key }))
    this.el = h('div.bigmap', { hidden: true },
      this.base, this.canvas, this.tip,
      this.cross = h('div.mapcross', { hidden: true }),
      this.head = h('header.maphead', null, h('h2', { t: 'map.title' }),
        h('div.mapsearch', null, icon('locate'), this.query, this.wipe, this.found),
        h('div.mapsky', null, this.sky, this.clock), this.folder,
        h('button.iconbtn', { type: 'button', aria: 'common.close', title: 'common.close', on: { click: () => this.close() } }, icon('close'))),
      this.panel.el, this.card, this.route,
      this.foot = h('div.mapfoot', null, h('div.mapscale', null, this.scaleTx, this.scale), h('div.mapread', null, this.read)),
      this.keys = h('div.mapkeys', null, hint(['W', 'A', 'S', 'D'], 'map.k.move'), hint(['+', '-'], 'map.k.zoom'), hint(['\u23ce'], 'map.k.select'), hint(['F'], 'map.k.find'), hint(['C'], 'map.k.me'), hint(['Esc'], 'map.k.back')),
      this.side = h('div.maptools', null, h('div.mapnorth', { role: 'img', aria: 'hud.north' }, h('i'), h('b', { t: 'hud.north' })),
        tool('plus', 'map.zoomIn', () => this._zoomBy(1.7)), tool('minus', 'map.zoomOut', () => this._zoomBy(1 / 1.7)), tool('locate', 'map.centre', () => this.centre(true))))

    const c = this.canvas
    c.addEventListener('pointerdown', (e) => this._down(e))
    c.addEventListener('pointermove', (e) => this._move(e))
    c.addEventListener('pointerup', (e) => this._up(e, true))
    c.addEventListener('pointercancel', (e) => this._up(e, false))
    c.addEventListener('pointerleave', () => { if (!this.ptrs.size) { this.mouse = null; this._hover(null) } })
    c.addEventListener('dblclick', (e) => { if (this.sel?.b.sort === 'spot') this._select(null); this._zoomBy(2.2, e.offsetX, e.offsetY) })
    c.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.pointerType !== 'touch' && !this.ui.touch.active) this._quick(e.offsetX, e.offsetY) })
    c.addEventListener('wheel', (e) => { e.preventDefault(); this._zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0024), e.offsetX, e.offsetY) }, { passive: false })
    this.query.addEventListener('input', () => this._search())
    this.query.addEventListener('focus', () => this._search())
    this.query.addEventListener('keydown', (e) => this._typing(e))
    // a click with the mouse must not leave a button behind that answers to Enter
    this.el.addEventListener('click', (e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() })
    this._press = (e) => { if (!(e.target instanceof HTMLInputElement) && PAN[e.code] && !e.ctrlKey && !e.metaKey) this.held.add(e.code) }
    this._lift = (e) => this.held.delete(e.code)
    this.layer = {
      el: this.el, move() {}, pick: () => this._pick(), back: () => this._back(), tab: (d) => this._zoomBy(d > 0 ? 1.7 : 1 / 1.7), digit: (n) => { if (NEAR[n - 1]) this.nearest(NEAR[n - 1]) },
      key: (code) => {
        if (code === 'KeyM') this.close()
        else if (code === 'KeyC') this.centre(true)
        else if (code === 'KeyF' || code === 'Slash') setTimeout(() => this.query.focus())
        else if (code === 'KeyL') this.panel.fold(!this.panel.shut)
        else if (code === 'KeyR') this._quick()
        else if (code === 'KeyX' || code === 'Delete') this._markHere()
        else if (code === 'Equal' || code === 'NumpadAdd') this._zoomBy(1.7)
        else if (code === 'Minus' || code === 'NumpadSubtract') this._zoomBy(1 / 1.7)
      },
    }
    this.relang()
  }

  // ---- for the rest of the game
  setRoute(points) { this.ui.minimap.setRoute(points) }
  toggle() { this.isOpen ? this.close() : this.open() }
  redraw() { this.wake(true) }
  // lists: the signs changed too, not only the ground
  wake(lists) { this.dirty = this.stale = true; if (lists) this.seenV = -1 }
  // the city behind the map need not be drawn while this is true
  get covers() { return this.isOpen && !!this.drawn }

  relang() { forget(); this.names.clear(); this.lay = null; this.panel.relang(); this.wake(true); if (this.sel) this._card(true) }

  open() {
    if (this.isOpen) return
    this.isOpen = true
    this.drawn = false
    this.el.hidden = false
    if (document.pointerLockElement) document.exitPointerLock()
    this.state.load()
    loadKinds().then(() => { if (this.isOpen) this.wake(true) })   // the names of the kinds of rooms
    this.at = null
    this.ptrs.clear(); this.held.clear()
    this.vel.x = this.vel.y = 0
    this.fly = this.zoom = this.mouse = null
    this._select(null)
    this._aim(false)
    this.keys.hidden = this.ui.touch.active
    if (!this.panel.shut && matchMedia('(max-width: 1100px), (max-height: 520px)').matches) this.panel.fold(true, false)
    this._size()
    this._measure()
    this.view.k = clamp(Math.min(this.W, this.H) / 1050, this._fit(), 1.1)
    this.centre()
    this.ui.nav.push(this.layer)
    window.addEventListener('keydown', this._press, true)
    window.addEventListener('keyup', this._lift, true)
    this.ui.touch.refresh()
    this.ui.emit('mapToggle', { open: true })
    this.wake(true)
    let last = performance.now()
    const loop = (now) => {
      if (!this.isOpen) return
      this._raf = requestAnimationFrame(loop)
      this._frame(now, Math.min(0.05, (now - last) / 1000))
      last = now
    }
    this._raf = requestAnimationFrame(loop)
  }

  close() {
    if (!this.isOpen) return
    this.isOpen = false
    this.drawn = false
    cancelAnimationFrame(this._raf)
    clearTimeout(this.rest)
    this.query.value = ''
    this._search()
    this.query.blur()
    this.el.hidden = true
    this.ui.nav.remove(this.layer)
    window.removeEventListener('keydown', this._press, true)
    window.removeEventListener('keyup', this._lift, true)
    this.ui.minimap.wake()
    this.ui.touch.refresh()
    this.ui.emit('mapToggle', { open: false })
  }

  // ---- the view
  _bounds() {
    const s = this.ui.minimap.state
    return this.state.tiles.atlas || this.ui.minimap.bounds || { minX: s.x - 800, maxX: s.x + 800, minZ: s.z - 800, maxZ: s.z + 800 }
  }
  _fit() { const b = this._bounds(); return Math.min((this.W - this.box.r) / (b.maxX - b.minX), (this.H - this.box.t) / (b.maxZ - b.minZ)) * 0.97 || 0.2 }
  _size() {
    const c = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, hh = c.clientHeight
    if (!w || !hh) return
    if (this.W === w && this.H === hh && this.dpr === dpr) return
    if (this.dpr !== dpr) forget()
    this.W = w; this.H = hh; this.dpr = dpr
    c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr)
    const M = this.M = Math.round(Math.max(w, hh) * 0.12), g = this.base
    g.width = Math.round((w + M * 2) * dpr); g.height = Math.round((hh + M * 2) * dpr)
    g.style.cssText = `left:${-M}px;top:${-M}px;width:${w + M * 2}px;height:${hh + M * 2}px`
    this.pic = null
    this.lay = null
    this._measure()
    this.dirty = true
  }
  // how far the panels reach over the map
  _measure() {
    if (!this.isOpen) return
    const o = this.canvas.getBoundingClientRect(), b = this.box
    b.t = this.head.getBoundingClientRect().bottom - o.top
    this.lay = null
    b.r = this.panel.shut ? 0 : o.right - this.panel.el.getBoundingClientRect().left
    b.l = this.card.hidden || this.W < 700 ? 0 : this.card.getBoundingClientRect().right - o.left
    this.el.style.setProperty('--pr', b.r + 'px')
  }

  // A side of the city that fits in the free part of the screen stays in its middle; the closer, the further one can go.
  _limit(v = this.view) {
    const b = this._bounds(), q = this.box
    v.k = clamp(v.k, this._fit(), TOPK)
    const side = (at, lo, hi, view, shift) => { const u = view / (hi - lo), half = ((hi - lo) / 2) * Math.max(0, 1 - u * u), m = (lo + hi) / 2 + shift; return clamp(at, m - half, m + half) }
    v.x = side(v.x, b.minX, b.maxX, (this.W - q.r) / v.k, q.r / 2 / v.k)
    v.z = side(v.z, b.minZ, b.maxZ, (this.H - q.t) / v.k, -q.t / 2 / v.k)
    return v
  }
  _world(px, py) { const v = this.view; return { x: v.x + (px - this.W / 2) / v.k, z: v.z + (py - this.H / 2) / v.k } }
  _screen(x, z) { const v = this.view; return [this.W / 2 + (x - v.x) * v.k, this.H / 2 + (z - v.z) * v.k] }

  centre(slow) {
    const s = this.ui.minimap.state
    if (slow) return this.flyTo(s.x, s.z, Math.max(this.view.k, 1))
    this.view.x = s.x; this.view.z = s.z
    this._limit()
    this.dirty = true
  }

  // the middle of what the panels leave free
  flyTo(x, z, k = this.view.k) {
    const b = this.box, to = { x: 0, z: 0, k: clamp(k, this._fit(), TOPK) }
    to.x = x + (b.r - b.l) / 2 / to.k; to.z = z - b.t / 2 / to.k
    this._limit(to)
    this.vel.x = this.vel.y = 0; this.zoom = null
    this.fly = { from: { ...this.view }, to, at: 0 }
  }

  _zoomBy(f, px = this.W / 2, py = this.H / 2) {
    this.fly = null
    this.zoom = { k: clamp((this.zoom?.k || this.view.k) * f, this._fit(), TOPK), px, py }
    this.dirty = true
  }
  _zoomAt(k, px, py) {
    const w = this._world(px, py), v = this.view
    v.k = clamp(k, this._fit(), TOPK)
    v.x = w.x - (px - this.W / 2) / v.k; v.z = w.z - (py - this.H / 2) / v.k
    this._limit()
  }

  // returns true while something moves
  _step(dt) {
    const v = this.view, F = this.fly
    let on = false
    if (F) {
      F.at = Math.min(1, F.at + dt / 0.55)
      const e = F.at < 0.5 ? 4 * F.at ** 3 : 1 - (-2 * F.at + 2) ** 3 / 2
      v.k = Math.exp(Math.log(F.from.k) + (Math.log(F.to.k) - Math.log(F.from.k)) * e)
      v.x = F.from.x + (F.to.x - F.from.x) * e; v.z = F.from.z + (F.to.z - F.from.z) * e
      if (F.at >= 1) this.fly = null
      on = true
    }
    if (this.zoom) {
      const q = this.zoom, d = Math.log(q.k / v.k)
      if (Math.abs(d) < 0.002) { this._zoomAt(q.k, q.px, q.py); this.zoom = null } else this._zoomAt(v.k * Math.exp(d * (1 - Math.exp(-dt * 15))), q.px, q.py)
      on = true
    }
    let dx = 0, dy = 0
    for (const c of this.held) { dx += PAN[c][0]; dy += PAN[c][1] }
    const pad = this._pad()
    if (pad) { dx += pad.x; dy += pad.y; if (pad.z) { this._zoomAt(v.k * Math.exp(pad.z * dt * 2), this.W / 2, this.H / 2); this._aim(true); on = true } }
    if (dx || dy) {
      const l = Math.max(1, Math.hypot(dx, dy)), s = 850
      this.fly = null; this._aim(true)
      this.vel.x += (-dx / l * s - this.vel.x) * Math.min(1, dt * 12); this.vel.y += (-dy / l * s - this.vel.y) * Math.min(1, dt * 12)
    } else if (!this.ptrs.size) { const f = Math.exp(-dt * 5); this.vel.x *= f; this.vel.y *= f }
    if (!this.ptrs.size && Math.hypot(this.vel.x, this.vel.y) > 6) {
      v.x -= this.vel.x * dt / v.k; v.z -= this.vel.y * dt / v.k
      this._limit()
      on = true
    }
    return on
  }

  _pad() {
    const list = navigator.getGamepads?.() || []
    let p = null
    for (const g of list) if (g?.connected) { p = g; break }
    if (!p || this.ui.nav.stack[this.ui.nav.stack.length - 1] !== this.layer) return null
    const dead = (n) => (Math.abs(n) > 0.18 ? n : 0), b = (i) => p.buttons[i]?.value || (p.buttons[i]?.pressed ? 1 : 0)
    return { x: dead(p.axes[0] || 0) + dead(p.axes[2] || 0) + b(15) - b(14), y: dead(p.axes[1] || 0) + dead(p.axes[3] || 0) + b(13) - b(12), z: b(7) - b(6) }
  }

  // the cross in the middle, for keys and gamepad
  _aim(on) { if (this.aiming === on) return; this.aiming = on; this.cross.hidden = !on; if (on) this.mouse = null }

  // ---- pointer
  _down(e) {
    if (e.button > 0) return
    this.canvas.setPointerCapture(e.pointerId)
    this._aim(false)
    if (document.activeElement === this.query) this.query.blur()
    this.fly = this.zoom = null
    this.vel.x = this.vel.y = 0
    this.moved = this.ptrs.size ? 99 : 0
    this.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY, t: performance.now() })
    clearTimeout(this.rest)
    if (e.pointerType === 'touch' && this.ptrs.size === 1) this.rest = setTimeout(() => { if (this.ptrs.size === 1 && this.moved < 8) { this.moved = 99; navigator.vibrate?.(15); this._quick(e.offsetX, e.offsetY) } }, HOLD)
  }

  _move(e) {
    const p = this.ptrs.get(e.pointerId)
    if (!p) { if (e.pointerType !== 'touch') { this.mouse = { x: e.offsetX, y: e.offsetY }; this._aim(false); this.look = true } return }
    const dx = e.offsetX - p.x, dy = e.offsetY - p.y, now = performance.now(), v = this.view
    if (this.ptrs.size === 2) {
      const o = [...this.ptrs.entries()].find(([id]) => id !== e.pointerId)[1]
      const before = Math.hypot(p.x - o.x, p.y - o.y), after = Math.hypot(e.offsetX - o.x, e.offsetY - o.y)
      if (before > 8) this._zoomAt(v.k * after / before, (e.offsetX + o.x) / 2, (e.offsetY + o.y) / 2)
      v.x -= dx / 2 / v.k; v.z -= dy / 2 / v.k
      this.vel.x = this.vel.y = 0
    } else {
      this.moved += Math.hypot(dx, dy)
      if (this.moved > 7) {
        v.x -= dx / v.k; v.z -= dy / v.k
        const s = Math.max(0.004, (now - p.t) / 1000), f = Math.min(1, s * 22)
        this.vel.x += (dx / s - this.vel.x) * f; this.vel.y += (dy / s - this.vel.y) * f
        this.canvas.classList.add('nv-drag')
        this._hover(null)
      }
    }
    p.x = e.offsetX; p.y = e.offsetY; p.t = now
    this._limit()
    this.dirty = true
  }

  _up(e, ok) {
    clearTimeout(this.rest)
    const p = this.ptrs.get(e.pointerId)
    if (!p) return
    this.ptrs.delete(e.pointerId)
    this.canvas.classList.remove('nv-drag')
    if (performance.now() - p.t > 70) this.vel.x = this.vel.y = 0
    if (this.ptrs.size || this.moved > 7) return
    this.vel.x = this.vel.y = 0
    if (ok) this._tap(e.offsetX, e.offsetY, e.pointerType === 'touch' ? 24 : 15)
  }

  _hit(px, py, reach = 15) {
    let best = null, bd = reach
    for (const s of [...this.signs, ...this.free]) {
      if (s.b && MINOR.has(s.b.kind) && this.view.k < NEARK) continue
      const [x, y] = this._screen(s.x, s.z), up = s.b?.kind === 'pin' || s.b?.kind === 'waypoint' ? 12 : 0
      const d = Math.hypot(x - px, y - up - py) - (s.all ? 5 : 0) - (s.b && TOP.has(s.b.kind) ? 3 : 0)
      if (d < bd) { bd = d; best = s }
    }
    return best
  }

  _tap(px, py, reach) {
    const s = this._hit(px, py, reach)
    if (s?.all) return this._group(s)
    if (s) return this._select(s.b)
    const w = this._world(px, py), b = this._bounds()
    if (w.x < b.minX || w.x > b.maxX || w.z < b.minZ || w.z > b.maxZ) return this._select(null)
    this._select({ sort: 'spot', x: w.x, z: w.z })
  }

  // several signs in one badge: closer until they part, or a list when they never will
  _group(s) {
    let r = 0
    for (const b of s.all) r = Math.max(r, Math.hypot(b.x - s.x, b.z - s.z))
    if (r * TOPK < 34 || this.view.k > TOPK * 0.9) return this._select({ all: s.all, x: s.x, z: s.z, sort: 'group' })
    const mx = s.all.reduce((n, b) => n + b.x, 0) / s.all.length, mz = s.all.reduce((n, b) => n + b.z, 0) / s.all.length
    // no closer than it takes to part them
    const fit = Math.min(this.W, this.H) * 0.28 / r, apart = this.r * 2.5 * 0.8 / r
    this.flyTo(mx, mz, clamp(Math.min(fit, Math.max(apart, this.view.k * 2.2)), this.view.k * 1.6, TOPK))
  }

  // a route at once: under the mouse, or under the cross
  _quick(px, py) {
    if (px === undefined) { const q = this.aiming || !this.mouse ? { x: this.W / 2, y: this.H / 2 } : this.mouse; if (this.sel && !this.sel.b.all) return this._way(this.sel.b); px = q.x; py = q.y }
    const s = this._hit(px, py), w = s && !s.all ? s.b : { sort: 'spot', ...this._world(px, py) }
    this._way(w)
    this._select(w.kind === 'waypoint' ? null : w)
  }
  _way(b) { const w = this.state.game?.waypoint; if (w && Math.hypot(w.x - b.x, w.z - b.z) < 2) this.state.clearWay(); else this.state.setWay(b.x, b.z); if (!this.state.game) this.fake = { x: b.x, z: b.z }; this.wake(true) }
  _markHere() {
    const q = this.aiming || !this.mouse ? { x: this.W / 2, y: this.H / 2 } : this.mouse, b = this.sel?.b || this._hit(q.x, q.y)?.b || { sort: 'spot', ...this._world(q.x, q.y) }
    this._mark(b)
  }
  _mark(b) {
    if (b.pin) { this.state.dropPin(b.pin); this._select(null); return }
    const p = this.state.addPin(b.x, b.z)
    if (!p) return this.ui.hud.notify(t('map.marks.full'), 'warn')
    this._select(this.state.pinBlips().find((q) => q.pin === p))
  }

  _pick() {
    if (this.sel) { this.card.querySelector('.nv-btn, .nv-mapone')?.click(); return }
    const q = this.aiming || !this.mouse ? { x: this.W / 2, y: this.H / 2 } : this.mouse
    this._tap(q.x, q.y, 22)
  }
  _back() { if (this.sel) this._select(null); else this.close() }

  // ---- finding things
  goTo(b, zoom) { this._select(b); this.flyTo(b.x, b.z, zoom || Math.max(this.view.k, b.zoom || 2.2)) }
  _near(kind, also) { const s = this.ui.minimap.state; return this.items.filter((b) => (b.kind === kind || b.kind === also) && !b.done).map((b) => ({ b, d: Math.hypot(b.x - s.x, b.z - s.z) })).sort((p, q) => p.d - q.d).map((q) => q.b) }
  nearest(kind) {
    const l = this._near(kind, kind === 'food' ? 'cafe' : '')
    if (!l.length) return this.ui.hud.notify(t('map.near.none'), 'info')
    if (this.state.hidden.has(l[0].kind)) this.state.setKind(l[0].kind, true)
    this.goTo(l[0])
  }
  // every press goes on to the next one of that kind, the nearest first
  stepKind(kind) {
    const l = this._near(kind)
    if (!l.length) return
    if (this.state.hidden.has(kind)) this.state.setKind(kind, true)
    if (this.at?.kind !== kind) this.at = { kind, i: -1 }
    this.at.i = (this.at.i + 1) % l.length
    this.at.of = l.length
    this.panel.update(this.items)
    this.goTo(l[this.at.i])
  }

  _search() {
    const q = this.query.value, on = !!q.trim()
    this.wipe.hidden = !q
    clear(this.found)
    this.results = on ? this.info.find(q, this.items) : []
    this.found.hidden = !on
    this.pickN = 0
    if (!on) return
    if (!this.results.length) { this.found.append(h('li.mapnone', { t: 'map.nothing' })); return }
    this.results.forEach(({ b, d }, i) => {
      const cv = b.sort ? h('i', null, icon(b.sort === 'street' ? 'map' : b.sort === 'district' ? 'property' : 'pin')) : h('canvas', { width: 40, height: 40 })
      if (!b.sort) drawBlip(cv.getContext('2d'), b.kind, 20, 20, 12, b.color)
      this.found.append(h('li', null, h('button', { type: 'button', tabindex: -1, class: i ? '' : 'nv-on', on: { click: () => this._take(b) } }, cv, h('span', null, b.label), h('em', null, this.info.kindName(b)), h('b', null, metres(d)))))
    })
  }
  _take(b) {
    this.query.value = ''
    this._search()
    this.query.blur()
    if (!b.sort && this.state.hidden.has(b.kind)) this.state.setKind(b.kind, true)
    this.goTo(b)
  }
  _typing(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (this.query.value) { this.query.value = ''; this._search() } else this.query.blur(); return }
    const n = this.results?.length
    if (!n) return
    if (e.key === 'Enter') { e.preventDefault(); return this._take(this.results[this.pickN].b) }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const l = [...this.found.querySelectorAll('button')]
    l[this.pickN].classList.remove('nv-on')
    this.pickN = (this.pickN + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
    l[this.pickN].classList.add('nv-on')
    const a = l[this.pickN], f = this.found
    if (a.offsetTop < f.scrollTop) f.scrollTop = a.offsetTop
    else if (a.offsetTop + a.offsetHeight > f.scrollTop + f.clientHeight) f.scrollTop = a.offsetTop + a.offsetHeight - f.clientHeight
  }

  // ---- the card
  _select(b) {
    this.sel = b ? { b, key: b.all ? 'all' : keyOf(b) } : null
    this._hover(null)
    this.card.hidden = !b
    this.sig = ''
    if (b) this._card(true)
    this._measure()
    this.lay = null
    this.dirty = true
  }

  _card(force) {
    const b = this.sel.b, C = this.card
    if (b.all) {
      if (!force) return
      clear(C)
      C.append(h('header', null, h('div', null, h('h3', null, t('map.group', { n: b.all.length })), h('p', null, this.info.district(b.x, b.z))), this._shut()))
      C.append(h('div.maplist', null, b.all.slice(0, 12).map((q) => { const cv = h('canvas', { width: 40, height: 40 }); drawBlip(cv.getContext('2d'), q.kind, 20, 20, 12, q.color); return h('button.mapone', { type: 'button', on: { click: () => this._select(q) } }, cv, h('span', null, this.info.place(q)?.name || q.label || this.info.kindName(q)), h('em', null, this.info.kindName(q))) }), b.all.length > 12 ? h('p', null, t('map.more', { n: b.all.length - 12 })) : null))
      return
    }
    const I = this.info.of(b), w = this.state.game?.waypoint || this.fake, going = !!w && Math.hypot(w.x - b.x, w.z - b.z) < 2
    const sig = JSON.stringify([I, going, b.pin?.c])
    if (!force && sig === this.sig) return
    this.sig = sig
    const at = C.contains(document.activeElement) ? [...C.querySelectorAll('button')].indexOf(document.activeElement) : -1
    clear(C)
    const cv = h('canvas', { width: 56, height: 56 })
    if (b.sort) cv.hidden = true
    else drawBlip(cv.getContext('2d'), b.kind, 28, 28, 17, b.color)
    C.append(h('header', null, cv, h('div', null, h('h3', null, I.title), h('p', null, I.kind + (I.where ? ' \u00b7 ' + I.where : ''))), this._shut()))
    C.append(h('ul', null, I.lines.map((l) => h('li', { class: l.tone && l.tone[0] !== '#' ? 'nv-' + l.tone : '', style: l.tone?.[0] === '#' ? '--c:' + l.tone : undefined }, icon(l.icon), h('span', null, l.text)))))
    if (b.pin) C.append(h('div.mapcols', null, PIN_COLOURS.map((c, i) => h('button', { type: 'button', 'aria-label': t('map.colour', { n: i + 1 }), 'aria-pressed': String(i === b.pin.c), style: 'background:' + c, on: { click: () => { b.pin.c = i; b.color = c; this.state._pinned(); this._card(true) } } }))))
    if (b.kind !== 'player') C.append(h('footer', null,
      h('button.btn' + (going ? '' : '.primary'), { type: 'button', on: { click: () => { this._way(b); this._card(true) } } }, icon(going ? 'close' : 'pin'), h('span', { t: going ? 'map.unroute' : 'map.route' })),
      h('button.btn', { type: 'button', on: { click: () => this._mark(b) } }, icon(b.pin ? 'bin' : 'plus'), h('span', { t: b.pin ? 'map.unmark' : 'map.mark' }))))
    if (at >= 0) C.querySelectorAll('button')[at]?.focus()
  }
  _shut() { return h('button.mapx', { type: 'button', aria: 'common.close', on: { click: () => this._select(null) } }, icon('close')) }

  // the small one beside what is pointed at
  _hover(s) {
    if (this.over?.id === s?.id) return
    this.over = s
    this.dirty = true
    this.canvas.classList.toggle('nv-point', !!s)
    if (!s || (this.sel && s.b && keyOf(s.b) === this.sel.key)) { this.tip.hidden = true; return }
    clear(this.tip)
    if (s.all) {
      const n = new Map()
      for (const b of s.all) n.set(b.kind, (n.get(b.kind) || 0) + 1)
      this.tip.append(h('b', null, t('map.group', { n: s.all.length })), h('span', null, [...n].slice(0, 5).map(([k, c]) => c + ' ' + t('map.kind.' + k).toLowerCase()).join(', ')))
    } else {
      const I = this.info.of(s.b)
      this.tip.append(h('b', null, I.title), h('span', null, I.kind + (I.where ? ' \u00b7 ' + I.where : '')), ...I.lines.slice(0, 3).map((l) => h('em', { class: l.tone && l.tone[0] !== '#' ? 'nv-' + l.tone : '' }, l.text)))
    }
    this.tip.hidden = false
    this.tw = this.tip.offsetWidth; this.th = this.tip.offsetHeight
  }
  _placeTip() {
    if (this.tip.hidden || !this.over) return
    const [x, y] = this._screen(this.over.x, this.over.z), R = this.W - this.box.r
    const px = x + 18 + this.tw > R - 8 ? x - 18 - this.tw : x + 18, py = clamp(y - this.th / 2, this.box.t + 6, this.H - this.th - 8)
    this.tip.style.transform = `translate(${Math.round(px)}px,${Math.round(py)}px)`
  }

  // ---- what is on the map
  _lists() {
    const mm = this.ui.minimap, S = this.state, g = S.game, out = []
    const teams = new Map()
    if (g?.remotePlayers) for (const p of g.remotePlayers.values()) teams.set(p.name, p.team)
    const way = g ? g.waypoint : this.fake
    for (const b of mm.state.blips || []) {
      if (b.kind === 'player' || (b.kind === 'waypoint' && (g || way))) continue
      const q = { ...b }
      if ((b.kind === 'mate' || b.kind === 'enemy') && b.label && teams.get(b.label)) { q.team = teams.get(b.label); q.color = TEAM[q.team] }
      q.own = S.on('own') && this.info.owned(b)
      out.push(q)
    }
    if (way) out.push({ x: way.x, z: way.z, kind: 'waypoint', label: t('map.kind.waypoint') })
    out.push(...S.pinBlips())
    const P = g?.activities?.packages
    if (S.on('found') && P?.progress?.packages) for (const p of P.list) if (P.progress.packages.has(p.i)) out.push({ x: p.x, z: p.z, kind: 'collectible', done: true, label: t('map.kind.collectible') })
    // a business of the player's own has two signs: the one that says what it is, with the golden edge, will do
    const spot = (b) => Math.round(b.x) + ',' + Math.round(b.z), taken = new Set()
    for (const b of out) if (PLACE.has(b.kind) && b.kind !== 'property') taken.add(spot(b))
    for (let i = out.length - 1; i >= 0; i--) if (out[i].kind === 'property' && taken.has(spot(out[i]))) out.splice(i, 1)
    this.items = out
    const merge = [], free = []
    for (const b of out) if (S.shows(b) || (b.done && S.on('found')) || (b.own && S.on('own'))) (PLACE.has(b.kind) && b.edge !== true ? merge : free).push(b)
    this.free = free.sort((p, q) => rank(p.kind) - rank(q.kind)).map((b) => ({ id: keyOf(b), b, x: b.x, z: b.z }))
    const sig = merge.map((b) => keyOf(b) + (b.own ? 'o' : '')).join()
    if (sig !== this.msig) { this.msig = sig; this.merge = merge.sort((p, q) => rank(q.kind) - rank(p.kind)); this.lay = null }
    if (this.sel && !this.sel.b.sort) {
      const b = out.find((q) => keyOf(q) === this.sel.key)
      if (b) this.sel.b = b
      else if (this.sel.b.pin || this.sel.b.kind === 'waypoint') this._select(null)
    }
    this.panel.update(out)
  }

  // Which signs share a badge at this scale, and where the names go.
  _layout(now) {
    const k = this.view.k, r = this.r, D = r * 2.5, list = [], key = this.sel?.key
    for (const b of this.merge || []) {
      if (k < showsFrom(b.kind) && !b.own && b.kind !== this.at?.kind && keyOf(b) !== key) continue
      const x = b.x * k, y = b.z * k
      let to = null, bd = D
      for (const s of list) { const d = Math.max(Math.abs(s.x * k - x), Math.abs(s.z * k - y)); if (d < bd) { bd = d; to = s } }
      if (to) (to.all ||= [to.b]).push(b)
      else list.push({ id: keyOf(b), b, x: b.x, z: b.z })
    }
    for (const s of list) if (s.all) { s.id = 'g' + s.all.length + s.id; s.cols = [...new Set(s.all.map((b) => COLOURS[b.kind]))].slice(0, 6) }
    this.signs = list
    const chosen = this.sel?.key, name = (b) => (b.done ? '' : this.info.place(b)?.name || b.label)
    const signs = list.map((s) => ({ x: s.x, z: s.z, r: r * (s.id === chosen ? 2.1 : s.all ? 1.5 : 1.3), name: s.all ? '' : name(s.b), show: s.id === chosen ? 2 : k > 2 || (s.b.own && k > 0.5) || (s.b.kind === 'story' && k > 0.9) ? 1 : 0 }))
    for (const s of this.free) if (!MINOR.has(s.b.kind)) signs.push({ x: s.x, z: s.z, r: r * 1.2, name: s.b.kind === 'waypoint' || s.b.kind === 'police' ? '' : s.b.label || '', show: s.b.kind === 'mate' || s.b.kind === 'enemy' || s.id === chosen ? 2 : k > 0.8 ? 1 : 0 })
    const me = this.ui.minimap.state
    signs.push({ x: me.x, z: me.z, r: r * 1.3 })
    if (this.sel?.b.sort && this.sel.b.sort !== 'group') signs.push({ x: this.sel.b.x, z: this.sel.b.z, r: 14, name: this.sel.b.label || '', show: 2 })
    const next = new Map(layout(this.state.tiles.atlas, k, signs, this.dpr, this.W - this.box.r < 900 || this.H < 560).map((l) => [l.id, l]))
    for (const [id, l] of next) { const o = this.names.get(id); l.o = o ? o.o : this.drawn ? 0 : 1; l.up = true; this.names.set(id, l) }
    for (const [id, l] of this.names) if (!next.has(id)) l.up = false
    this.lay = { k, at: now, x: me.x, z: me.z }
    this.panel.scale(k)
  }

  _frame(now, dt) {
    const mm = this.ui.minimap
    if ((this.sizeN = (this.sizeN || 0) + 1) % 20 === 1) this._size()
    if (!this.W) return
    const t0 = performance.now(), moving = this._step(dt)
    this.r = clamp(Math.min(this.W, this.H) * 0.0135, 8.5, 12)
    if (this.seenV !== mm.version) { this.seenV = mm.version; this._lists(); this.dirty = true; this._sky() }
    if (now - (this.slow || 0) > 500) { this.slow = now; if (this.sel) this._card(); this._wayText() }
    let L = this.lay
    if (L && Math.hypot(L.x - mm.state.x, L.z - mm.state.z) * this.view.k > 14) L = null
    if (!L || (Math.abs(Math.log(L.k / this.view.k)) > 0.015 && now - L.at > (moving ? 150 : 0))) { this._layout(now); this.dirty = true }
    if (this.tv !== this.state.tiles.version) { this.tv = this.state.tiles.version; this.dirty = this.stale = true }
    if (this.look || moving) { this.look = false; this._point() }
    let fading = false
    for (const [id, l] of this.names) {
      const to = l.up ? 1 : 0
      if (l.o === to) { if (!to) this.names.delete(id); continue }
      l.o = to ? Math.min(1, l.o + dt * 6) : Math.max(0, l.o - dt * 9)
      fading = true
    }
    const flash = Math.floor(now / 100)      // signs that pulse, areas that flash
    const settle = this.went && !moving
    this.went = moving
    if (!moving && !settle && !this.dirty && !fading && (flash === this.fl || !this._lively())) return
    if (flash !== this.fl && this.state.flashes(true)) this.stale = true
    this.fl = flash
    this.dirty = false
    this._ground(now, moving)
    this._draw(now)
    this.drawn = true
    const ms = performance.now() - t0
    this.ms += (ms - this.ms) * 0.1
    if (this.log) this.log.push(ms)
  }
  _lively() { return this.state.flashes(true) || this.free.some((s) => s.b.kind === 'objective' || s.b.kind === 'police') || !!this.sel }

  // what lies under the mouse or the cross
  _point() {
    const q = this.aiming ? { x: this.W / 2, y: this.H / 2 } : this.mouse
    if (!q || this.ptrs.size) { if (!q) this.read.textContent = ''; return }
    this._hover(this._hit(q.x, q.y, this.aiming ? 22 : 15))
    const w = this._world(q.x, q.y), zone = this.info.district(w.x, w.z), street = this.state.tiles.streetAt(w.x, w.z, 30)
    const text = [zone, street].filter(Boolean).join(', ') + '   ' + Math.round(w.x) + ', ' + Math.round(w.z)
    if (text !== this.rt) { this.rt = text; this.read.textContent = text }
  }

  _sky() {
    const g = this.state.game, wx = g?.weather?.state, clock = g?.sky?.clock || '', hour = parseInt(clock, 10)
    if (this.ck !== clock) { this.ck = clock; this.clock.textContent = clock }
    const kind = wx ? (wx === 'clear' && (hour >= 20 || hour < 6) ? 'night' : wx) : ''
    if (this.wx === kind) return
    this.wx = kind
    clear(this.sky)
    if (!kind) return
    this.sky.append(icon('wx-' + kind))
    if (hasKey('hud.weather.' + wx)) this.sky.setAttribute('aria-label', t('hud.weather.' + wx))
  }
  _wayText() {
    const w = this.state.way, on = !!w.goal?.own
    if (this.route.hidden === on) this.route.hidden = !on
    if (on) { const s = metres(w.left) + ', ' + minutes(w.time); if (s !== this.wt) { this.wt = s; this.routeTx.textContent = s } }
  }

  _ground(now, moving) {
    const { view: v, W, H, M, dpr } = this, S = this.state
    let p = this.pic
    const runs = moving && Math.abs(Math.log(v.k / (this.lastK || v.k))) > 0.003
    this.lastK = v.k
    if (p) {
      const s = v.k / p.k, dx = Math.abs(p.x - v.x) * v.k, dz = Math.abs(p.z - v.z) * v.k
      const bare = (W / 2 + M) * s - dx < W / 2 || (H / 2 + M) * s - dz < H / 2
      const blur = Math.abs(Math.log(s)) > 0.004 && (!runs || s > 2)
      if (bare || blur || (p.quick && !runs) || (this.stale && (!moving || now - p.at > 160))) p = null
    }
    if (!p) {
      // on the way out the picture is made for where the view is going, so that it lasts
      const to = this.zoom?.k || this.fly?.to.k || v.k * 0.75
      const k = runs && to < v.k ? Math.max(to, v.k * 0.6, this._fit()) : v.k, ctx = this.bctx, w = W / 2 + M, hh = H / 2 + M
      S.tiles.quiet = runs
      this.stale = false
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = S.aerial ? this.ui.minimap.bg : SEA
      ctx.fillRect(0, 0, this.base.width, this.base.height)
      ctx.setTransform(k * dpr, 0, 0, k * dpr, (w - v.x * k) * dpr, (hh - v.z * k) * dpr)
      S.ground(ctx, v.x - w / k, v.z - hh / k, v.x + w / k, v.z + hh / k, k * dpr, 2.5 * dpr, now, true)
      S.routes(ctx, k * dpr, clamp(Math.min(W, H) * 0.008, 4, 7) * dpr)
      S.tiles.quiet = false
      p = this.pic = { x: v.x, z: v.z, k, at: now, quick: runs }
      this.paints = (this.paints || 0) + 1
    }
    if (this.stale) this.dirty = true
    const s = v.k / p.k
    this.base.style.transform = `translate(${(p.x - v.x) * v.k}px,${(p.z - v.z) * v.k}px) scale(${s})`
  }

  _draw(now) {
    const { ctx, view: v, W, H, dpr, r } = this, k = v.k
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.imageSmoothingEnabled = true

    const X = (x) => (W / 2 + (x - v.x) * k) * dpr, Y = (z) => (H / 2 + (z - v.z) * k) * dpr
    const lx = W * dpr + 200, ly = H * dpr + 60
    if (k >= NEARK) for (const s of this.free) if (MINOR.has(s.b.kind)) stamp(ctx, s.b, X(s.x), Y(s.z), r * dpr * 0.9, now)
    for (const l of this.names.values()) {
      const x = X(l.x) + l.dx * dpr, y = Y(l.z) + l.dy * dpr
      if (x < -200 || x > lx || y < -60 || y > ly) continue
      const w = word(l.text, l.style, dpr).cv
      ctx.globalAlpha = l.o
      if (l.a) {
        const c = Math.cos(l.a), s = Math.sin(l.a)
        ctx.setTransform(c, s, -s, c, x, y)
        ctx.drawImage(w, -w.width / 2, -w.height / 2)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      } else ctx.drawImage(w, Math.round(x - w.width / 2), Math.round(y - w.height / 2))
    }
    ctx.globalAlpha = 1

    const big = r * dpr, over = this.over?.id, key = this.sel?.key
    if (this.sel) this._ringAt(ctx, X(this.sel.b.x), Y(this.sel.b.z), big, now)
    const all = [...this.signs, ...this.free]
    for (const s of all) {
      if (s.b && MINOR.has(s.b.kind)) continue
      const x = X(s.x), y = Y(s.z)
      if (x < -40 || y < -40 || x > W * dpr + 40 || y > H * dpr + 40) continue
      const size = big * (s.id === over || s.id === key ? 1.25 : 1)
      if (s.all) this._badge(ctx, s, x, y, size)
      else stamp(ctx, s.b, x, y, size * (blipScale(s.b.kind) > 1 ? 0.92 : 1), now)
    }
    const me = this.ui.minimap.state
    drawBlip(ctx, 'player', X(me.x), Y(me.z), big * 1.25, null, Math.PI - me.heading)
    this._placeTip()

    // the scale bar
    let step = 1
    for (const n of [5, 10, 20, 50, 100, 200, 500, 1000, 2000]) if (n * k <= 130) step = n
    const wide = Math.round(step * k)
    if (this.sw !== wide) { this.sw = wide; this.scale.style.width = wide + 'px'; this.scaleTx.textContent = step >= 1000 ? step / 1000 + ' km' : step + ' m' }
  }

  // a dark disc with the number of signs in it, and a rim in their colours
  _badge(ctx, s, x, y, r) {
    const key = s.all.length + s.cols.join() + Math.round(r * 2), store = this.badges ||= new Map()
    let cv = store.get(key)
    if (!cv) {
      if (store.size > 300) store.clear()
      const R = r * 1.32
      cv = Object.assign(document.createElement('canvas'), { width: Math.ceil(R * 2.7), height: Math.ceil(R * 2.7) })
      const c = cv.getContext('2d'), m = cv.width / 2, n = s.cols.length
      c.fillStyle = 'rgba(8,6,28,.95)'; c.beginPath(); c.arc(m, m, R * 1.26, 0, TAU); c.fill()
      c.lineWidth = R * 0.26
      s.cols.forEach((col, i) => { c.strokeStyle = col; c.beginPath(); c.arc(m, m, R * 1.02, -Math.PI / 2 + (i / n) * TAU + (n > 1 ? 0.07 : 0), -Math.PI / 2 + ((i + 1) / n) * TAU - (n > 1 ? 0.07 : 0)); c.stroke() })
      c.fillStyle = '#fff'; c.font = `700 ${R * (s.all.length > 9 ? 1.05 : 1.2)}px Rajdhani, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillText(String(s.all.length), m, m + R * 0.08)
      store.set(key, cv)
    }
    ctx.drawImage(cv, x - cv.width / 2, y - cv.height / 2)
  }

  _ringAt(ctx, x, y, r, now) {
    const p = (now % 1400) / 1400
    ctx.lineWidth = 2.5 * this.dpr
    ctx.strokeStyle = '#ff2e93'; ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, TAU); ctx.stroke()
    ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#22e6ff'; ctx.beginPath(); ctx.arc(x, y, r * (1.9 + p * 1.5), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1
    if (this.sel.b.sort) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fill(); ctx.lineWidth = 2 * this.dpr; ctx.strokeStyle = '#0b0a24'; ctx.stroke() }
  }
}
