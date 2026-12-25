// Parked cars from the bays of the road graph. Which bay is taken, and by what, follows from its number, so a street
// looks the same when a player comes back to it.
import { pickCar } from './mix.js'

const hash = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const RANGE = 135

export class Parking {
  constructor(traffic) { this.t = traffic; this.game = traffic.game; this.wait = 0; this.used = new Map(); this.held = new Map(); this.salt = 0 }

  reset() { this.used.clear(); this.held.clear(); this.wait = 0; this.salt = Math.floor(Math.random() * 1e5); this.fill = 3 }

  // is there really nothing standing in this bay?
  free(b, except = null) {
    if (this.held.has(b.id) || (this.t.closures.size && this.t.closures.covers(b.x, b.z, 4))) return false
    for (const v of this.game.vehicles.list) if (v !== except && Math.abs(v.pos.x - b.x) < 5 && Math.abs(v.pos.z - b.z) < 5 && Math.abs(v.pos.y - b.y) < 3 && Math.hypot(v.pos.x - b.x, v.pos.z - b.z) < (b.kind === 2 ? 2.4 : 4.9)) return false
    return true
  }

  update(dt) {
    if ((this.wait -= dt) > 0) return
    this.wait = 0.3
    const g = this.game, t = this.t, players = g.playerList()
    if (this.fill > 0) this.fill -= 0.3
    for (const [id, v] of this.held) if (v.bay?.id !== id || !g.vehicles.byId.has(v.id)) { this.held.delete(id); this.used.set(id, g.time) } else if (v.driver?.isPlayer || Math.hypot(v.pos.x - v.bay.x, v.pos.z - v.bay.z) > 6) { v.bay = null; this.held.delete(id); this.used.set(id, g.time) }
    const want = g.quality.cars * 1.6 * t.setting
    for (const p of players) {
      let near = 0
      for (const v of g.vehicles.list) if (!v.ai && !v.mission && Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < RANGE) near++
      if (near >= want) continue
      let best = null, bs = 1e9
      g.roads.eachBay(p.pos.x, p.pos.z, RANGE, (b, d) => {
        // angled bays fill up more than the kerb
        if (hash(b.id * 7 + this.salt) > (b.kind === 2 ? 0.62 : 0.34) || this.held.has(b.id) || g.time - (this.used.get(b.id) ?? -1e9) < 240) return
        const s = d + hash(b.id + this.salt) * 40
        if (s < bs && d > (this.fill > 0 ? 9 : 30) && this.free(b) && (this.fill > 0 || !t.seen(b.x, b.y + 1, b.z))) { bs = s; best = b }
      })
      if (!best) continue
      this.put(best)
      break
    }
  }

  put(b) {
    const g = this.game, r = hash(b.id * 13 + this.salt), k = (n) => hash(b.id * 31 + n + this.salt) - 0.5
    const id = pickCar(g.nav.zoneAt(b.x, b.z), () => r, true)
    // people do not park with a ruler
    const along = k(1) * (b.kind === 2 ? 0.5 : 1), fx = Math.sin(b.yaw), fz = Math.cos(b.yaw)
    const back = b.kind !== 2 && hash(b.id * 17 + this.salt) < 0.06 ? Math.PI : 0
    const v = g.vehicles.spawn(id, b.x + fx * along - fz * k(2) * 0.18, b.y, b.z + fz * along + fx * k(2) * 0.18, b.yaw + k(3) * 0.09 + back)
    // some owners lock up
    v.locked = v.kind === 'car' && hash(b.id * 41 + this.salt) < 0.18
    v.fuel = 0.12 + 0.88 * hash(b.id * 43 + this.salt)
    v.bay = b
    this.held.set(b.id, v)
    g.net?.sendVehicleSpawn(v)
    return v
  }
}
