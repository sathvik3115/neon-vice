// Traffic: AI cars on the road graph, their drivers, and the cars parked along the kerb. Decided on the host; guests
// see it through the ordinary vehicle and NPC mirroring.
import * as THREE from 'three'
import { Agent } from './traffic/Agent.js'
import { Parking } from './traffic/parking.js'
import { Places } from './traffic/places.js'
import { Closures } from './traffic/closures.js'
import { Jams, rush } from './traffic/jam.js'
import { HEAVY, MOVING, SETTING, busy, pickCar } from './traffic/mix.js'
import { buildWardrobe } from './traffic/wardrobe.js'
import { addDriver, angry, flee, getOut, seat } from './traffic/drivers.js'

const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _hit = {}, _o = {}, _q = {}
const FAR = 235, CREW_IN = 82, CREW_OUT = 98, SPARE = 8
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export default class Traffic {
  static id = 'traffic'
  static order = 30

  constructor(game) {
    this.game = game
    game.traffic = this
    this.agents = []
    this.people = []
    this.res = new Map()
    this.parking = new Parking(this)
    this.spots = new Places(this)
    this.closures = new Closures(this)
    this.jams = new Jams(this)
    this.setting = 1
    this.wet = 0
    this.rain = 0
    this.ms = 0
  }

  get roads() { return this.game.roads }
  init() { return buildWardrobe() }

  start() {
    const g = this.game
    this.stop()
    this.fill = 3
    this.spawnT = 0; this.crewT = 0; this.parkT = 20; this.peopleT = 0; this.sweepT = 1
    this.parking.reset()
    g.vehicles.extras.start()
    this.spots.start()
    this.offs = [
      // service vehicles have drivers of their own kind
      g.events.on('vehicleFire', ({ vehicle: v }) => { if (g.isHost) v.ai?.abandon?.(v.pos) }),
      g.events.on('vehicleImpact', () => { this._bang = g.time }),
      g.events.on('noise', (n) => {
        // footsteps and the like carry a loudness; gunfire does not
        if (n.loudness !== undefined) return
        // a crash makes a noise as well, but only gunfire empties the street
        if (this._bang === g.time) { this._bang = -1; return }
        if (g.isHost) this.scare(n.x, n.z, 48)
      }),
      g.events.on('vehicleExploded', ({ vehicle: v }) => { if (g.isHost) { if (v.ai) this.drop(v.ai); this.scare(v.pos.x, v.pos.z, 60) } }),
    ]
  }

  stop() {
    for (const f of this.offs || []) f()
    this.offs = null
    this.game.vehicles.extras.stop()
    this.spots.stop()
    this.agents.length = 0
    this.people.length = 0
    this.closures.clear(); this.jams.reset()
    this.res.clear()
  }

  // ---- hooks for other systems -------------------------------------------------------
  // The driver is pulled out by an actor; the car is free afterwards. Returns the driver or null.
  eject(vehicle, byActor = null) {
    const g = this.game, npc = vehicle.driver
    if (npc?.isPlayer) return null
    if (!g.isHost) {
      if (!npc) return null
      vehicle.ejectedAt = g.time
      vehicle.removeOccupant(npc)
      g.sysSend('traffic', { e: vehicle.id })
      return npc
    }
    const ag = vehicle.ai
    if (!ag && !npc) return null
    const who = npc || addDriver(g, vehicle)
    if (ag) this.drop(ag)
    vehicle.controller = null
    let side = 0
    if (byActor) side = Math.cos(vehicle.yaw) * (byActor.pos.x - vehicle.pos.x) - Math.sin(vehicle.yaw) * (byActor.pos.z - vehicle.pos.z) > 0 ? -1 : 1
    getOut(g, vehicle, who, side)
    _d.set(0, 0, 1)
    who.vis.stagger ? who.vis.stagger(_d) : who.vis.hit(_d)
    if (byActor) g.wanted?.crime?.(byActor, 1)
    if (byActor && who.alive && Math.random() < 0.25) angry(g, who, byActor, true, 12, (a) => flee(a, byActor.pos, 5))
    else flee(who, byActor?.pos, 9)
    g.events.emit('driverEjected', { npc: who, vehicle, by: byActor })
    return who
  }

  // A car with an NPC already at the wheel joins the traffic. The NPC belongs to the car from then on.
  adopt(vehicle, npc = vehicle.driver) {
    const g = this.game
    if (!g.isHost || !this.roads || !npc || npc.isPlayer || vehicle.ai || vehicle.wrecked || vehicle.sunk) return false
    const v = vehicle, near = this.roads.nearestLane(v.pos.x, v.pos.z, v.yaw, v.pos.y, 14) || this.roads.nearestLane(v.pos.x, v.pos.z, null, v.pos.y, 14)
    if (!near) return false
    seat(npc, v)
    npc.driver = true
    v.bay = null
    const L = near.lane, a = new Agent(this, v, L, near.s)
    a.npc = npc
    this.agents.push(a)
    const skew = wrap(v.yaw - this.roads.pointAt(L, near.s, _o).yaw), legs = [], y = v.pos.y
    const from = { x: v.pos.x, y, z: v.pos.z, w: v.yaw }
    let s = near.s, start = from
    if (Math.abs(skew) > 0.45) {
      // nose in: back out into the lane first
      s = Math.max(1, near.s - 7)
      const p = this.roads.pointAt(L, s, _o)
      const mid = { x: p.x, y: p.y, z: p.z, w: p.yaw }
      legs.push(leg(start, mid, true))
      start = mid
    }
    const s1 = Math.min(L.length - 0.5, s + (legs.length ? 7 : 12)), e = this.roads.pointAt(L, s1, _o)
    legs.push(leg(start, { x: e.x, y: e.y, z: e.z, w: e.yaw }, false))
    a.manoeuvre(legs, () => { a.lane = L; a.s = s1; a.off = 0; a.offT = 0; a.yawOff = 0; a.path.length = 0; a.plan(); a.state = 'drive'; v.reverse = false }, () => this.laneFree(L, s, 24, 14, v))
    return true
  }

  // The car parks at the kerb and its driver gets out. Out of sight that happens at once and the driver is returned,
  // standing beside the car and nobody's any more. In sight null is returned, the car drives into a bay ahead when
  // there is one, and `driverLeftCar { npc, vehicle }` follows once the driver is out.
  release(vehicle) {
    const a = vehicle?.ai, g = this.game
    if (!g.isHost || !a || a.state !== 'drive' || a.lane.turn || !vehicle.rail || vehicle.def.heavy) return null
    const bay = this._bayAhead(a, 8, 80)
    if (!bay) return null
    if (!this.seen(vehicle.pos.x, vehicle.pos.y + 1, vehicle.pos.z) && !this.seen(bay.x, bay.y + 1, bay.z)) {
      vehicle.place(bay.x, bay.y, bay.z, bay.yaw)
      return this._parked(a, bay)
    }
    a.goal = bay
    return null
  }

  // cars around a place take fright
  scare(x, z, r) { for (const a of [...this.agents]) { const p = a.v.pos, d = Math.hypot(p.x - x, p.z - z); if (d < r) a.panic(_p.set(x, p.y, z).clone()) } }

  // ---- questions the cars ask ------------------------------------------------------------
  places(j) { let l = this.res.get(j); if (!l) this.res.set(j, l = []); return l }

  near(pos, r) { for (const p of this.game.playerList()) if ((p.pos.x - pos.x) ** 2 + (p.pos.z - pos.z) ** 2 < r * r) return true; return false }

  // could a player see something appear here?
  seen(x, y, z) {
    const g = this.game, cam = g.camera.position
    for (const p of g.playerList()) {
      const here = p === g.player, ox = here ? cam.x : p.pos.x, oz = here ? cam.z : p.pos.z
      const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz)
      if (d > 175) continue
      if (d < 28) return true
      if (here) { g.camera.getWorldDirection(_d); const l = Math.hypot(_d.x, _d.z) || 1; if ((dx * _d.x + dz * _d.z) / (d * l) < 0.4) continue } else { if ((dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / d < 0) continue; return true }
      _p.set(x - cam.x, y - cam.y, z - cam.z)
      const l = _p.length()
      if (!g.world.raycast(cam, _p.multiplyScalar(1 / l), l - 1, _hit)) return true
    }
    return false
  }

  // room for a car on a lane: metres clear behind and in front of s
  laneFree(l, s, behind, ahead, me = null) {
    for (const v of this.game.vehicles.list) {
      if (v === me) continue
      const p = this.roads.pointAt(l, s, _q), dx = v.pos.x - p.x, dz = v.pos.z - p.z, R = Math.max(behind, ahead) + 7
      if (dx * dx + dz * dz > R * R || Math.abs(v.pos.y - p.y) > 4) continue
      const q = this.roads.project(l, v.pos.x, v.pos.z, _o, s)
      if (Math.abs(q.d) > 2.4) continue
      const ds = q.s - s
      if (ds > -behind - v.halfLen && ds < ahead + v.halfLen) return false
    }
    return true
  }

  behindFree(v) { return !this.blocked(v, true, 6.5) }

  // the first thing within `room` metres of the front (or back) bumper, or false
  blocked(v, back, room) {
    const s = back ? -1 : 1, fx = Math.sin(v.yaw) * s, fz = Math.cos(v.yaw) * s
    const hit = (x, z, r) => { const dx = x - v.pos.x, dz = z - v.pos.z, f = dx * fx + dz * fz; return f > 0 && f < v.halfLen + room + r && Math.abs(dx * fz - dz * fx) < v.def.width / 2 + r * 0.8 }
    for (const o of this.game.vehicles.list) if (o !== v && Math.abs(o.pos.y - v.pos.y) < 3 && Math.abs(o.pos.x - v.pos.x) + Math.abs(o.pos.z - v.pos.z) < 24) { const sx = Math.sin(o.yaw), sz = Math.cos(o.yaw); for (const b of o.def.balls) if (hit(o.pos.x + sx * b, o.pos.z + sz * b, o.radius)) return o }
    for (const p of this.people) if (!p.vehicle && p.alive && hit(p.pos.x, p.pos.z, 0.4)) return p
    return false
  }

  // the first metres of a lane are taken by something that does not move on
  full(l, v) {
    const need = v.def.length + 2.5
    for (const o of this.game.vehicles.list) {
      if (o === v) continue
      const dx = o.pos.x - l.x[0], dz = o.pos.z - l.z[0]
      if (dx * dx + dz * dz > 400 || o.vel.lengthSq() > 4) continue
      const q = this.roads.project(l, o.pos.x, o.pos.z, _o)
      if (Math.abs(q.d) < 1.8 && q.s > 0.1 && q.s - o.halfLen < need && Math.abs(o.pos.y - l.y[0]) < 3) return true
    }
    return false
  }

  // is somebody with a better right of way about to use this junction across our path?
  coming(me, T, rank, within) {
    const L = this.roads.lanes, j = this.roads.junctions[T.junction]
    for (const a of this.agents) {
      if (a === me || a.lane.turn || a.lane.junction !== T.junction || !a.path.length || a.res || a.state === 'out' || a.state === 'man') continue
      const U = L[a.path[0]]
      if (!U.turn || U.approach === T.approach) continue
      const light = this.roads.lightState(j.id, U.approach)
      if (light === 'red') continue
      const r = (U.turn === 'L' || U.turn === 'U' ? 1 : 0) + (light || j.approaches[U.approach].major ? 0 : 2)
      if (r > rank || (r === rank && !(a.wait > me.wait + 0.3))) continue
      const left = a.lane.length - a.s - a.v.halfLen
      if (a.speed < 1 && (left > 4 || a.why === 'full' || a.why === 'light')) continue
      if (left / Math.max(3, a.speed) > within) continue
      if (this.roads.conflicts(T.id, U.id)) return true
    }
    // players do not follow the plan: look at where they are going
    for (const v of this.game.vehicles.list) {
      if (v.ai || !v.driver || v.vel.lengthSq() < 9) continue
      const dx = j.x - v.pos.x, dz = j.z - v.pos.z, d = Math.hypot(dx, dz), sp = v.vel.length()
      if (d > 55 || d / sp > within) continue
      const ap = j.approaches[T.approach], fx = Math.sin(ap.yaw), fz = Math.cos(ap.yaw)
      if ((v.vel.x * dx + v.vel.z * dz) / (d * sp || 1) > 0.8 && Math.abs(v.vel.x * fx + v.vel.z * fz) / sp < 0.8) return true
    }
    return false
  }

  horn(v) {
    this.game.audio?.play('horn', { pos: v.pos, volume: 0.7, kind: v.def.kind })
    this.game.events.emit('horn', { vehicle: v })
    if (this.game.net && this.near(v.pos, 120)) this.game.sysSend('traffic', { h: v.id })
    this.horns = (this.horns || 0) + 1
  }

  onNet(from, m) {
    const g = this.game
    if (m.k === 'lid') { const v = g.vehicles.byId.get(m.v); if (v) g.vehicles.extras.apply(v, m.n, m.o); if (g.isHost) g.sysSend('traffic', m); return }
    if (m.k === 'theft') { if (g.isHost) g.wanted?.crime?.(g.actorById(from), 1, { kind: 'carTheft' }); return }
    if (m.h) { const v = g.vehicles.byId.get(m.h); if (v && !g.isHost) g.audio?.play('horn', { pos: v.pos, volume: 0.7, kind: v.def.kind }); return }
    if (m.e && g.isHost) { const v = g.vehicles.byId.get(m.e), by = g.actorById(from); if (v && by && by.pos.distanceTo(v.pos) < 12) this.eject(v, by) }
  }

  // ---- cars come and go ---------------------------------------------------------------------
  // no longer ours: an ordinary car from here on
  drop(a) {
    const i = this.agents.indexOf(a), v = a.v
    if (i >= 0) this.agents.splice(i, 1)
    a._release()
    if (v.ai === a) v.ai = null
    if (v.controller === a) v.controller = null
    if (v.rail) { v.rail = false; v.onWorld = false }
    v.active = true; v.idle = 0; v.aiCar = false
    v.left = this.game.time || 0.01
  }

  remove(a) {
    const v = a.v, g = this.game
    this.drop(a)
    if (a.npc && a.state !== 'out') { if (v.driver === a.npc) v.removeOccupant(a.npc); if (g.npcs.byId.has(a.npc.id) && !this._pass(a.npc)) g.npcs.remove(a.npc) }
    if (v.occupants.some(Boolean)) return
    g.net?.sendVehicleRemove(v)
    g.vehicles.remove(v)
  }

  // A driver whose car goes takes the next one that needs somebody, instead of being made anew a moment later.
  _pass(npc) {
    if (!npc.alive) return false
    const cop = npc.lookKind === 'cop'
    let best = null, bd = FAR
    for (const a of this.agents) if (!a.npc && !a.v.driver && a.state === 'drive' && (a.v.carId === 'police') === cop && (a.away ?? FAR) < bd) { bd = a.away; best = a }
    if (!best) return false
    seat(npc, best.v)
    best.npc = npc
    return true
  }

  spawnAt(lane, s, carId = null) {
    const g = this.game, p = this.roads.pointAt(lane, s, _o)
    let big = 0, bikes = 0
    for (const o of this.agents) { if (HEAVY.has(o.v.carId)) big++; if (o.v.kind === 'bike') bikes++ }
    const wide = lane.limit >= 12 && big < 1 + this.agents.length * 0.16
    const v = g.vehicles.spawn(carId || pickCar(g.nav.zoneAt(p.x, p.z), Math.random, false, wide, bikes < 3), p.x, p.y, p.z, p.yaw)
    const a = new Agent(this, v, lane, s)
    a.speed = Math.min(lane.limit * 0.7, a.v?.def.pedal ? 5 : 99)
    this.agents.push(a)
    g.net?.sendVehicleSpawn(v)
    if (v.kind === 'bike') this.crewT = 0 // nobody would believe a motorcycle without a rider
    return a
  }

  target(p) {
    const g = this.game, q = g.quality, full = { low: 5, medium: 7, high: 9 }[q.name] || q.cars
    return Math.round((MOVING[q.name] ?? 14) * Math.min(1, q.cars / full) * this.setting * busy(g.nav.zoneAt(p.pos.x, p.pos.z), g.sky.hour) * rush(g.sky.hour) * (g.mission?.def?.traffic ?? 1))
  }

  _populate(dt) {
    const g = this.game, players = g.playerList()
    if (this.fill > 0) this.fill -= dt
    if ((this.spawnT -= dt) > 0 || (this.fill <= 0 && !g.room('cars'))) return
    this.spawnT = this.fill > 0 ? 0.03 : 0.22
    // gone when far from everyone, or stuck where nobody looks
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i], v = a.v
      let d = 1e9, over = true
      for (const p of players) { const e = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); if (e < d) d = e }
      for (const p of players) if (p._cars === undefined || p._cars <= this.target(p) + 2) over = false
      if (d > FAR || v.sunk || (((d > 120 && over && !a.fleet) || a.stuck > 25 || (v.wrecked && d > 60)) && !this.seen(v.pos.x, v.pos.y + 1, v.pos.z)) || a.stuck > 90) { if (a.state === 'out' && d < FAR) continue; this.remove(a) }
    }
    for (const p of players) { p._cars = 0; for (const a of this.agents) if (Math.hypot(a.v.pos.x - p.pos.x, a.v.pos.z - p.pos.z) < 205) p._cars++ }
    const cap = this.target(players[0]) * Math.min(2.5, Math.max(1, players.length * 0.8))
    if (this.agents.length >= cap) return
    let p = null
    for (const q of players) if (q._cars < this.target(q) && (!p || q._cars < p._cars)) p = q
    if (!p) return
    const lead = p.vehicle ? 2.6 : 0
    const c = (this.fill <= 0 && this.jams.feed(p)) || this.roads.randomLanePoint(p.pos.x + p.vel.x * lead, p.pos.z + p.vel.z * lead, this.fill > 0 ? 22 : 45, 200)
    if (!c || c.s < 7 || c.s > c.lane.length - 9 || !this.laneFree(c.lane, c.s, 15, 15) || this.closures.shut(c.lane.id, c.s - 6, c.s + 14)) return
    if (players.some(q => Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < 20)) return
    if (this.fill <= 0 && this.seen(c.x, c.y + 1, c.z)) return
    this.spawnAt(c.lane, c.s)
  }

  // Drivers exist only near players. Making a person costs several milliseconds, so one whose car has gone out of
  // range moves to the next car that needs somebody.
  _crew(dt) {
    if ((this.crewT -= dt) > 0) return
    this.crewT = 0.12
    let add = null, bd = CREW_IN, spare = 0
    for (const a of this.agents) {
      let d = 1e9
      for (const p of this.game.playerList()) d = Math.min(d, Math.hypot(a.v.pos.x - p.pos.x, a.v.pos.z - p.pos.z))
      a.away = d
      if (a.npc && !this.game.npcs.byId.has(a.npc.id)) a.npc = null
      if (a.npc && d > CREW_OUT && a.v.kind !== 'bike' && a.state !== 'out' && ++spare > SPARE) a.crew(false)
      else if (!a.npc && !a.v.driver && (d < bd || a.v.kind === 'bike')) { bd = a.v.kind === 'bike' ? -1 : d; add = a }
    }
    if (!add) return
    const cop = add.v.carId === 'police'
    const from = this.agents.find(a => a.npc && a.v.kind !== 'bike' && a.away > CREW_OUT && a.state !== 'out' && a.npc.alive && a.v.driver === a.npc && (a.npc.lookKind === 'cop') === cop)
    if (!from) { add.crew(true); return }
    const n = from.npc
    from.npc = null
    from.v.removeOccupant(n)
    seat(n, add.v)
    add.npc = n
  }

  _bayAhead(a, from, to) {
    const v = a.v, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
    let best = null, bd = to
    this.roads.eachBay(v.pos.x, v.pos.z, to, (b, d) => {
      if (d >= bd || d < from || b.kind === 2 || Math.abs(wrap(b.yaw - v.yaw)) > 0.5) return
      if ((b.x - v.pos.x) * fx + (b.z - v.pos.z) * fz < from) return
      const q = this.roads.project(a.lane, b.x, b.z, _o)
      if (q.d < 1.4 || q.d > 7.6 || q.s < a.s + from || q.s > a.lane.length - 6 || !this.parking.free(b)) return
      bd = d; best = b
    })
    return best
  }

  // now and then somebody arrives
  _park(dt) {
    if ((this.parkT -= dt) <= 0) {
      this.parkT = 14 + Math.random() * 22
      const l = this.agents.filter(a => a.state === 'drive' && a.npc && !a.goal && !a.lane.turn && a.v.carId !== 'police' && a.v.kind === 'car' && !a.v.def.service && !a.fleet && this.near(a.v.pos, 80))
      for (let k = 0; k < 6 && l.length; k++) { const a = l.splice(Math.floor(Math.random() * l.length), 1)[0]; if (this.release(a.v) || a.goal) break }
    }
    for (const a of this.agents) {
      const b = a.goal
      if (!b) continue
      const q = this.roads.project(a.lane, b.x, b.z, _o), left = q.s - a.s
      if (a.state !== 'drive' || a.lane.turn || Math.abs(q.d) > 8 || left < 6 || !this.parking.free(b)) { a.goal = null; continue }
      a.slowPark = Math.min(8, 2.5 + left * 0.22)
      a.vmax = Math.min(a.vmax, a.slowPark)
      if (left > 8 + Math.abs(q.d) * 0.8 || a.pass || Math.abs(a.off) > 0.6) continue
      a.goal = null
      const v = a.v
      this.parking.held.set(b.id, v); v.bay = b
      a.manoeuvre([leg({ x: v.pos.x, y: v.pos.y, z: v.pos.z, w: v.yaw }, { x: b.x, y: b.y, z: b.z, w: b.yaw }, false)], () => { if (a.npc) this._parked(a, b); else this.drop(a) })
      a.speed = 2.5
    }
  }

  _parked(a, bay) {
    const g = this.game, v = a.v, npc = a.npc || addDriver(g, v)
    this.drop(a)
    v.bay = bay
    v.settled = false
    v.vel.set(0, 0, 0)
    this.parking.held.set(bay.id, v)
    getOut(g, v, npc, -1)
    g.events.emit('driverLeftCar', { npc, vehicle: v })
    return npc
  }

  settle() { if (this.roads && this.game.carsReady && this.game.player) this.spots.update(0); return true }

  // ---- frame ----------------------------------------------------------------------------------
  update(dt) {
    dt *= this.game.vehicles.timeScale
    const g = this.game
    if (this.roads && g.carsReady && g.player) this.spots.update(dt)
    if (!g.isHost || !this.roads || !g.carsReady || !g.player) return
    const t0 = performance.now()
    this.setting = SETTING[g.ui?.settings?.get('traffic')] ?? 1
    this.wet = g.weather?.wetness ?? 0
    this.rain = g.weather?.rain ?? 0
    if ((this.peopleT -= dt) <= 0) {
      this.peopleT = 0.1
      const l = this.people
      l.length = 0
      for (const p of g.playerList()) if (!p.vehicle && p.alive) l.push(p)
      for (const n of g.npcs.list) if (!n.vehicle && n.alive) l.push(n)
    }
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i], v = a?.v
      if (!a) continue
      // taken over by a player without a word, wrecked, or the driver is dead
      if (v.driver?.isPlayer || v.owner !== null && v.owner !== (g.net?.id ?? null)) { const n = a.npc; this.drop(a); if (n && a.state !== 'out' && g.npcs.byId.has(n.id)) { const d = v.driver; getOut(g, v, n); if (d && d !== n) v.occupants[0] = d; flee(n, v.pos, 8) } continue }
      if (v.wrecked || v.sunk || (a.npc && !a.npc.alive)) { if (v.wrecked || v.sunk || a.state !== 'out') { this.drop(a); continue } }
      a.update(dt)
    }
    this.jams.update(dt)
    this._park(dt)
    this._crew(dt)
    this._populate(dt)
    this.parking.update(dt)
    const ms = performance.now() - t0
    this.last = ms
    this.ms += (ms - this.ms) * 0.02
  }

  // numbers for tests
  stats() {
    const c = {}
    for (const a of this.agents) c[a.state + (a.why ? ':' + a.why : '')] = (c[a.state + (a.why ? ':' + a.why : '')] || 0) + 1
    return { cars: this.agents.length, crew: this.agents.filter(a => a.npc).length, moving: this.agents.filter(a => a.speed > 1).length, parked: this.parking.held.size, states: c, stuck: this.agents.filter(a => a.stuck > 8).length, ms: +this.ms.toFixed(3), horns: this.horns || 0, jams: this.jams.stats() }
  }
}

const leg = (a, b, rev) => ({ x0: a.x, y0: a.y, z0: a.z, w0: a.w, x1: b.x, y1: b.y, z1: b.z, w1: b.w, rev })
