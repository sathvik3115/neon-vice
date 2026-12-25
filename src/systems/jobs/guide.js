// What the local player sees of a job or race: objective, checklist, clock, marker, route on the map and blips.
// One at a time: the last `show` wins, `hide(owner)` only clears its own.
import { t } from '../../ui/i18n.js'

const COLORS = { go: 0xffd23e, good: 0x3ef0c0, hot: 0xff4a3a, race: 0xff3df0 }
// texts travel as [key, values]; a value { t: key } is itself looked up
export const say = (a) => {
  if (!Array.isArray(a)) return a || ''
  const v = a[1]
  if (!v || !Object.values(v).some(x => x?.t)) return t(a[0], v)
  return t(a[0], Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x?.t ? t(x.t) : x])))
}

export class Guide {
  static of(game) { return game.guide ||= new Guide(game) }
  constructor(game) { this.game = game; this.owner = null; this.view = null; this.o = {}; this.blips = (l) => this._blips(l) }

  start() {
    this.clear()
    const g = this.game, m = g.mission
    if (!m || m._guided) return
    const hud = m.hud.bind(m)
    m._guided = hud
    m.hud = () => (this.view ? this._hud() : hud())
    g.blipSources.add(this.blips)
  }
  stop() { this.clear(); this.game.blipSources.delete(this.blips) }

  // somebody else's mission is on the screen
  get busy() { const m = this.game.mission; return !!(m?._guided ? m._guided() : m?.hud?.()) }

  // { title, text, note, bar, timer, up (clock counts up), list: [[text, done]], at: { x, y, z, r, color, beam }, blips: [{ x, z, kind, label }], line: bool, path: [points] }
  show(owner, view) {
    const old = this.view
    if (view.timer !== undefined && old && old.up === view.up && old.timer != null && view.timer != null && Math.abs(old.timer - view.timer) < 0.8) view.timer = old.timer
    this.owner = owner; this.view = view
    const o = this.o
    o.title = say(view.title); o.text = say(view.text); o.note = say(view.note)
    o.checklist = view.list?.length ? view.list.map(([a, done]) => ({ text: say(a), done })) : null
    const at = view.at, key = at && at.mark !== false ? `${at.color || 'go'}|${at.r}|${at.beam !== false}` : ''
    if (key !== this.markKey) { this.mark?.remove(); this.mark = key ? this.game.fx.marker(COLORS[at.color || 'go'], at.r || 4, at.beam !== false) : null; this.markKey = key }
    if (key) this.mark.set(at.x, at.y + 0.05, at.z)
    // a course of its own instead of the way to the marker
    if (view.path !== this.path) { this.path = view.path; this._route(view.path || null); this.spot = '' }
    const spot = at && !view.path && view.line !== false ? `${Math.round(at.x / 8)},${Math.round(at.z / 8)}` : ''
    if (spot !== this.spot) { this.spot = spot; this.routeT = 0; if (!spot && !view.path) this._route(null) }
  }
  hide(owner) { if (this.owner === owner) this.clear() }
  clear() { this.owner = this.view = null; this.mark?.remove(); this.mark = null; this.markKey = ''; this.spot = ''; this.path = undefined; this._route(null) }

  _route(p) { if (!p && !this.lined) return; this.lined = !!p; this.game.ui.bigMap?.setRoute(p) }

  update(dt) {
    const v = this.view, g = this.game
    if (!v) return
    if (v.timer != null) v.timer = v.up ? v.timer + dt : Math.max(0, v.timer - dt)
    if (this.spot && (this.routeT -= dt) <= 0) {
      this.routeT = 2.5
      const p = g.player.pos, r = v.at && g.roads?.route({ x: p.x, z: p.z, yaw: g.player.vehicle && Math.abs(g.player.vehicle.speed) > 3 ? g.player.yaw : null }, v.at)
      this._route(r ? [{ x: p.x, z: p.z }, ...g.roads.routePoints(r, 12), v.at] : null)
    }
  }

  _hud() {
    const o = this.o, v = this.view, p = this.game.player.pos
    o.timer = v.timer ?? null; o.timerUp = !!v.up
    const d = v.at && v.far !== false ? Math.round(Math.hypot(v.at.x - p.x, v.at.z - p.z) / 10) * 10 : 0
    o.progress = v.bar !== undefined && v.bar !== null ? v.bar : d >= 20 ? `${o.note}${o.note ? '  ·  ' : ''}${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : d + ' m'}` : o.note
    return o
  }
  _blips(l) {
    const v = this.view
    if (!v) return
    if (v.at) l.push({ x: v.at.x, z: v.at.z, kind: v.at.color === 'race' ? 'race' : 'job', label: this.o.title, edge: true })
    for (const b of v.blips || []) l.push({ x: b.x, z: b.z, kind: b.kind || 'job', label: say(b.label), edge: b.edge })
  }
}
