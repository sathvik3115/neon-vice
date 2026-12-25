import { MASK } from '../world/Nav.js'

const STAR_AT = [0, 1, 4, 9, 16, 26]
const CREW = [0, 2, 3, 4, 5, 6]
const GUNS = [null, 'pistol', 'pistol', 'smg', 'smg', 'rifle']

// Host-side heat per player: crimes raise stars, police arrive, lying low loses them.
export class Wanted {
  constructor(game) {
    this.game = game
    this.heat = new Map()
    this.seenT = new Map()
    this.spawnT = 0
    this.enabled = true
  }

  stars(id) {
    const h = this.heat.get(id) || 0
    let s = 0
    for (let i = 1; i < STAR_AT.length; i++) if (h >= STAR_AT[i]) s = i
    return s
  }

  crime(actor, points) {
    if (!this.enabled || !actor?.isPlayer) return
    const before = this.stars(actor.id)
    this.heat.set(actor.id, Math.min(30, (this.heat.get(actor.id) || 0) + points))
    this.seenT.set(actor.id, this.game.time)
    this._sync(actor, before)
  }

  set(actor, stars) {
    const before = this.stars(actor.id)
    this.heat.set(actor.id, STAR_AT[Math.max(0, Math.min(5, stars))])
    this.seenT.set(actor.id, this.game.time)
    this._sync(actor, before)
  }

  clear(actor) {
    const before = this.stars(actor.id)
    this.heat.set(actor.id, 0)
    this._sync(actor, before)
  }

  _sync(actor, before) {
    const now = this.stars(actor.id)
    actor.wanted = now
    if (now !== before) this.game.onWantedChanged(actor, now, before)
  }

  update(dt) {
    const g = this.game
    if (!g.isHost) return
    for (const p of g.playerList()) {
      const stars = this.stars(p.id)
      p.wanted = stars
      if (!stars) continue
      if (!p.alive) { this.clear(p); continue }
      // seen by any living officer?
      let seen = false, cops = 0
      for (const n of g.npcs.list) {
        if (n.kind !== 'cop' || !n.alive) continue
        const d = n.pos.distanceTo(p.pos)
        if (d < 130) cops++
        if (n.ai.target === p && n.ai.vis && d < 70) seen = true
      }
      if (seen) this.seenT.set(p.id, g.time)
      const quiet = g.time - (this.seenT.get(p.id) || 0)
      if (quiet > 14) {
        const before = stars
        this.heat.set(p.id, Math.max(0, (this.heat.get(p.id) || 0) - dt * (1.2 + stars * 0.5)))
        this._sync(p, before)
      }
      this.spawnT -= dt
      if (cops < CREW[stars] && this.spawnT <= 0) {
        this.spawnT = 2.2
        const k = p.vehicle ? 1.5 : 1
        const c = g.nav.findNear(p.pos.x, p.pos.z, 42 * k, 75 * k, MASK.pave | MASK.road, Math.random, 20)
        if (c && c.y > 0.1) {
          const cop = g.npcs.spawn('cop', c.x, c.y, c.z, { weapon: GUNS[stars], aggressive: true, hp: 100 + stars * 12, acc: 0.75 + stars * 0.07, leash: 1e6 })
          cop.ai.state = 'combat'
          cop.ai.seen = g.time
          cop.ai.lastSeen.copy(p.pos)
          if (stars >= 2 && g.carsReady && Math.random() < 0.45) {
            const spot = g.vehicles.parkingSpot(c.x, c.z)
            if (spot && !g.vehicles.list.some(v => Math.hypot(v.pos.x - spot.x, v.pos.z - spot.z) < 8)) {
              const car = g.vehicles.spawn('police', spot.x, spot.y, spot.z, spot.yaw)
              car.sirenOn = true
              g.net?.sendVehicleSpawn(car)
            }
          }
        }
      }
    }
  }
}
