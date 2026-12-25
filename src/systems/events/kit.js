// What every street scene shares: finding a place nobody is looking at, hiring people and cars, and letting them go again.
import * as THREE from 'three'
import { G } from '../peds/grid.js'
import { prime } from '../peds/brain.js'
import { drop, start } from '../peds/tasks.js'

export const R = Math.random
export const pick = (l) => l[Math.floor(R() * l.length)]
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export class Scene {
  constructor(sys, kind, id) {
    this.sys = sys; this.game = sys.game; this.crowd = sys.game.npcs.crowd
    this.kind = kind; this.id = id
    this.pos = { x: 0, y: 0, z: 0 }
    this.people = []; this.cars = []
    this.t = 0; this.life = 70
    this.phase = 'start'
    this.use = null      // { k: string key, hold, n: npc id | null, x, y, z, car }
    this.to = null       // [x, z] of a finish
    this.fx = null       // flames: [x, y, z, yaw]
    this.signs = null    // npc ids that carry a placard
    this.over = false
  }

  // ---- places ----
  // open pavement near a player, out of everybody's sight
  spot(p, r0 = 26, r1 = 70, wide = 0) {
    const q = this.crowd.grid
    for (let k = 0; k < 10; k++) {
      const i = q.pick(p.x, p.z, r0, r1, 1 << G.pave | 1 << G.other, 8)
      if (i < 0) continue
      const x = q.cx(i), z = q.cz(i), y = q.height(i)
      if (y < 0.15 || y > 60 || Math.abs(y - p.y) > 10 || (r0 > 8 && this.crowd.seen(x, y, z))) continue
      if (wide && [0, 1.57, 3.14, 4.71].some(h => { const c = q.at(x + Math.sin(h) * wide, z + Math.cos(h) * wide); return !c || q.isRoad(c) })) continue
      return { x, y, z }
    }
    return null
  }
  // kerbside space with room for `n` cars behind each other
  kerb(p, r0 = 28, r1 = 85, n = 1) {
    const g = this.game, l = []
    if (!g.roads || !g.carsReady) return null
    g.roads.eachBay(p.x, p.z, r1, (b, d) => { if (d > r0 && Math.abs(b.y - p.y) < 10) l.push(b) })
    for (let k = 0; k < 14 && l.length; k++) {
      const b = l.splice(Math.floor(R() * l.length), 1)[0], s = Math.sin(b.yaw), c = Math.cos(b.yaw)
      let ok = !g.traffic?.seen?.(b.x, b.y + 1, b.z)
      for (let i = 0; ok && i < n; i++) { const x = b.x - s * 5.6 * i, z = b.z - c * 5.6 * i; if (g.vehicles.list.some(v => flat(v.pos, { x, z }) < 5.2) || !this.crowd.grid.at(x, z)) ok = false }
      if (ok) return { x: b.x, y: b.y, z: b.z, yaw: b.yaw, bay: b }
    }
    return null
  }

  // ---- people and cars ----
  person(kind, x, z, yaw = 0, y = this.pos.y) {
    const g = this.game, h = g.world.ready(x, z, 6) ? g.world.ground(x, z, y + 1.2, 3, {})?.y : null
    const a = g.npcs.spawn('ped', x, h ?? y, z, { lookKind: kind, seed: Math.floor(R() * 60), yaw })
    prime(this.crowd, a)
    a.crowd = true; a.scene = this
    this.people.push(a)
    return a
  }
  // somebody who is already here, not busy with anything special
  passer(x, z, r, f = null) {
    let best = null, bd = r
    for (const a of this.crowd.walkers) { const p = a.ped; if (!p || a.gang || a.scene || a.brain || a.sit || a.downT || p.mode !== 'calm' || p.lead || p.mates || p.task?.talk || p.task?.id === 'errand' || (f && !f(a))) continue; const d = Math.hypot(a.pos.x - x, a.pos.z - z); if (d < bd) { bd = d; best = a } }
    if (best) { best.scene = this; this.people.push(best) }
    return best
  }
  act(a, t) { if (a.alive && a.kind === 'ped' && !a.vehicle) { if (!a.ped) prime(this.crowd, a); if (a.ped.mode === 'calm') return start(a, a.ped, 'scene', t) } return false }
  free(a) { if (a.ped?.task?.id === 'scene') drop(a, a.ped); if (a.scene === this) a.scene = null }
  // still playing along: alive, on their feet and not frightened off
  calm(a) { return a.alive && !a.downT && a.kind === 'ped' && (!a.ped || a.ped.mode === 'calm') }

  car(id, p, back = 0) {
    const g = this.game, v = g.vehicles.spawn(id, p.x - Math.sin(p.yaw) * back, p.y, p.z - Math.cos(p.yaw) * back, p.yaw, p.color ? { color: p.color } : {})
    v.scripted = this
    g.net?.sendVehicleSpawn(v)
    this.cars.push(v)
    return v
  }
  drive(a, v) {
    const g = this.game
    if (!a?.alive || !v || v.wrecked || v.occupants.some(Boolean) || !g.vehicles.byId.has(v.id)) return
    v.signal = 0; v.scripted = null
    if (a.ped) drop(a, a.ped)
    a.scene = null
    this.crowd.driveOff(a, a.ped || prime(this.crowd, a), v)
  }
  // walk round to the driver's door and leave
  goDrive(a, v) {
    const e = v.exitPoint(0, new THREE.Vector3())
    const ok = this.act(a, { x: e.x, z: e.z, yaw: v.yaw - Math.PI / 2, acts: [[null, 0.3]], enter: () => this.drive(a, v) })
    // the way round the car can be barred: they still get in
    this.crowd.later(9, () => { if (a.alive && !a.vehicle && a.ped?.mode === 'calm' && flat(a.pos, v.pos) < 7) this.drive(a, v) })
    return ok
  }

  // ---- telling ----
  set(phase, more = {}) { this.phase = phase; Object.assign(this, more); this.sys.told(this) }
  // nearest player on foot or in a car, with the distance
  who(pos = this.pos) { let b = null, bd = 1e9; for (const p of this.game.playerList()) { const d = flat(p.pos, pos); if (p.alive && p.pos.y < 500 && d < bd) { bd = d; b = p } } return [b, bd] }
  pay(actor, n, key, vars) { this.game.city?.pay(actor, n, key, vars) }
  word(actor, n, pos = this.pos) { this.game.city?.memory.word(actor, pos.x, pos.z, n) }

  // ---- for the kinds ----
  begin() { return false }
  tick() {}
  used() {}
  hurt() {}
  end() {
    for (const a of this.people) { if (a.brain && a.sceneBrain) { a.brain = null; a.sceneBrain = false; a.ped = null } this.free(a) }
    for (const v of this.cars) if (v.scripted === this) { v.scripted = null; v.stray = true }
  }
}
