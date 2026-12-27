// One mission while it is being played. Host only: guests see what `view` sends them. A mission is a list of stages; the
// kinds of stage are in stages.js. Checkpoints are the stages with `cp`; after a failure the mission goes on from there.
import * as THREE from 'three'
import { getOut, seat } from '../traffic/drivers.js'
import { RoadDriver } from '../police/driver.js'
import { allVehiclesReady } from '../../vehicles/CarModels.js'
import { STAGES } from './stages.js'
import { around, resolve } from './places.js'
import { CAST } from './cast.js'
import { put } from './people.js'
import { spotOn } from './cinema.js'

const _v = new THREE.Vector3()
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

export class Run {
  constructor(story, m) {
    this.story = story; this.game = story.game; this.m = m
    this.i = -1; this.stage = null; this.state = 'load'
    this.cars = new Map(); this.who = new Map(); this.foes = []; this.mates = []; this.drivers = []
    this.seen = new Set(); this.vars = {}
    this.cp = null; this.fails = 0; this.t0 = this.game.time
    this.group = 'story:' + m.id
    this.token = 0
    this.wipe()
  }
  wipe() { this.at = null; this.note = null; this.list = null; this.uses = []; this.props = []; this.blips = null; this.left = null; this.far = undefined; this.lost = 0 }

  get crew() { return this.story.crew() }
  get kit() { return this.story.kit }
  place(p, r) { return resolve(this.game, this.kit, p, r) }
  wait(s) { return this.story.wait(s) }

  // ---- going from stage to stage --------------------------------------------------------------------------------------
  async enter(i, retry = false) {
    const m = this.m, token = ++this.token, g = this.game
    this.state = 'load'; this.wipe(); this.i = i; this.t = 0
    if (i >= m.stages.length) { this.state = 'done'; this.story.passed(this); return }
    const s = this.stage = m.stages[i], K = STAGES[s.k]
    if (!K) throw new Error('no stage kind ' + s.k)
    if (s.cut && !this.seen.has(i)) { this.seen.add(i); await this.cut(s.cut); if (token !== this.token) return }
    if (s.wanted) for (const p of this.crew) if (g.wanted.stars(p.id) < s.wanted) g.wanted.set(p, s.wanted)
    for (const k of s.bring || []) await this.car(k, retry)
    if (retry) for (const k of s.near || []) await this.car(k, true)
    for (const k of s.with || []) this.person(k, retry && s.bring?.[0])
    if (token !== this.token) return
    if (s.gun) this.story.tellAll({ k: 'gun', g: s.gun })
    if (s.limit) this.left = s.limit
    await K.begin?.(this, s)
    if (token !== this.token) return
    if ((s.cp || i === 0) && this.cp?.i !== i) await this.checkpoint(i, s)
    if (token !== this.token) return
    if (s.lines && !retry) this.story.tellAll({ k: 'say', l: s.lines })
    await s.enter?.(this)
    if (token !== this.token) return
    this.state = 'play'
    if (i || retry) this.story.tellAll({ k: 'snd', n: retry ? 'missionStart' : 'objective' })
    this.story.sendView(true)
  }

  async checkpoint(i, s) {
    const p = this.game.player, c = typeof s.cp === 'object' ? await this.place(s.cp) : null
    let at = c || { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw }
    if (!c && p.pos.y > 500) { const q = this.game.interiors.placeAt(p.pos); if (q) at = this.game.interiors.outside(q) }
    if (!c && p.vehicle && (p.vehicle.kind === 'heli' || p.vehicle.kind === 'plane' || p.vehicle.kind === 'boat')) at = this.cp?.at || at
    this.cp = { i, at }
    this.story.tellAll({ k: 'cp', i, q: i ? 1 : 0 })
    this.story.progress()
  }

  next() { if (this.state !== 'play') return; this.state = 'load'; STAGES[this.stage.k].end?.(this, this.stage); this.stage.leave?.(this); this.enter(this.i + 1).catch((e) => this.story.broke(e)) }

  fail(why, vars) {
    if (this.state !== 'play') return
    this.state = 'failed'; this.token++; this.fails++
    this.story.failed(this, why, vars)
  }

  async retry(whole = false) {
    const g = this.game, S = this.story
    if (whole || !this.cp) this.cp = { ...(this.cp0 || this.cp), i: 0 }
    this.cp0 ||= this.cp.i === 0 ? this.cp : null
    const { i, at } = this.cp, token = ++this.token
    this.state = 'load'; this.wipe()
    S.tellAll({ k: 'back', p: [at.x, at.y, at.z, at.yaw || 0], i })
    await this.wait(0.7)
    if (token !== this.token) return
    this.clear()
    for (const p of this.crew) g.wanted.clear(p, 'dead')
    for (let k = 0; k < 80 && !g.world.ready(at.x, at.z, 40); k++) await this.wait(0.15)
    if (token !== this.token) return
    await this.enter(i, true)
  }

  // ---- people and things ---------------------------------------------------------------------------------------------
  // the car `key` of the mission; made again when it is gone. After a retry it stands near the checkpoint
  async car(key, retry = false) {
    const g = this.game, old = this.cars.get(key), d = this.m.cars[key]
    if (old && g.vehicles.byId.has(old.id) && !old.wrecked && !old.sunk) return old
    if (old) this._drop(old)
    await allVehiclesReady()
    const free = d.kind === 'boat' || d.kind === 'heli', c = this.cp?.at
    const p = retry && c && !free && c.y < 500 && (this.cp.i > 0 || !d.at) ? await this.place({ kerb: [c.x, c.z] }) : await this.place(d.at)
    return this.spawnCar(key, d, p)
  }
  spawnCar(key, d, p) {
    const g = this.game
    for (const v of [...g.vehicles.list]) if (!v.mission && !v.occupants.some((o) => o?.isPlayer) && flat(v.pos, p) < 5.5 && Math.abs(v.pos.y - p.y) < 6) { if (v.ai && g.traffic?.agents?.includes(v.ai)) { g.traffic.remove(v.ai); continue } if (v.bay) v.bay.car = null; g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
    const v = g.vehicles.spawn(d.id, p.x, p.y + (d.kind === 'boat' ? 0 : 0.1), p.z, p.yaw || 0, { mission: true, ...(d.color !== undefined ? { color: d.color } : {}) })
    v.locked = false; v.hotwire = false; v.fuel = 1; v.story = key
    if (d.kind === 'boat') { v.pos.y = -v.def.waterline; v.settled = true }
    if (d.hp) v.hp = d.hp
    g.net?.sendVehicleSpawn(v)
    this.cars.set(key, v)
    return v
  }
  _drop(v) { const g = this.game; if (!g.vehicles.byId.has(v.id)) return; if (v.ai?.free) v.ai.free(); for (const o of [...v.occupants]) if (o) { if (o.isPlayer) return; v.removeOccupant(o); g.npcs.remove(o) } g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }

  // somebody of the cast; riding in the car `inCar` when they come back after a retry
  person(key, inCar = null, at = null) {
    let p = this.who.get(key)
    if (!p?.alive) {
      const c = at || (inCar && this.cars.get(inCar)?.pos) || this.cp?.at || this.game.player.pos, q = at || around(this.game, c, 1.5, 6) || c
      p = this.story.hire(CAST[key] ? 'cast:' + key : 'tourist', q, { hp: 260, yaw: q.yaw, floor: !q.fixed })
      this.who.set(key, p)
    }
    p.key = key
    if (inCar) { const v = this.cars.get(inCar), s = v?.freeSeat() ?? -1; if (!p.aboard && s >= 0) put(p, v, s || 1); p.keep = true } else if (!p.aboard && p.mode === 'stay') { p.mode = 'follow'; p.lead = this.game.player; p.keep = true }
    return p
  }

  // enemies. look: a gang, 'guard', 'cop'; they are never on a gang's books, so reputations stay out of it
  foe(at, weapon, { look = 'sharks', hp = 100, acc = 0.85, aggressive = false, leash = 22, sight = 48, name = '', group = '', team = 2, seed = Math.floor(Math.random() * 7), yaw, kind = 'enemy' } = {}) {
    const g = this.game, n = g.npcs.spawn(kind, at.x, at.y, at.z, { weapon, lookKind: look, seed, group: this.group + group, leash, hp, acc: acc * (1 - Math.min(0.35, this.fails * 0.12)), sight, team, name, aggressive, yaw })
    n.gang = null
    if (weapon === 'fist') n.weapon = null
    if (aggressive) { n.ai.state = 'combat'; n.ai.seen = g.time }
    ;(team === 1 ? this.mates : this.foes).push(n)
    return n
  }
  alive(l = this.foes) { let n = 0; for (const a of l) if (a.alive && this.game.npcs.byId.has(a.id)) n++; return n }

  // friends who fight along
  mate(at, weapon = 'smg', look = 'dockers') { return this.foe(at, weapon, { look, team: 1, hp: 180, leash: 400, sight: 70, acc: 0.6 }) }

  // a car with a crew that drives by itself
  drive(v, look, n = 1, top = 24) {
    const g = this.game, crew = []
    for (let s = 0; s < Math.min(n, v.def.seats.length); s++) {
      const a = g.npcs.spawn('ped', v.pos.x, v.pos.y, v.pos.z, { lookKind: s === 0 && look.driver ? look.driver : look.crew || look, seed: s === 0 && look.driver ? 0 : s + 1, group: this.group, yaw: v.yaw, hp: 120 })
      a.gang = null
      if (s === 0) { a.driver = true; seat(a, v) } else { v.enter(a, s); a.pos.copy(v.pos); a.brain = (q) => { const c = q.vehicle; if (c) { q.pos.copy(c.pos); q.vel.copy(c.vel); q.yaw = c.yaw } }; this.story.kitTell({ k: 'in', i: a.id, v: v.id, s }) }
      crew.push(a)
    }
    const D = new RoadDriver(g, v, top); D.crew = crew; this.drivers.push(D)
    return D
  }
  // a story car that gets nowhere for a while: the car in its way goes, and it stands on its route again a little further on
  _unstick(D, dt) {
    if (D.mode !== 'route' || D.arrived || D.v.wrecked || D.v.sunk) { D.stuckT = 0; return }
    const v = D.v, g = this.game, at = D.stuckAt ||= { x: v.pos.x, z: v.pos.z }
    if (!(flat(v.pos, at) < 9)) { at.x = v.pos.x; at.z = v.pos.z; D.stuckT = 0; return }
    if ((D.stuckT = (D.stuckT || 0) + dt) < 9 || !D.pts) return
    const q = D.pts.find((o) => o.s > D.s + 7) || D.pts[D.pts.length - 1], w = D.pts[D.pts.indexOf(q) + 1]
    D.stuckT = 0
    for (const o of [...g.vehicles.list]) if (o !== v && !o.mission && !o.occupants.some((a) => a?.isPlayer) && (flat(o.pos, v.pos) < 9 || flat(o.pos, q) < 7) && Math.abs(o.pos.y - v.pos.y) < 4) { if (o.ai && g.traffic?.agents?.includes(o.ai)) g.traffic.remove(o.ai); else { if (o.bay) o.bay.car = null; g.net?.sendVehicleRemove(o); g.vehicles.remove(o) } }
    v.place(q.x, q.y + 0.4, q.z, w ? Math.atan2(w.x - q.x, w.z - q.z) : v.yaw)
    at.x = q.x; at.z = q.z; D.planT = 0
  }
  // everybody out, and they are not amused: the people in the car become enemies beside it
  spill(D, weapons, opts = {}) {
    const g = this.game, v = D.v, out = []
    D.free(); this.drivers = this.drivers.filter((q) => q !== D)
    D.crew.forEach((a, s) => {
      if (!a.alive || !g.npcs.byId.has(a.id)) return
      if (a.vehicle) { getOut(g, v, a, s % 2 ? -1 : 1); this.story.kitTell({ k: 'off', i: a.id }) }
      const at = { x: a.pos.x, y: a.pos.y, z: a.pos.z }, look = a.lookKind, seed = a.seed
      g.npcs.remove(a)
      if (weapons[s]) out.push(this.foe(at, weapons[s], { look, seed, aggressive: true, leash: 60, ...opts }))
    })
    return out
  }

  // the room's own metres, for posts of guards
  inside(id, x, z, y = 0) { const q = this.game.interiors.byId.get(id); return { ...spotOn({ x: q.at[0], y: q.cellY + y, z: q.at[2], yaw: q.at[3] + Math.PI }, x, z) } }
  yawIn(id, deg) { return this.game.interiors.byId.get(id).at[3] + Math.PI + deg * Math.PI / 180 }

  // ---- questions stages ask -------------------------------------------------------------------------------------------
  // somebody of the crew at a place, as the stage wants them
  who_(at, r, s = {}) {
    for (const p of this.crew) {
      if (!p.alive) continue
      const v = p.vehicle, q = v ? v.pos : p.pos
      if (!(flat(q, at) <= r) || Math.abs(q.y - at.y) > (s.high ?? (at.water || v?.kind === 'heli' ? 9 : 6))) continue
      if (s.ride && (s.ride === true ? !v || p.seat !== 0 : v !== this.cars.get(s.ride))) continue
      if (s.foot && v) continue
      if (s.stop && v && (Math.abs(v.speed) > 2 || (v.kind === 'heli' && v.pos.y - at.y > 2.2))) continue
      return p
    }
    return null
  }

  async cut(id) {
    const c = this.m.cuts[id]
    const base = await this.place(typeof c.at === 'function' ? c.at(this) : c.at)
    this.story.sendView(true, null)
    return this.story.cinema.play(c, base, Object.fromEntries(this.who))
  }

  // ---- every frame ----------------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.game, s = this.stage
    for (const D of this.drivers) { D.update(dt); this._unstick(D, dt) }
    if (this.state !== 'play') return
    this.t += dt
    if (this.left !== null && (this.left -= dt) <= 0) return this.fail('time')
    if (!this.crew.some((p) => p.alive)) return this.fail('dead')
    for (const k of s.bring || []) { const v = this.cars.get(k); if (!v || v.wrecked || v.sunk || !g.vehicles.byId.has(v.id)) return this.fail('car') }
    for (const k of s.with || []) { const p = this.who.get(k); if (!p?.alive) return this.fail('who', { name: p?.key || k }) }
    if (STAGES[s.k].tick(this, s, dt) && this.state === 'play') this.next()
  }

  view() {
    const s = this.stage, m = this.m
    if (this.state !== 'play' || !s) return null
    return { title: [m.nameKey, m.vars], text: s.key ? [s.key, m.vars] : '', note: this.note || (s.noteKey ? [s.noteKey, m.vars] : ''), list: this.list, at: this.at, blips: this.blips, uses: this.uses, props: this.props, timer: this.left === null ? null : Math.ceil(this.left), up: false, far: this.far, kind: [s.k, m.id]/* nv-audio: music for guests */ }
  }

  clear(keep = false) {
    const g = this.game
    for (const D of this.drivers) D.free()
    this.drivers = []
    for (const n of [...this.foes, ...this.mates]) if (g.npcs.byId.has(n.id)) { if (keep) { n.group = null; n.ai.aggressive = false; n.ai.leash = 8 } else g.npcs.remove(n) }
    this.foes = []; this.mates = []
    for (const p of this.who.values()) if (p.alive && !(keep && p.aboard)) p.remove(); else if (p.alive) p.leave({ x: p.n.pos.x, z: p.n.pos.z, vanish: true })
    this.who.clear()
    for (const v of this.cars.values()) {
      if (keep || v.occupants.some((o) => o?.isPlayer)) { v.mission = false; if (v.ai?.free) v.ai.free(); continue }
      this._drop(v)
    }
    this.cars.clear()
    for (const n of [...g.npcs.list]) if (n.group === this.group) g.npcs.remove(n)
    this.tidy?.(); this.tidy = null
  }
}
