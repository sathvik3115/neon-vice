// The scenes themselves. Each class plays one kind of event: begin(at, player) builds it and says whether it could.
import { MASK } from '../../world/Nav.js'
import { chatPlan, drop } from '../peds/tasks.js'
import { fight, flee } from '../peds/brain.js'
import { FACTIONS } from '../gangs/factions.js'
import { RoadDriver } from '../police/driver.js'
import { startPoint } from '../police/units.js'
import { getOut } from '../traffic/drivers.js'
import { WEAPONS } from '../../game/Weapons.js'
import { R, Scene, flat, pick, wrap } from './kit.js'

const cash = (a, b) => 5 * Math.round((a + R() * (b - a)) / 5)

// a thief, a victim, a bag
class Mugging extends Scene {
  begin(at) {
    this.pos = at
    this.victim = this.person(pick(['tourist', 'shopper', 'pensioner']), at.x, at.z, R() * 6)
    const h = R() * 6.28, x = at.x + Math.sin(h) * 1.1, z = at.z + Math.cos(h) * 1.1
    this.thief = this.person('drunk', x, z, h + Math.PI)
    this.act(this.thief, { x, z, at: this.victim.pos, acts: [['argue', 60]] })
    this.act(this.victim, { x: at.x, z: at.z, at: this.thief.pos, acts: [['handsup', 60]] })
    this.life = 60; this.runT = 0; this.crowd.say(this.victim, 'plead', true)
    return true
  }
  tick(dt) {
    const { thief: a, victim: v } = this, [p, d] = this.who()
    if (this.phase === 'start') {
      if (!this.calm(a) && !a.downT || !this.calm(v)) { this.over = true; return }
      if ((this.t > 6 && d < 32) || d < 11 || this.t > 30) {
        this.set('running')
        this.crowd.say(v, 'helpme', true)
        this.free(v); this.act(v, { yaw: v.yaw, at: a.pos, acts: [['point', 4], ['argue', 30]] })
        if (a.ped) drop(a, a.ped)
        const g = this.game, from = { x: v.pos.x, z: v.pos.z }
        a.sceneBrain = true
        a.brain = (n, dt2, npcs) => {
          n.emote = null
          if ((this.runT -= dt2) <= 0) { this.runT = 3; const h = Math.atan2(n.pos.x - from.x, n.pos.z - from.z) + (R() - 0.5) * 0.8, q = g.nav.findNear(n.pos.x + Math.sin(h) * 42, n.pos.z + Math.cos(h) * 42, 0, 20, MASK.pave | MASK.walk, R, 12); if (q) this.goal = q }
          if (this.goal) npcs.face(n, npcs.approach(n, this.goal.x, this.goal.z, 4.5, dt2), dt2, 9)
        }
        const cop = g.npcs.list.find(n => n.cop?.mode === 'beat' && n.alive && flat(n.pos, a.pos) < 45)
        if (cop) g.police.chase(cop, a)
      }
      return
    }
    if (a.alive && (a.cuffed || flat(a.pos, v.pos) > 85)) this.sys.finish(this, a.cuffed ? 'done' : 'failed')
  }
  hurt({ npc, by }) {
    if (npc !== this.thief || !by?.isPlayer || this.saved) return
    this.saved = by
    const v = this.victim, a = this.thief
    if (this.phase === 'running') this.game.pickups.add('cash', a.pos.x, a.pos.y, a.pos.z, { ttl: 40, value: cash(20, 60) })
    if (v.alive) {
      this.game.city?.memory.note(v, 'helped', by)
      this.crowd.say(v, 'saved', true)
      this.pay(by, cash(20, 60), 'city.ev.thanks')
    }
    this.word(by, 0.1)
    this.sys.finish(this, 'done', by)
    if (a.alive && a.ped && a.kind === 'ped') flee(this.crowd, a, a.ped, by.pos.x, by.pos.z, 12)
  }
}

class Brawl extends Scene {
  begin(at) {
    this.pos = at
    const kinds = this.game.sky.hour > 19 || this.game.sky.hour < 5 ? ['clubber', 'drunk'] : ['labourer', 'local'], h = R() * 6
    const a = this.a = this.person(pick(kinds), at.x + Math.sin(h) * 0.6, at.z + Math.cos(h) * 0.6), b = this.b = this.person(pick(kinds), at.x - Math.sin(h) * 0.6, at.z - Math.cos(h) * 0.6)
    chatPlan(this.crowd, at.x, at.z, [a, b], 14, 'argue')
    this.life = 45
    return true
  }
  tick() {
    const { a, b } = this, [, d] = this.who()
    if (this.phase === 'start' && (this.t > 11 || (this.t > 4 && d < 26))) { if (!this.calm(a) || !this.calm(b)) { this.over = true; return } this.set('fight'); fight(this.crowd, a, a.ped, b, 30); fight(this.crowd, b, b.ped, a, 30); this.crowd.incident('fight', this.pos.x, this.pos.y, this.pos.z, 25, null) }
    if (this.phase === 'fight' && a.ped?.mode !== 'fight' && b.ped?.mode !== 'fight') this.sys.finish(this, 'done')
  }
  hurt({ npc, by }) { if (by?.isPlayer && (npc === this.a || npc === this.b) && !this.took) { this.took = by; const o = npc === this.a ? this.b : this.a; if (o.alive) { this.game.city?.memory.note(o, 'helped', by); this.crowd.later(3, () => { if (o.alive && o.ped) this.crowd.say(o, 'saved', true) }); this.pay(by, cash(10, 25), 'city.ev.thanks') } } }
}

// two cars, two opinions
class Crash extends Scene {
  begin(at, p) {
    const k = at.yaw !== undefined ? at : this.kerb(p, 26, 85, 2)
    if (!k) return false
    this.pos = k
    const a = this.car(pick(['regent', 'pico', 'palmetto', 'taxi']), k), b = this.car(pick(['pico', 'stallion', 'hauler', 'kestrel']), k, 0)
    const gap = a.halfLen + b.halfLen + 0.12, s = Math.sin(k.yaw), c = Math.cos(k.yaw)
    b.place(k.x - s * gap, k.y, k.z - c * gap, k.yaw + 0.05)
    const hit = { x: k.x - s * a.halfLen, y: k.y + 0.6, z: k.z - c * a.halfLen }
    a.dmg.impact(hit, 9); b.dmg.impact({ x: hit.x + s * 0.3, y: hit.y, z: hit.z + c * 0.3 }, 11)
    a.signal = b.signal = 3
    const side = this._side(k, 2.3)
    this.men = [this.person(pick(['office', 'local']), side.x + s * 0.7 - s * gap / 2, side.z + c * 0.7 - c * gap / 2, k.yaw), this.person(pick(['labourer', 'shopper']), side.x - s * 0.7 - s * gap / 2, side.z - c * 0.7 - c * gap / 2, k.yaw)]
    chatPlan(this.crowd, side.x - s * gap / 2, side.z - c * gap / 2, this.men, 60, 'argue')
    this.crowd.incident('crash', side.x, k.y, side.z, 45, null)
    this.life = 90
    this.use = { k: 'city.ev.settle', hold: 1.5, n: this.men[0].id }
    return true
  }
  // the pavement beside a parked car
  _side(k, off) { const c = Math.cos(k.yaw), s = Math.sin(k.yaw), q = this.crowd.grid; for (const w of [-1, 1]) { const x = k.x + c * w * off, z = k.z - s * w * off, g = q.at(x, z); if (g && !q.isRoad(g)) return { x, z } } return { x: k.x - c * off, z: k.z + s * off } }
  _go() { this.use = null; this.men.forEach((a, i) => { if (this.calm(a)) { this.free(a); this.goDrive(a, this.cars[i]) } }) }
  used(by) { for (const a of this.men) if (this.calm(a)) { this.game.city?.memory.note(a, 'thanked', by); this.crowd.say(a, 'thanks', true) } this.pay(by, cash(10, 20), 'city.ev.thanks'); this.word(by, 0.04); this._go(); this.sys.finish(this, 'done', by, 14) }
  tick() { if (this.t > 60 && this.phase === 'start') { this._go(); this.sys.finish(this, 'done', null, 14) } else if (this.men.some(a => !this.calm(a) && a.ped?.mode !== 'fight')) this.over = true }
}

// officers after somebody who is not the player
class Chase extends Scene {
  begin(at) {
    const g = this.game
    let cop = g.npcs.list.find(n => n.cop?.mode === 'beat' && n.alive && this.who(n.pos)[1] < 75)
    if (!cop) { if (!g.police?.officer) return false; const h = R() * 6.28, x = at.x + Math.sin(h) * 9, z = at.z + Math.cos(h) * 9; if (!this.crowd.grid.at(x, z) || this.crowd.seen(x, at.y, z)) return false; cop = g.police.officer('cop', x, at.y, z, {}); cop.cop.mode = 'beat' }
    this.pos = { x: cop.pos.x, y: cop.pos.y, z: cop.pos.z }
    let a = this.passer(cop.pos.x, cop.pos.z, 24, (n) => flat(n.pos, cop.pos) > 6)
    if (!a) { if (this.crowd.seen(at.x, at.y, at.z) || flat(at, cop.pos) > 45) return false; a = this.person('drunk', at.x, at.z) }
    this.thief = a; this.cop = cop; this.runT = 0
    if (a.ped) drop(a, a.ped)
    a.sceneBrain = true
    a.brain = (n, dt, npcs) => {
      n.emote = null
      if ((this.runT -= dt) <= 0) { this.runT = 3; const h = Math.atan2(n.pos.x - cop.pos.x, n.pos.z - cop.pos.z) + (R() - 0.5), q = g.nav.findNear(n.pos.x + Math.sin(h) * 45, n.pos.z + Math.cos(h) * 45, 0, 22, MASK.pave | MASK.walk, R, 12); if (q) this.goal = q }
      if (this.goal) npcs.face(n, npcs.approach(n, this.goal.x, this.goal.z, 4.7, dt), dt, 9)
    }
    g.police.chase(cop, a)
    this.life = 80
    return true
  }
  tick() { const a = this.thief; if (a.cuffed || !a.alive) this.sys.finish(this, 'done'); else if (this.who(a.pos)[1] > 130) this.sys.finish(this, 'failed') }
  hurt({ npc, by }) { if (npc === this.thief && by?.isPlayer && !this.took) { this.took = by; this.pay(by, 50, 'city.ev.bounty'); this.word(by, 0.08) } }
}

// something small changes hands in a quiet corner
class Deal extends Scene {
  begin(at) {
    const G2 = this.game.gangs, f = G2?.turf.at(at.x, at.z)?.owner
    this.pos = at
    this.seller = f ? this.person(f, at.x, at.z, R() * 6) : this.person('dealer', at.x, at.z, R() * 6)
    const y = this.seller.yaw
    this.buyer = this.person(pick(['clubber', 'office', 'local', 'tourist']), at.x + Math.sin(y) * 1.05, at.z + Math.cos(y) * 1.05, y + Math.PI)
    this.act(this.seller, { yaw: y, at: this.buyer.pos, acts: [[null, 5], ['talk', 4], [null, 60]] })
    this.act(this.buyer, { yaw: y + Math.PI, at: this.seller.pos, acts: [['talk', 5], [null, 4], ['shrug', 2], [null, 60]] })
    this.life = 40
    return true
  }
  tick() {
    const { seller: a, buyer: b } = this, [p, d] = this.who()
    if (this.busted) return
    if (this.t > 12 && !this.swapped) { this.swapped = true; for (const n of [a, b]) if (this.calm(n)) { n.vis.reach?.(1); this.game.sysSend('gangs', { k: 'reach', i: n.id }) } }
    if (this.t > 26) { this.sys.finish(this, 'done'); return }
    // an armed stranger, a car right beside them, or a fright: they run and leave the goods
    if (!this.calm(a) || !this.calm(b) || (p && d < 5 && (p.aiming || p.wanted > 0))) {
      this.busted = true
      const near = p && d < 25 ? p : null
      this.game.pickups.add('cash', this.pos.x, this.pos.y, this.pos.z, { ttl: 60, value: cash(80, 180) })
      for (const n of [a, b]) if (n.alive && n.ped && n.kind === 'ped' && n.ped.mode === 'calm') { if (n.gang && near) this.game.gangs.fight(n, near); else flee(this.crowd, n, n.ped, near?.pos.x ?? n.pos.x + 1, near?.pos.z ?? n.pos.z, 10) }
      if (near && a.gang) this.game.gangs.addRep(near, a.gang, -0.08)
      this.sys.finish(this, 'failed', near)
    }
  }
}

// three fast cars, one finish; a player in a car can beat them to it
class Race extends Scene {
  begin(at, p) {
    const g = this.game, c = g.roads && g.carsReady && startPoint(g, p.x, p.z, 110, 200)
    if (!c) return false
    let goal = null
    for (let k = 0; k < 8 && !goal; k++) { const h = Math.atan2(p.x - c.x, p.z - c.z) + (R() - 0.5) * 1.4, q = g.roads.randomLanePoint(p.x + Math.sin(h) * 260, p.z + Math.cos(h) * 260, 0, 90); if (!q) continue; const r = g.roads.route(c, q); if (r && r.length < 900 && r.length > 250) goal = q }
    if (!goal) return false
    this.pos = c; this.to = [goal.x, goal.z]
    this.racers = []
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw)
    for (let i = 0; i < 3; i++) {
      const back = i * 9
      if (g.vehicles.list.some(v => Math.hypot(v.pos.x - c.x + s * back, v.pos.z - c.z + k * back) < 5)) continue
      const v = this.car(pick(['navaja', 'belmonte', 'kestrel', 'riptide', 'stallion']), { x: c.x, y: c.y, z: c.z, yaw: c.yaw }, back)
      const a = this.person(pick(['clubber', 'dancer', 'dealer']), v.pos.x, v.pos.z, c.yaw, v.pos.y)
      a.ped = null; a.sceneBrain = true
      v.enter(a, 0); a.driver = true
      a.brain = (n) => { const w = n.vehicle; if (!w) { n.brain = null; n.ped = null; n.driver = false; return } n.pos.copy(w.pos); n.vel.copy(w.vel); n.yaw = w.yaw }
      const d = new RoadDriver(g, v, 31 - i * 1.2)
      v.speed = 16
      d.go(goal.x, goal.z)
      this.racers.push({ v, d, a })
    }
    this.life = 110
    return this.racers.length > 1
  }
  tick(dt) {
    const g = this.game, end = { x: this.to[0], z: this.to[1] }
    let left = 0, lead = 1e9
    for (const r of this.racers) {
      if (r.out) continue
      if (!g.vehicles.byId.has(r.v.id) || r.v.wrecked || r.v.driver !== r.a) { r.out = true; r.d.free(); continue }
      r.d.update(dt); left++
      this.pos = r.v.pos
      const e = flat(r.v.pos, end)
      lead = Math.min(lead, e)
      if (e < 20 || r.d.arrived) this.home ||= r
    }
    for (const p of g.playerList()) {
      if (!p.vehicle || p.seat !== 0) continue
      if (!this.rival && this.racers.some(r => !r.out && flat(r.v.pos, p.pos) < 24)) { this.rival = p; this.set('joined'); this.sys.toast(p, 'city.ev.race') }
      if (this.rival === p && flat(p.pos, end) < 16) { if (!this.home) { this.pay(p, 250, 'city.ev.won'); this.sys.finish(this, 'done', p, 1) } }
    }
    if (this.over || this.done) return
    if (!left) this.sys.finish(this, 'failed')
    else if (this.home) { if (this.rival) this.sys.toast(this.rival, 'city.ev.lost'); this.sys.finish(this, 'done', null, 1) }
  }
  end() {
    for (const r of this.racers || []) {
      if (!this.game.vehicles.byId.has(r.v.id)) continue
      r.d.free(); r.v.scripted = null
      if (r.a.alive && r.a.vehicle === r.v) { r.a.sceneBrain = false; if (!this.game.traffic?.adopt(r.v, r.a)) { getOut(this.game, r.v, r.a, -1); r.a.ped = null; r.v.stray = true } }
    }
    super.end()
  }
}

// a car burns at the kerb and the front of the building has caught fire; the wreck is what the fire crew comes for
class Fire extends Scene {
  begin(at, p) {
    const g = this.game
    let k = null, wall = null
    for (let i = 0; i < 14 && !wall; i++) { k = this.kerb(p, 28, 90); if (!k) return false; wall = this._wall(k, i > 7) }
    if (!wall) return false
    this.pos = k
    const v = this.wreck = this.car(pick(['pico', 'regent', 'hauler']), k)
    v.wrecked = true; v.wreckT = 0; v.hp = 0; v.char(); v.dmg.blast(0.4); v.active = true
    this.fx = [+wall.x.toFixed(2), +k.y.toFixed(2), +wall.z.toFixed(2), +wall.yaw.toFixed(2)]
    const s = Math.sin(wall.yaw), c = Math.cos(wall.yaw)
    const q = this.crowd.grid, spot = [[1.4, 3.2], [1.4, -3.2], [2.4, 3.4], [2.4, -3.4], [3.2, 3], [3.2, -3]].map(([o, w]) => ({ x: wall.x + s * o + c * w, z: wall.z + c * o - s * w })).find(p => q.at(p.x, p.z) && !q.isRoad(q.at(p.x, p.z)))
    if (spot) { const { x, z } = spot; this.trapped = this.person(pick(['local', 'pensioner']), x, z, wall.yaw, k.y); this.act(this.trapped, { yaw: wall.yaw, acts: [['cower', 200]] }); this.use = { k: 'city.ev.lead', hold: 1.2, n: this.trapped.id } }
    this.crowd.incident('fire', k.x, k.y, k.z, 60, null)
    this.life = 170
    // a real fire at the foot of the wall, so that the crew turns its hoses on the building as well
    this.flame = g.combat?.fires.add(wall.x + s * 0.7, k.y, wall.z + c * 0.7, 2.2, this.life) || null
    return true
  }
  // a flat front beside the car: tall, and as wide as the flames
  _wall(k, easy) {
    const g = this.game, cos = Math.cos(k.yaw), sin = Math.sin(k.yaw), o = g.camera.position.clone(), n = o.clone(), h = {}
    for (const w of [-1, 1]) {
      const dx = cos * w, dz = -sin * w, ray = (up, off) => { o.set(k.x + sin * off, k.y + up, k.z + cos * off); n.set(dx, 0, dz); return g.world.raycast(o, n, 22, h) && h.normal.x * dx + h.normal.z * dz < -0.8 ? h.distance : 0 }
      const d = ray(1.4, 0)
      if (d < 3 || (easy ? [[3, 0], [1.4, 1.2], [1.4, -1.2]] : [[3.6, 0], [1.4, 2.2], [1.4, -2.2], [3.4, 2.2], [3.4, -2.2]]).some(([u, f]) => Math.abs(ray(u, f) - d) > (easy ? 0.9 : 0.5))) continue
      return { x: k.x + dx * d, z: k.z + dz * d, yaw: Math.atan2(-dx, -dz) }
    }
    return null
  }
  tick(dt) {
    const v = this.wreck, a = this.trapped
    const out = !this.flame || !!this.flame.out, cold = this.cold ||= !this.game.vehicles.byId.has(v.id) || v.wreckT >= 59
    if (out && this.fx && (cold || this.flame)) { this.fx = null; this.set(this.phase) }
    if (cold && (out || this.t > this.life - 6)) { this.fx = null; this.sys.finish(this, 'done', null, 1); return }
    if (!cold) v.wreckT = Math.min(v.wreckT, this.t < this.life - 6 ? 9 : 40)
    if (this.led && a?.alive && a.ped?.mode === 'calm' && flat(a.pos, this.pos) > 12) this.led = null

  }
  used(by) {
    const a = this.trapped
    if (!a?.alive) return
    this.use = null
    this.free(a); this.led = by
    this.game.city?.memory.note(a, 'helped', by)
    this.crowd.say(a, 'saved', true)
    this.crowd.later(1.2, () => { if (a.alive && a.ped) flee(this.crowd, a, a.ped, this.fx?.[0] ?? this.pos.x, this.fx?.[2] ?? this.pos.z, 5) })
    this.pay(by, cash(30, 60), 'city.ev.thanks'); this.word(by, 0.12)
    this.set('joined')
  }
}

// somebody collapses; an ambulance comes, unless a player helps first
class Collapse extends Scene {
  begin(at) {
    this.pos = at
    this.a = this.person(pick(['pensioner', 'jogger', 'office']), at.x, at.z, R() * 6)
    this.act(this.a, { yaw: this.a.yaw, acts: [[null, 60]] })
    this.life = 110
    return true
  }
  tick() {
    const a = this.a, g = this.game, [, d] = this.who()
    if (this.phase === 'start') {
      if (!this.calm(a)) { this.over = true; return }
      if (d < 40 || this.t > 25) { a.scene = null; g._hurtNpc(a, 999, null, null, 'torso', 'collapse'); this.set('down', { use: { k: 'city.ev.aid', hold: 3.5, n: a.id } }) }
    } else if (a.alive || !g.npcs.byId.has(a.id)) { this.use = null; this.sys.finish(this, a.alive ? 'done' : 'failed') }
  }
  used(by) {
    const a = this.a
    if (a.alive || !this.game.npcs.byId.has(a.id)) return
    this.use = null
    this.game.emergency?.revive(a)
    this.game.city?.memory.note(a, 'helped', by)
    this.crowd.later(3.5, () => { if (a.alive && a.ped) this.crowd.say(a, 'saved', true) })
    this.pay(by, cash(40, 80), 'city.ev.thanks'); this.word(by, 0.12)
    this.sys.finish(this, 'done', by)
  }
}

// a carload of rivals passes a corner
class DriveBy extends Scene {
  begin(at, p) {
    const g = this.game, T = g.gangs
    if (!T?.free || !g.carsReady) return false
    const s = T.squads.find(q => q.list.some(a => a.alive && a.kind === 'ped') && flat(q, p) < 95)
    if (!s) return false
    const a = T.turf.at(s.x, s.z), f = a && pick(T.turf.rivals(a).filter(q => q !== s.f))
    if (!f) return false
    const lane = g.roads.nearestLane(s.x, s.z, null, s.y, 40), c = lane && startPoint(g, s.x, s.z, 90, 190)
    if (!c) return false
    this.f = f; this.squad = s; this.pos = { x: s.x, y: s.y, z: s.z }
    const v = this.v = this.car(FACTIONS[f].cars.find(id => !['razor', 'marrow'].includes(id)) || 'regent', { x: c.x, y: c.y, z: c.z, yaw: c.yaw, color: FACTIONS[f].css })
    v.gang = f
    for (let i = 0; i < 3; i++) { const n = T.member(f, v.pos.x, v.pos.y, v.pos.z, v.yaw); n.ped = null; n.scene = this; this.people.push(n); T.seat(n, v, i) }
    this.d = new RoadDriver(g, v, 21)
    this.d.go(s.x, s.z)
    v.speed = 12; this.shotT = 0; this.life = 70
    return true
  }
  tick(dt) {
    const g = this.game, v = this.v, T = g.gangs
    if (v.wrecked || !g.vehicles.byId.has(v.id) || !v.driver || v.driver.isPlayer) { this.sys.finish(this, 'done', null, 0.1); return }
    this.d.update(dt)
    // the corner boys do not stand still
    const near = !this.shot && this.squad.list.filter(a => a.alive && !a.vehicle).sort((a, b) => flat(a.pos, v.pos) - flat(b.pos, v.pos))[0]
    if (near && (this.lookT = (this.lookT || 0) - dt) <= 0) { this.lookT = 3; if (flat(near.pos, this.d.goal) > 12) this.d.go(near.pos.x, near.pos.z) }
    if (!this.shot && (!near || (this.d.arrived && (this.idleT = (this.idleT || 0) + dt) > 5))) { this.sys.finish(this, 'failed', null, 0.1); return }
    const prey = g.npcs.list.filter(n => n.alive && n.gang === this.squad.f && !n.vehicle && flat(n.pos, v.pos) < 32)
    if (prey.length && !this.shot) { this.shot = true; this.set('shooting'); this.crowd.later(1.4, () => { if (!this.over) { const h = v.yaw; let q = null; for (let k = 0; k < 8 && !q; k++) q = g.roads.randomLanePoint(v.pos.x + Math.sin(h + (R() - 0.5) * k * 0.6) * 260, v.pos.z + Math.cos(h + (R() - 0.5) * k * 0.6) * 260, 0, 120); if (q) this.d.go(q.x, q.z); this.away = true; this.d.top = 30 } }) }
    if (prey.length && (this.shotT -= dt) <= 0) {
      this.shotT = 0.13 + R() * 0.1
      const o = pick(prey), n = v.occupants[1 + Math.floor(R() * 2)] || v.occupants[1]
      if (n?.alive) g.npcShoot(n, o, R() < 0.34, WEAPONS.smg)
      if (o.kind === 'ped') T.fight(o, this.f, 14); else if (R() < 0.3 && v.driver) g.npcShoot(o, v.driver, R() < 0.35, WEAPONS[o.weapon] || WEAPONS.pistol)
    }
    if (this.shot && (this.who(v.pos)[1] > 150 || (this.away && this.d.arrived))) this.sys.finish(this, 'done', null, 0.1)
  }
  end() {
    const g = this.game, v = this.v
    if (v && g.vehicles.byId.has(v.id)) { this.d?.free(); v.scripted = null; if (v.driver?.alive && !v.driver.isPlayer && !v.wrecked) g.traffic?.adopt(v, v.driver) }
    for (const a of this.people) a.scene = null
    for (const w of this.cars) if (w.scripted === this) w.scripted = null
  }
}

class Busker extends Scene {
  begin(at) {
    this.pos = at
    const a = this.a = this.person('dancer', at.x, at.z, R() * 6)
    this.act(a, { yaw: a.yaw, x: at.x, z: at.z, show: true, acts: [['dance', 26], ['wave', 2], ['dance', 26], ['clap', 2], ['dance', 30], ['wave', 3]] })
    this.life = 95
    this.use = { k: 'city.ev.tip', n: a.id, cost: 5 }
    return true
  }
  used(by) { this.game.city?.memory.note(this.a, 'paid', by); this.word(by, 0.03); this.crowd.say(this.a, 'thanks', true); this.use = null; this.set('joined') }
  tick() { if (!this.calm(this.a) || (this.t > 3 && this.a.ped.task?.id !== 'scene')) this.sys.finish(this, 'done') }
}

// people with signs walk down the middle of the street; traffic waits behind them
class March extends Scene {
  begin(at, p) {
    const g = this.game
    if (!g.roads) return false
    let c = null
    for (let k = 0; k < 10 && !c; k++) { const q = g.roads.randomLanePoint(p.x, p.z, 35, 85); if (q && !q.lane.turn && q.lane.length - q.s > 45 && q.s > 14 && !this.crowd.seen(q.x, q.y, q.z) && !g.vehicles.list.some(v => flat(v.pos, q) < 14)) c = q }
    if (!c) return false
    this.pos = { x: c.x, y: c.y, z: c.z }; this.lane = c.lane; this.s = c.s
    this.signs = []; this.rows = []
    const n = { low: 5, medium: 8, high: 10 }[g.quality.name] || 7
    // two at a time: ten people in one frame would be felt
    const join = (i) => {
      if (this.over || i >= n) return
      const row = Math.floor(i / 2), side = (i % 2 ? 1 : -1) * (0.55 + (row % 2) * 0.18), back = row * 1.5, q = g.roads.pointAt(c.lane, Math.max(0.1, this.s - back), {})
      const a = this.person(pick(['local', 'tourist', 'pensioner', 'shopper', 'dancer', 'labourer']), q.x + Math.cos(q.yaw) * side, q.z - Math.sin(q.yaw) * side, q.yaw)
      this.rows.push({ a, back, side })
      if (i % 3 !== 2) this.signs.push(a.id)
      a.sceneBrain = true
      a.brain = (m, dt) => this._walk(m, back, side, dt, i)
      if (i % 2) this.crowd.later(0.12, () => { join(i + 1); this.sys.told(this) }); else join(i + 1)
    }
    join(0)
    this.with = new Map()
    this.life = 100
    return true
  }
  _walk(a, back, side, dt, i) {
    const g = this.game, o = this._o ||= {}
    if (a.ai.fleeT > 0 || this.scared) { a.brain = null; a.sceneBrain = false; a.emote = null; return }
    const p = g.roads.pointAt(this.lane, Math.max(0.1, this.s - back), o), x = p.x + Math.cos(p.yaw) * side, z = p.z - Math.sin(p.yaw) * side, dx = x - a.pos.x, dz = z - a.pos.z, d = Math.hypot(dx, dz)
    const v = Math.min(1.9, d * 2.5)
    if (d > 0.03) { a.vel.set(dx / d * v, 0, dz / d * v); a.pos.x += a.vel.x * dt; a.pos.z += a.vel.z * dt } else a.vel.set(0, 0, 0)
    const h = g.world.ready(x, z, 6) ? g.world.ground(a.pos.x, a.pos.z, a.pos.y + 1, 2.5, _hit)?.y : p.y
    if (h !== undefined) a.pos.y += (h - a.pos.y) * Math.min(1, dt * 12)
    a.yaw += wrap(p.yaw - a.yaw) * Math.min(1, dt * 5)
    a.emote = this.signs.includes(a.id) ? 'handsup' : Math.sin(g.time * 0.7 + i) > 0.2 ? 'clap' : 'point'
  }
  tick(dt) {
    const g = this.game, l = this.rows.filter(r => r.a.alive && r.a.brain)
    if (this.t < 3) { this.s += 0.95 * dt; return }
    if (l.length < 3 || this.s > this.lane.length - 6) { this.sys.finish(this, l.length < 3 ? 'failed' : 'done'); return }
    this.s += 0.95 * dt
    Object.assign(this.pos, g.roads.pointAt(this.lane, this.s - 3, this._q ||= {}))
    if ((this.sayT = (this.sayT || 2) - dt) <= 0) { this.sayT = 3 + R() * 3; const a = pick(l).a; a.ped ||= null; this.sys.shout(a, 'protest') }
    if (g.time - g.npcs.noise.t < 0.5 && g.npcs.noise.by?.kind && Math.hypot(g.npcs.noise.x - this.pos.x, g.npcs.noise.z - this.pos.z) < 45 && g.npcs.noise.by.weapon && !g.npcs.noise.by.vehicle) this.scared = true
    for (const p of g.playerList()) {
      if (p.vehicle || !p.alive || flat(p.pos, this.pos) > 6 || this.with.get(p.id) === true) continue
      const w = (this.with.get(p.id) || 0) + dt
      if (w > 14) { this.with.set(p.id, true); this.word(p, 0.2); this.pay(p, 0, 'city.ev.march'); this.set('joined') } else this.with.set(p.id, w)
    }
  }
}

class Breakdown extends Scene {
  begin(at, p) {
    const k = this.kerb(p, 26, 85)
    if (!k) return false
    this.pos = k
    const v = this.car(pick(['pico', 'regent', 'stallion', 'palmetto']), k), s = Math.sin(k.yaw), c = Math.cos(k.yaw)
    v.signal = 3; v.hp = 420
    v.body.door('bonnet', 1)
    const x = k.x + s * (v.halfLen + 0.75), z = k.z + c * (v.halfLen + 0.75)
    this.a = this.person(pick(['office', 'tourist', 'shopper', 'pensioner']), x, z, k.yaw + Math.PI)
    this._wait()
    this.life = 120
    this.fx = null
    this.use = { k: 'city.ev.engine', hold: 3, n: this.a.id }
    return true
  }
  _wait() { const v = this.cars[0]; this.act(this.a, { yaw: v.yaw + Math.PI, acts: [['shrug', 3], ['watch', 5], ['phone', 9], ['argue', 3], ['watch', 6], ['phone', 60]] }) }
  tick(dt) { if (!this.calm(this.a)) { this.over = true; return } if ((this.sayT = (this.sayT ?? 6) - dt) <= 0) { this.sayT = 12 + R() * 8; this.crowd.say(this.a, 'stranded') } if (this.t > 100 && this.use) this._go(null) }
  _go(by) {
    const v = this.cars[0], a = this.a
    this.use = null
    v.body.door('bonnet', 0); v.hp = 1000; v.signal = 0; v.active = true; v.idle = 0
    this.game.audio?.play('door', { pos: v.pos })
    this.free(a); this.goDrive(a, v)
    this.sys.finish(this, 'done', by, 13)
  }
  used(by) { if (!this.calm(this.a)) return; this.game.city?.memory.note(this.a, 'helped', by); this.crowd.say(this.a, 'saved', true); this.pay(by, cash(25, 60), 'city.ev.thanks'); this.word(by, 0.06); this.game.events.emit('repaired', { vehicle: this.cars[0], by }); this._go(by) }
}

class Photo extends Scene {
  begin(at) {
    this.pos = at
    const h = R() * 6.28, s = Math.sin(h), c = Math.cos(h)
    this.a = this.person('tourist', at.x + c * 0.45, at.z - s * 0.45, h); this.b = this.person('tourist', at.x - c * 0.45, at.z + s * 0.45, h)
    for (const n of [this.a, this.b]) this.act(n, { yaw: h, acts: [['photo', 5], [null, 3], ['point', 3], ['photo', 5], [null, 60]] })
    this.life = 80
    this.use = { k: 'city.ev.photo', n: this.a.id }
    return true
  }
  tick() {
    if (!this.calm(this.a) || !this.calm(this.b)) { this.over = true; return }
    const [p, d] = this.who()
    if (p && d < 7 && !this.asked && !p.vehicle) { this.asked = true; this.sys.shout(this.a, 'askphoto'); this.a.gaze = p; this.a.ped.gazeT = this.game.time + 4; for (const n of [this.a, this.b]) this.act(n, { yaw: Math.atan2(p.pos.x - n.pos.x, p.pos.z - n.pos.z), acts: [['wave', 3], [null, 40]] }) }
  }
  used(by) {
    this.use = null
    const y = Math.atan2(by.pos.x - this.pos.x, by.pos.z - this.pos.z)
    for (const n of [this.a, this.b]) this.act(n, { yaw: y, acts: [[n === this.a ? 'wave' : 'point', 3.2], ['clap', 2], [null, 2]] })
    this.crowd.later(2.2, () => { this.sys.flash(this.pos); if (this.a.alive) this.crowd.say(this.a, 'camera', true); this.pay(by, cash(5, 15), 'city.ev.thanks'); for (const n of [this.a, this.b]) this.game.city?.memory.note(n, 'thanked', by); this.word(by, 0.04) })
    this.sys.finish(this, 'done', by, 7)
  }
}
const _hit = {}

// place: what kind of spot is looked for first. day: [from, to]. w: weight. zones: more likely there
export const KINDS = {
  mugging: { C: Mugging, place: 'walk', w: 1.4 },
  fight: { C: Brawl, place: 'walk', w: 1.1 },
  crash: { C: Crash, place: 'any', w: 1.2 },
  chase: { C: Chase, place: 'walk', w: 1.5 },
  deal: { C: Deal, place: 'walk', w: 1.1, day: [15, 5] },
  race: { C: Race, place: 'any', w: 1.1, day: [17, 7] },
  fire: { C: Fire, place: 'any', w: 0.7 },
  ambulance: { C: Collapse, place: 'walk', w: 0.9 },
  driveby: { C: DriveBy, place: 'any', w: 1 },
  busker: { C: Busker, place: 'wide', w: 1.1, day: [10, 24] },
  protest: { C: March, place: 'any', w: 0.7, day: [9, 20] },
  breakdown: { C: Breakdown, place: 'any', w: 1.3 },
  photo: { C: Photo, place: 'wide', w: 1.3, day: [8, 21] },
}
