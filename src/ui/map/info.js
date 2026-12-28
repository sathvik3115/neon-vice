// Everything the map can say about a spot: name, kind, district, distance, hours, price, who sent for you.
import { t, getLang, hasKey } from '../i18n.js'
import { fmtTime } from '../dom.js'
import { FACTIONS } from '../../systems/gangs/factions.js'
import { plan } from './way.js'
import { PLACE } from './blips.js'

// signs that say less than the place itself
const ROOM = new Set(['food', 'cafe', 'bar', 'grocery', 'shop', 'clothes', 'jeweller', 'barber', 'pharmacy', 'fun', 'dealer', 'hotel', 'flat', 'civic', 'office', 'property'])

const loc = () => (getLang() === 'nl' ? 'nl-NL' : 'en-GB')
export const metres = (m) => (m < 995 ? (m < 100 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 10) * 10) + ' m' : (m / 1000).toLocaleString(loc(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' km')
export const minutes = (s) => (s < 55 ? t('map.sec', { n: Math.max(5, Math.round(s / 5) * 5) }) : t('map.min', { n: Math.max(1, Math.round(s / 60)) }))
const hour = (h) => String(Math.floor(h) % 24).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0')
const SORT = { l: 'landmark', w: 'water', b: 'beach', i: 'island', r: 'bridge' }

export class Info {
  constructor(state) { this.state = state; this.legs = new Map() }

  district(x, z) {
    const n = this.state.game?.nav?.zoneAt?.(x, z)
    if (n) return n
    let best = '', bd = 1e9
    for (const [name, dx, dz] of this.state.tiles.atlas?.districts || []) { const d = Math.hypot(dx - x, dz - z); if (d < bd) { bd = d; best = name } }
    return best
  }
  dry(x, z) { const n = this.state.game?.nav; return !n?.surfAt || (n.surfAt(x, z) !== 255 && (n.heightAt(x, z) ?? -9) > -0.6) }

  // the building behind a sign, when it can be entered
  place(b) {
    const I = this.state.game?.interiors
    if (!I?.list?.length) return null
    if (this.from !== I.list) { this.from = I.list; this.byAt = new Map(I.list.map((p) => [Math.round(p.at[0]) + ',' + Math.round(p.at[2]), p])) }
    return this.byAt.get(Math.round(b.x) + ',' + Math.round(b.z)) || null
  }
  owned(b) { const p = PLACE.has(b.kind) ? this.place(b) : null; return !!p && !!this.state.game.economy?.property?.own?.has(p.id) }

  // by road from the player: { m, s }, kept for a few seconds; straight metres when there is no road
  leg(x, z) {
    const g = this.state.game, me = this.state.mini.state, now = performance.now(), key = Math.round(x) + ',' + Math.round(z)
    const old = this.legs.get(key)
    if (old && now - old.at < 4000) return old
    const straight = Math.hypot(x - me.x, z - me.z)
    let r = null
    try { r = straight > 25 && g?.roads ? plan(g, { x: me.x, z: me.z }, { x, z }) : null } catch { /* no way there */ }
    const q = { at: now, straight, m: r ? r.length : straight, s: r ? r.time : null }
    if (this.legs.size > 60) this.legs.clear()
    this.legs.set(key, q)
    return q
  }
  away(x, z) { const q = this.leg(x, z); return q.straight < 12 ? t('map.i.here') : q.s !== null ? t('map.i.away', { d: metres(q.m), t: minutes(q.s) }) : t('map.i.straight', { d: metres(q.straight) }) }

  // the kind of room when there is a name for it (a bookshop), else the kind of sign (a shop)
  kindName(b) {
    if (b.sort) return t('map.sort.' + b.sort)
    const type = ROOM.has(b.kind) && this.place(b)?.type
    return t(type && hasKey('in.type.' + type) ? 'in.type.' + type : 'map.kind.' + b.kind)
  }

  // b: a sign on the map, or { sort, x, z, label } for a street, district, landmark or bare spot.
  // Returns { title, kind, where, lines: [{ icon, text, tone }] }
  of(b) {
    const g = this.state.game, lines = []
    const add = (icon, text, tone) => text && lines.push({ icon, text, tone })
    const street = this.state.tiles.streetAt(b.x, b.z), zone = this.district(b.x, b.z), dry = this.dry(b.x, b.z)
    let title = b.label || ''
    const p = b.sort ? null : this.place(b), E = g?.economy
    if (p) title = p.name || title
    if (!title) title = b.sort === 'spot' ? (dry ? street || t('map.spot') : t('map.water')) : t('map.kind.' + b.kind)
    if (b.kind !== 'player') add('pin', this.away(b.x, b.z))
    if (p && b.kind !== 'collectible') {
      const h = g.routines?.hours?.(p.id)
      if (E?.closed?.(p.id)) add('lock', t('map.i.robbed'), 'bad')
      else if (h) {
        const open = g.routines.isOpen(p)
        add('calendar', t(open ? 'map.i.open' : 'map.i.closed', { h: hour(open ? h[1] : h[0]) }) + '  (' + t('map.i.hours', { a: hour(h[0]), b: hour(h[1]) }) + ')', open ? 'ok' : 'bad')
      } else if (!E?.property?.get?.(p.id)?.home) add('calendar', t('map.i.always'), 'ok')
      const q = E?.property?.get?.(p.id)
      if (q) {
        if (E.property.own.has(p.id)) {
          const due = E.property.due(p.id)
          add('key', t('map.i.own') + (q.income ? ', ' + t('map.i.income', { n: q.income }) : ''), 'gold')
          if (q.income) add('cash', due >= 1 ? t('map.i.due', { n: due }) : t('map.i.nodue'), due >= 1 ? 'ok' : '')
        } else add('cash', t('map.i.sale', { n: q.price }) + (q.income ? ', ' + t('map.i.income', { n: q.income }) : ''), 'gold')
      }
    }
    if (b.kind === 'story') add('person', t('map.i.giver', { who: b.label }))
    if (b.kind === 'race') {
      const r = g?.races?.list?.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < 3)
      if (r) {
        add('race', t('map.i.race', { km: r.km.toLocaleString(loc(), { maximumFractionDigits: 1 }), n: r.prize }))
        if (Number.isFinite(r.best)) add('star', t('map.i.best', { n: fmtTime(r.best) }), 'gold')
        if (r.wins) add('crown', t('map.i.wins', { n: r.wins }), 'gold')
      }
    }
    if (b.done) add('check', t('map.i.found'), 'ok')
    if (b.team) add('person', t('map.i.team', { team: hasKey('team.' + b.team) ? t('team.' + b.team) : b.team }))
    if (dry && this.state.turf && b.kind !== 'player') {
      const T = this.state.turf.at(b.x, b.z)
      if (T) add('crown', t('map.i.turf', { f: t('city.f.' + T.owner), s: this.state.standing(T.owner) }), FACTIONS[T.owner]?.css)
    }
    const where = [street && street !== title ? street : '', zone !== title ? zone : ''].filter(Boolean).join(', ')
    return { title, kind: this.kindName(b), where, lines }
  }

  // ---- search: places, streets, districts and landmarks
  find(text, blips) {
    const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const q = plain(text.trim())
    if (!q) return []
    const A = this.state.tiles.atlas, me = this.state.mini.state, out = [], seen = new Set()
    const put = (o, name, extra = '') => {
      const n = plain(name), i = n.indexOf(q), j = i < 0 && extra ? plain(extra).indexOf(q) : -1
      if (i < 0 && j < 0) return
      const key = n + '|' + (o.sort || o.kind) + '|' + Math.round(o.x / 30) + ',' + Math.round(o.z / 30)
      if (seen.has(key)) return
      seen.add(key)
      const d = Math.hypot(o.x - me.x, o.z - me.z)
      out.push({ b: { ...o, label: name }, d, s: (i === 0 ? 0 : i > 0 && n[i - 1] === ' ' ? 1 : i > 0 ? 2 : 3) * 4000 + d })
    }
    for (const [name, x, z] of A?.districts || []) put({ sort: 'district', x, z, zoom: 0.6 }, name)
    const lang = getLang()
    for (const [k, x, z, en, nl] of A?.places || []) put({ sort: SORT[k], x, z, zoom: k === 'w' ? 0.5 : 1.4 }, lang === 'nl' ? nl || en : en, en)
    // the longest stretch of a street stands for the whole
    const best = new Map()
    for (const l of A?.lines || []) { const o = best.get(l.name); if (!o || l.p.length > o.p.length) best.set(l.name, l) }
    for (const [n, l] of best) { const i = (l.p.length >> 2) * 2; if (A.names[n]) put({ sort: 'street', x: l.p[i], z: l.p[i + 1], zoom: 1.4, street: n }, A.names[n]) }
    for (const b of blips) if (b.label && b.kind !== 'player') put(b, this.place(b)?.name || b.label, this.kindName(b) + ' ' + t('map.kind.' + b.kind))
    return out.sort((a, b) => a.s - b.s).slice(0, 24)
  }
}
