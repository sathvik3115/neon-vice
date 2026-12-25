// A police vehicle with its crew: answers a call, chases, boxes in, lets the crew out, picks them up and goes home.
import { FLEET, LEVELS, difficulty } from './levels.js'
import { RoadDriver, lineOpen } from './driver.js'
import { dist } from './officer.js'

const R = Math.random
const pick = (a) => (Array.isArray(a) ? a[Math.floor(R() * a.length)] : a)

export class Unit {
  constructor(S, kind, v, target) {
    this.S = S
    this.game = S.game
    this.kind = kind
    this.fleet = FLEET[kind]
    this.v = v
    this.target = target?.isPlayer ? target : null
    this.crew = []
    this.need = Math.min(this.fleet.crew, v.def.seats.length)
    this.extra = this.fleet.extra || 0
    this.mode = 'chase'
    this.role = 0
    this.t = 0
    this.thinkT = R() * 0.2
    this.stillT = 0
    this.seatT = 0
    this.lastHit = v.hit?.t ?? -99
    this.loops = 0
    this.drive = new RoadDriver(S.game, v, this.fleet.speed)
    v.beacon = true
    v.hp = Math.max(v.hp, kind === 'patrol' || kind === 'unmarked' ? 1100 : 2200)
    this.siren(true)
  }

  siren(on) { this.v.sirenOn = on; this.drive.siren = on }

  // people are made one at a time and only close to players
  man(dt) {
    if ((this.seatT -= dt) > 0 || this.crew.length >= this.need || this.manned || !(this.drive.dist < 130) || !this.S.maySpawn()) return
    this.seatT = 0.1
    const seat = this.crew.length
    this.S.seat(this.recruit(), this.v, seat)
    if (this.crew.length >= this.need) this.manned = true
  }

  recruit() {
    const f = this.fleet, p = this.target, L = LEVELS[Math.max(1, p?.wanted || 1)], v = this.v
    const n = this.S.officer(f.look, v.pos.x, v.pos.y, v.pos.z, { guns: f.guns || L.guns, hp: f.hp || L.hp, armor: f.armor ?? L.armor, target: p, unit: this, seat: this.crew.length })
    this.crew.push(n)
    return n
  }

  get alive() { let k = 0; for (const n of this.crew) if (n.alive) k++; return k }

  // everybody out
  dismount(mode = 'hunt') {
    const v = this.v
    this.drive.halt()
    while (!this.manned && this.crew.length < this.need) this.S.seat(this.recruit(), v, this.crew.length)
    this.manned = true
    for (const n of this.crew) if (n.alive && n.vehicle === v) { this.S.getOut(n, v); n.cop.mode = mode; n.cop.target = this.target; n.cop.engaged = false; n.cop.spot = null; n.cop.tried = false }
    this.outAs = mode
    this.outT = 0
    this.mode = 'foot'
    this.t = 0
  }

  update(dt) {
    const v = this.v
    this.t += dt
    for (let i = this.crew.length - 1; i >= 0; i--) { const n = this.crew[i]; if (!this.game.npcs.byId.has(n.id)) this.crew.splice(i, 1) }
    if (v.wrecked || v.sunk || v.driver?.isPlayer || (v.owner !== null && !this.game.vehicles.isMine(v)) || !this.game.vehicles.byId.has(v.id)) { this.S.disband(this); return }
    // soldiers from under the canvas, one by one
    if (this.extra > 0 && this.mode === 'foot' && (this.outT = (this.outT || 0) + dt) > 0.25) {
      this.outT = 0
      const n = this.recruit()
      S_place(this.S, n, v, this.extra--)
      n.cop.mode = this.outAs
      n.cop.seat = -1
    }
    if (this.manned && !this.alive && !this.due) { this.S.disband(this); return }
    // the one at the wheel is dead or pulled out: the rest carry on without the car
    if (this.manned && (this.mode === 'chase' || this.mode === 'leave') && !(v.driver?.alive)) { this.dismount(this.mode === 'leave' ? 'home' : 'hunt'); return }
    this.man(dt)
    this.drive.update(dt)
    if (v.hit && v.hit.t !== this.lastHit) { this.lastHit = v.hit.t; this._bumped(v.hit) }
    if ((this.thinkT -= dt) <= 0) { this.thinkT = 0.18; this[this.mode]?.(0.18) }
  }

  _bumped(h) {
    const g = this.game, p = h.other?.driver
    if (!p?.isPlayer || h.impact < 5) return
    // who drove into whom?
    const o = h.other, dx = this.v.pos.x - o.pos.x, dz = this.v.pos.z - o.pos.z, l = Math.hypot(dx, dz) || 1
    if ((o.vel.x * dx + o.vel.z * dz) / l > 5 && g.time - (this.ramT ?? -9) > 4) { this.ramT = g.time; g.wanted.crime(p, 1, { kind: 'ram', seen: true }) }
  }

  chase(dt) {
    const S = this.S, g = this.game, p = this.target, v = this.v, D = this.drive
    const stars = p?.wanted || 0
    if (!stars || !p.alive) { this.goHome(); return }
    const k = g.wanted.info(p.id), L = LEVELS[stars]
    const d = dist(v.pos, p.pos)
    // eyes in the car
    if (d < 75 && this.crew.some(n => n.alive && n.vehicle === v) && S.sees(this.crew[0], p, d)) g.wanted.spotted(p)
    const known = g.time - k.seenT < 2.5 || !!S.indoors.door(p)   // interiors: surrounded in a building
    // left far behind: someone nearer takes over
    if (d > 260 && this.t > 8 && !S.traffic?.near(v.pos, 180)) { S.remove(this); return }
    // the car is done for
    if (v.hp < 260 || D.jams > 4) { if (d < 80 || S.traffic?.near(v.pos, 80)) { this.dismount(); this.spent = true } else S.remove(this); return }
    if (!known) { this._comb(k); return }
    this.loops = 0
    D.prey = null
    const car = p.vehicle
    if (car) {
      const sp = Math.abs(car.speed)
      this.stillT = sp < 1.8 ? this.stillT + dt : 0
      if (this.stillT > 0.9 && d < 17) { if (D.stopped || Math.abs(v.speed) < 3) { this.stillT = 0; this.dismount() } else D.halt(); return }
      if (d < 55 && (d < 14 || lineOpen(g, v.pos.x, v.pos.z, p.pos.x, p.pos.z))) { this._close(p, car, sp, d, L); return }
      D.go(p.pos.x + car.vel.x * 1.6, p.pos.z + car.vel.z * 1.6)
      return
    }
    // on foot: get close, stop, get out
    if (d < 15 || (d < 32 && D.arrived) || (D.arrived && d < 90)) { D.halt(); if (Math.abs(v.speed) < 3.5) this.dismount(); return }
    if (d < 34 && lineOpen(g, v.pos.x, v.pos.z, p.pos.x, p.pos.z)) { const u = Math.max(0, d - 11) / d; D.direct(v.pos.x + (p.pos.x - v.pos.x) * u, v.pos.z + (p.pos.z - v.pos.z) * u, 4 + d * 0.35); return }
    D.go(p.pos.x, p.pos.z)
  }

  // beside, behind and in front of the car they are after
  _close(p, car, sp, d, L) {
    const g = this.game, v = this.v, D = this.drive, fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), lead = Math.min(0.8, d / 40)
    const px = p.pos.x + car.vel.x * lead, pz = p.pos.z + car.vel.z * lead
    const ram = L.ram * difficulty(g).ram
    const ahead = (v.pos.x - p.pos.x) * fx + (v.pos.z - p.pos.z) * fz, left = (v.pos.x - p.pos.x) * fz - (v.pos.z - p.pos.z) * fx
    if (d < 28) this.S.hail(this, p, 'pull')
    if (!ram) {
      // stars one: stay behind and ask
      D.direct(px - fx * 9, pz - fz * 9, sp + (d - 11) * 0.5)
      return
    }
    const side = this.role % 2 ? 1 : -1
    if (this.role === 0) {
      // nudge the rear corner round; harder with more stars
      D.prey = d < 16 ? car : null
      const s = left > 0 ? 1 : -1
      D.direct(px - fx * car.halfLen * 0.6 + fz * s * 0.9, pz - fz * car.halfLen * 0.6 - fx * s * 0.9, sp + Math.min(12, 3 + 7 * ram + Math.max(0, d - 14) * 0.6))
    } else if (this.role <= 2) {
      // pass and cut across the nose
      if (ahead > car.halfLen + 3 && Math.abs(left) < 5) { D.direct(px + fx * 9 - fz * left, pz + fz * 9 + fx * left, sp * 0.55, sp > 4 && ram > 0.5); return }
      D.direct(px + fx * (7 + sp * 0.45) + fz * side * 3.1, pz + fz * (7 + sp * 0.45) - fx * side * 3.1, sp + 9)
    } else D.direct(px - fx * 10, pz - fz * 10, sp + (d - 12) * 0.6)
  }

  // lost them: to the last known place, then up and down the streets around it
  _comb(k) {
    const g = this.game, D = this.drive, v = this.v
    if (D.mode !== 'route' || D.arrived || !this.combing) {
      if (!this.combing) { this.combing = true; D.go(k.known.x, k.known.z); return }
      this.loops++
      if (this.loops === 1 && this.role % 2 === 0 && dist(v.pos, k.known) < 45) { D.halt(); if (Math.abs(v.speed) < 3) { this.dismount(); this.combing = false } return }
      const q = g.roads?.randomLanePoint(k.known.x, k.known.z, 15, k.r)
      if (q) D.go(q.x, q.z)
    }
  }

  // the crew is out
  foot() {
    const g = this.game, p = this.target, v = this.v
    if (this.spent) { this.S.disband(this); return }
    const stars = p?.wanted || 0
    if (!stars || !p.alive) { if (this.crew.every(n => !n.alive || n.cop.mode !== 'hunt')) this.goHome(); return }
    if (this.S.indoors.door(p)) return   // interiors: the crew is at the door or inside
    const known = g.time - g.wanted.info(p.id).seenT < 2.5, d = dist(v.pos, p.pos)
    if (this.t > 3 && known && ((p.vehicle && Math.abs(p.vehicle.speed) > 5 && d > 14) || d > 65)) {
      // those too far away stay behind on foot
      for (const n of [...this.crew]) if (n.alive && dist(n.pos, v.pos) > 32) { n.cop.unit = null; this.crew.splice(this.crew.indexOf(n), 1) }
      if (!this.alive) { this.S.disband(this); return }
      for (const n of this.crew) if (n.alive) { n.cop.calm = false; n.cop.mode = 'mount'; n.cop.mountT = 0; if (n.cop.seat < 0) n.cop.seat = v.freeSeat() }
      this.mode = 'mount'
      this.t = 0
    }
  }

  mount() {
    // a car across the road waits longer for its crew: nobody else will move it
    const v = this.v, out = this.crew.filter(n => n.alive && n.vehicle !== v), wait = this.blocked && !this.target?.wanted ? 35 : 8
    if ((out.length && this.t < wait) || !v.driver?.alive) { if (this.t > wait + 6) this.S.disband(this); return }
    for (const n of out) { n.cop.unit = null; n.cop.mode = n.cop.calm ? 'beat' : 'hunt'; this.crew.splice(this.crew.indexOf(n), 1) }
    this.drive.jams = 0
    this.t = 0
    if (this.target?.wanted) { this.mode = 'chase'; this.siren(true) } else this.goHome()
  }

  goHome() {
    this.siren(false)
    this.v.brake = false
    this.combing = false
    const out = this.crew.filter(n => n.alive && n.vehicle !== this.v)
    if (out.length && this.mode !== 'mount') { for (const n of out) { n.cop.mode = 'home' } this.mode = 'mount'; this.t = 0; return }
    this.mode = 'leave'
    this.target = null
    this.drive.calm = true
    this.drive.arrived = true
    this.t = 0
  }

  leave() {
    const S = this.S, D = this.drive, v = this.v
    if (D.jams > 5) { S.disband(this); return }
    if (D.arrived || D.mode !== 'route') { const q = this.game.roads?.randomLanePoint(v.pos.x, v.pos.z, 130, 260); if (q) D.go(q.x, q.z) }
    if (D.dist > 60 && this.t > 4 && !S.traffic?.seen(v.pos.x, v.pos.y + 1, v.pos.z)) S.remove(this)
  }

  // a crime scene to look at (beat.js gives the crew their orders)
  scene() {
    const s = this.job, D = this.drive, v = this.v
    if (!s) { this.goHome(); return }
    if (this.target?.wanted) { this.job = null; this.mode = 'chase'; this.siren(true); return }
    const d = dist(v.pos, s)
    if (this.out) { if (this.crew.every(n => !n.alive || n.vehicle || !['scene', 'collar'].includes(n.cop.mode))) { this.job = null; this.out = false; this.goHome() } return }
    if (d < 16 || (D.arrived && d < 90)) {
      D.halt()
      if (Math.abs(v.speed) < 2) { this.dismount('scene'); for (const n of this.crew) { n.cop.job = s; n.cop.step = 0 } this.mode = 'scene'; this.out = true }
      return
    }
    if (D.jams > 5 || this.t > 90) { this.job = null; this.goHome(); return }
    D.go(s.x, s.z)
  }

  block() {}   // blocks.js decides when it is over
}

function S_place(S, n, v, i) {
  const bx = -Math.sin(v.yaw), bz = -Math.cos(v.yaw), side = i % 2 ? 0.8 : -0.8, r = v.halfLen + 0.7
  n.pos.set(v.pos.x + bx * r + bz * side, v.pos.y, v.pos.z + bz * r - bx * side)
  n.yaw = v.yaw + Math.PI
}

// a new car on the road, out of sight; null when there is no good place right now
export function bring(S, kind, p, rMin = 105, rMax = 190) {
  const g = S.game, f = FLEET[kind], T = S.traffic
  if (!g.roads || !g.carsReady) return null
  // a patrol car already cruising nearby answers first
  if (kind === 'patrol' && T) {
    let best = null, bd = 210
    for (const a of T.agents) {
      if (a.v.carId !== 'police' || a.state !== 'drive' || a.v.wrecked) continue
      const d = dist(a.v.pos, p.pos)
      if (d < bd) { bd = d; best = a }
    }
    if (best) { const u = takeOver(S, best, p); if (u) return u }
  }
  const lead = p.vehicle ? 2.5 : 0, k = p.isPlayer ? g.wanted.info(p.id).known : p.pos
  const c = startPoint(g, k.x + p.vel.x * lead, k.z + p.vel.z * lead, rMin, rMax)
  if (!c) return null
  const v = g.vehicles.spawn(pick(f.car), c.x, c.y, c.z, c.yaw, f.color ? { color: f.color } : {})
  const u = new Unit(S, kind, v, p)
  v.speed = 14
  g.net?.sendVehicleSpawn(v)
  return u
}

// a free, unseen piece of road from which the way there is short
export function startPoint(g, x, z, rMin, rMax, gap = 10) {
  const T = g.traffic
  let best = null, bl = Infinity
  for (let i = 0; i < 8; i++) {
    const c = g.roads.randomLanePoint(x, z, rMin, rMax)
    if (!c || c.s < gap || c.s > c.lane.length - gap) continue
    if (g.playerList().some(q => dist(q.pos, c) < 70) || (T && (!T.laneFree(c.lane, c.s, gap, gap) || T.seen(c.x, c.y + 1, c.z)))) continue
    const r = g.roads.route(c, { x, z }), l = r ? r.length : 2000
    if (l < bl) { bl = l; best = c }
    if (l < rMax * 1.5) break
  }
  return best
}

// a police car of the traffic system becomes ours, driver and all
export function takeOver(S, agent, p) {
  const g = S.game, v = agent.v, old = agent.npc
  const sp = v.speed
  S.traffic.drop(agent)
  if (old) { v.removeOccupant(old); if (g.npcs.byId.has(old.id)) g.npcs.remove(old) }
  v.speed = sp
  const u = new Unit(S, 'patrol', v, p)
  u.drive.far = false
  v.rail = false; v.onWorld = false
  u.drive.nearT = 0
  if (old) S.seat(u.recruit(), v, 0)
  return u
}
