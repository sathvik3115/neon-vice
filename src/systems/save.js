// Solo progress. Systems hand over their part with game.save.register(id, { get, set }); this decides when it is written
// (sleep, an owned safehouse, every few minutes, leaving the game) and runs the Continue entry on the menu.
import { t } from '../ui/i18n.js'
import './economy/strings.js'

const EVERY = 180, YOUNG = 90
const num = (v, d = 0) => (Number.isFinite(v) ? v : d)

export default class Save {
  static id = 'save'
  static order = 4

  constructor(game) {
    this.game = game
    this.on = false; this.loading = null; this.safe = null
    game.save.register('world', { get: () => this._get(), set: (d) => this._set(d) })
    game.events.on('matchStart', () => this._begun())
    game.events.on('matchStop', () => this._left())
    game.events.on('sleep', () => { this.due = 0.4 })
    game.events.on('interiorEntered', ({ id, type }) => { if (type === 'safehouse' && game.economy?.owns(id)) this.due = 0.8 })
    addEventListener('pagehide', () => this._left())
  }

  init() { this.offer() }

  _peek() { try { return JSON.parse(localStorage.getItem(this.game.save.key) || 'null') } catch { return null } }

  offer() {
    const d = this._peek(), w = d?.world
    this.game.ui.setContinue(w ? { available: true, label: t('eco.save.label', { day: num(w.day, 1), clock: String(w.clock || ''), cash: num(d.economy?.cash) }) } : { available: false })
  }

  // The Continue entry. Resolves when the match runs; false when there is nothing to load.
  async resume({ name, character } = {}) {
    const d = this._peek(), w = d?.world
    if (!w) { this.offer(); return false }
    this.loading = d
    try {
      await this.game.start({ mode: 'coop', missionId: 'freeroam', name: w.name || name || 'Player', character: w.character || character || null, hour: num(w.hour, 9) })
    } finally { this.loading = null }
    return true
  }

  start({ missionId }) {
    const g = this.game
    this.on = !g.net && missionId === 'freeroam'
    this.t = EVERY; this.due = 0; this.age = 0; this.mine = false; this.safe = null; this.safeT = 0
    g.save.data = null
    const w = this.on && this.loading?.world
    if (!w) return
    this.mine = true
    if ([w.x, w.y, w.z].every(Number.isFinite)) {
      // the first spawn of the match is where the player stopped
      const m = g.mission
      m.spawnFor = () => { delete m.spawnFor; return { x: w.x, y: w.y, z: w.z, yaw: num(w.yaw) } }
    }
  }

  _begun() {
    const g = this.game, w = this.on && this.loading?.world
    if (!w) return
    g.save.read()
    this.loading = null
    if ([w.x, w.y, w.z].every(Number.isFinite)) {
      const f = g.world.ground(w.x, w.z, w.y + 1.2, 6)
      if (f) g.local.teleport(w.x, f.y + 0.05, w.z, num(w.yaw))
    }
    g.ui.hud.notify(t('eco.save.back'), 'ok')
  }

  _get() {
    const g = this.game, p = this._spot()
    return { ...p, hour: +g.sky.hour.toFixed(3), clock: g.sky.clock, day: g.economy?.day || 1, name: g.player.name, character: g.character || null, hp: Math.round(Math.max(1, g.player.hp)), armor: Math.round(g.player.armor), stars: g.player.wanted || 0 }
  }

  _set(d) {
    const g = this.game, a = g.player
    if (!a) return
    a.hp = Math.min(a.maxHp || 100, Math.max(20, num(d.hp, 100)))
    a.armor = Math.min(100, Math.max(0, num(d.armor)))
    if (d.stars > 0) g.wanted.set(a, Math.min(6, Math.floor(num(d.stars))))
  }

  // the last firm ground: never mid-air, in the water or in a room that does not exist yet
  _spot() {
    const g = this.game, p = g.interiors?.current
    if (p) { const o = g.interiors.outside(p); return { x: o.x, y: o.y, z: o.z, yaw: o.yaw } }
    return this.safe || { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z, yaw: g.player.yaw }
  }

  write(quiet = false) {
    const g = this.game
    if (!this.on || g.state !== 'playing' || !g.player) return false
    // a new game never silently replaces an older one: the older one stays under another key
    if (!this.mine) { this.mine = true; try { const old = localStorage.getItem(g.save.key); if (old) localStorage.setItem(g.save.key + '.old', old) } catch { /* storage blocked */ } }
    g.save.write()
    this.t = EVERY
    if (!quiet) g.ui.hud.notify(t('eco.save.done'), 'info')
    return true
  }

  _left() { if (this.on && (this.mine || this.age > YOUNG)) this.write(true); if (this.on) this.offer() }

  stop() { this.on = false; this.offer() }

  update(dt) {
    if (!this.on) return
    const g = this.game, a = g.player
    this.age += dt
    if ((this.safeT -= dt) <= 0) {
      this.safeT = 1
      const v = a.vehicle
      if (a.alive && !g.interiors?.current && !g.local.frozen && (v ? v.grounded && v.kind !== 'boat' && v.kind !== 'heli' && v.kind !== 'plane' : a.grounded && g.local.mover.state !== 'swim')) {
        const s = this.safe ||= {}
        s.x = +a.pos.x.toFixed(2); s.y = +a.pos.y.toFixed(2); s.z = +a.pos.z.toFixed(2); s.yaw = +a.yaw.toFixed(3)
      }
    }
    if (this.due > 0 && (this.due -= dt) <= 0) this.write()
    if ((this.t -= dt) <= 0) { if (a.alive && !a.wanted && !g.local.frozen) this.write(true); else this.t = 15 }
  }
}
