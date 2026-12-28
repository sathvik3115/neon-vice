// The panel beside the map: quick finds, the player's marks, what is on the map with a switch for each kind, layers.
import { h, clear, tx } from '../dom.js'
import { t } from '../i18n.js'
import { icon } from '../icons.js'
import { KINDS, PIN_COLOURS, drawBlip } from './blips.js'
import { LAYERS } from './state.js'
import { LEGEND, showsFrom } from './signs.js'

export const NEAR = ['hospital', 'ammo', 'garage', 'safehouse', 'food', 'clothes']
const LAYER_ICON = { turf: 'crown', police: 'policeStation', roads: 'roadworks', happen: 'event', found: 'collectible', own: 'key', players: 'person' }
const FIXED = new Set(['player', 'waypoint', 'objective', 'pin', 'mate', 'enemy', 'police'])

const badge = (kind, colour) => { const cv = h('canvas', { width: 40, height: 40 }); drawBlip(cv.getContext('2d'), kind, 20, 20, 12, colour); return cv }
const toggle = (key, on, fn) => {
  const b = h('button.mapsw', { type: 'button', role: 'switch', 'aria-label': key }, h('i'))
  const set = (v) => { b.setAttribute('aria-checked', String(v)); b.classList.toggle('nv-on', v) }
  b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; set(v); fn(v) })
  set(on)
  b.set = set
  return b
}

export class Panel {
  constructor(map) {
    this.map = map
    this.state = map.state
    const S = map.ui.settings
    this.near = h('div.mapnear', null, NEAR.map((k, i) => h('button', { type: 'button', title: 'map.near.' + k, on: { click: () => map.nearest(k) } }, badge(k), h('span', { t: 'map.near.' + k }), h('kbd', null, String(i + 1)))))
    this.pins = h('ul.mappins')
    this.kinds = h('ul.mapkinds')
    this.layers = h('ul.mapkinds')
    this.known = h('b')
    this.bar = h('i')
    this.styles = ['atlas', 'aerial'].map((id) => h('button', { type: 'button', on: { click: () => { S.set('mapStyle', id); this._style() } } }, h('span', { t: 'map.style.' + id })))
    this.body = h('div.mapbody', null,
      h('section', null, h('h3', { t: 'map.near' }), this.near),
      h('section', null, h('h3', { t: 'map.marks' }), this.pins),
      h('section', null, h('h3', { t: 'map.kinds' }), this.kinds),
      h('section', null, h('h3', { t: 'map.layers' }), this.layers,
        h('div.mapknown', null, h('span', { t: 'map.explored' }), h('div', null, this.bar), this.known)),
      h('section', null, h('h3', { t: 'map.style' }), h('div.mapstyle', { role: 'group', aria: 'map.style' }, this.styles)))
    this.el = h('aside.mappanel', { aria: 'map.panel' }, this.body)
    this.fold(!S.get('mapPanel') || matchMedia('(max-width: 1100px), (max-height: 520px)').matches, false)
    this._style()
  }

  fold(shut, keep = true) {
    this.shut = shut
    this.el.hidden = shut
    this.map.folder?.setAttribute('aria-expanded', String(!shut))
    this.map.folder?.classList.toggle('nv-on', !shut)
    if (keep && !matchMedia('(max-width: 1100px), (max-height: 520px)').matches) this.map.ui.settings.set('mapPanel', !shut)
    this.map._measure?.()
  }

  _style() { const s = this.map.ui.settings.get('mapStyle'); this.styles.forEach((b, i) => { const on = (i ? 'aerial' : 'atlas') === s; b.classList.toggle('nv-on', on); b.setAttribute('aria-pressed', String(on)) }) }

  relang() { this.sig = this.lsig = this.psig = null; this.update(this.items || []) }

  // items: everything that could be on the map, the switched off kinds too
  update(items) {
    this.items = items
    const n = {}
    for (const b of items) if (!b.done) n[b.kind] = (n[b.kind] || 0) + 1
    const S = this.state
    const here = (k) => n[k] && !FIXED.has(k), known = new Set(LEGEND.flatMap(([, l]) => l))
    const groups = LEGEND.map(([id, l]) => [id, l.filter(here)]).filter(([, l]) => l.length), rest = KINDS.filter((k) => here(k) && !known.has(k))
    if (rest.length) groups.push(['street', rest])
    const kinds = groups.flatMap(([, l]) => l)
    const at = this.map.at, say = (k) => (at?.kind === k ? at.i + 1 + ' / ' + n[k] : String(n[k]))
    const sig = kinds.map((k) => k + say(k) + S.hidden.has(k)).join()
    if (sig !== this.sig) {
      this.sig = sig
      const had = this.kinds.contains(document.activeElement) ? [...this.kinds.querySelectorAll('button')].indexOf(document.activeElement) : -1
      clear(this.kinds)
      this.later = []
      for (const [id, l] of groups) {
        const all = t('map.group.' + id), on = l.some((k) => !S.hidden.has(k))
        this.kinds.append(h('li.maphead2', null, h('h4', null, all), toggle(t('map.show', { name: all }), on, (v) => S.setKinds(l, v))))
        for (const k of l) this.kinds.append(this._kind(k, say(k)))
      }
      this.scale(this.k || 1)
      if (had >= 0) this.kinds.querySelectorAll('button')[had]?.focus()
    }
    this._layers(items)
    this._pins()
    const share = Math.round(S.seen.share * 100)
    if (share !== this.share) { this.share = share; this.known.textContent = share + '%'; this.bar.style.width = share + '%' }
  }

  _kind(k, n) {
    const S = this.state, name = t('map.kind.' + k), off = S.hidden.has(k), li = h('li', { class: off ? 'nv-off' : '' })
    const far = !off && showsFrom(k) ? h('em', { hidden: true }, t('map.closer')) : null
    if (far) this.later.push([showsFrom(k), far])
    li.append(h('button.mapkind', { type: 'button', title: t('map.next', { name }), on: { click: () => this.map.stepKind(k) } }, badge(k), h('span', null, name), far, h('b', null, n)),
      toggle(t('map.show', { name }), !off, (v) => S.setKind(k, v)))
    return li
  }
  // says which kinds wait for a closer look
  scale(k) { this.k = k; for (const [from, el] of this.later || []) { const v = k >= from; if (el.hidden !== v) el.hidden = v } }

  _layers(items) {
    const S = this.state, hold = S.holders(), done = items.filter((b) => b.done).length, own = items.filter((b) => b.own).length, mates = items.filter((b) => b.kind === 'mate' || b.kind === 'enemy').length
    const n = { found: done, own, players: mates, roads: S.jams.length + items.filter((b) => b.kind === 'roadworks').length, happen: items.filter((b) => b.kind === 'weather' || b.kind === 'event').length }
    const fog = this.map.ui.settings.get('mapFog')
    const sig = JSON.stringify([n, hold, LAYERS.map((l) => S.on(l)), fog])
    if (sig === this.lsig) return
    this.lsig = sig
    clear(this.layers)
    for (const id of LAYERS) {
      const name = t('map.layer.' + id)
      this.layers.append(h('li', { class: S.on(id) ? '' : 'nv-off' }, h('div.mapkind', null, h('i', null, icon(LAYER_ICON[id])), h('span', null, name), n[id] ? h('b', null, String(n[id])) : null), toggle(t('map.show', { name }), S.on(id), (v) => S.setLayer(id, v))))
      if (id === 'turf' && S.on('turf')) for (const f of hold) this.layers.append(h('li.mapgang', null, h('i', { style: 'background:' + f.colour }), h('span', null, f.name), h('em', null, f.standing), h('b', null, String(f.n))))
    }
    this.layers.append(h('li', { class: fog ? '' : 'nv-off' }, h('div.mapkind', null, h('i', null, icon('wx-fog')), h('span', null, t('map.layer.fog'))), toggle(t('map.layer.fog'), fog, (v) => { this.map.ui.settings.set('mapFog', v) })))
  }

  _pins() {
    const P = this.state.pins, sig = P.map((p) => p.x + ',' + p.z + ',' + p.c).join()
    if (sig === this.psig) return
    this.psig = sig
    clear(this.pins)
    if (!P.length) { this.pins.append(h('li.mapnone', { t: 'map.marks.none' })); return }
    this.state.pinBlips().forEach((b) => this.pins.append(h('li', null,
      h('button.mapkind', { type: 'button', on: { click: () => this.map.goTo(b) } }, badge('pin', PIN_COLOURS[b.pin.c]), h('span', null, b.label), h('em', null, this.state.tiles.streetAt(b.x, b.z) || this.map.info.district(b.x, b.z))),
      h('button.mapx', { type: 'button', title: 'map.unmark', aria: 'map.unmark', on: { click: () => this.state.dropPin(b.pin) } }, icon('close')))))
    if (P.length > 1) { const all = h('button.mapall', { type: 'button', on: { click: () => { for (const p of [...P]) this.state.dropPin(p) } } }); tx(all, 'map.marks.all'); this.pins.append(h('li', null, all)) }
  }
}
