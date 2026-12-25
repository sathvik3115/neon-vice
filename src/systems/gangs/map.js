// Turf on the minimap and the big map: the map picture itself is tinted, so it costs nothing per frame.
import { t } from '../../ui/i18n.js'
import { FACTIONS, IDS } from './factions.js'

const CELL = 8

export class TurfMap {
  constructor(game, turf) { this.game = game; this.turf = turf; this.base = null; this.drawn = -1; this.mask = null }

  _mask(b) {
    const w = Math.floor((b.maxX - b.minX) / CELL), h = Math.floor((b.maxZ - b.minZ) / CELL), m = new Uint8Array(w * h), nav = this.game.nav
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = b.minX + (i + 0.5) * CELL, z = b.minZ + (j + 0.5) * CELL, a = this.turf.at(x, z)
      if (a && nav.surfAt(x, z) !== 255 && (nav.heightAt(x, z) ?? -9) > -0.2) m[j * w + i] = a.i + 1
    }
    this.mask = { w, h, m }
  }

  // called about once a second
  update() {
    const mm = this.game.ui.minimap
    if (mm?.map) return // ui: the maps draw the turf themselves (src/ui/map/state.js); below is for a map that cannot
    if (!mm?.img || !mm.bounds) return
    if (mm.img !== this.canvas) { this.base = mm.img; this.drawn = -1 }
    if (this.drawn === this.turf.version) return
    this.drawn = this.turf.version
    if (!this.mask) this._mask(mm.bounds)
    const { w, h, m } = this.mask, own = this.turf.list.map(a => IDS.indexOf(a.owner)), rgb = IDS.map(f => [1, 3, 5].map(i => parseInt(FACTIONS[f].css.slice(i, i + 2), 16)))
    const small = this.small ||= Object.assign(document.createElement('canvas'), { width: w, height: h }), sc = small.getContext('2d'), im = sc.createImageData(w, h), d = im.data
    const who = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? -1 : m[j * w + i] ? own[m[j * w + i] - 1] : -1)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const f = who(i, j)
      if (f < 0) continue
      const q = (j * w + i) * 4, near = [who(i + 1, j), who(i - 1, j), who(i, j + 1), who(i, j - 1)]
      d[q] = rgb[f][0]; d[q + 1] = rgb[f][1]; d[q + 2] = rgb[f][2]
      d[q + 3] = near.some(n => n >= 0 && n !== f) ? 190 : 60
    }
    sc.putImageData(im, 0, 0)
    const bw = this.base.naturalWidth || this.base.width, bh = this.base.naturalHeight || this.base.height
    const cv = this.canvas ||= document.createElement('canvas')
    cv.width = bw; cv.height = bh
    const c = cv.getContext('2d')
    c.drawImage(this.base, 0, 0)
    c.imageSmoothingEnabled = true
    c.drawImage(small, 0, 0, bw, bh)
    mm.setMap(cv, mm.bounds)
  }

  legend(open, rep) {
    const el = this.game.ui.bigMap?.el
    if (!el || this.game.ui.minimap?.map) return // ui: in the panel beside the map
    this.box?.remove(); this.box = null
    if (!open || innerHeight < 430) return
    const b = this.box = document.createElement('div')
    b.className = 'nv-turf'
    b.style.cssText = 'position:absolute;left:max(16px,env(safe-area-inset-left));top:76px;padding:10px 14px;border-radius:12px;background:rgba(11,8,32,.82);color:#fff;font:600 14px/1.55 Rajdhani,sans-serif;pointer-events:none'
    const row = (l, mid, r, col) => { const e = document.createElement('div'); e.style.cssText = 'display:flex;gap:9px;align-items:center'; const s = document.createElement('i'); s.style.cssText = `width:12px;height:12px;border-radius:3px;background:${col || 'none'}`; const n = document.createElement('span'); n.textContent = l; n.style.cssText = 'flex:1;min-width:92px'; const c = document.createElement('span'); c.textContent = mid; c.style.cssText = 'opacity:.75;min-width:16px;text-align:right'; const q = document.createElement('span'); q.textContent = r; q.style.cssText = 'min-width:86px;text-align:right'; e.append(s, n, c, q); return e }
    const title = document.createElement('div'); title.textContent = t('city.turf.title'); title.style.cssText = 'font-size:16px;font-weight:700;margin-bottom:3px'
    b.append(title)
    for (const f of IDS) b.append(row(t('city.f.' + f), String(this.turf.count(f)), t('city.st.' + rep(f)), FACTIONS[f].css))
    el.append(b)
  }

  stop() { this.box?.remove(); this.box = null }
}
