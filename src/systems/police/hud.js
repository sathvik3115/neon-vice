// Stars that flash while the police cannot see you, and the area they are searching on the minimap.
export class PoliceHud {
  constructor(game) { this.game = game; this.hunt = null; this.on = false }

  // hunt: { search, x, z, r } or null
  set(hunt) { this.hunt = hunt }

  _canvas() {
    if (this.cv) return this.cv
    const el = this.game.ui.minimap?.el
    if (!el) return null
    const cv = this.cv = document.createElement('canvas')
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
    el.querySelector('canvas').after(cv)
    return cv
  }

  _area(h) {
    if (!h) { this.area?.remove(); this.area = null; return }
    const a = this.area ||= this.game.ui.minimap.addArea({ x: h.x, z: h.z, r: h.r, colour: ['#4d8dff', '#ff3b4e'], layer: 'police' /* ui: switch on the map */ })
    if (h.x !== this.ax || h.z !== this.az || h.r !== this.ar) a.set({ x: this.ax = h.x, z: this.az = h.z, r: this.ar = h.r })
  }

  update() {
    const g = this.game, now = performance.now(), h = this.hunt, search = !!h?.search && (g.player?.wanted || 0) > 0
    const els = g.ui.hud.starEls
    if (els) { const dim = search && ((now / 320) | 0) % 2 === 0; if (dim !== this.dim) { this.dim = dim; for (const e of els) e.style.opacity = dim ? '0.28' : '' } }
    if (g.ui.minimap?.addArea) return this._area(search ? h : null) // ui: the maps draw it; below is for a minimap without areas
    if (!search && !this.on) return
    const cv = this._canvas()
    if (!cv || now - (this.last || 0) < 60) return
    this.last = now
    const dpr = Math.min(2, window.devicePixelRatio || 1), S = Math.round(cv.clientWidth * dpr)
    if (!S) return
    if (cv.width !== S) cv.width = cv.height = S
    const c = cv.getContext('2d')
    c.clearRect(0, 0, S, S)
    this.on = search
    if (!search) return
    const m = g.ui.minimap, s = m.state, mid = S / 2, R = mid - 9 * dpr, k = R / m.range, a = Math.PI + s.heading, cos = Math.cos(a), sin = Math.sin(a)
    const dx = (h.x - s.x) * k, dz = (h.z - s.z) * k, red = ((now / 420) | 0) % 2
    c.save()
    c.beginPath(); c.arc(mid, mid, R, 0, 6.2832); c.clip()
    c.beginPath(); c.arc(mid + dx * cos - dz * sin, mid + dx * sin + dz * cos, h.r * k, 0, 6.2832)
    c.fillStyle = red ? 'rgba(255,59,78,.26)' : 'rgba(77,141,255,.26)'
    c.strokeStyle = red ? 'rgba(255,59,78,.9)' : 'rgba(77,141,255,.9)'
    c.lineWidth = 2 * dpr
    c.fill(); c.stroke()
    c.restore()
  }

  stop() {
    this.hunt = null
    this._area(null)
    this.cv?.remove(); this.cv = null; this.on = false; this.dim = false
    for (const e of this.game.ui.hud.starEls || []) e.style.opacity = ''
  }
}
