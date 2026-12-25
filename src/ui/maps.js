import { h, clamp, clear } from './dom.js'
import { t } from './i18n.js'
import { icon, GLYPHS } from './icons.js'

const TAU = Math.PI * 2
const BG = '#17123a'
export const COLOURS = {
  player: '#ffffff', mate: '#22e6ff', enemy: '#ff3b4e', objective: '#ffd02e', vehicle: '#c9c4ff',
  pickup: '#46f08a', shop: '#ff8a3d', police: '#4d8dff', waypoint: '#ff2e93',
  job: '#ffe14d', safehouse: '#7dffb0', garage: '#9cc4ff', property: '#cf9dff', ammo: '#ff9b52', clothes: '#ff8fc8', barber: '#ff6f7d', tattoo: '#b98cff', /* chars */
  food: '#ffc65c', race: '#ffffff', hospital: '#ff8791', policeStation: '#7fb0ff', collectible: '#5cf0ff', fuel: '#8ee6c9', story: '#ff7dbd',
  mall: '#ffa05c', vendor: '#ffe08a', fireStation: '#ff7a5c', site: '#f0b34a', roadworks: '#ff9d2e', weather: '#9fdcff', event: '#f39bff',
}
export const KINDS = Object.keys(COLOURS)
// Fixed places: drawn as a badge with an icon, and left off the minimap rim when out of range.
const PLACES = ['site', 'vendor', 'roadworks', 'collectible', 'fuel', 'food', 'clothes', 'barber', 'tattoo', 'property', 'race', 'fireStation', 'hospital', 'policeStation', 'garage', 'ammo', 'mall', 'shop', 'safehouse', 'event', 'weather', 'job', 'story']
const ORDER = ['vehicle', 'pickup', ...PLACES, 'mate', 'police', 'enemy', 'waypoint', 'objective', 'player']
const rank = (k) => ORDER.indexOf(k)
const MINOR = new Set(['vehicle', 'pickup'])
const PLACE = new Set(PLACES)
const RIM = new Set(['job', 'story', 'mate', 'police', 'enemy', 'waypoint', 'objective'])
const onRim = (b) => b.edge ?? RIM.has(b.kind)
// What the filter buttons on the city map switch off. Everything else is always drawn.
export const FILTERS = {
  shops: ['shop', 'mall', 'ammo', 'clothes', 'barber', 'tattoo', 'food', 'fuel', 'vendor'], services: ['garage', 'hospital', 'policeStation', 'fireStation'],
  races: ['race'], jobs: ['job'], property: ['property', 'safehouse'], story: ['story'], works: ['site', 'roadworks'], events: ['weather', 'event'],
}
const FILTER_ICON = { shops: 'shop', services: 'hospital', races: 'race', jobs: 'job', property: 'property', story: 'story', works: 'roadworks', events: 'event' }
const FILTER_KEY = 'nv.mapfilter'
const filterOf = {}
for (const f in FILTERS) for (const k of FILTERS[f]) filterOf[k] = f

const blipScale = (kind) => (MINOR.has(kind) ? 0.85 : PLACE.has(kind) ? 1.2 : 1)
const paths = {}

// Each kind has its own shape, so colour is never the only cue.
export function drawBlip(ctx, kind, x, y, r, colour, angle = 0, time = 0) {
  const col = colour || COLOURS[kind] || '#fff'
  ctx.save()
  ctx.translate(x, y)
  ctx.lineJoin = 'round'
  ctx.lineWidth = r * 0.42
  ctx.strokeStyle = 'rgba(8,6,28,.95)'
  ctx.fillStyle = col
  ctx.beginPath()
  if (PLACE.has(kind)) ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.4)
  else switch (kind) {
    case 'player':
      ctx.rotate(angle)
      ctx.moveTo(0, -r * 1.5)
      ctx.lineTo(r * 1.05, r * 1.1)
      ctx.lineTo(0, r * 0.55)
      ctx.lineTo(-r * 1.05, r * 1.1)
      ctx.closePath()
      break
    case 'enemy':
      ctx.moveTo(0, r * 1.15)
      ctx.lineTo(r * 1.1, -r * 0.8)
      ctx.lineTo(-r * 1.1, -r * 0.8)
      ctx.closePath()
      break
    case 'objective': {
      const p = r * (1.25 + Math.sin(time / 220) * 0.12)
      ctx.moveTo(0, -p)
      ctx.lineTo(p, 0)
      ctx.lineTo(0, p)
      ctx.lineTo(-p, 0)
      ctx.closePath()
      break
    }
    case 'vehicle':
      ctx.roundRect(-r * 0.6, -r, r * 1.2, r * 2, r * 0.4)
      break
    case 'police':
      ctx.fillStyle = colour || (((time / 260) | 0) % 2 ? '#ff3b4e' : COLOURS.police)
      ctx.arc(0, 0, r, 0, TAU)
      break
    case 'waypoint':
      ctx.moveTo(0, r * 1.5)
      ctx.bezierCurveTo(-r * 0.5, r * 0.6, -r * 1.15, r * 0.1, -r * 1.15, -r * 0.55)
      ctx.arc(0, -r * 0.55, r * 1.15, Math.PI, 0)
      ctx.bezierCurveTo(r * 1.15, r * 0.1, r * 0.5, r * 0.6, 0, r * 1.5)
      ctx.closePath()
      break
    case 'pickup':
      ctx.arc(0, 0, r * 0.75, 0, TAU)
      break
    default:
      ctx.arc(0, 0, r, 0, TAU)
  }
  ctx.stroke()
  ctx.fill()
  if (PLACE.has(kind)) {
    const g = (r * 1.62) / 24
    ctx.fillStyle = '#12092a'
    ctx.scale(g, g)
    ctx.translate(-12, -12)
    ctx.fill(paths[kind] || (paths[kind] = new Path2D(GLYPHS[kind])), 'evenodd')
  } else if (kind === 'waypoint' || kind === 'police') {
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(0, kind === 'waypoint' ? -r * 0.55 : 0, r * 0.4, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

// The route lives in world units; the caller has already moved and turned the context.
function drawRoute(ctx, route, k, width) {
  ctx.save()
  ctx.scale(k, k)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.lineWidth = (width * 1.9) / k
  ctx.strokeStyle = 'rgba(8,6,28,.8)'
  ctx.stroke(route)
  ctx.lineWidth = width / k
  ctx.strokeStyle = '#ff4fa6'
  ctx.stroke(route)
  ctx.restore()
}

// ---- areas: police search, turf, race zones ----------------------------------------------------------------
// { x, z, r } or { polygon: [{ x, z }, ...] }, plus colour (one, or two that alternate), alpha, line (width, 0 for none),
// land (keep off the water), on ('both' | 'mini' | 'big'), label (big map only), kind (a blip kind: follows its filter).
const mid = (pts, k) => { let lo = Infinity; let hi = -Infinity; for (const p of pts) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]) } return (lo + hi) / 2 }

const shapeOf = (a) => {
  const p = new Path2D()
  if (a.polygon) {
    a.polygon.forEach((q, i) => (i ? p.lineTo(q.x, q.z) : p.moveTo(q.x, q.z)))
    p.closePath()
  } else p.arc(a.x, a.z, Math.max(0, a.r || 0), 0, TAU)
  return p
}

function paintArea(ctx, a, k, width, now) {
  const c = Array.isArray(a.colour) ? a.colour[Math.floor(now / 420) % a.colour.length] : a.colour || '#ffd02e'
  ctx.fillStyle = ctx.strokeStyle = c
  ctx.globalAlpha = a.alpha ?? 0.26
  ctx.fill(a._path)
  if (a.line !== 0) {
    ctx.globalAlpha = 0.9
    ctx.lineWidth = (width * (a.line || 1)) / k
    ctx.stroke(a._path)
  }
  ctx.globalAlpha = 1
}

function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = Math.round(canvas.clientWidth * dpr)
  const hh = Math.round(canvas.clientHeight * dpr)
  if (w && hh && (canvas.width !== w || canvas.height !== hh)) {
    canvas.width = w
    canvas.height = hh
  }
  return dpr
}

export class Minimap {
  constructor(ui) {
    this.ui = ui
    this.canvas = h('canvas.radarc')
    this.gps = h('b')
    this.gpsEl = h('div.gps', { hidden: true }, icon('pin'), this.gps)
    this.el = h('div.radar', null, this.canvas, this.gpsEl)
    this.ctx = this.canvas.getContext('2d')
    this.state = { x: 0, z: 0, heading: 0, blips: [] }
    this.img = null
    this.bounds = null
    this.bg = BG
    this.range = 95
    this._want = 95
    this._last = 0
    this.version = 0
    this.route = null
    this.areas = new Set()
    this._landV = 0
    this.hidden = new Set()
    try { for (const f of JSON.parse(localStorage.getItem(FILTER_KEY) || '[]')) if (FILTERS[f]) this.hidden.add(f) } catch { /* everything shown */ }
    new ResizeObserver(() => { this._last = 0; this._draw(performance.now()) }).observe(this.el)
  }

  setMap(image, bounds) {
    this.bounds = bounds
    const ready = (img) => {
      this.img = img
      this.bg = edgeColour(img)
      this._layer = null
      this._last = 0
      this._draw(performance.now())
      this.ui.bigMap?.redraw()
    }
    if (typeof image !== 'string') {
      if (image) ready(image)
      return
    }
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => { if (this._req === img) ready(img) }
    img.onerror = () => console.warn('[ui] map image failed to load')
    this._req = img
    img.src = image
  }

  // Returns a handle: set({ ...changes }) and remove().
  addArea(o) {
    const a = { ...o }
    a._path = shapeOf(a)
    this.areas.add(a)
    if (a.land) this._landV++
    return {
      set: (p) => {
        Object.assign(a, p)
        if ('x' in p || 'z' in p || 'r' in p || 'polygon' in p) a._path = shapeOf(a)
        if (a.land) this._landV++
      },
      remove: () => { if (this.areas.delete(a) && a.land) this._landV++ },
    }
  }

  // Areas in world units; the caller has already moved and turned the context.
  drawAreas(ctx, k, width, now, big) {
    if (!this.areas.size) return
    const skip = big ? 'mini' : 'big'
    let land = false
    ctx.save()
    ctx.scale(k, k)
    for (const a of this.areas) {
      if (a.on === skip || (a.kind && this.hidden.has(filterOf[a.kind]))) continue
      if (a.land && this.img && this.bounds) land = true
      else paintArea(ctx, a, k, width, now)
    }
    if (land) {
      const b = this.bounds
      ctx.drawImage(this._landLayer(skip), b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ)
    }
    ctx.restore()
  }

  // Land areas share one picture, cut out with the coast and made again only when one of them changes.
  _landLayer(skip) {
    const b = this.bounds
    const px = 0.25
    const l = this._layer ||= { mask: landMask(this.img, this.bg, Math.round((b.maxX - b.minX) * px), Math.round((b.maxZ - b.minZ) * px)) }
    const v = this._landV
    const s = l[skip] ||= { v: -1, cv: Object.assign(document.createElement('canvas'), { width: l.mask.width, height: l.mask.height }) }
    if (s.v === v) return s.cv
    s.v = v
    const c = s.cv.getContext('2d')
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, s.cv.width, s.cv.height)
    c.setTransform(px, 0, 0, px, -b.minX * px, -b.minZ * px)
    for (const a of this.areas) if (a.land && a.on !== skip && !(a.kind && this.hidden.has(filterOf[a.kind]))) paintArea(c, a, px, 1.5, 0)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalCompositeOperation = 'destination-in'
    c.drawImage(l.mask, 0, 0)
    c.globalCompositeOperation = 'source-over'
    return s.cv
  }

  // Switches a group of FILTERS on or off for both maps. A running job or race stays visible.
  setFilter(id, on) {
    if (on) this.hidden.delete(id)
    else this.hidden.add(id)
    this._landV++
    try { localStorage.setItem(FILTER_KEY, JSON.stringify([...this.hidden])) } catch { /* private mode */ }
    this._last = 0
    this._draw(performance.now())
    this.ui.bigMap?.redraw()
  }

  shows(b) { return b.edge === true || !this.hidden.has(filterOf[b.kind]) }

  // Widens the view as the vehicle gets faster.
  setSpeed(kmh) { this._want = 95 + clamp(kmh, 0, 180) * 0.75 }

  update(s) {
    this.state = s
    this.version++
    const now = performance.now()
    if (now - this._last > 30) this._draw(now)
  }

  // points: [{ x, z }, ...] in world metres, or null to clear.
  setRoute(points) {
    this.route = null
    if (points && points.length > 1) {
      const p = this.route = new Path2D()
      p.moveTo(points[0].x, points[0].z)
      for (let i = 1; i < points.length; i++) p.lineTo(points[i].x, points[i].z)
    }
    this._last = 0
    this._draw(performance.now())
  }

  relang() { this._last = 0; this._draw(performance.now()) }

  _draw(now) {
    const { ctx, canvas, state: s } = this
    const dpr = fitCanvas(canvas)
    const S = canvas.width
    if (!S || !canvas.clientWidth) return
    const dt = Math.min(200, now - this._last)
    this._last = now
    this.range += (this._want - this.range) * (1 - Math.exp(-dt / 500))
    const c = S / 2
    const R = c - 9 * dpr
    const k = R / this.range
    const a = Math.PI + s.heading
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    ctx.clearRect(0, 0, S, S)

    ctx.save()
    ctx.beginPath()
    ctx.arc(c, c, R, 0, TAU)
    ctx.clip()
    ctx.fillStyle = this.bg
    ctx.fillRect(0, 0, S, S)
    ctx.translate(c, c)
    ctx.rotate(a)
    if (this.img && this.bounds) {
      const b = this.bounds
      const iw = this.img.naturalWidth || this.img.width
      const ih = this.img.naturalHeight || this.img.height
      const px = iw / (b.maxX - b.minX)
      const pz = ih / (b.maxZ - b.minZ)
      const reach = this.range * 1.05
      const x0 = Math.max(b.minX, s.x - reach)
      const x1 = Math.min(b.maxX, s.x + reach)
      const z0 = Math.max(b.minZ, s.z - reach)
      const z1 = Math.min(b.maxZ, s.z + reach)
      if (x1 > x0 && z1 > z0) {
        ctx.drawImage(this.img, (x0 - b.minX) * px, (z0 - b.minZ) * pz, (x1 - x0) * px, (z1 - z0) * pz,
          (x0 - s.x) * k, (z0 - s.z) * k, (x1 - x0) * k, (z1 - z0) * k)
      }
    } else grid(ctx, s.x, s.z, k, R)
    ctx.translate(-s.x * k, -s.z * k)
    this.drawAreas(ctx, k, 2 * dpr, now, false)
    if (this.route) {
      drawRoute(ctx, this.route, k, Math.max(3 * dpr, S * 0.018))
    }
    ctx.restore()

    ctx.save()
    ctx.translate(c, c)
    const cone = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.62)
    cone.addColorStop(0, 'rgba(255,255,255,.42)')
    cone.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = cone
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, R * 0.62, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5)
    ctx.fill()
    ctx.restore()

    ctx.lineWidth = 7 * dpr
    ctx.strokeStyle = 'rgba(8,6,28,.85)'
    ctx.beginPath()
    ctx.arc(c, c, R, 0, TAU)
    ctx.stroke()
    const ring = ctx.createLinearGradient(0, 0, S, S)
    ring.addColorStop(0, '#22e6ff')
    ring.addColorStop(1, '#ff2e93')
    ctx.lineWidth = 2.5 * dpr
    ctx.strokeStyle = ring
    ctx.stroke()

    const br = Math.max(5.2 * dpr, S * 0.028)
    const list = s.blips || []
    for (const kind of ORDER) {
      if (kind === 'player') continue
      for (const b of list) {
        if (b.kind !== kind || !this.shows(b)) continue
        const dx = (b.x - s.x) * k
        const dz = (b.z - s.z) * k
        let x = dx * cos - dz * sin
        let y = dx * sin + dz * cos
        const d = Math.hypot(x, y)
        const edge = R - br * 0.4
        const out = d > edge
        if (out && !onRim(b)) continue
        if (out) { x *= edge / d; y *= edge / d }
        drawBlip(ctx, kind, c + x, c + y, br * blipScale(kind) * (out ? 0.8 : 1), b.color, 0, now)
      }
    }
    const nx = c + Math.sin(a) * R
    const ny = c - Math.cos(a) * R
    const nr = Math.max(7 * dpr, S * 0.04)
    ctx.fillStyle = '#0b0a24'
    ctx.beginPath()
    ctx.arc(nx, ny, nr, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = `700 ${nr * 1.5}px Rajdhani, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(t('hud.north'), nx, ny + nr * 0.1)

    drawBlip(ctx, 'player', c, c, br * 1.1, null, 0)
  }
}

// White where the map picture is not the colour of the sea.
function landMask(img, sea, w, hh) {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: hh })
  const c = cv.getContext('2d', { willReadFrequently: true })
  c.drawImage(img, 0, 0, w, hh)
  const [r, g, b] = (sea.match(/\d+/g) || []).map(Number)
  if (!sea.startsWith('rgb')) return cv
  try {
    const im = c.getImageData(0, 0, w, hh)
    const d = im.data
    for (let i = 0; i < d.length; i += 4) d[i + 3] = Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) > 26 ? 255 : 0
    c.putImageData(im, 0, 0)
  } catch { /* a picture from another site cannot be read: no coast then */ }
  return cv
}

function edgeColour(img) {
  try {
    const c = document.createElement('canvas')
    c.width = c.height = 1
    const x = c.getContext('2d')
    x.drawImage(img, 0, 0, 2, 2, 0, 0, 1, 1)
    const d = x.getImageData(0, 0, 1, 1).data
    return d[3] < 200 ? BG : `rgb(${d[0]},${d[1]},${d[2]})`
  } catch { return BG }
}

function grid(ctx, x, z, k, reach) {
  ctx.strokeStyle = 'rgba(140,120,255,.16)'
  ctx.lineWidth = 1
  const step = 50
  const n = Math.ceil(reach / k / step) + 1
  const ox = -(((x % step) + step) % step)
  const oz = -(((z % step) + step) % step)
  ctx.beginPath()
  for (let i = -n; i <= n; i++) {
    const gx = (ox + i * step) * k
    const gz = (oz + i * step) * k
    ctx.moveTo(gx, -reach * 1.5); ctx.lineTo(gx, reach * 1.5)
    ctx.moveTo(-reach * 1.5, gz); ctx.lineTo(reach * 1.5, gz)
  }
  ctx.stroke()
}

export class BigMap {
  constructor(ui) {
    this.ui = ui
    this.isOpen = false
    this.view = { x: 0, z: 0, k: 1 }
    this.ptrs = new Map()
    this.pending = null
    this.canvas = h('canvas.bmc')
    this.ctx = this.canvas.getContext('2d')
    this.legend = h('ul.legend')
    this.legendOpen = !matchMedia('(max-height: 520px)').matches
    this.kinds = ''
    this.boxes = []
    this.hint = h('p.bmhint')
    this.chips = {}
    this.filters = h('div.bmfilters', { role: 'group', aria: 'map.filters' }, h('span.bmflab', { t: 'map.filters' }), Object.keys(FILTERS).map((id) => {
      const b = this.chips[id] = h('button.bmchip', { type: 'button', aria: 'map.filter.' + id, title: 'map.filter.' + id, style: '--c:' + COLOURS[FILTER_ICON[id]], on: { click: () => { ui.minimap.setFilter(id, ui.minimap.hidden.has(id)); this._chips() } } }, h('i', null, icon(FILTER_ICON[id])), h('span', { t: 'map.filter.' + id }))
      return b
    }))
    const tool = (ic, key, fn) => h('button.iconbtn', { type: 'button', aria: key, title: key, on: { click: fn } }, icon(ic))
    this.el = h('div.bigmap', { hidden: true },
      this.canvas,
      h('header.bmhead', null, h('h2', { t: 'map.title' }), this.hint, this.filters,
        h('button.iconbtn', { type: 'button', aria: 'common.close', on: { click: () => this.close() } }, icon('close'))),
      this.legendBox = h('aside.bmlegend', null,
        h('button.legtog', { type: 'button', on: { click: () => this._setLegend(!this.legendOpen) } }, h('span', { t: 'map.legend' }), icon('jump')),
        this.legend),
      h('div.bmtools', null,
        tool('plus', 'map.zoomIn', () => this._zoom(1.5)),
        tool('minus', 'map.zoomOut', () => this._zoom(1 / 1.5)),
        tool('locate', 'map.centre', () => this.centre())))

    const c = this.canvas
    c.addEventListener('pointerdown', (e) => this._down(e))
    c.addEventListener('pointermove', (e) => this._move(e))
    c.addEventListener('pointerup', (e) => this._up(e, true))
    c.addEventListener('pointercancel', (e) => this._up(e, false))
    c.addEventListener('wheel', (e) => {
      e.preventDefault()
      this._zoom(Math.exp(-clamp(e.deltaY, -240, 240) * 0.0022), e.offsetX, e.offsetY)
    }, { passive: false })
    this.relang()
  }

  _setLegend(open) {
    this.legendOpen = open
    this.legend.hidden = !open
    this.legendBox.classList.toggle('nv-open', open)
    this.legendBox.firstChild.setAttribute('aria-expanded', String(open))
  }

  _chips() {
    for (const id in this.chips) {
      const on = !this.ui.minimap.hidden.has(id)
      this.chips[id].classList.toggle('nv-off', !on)
      this.chips[id].setAttribute('aria-pressed', String(on))
    }
  }

  setRoute(points) {
    this.ui.minimap.setRoute(points)
    this.redraw()
  }

  // Only lists what is on the map right now.
  _legend(list) {
    const has = new Set(list.map((b) => b.kind)).add('player')
    const kinds = KINDS.filter((k) => has.has(k))
    const sig = kinds.join()
    if (sig === this.kinds) return
    this.kinds = sig
    clear(this.legend)
    this.legend.classList.toggle('nv-two', kinds.length > 8)
    this.legend.classList.toggle('nv-three', kinds.length > 18)
    for (const kind of kinds) {
      const cv = h('canvas', { width: 40, height: 40 })
      drawBlip(cv.getContext('2d'), kind, 20, kind === 'waypoint' ? 18 : 20, 11)
      this.legend.append(h('li', null, cv, h('span', { t: 'map.kind.' + kind })))
    }
  }

  relang() {
    this.kinds = ''
    this._setLegend(this.legendOpen)
    this.hint.textContent = t(this.ui.touch.active ? 'map.hintTouch' : 'map.hint')
  }

  toggle() { this.isOpen ? this.close() : this.open() }

  open() {
    if (this.isOpen) return
    this.isOpen = true
    this.hint.textContent = t(this.ui.touch.active ? 'map.hintTouch' : 'map.hint')
    this.el.hidden = false
    if (document.pointerLockElement) document.exitPointerLock()
    this.ptrs.clear()
    this._chips()
    this.view.k = this._fit() * 2.2
    this.centre()
    this.ui.touch.refresh()
    this.ui.emit('mapToggle', { open: true })
    const loop = (now) => {
      if (!this.isOpen) return
      this._draw(now)
      this._raf = requestAnimationFrame(loop)
    }
    this._raf = requestAnimationFrame(loop)
  }

  close() {
    if (!this.isOpen) return
    this.isOpen = false
    cancelAnimationFrame(this._raf)
    this.el.hidden = true
    this.ui.touch.refresh()
    this.ui.emit('mapToggle', { open: false })
  }

  redraw() { if (this.isOpen) this._draw(performance.now()) }

  _bounds() {
    const s = this.ui.minimap.state
    return this.ui.minimap.bounds || { minX: s.x - 800, maxX: s.x + 800, minZ: s.z - 800, maxZ: s.z + 800 }
  }

  _fit() {
    const b = this._bounds()
    return Math.min(this.canvas.clientWidth / (b.maxX - b.minX), this.canvas.clientHeight / (b.maxZ - b.minZ)) || 1
  }

  centre() {
    const s = this.ui.minimap.state
    this.view.x = s.x
    this.view.z = s.z
    this._limit()
  }

  _limit() {
    const b = this._bounds()
    const v = this.view
    v.k = clamp(v.k, this._fit() * 0.85, this._fit() * 14)
    // a side of the city that fits on the screen stays in the middle
    const side = (at, lo, hi, view) => (hi - lo <= view ? (lo + hi) / 2 : clamp(at, lo, hi))
    v.x = side(v.x, b.minX, b.maxX, this.canvas.clientWidth / v.k)
    v.z = side(v.z, b.minZ, b.maxZ, this.canvas.clientHeight / v.k)
  }

  _world(px, py) {
    const v = this.view
    return { x: v.x + (px - this.canvas.clientWidth / 2) / v.k, z: v.z + (py - this.canvas.clientHeight / 2) / v.k }
  }

  _zoom(f, px = this.canvas.clientWidth / 2, py = this.canvas.clientHeight / 2) {
    const w = this._world(px, py)
    this.view.k *= f
    this._limit()
    const k = this.view.k
    this.view.x = w.x - (px - this.canvas.clientWidth / 2) / k
    this.view.z = w.z - (py - this.canvas.clientHeight / 2) / k
    this._limit()
  }

  _down(e) {
    if (e.button > 0) return
    this.canvas.setPointerCapture(e.pointerId)
    if (!this.ptrs.size) this._moved = 0
    else this._moved = 99
    this.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
  }

  _move(e) {
    const p = this.ptrs.get(e.pointerId)
    if (!p) return
    const dx = e.offsetX - p.x
    const dy = e.offsetY - p.y
    if (this.ptrs.size === 2) {
      const o = [...this.ptrs.entries()].find(([id]) => id !== e.pointerId)[1]
      const before = Math.hypot(p.x - o.x, p.y - o.y)
      const after = Math.hypot(e.offsetX - o.x, e.offsetY - o.y)
      if (before > 8) this._zoom(after / before, (e.offsetX + o.x) / 2, (e.offsetY + o.y) / 2)
      this.view.x -= dx / 2 / this.view.k
      this.view.z -= dy / 2 / this.view.k
    } else {
      this._moved += Math.hypot(dx, dy)
      if (this._moved > 7) {
        this.view.x -= dx / this.view.k
        this.view.z -= dy / this.view.k
      }
    }
    p.x = e.offsetX
    p.y = e.offsetY
    this._limit()
  }

  _up(e, ok) {
    if (!this.ptrs.delete(e.pointerId)) return
    if (!ok || this.ptrs.size || this._moved > 7) return
    const w = this._world(e.offsetX, e.offsetY)
    const b = this._bounds()
    if (w.x < b.minX || w.x > b.maxX || w.z < b.minZ || w.z > b.maxZ) return
    this.pending = { ...w, v: this.ui.minimap.version }
    this.ui.emit('mapWaypoint', w)
  }

  // The panels that lie over the map, as boxes with a centre (y is the top of a line of text).
  _measure() {
    const o = this.canvas.getBoundingClientRect()
    this.boxes = [...this.el.children].filter((e) => e !== this.canvas && e.offsetParent !== null).map((e) => {
      const r = e.getBoundingClientRect()
      return { x: (r.left + r.right) / 2 - o.left, y: (r.top + r.bottom) / 2 - o.top - 9, w: r.width, h: r.height / 2 + 12 }
    })
  }

  _draw(now) {
    const { ctx, canvas, view: v } = this
    const mm = this.ui.minimap
    const dpr = fitCanvas(canvas)
    const W = canvas.width / dpr
    const H = canvas.height / dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = mm.img ? mm.bg : BG
    ctx.fillRect(0, 0, W, H)
    const X = (x) => W / 2 + (x - v.x) * v.k
    const Y = (z) => H / 2 + (z - v.z) * v.k
    if (mm.img && mm.bounds) {
      const b = mm.bounds
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(mm.img, X(b.minX), Y(b.minZ), (b.maxX - b.minX) * v.k, (b.maxZ - b.minZ) * v.k)
    } else {
      ctx.save()
      ctx.translate(W / 2, H / 2)
      grid(ctx, v.x, v.z, v.k, Math.max(W, H))
      ctx.restore()
    }

    ctx.save()
    ctx.translate(X(0), Y(0))
    mm.drawAreas(ctx, v.k, 2.5, now, true)
    ctx.restore()

    if (mm.route) {
      ctx.save()
      ctx.translate(X(0), Y(0))
      drawRoute(ctx, mm.route, v.k, clamp(Math.min(W, H) * 0.008, 4, 7))
      ctx.restore()
    }

    if (this.pending && mm.version > this.pending.v + 2) this.pending = null
    const s = mm.state
    let list = [...(s.blips || [])].filter((b) => b.kind !== 'player' && mm.shows(b))
    if (this.pending) list = list.filter((b) => b.kind !== 'waypoint').concat({ ...this.pending, kind: 'waypoint' })
    if (now - (this._lt || 0) > 400) { this._lt = now; this._legend(list); this._measure() }
    list.sort((a, b) => rank(a.kind) - rank(b.kind))
    const r = clamp(Math.min(W, H) * 0.013, 7, 11)
    for (const b of list) {
      const wp = b.kind === 'waypoint'
      drawBlip(ctx, b.kind, X(b.x), Y(b.z) - (wp ? r * 1.5 : 0), r * 1.1 * blipScale(b.kind), b.color, 0, now)
    }
    drawBlip(ctx, 'player', X(s.x), Y(s.z), r * 1.35, null, Math.PI - s.heading)

    // names never end up half under a panel
    const used = this.boxes.map((q) => ({ ...q }))
    ctx.font = `700 ${clamp(r * 1.7, 13, 18)}px Rajdhani, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.lineJoin = 'round'
    for (const a of mm.areas) {
      if (a.label && a.on !== 'mini' && !(a.kind && mm.hidden.has(filterOf[a.kind]))) list.unshift({ label: a.label, x: a.polygon ? mid(a.polygon, 'x') : a.x, z: (a.polygon ? mid(a.polygon, 'z') : a.z) - (r * 1.3 + 9) / v.k })
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]
      if (!b.label) continue
      const w = ctx.measureText(b.label).width + 8
      const x = X(b.x)
      const y = Y(b.z) + r * 1.3
      if (used.some((u) => Math.abs(u.x - x) < (u.w + w) / 2 && Math.abs(u.y - y) < (u.h || 20))) continue
      used.push({ x, y, w })
      ctx.lineWidth = 4
      ctx.strokeStyle = 'rgba(8,6,28,.9)'
      ctx.strokeText(b.label, x, y)
      ctx.fillStyle = '#fff'
      ctx.fillText(b.label, x, y)
    }
  }
}
