// Skills that grow with use, and the numbers behind the statistics page. Combat reads shooting and strength itself, the garage
// reads driving and flying; stamina works here.
// game.skills.get(id) -> 0..1, .add(id, amount); game.stats.get(id), .add(id, n)
import { t } from '../ui/i18n.js'
import './economy/strings.js'
import { WEAPONS } from '../game/Weapons.js'

export const SKILLS = ['driving', 'shooting', 'stamina', 'strength', 'flying']
export const STATS = ['time', 'walked', 'driven', 'sailed', 'flown', 'earned', 'spent', 'shots', 'hits', 'kills', 'deaths', 'busted', 'wrecked', 'robberies']

export default class Skills {
  static id = 'skills'
  static order = 74

  constructor(game) {
    this.game = game
    this.v = {}; this.n = {}
    for (const k of SKILLS) this.v[k] = 0
    for (const k of STATS) this.n[k] = 0
    game.skills = { ids: SKILLS, get: (id) => this.v[id] || 0, add: (id, d) => this.add(id, d) }
    game.stats = { ids: STATS, get: (id) => this.n[id] || 0, add: (id, d = 1) => { if (Number.isFinite(d)) this.n[id] = (this.n[id] || 0) + d } }
    game.save.register('skills', { get: () => round(this.v, 4), set: (d) => { for (const k of SKILLS) if (Number.isFinite(d?.[k])) this.v[k] = Math.min(1, Math.max(0, d[k])) } })
    game.save.register('stats', { get: () => round(this.n, 1), set: (d) => { for (const k in d || {}) if (Number.isFinite(d[k])) this.n[k] = d[k] } })
  }

  start() {
    const g = this.game, me = (a) => a && a === g.player, on = (e, f) => g.events.on(e, f)
    for (const k in this.v) this.v[k] = 0
    for (const k in this.n) this.n[k] = 0
    this.last = null; this.stam = 1; this.gym = 0; this.told = {}
    this.offs = [
      on('shot', ({ by, weapon }) => { if (me(by) && !weapon?.melee && !weapon?.thrown) this.n.shots++ }),
      on('npcHurt', ({ by, weapon }) => {
        const w = me(by) && WEAPONS[typeof weapon === 'string' ? weapon : weapon?.id]
        if (!w || w.thrown) return
        if (w.melee) this.add('strength', 0.006); else { this.n.hits++; this.add('shooting', 0.0035) }
      }),
      on('npcKilled', ({ by }) => { if (me(by)) this.n.kills++ }),
      on('playerDied', (e) => { if (me(e?.actor || e?.player || g.player) && !g.player.alive) this.n.deaths++ }),
      on('busted', ({ actor }) => { if (me(actor)) this.n.busted++ }),
      on('vehicleExploded', ({ vehicle }) => { if (me(vehicle.lastHitBy)) this.n.wrecked++ }),
      on('robbed', ({ by }) => { if (me(by)) this.n.robberies++ }),
      on('cash', ({ amount }) => { if (amount > 0) this.n.earned += amount; else this.n.spent -= amount || 0 }),
      on('pickupTaken', ({ pickup, actor }) => { if (me(actor) && pickup?.kind === 'cash') this.n.earned += pickup.value || 50 }),
    ]
    // the gym: one good session at a time
    for (const k of ['weights', 'bag']) {
      const off = g.interiors?.handle(k, () => { if (g.time > this.gym) { this.gym = g.time + 4; this.add('strength', 0.008) } return false })
      if (off) this.offs.push(off)
    }
  }

  stop() { for (const f of this.offs || []) f(); this.offs = null }

  // gains shrink as the skill grows
  add(id, d) {
    const was = this.v[id]
    if (was === undefined || !(d > 0)) return
    const now = this.v[id] = Math.min(1, was + d * (1 - was * 0.85))
    if (Math.floor(now * 10) > Math.floor(was * 10)) this.game.ui.hud.notify(t('eco.skill.up', { name: t('eco.skill.' + id), n: Math.floor(now * 10) * 10 }), 'ok')
  }

  update(dt) {
    const g = this.game, a = g.player
    if (!a?.alive) { this.last = null; return }
    const n = this.n, v = a.vehicle, p = this.last ||= { x: a.pos.x, z: a.pos.z }
    n.time += dt
    const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z)
    p.x = a.pos.x; p.z = a.pos.z
    // anything longer in one frame is a teleport
    if (d < 90 * dt + 0.5) {
      if (!v) n.walked += d
      else if (v.kind === 'boat') n.sailed += d
      else if (v.kind === 'heli' || v.kind === 'plane') { n.flown += d; if (v.driver === a && v.speed > 4) this.add('flying', dt * 0.0011) } else { n.driven += d; if (v.driver === a && Math.abs(v.speed) > 9) this.add('driving', d * 0.000022) }
    }
    // stamina: running trains it, and trained runners lose less of it
    const m = g.local.mover, s = m.stamina
    if (s < this.stam) { const lost = this.stam - s; this.add('stamina', lost * 0.012); m.stamina = Math.min(1, s + lost * 0.45 * this.v.stamina) }
    this.stam = m.stamina
  }
}

function round(o, k) { const r = {}; for (const i in o) r[i] = +o[i].toFixed(k); return r }
