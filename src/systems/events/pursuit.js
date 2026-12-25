// The police after somebody who is not the player: by car through the traffic, or on foot. The patrol car is an
// ordinary police unit whose driving is done here; once the suspect is on foot its crew does the rest.
import * as THREE from 'three'
import { MASK } from '../../world/Nav.js'
import { G } from '../peds/grid.js'
import { drop } from '../peds/tasks.js'
import { RoadDriver, lineOpen } from '../police/driver.js'
import { Unit } from '../police/units.js'
import { getOut } from '../traffic/drivers.js'
import { R, Scene, flat, pick } from './kit.js'

const seated = (n) => { const v = n.vehicle; if (!v) { n.brain = null; n.ped = null; n.driver = false; return } n.pos.copy(v.pos); n.vel.copy(v.vel); n.yaw = v.yaw }
const ENDS = [['arrest', 0.45], ['crash', 0.3], ['escape', 0.25]]

export class Chase extends Scene {
  begin(at, p) {
    this.result = null; this.helper = null; this.foe = null; this.runT = 0; this.lostT = 0
    let x = R()
    this.plan = ENDS.find(([, w]) => (x -= w) <= 0)?.[0] || 'arrest'
    return (this.sys.force !== 'foot' && (this.sys.force === 'car' || R() < 0.68) && this._byCar(p)) || this._onFoot(at, p)
  }

  // ---- by car ----
  _byCar(p) {
    const g = this.game, S = g.police
    if (!g.roads || !g.carsReady || !S?.on || !S.ready || S.units.length > 2) return false
    const c = this._from(p)
    if (!c) return false
    this.mode = 'car'; this.life = 150
    const pose = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }, f = g.gangs?.turf.at(p.x, p.z)?.owner
    const v = this.v = this.car(pick(['navaja', 'belmonte', 'kestrel', 'regent', 'stallion', 'pico']), pose)
    this.gang = f && R() < 0.5 ? f : null
    const a = this.thief = this.made = this.person(this.gang || pick(['dealer', 'drunk', 'clubber']), v.pos.x, v.pos.z, c.yaw, v.pos.y)
    a.ped = null; a.sceneBrain = true
    v.enter(a, 0); a.driver = true; a.brain = seated; a.group = 'suspect'
    const d = this.d = new RoadDriver(g, v, 23)
    d.siren = true   // traffic makes room for somebody who does not stop
    v.speed = 17
    const back = g.roads.pointAt(c.lane, Math.max(2, c.s - 24), {}), w = g.vehicles.spawn('police', back.x, back.y, back.z, back.yaw)
    const u = this.u = new Unit(S, 'patrol', w, null)
    u.mode = 'block'; u.drive.top = 29.5; w.speed = 17
    g.net?.sendVehicleSpawn(w)
    S.units.push(u)
    this.pos = v.pos
    this._run(p, 0, 40)
    this.endT = 9 + R() * 14
    return true
  }
  // an unseen stretch of road that leads towards the player, with room for two cars
  _from(p) {
    const g = this.game, T = g.traffic
    let best = null, bc = 0.25
    for (let i = 0; i < 16; i++) {
      const c = g.roads.randomLanePoint(p.x, p.z, 85, 190, R, 4)
      if (!c || c.lane.turn || c.s < 30 || c.s > c.lane.length - 8 || Math.abs(c.y - p.y) > 14) continue
      const f = Math.cos(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw)
      if (f <= bc || g.playerList().some(q => flat(q.pos, c) < 75) || (T && (!T.laneFree(c.lane, c.s, 32, 10) || T.seen(c.x, c.y + 1, c.z)))) continue
      bc = f; best = { ...c }
      if (f > 0.8) break
    }
    return best
  }
  // the next leg: ahead of the car rather than behind it, and never far from the players
  _run(p, r0, r1) {
    const v = this.v, L = this.game.roads
    let best = null, bc = 1e9
    for (let i = 0; i < 10; i++) {
      const q = L.randomLanePoint(p.x, p.z, r0, r1 + i * 6, R, 6)
      if (!q) continue
      const h = Math.atan2(q.x - v.pos.x, q.z - v.pos.z) - v.yaw, d = flat(q, v.pos), c = (1 - Math.cos(h)) * 45 + Math.abs(d - 110) * 0.4 + flat(q, p) * 0.3
      if (c < bc) { bc = c; best = { x: q.x, z: q.z } }
    }
    if (best) this.d.go(best.x, best.z)
    this.legT = best ? 12 : 1
  }

  _drive(dt) {
    const g = this.game, v = this.v, a = this.thief, u = this.u, d = this.d, w = u.v, [p, far] = this.who(v.pos)
    if (!a.alive) { this._over(a.lastHitBy, 'dead'); return }
    // so far off that the driver is no longer drawn: the matter is settled out of sight
    if (!g.npcs.byId.has(a.id)) { this._over(null, this.plan); return }
    if (a.vehicle !== v) { if (!v.driver?.isPlayer) { this.over = true; return } this.helper ||= v.driver; this._bail(true); return }
    if (v.wrecked || v.sunk || !g.vehicles.byId.has(v.id)) { this.result = 'crash'; this._bail(false); return }
    d.update(dt)
    if (u.gone) this.cut ||= 4
    // the police stay on the bumper
    if (!u.gone && u.mode === 'block') {
      const gap = flat(w.pos, v.pos)
      u.drive.prey = v
      if (this.cut > 0) { this.cut -= dt; u.drive.halt() }
      else if (gap < 45 && Math.abs(v.speed) < 40 && lineOpen(g, w.pos.x, w.pos.z, v.pos.x, v.pos.z)) u.drive.direct(v.pos.x - Math.sin(v.yaw) * 7, v.pos.z - Math.cos(v.yaw) * 7, Math.abs(v.speed) + (gap - 9) * 0.5)
      else u.drive.go(v.pos.x + v.vel.x, v.pos.z + v.vel.z)
      // a fugitive who has shaken them off slows down in the traffic
      if (!(this.cut > 0)) d.top = gap > 65 ? 14 : 23
      this.lostT = gap > 95 ? this.lostT + dt : 0
    } else this.lostT += dt
    if (p && far < 85) { this.near = (this.near || 0) + dt; if (this.phase === 'start') this.set('running') }
    this._player(p, far, dt)
    if (this.over || this.done) return
    // stuck in traffic, in a wall or behind a player's car
    this.stillT = Math.abs(v.speed) < 2 && this.t > 3 ? (this.stillT || 0) + dt : 0
    if (this.stillT > (this.helper ? 1.6 : 4.5) || v.hp < 300 || d.jams > 4) { if (this.crashT || v.hp < 300) this.result = 'crash'; this._bail(true); return }
    if (this.lostT > (this.cut > 0 ? 7 : 16)) { this._over(this.foe, 'escape'); return }
    if (!p || far > 320) { this._over(null, this.plan); return }
    if (this.crashT) { if ((this.crashT -= dt) <= 0) { this.result = 'crash'; if (v.hp > 420) v.damage((v.hp - 340) / v.def.tough); this._bail(true) } return }
    if (((this.near || 0) > this.endT && far < 95) || this.t > 85 || (this.foe && this.t - this.foeT > 11)) {
      if (this.plan === 'crash') { this._spin(); return }
      if (this.plan === 'arrest') { d.halt(); this.stillT += dt; if (Math.abs(v.speed) < 3) this._bail(true); return }
      // away: the patrol car loses its grip on them
      this.cut = 99; d.top = 29
    }
    this.legT -= dt
    if (d.arrived || this.legT <= 0 || (far > 120 && this.legT < 8 && flat(d.goal, p.pos) > 70)) { this.leg = (this.leg || 0) + 1; if (this.leg % 2 && far < 80) this._run(p.pos, 45, 115); else this._run(p.pos, 0, 45) }
  }

  // off the road at speed, into whatever stands there
  _spin() {
    const v = this.v, s = R() < 0.5 ? 1 : -1, sp = Math.max(14, Math.abs(v.speed)), h = v.yaw + s * 0.75
    this.d.direct(v.pos.x + Math.sin(h) * 40, v.pos.z + Math.cos(h) * 40, sp)
    this.crashT = 2.4
    this.game.audio?.play('skid', { pos: v.pos })
  }

  // what players do to either side
  _player(p, far, dt) {
    const g = this.game, v = this.v, u = this.u, w = u.v
    const by = (c) => { const h = c.hit, q = h?.other?.driver; return h && q?.isPlayer && h.t !== c._seenHit && h.impact > 3 ? (c._seenHit = h.t, q) : null }
    const a = by(v), b = by(w)
    if (a && a !== this.foe) { if (!this.helper) { this.helper = a; this.sys.toast(a, 'city.ev.chasehelp'); this.set('joined') } }
    if (b && b !== this.helper) this._hinder(b, 5)
    if (!p?.vehicle || Math.abs(p.vehicle.speed) > 2) return
    // a car parked across the road
    if (!this.helper && far < 11 && Math.abs(v.speed) < 3 && this.t > 3) { if ((this.barT = (this.barT || 0) + dt) > 0.8) { this.helper = p; this.sys.toast(p, 'city.ev.chasehelp'); this.set('joined') } }
    if (!u.gone && !this.foe && p !== this.helper && flat(w.pos, p.pos) < 10 && Math.abs(w.speed) < 2 && flat(w.pos, v.pos) > 25) { if ((this.holdT = (this.holdT || 0) + dt) > 1) this._hinder(p, 8) }
  }
  _hinder(p, secs) {
    this.cut = Math.max(this.cut || 0, secs)
    if (this.foe) return
    this.foe = p; this.foeT = this.t
    this.plan = 'escape'
    this.game.wanted?.crime(p, 1, { kind: 'obstruct', seen: true })
    this.sys.toast(p, 'city.ev.chasehinder')
    this.set('joined')
  }

  // out of the car and away on foot, the crew behind them
  _bail(able) {
    const g = this.game, v = this.v, a = this.thief, u = this.u
    this.d.free(); this.mode = 'foot'; this.footT = 0
    if (v.scripted === this) { v.scripted = null; v.stray = true }
    if (a.vehicle) getOut(g, v, a, 0)
    a.driver = false; a.ped = null
    if (!a.alive) { this._over(a.lastHitBy, this.result || 'dead'); return }
    this._flee(a, v.pos)
    if (this.result === 'crash') { this.slow = 2.6; g.knockDown(a, new THREE.Vector3(Math.sin(a.yaw) * 2, 2, Math.cos(a.yaw) * 2)) }
    this.pos = a.pos
    if (!u.gone) {
      u.drive.prey = null
      if (flat(u.v.pos, a.pos) < 60 && u.crew.some(n => n.alive)) this._out()
      else u.drive.go(a.pos.x, a.pos.z)
    }
    this.set('foot')
  }
  _out() {
    const u = this.u, a = this.thief
    if (this.crewOut || u.gone) return
    this.crewOut = true
    u.dismount('collar')
    for (const n of u.crew) if (n.cop) { n.cop.suspect = a; n.cop.chaseT = 0; n.cop.holdT = 0; n.cop.called = false; n.cop.do = null }
    a.hunted = true
    u.job = { x: a.pos.x, y: a.pos.y, z: a.pos.z, kind: 'chase' }; u.mode = 'scene'; u.out = true
    this.cops = [...u.crew]
    this.game.events.emit('policeChase', { suspect: a })
  }

  // ---- on foot ----
  _onFoot(at, p) {
    const g = this.game, q = this.crowd.grid, S = g.police
    if (!S?.officer) return false
    this.mode = 'foot'; this.footT = 0; this.life = 95
    let cop = null, a = null, spot = null, post = null
    for (const n of g.npcs.list) if (n.cop?.mode === 'beat' && n.alive && !n.vehicle && !n.downT && flat(n.pos, p) < 75) { cop = n; break }
    if (cop) { a = this.passer(cop.pos.x, cop.pos.z, 26, (n) => flat(n.pos, cop.pos) > 11 && !n.res); if (!a) spot = this.spot(cop.pos, 13, 36) }
    if (!a && !spot) {
      // nobody of theirs around: a new officer and a new thief, both out of sight and close together
      cop = null
      for (let k = 0; k < 4 && !post; k++) {
        const c = k ? this.spot(p, 26, 90) : at
        for (let i = 0; c && i < 10 && !post; i++) {
          const h = R() * 6.28, r = 13 + R() * 9, j = q.nearest(c.x + Math.sin(h) * r, c.z + Math.cos(h) * r, 1 << G.pave | 1 << G.other, 3)
          if (j < 0) continue
          const x = q.cx(j), z = q.cz(j), y = q.height(j)
          if (Math.abs(y - c.y) < 3 && Math.hypot(x - c.x, z - c.z) > 11 && !this.crowd.seen(x, y, z)) { spot = c; post = { x, y, z } }
        }
      }
      if (!post) return false
    }
    if (spot) { this.pos = spot; a = this.made = this.person(pick(['drunk', 'dealer', 'clubber']), spot.x, spot.z) }
    if (post) { cop = S.officer('cop', post.x, post.y, post.z, {}); cop.cop.mode = 'beat' }
    this.thief = a; this.cops = [cop]
    this.pos = a.pos
    this._flee(a, cop.pos)
    S.chase(cop, a)
    this.crowd.say(a, 'annoyed', true)
    return true
  }
  _flee(a, from) {
    const g = this.game
    if (a.ped) drop(a, a.ped)
    a.sceneBrain = true
    this.from = from
    // fresh legs first; the officer closes in when those are gone
    this.wind = this.u ? 3 : 11 + R() * 10
    a.brain = (n, dt, npcs) => {
      n.emote = null
      if ((this.runT -= dt) <= 0) this._where(n)
      if (this.goal) npcs.face(n, npcs.approach(n, this.goal.x, this.goal.z, this.slow || (this.footT < this.wind || this.plan === 'escape' ? 6.1 : this.u ? 4.7 : 4.1), dt), dt, 9)
    }
  }
  // somewhere to run: a way that does not start by passing the officer
  _where(n) {
    const g = this.game, f = this.from, a0 = Math.atan2(n.pos.x - f.x, n.pos.z - f.z)
    let best = null, bs = -2
    for (let k = 0; k < 3 && bs < 0.35; k++) {
      const h = a0 + (R() - 0.5) * (1 + k), q = g.nav.findNear(n.pos.x + Math.sin(h) * 45, n.pos.z + Math.cos(h) * 45, 0, 22, MASK.pave | MASK.walk, R, 12)
      if (!q) continue
      const l = g.nav.path(n.pos.x, n.pos.z, q.x, q.z), w = l?.find(e => flat(e, n.pos) > 3) || q, s = Math.cos(Math.atan2(w.x - n.pos.x, w.z - n.pos.z) - a0)
      if (s > bs) { bs = s; best = q }
    }
    if (best) this.goal = best
    this.runT = best ? 4 : 0.4
  }
  _run2(dt) {
    const g = this.game, a = this.thief, u = this.u
    this.footT += dt
    if (!g.npcs.byId.has(a.id)) { this._over(null, a.cuffed ? 'arrest' : 'escape'); return }
    if (!a.alive) { this._over(a.lastHitBy, this.result || 'dead'); return }
    if (a.cuffed) { this._over(this.helper, this.result || 'arrest'); return }
    if (u && !this.crewOut && !u.gone) { const d = flat(u.v.pos, a.pos); if ((d < 22 || u.drive.arrived) && u.crew.length) { u.drive.halt(); if (Math.abs(u.v.speed) < 4) this._out() } else { u.drive.go(a.pos.x, a.pos.z) } }
    const near = this.cops?.find(n => n?.alive && n.cop?.suspect === a)
    if (near) this.from = near.pos
    const lost = !near && this.footT > (u && !this.crewOut ? 25 : 3)
    if (lost || this.who(a.pos)[1] > 150) this._over(this.foe, this.result === 'crash' ? 'crash' : 'escape')
  }

  // ---- how it ends: arrest, crash, escape or dead ----
  _over(by, result) {
    if (this.done) return
    this.result = result
    const caught = result === 'arrest' || result === 'crash', h = this.helper, a = this.thief, C = this.game.city
    if (caught && h) { this.pay(h, 150, 'city.ev.bounty'); this.word(h, 0.1); C?.deeds?.add(h, 'law', 1) }
    if (this.gang && h && result !== 'escape') this.game.gangs?.addRep(h, this.gang, -0.08)
    if (result === 'escape' && this.foe) { this.pay(this.foe, 200, 'city.ev.getaway'); C?.deeds?.add(this.foe, 'law', -1); if (this.gang) this.game.gangs?.addRep(this.foe, this.gang, 0.12); if (a?.alive) C?.memory.note(a, 'helped', this.foe) }
    this.sys.finish(this, result === 'escape' ? 'failed' : 'done', by || h || this.foe || null, a?.cuffed ? 14 : 4)
  }

  tick(dt) { if (this.mode === 'car') this._drive(dt); else this._run2(dt) }
  hurt({ npc, by }) {
    if (!by?.isPlayer) return
    // stopping a suspect is no crime
    if (npc === this.thief && npc.alive) { const q = this.game.wanted.queue, i = q.findLastIndex(c => c.actor === by && c.t === this.game.time); if (i >= 0) q.splice(i, 1) }
    if (npc === this.thief && by !== this.foe && !this.helper) { this.helper = by; this.sys.toast(by, 'city.ev.chasehelp') }
    else if (npc.cop && (this.cops?.includes(npc) || this.u?.crew.includes(npc)) && by !== this.helper && !this.foe) { this.foe = by; this.foeT = this.t; this.plan = 'escape' }
  }
  end() {
    const g = this.game, u = this.u, a = this.thief, v = this.v
    if (this.d && this.mode === 'car') {
      this.d.free(); v.scripted = null
      if (a.alive && a.vehicle === v) { a.sceneBrain = false; a.scene = null; if (!g.traffic?.adopt(v, a)) { getOut(g, v, a, -1); a.brain = null; a.ped = null; v.stray = true } }
    }
    if (u && !u.gone) { u.drive.prey = null; if (u.mode === 'block') u.goHome() }
    if (a?.group === 'suspect') a.group = null
    // whoever is in handcuffs keeps the brain the police gave them
    if (a?.cuffed) a.sceneBrain = false
    super.end()
  }
}
