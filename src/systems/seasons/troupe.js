// The people and cars that belong to a special day. The host hires them when a player comes near and lets them go again
// when everybody has left; guests see them through the ordinary mirror.
import { Scene, flat } from '../events/kit.js'

const NEAR = 120, GONE = 175
// a person is a draw call and a thousand triangles
const MOST = { low: 4, medium: 6 }

// roles: () => [{ kind, x, z, yaw, acts, run }], cars: [{ id, x, z, yaw }]; run: (npc, dt, npcs) for people with a mind of their own
export class Troupe extends Scene {
  constructor(game, id, spot, roles, cars = []) {
    super({ game, told() {} }, id, 'season-' + id)
    this.spot = spot; this.roles = roles; this.wanted = cars
    this.pos = { x: spot.x, y: game.nav.heightAt(spot.x, spot.z) ?? 4, z: spot.z }
    this.here = false; this.queue = []; this.crew = []; this.wait = 0; this.again = 0
  }

  near(r) { return this.game.playerList().some((p) => p.alive && p.pos.y < 500 && flat(p.pos, this.spot) < r) }

  update(dt, open) {
    const g = this.game
    if (!g.isHost || !g.npcs.crowd?.grid?.ready) return
    if (!this.here) {
      if ((this.wait -= dt) > 0) return
      this.wait = 0.5
      if (!open || !this.near(NEAR)) return
      this.here = true
      const l = this.roles(), n = (MOST[g.quality.name] ?? 8) + (this.kind === 'marathon' ? 4 : 0) // no traffic there to pay for
      this.queue = l.filter((_, i) => l.length <= n || Math.floor((i + 1) * n / l.length) > Math.floor(i * n / l.length)).map((r) => ({ r }))
      for (const c of this.wanted) this.queue.push({ c })
      return
    }
    // one at a time, so nobody notices the bill
    if (this.queue.length) {
      const { r, c } = this.queue.shift(), y = g.nav.heightAt((r || c).x, (r || c).z) ?? this.pos.y
      if (r) {
        const a = this.person(r.kind, r.x, r.z, r.yaw ?? 0, y)
        this.crew.push({ a, r })
        if (r.run) { a.sceneBrain = true; a.brain = r.run }
      } else if (g.carsReady && !g.vehicles.list.some((v) => flat(v.pos, c) < 4)) {
        const v = this.car(c.id, { ...c, y: (g.world.ground(c.x, c.z, y + 2, 5, {})?.y ?? y) + 0.05 })
        v.show = true
      }
      return
    }
    if ((this.wait -= dt) > 0) return
    this.wait = 1
    if (!open || !this.near(GONE)) return this.leave(!open)
    for (let i = this.crew.length - 1; i >= 0; i--) {
      const { a, r } = this.crew[i]
      if (!a.alive || a.downT || a.vehicle || (a.ped && a.ped.mode !== 'calm')) { this._loose(a); this.crew.splice(i, 1); continue }
      if (!r.run && a.ped?.task?.id !== 'scene') this.act(a, { x: r.x, z: r.z, yaw: r.yaw ?? a.yaw, acts: r.acts() })
    }
    // somebody drove a show car away
    for (let i = this.cars.length - 1; i >= 0; i--) { const v = this.cars[i]; if (v.wrecked || v.occupants.some(Boolean) || !g.vehicles.byId.has(v.id)) { v.scripted = null; v.show = false; v.stray = true; this.cars.splice(i, 1); g.events.emit('showCarTaken', { vehicle: v, by: v.driver }) } }
  }

  _loose(a) { if (a.sceneBrain) { a.brain = null; a.sceneBrain = false } this.free(a) }

  // walk: they stroll off as ordinary people; otherwise nobody is there to see it
  leave(walk) {
    const g = this.game
    for (const { a } of this.crew) { this._loose(a); if (!walk && g.npcs.byId.has(a.id) && a.alive) g.npcs.remove(a) }
    for (const v of this.cars) { v.scripted = null; if (g.vehicles.byId.has(v.id) && !v.occupants.some(Boolean)) { g.net?.sendVehicleRemove(v); g.vehicles.remove(v) } }
    this.crew.length = this.cars.length = this.people.length = this.queue.length = 0
    this.here = false; this.wait = 4
  }
}
