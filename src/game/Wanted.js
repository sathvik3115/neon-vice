import { STAR_AT, HEAT_MAX, LEVELS, difficulty } from '../systems/police/levels.js'

const clampStars = (n) => Math.max(0, Math.min(STAR_AT.length - 1, Math.floor(n)))

// Host-side heat per player. Crimes are queued and judged once a frame: they count when an officer saw them or when a
// witness reports them (src/systems/police.js does the seeing). Lying low loses the stars one by one.
export class Wanted {
  constructor(game) {
    this.game = game
    this.heat = new Map()
    this.track = new Map()
    this.queue = []
    this.enabled = true
    this.judge = null   // set by the police system: (crime) => was it seen by the law?
  }

  stars(id) {
    const h = this.heat.get(id) || 0
    let s = 0
    for (let i = 1; i < STAR_AT.length; i++) if (h >= STAR_AT[i]) s = i
    return s
  }

  // what the police know about a player: { seenT, known {x, y, z}, car, r, phase 'chase' | 'search', t, disguise }
  info(id) {
    let k = this.track.get(id)
    if (!k) this.track.set(id, k = { seenT: -99, known: { x: 0, y: 0, z: 0 }, car: null, r: 65, phase: 'chase', t: 0, disguise: false, shotT: -99, armedT: 0 })
    return k
  }

  // opts: { kind, pos, seen: true when it counts whoever saw it (alarms, ram raids on the police) }
  crime(actor, points, opts = {}) {
    if (!this.enabled || !actor?.isPlayer || !this.game.isHost) return
    this.queue.push({ actor, points, t: this.game.time, x: opts.pos?.x ?? actor.pos.x, y: opts.pos?.y ?? actor.pos.y, z: opts.pos?.z ?? actor.pos.z, kind: opts.kind || null, seen: !!opts.seen, victim: null })
  }

  // heat that certainly counts; `at` is where the police now believe the player to be
  add(actor, points, at = actor.pos) {
    if (!this.enabled || !actor?.isPlayer) return
    const before = this.stars(actor.id), k = this.info(actor.id)
    this.heat.set(actor.id, Math.min(HEAT_MAX, (this.heat.get(actor.id) || 0) + points))
    if (!before || at === actor.pos) this._sight(k, at, actor)
    this._sync(actor, before)
  }

  _sight(k, at, actor) {
    k.known.x = at.x; k.known.y = at.y; k.known.z = at.z
    k.seenT = this.game.time
    k.t = 0
    k.disguise = false
    if (at === actor.pos) k.car = actor.vehicle?.id || null
  }

  spotted(actor) { this._sight(this.info(actor.id), actor.pos, actor) }

  set(actor, stars) {
    const before = this.stars(actor.id)
    this.heat.set(actor.id, STAR_AT[clampStars(stars)])
    if (stars > 0) this.spotted(actor)
    this._sync(actor, before)
  }

  // one or more stars off, for bribes and lying low
  drop(actor, n = 1) {
    const before = this.stars(actor.id)
    if (!before) return
    const to = clampStars(before - n)
    this.heat.set(actor.id, to ? STAR_AT[to] + 0.4 : 0)
    this.info(actor.id).t = 0
    this._sync(actor, before, to ? null : 'lost')
  }

  clear(actor, why = 'clear') {
    const before = this.stars(actor.id)
    this.heat.set(actor.id, 0)
    this.queue = this.queue.filter(c => c.actor !== actor)
    this._sync(actor, before, why)
  }

  _sync(actor, before, why = null) {
    const now = this.stars(actor.id)
    actor.wanted = now
    if (now === before) return
    this.game.onWantedChanged(actor, now, before)
    if (!now) this.game.events.emit('wantedCleared', { actor, why: why || 'lost' })
  }

  update(dt) {
    const g = this.game
    if (!g.isHost) return
    if (this.queue.length) {
      for (const c of this.queue.splice(0)) if (c.seen || !this.judge || this.judge(c)) this.add(c.actor, c.points)
    }
    for (const p of g.playerList()) {
      const stars = this.stars(p.id)
      p.wanted = stars
      if (!stars) continue
      if (!p.alive) { this.clear(p, 'dead'); continue }
      const k = this.info(p.id), L = LEVELS[stars]
      k.r = L.radius
      if (g.time - k.seenT < 2.5) { k.phase = 'chase'; k.t = 0; continue }
      k.phase = 'search'
      // out of sight in another car than the one they are looking for
      if (!k.disguise && (p.vehicle?.id || null) !== k.car && p.vehicle) k.disguise = true
      const out = Math.hypot(p.pos.x - k.known.x, p.pos.z - k.known.z) > k.r
      k.t += dt * (out ? 1 : 0.4) * (k.disguise ? 1.5 : 1)
      if (k.t > L.hide * difficulty(g).hide) this.drop(p)
    }
  }

  reset() { this.heat.clear(); this.track.clear(); this.queue.length = 0 }
}
