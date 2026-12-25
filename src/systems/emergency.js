// Ambulances for the hurt and the dead, fire engines for burning wrecks. The host drives and works; the others see
// the vehicles and people through the usual mirroring and the gear (stretcher, hose, water) through messages.
import * as THREE from 'three'
import { allVehiclesReady } from '../vehicles/CarModels.js'
import { addStrings, t } from '../ui/i18n.js'
import { RoadDriver } from './police/driver.js'
import { dist, faceTo, stand, walk } from './police/officer.js'
import { startPoint } from './police/units.js'
import { redress, uniform } from './police/uniforms.js'
import { Gear } from './emergency/gear.js'

addStrings('en', { 'emergency.medic': 'Paramedic', 'emergency.pulse': 'I have a pulse. Easy now.', 'emergency.gone': 'Get the stretcher.', 'emergency.fire': 'Firefighter', 'emergency.out': 'Fire is out. Pack up.' })
addStrings('nl', { 'emergency.medic': 'Ambulancebroeder', 'emergency.pulse': 'Ik voel een hartslag. Rustig maar.', 'emergency.gone': 'Haal de brancard.', 'emergency.fire': 'Brandweer', 'emergency.out': 'Brand is uit. Inpakken.' })

const R = Math.random
const _v = new THREE.Vector3(), _hit = {}

// one vehicle with two people on one job
class Crew {
  constructor(S, kind, v, job) {
    this.S = S; this.game = S.game; this.kind = kind; this.v = v; this.job = job
    this.drive = new RoadDriver(S.game, v, kind === 'ambulance' ? 27 : 22)
    this.men = []
    this.step = 'drive'
    this.t = 0
    this.thinkT = 0
    v.beacon = true
    v.hp = Math.max(v.hp, 1800)
    this.siren(true)
  }

  siren(on) { this.v.sirenOn = on; this.drive.siren = on }
  go(step) { this.step = step; this.t = 0; for (const n of this.men) { n.crouch = false; n.emote = null; n.workT = 0 } }

  update(dt) {
    const g = this.game, v = this.v, S = this.S
    this.t += dt
    if (v.wrecked || v.sunk || v.driver?.isPlayer || !g.vehicles.byId.has(v.id)) { S.abandon(this); return }
    if (this.track) this._rolls(dt); else this.drive.update(dt)   // interiors: out of the fire station, or back in
    // people only where somebody can see them
    if (this.men.length < 2 && this.drive.dist < 125 && g.time > S.spawnAt) {
      S.spawnAt = g.time + 0.15
      const look = this.kind === 'ambulance' ? 'medic' : 'firefighter', seed = Math.floor(R() * 1e6)
      const n = g.npcs.spawn('ped', v.pos.x, v.pos.y, v.pos.z, { lookKind: look, look: uniform(look, seed), seed, group: 'service', hp: 90 })
      n._dressed = true
      n.job = this
      n.brain = (a, d, npcs) => this.mind(a, d, npcs)
      S.seat(n, v, this.men.length)
      this.men.push(n)
    }
    if (this.men.length === 2 && this.men.some(n => !n.alive || !g.npcs.byId.has(n.id))) { S.abandon(this); return }
    if ((this.thinkT -= dt) <= 0) { this.thinkT = 0.2; this['at_' + this.step]?.() }
  }

  // interiors: along the apron of the fire station (src/systems/interiors/stations.js)
  _rolls(dt) {
    const g = this.game, T = g.interiors?.stations, D = this.drive
    D.dist = Math.min(...g.playerList().map(p => dist(p.pos, this.v.pos)))
    T?.hold(this.home, this.v)
    // the call is right outside and in the way: they get out here
    this.heldT = this.track.free ? 0 : (this.heldT || 0) + dt
    const here = this.heldT > 3 && this.step === 'drive' && this.S.valid(this.job) && dist(this.v.pos, this.S.place(this.job)) < 24
    if (!this.track.update(dt) && this.track.t < 60 && !here) return
    this.track = null
    if (this.step === 'home') { T?.parkedIn(this.home); this.S.remove(this); return }
    this.t = 0; D.far = true; D.nearT = 0; D.pts = null; D.planT = 0
  }

  at_drive() {
    if (this.track) return
    const j = this.job, D = this.drive, v = this.v
    if (!this.S.valid(j) || this.t > 95 || D.jams > 5) { this.leave(); return }
    const at = this.S.place(j), d = dist(v.pos, at), near = j.kind === 'fire' ? 18 : 12
    if (d < near || (D.arrived && d < 75)) { D.halt(); if (Math.abs(v.speed) < 1.2 && this.men.length === 2) this.out(); return }
    D.go(at.x, at.z)
  }

  out() {
    for (const n of this.men) this.S.getOut(n, this.v)
    this.v.sirenOn = false
    this.go('work')
  }

  at_work() {
    const lim = this.job.kind === 'fire' ? 45 : 60
    if (this.t > lim || (!this.S.valid(this.job) && !this.patient)) this.go('board')
  }

  at_board() {
    if (this.men.every(n => n.vehicle === this.v) || this.t > 11) {
      for (const n of this.men) if (n.vehicle !== this.v) this.S.seat(n, this.v, this.men.indexOf(n))
      const next = this.S.next(this)
      if (next) { this.job = next; next.crew = this; this.siren(true); this.go('drive') } else this.leave()
    }
  }

  leave() {
    if (this.men.some(n => n.vehicle !== this.v)) { this.go('board'); return }
    if (this.job) { this.job.done = true; this.job = null }
    this.siren(false)
    this.drive.calm = true
    this.drive.arrived = true
    this.go('leave')
  }

  at_leave() {
    const D = this.drive, v = this.v, T = this.game.traffic
    // interiors: home to the fire station, as long as somebody could see it arrive
    const st = this.home, I = this.game.interiors?.stations
    if (st && I && this.t < 150 && D.jams <= 6) {
      const d = Math.hypot(st.road.x - v.pos.x, st.road.z - v.pos.z)
      if (d < 16 || (D.arrived && D.mode === 'route' && d < 40)) { this.go('home'); this.track = I.back(st, v); return }
      if (D.goal.x !== st.road.x || D.mode !== 'route') D.go(st.road.x, st.road.z)
      if (this.t > 4 && D.dist > 90 && !I._near(st.x, st.z, 170) && !T?.seen(v.pos.x, v.pos.y + 1, v.pos.z)) { I.parkedIn(st); this.S.remove(this) }
      return
    }
    if (D.arrived || D.mode !== 'route') { const q = this.game.roads?.randomLanePoint(v.pos.x, v.pos.z, 130, 260); if (q) D.go(q.x, q.z) }
    if (this.t > 4 && D.dist > 55 && !T?.seen(v.pos.x, v.pos.y + 1, v.pos.z)) this.S.remove(this)
    else if (D.jams > 6) this.S.abandon(this)
  }

  // ---- on foot
  mind(n, dt, npcs) {
    const v = this.v
    if (n.vehicle) { n.pos.copy(v.pos); n.vel.copy(v.vel); n.yaw = v.yaw; return }
    if (this.step === 'work') { if (this.job.kind === 'fire') this._fire(n, dt, npcs); else this._medic(n, dt, npcs); return }
    if (this.step === 'board') {
      const i = this.men.indexOf(n), e = v.exitPoint(i, _v)
      if (walk(n, e.x, e.z, 2.6, dt, npcs) < 0.9) this.S.seat(n, v, i)
      return
    }
    stand(n)
  }

  _medic(n, dt, npcs) {
    const S = this.S, j = this.job, first = n === this.men[0], other = this.men[first ? 1 : 0], b = j.who
    if (this.patient) { this._carry(n, first, other, dt, npcs); return }
    const at = S.place(j)
    // one on each side of the body
    if (j.ang === undefined) j.ang = Math.atan2(n.pos.x - at.x, n.pos.z - at.z)
    const a = j.ang + (first ? 0 : 1.9), x = at.x + Math.sin(a) * 0.8, z = at.z + Math.cos(a) * 0.8
    if (!n.workT) { if (walk(n, x, z, 4, dt, npcs) > 0.45 && this.t < 25 && !(n.ai.stuck > 0.4 && dist(n.pos, at) < 1.8)) return; n.workT = 0.01 }
    stand(n); faceTo(n, at, dt, npcs)
    n.crouch = true
    n.workT += dt
    if (n.workT > 0.8 && Math.floor(n.workT / 1.1) !== Math.floor((n.workT - dt) / 1.1)) { n.vis.reach?.(first ? 1 : -1); S.tell({ k: 'work', i: n.id, s: first ? 1 : -1 }) }
    if (!first || n.workT < 5.5 || !(other.workT > 1)) return
    j.done = true
    if (j.hopeful) {
      S.revive(b)
      S.say('emergency.medic', 'emergency.pulse', n.pos)
      this.go('board')
      return
    }
    S.say('emergency.medic', 'emergency.gone', n.pos)
    this.patient = b
    S.lay(b, at)
    for (const m of this.men) { m.crouch = false; m.workT = 0 }
  }

  // front bearer leads to the back doors, the other follows, the patient lies between them
  _carry(n, first, other, dt, npcs) {
    const S = this.S, v = this.v, p = this.patient
    _v.set(0, 0, -v.halfLen - 1.1).applyQuaternion(v.quat).add(v.pos)
    n.crouch = false
    if (first) {
      const d = walk(n, _v.x, _v.z, 1.5, dt, npcs)
      this.ct = (this.ct || 0) + dt
      if (d < 0.8 || this.ct > 25) { this.patient = null; this.ct = 0; S.load(p, this.v); this.go('board') }
      return
    }
    const hx = Math.sin(this.men[0].yaw), hz = Math.cos(this.men[0].yaw), lead = this.men[0].pos
    const x = lead.x - hx * 2.5, z = lead.z - hz * 2.5
    if (walk(n, x, z, 2.6, dt, npcs, true) < 0.4) npcs.face(n, this.men[0].yaw, dt, 8)
    n.yaw = Math.atan2(lead.x - n.pos.x, lead.z - n.pos.z)
    const k = Math.min(1, dt * 9)
    p.pos.x += ((lead.x + n.pos.x) / 2 - p.pos.x) * k; p.pos.z += ((lead.z + n.pos.z) / 2 - p.pos.z) * k
    p.pos.y += ((lead.y + n.pos.y) / 2 + 0.72 - p.pos.y) * k
    p.yaw = n.yaw
  }

  _fire(n, dt, npcs) {
    const S = this.S, w = this.job.v, first = n === this.men[0]
    n.workT = n.workT || 0
    if (!first) {
      // the second keeps people away
      const a = Math.atan2(this.v.pos.x - w.pos.x, this.v.pos.z - w.pos.z) + 0.6, x = w.pos.x + Math.sin(a) * 10, z = w.pos.z + Math.cos(a) * 10
      if (walk(n, x, z, 3, dt, npcs) < 1) { stand(n); npcs.face(n, a, dt, 5); n.emote = this.t % 6 < 3 ? 'hail' : null }
      return
    }
    const a = this.job.ang ??= this.S.clearSide(w, this.v, n), x = w.pos.x + Math.sin(a) * 6, z = w.pos.z + Math.cos(a) * 6
    if (!this.hosed) { this.hosed = true; S.gearHose({ k: 'hose', i: n.id, v: this.v.id, w: w.id, on: 1 }) }
    if (!n.workT) { if (walk(n, x, z, 3.2, dt, npcs) > 0.7 && this.t < 14 && !(n.ai.stuck > 0.4 && dist(n.pos, w.pos) < 8)) return; n.workT = 0.01; S.gearHose({ k: 'hose', i: n.id, v: this.v.id, w: w.id, on: 1, sp: 1 }) }
    stand(n); faceTo(n, w.pos, dt, npcs)
    n.emote = 'point'
    n.workT += dt
    if (n.workT > 7.5 && !this.job.done) {
      this.job.done = true
      S.douse(w)
      S.say('emergency.fire', 'emergency.out', n.pos)
    }
    if (n.workT > 9) { this.hosed = false; S.gearHose({ k: 'hose', i: n.id }); this.go('board') }
  }
}

export default class Emergency {
  static id = 'emergency'
  static order = 47

  constructor(game) { this.game = game; game.emergency = this; this.gear = new Gear(game); this.crews = []; this.jobs = []; this.ms = 0 }

  start() {
    this.stop()
    this.on = true
    this.ready = false
    allVehiclesReady().then(() => { this.ready = true }, () => {})
    this.scanT = 3; this.callAt = { ambulance: 0, fire: 0 }; this.spawnAt = 0; this.keepT = 0; this.dressT = 0
    const g = this.game
    this.offs = [g.events.on('npcKilled', ({ npc, weapon }) => { if (g.isHost) npc.killedWith = weapon })]
  }

  stop() { for (const f of this.offs || []) f(); this.offs = null; this.on = false; this.crews.length = 0; this.jobs.length = 0; this.gear.clear() }

  tell(m) { this.game.sysSend('emergency', m) }

  // ---- jobs ------------------------------------------------------------------------------------
  valid(j) {
    const g = this.game
    if (!j || j.done) return false
    if (j.kind === 'fire') return !!this.gear.source(j.v.id) && (j.v.wrecked || j.v.dmg.fire > 0)
    return g.npcs.byId.has(j.who.id) && !j.who.alive
  }
  place(j) {
    if (j.kind === 'fire') return j.v.pos
    // a body rolls on after it falls
    if (!j.at) { j.at = { x: j.who.pos.x, y: j.who.pos.y, z: j.who.pos.z }; if (j.who.vis.ragdollActive) { j.who.vis.ragdollRoot(_v); if (dist(_v, j.at) < 25) { j.at.x = _v.x; j.at.z = _v.z } } }
    return j.at
  }
  next(crew) { const kind = crew.kind === 'ambulance' ? 'body' : 'fire'; return this.jobs.find(j => j.kind === kind && !j.crew && this.valid(j) && dist(this.place(j), crew.v.pos) < 160) || null }

  _scan() {
    const g = this.game, ps = g.playerList(), near = (p, r) => ps.some(q => dist(q.pos, p) < r)
    for (const n of g.npcs.list) {
      if (n.alive || n.deadT < 4 || n.called || n.bot || n.team || (n.group && n.group !== 'police') || !near(n.pos, 130) || n.pos.y < -0.3) continue
      n.called = true
      const blown = n.killedWith === 'explosion' || n.vis.headless
      this.jobs.push({ kind: 'body', who: n, hopeful: !blown && n.kind === 'ped' && R() < 0.5, t: g.time })
    }
    for (const v of g.vehicles.list) if (v.wrecked && !v.sunk && v.wreckT < 14 && !v.called && v.kind !== 'boat' && near(v.pos, 150)) { v.called = true; this.jobs.push({ kind: 'fire', v, t: g.time }) }
    // burning petrol on the street (combat/fires.js) is put out like a wreck
    for (const f of g.combat?.fires.list || []) if (!f.called && f.size > 1.4 && near(f.pos, 150)) { f.called = true; this.jobs.push({ kind: 'fire', v: f, t: g.time }) }
    this.jobs = this.jobs.filter(j => { if (j.crew ? j.done : !this.valid(j) || g.time - j.t > 100) { if (j.v) this.gear.keep(j.v.id, false); return false } return true })
    // nobody drives into a gunfight
    const hot = ps.some(p => p.wanted >= 3)
    for (const [kind, car, job] of [['ambulance', 'ambulance', 'body'], ['fire', 'firetruck', 'fire']]) {
      if (hot || g.time < this.callAt[kind] || this.crews.some(c => c.kind === kind) || !this.ready) continue
      const j = this.jobs.find(x => x.kind === job && !x.crew && this.valid(x))
      if (!j) continue
      this.callAt[kind] = g.time + (this._send(kind, car, j) ? 8 : 1)
    }
  }

  _send(kind, car, j) {
    const g = this.game, at = this.place(j)
    // interiors: fire engines come from the nearest fire station
    const I = kind === 'fire' ? g.interiors?.stations : null, st = I?.nearest(at.x, at.z), from = st && g.roads ? I.start(st, at) : null
    const c = from || (g.roads && startPoint(g, at.x, at.z, 90, 200, 12))
    if (!c) return false
    const v = g.vehicles.spawn(car, c.x, c.y, c.z, c.yaw)
    v.speed = 10
    const u = new Crew(this, kind, v, j)
    if (st) { u.home = st; if (from?.bay) u.track = I.leave(st, v) }
    j.crew = u
    this.crews.push(u)
    g.net?.sendVehicleSpawn(v)
    return true
  }

  // ---- acts --------------------------------------------------------------------------------------
  // the bearing beside the engine's nose, on the side the crew got out
  clearSide(w, v, n) {
    const e = Math.atan2(v.pos.x - w.pos.x, v.pos.z - w.pos.z), m = Math.atan2(n.pos.x - w.pos.x, n.pos.z - w.pos.z)
    return e + (Math.sin(m - e) < 0 ? -0.75 : 0.75)
  }

  seat(n, v, s) {
    if (v.occupants[s] && v.occupants[s] !== n) { s = v.freeSeat(); if (s < 0) return }
    n.emote = null; n.crouch = false; n.gaze = null
    v.enter(n, s)
    n.pos.copy(v.pos)
    if (s) this.tell({ k: 'in', i: n.id, v: v.id, s })
  }

  getOut(n, v) {
    const g = this.game, s = Math.max(0, v.occupants.indexOf(n)), e = v.exitPoint(s, _v)
    v.removeOccupant(n)
    n.from = v
    const h = g.world.ready(e.x, e.z, 6) ? g.world.ground(e.x, e.z, v.pos.y + 1.5, 4, _hit)?.y : g.nav.heightAt(e.x, e.z)
    n.pos.set(e.x, h ?? v.pos.y, e.z)
    n.vel.set(0, 0, 0)
    g.audio?.play('door', { pos: v.pos })
    if (s) this.tell({ k: 'off', i: n.id })
  }

  // back on their feet
  _wake(n) {
    const v = n.vis
    n.hp = 45; n.alive = true; n.deadT = 0; n.called = false
    const s = v.getUp()
    return s || 0.6
  }

  revive(n) {
    const g = this.game, at = n.vis.ragdollActive ? n.vis.ragdollRoot(_v) : null
    if (at) { n.pos.x = at.x; n.pos.z = at.z }
    n.yaw = n.vis.ragdollActive ? n.vis.ragdollYaw() : n.yaw
    n.downT = g.time + this._wake(n)
    n.gettingUp = true
    n.emote = null; n.sit = null
    if (n.cop) { n.weapon = null; n.cop.unit = null; n.cop.target = null; n.cop.mode = 'beat' } else { n.brain = null; n.ped = undefined; n.ai.fleeT = 0 }
    g.npcs.setLimp(n, true)
    this.tell({ k: 'up', i: n.id })
  }

  // onto the stretcher: lying is a pose of the living
  _down(n, at) { n.vis.ragdollActive && n.vis.getUp(); n.hp = 5; n.alive = true; n.deadT = 0; n.vis.revive(); n.vis.snap(); n.weapon = null; if (at) n.pos.set(at.x, at.y, at.z); this.gear.bed(n.id, true) }

  lay(n, at) {
    n.downT = 0; n.gettingUp = false
    this._down(n, { x: at.x, y: n.pos.y + 0.3, z: at.z })
    n.ped = null
    n.brain = () => { n.vel.set(0, 0, 0); this.game.npcs.setSit(n, 'lie') }
    n.fixed = true; n.emote = null; n.crouch = false; n.limp = false; n.cop = null; n.group = 'service'
    this.game.npcs.setSit(n, 'lie')
    this.tell({ k: 'lay', i: n.id })
  }

  load(n, v) {
    const g = this.game
    this.gear.bed(n.id, false)
    if (g.npcs.byId.has(n.id)) g.npcs.remove(n)
    g.audio?.play('door', { pos: v.pos })
  }

  gearHose(m) { this.gear.hose(m); this.tell(m) }
  douse(v) { this.gear.out(v.id); this.tell({ k: 'dry', v: v.id }) }

  say(who, line, pos) {
    const m = { k: 'say', w: who, l: line, x: +pos.x.toFixed(1), z: +pos.z.toFixed(1) }
    this._hear(m)
    this.tell(m)
  }
  _hear(m) { const g = this.game, p = g.player?.pos; if (p && Math.hypot(p.x - m.x, p.z - m.z) < 26) g.ui.hud.subtitle?.(t(m.w), t(m.l), 2.6) }

  // the vehicle was stolen, wrecked or hopelessly stuck
  abandon(u) {
    const g = this.game, i = this.crews.indexOf(u)
    if (i >= 0) this.crews.splice(i, 1)
    u.drive.free()
    if (!u.v.wrecked) u.v.sirenOn = false
    if (u.hosed) this.gearHose({ k: 'hose', i: u.men[0]?.id })
    if (u.patient) this.load(u.patient, u.v)
    if (u.job) { u.job.crew = null; u.job.t = g.time }
    for (const n of u.men) {
      if (!n.alive || !g.npcs.byId.has(n.id)) continue
      if (n.vehicle) this.getOut(n, n.vehicle)
      n.emote = null; n.crouch = false; n.group = null
      n.brain = null   // an ordinary passer-by from now on
      n.ai.fleeT = 6; n.ai.heading = n.yaw
    }
  }

  remove(u) {
    const g = this.game, i = this.crews.indexOf(u)
    if (i >= 0) this.crews.splice(i, 1)
    u.drive.free()
    for (const n of u.men) if (g.npcs.byId.has(n.id)) { n.vehicle?.removeOccupant(n); g.npcs.remove(n) }
    if (g.vehicles.byId.has(u.v.id)) { g.net?.sendVehicleRemove(u.v); g.vehicles.remove(u.v) }
  }

  update(dt) {
    const g = this.game
    if (!this.on || !g.player) return
    const t0 = performance.now()
    if (g.isHost) {
      for (const u of [...this.crews]) u.update(dt)
      if ((this.scanT -= dt) <= 0) { this.scanT = 1; this._scan() }
      // bodies and fires wait for help
      if ((this.keepT -= dt) <= 0) {
        this.keepT = 4
        for (const j of this.jobs) if (this.valid(j)) { if (j.who) j.who.deadT = Math.min(j.who.deadT, 25); else { this.gear.keep(j.v.id, true); this.tell({ k: 'keep', v: j.v.id }) } }
      }
    } else if ((this.dressT -= dt) <= 0) { this.dressT = 0.35; for (const n of g.npcs.list) redress(g, n) }
    this.gear.update(dt)
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }

  onNet(from, m) {
    const g = this.game
    if (g.isHost) return
    const n = m.i !== undefined ? g.npcs.byId.get(m.i) : null
    switch (m.k) {
      case 'in': { const v = g.vehicles.byId.get(m.v); if (n && v) { if (n.vehicle) n.vehicle.removeOccupant(n); v.enter(n, m.s) } break }
      case 'off': if (n?.vehicle) n.vehicle.removeOccupant(n); break
      case 'work': n?.vis.reach?.(m.s); break
      case 'up': if (n) this._wake(n); break
      case 'lay': if (n) this._down(n, null); break
      case 'hose': this.gear.hose(m); break
      case 'dry': this.gear.out(m.v); break
      case 'keep': this.gear.keep(m.v, true); break
      case 'say': this._hear(m); break
    }
  }

  snapshot() {
    const seats = []
    for (const u of this.crews) u.v.occupants.forEach((o, s) => { if (s && o && !o.isPlayer) seats.push([o.id, u.v.id, s]) })
    return { seats, beds: [...this.gear.beds.keys()], hoses: [...this.gear.hoses.values()].map(h => ({ i: h.i, v: h.v, w: h.w, on: 1, sp: h.spray ? 1 : 0 })) }
  }

  restore(d) {
    setTimeout(() => {
      for (const [i, v, s] of d.seats || []) this.onNet(null, { k: 'in', i, v, s })
      for (const i of d.beds || []) this.gear.bed(i, true)
      for (const h of d.hoses || []) this.gear.hose(h)
    }, 700)
  }
}
