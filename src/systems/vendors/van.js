// The ice cream van: a pickup with a cone on its back that drives a round past the players, stops, plays its tune and
// serves until nobody comes any more. The host drives; every machine draws the body on the car it is told about.
import { Mesh } from 'three'
import { Build } from '../streetlife/build.js'
import { RoadDriver } from '../police/driver.js'
import { drop, start } from '../peds/tasks.js'
import { vanBody } from './models.js'
import { KIND, openAt } from './goods.js'

const R = Math.random, one = (l) => l[Math.floor(R() * l.length)]
const SIDE = 1.95, QUEUE = 3

export class Van {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.v = null; this.waitT = 25 + R() * 60; this.phase = 'none'; this.id = null; this.stops = 0; this.line = []; this.serveT = 0; this.callT = 0 }
  stop() { this._end(true); this.mesh?.removeFromParent(); this.mesh?.geometry.dispose(); this.mesh = null }

  // ---- drawing, everywhere ----
  build() { if (this.mesh) return; const b = new Build(); vanBody(b); this.mesh = new Mesh(b.done(), this.game.streetlife?.mat); this.mesh.name = 'ice-cream-van' }
  told(info) { this.id = info?.v ?? null }
  show(dt) {
    const g = this.game, v = this.id ? g.vehicles.byId?.get(this.id) : null, root = v && v.vis
    if (!root) { if (this.mesh?.parent) this.mesh.removeFromParent(); return }
    this.build()
    if (this.mesh.parent !== root) { this.mesh.frustumCulled = true; this.mesh.castShadow = false; root.add(this.mesh) }
    // the tune: at every stop, and now and then on the way
    if (v.vel.lengthSq() > 1) { this.tuneT = Math.min(this.tuneT ?? 6, 6); if ((this.tuneT -= dt) <= 0) { this.tuneT = 14; this._tune(v) } this.rung = false } else if (!this.rung) { this.rung = true; this._tune(v) }
  }
  _tune(v) { if (v.pos.distanceTo(this.game.player.pos) < 110) this.game.audio?.play('iceCreamVan', { pos: v.pos }) }

  // ---- the round (host) ----
  get stand() { return this.phase === 'serve' ? this.st : null }
  info() { return this.v ? { id: 'van', kind: 'ice', v: this.v.id, ...(this.stand ? { x: +this.st.x.toFixed(2), y: +this.st.y.toFixed(2), z: +this.st.z.toFixed(2), yaw: +this.st.yaw.toFixed(3), manned: this.st.manned } : { x: 0, y: -99, z: 0, yaw: 0, manned: false }) } : null }

  _begin() {
    const g = this.game, c = g.npcs.crowd, who = one(g.playerList()), T = g.traffic
    if (!who || who.pos.y > 500 || !g.roads || !g.carsReady) return false
    const p = g.roads.randomLanePoint(who.pos.x, who.pos.z, 95, 180, R, 8)
    if (!p || p.lane.turn || Math.abs(p.y - who.pos.y) > 12 || (T && (!T.laneFree(p.lane, p.s, 12, 10) || T.seen(p.x, p.y + 1, p.z)))) return false
    const v = this.v = g.vehicles.spawn('hauler', p.x, p.y, p.z, p.yaw, { color: 0xfdf3dc })
    g.net?.sendVehicleSpawn(v)
    const a = this.driver = g.npcs.spawn('ped', p.x, p.y, p.z, { lookKind: 'vendor', seed: 777, group: 'icecream' })
    a.ped = null
    v.enter(a, 0); a.driver = true
    a.brain = (n) => { if (n.vehicle) { n.pos.copy(n.vehicle.pos); n.vel.copy(n.vehicle.vel); n.yaw = n.vehicle.yaw } else { n.brain = null; n.ped = null; n.driver = false; n.group = null } }
    this.d = new RoadDriver(g, v, 9)
    this.d.calm = true
    this.id = v.id; this.stops = 0; this.lifeT = 260; this.hp = v.hp
    this._next(who.pos)
    this.sys.changed = true
    return true
  }
  // a stretch of road beside a wide pavement, near the player
  _next(p) {
    const g = this.game, L = g.roads, grid = g.npcs.crowd.grid
    let best = null, bc = 1e9
    for (let i = 0; i < 14; i++) {
      const q = L.randomLanePoint(p.x, p.z, this.stops ? 45 : 12, 130, R, 5)
      if (!q || q.lane.turn || q.s < 14 || q.lane.length - q.s < 14) continue
      // the kerb is on the right of the lane, which is -X when looking along +Z
      let side = 99
      for (let k = 2; k < 8; k++) { const c = grid.at(q.x - Math.cos(q.yaw) * k, q.z + Math.sin(q.yaw) * k); if (c && !grid.isRoad(c)) { side = k; break } }
      if (side > 6) continue
      const d = Math.hypot(q.x - p.x, q.z - p.z), h = Math.atan2(q.x - this.v.pos.x, q.z - this.v.pos.z) - this.v.yaw, c = side * 6 + d * 0.5 + (1 - Math.cos(h)) * 50
      if (c < bc) { bc = c; best = { x: q.x, z: q.z } }
    }
    this.phase = 'drive'; this.legT = 60
    if (best) { this.d.go(best.x, best.z); return }
    this._bye()
  }
  _bye() { const g = this.game, q = g.roads.randomLanePoint(this.v.pos.x, this.v.pos.z, 250, 420, R, 10); this.phase = 'leave'; this.legT = 60; if (q) this.d.go(q.x, q.z) }

  _halt() {
    const v = this.v, s = Math.sin(v.yaw), k = Math.cos(v.yaw)
    this.d.halt()
    // customers stand on the kerb side of the hatch
    const x = v.pos.x - s * 1.4 - k * 1.05, z = v.pos.z - k * 1.4 + s * 1.05, yaw = Math.atan2(-k, s)
    this.st = { id: 'van', kind: 'ice', x, y: v.pos.y - 0.1, z, yaw, vendor: this.driver, manned: true, line: this.line, cart: null }
    this.phase = 'serve'; this.stops++; this.stayT = 24 + R() * 14; this.callT = 1; this.idle = 0
    this.sys.changed = true
  }
  _place(i) { const p = this.sys.at(this.st, [0, 0.75, 1.6][i], 0.95 + i * 0.12); return { x: p.x, z: p.z, yaw: this.st.yaw + Math.PI - (i ? 0.6 : 0) } }
  _serve(dt) {
    const g = this.game, c = g.npcs.crowd, l = this.line, K = KIND.ice
    for (let i = l.length - 1; i >= 0; i--) { const a = l[i]; if (a.alive && a.ped?.mode === 'calm' && a.ped.task?.id === 'queue') continue; l.splice(i, 1); this.moved = true }
    if (this.moved) { this.moved = false; l.forEach((a, i) => { if (a.ped.task.step !== 'go') start(a, a.ped, 'queue', { ...this._place(i), acts: [[null, 1e9]] }) }) }
    const a = l[0]
    if (a && a.ped.task.step === 'act') {
      this.serveT += dt; a.emote = this.serveT < 1.2 ? 'point' : this.serveT < 2.6 ? 'talk' : null
      if (this.serveT > K.serve) { this.serveT = 0; l.shift(); this.moved = true; this.sys.count.served++; const path = c.stroll(a, a.ped); if (path) start(a, a.ped, 'eat', { path, walk: 'eat', bought: 'ice' }); else drop(a, a.ped); c.say(a, 'served') }
    }
    if ((this.callT -= dt) <= 0) {
      this.callT = 1.2
      if (l.length < QUEUE && this.stayT > 6 && c.maySearch()) {
        const near = c.walkers.filter(n => { const q = n.ped; return q && !n.stand && !n.gang && !n.scene && !n.brain && !q.lead && !q.mates && q.mode === 'calm' && q.task?.id === 'stroll' && !q.crossing && !(q.boughtT > g.time) && Math.hypot(n.pos.x - this.st.x, n.pos.z - this.st.z) < 38 }), n = near.length ? one(near) : null, p = n && this._place(l.length), path = p && c.path(n, n.ped, p.x, p.z)
        if (path) { start(n, n.ped, 'queue', { path, ...p, pace: 1.5, acts: [[null, 1e9]] }); n.ped.boughtT = g.time + 240; l.push(n) }
      }
    }
  }
  _scatter() { for (const a of this.line) if (a.ped?.task?.id === 'queue') drop(a, a.ped); this.line.length = 0; this.serveT = 0 }

  update(dt) {
    const g = this.game, v = this.v
    if (!v) {
      if ((this.waitT -= dt) > 0) return
      this.waitT = 20
      if (!openAt('ice', g.sky.hour) || (g.weather?.rain ?? 0) > 0.35 || g.story?.run || g.player.pos.y > 500 || !g.room('people')) return
      if (this._begin()) this.waitT = 150 + R() * 150
      return
    }
    const a = this.driver, d = g.npcs.crowd.nearest(v.pos.x, v.pos.z)
    if (!g.vehicles.byId.has(v.id) || !a.alive || a.vehicle !== v || v.wrecked || v.sunk) { this._end(false); return }
    this.lifeT -= dt
    this.d.update(dt)
    // shots or a hard knock: off it goes
    const scared = v.hp < this.hp - 25 || g.npcs.crowd.incidents.some(i => (i.kind === 'body' || i.kind === 'fire') && Math.hypot(i.x - v.pos.x, i.z - v.pos.z) < 26) || (g.npcs.noise.t > g.time - 1 && Math.hypot(g.npcs.noise.x - v.pos.x, g.npcs.noise.z - v.pos.z) < 40)
    this.hp = v.hp
    if (scared && this.phase !== 'leave') { this._scatter(); this.d.calm = false; this.d.top = 20; this._bye(); this.sys.changed = true; return }
    if (this.phase === 'serve') {
      this.stayT -= dt
      this._serve(dt)
      if (this.stayT < 0 && !this.line.length || this.stayT < -14) { this._scatter(); this.sys.changed = true; if (this.stops >= 3 || this.lifeT < 40) this._bye(); else this._next(one(g.playerList()).pos) }
      return
    }
    this.legT -= dt
    if (this.phase === 'drive' && this.d.arrived && Math.abs(v.speed) < 0.7) this._halt()
    else if (this.phase === 'drive' && this.legT < 0) this._bye()
    if (d > 230 || (this.phase === 'leave' && d > 120 && !g.traffic?.seen(v.pos.x, v.pos.y + 1, v.pos.z)) || this.legT < -60) this._end(true)
  }
  _end(remove) {
    const g = this.game, v = this.v, a = this.driver
    this._scatter()
    this.v = this.driver = this.st = null; this.phase = 'none'; this.id = null; this.sys.changed = true
    this.waitT = this.stops ? 120 + R() * 160 : 20
    if (!v) return
    this.d.free()
    if (!remove) { if (a) { a.group = null } v.stray = true; return }
    if (a && g.npcs.byId.has(a.id)) { if (a.vehicle) v.removeOccupant?.(a); g.npcs.remove(a) }
    if (g.vehicles.byId.has(v.id)) g.vehicles.remove(v)
  }
  stats() { return this.v ? { phase: this.phase, stops: this.stops, d: Math.round(this.v.pos.distanceTo(this.game.player.pos)), sp: +this.v.speed.toFixed(1), line: this.line.length } : +this.waitT.toFixed(0) }
}
