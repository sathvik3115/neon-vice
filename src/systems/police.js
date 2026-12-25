// The police: decides on the host who responds to whom. Heat and stars are in src/game/Wanted.js, all numbers in
// police/levels.js, cars in police/units.js, minds in police/officer.js and police/beat.js.
import * as THREE from 'three'
import { MASK } from '../world/Nav.js'
import { allVehiclesReady } from '../vehicles/CarModels.js'
import { WEAPONS } from '../game/Weapons.js'
import { CRIME, LEVELS, crowdScale, difficulty } from './police/levels.js'
import { brain, dist, gunfight, newCop } from './police/officer.js'
import { DRESSED, redress, uniform } from './police/uniforms.js'
import { bring, takeOver } from './police/units.js'
import { Blocks } from './police/blocks.js'
import { Beams, Heli } from './police/heli.js'
import { dressTruck } from './police/army.js'
import { Bribes } from './police/bribes.js'
import { Custody } from './police/custody.js'
import { Places } from './police/places.js'
import { PoliceHud } from './police/hud.js'
import { Voice } from './police/voice.js'
import { Indoors } from './police/indoors.js'
import { G, walkGrid } from './peds/grid.js'

const _out = new THREE.Vector3()
const R = Math.random
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _hit = {}

export default class Police {
  static id = 'police'
  static order = 46

  constructor(game) {
    this.game = game
    game.police = this
    this.tmp = new THREE.Vector3()
    this.units = []
    this.helis = []
    this.pending = []
    this.jobs = []
    this.places = new Places(game)
    this.voice = new Voice(this)
    this.custody = new Custody(this)
    this.hud = new PoliceHud(game)
    this.blocks = new Blocks(this)
    this.beams = new Beams(game)
    this.bribes = new Bribes(this)
    this.indoors = new Indoors(this)
    this.brain = brain(this)
    this.ms = 0
    game.wanted.judge = (c) => this._judge(c)
  }

  get traffic() { return this.game.traffic?.agents ? this.game.traffic : null }

  start() {
    const g = this.game
    this.stop()
    this.on = true
    this.ready = false
    allVehiclesReady().then(() => { this.ready = true }, () => {})
    this.t = 0; this.spawnAt = 0; this.sendT = 0; this.beatT = 6; this.thiefT = 70 + R() * 80; this.bang = -1; this.dressT = 0
    this.plan = new Map()
    this.free = !(g.mission?.def?.stages?.length)
    this.voice.reset()
    this.bribes.start()
    g.blipSources.add(this.places.blips)
    const on = (n, f, host = true) => g.events.on(n, (e) => { if (this.on && (!host || g.isHost)) f(e) })
    this.offs = [
      on('npcHurt', (e) => this._npcHurt(e)),
      on('crimeWitnessed', (e) => this._reported(e)),
      on('noise', (n) => this._noise(n)),
      on('vehicleImpact', (e) => { this.bang = g.time; if (e.impact > 8) this._crash(e) }),
      on('vehicleExploded', ({ vehicle: v }) => { if (v.lastHitBy?.isPlayer) g.wanted.crime(v.lastHitBy, CRIME.blast, { kind: 'blast', pos: v.pos }) }),
      on('wantedChanged', (e) => this._stars(e)),
      on('wantedCleared', (e) => { if (e.why === 'lost') this.voice.radio(e.actor, 'rlost', '') }),
      on('playerDied', () => { this.diedAt = g.player.pos.clone() }, false),
      on('playerRespawn', () => { if (this.free && this.diedAt && g.playerList().length === 1) this.custody.localWard(this.diedAt); this.diedAt = null }, false),
    ]
  }

  stop() {
    for (const f of this.offs || []) f()
    this.offs = null
    this.on = false
    this.game.blipSources.delete(this.places.blips)
    this.units.length = 0; this.helis.length = 0; this.pending.length = 0; this.jobs.length = 0
    this.blocks.clear(); this.beams.clear(); this.bribes.stop(); this.custody.stop(); this.hud.stop(); this.indoors.stop()
    this.game.wanted.reset()
  }

  // ---- for other systems -----------------------------------------------------------------
  clear(actor) { this.game.wanted.clear(actor, 'respray') }

  // somebody should have a look: { x, y, z, kind, suspect }
  report(job) {
    if (this.jobs.length > 3 || this.jobs.some(j => dist(j, job) < 40)) return
    this.jobs.push({ ...job, t: this.game.time })
  }

  // ---- seeing crimes ------------------------------------------------------------------------
  _judge(c) {
    const g = this.game
    if (c.victim?.kind === 'cop' && c.victim.alive) { g.wanted.info(c.actor.id).fightT = g.time; return true }
    const p = c.actor
    for (const n of g.npcs.list) {
      if (n.kind !== 'cop' || !n.alive || n === c.victim || n.downT) continue
      const d = dist(n.pos, c)
      if (d < 60 && this.sees(n, p, d)) return true
    }
    for (const h of this.helis) if (h.vis && h.target === p) return true
    this.pending.push(c)
    return false
  }

  _npcHurt({ npc, by, died }) {
    const g = this.game
    if (by?.isPlayer) {
      for (let i = g.wanted.queue.length - 1; i >= 0; i--) { const c = g.wanted.queue[i]; if (c.actor === by && !c.victim && c.t === g.time) { c.victim = npc; c.kind = died ? 'murder' : 'assault'; break } }
      // an officer hit without being wanted hits back
      return
    }
    if (!by || by.kind === 'cop' || by.kind === 'medic' || !g.npcs.byId.has(by.id) || npc.kind === 'enemy') return
    // one bystander attacks another in front of an officer
    const cop = this._watcher(npc.pos, 38)
    if (cop) this.chase(cop, by)
  }

  // an officer without stars to chase who can see a place
  _watcher(pos, r) {
    for (const n of this.game.npcs.list) if (n.cop?.mode === 'beat' && n.alive && !n.vehicle && dist(n.pos, pos) < r) return n
    return null
  }

  chase(cop, suspect) {
    if (suspect.isPlayer || !suspect.alive || suspect.hunted) return
    suspect.hunted = true
    const c = cop.cop
    c.suspect = suspect; c.mode = 'collar'; c.chaseT = 0; c.holdT = 0; c.do = null; c.engaged = false
    this.game.events.emit('policeChase', { suspect })
    this.voice.say('halt', cop.pos, cop.seed)
  }

  _reported({ kind, pos, suspect }) {
    const g = this.game
    let points = 0
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const c = this.pending[i]
      if ((suspect && c.actor !== suspect) || dist(c, pos) > 45) continue
      this.pending.splice(i, 1)
      points += c.points
      suspect ||= c.actor
    }
    if (points && suspect?.isPlayer) g.wanted.add(suspect, points, pos)
    else if (!suspect?.isPlayer || !suspect.wanted) this.report({ x: pos.x, y: pos.y, z: pos.z, kind })
  }

  _noise(n) {
    const g = this.game
    if (n.loudness !== undefined) return
    if (this.bang === g.time) { this.bang = -1; return }
    const p = n.by
    if (!p?.isPlayer || !g.wanted.enabled) return
    const k = g.wanted.info(p.id)
    k.shotT = g.time
    if (g.time - (k.heardT ?? -99) < 3) return
    k.heardT = g.time
    if ((p.wanted || 0) < 2) g.wanted.crime(p, CRIME.shots, { kind: 'shots' })
    if (!p.wanted && g.time - (this.heardAt ?? -99) > 30 && R() < 0.6) { this.heardAt = g.time; this.report({ x: n.x, y: p.pos.y, z: n.z, kind: 'shots' }) }
  }

  _crash({ vehicle: v }) {
    const g = this.game
    if (v.driver?.isPlayer && v.driver.wanted) return
    const cop = this._watcher(v.pos, 45)
    if (!cop || g.time - (this.crashAt ?? -99) < 25) return
    this.crashAt = g.time
    const c = cop.cop
    c.job = { x: v.pos.x, y: v.pos.y, z: v.pos.z, kind: 'crash' }; c.step = 0; c.stepT = 0; c.spot = null; c.mode = 'scene'
  }

  _stars({ actor, now, before }) {
    if (now <= before) return
    this.voice.radio(actor, 'r' + Math.min(6, now), this.game.nav.zoneAt(actor.pos.x, actor.pos.z))
    // officers on the beat close by join in
    for (const n of this.game.npcs.list) if (n.cop && n.alive && !n.cop.target && !n.cop.unit && ['beat', 'scene', 'home'].includes(n.cop.mode) && dist(n.pos, actor.pos) < 65) this.hunt(n, actor)
  }

  hunt(n, p) { const c = n.cop; n.brain = this.brain; c.target = p; c.mode = 'hunt'; c.engaged = false; c.spot = null; c.tried = false; c.do = null; c.job = null; n.emote = null; n.gaze = null; c.gun = this._gun(LEVELS[Math.max(1, p.wanted || 1)].guns, 0) }

  // ---- senses -------------------------------------------------------------------------------
  blocked(x0, y0, z0, x1, y1, z1) {
    _a.set(x0, y0, z0); _d.set(x1 - x0, y1 - y0, z1 - z0)
    const l = _d.length()
    return l > 0.3 && !!this.game.world.raycast(_a, _d.multiplyScalar(1 / l), l - 0.25, _hit)
  }

  sees(n, p, d) {
    const g = this.game, k = g.wanted.track.get(p.id)
    let far = 72 - 26 * (g.sky?.night ?? 0)
    if (p.crouch && !p.vehicle) far *= 0.6
    if (k?.disguise) far *= 0.4
    if (d > far || !p.alive || Math.abs(p.pos.y - n.pos.y) > 40) return false   // interiors: rooms hang above the city
    const dx = p.pos.x - n.pos.x, dz = p.pos.z - n.pos.z
    // the back of the head sees nothing, but steps are heard close by
    if (d > 9 && !n.vehicle && (dx * Math.sin(n.yaw) + dz * Math.cos(n.yaw)) / d < -0.15) return false
    const h = n.vehicle ? 1.25 : 1.65, t = p.vehicle ? 1.1 : p.crouch ? 0.95 : 1.35
    return !this.blocked(n.pos.x, n.pos.y + h, n.pos.z, p.pos.x, p.pos.y + t, p.pos.z)
  }

  isDown(p) { return p.isPlayer ? this.custody.isDown(p) : !!p.downT }
  cuff(p, n, dt, down) { this.custody.cuff(p, n, dt, down) }
  strike(n, p) { this.custody.strike(n, p) }
  pullOut(p, n) { this.custody.pullOut(p, n) }
  gunfight(n, c, dt, npcs, o, d, L) {
    if ((c.visT -= dt) <= 0) { c.visT = 0.25; c.vis = this.sees(n, o, d) }
    gunfight(this, n, c, dt, npcs, o, d, L, true)
  }
  say(key, n) { if (n.cop.sayT > 0) return; if (this.voice.say(key, n.pos, n.seed)) n.cop.sayT = 6 }
  hail(unit, p, key) { this.voice.say(key, unit.v.pos, 0, 1) }

  // ---- what officers can do --------------------------------------------------------------------
  arm(n, w) {
    if (n.weapon === w) return w
    n.weapon = w
    this.game.sysSend('police', { k: 'arm', i: n.id, w })
    return w
  }

  // a car between shooter and target takes the bullet
  _shield(n, p) {
    const g = this.game
    _a.set(n.pos.x, n.pos.y + (n.vehicle ? 1.2 : 1.45), n.pos.z)
    p.chestPos(_b)
    if (p.crouch) _b.y -= 0.45
    const l = _a.distanceTo(_b)
    for (const v of g.vehicles.list) {
      if (v === n.vehicle || v === p.vehicle || Math.abs(v.pos.x - _a.x) + Math.abs(v.pos.z - _a.z) > l * 1.5 + 8) continue
      _q.copy(v.quat).invert()
      const o = _hitA.copy(_a).sub(v.pos).applyQuaternion(_q), e = _hitB.copy(_b).sub(v.pos).applyQuaternion(_q)
      let t0 = 0, t1 = 1
      const hx = v.def.bodyWidth / 2, hz = v.halfLen, hy = v.def.height * 0.86
      for (const [s, f, lo, hi] of [[o.x, e.x, -hx, hx], [o.z, e.z, -hz, hz], [o.y, e.y, 0, hy]]) {
        const m = f - s
        if (Math.abs(m) < 1e-5) { if (s < lo || s > hi) { t0 = 2; break } continue }
        const u = (lo - s) / m, w = (hi - s) / m
        t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w))
      }
      if (t0 <= t1) return v
    }
    return null
  }

  // true when the shot had a free line; walls and cars stop bullets
  shoot(n, p, w, hit) {
    const g = this.game, y = p.pos.y + (p.vehicle ? 1 : p.crouch ? 0.7 : 1.2)
    if (this.blocked(n.pos.x, n.pos.y + (n.vehicle ? 1.1 : 1.45), n.pos.z, p.pos.x, y, p.pos.z)) return false
    const car = this._shield(n, p), k = difficulty(g).dmg
    const guns = this._guns?.k === k ? this._guns : (this._guns = { k })
    guns[w.id] ||= { ...w, dmg: w.dmg * k }
    g.npcShoot(n, p, hit && !car, guns[w.id])
    if (car && hit) g.hurtVehicle(car, w.dmg * 0.5, n)
    return !car || R() < 0.5
  }

  // a running thief brought to the ground
  tackle(n, o) {
    const g = this.game, l = dist(o.pos, n.pos) || 1
    n.vis.punch?.()
    if (!o.downT) g.knockDown(o, _d.set((o.pos.x - n.pos.x) / l * 3, 1.5, (o.pos.z - n.pos.z) / l * 3))
    o.cuffed = n
    o.fixed = true
    o.brain = (a) => { if (a.vehicle) { a.pos.copy(a.vehicle.pos); a.vel.copy(a.vehicle.vel); a.yaw = a.vehicle.yaw; return } a.vel.set(0, 0, 0); a.emote = null; this.game.npcs.setSit(a, 'ground') }
    this.voice.say('cuffed', n.pos, n.seed)
  }

  seat(n, v, seat) {
    if (v.occupants[seat] && v.occupants[seat] !== n) { seat = v.freeSeat(); if (seat < 0) return false }
    this.game.npcs.setSit(n, null)
    n.emote = null; n.gaze = null; n.aiming = false; n.crouch = false
    v.enter(n, seat)
    if (n.cop) n.cop.seat = seat
    n.pos.copy(v.pos)
    if (seat) this.game.sysSend('police', { k: 'in', i: n.id, v: v.id, s: seat })
    return true
  }

  getOut(n, v) {
    const g = this.game, seat = Math.max(0, v.occupants.indexOf(n))
    v.exitPoint(seat, _out)
    const wall = this.blocked(v.pos.x, v.pos.y + 1, v.pos.z, _out.x, _out.y + 0.9, _out.z)
    // out on the other side, behind whoever is already there
    if (wall) { v.exitPoint(seat ^ 1, _out); _out.x -= Math.sin(v.yaw) * 1.1; _out.z -= Math.cos(v.yaw) * 1.1 }
    v.removeOccupant(n)
    n.from = v
    const h = g.world.ready(_out.x, _out.z, 6) ? g.world.ground(_out.x, _out.z, v.pos.y + 1.4, 4, _hit)?.y : g.nav.heightAt(_out.x, _out.z)
    n.pos.set(_out.x, h ?? v.pos.y, _out.z)
    n.vel.set(0, 0, 0)
    n.yaw = v.yaw + (seat % 2 ? -1.2 : 1.2)
    n.ai.path = null; n.ai.stuck = 0
    g.audio?.play('door', { pos: v.pos })
    if (seat) g.sysSend('police', { k: 'off', i: n.id })
  }

  standDown(n) {
    const c = n.cop
    n.brain = this.brain
    c.target = null; c.engaged = false; c.cover = null; c.post = null; c.spot = null; c.vis = false; c.warnT = 0
    n.aiming = false; n.crouch = false; n.emote = null; n.gaze = null
    c.mode = 'home'
  }

  // ---- people and cars come and go ------------------------------------------------------------------
  // building a person costs a few milliseconds: one at a time, and never more than a machine can carry
  maySpawn() {
    const g = this.game
    if (g.time < this.spawnAt) return false
    let n = 0
    for (const a of g.npcs.list) if (a.cop) n++
    if (n >= Math.round(20 * crowdScale(g)) + (g.playerList().length - 1) * 5) return false
    this.spawnAt = g.time + 0.12
    return true
  }

  _gun(list, i) { return list[(i + (R() < 0.3 ? 1 : 0)) % list.length] }

  officer(look, x, y, z, { guns = ['pistol'], hp = 110, armor = 0, target = null, unit = null, seat = 0 } = {}) {
    const g = this.game, seed = Math.floor(R() * 1e6), D = difficulty(g)
    const gun = this._gun(guns, seat)
    const n = g.npcs.spawn('cop', x, y, z, { lookKind: look, seed, look: DRESSED.includes(look) ? uniform(look, seed) : undefined, hp: Math.round(hp * (D.acc > 1 ? 1.1 : 1)), group: 'police', weapon: (target?.wanted || 0) >= 2 ? gun : 'pistol' })
    n._dressed = true
    n.armor = armor
    n.cop = newCop({ target, unit, seat, gun })
    n.brain = this.brain
    if (!target) this.arm(n, null)
    return n
  }

  disband(u) {
    const i = this.units.indexOf(u), v = u.v, g = this.game
    if (i >= 0) this.units.splice(i, 1)
    u.gone = true
    u.drive.free()
    if (!v.wrecked) v.sirenOn = false
    for (const n of u.crew) {
      if (!n.alive) continue
      if (n.vehicle === v) { if (v.sunk) { g.npcs.remove(n); continue } this.getOut(n, v) }
      n.cop.unit = null
      if (u.target?.wanted) this.hunt(n, u.target); else this.standDown(n)
    }
    u.crew.length = 0
  }

  remove(u) {
    const i = this.units.indexOf(u), v = u.v, g = this.game
    if (i >= 0) this.units.splice(i, 1)
    u.gone = true
    u.drive.free()
    for (const n of new Set([...u.crew, ...v.occupants])) if (n && !n.isPlayer && g.npcs.byId.has(n.id)) { if (n.vehicle) n.vehicle.removeOccupant(n); g.npcs.remove(n) }
    if (g.vehicles.byId.has(v.id)) { g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
  }

  // ---- the plan, twice a second -----------------------------------------------------------------------
  _direct(p) {
    const g = this.game, L = LEVELS[p.wanted], sc = crowdScale(g) * difficulty(g).units, k = g.wanted.info(p.id), now = g.time
    let s = this.plan.get(p.id)
    if (!s) this.plan.set(p.id, s = { carAt: 0, blockAt: 0, footAt: 0, heliAt: 0, since: now, stars: 0 })
    if (s.stars < p.wanted) { s.stars = p.wanted; s.blockAt = Math.max(s.blockAt, now + 6); s.heliAt = Math.max(s.heliAt, now + 4) }
    const door = this.indoors.door(p)   // interiors
    if (now - k.seenT > 25 && !door) return   // lost: nobody new
    const cars = this.units.filter(u => u.target === p && u.mode !== 'leave' && u.mode !== 'block')
    cars.forEach((u, i) => { u.role = i })
    const want = Math.max(1, Math.round(L.cars * Math.min(1.25, sc)))
    const have = (kind) => cars.filter(u => u.kind === kind).length
    if (now > s.carAt && this.ready) {
      let kind = null
      if (have('patrol') < want) kind = 'patrol'
      if (L.vans && have('swat') < L.vans && cars.length) kind = 'swat'
      if (L.unmarked && have('unmarked') < L.unmarked && cars.length > 1) kind = 'unmarked'
      if (L.army && have('army') < Math.round(L.army * Math.min(1, sc)) && cars.length > 1) kind = 'army'
      if (kind) { const u = bring(this, kind, p); if (u) { this.units.push(u); u.role = cars.length; s.carAt = now + (p.wanted > 3 ? 2.5 : 4) } else s.carAt = now + 0.8 }
    }
    // where no car can come, officers arrive on foot
    let foot = 0
    for (const n of g.npcs.list) if (n.cop?.target === p && n.alive && !n.vehicle && dist(n.pos, p.pos) < 95) foot++
    if (!p.vehicle && now > s.footAt && foot < Math.round(L.foot * Math.min(1, sc)) && (now - s.since > 14 || !g.roads?.nearestLane(p.pos.x, p.pos.z, null, null, 60))) {
      s.footAt = now + 3.5
      const q = g.nav.findNear(k.known.x, k.known.z, 45, 75, MASK.pave | MASK.walk, R, 14)
      if (q && Math.abs(q.y - (door ? door.y : p.pos.y)) < 9 && !this.traffic?.seen(q.x, q.y + 1.4, q.z) && this.maySpawn()) this.hunt(this.officer(p.wanted > 5 ? 'soldier' : p.wanted > 3 && R() < 0.5 ? 'swat' : 'cop', q.x, q.y, q.z, { guns: L.guns, hp: L.hp, armor: L.armor, target: p }), p)
    }
    if (L.block && p.vehicle && now > s.blockAt && this.ready && this.blocks.list.filter(b => b.target === p).length < (sc < 0.8 ? 1 : L.block)) s.blockAt = now + (this.blocks.place(p) ? 26 - p.wanted * 2 : 1.2)
    if (L.heli && now > s.heliAt && this.ready && !this.helis.some(h => h.target === p) && this.helis.length < 2) { s.heliAt = now + 60; this.helis.push(new Heli(this, p)) }
  }

  _jobs() {
    const g = this.game, j = this.jobs[0]
    if (!j) return
    if (g.time - j.t > 40) { this.jobs.shift(); return }
    if (g.time - j.t < 2) return
    const cop = this._watcher(j, 60)
    if (cop) { const c = cop.cop; c.job = j; c.step = 0; c.stepT = 0; c.spot = null; c.pal = null; c.do = null; c.mode = 'scene'; this.jobs.shift(); return }
    if (this.units.length > 3 || !this.ready) return
    const u = bring(this, 'patrol', { pos: j, vel: { x: 0, z: 0 }, vehicle: null }, 80, 200)
    if (!u) { if (R() < 0.1) this.jobs.shift(); return }
    u.mode = 'scene'; u.job = j
    this.units.push(u)
    this.jobs.shift()
  }

  // one or two on the beat near every player
  _beats() {
    const g = this.game, ps = g.playerList(), free = g.npcs.list.filter(n => n.cop && !n.cop.unit && n.cop.mode === 'beat' && !n.vehicle)
    for (const n of free) if (ps.every(p => dist(p.pos, n.pos) > 120)) g.npcs.remove(n)
    if (!g.wanted.enabled) return
    const want = Math.max(1, Math.round(2 * crowdScale(g)))
    for (const p of ps) {
      if (p.wanted || free.filter(n => dist(n.pos, p.pos) < 120).length >= want) continue
      const grid = walkGrid(g), q = g.nav.findNear(p.pos.x, p.pos.z, 38, 95, MASK.pave, R, 14)
      if (!q || Math.abs(q.y - p.pos.y) > 12 || grid.at(q.x, q.z) !== G.pave || this.traffic?.seen(q.x, q.y + 1.4, q.z) || !this.maySpawn()) continue
      this.officer('cop', q.x, q.y, q.z, {}).cop.mode = 'beat'
    }
  }

  // now and then somebody makes off with a purse in front of an officer
  _thief() {
    const g = this.game
    for (const n of g.npcs.list) {
      if (n.cop?.mode !== 'beat' || g.playerList().every(p => dist(p.pos, n.pos) > 60)) continue
      const o = g.npcs.list.find(a => a.kind === 'ped' && a.alive && !a.vehicle && !a.brain && !a.sit && !a.downT && !(a.ai.fleeT > 0) && dist(a.pos, n.pos) > 7 && dist(a.pos, n.pos) < 26)
      if (!o) continue
      o.brain = (a, dt, npcs) => {
        a.emote = null
        if ((a.runT = (a.runT || 0) - dt) <= 0) { a.runT = 3; const h = Math.atan2(a.pos.x - n.pos.x, a.pos.z - n.pos.z) + (R() - 0.5); const q = g.nav.findNear(a.pos.x + Math.sin(h) * 45, a.pos.z + Math.cos(h) * 45, 0, 22, MASK.pave | MASK.walk, R, 12); if (q) a.runTo = q }
        if (a.runTo) npcs.face(a, npcs.approach(a, a.runTo.x, a.runTo.z, 4.7, dt), dt, 9)
      }
      this.chase(n, o)
      return true
    }
    return false
  }

  _sweep() {
    const g = this.game
    for (const n of [...g.npcs.list]) {
      if (n.group !== 'police' && !n.cuffed) continue
      if (n.vehicle && n.alive) continue
      const far = g.playerList().every(p => dist(p.pos, n.pos) > (n.alive ? 190 : 120))
      const spare = n.alive && n.cop && !n.cop.unit && n.cop.mode === 'beat' && n.cop.extra && !this.traffic?.seen(n.pos.x, n.pos.y + 1.4, n.pos.z)
      if (far || spare || (n.cuffed && !n.vehicle && g.playerList().every(p => dist(p.pos, n.pos) > (n.cuffed.cop?.suspect === n ? 150 : 60)))) g.npcs.remove(n)
    }
  }

  update(dt) {
    const g = this.game
    if (!this.on || !g.player) return
    const t0 = performance.now()
    this.places.ready()
    if (g.isHost) this._host(dt)
    if ((this.dressT -= dt) <= 0) { this.dressT = 0.3; for (const v of g.vehicles.list) dressTruck(v); if (!g.isHost) for (const n of g.npcs.list) redress(g, n) }
    this.blocks.update(dt)
    this.custody.update(dt)
    this.beams.update(dt)
    this.bribes.update(dt)
    this.voice.update(dt)
    // music cue at the start and the end of a chase
    const w = g.player.wanted || 0
    if (w !== this.was) { if (w >= 2 && (this.was || 0) < 2) g.audio?.play('chaseStart'); else if (!w && this.was && g.player.alive && !this.custody.trip) g.audio?.play('chaseLost'); this.was = w }
    this.hud.update()
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }

  _host(dt) {
    const g = this.game
    this.indoors.update(dt)
    for (const u of [...this.units]) u.update(dt)
    for (let i = this.helis.length - 1; i >= 0; i--) { const h = this.helis[i]; h.update(dt); if (h.done) this.helis.splice(i, 1) }
    if ((this.t -= dt) <= 0) {
      this.t = 0.5
      for (const p of g.playerList()) if (p.wanted && p.alive) this._direct(p); else this.plan.delete(p.id)
      for (let i = this.pending.length - 1; i >= 0; i--) if (g.time - this.pending[i].t > 45) this.pending.splice(i, 1)
      this._jobs()
      this._sweep()
    }
    if ((this.beatT -= dt) <= 0) { this.beatT = 4; this._beats() }
    if ((this.thiefT -= dt) <= 0) this.thiefT = this.free && !g.playerList().some(p => p.wanted) && this._thief() ? 150 + R() * 150 : 12
    // search areas
    if ((this.sendT -= dt) <= 0) {
      this.sendT = 0.4
      for (const p of g.playerList()) {
        const k = p.wanted ? g.wanted.info(p.id) : null, m = k ? { k: 'hunt', s: k.phase === 'search' ? 1 : 0, x: Math.round(k.known.x), z: Math.round(k.known.z), r: k.r } : { k: 'hunt', off: 1 }
        if (p === g.player) this._hunt(m)
        else { const key = m.off ? 'off' : `${m.s}${m.x}${m.z}`; if (key !== p._huntKey && (m.s || p._huntKey !== 'chase')) { p._huntKey = m.off ? 'off' : m.s ? key : 'chase'; g.sysSend('police', m, p.id) } }
      }
    }
  }

  _hunt(m) { this.hud.set(m.off ? null : { search: !!m.s, x: m.x, z: m.z, r: m.r }) }

  // ---- the other machines ----------------------------------------------------------------------------------
  onNet(from, m) {
    const g = this.game
    if (g.isHost) { if (m.k === 'bribe') this.bribes.ask(from, m.i); return }
    const n = m.i !== undefined ? g.npcs.byId.get(m.i) : null
    switch (m.k) {
      case 'say': this.voice.hear(m); break
      case 'rad': this.voice.receive(m); break
      case 'arm': if (n) n.weapon = m.w; break
      case 'sw': if (n) { n.playFire(); g.audio?.play('whoosh', { pos: n.pos }) } break
      case 'in': { const v = g.vehicles.byId.get(m.v); if (n && v) { if (n.vehicle) n.vehicle.removeOccupant(n); g.npcs.setSit(n, null); v.enter(n, m.s) } break }
      case 'off': if (n?.vehicle) n.vehicle.removeOccupant(n); break
      case 'hit': this.custody.localHit(m); break
      case 'out': if (g.player.vehicle) g.local.entry.leave(); break
      case 'bust': this.custody.localBust(m); break
      case 'hunt': this._hunt(m); break
      case 'spot': this.beams.set(m); break
      case 'spk': this.blocks.addStrip(m); break
      case 'spkx': this.blocks.dropStrip(m.id); break
      case 'br': this.bribes.sync(m); break
    }
  }

  snapshot() {
    const g = this.game, seats = [], arms = []
    for (const v of g.vehicles.list) v.occupants.forEach((o, s) => { if (s && o && !o.isPlayer) seats.push([o.id, v.id, s]) })
    for (const n of g.npcs.list) if (n.cop) arms.push([n.id, n.weapon])
    return { seats, arms, strips: [...this.blocks.strips.values()].map(({ id, x, y, z, a, w }) => ({ id, x, y, z, a, w })), br: this.bribes.state() }
  }

  restore(d) {
    // cars and people arrive in the same welcome message, but give them a frame
    setTimeout(() => {
      for (const [i, v, s] of d.seats || []) this.onNet(null, { k: 'in', i, v, s })
      for (const [i, w] of d.arms || []) this.onNet(null, { k: 'arm', i, w })
      for (const s of d.strips || []) this.blocks.addStrip(s)
      if (d.br) this.bribes.sync(d.br)
    }, 600)
  }
}
const _hitA = new THREE.Vector3(), _hitB = new THREE.Vector3()
export { takeOver }
