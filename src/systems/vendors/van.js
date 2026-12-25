// The ice cream van: a pickup with a cone on its back that drives a round past the players, stops, plays its tune and
// serves until nobody comes any more. It is an ordinary car of the traffic system (lights, queues, right of way) with
// a way laid out for it. The host drives; every machine draws the body on the car it is told about.
import { Mesh } from 'three'
import { Build } from '../streetlife/build.js'
import { drop, start } from '../peds/tasks.js'
import { Agent } from '../traffic/Agent.js'
import { flee, getOut } from '../traffic/drivers.js'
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
    if (!who || who.pos.y > 500 || !g.roads || !g.carsReady || !T?.agents) return false
    // the first stop, and a place out of sight on the road that leads to it
    const picks = this._kerbs(who.pos).slice(-5)
    let from = null, w = null
    while (!from && (w = picks.pop())) for (const far of [70, 110, 150, 190, 230]) if ((from = this._before(w, far, who))) break
    if (!from) return false
    const p = g.roads.pointAt(from.lane, from.s, {}), v = this.v = g.vehicles.spawn('hauler', p.x, p.y, p.z, p.yaw, { color: 0xfdf3dc })
    g.net?.sendVehicleSpawn(v)
    const a = this.driver = g.npcs.spawn('ped', p.x, p.y, p.z, { lookKind: 'vendor', seed: 777, group: 'icecream' })
    a.ped = null
    v.enter(a, 0); a.driver = true
    a.brain = (n) => { if (n.vehicle) { n.pos.copy(n.vehicle.pos); n.vel.copy(n.vehicle.vel); n.yaw = n.vehicle.yaw } else { n.brain = null; n.ped = null; n.driver = false; n.group = null } }
    const t = this.a = new Agent(T, v, from.lane, from.s)
    T.agents.push(t)
    t.speed = 5; t.path = [...from.path]; t.plan(); t.fixed = true; t.fleet = true
    this.id = v.id; this.stops = 0; this.lifeT = 360; this.hp = v.hp
    this._to(w)
    this.sys.changed = true
    return true
  }
  _to(w) { this.spot = w; this.heldT = 0; this.phase = 'drive'; this.a.halt = { lane: w.lane.id, s: w.s }; this.a.offT = 0 }
  // `far` metres back along the lanes, if a car can appear there: { lane, s, path }
  _before(w, far, who) {
    const g = this.game, L = g.roads, T = g.traffic, path = []
    let l = w.lane, s = w.s - far
    for (let i = 0; s < 0 && i < 9; i++) { const n = l.prev.map(id => L.lanes[id]).filter(o => !o.dead && o.turn !== 'U'); if (!n.length) return null; path.unshift(l.id); l = one(n); s += l.length }
    if (s < 0 || l.turn) return null
    const p = L.pointAt(l, s, {})
    if (Math.abs(p.y - who.pos.y) > 12 || g.playerList().some(o => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 60) || !T.laneFree(l, s, 18, 18) || T.seen(p.x, p.y + 1.4, p.z) || T.closures.shut(l.id, s - 10, s + 20)) return null
    return { lane: l, s, path }
  }
  // stops round a place, the best one last
  _kerbs(p) {
    const L = this.game.roads, l = []
    for (let i = 0; i < 32; i++) {
      const q = L.randomLanePoint(p.x, p.z, 12, 85, R, 5), w = q && this._kerb(q)
      if (w) { w.cost = Math.hypot(q.x - p.x, q.z - p.z) * 1.5 - w.out * 20; l.push(w) }
    }
    return l.sort((a, b) => b.cost - a.cost)
  }
  // room at the kerb for this stretch of lane: { x, z, yaw, out: metres out of the lane, lane, s }
  _kerb(q) {
    const g = this.game, L = g.roads, grid = g.npcs.crowd.grid, l = q.lane
    if (l.turn || l.right >= 0 || q.s < 32 || l.length - q.s < 14) return null
    let k = 9
    for (const e of [-9, -4, 0, 4]) {
      const o = L.pointAt(l, q.s + e, {}), c = Math.cos(o.yaw), s = Math.sin(o.yaw)
      if (Math.abs(Math.atan2(Math.sin(o.yaw - q.yaw), Math.cos(o.yaw - q.yaw))) > 0.06) return null
      // the kerb is on the right of the lane, which is -X when looking along +Z
      let w = 1.2
      while (w < 6.5) { const n = grid.at(o.x - c * w, o.z + s * w); if (n && !grid.isRoad(n)) break; w += 0.25 }
      if (w >= 6.5) return null
      k = Math.min(k, w)
    }
    const out = Math.min(3.6, k - 1.25), s = Math.sin(q.yaw), c = Math.cos(q.yaw), x = q.x - c * out, z = q.z + s * out
    // with one lane each way the others must be able to pass while there is oncoming traffic
    if (out < (l.left >= 0 ? 0.9 : 2.3) || g.traffic.closures.shut(l.id, q.s - 20, q.s + 10)) return null
    for (const v of g.vehicles.list) {
      if (v === this.v || Math.abs(v.speed) >= 1) continue
      const f = (v.pos.x - x) * s + (v.pos.z - z) * c, r = (v.pos.x - x) * c - (v.pos.z - z) * s
      if (f > -12 && f < 8 && Math.abs(r) < 2.1) return null
    }
    return { x, z, yaw: q.yaw, out, lane: l, s: q.s }
  }
  // one walk down the lanes ahead a frame, looking for the next stop
  _look() {
    const L = this.game.roads, t = this.a, path = []
    let l = t.lane, run = -t.s
    for (let k = 0; k < 10 && run < 480; k++) {
      if (!l.turn && l.right < 0) for (let s = Math.max(32, 60 - run) + R() * 12; s < l.length - 14; s += 14) {
        const q = L.pointAt(l, s, {}), d = this.game.npcs.crowd.nearest(q.x, q.z)
        if (d < 12 || d > 120) continue
        q.lane = l; q.s = s
        const w = this._kerb(q)
        if (w) { w.cost = d * 1.5 - w.out * 20 + (run + s) * 0.3; w.path = [...path]; if (!this.best || w.cost < this.best.cost) this.best = w }
      }
      run += l.length
      const n = l.next.map(id => L.lanes[id]).filter(o => !o.dead && o.turn !== 'U')
      if (!n.length) break
      l = one(n); path.push(l.id)
    }
  }
  _next() { this.phase = 'plan'; this.looks = 8; this.best = null; this.spot = null; this.a.halt = null; this.a.offT = 0 }
  _bye() { const t = this.a; this.phase = 'leave'; t.halt = null; t.offT = 0; t.fixed = false }

  _clearLane() { if (this.a) this.a.standing = false; if (this.shutLane) { this.shutLane = false; this.game.traffic?.closures?.remove('icecream') } }
  _halt() {
    const g = this.game, v = this.v, s = Math.sin(v.yaw), k = Math.cos(v.yaw)
    // customers stand on the kerb side of the hatch
    const x = v.pos.x - s * 1.4 - k * 1.05, z = v.pos.z - k * 1.4 + s * 1.05, yaw = Math.atan2(-k, s)
    this.at = { x: v.pos.x, z: v.pos.z }
    this.st = { id: 'van', kind: 'ice', x, y: v.pos.y - 0.1, z, yaw, vendor: this.driver, manned: true, line: this.line, cart: null }
    this.a.standing = true
    // where the road is too narrow to pass, traffic moves over as it does for road works; on a road with one lane each
    // way it goes round by itself
    const C = g.traffic?.closures, l = this.spot.lane, at = this.a.s
    if (C && this.a.off < 2.6 && l.left >= 0 && !C.shut(l.id, at - 20, at + 10)) this.shutLane = !!C.add({ id: 'icecream', lane: l.id, s0: at - 5, s1: at + 4 })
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
        const near = c.walkers.filter(n => { const q = n.ped; return q && !n.stand && !n.gang && !n.scene && !n.brain && !q.lead && !q.mates && q.mode === 'calm' && q.task?.id === 'stroll' && !q.crossing && !(q.boughtT > g.time) && Math.hypot(n.pos.x - this.st.x, n.pos.z - this.st.z) < 38 && this.sys.handy(n, this.st.x, this.st.z) }), n = near.length ? one(near) : null, p = n && this._place(l.length), path = p && c.path(n, n.ped, p.x, p.z, 900)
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
    const a = this.driver, t = this.a, d = g.npcs.crowd.nearest(v.pos.x, v.pos.z), seen = () => g.traffic.seen(v.pos.x, v.pos.y + 1, v.pos.z)
    if (!g.vehicles.byId.has(v.id) || !a.alive || a.vehicle !== v || v.wrecked || v.sunk) { this._end(false); return }
    if (v.ai !== t) { this._end(!v.driver?.isPlayer && !seen()); return }
    this.lifeT -= dt
    // shots, a hard knock, somebody lying in front of the hatch: off it goes
    const serving = this.phase === 'serve', n = g.npcs.noise, hit = this.hp - v.hp, away = serving && Math.hypot(v.pos.x - this.at.x, v.pos.z - this.at.z) > 1.2
    const scared = t.state === 'panic' || hit > 150 || away || (serving && g.npcs.crowd.incidents.some(i => (i.kind === 'body' || i.kind === 'fire') && Math.hypot(i.x - v.pos.x, i.z - v.pos.z) < 26)) || (n.t > g.time - 1 && n.by && !n.by.vehicle && n.by.weapon && Math.hypot(n.x - v.pos.x, n.z - v.pos.z) < 40)
    this.hp = v.hp
    if (scared && this.phase !== 'leave') { this._scatter(); this._clearLane(); this._bye(); if (t.state === 'drive') t.panic(null); this.sys.changed = true; return }
    if (serving) {
      this.stayT -= dt
      this._serve(dt)
      if (this.stayT < 0 && !this.line.length || this.stayT < -14) { this._scatter(); this._clearLane(); this.sys.changed = true; if (this.stops >= 3 || this.lifeT < 40) this._bye(); else this._next() }
      return
    }
    if (this.phase === 'plan') {
      if (this.looks > 0) { this.looks--; this._look() } else if (this.best) { t.path = [...this.best.path]; t.plan(); this._to(this.best) } else if (this.lifeT < 40) this._bye(); else { this.looks = 1; this.best = null }
    } else if (this.phase === 'drive') {
      const w = this.spot, here = t.lane === w.lane, left = w.s - t.s
      if (here ? left < -3 : !t.path.includes(w.lane.id)) this._next()
      else if (here && t.state === 'drive') {
        if (left < 24 && !t.pass) t.offT = w.out
        // somebody stands in the way for good: serve from here when it is out of the lane, or try another place
        this.heldT = left < 28 && Math.abs(t.speed) < 0.3 ? this.heldT + dt : 0
        if (Math.abs(t.speed) < 0.25 && (left < 1.8 || (this.heldT > 5 && t.off > w.out * 0.85))) this._halt()
        else if (this.heldT > 7) this._next()
      }
      if (this.lifeT < 0) this._bye()
    }
    if (d > 330 || ((this.phase === 'leave' || this.lifeT < 0) && d > 90 && !seen())) this._end(true)
  }
  _end(remove) {
    const g = this.game, v = this.v, a = this.driver
    this._clearLane()
    this._scatter()
    const t = this.a
    this.v = this.a = this.driver = this.st = this.spot = null; this.phase = 'none'; this.id = null; this.sys.changed = true
    this.waitT = this.stops ? 120 + R() * 160 : 20
    if (!v) return
    if (t) { t.fixed = t.fleet = false; t.halt = null }
    if (!remove) {
      if (!a) return
      a.group = null
      // still at the wheel of a car that goes nowhere: out and away
      if (a.alive && a.vehicle === v && !v.sunk) { getOut(g, v, a); a.driver = false; flee(a, v.pos, 10) }
      return
    }
    if (v.ai === t) g.traffic.drop(t)
    if (a && g.npcs.byId.has(a.id)) { if (a.vehicle) v.removeOccupant?.(a); g.npcs.remove(a) }
    if (g.vehicles.byId.has(v.id)) { g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
  }
  stats() { return this.v ? { phase: this.phase, stops: this.stops, d: Math.round(this.v.pos.distanceTo(this.game.player.pos)), sp: +this.v.speed.toFixed(1), line: this.line.length } : +this.waitT.toFixed(0) }
}
