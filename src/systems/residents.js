// The people of the city while nobody looks at them: a few hundred records with a home, a job and a plan for the day.
// Near a player a record takes the place of an ordinary newcomer in the crowd; far away the person is a record again.
// Host only. game.residents: list, of(actor), person(id), who(actor) -> name, inside(door) -> records, stats()
import { Vector3 } from 'three'
import { G, districtAt } from './peds/grid.js'
import { floorAt } from './peds/move.js'
import { DAILY, SHOP } from './routines/places.js'
import { ARCHETYPES, dress } from './peds/archetypes.js'
import { haunts, looks, planned, roll } from './residents/roll.js'

const R = Math.random, WALK = 1.3, RIDE = 9, STEP = 3, REACH = 105, NEW = 72
const GROUND = 1 << G.pave | 1 << G.other
const _v = new Vector3()

export default class Residents {
  static id = 'residents'
  static order = 47.5

  constructor(game) { this.game = game; game.residents = this; this.list = []; this.on = false; this.ms = 0; this.count = { shown: 0, gone: 0, inside: 0 } }

  start() {
    const g = this.game
    this.on = true
    this.i = 0; this.close = new Set(); this.leaving = []; this.guests = new Map(); this.roomT = 1; this.done = new WeakSet(); this.lost = null; this.hour = g.sky.hour
    this.list = []
    g.city?.share('residents', { pack: () => this._pack(), unpack: (d) => { this.lost = d; this._apply() }, reset: () => { this.lost = null } })
    this.offs = [g.events.on('npcKilled', ({ npc }) => { const r = npc?.res; if (r && g.isHost) this._died(r) })]
  }
  stop() { this.on = false; for (const f of this.offs || []) f(); this.offs = null; for (const r of this.list) r.actor = null; this.close?.clear() }

  get doors() { return this.game.routines?.doors || [] }
  get players() { return this.game.npcs.crowd?.players || this.game.playerList() }
  _build() {
    const g = this.game
    // on a slow machine the walk grid has no cells yet; tried again later
    if (!this.doors.length || (g.npcs.crowd?.grid && !g.npcs.crowd.grid.c)) return
    this.list = roll(this.doors, (x, z) => districtAt(g.nav, x, z))
    this.index = new Map(this.doors.map((d, i) => [d, i]))
    if (g.npcs.crowd?.grid) haunts(this.list, this.doors, g.npcs.crowd.grid, GROUND, (x, z) => districtAt(g.nav, x, z))
    for (const r of this.list) this._place(r)
    this._apply()
  }

  // ---- for other systems ----
  of(a) { return a?.res || null }
  person(id) { return this.list[id] || null }
  who(a) { return a?.res?.name || null }
  inside(door) { const i = this.index?.get(door) ?? -1; return i < 0 ? [] : this.list.filter(r => !r.dead && !r.actor && r.at === i) }

  // ---- where they are without anybody watching ----
  _goal(r) { return planned(r, this.game.sky.hour) }
  _spot(r) { return { x: r.hx, z: r.hz } }
  _place(r) { const d = this._goal(r); r.to = d; if (d >= 0) r.at = d; else { const s = this._spot(r); r.at = -1; this._out(r, s.x, s.z, true) } }
  // from here to wherever the plan says; arrived already when `there`
  _out(r, x, z, there = false) {
    const now = this.game.time, d = r.to, e = d >= 0 ? this.doors[d] : this._spot(r), l = there ? 0 : Math.hypot(e.x - x, e.z - z), ride = l > 260
    r.at = -1; r.x = x; r.z = z; r.gx = e.x; r.gz = e.z; r.t0 = now; r.ride = ride; r.t1 = now + (ride ? 40 + l / RIDE : l / WALK)
  }
  // null while they are in a car or a bus
  _pos(r) {
    const now = this.game.time, left = r.t1 - now
    if (left <= 0) { _v.set(r.gx, 0, r.gz); return _v }
    if (r.ride) { if (left > 38) return null; const l = Math.hypot(r.x - r.gx, r.z - r.gz) || 1, k = left * WALK / l; return _v.set(r.gx + (r.x - r.gx) * k, 0, r.gz + (r.z - r.gz) * k) }
    const k = (now - r.t0) / (r.t1 - r.t0)
    return _v.set(r.x + (r.gx - r.x) * k, 0, r.z + (r.gz - r.z) * k)
  }
  _near(x, z) { let b = 1e9; for (const p of this.players) { if (p.pos.y > 500) continue; const d = Math.hypot(p.pos.x - x, p.pos.z - z); if (d < b) b = d } return b }

  _tick(r) {
    if (r.dead) { if ((this.game.city?.memory.clock ?? 0) - r.dead > NEW) { r.dead = 0; r.gen++; looks(r); this._place(r) } return }
    if (r.actor) return
    const goal = this._goal(r)
    if (r.at >= 0) {
      if (goal === r.at) { r.wait = 0; return }
      const d = this.doors[r.at], n = this._near(d.x, d.z)
      // somebody might see the door: they step out as a person
      if (n < 88 && (r.wait = (r.wait || this.game.time)) > this.game.time - 14) { if (!this.leaving.includes(r)) this.leaving.push(r); return }
      const i = this.leaving.indexOf(r)
      if (i >= 0) this.leaving.splice(i, 1)
      r.wait = 0; r.to = goal
      this._out(r, d.x, d.z)
      return
    }
    if (goal !== r.to) { const p = this._pos(r) || r, x = p.x, z = p.z; r.to = goal; this._out(r, x, z) }
    // out and about: anywhere round their haunt, unless they were seen a moment ago
    if (r.to < 0 && r.t1 <= this.game.time && this.game.time > (r.fixT || 0)) { this.close.delete(r); return }
    if (r.t1 <= this.game.time && r.to >= 0) { r.at = r.to; this.close.delete(r); return }
    const p = this._pos(r)
    if (p && this._near(p.x, p.z) < REACH) this.close.add(r); else this.close.delete(r)
  }

  // ---- from record to person ----
  // called by the crowd when there is room for one more; null when no resident is due here
  appear(open, full = false) {
    const g = this.game, c = g.npcs.crowd
    if (!this.on || !this.list.length || !g.isHost) return null
    while (this.leaving.length) {
      const r = this.leaving.shift(), d = this.doors[r.at]
      if (!d || r.dead || r.actor || this._goal(r) === r.at) continue
      const a = g.routines.emerge(d, r.kind, false, r)
      if (!a) continue
      r.to = this._goal(r); r.at = -1; r.wait = 0
      return this._bind(r, a)
    }
    let k = 0
    const fits = (x, y, z, n) => n > (open ? 8 : 20) && y > 0.15 && y < 60 && (open || !c.seen(x, y, z)) && !c.walkers.some(a => (a.pos.x - x) ** 2 + (a.pos.z - z) ** 2 < 4)
    for (const r of this.close) {
      if (r.actor || r.dead || r.at >= 0) { this.close.delete(r); continue }
      if (++k > 5) break
      const p = this._pos(r)
      if (!p) continue
      const j = c.grid.nearest(p.x, p.z, GROUND, 8)
      if (j < 0) continue
      const x = c.grid.cx(j), z = c.grid.cz(j), y = c.grid.height(j), n = this._near(x, z)
      if (!fits(x, y, z, n)) continue
      const f = floorAt(g, x, z, y)
      if (f === null) continue
      const a = c._person(r.kind, x, f, z, r.seed, r)
      a.ped.heading = a.yaw = Math.atan2(r.gx - x, r.gz - z)
      return this._bind(r, a)
    }
    return full ? null : this._roamer(open, fits)
  }
  // one of those who are out for a walk in this part of town
  _roamer(open, fits) {
    const g = this.game, c = g.npcs.crowd, now = g.time, who = this.players[Math.floor(R() * this.players.length)]
    if (!who || (c.rain > 0.3 && R() < c.rain)) return null
    const f = who.pos, i = c.grid.pick(f.x, f.z, open ? 9 : 22, 75, GROUND, 14)
    if (i < 0) return null
    const x = c.grid.cx(i), z = c.grid.cz(i), y = c.grid.height(i)
    if (!fits(x, y, z, this._near(x, z))) return null
    let r = null, n = 0
    for (const q of this.list) if (q.at < 0 && q.to < 0 && !q.actor && !q.dead && now > (q.fixT || 0) && q.t1 <= now && (q.hx - f.x) ** 2 + (q.hz - f.z) ** 2 < 176400 && R() * ++n < 1) r = q
    const l = r ? floorAt(g, x, z, y) : null
    if (l === null) return null
    const a = c._person(r.kind, x, l, z, r.seed, r)
    a.ped.heading = a.yaw = R() * 6.28
    return this._bind(r, a)
  }
  _bind(r, a) { r.actor = a; this.close.delete(r); this.count.shown++; return a }

  // where a resident on the street is going now
  errand(a, p) {
    const g = this.game, r = a.res, goal = r.to = this._goal(r)
    if (goal < 0) { const s = this._spot(r); if (Math.hypot(s.x - a.pos.x, s.z - a.pos.z) > 70) p.heading = Math.atan2(s.x - a.pos.x, s.z - a.pos.z); return null }
    const d = this.doors[goal]
    if (Math.hypot(d.x - a.pos.x, d.z - a.pos.z) < 130 && g.time > (p.errT || 0)) { p.errT = g.time + 9; const e = g.routines._to(a, p, d); if (e) return e }
    p.heading = Math.atan2(d.x - a.pos.x, d.z - a.pos.z)
    return null
  }

  // ---- and back ----
  // through a door: residents stay inside until their plan says otherwise, others for a minute or two
  entered(a, d) {
    const r = a.res, i = this.index?.get(d) ?? -1
    if (r) { r.inT = this.game.time; r.at = i >= 0 ? i : r.home; r.to = r.at; r.actor = null; a.res = null; this.count.inside++; return }
    if (!d.place) return
    const l = this.guests.get(d) || []
    l.push({ kind: a.lookKind, seed: a.seed, t: this.game.time + 60 + R() * 120 })
    if (l.length > 4) l.shift()
    this.guests.set(d, l)
  }
  // whoever went in some time ago comes out again
  visitor(d) { const l = this.guests.get(d), i = l ? l.findIndex(q => q.t < this.game.time) : -1; return i < 0 ? null : l.splice(i, 1)[0] }
  // an actor is taken away
  left(a) {
    const r = a.res
    if (!r || r.actor !== a) return
    r.actor = null; a.res = null
    if (r.dead || a.inn) return
    r.to = this._goal(r); r.fixT = this.game.time + 150
    this._out(r, a.pos.x, a.pos.z)
  }
  _died(r) { r.dead = Math.max(0.01, this.game.city?.memory.clock ?? 0.01); r.at = -1; this.close.delete(r); this.count.gone++ }

  // ---- inside a room that has just been opened ----
  _rooms() {
    const g = this.game, I = g.interiors
    if (!I?.rooms?.size) return
    for (const room of I.rooms.values()) {
      const P = room.people
      if (!P?.list || this.done.has(P)) continue
      this.done.add(P)
      const d = this.doors.find(q => q.place === room.place)
      if (!d) continue
      const l = [...(this.guests.get(d) || []).map(q => ({ kind: q.kind, seed: q.seed })), ...this.inside(d).sort((a, b) => (b.inT || 0) - (a.inT || 0))].slice(0, 4)
      l.forEach((q, i) => g.npcs.crowd?.later(0.3 + i * 0.25, () => { try { this._seat(room, P, q, i) } catch (e) { if (!this.failed) { this.failed = true; console.warn('[residents]', e) } } }))
    }
  }
  _seat(room, P, q, i) {
    const g = this.game
    if (room.people !== P || !g.interiors.rooms.has(room.place.id) || P.list.length > 18 || (q.name && (q.actor || q.dead))) return
    const id = `in:${room.place.id}:${900 + i}`
    if (g.npcs.byId.has(id)) return
    const T = room.place.type, d = { role: 'patron', at: [0, 0, 1.4], yaw: 0, does: SHOP.includes(T) || DAILY.includes(T) ? 'browse' : 'wander' }
    const s = { d, i, stay: 0, mode: d.does, t: 0, wait: R() * 3, path: null, at: 0, seat: null, speed: 1.05 + R() * 0.3, said: -99, phase: R() * 6, y: 0, home: null, out: false, yaw: 0 }
    const spot = P._spot(s)
    if (!spot) return
    room.out([spot.at[0], spot.at[1], spot.at[2]], _v)
    const a = g.npcs.spawn('ped', _v.x, _v.y, _v.z, { id, lookKind: q.kind, seed: q.seed, look: ARCHETYPES[q.kind] ? dress(q.kind, q.seed) : undefined, yaw: room.dir(spot.yaw || 0), group: 'inside' })
    a.weapon = null; a._inn = a._dressed = true; a.crowd = false; a.inn = s
    s.home = [spot.at[0], spot.at[2]]; s.floor = _v.y
    a.brain = (n, dt) => { try { P._think(n, n.inn, dt) } catch { n.vel.set(0, 0, 0) } }
    a.vis.snap()
    P.list.push(a)
    if (q.name) { a.res = q; q.actor = a }
  }

  // ---- saving: who is gone for good ----
  _pack() { return { d: this.list.filter(r => r.dead || r.gen).map(r => [r.id, r.gen, +r.dead.toFixed(1)]) } }
  _apply() {
    if (!Array.isArray(this.lost?.d) || !this.list.length) return
    for (const [id, gen, dead] of this.lost.d.slice(0, this.list.length)) {
      const r = this.list[id]
      if (!r || !Number.isFinite(gen) || !Number.isFinite(dead)) continue
      r.gen = Math.min(99, Math.max(0, gen | 0)); r.dead = Math.max(0, dead); looks(r)
      if (r.actor && r.dead) { const a = r.actor; r.actor = null; a.res = null }
    }
    this.lost = null
  }

  update(dt) {
    const g = this.game
    if (!this.on || !g.isHost || !g.player || !g.routines?.on) return
    const t0 = performance.now()
    if (!this.list.length) { if (g.room('residents', 30)) this._build(); return }
    // slept, or loaded a save: everybody is where the new hour wants them
    const h = g.sky.hour, jump = Math.abs(((h - this.hour + 36) % 24) - 12)
    this.hour = h
    if (jump > 0.25) for (const r of this.list) if (!r.dead && !r.actor) { this.close.delete(r); this._place(r) }
    if (g.room('residents', 5)) for (let k = 0; k < STEP; k++) { this.i = (this.i + 1) % this.list.length; this._tick(this.list[this.i]) }
    if ((this.roomT -= dt) <= 0) { this.roomT = 0.5; this._rooms() }
    this.ms += (performance.now() - t0 - this.ms) * 0.02
  }

  stats() { const o = { n: this.list.length, actors: 0, out: 0, riding: 0, inside: 0, dead: 0, close: this.close.size, leaving: this.leaving.length, ...this.count, ms: +this.ms.toFixed(4) }; for (const r of this.list) if (r.dead) o.dead++; else if (r.actor) o.actors++; else if (r.at >= 0) o.inside++; else if (r.ride) o.riding++; else o.out++; return o }
}
