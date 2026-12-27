// The crowd: who is out, where they appear, and everything that happens between people. Runs on the host; guests
// see it through the NPC mirror plus a few one-off messages (words, gestures). The mind of each person is in
// peds/brain.js, everyday activities in peds/tasks.js, walking in peds/move.js.
import * as THREE from 'three'
import { ARCHETYPES, busyness, pickArchetype } from './peds/archetypes.js'
import { bump, cower, fight, flee, prime, remember, tick } from './peds/brain.js'
import { G, districtAt, walkGrid } from './peds/grid.js'
import { OPEN, floorAt } from './peds/move.js'
import { Speech, lineFor, readTime } from './peds/speech.js'
import { lineText } from './peds/lines.js'
import { LOOSE, chatPlan, drop, start, jolt } from './peds/tasks.js'
import { Umbrellas } from './peds/umbrellas.js'

const _v = new THREE.Vector3(), _k = new THREE.Vector3(), _d = new THREE.Vector3(), _hit = {}
const R = Math.random, UP = new THREE.Vector3(0, 1, 0)
const SETTING = { low: 0.5, normal: 1, high: 1.5 }, CAP = 48, SEEDS = 60
const GROUND = 1 << G.pave | 1 << G.other, WALKABLE = GROUND | 1 << G.crossing

export default class Peds {
  static id = 'peds'
  static order = 45

  constructor(game) {
    this.game = game
    this.speech = new Speech(game)
    this.umbrellas = new Umbrellas(game)
    this.walkers = []
    this.fast = []
    this.parked = []
    this.incidents = []
    this.timers = []
    this.on = false
    this.rain = 0
    this.ms = 0
  }

  async init() { this.grid = walkGrid(this.game); await this.grid.building }

  start() {
    const g = this.game
    this.on = true
    this.fill = 2.5
    this.spawnT = 0.4; this.cullT = 1; this.meetT = 6; this.rowT = 30 + R() * 40; this.leaveT = 25; this.obstT = 0
    this.budget = 0
    this.things = []        // round obstacles that come and go: { x, z, r, stand }
    this.incidents.length = 0; this.timers.length = 0; this.fast.length = 0; this.walkers.length = 0
    this.was = null; this._players = null
    this.bang = -1
    g.npcs.crowd = this
    const on = (n, f) => g.events.on(n, (e) => { if (g.isHost && this.on) f(e) })
    this.offs = [
      on('vehicleImpact', (e) => { this.bang = g.time; if (e.impact > 6.5) this.incident('crash', e.point.x, e.point.y, e.point.z, 16, e.vehicle.driver) }),
      on('vehicleExploded', ({ vehicle: v }) => { this.blast(v); this.alarm(v.pos.x, v.pos.z, 55, 'fire', v.lastHitBy); this.incident('fire', v.pos.x, v.pos.y, v.pos.z, 30, v.lastHitBy) }),
      on('noise', (n) => {
        // footsteps, bumps and the like carry a loudness; only gunfire has none
        if (n.loudness !== undefined) { if (n.loudness > 0.45 && n.kind !== 'step') this.startle(n.x, n.z, 5 * n.loudness); return }
        if (this.bang === g.time) { this.bang = -1; this.startle(n.x, n.z, 14); return }
        this.alarm(n.x, n.z, 46, 'shooting', n.by)
      }),
      on('npcHurt', (e) => this.hurt(e)),
      on('npcKilled', (e) => this.killed(e)),
      on('playerDied', () => { const p = g.player; this.incident('body', p.pos.x, p.pos.y, p.pos.z, 12, null) }),
      on('shove', ({ npc, by, speed }) => { if (npc.ped && npc.kind === 'ped' && !npc.brain) bump(this, npc, npc.ped, by, speed, true) }),
      on('horn', (e) => { const v = e.vehicle || e; if (v?.pos) this.horn(v) }),
      on('driverLeftCar', ({ npc }) => { if (npc?.alive) { npc.ped = null; npc.driver = false } }),
    ]
  }

  stop() {
    this.on = false
    for (const f of this.offs || []) f()
    this.offs = null
    this.game.npcs.crowd = null
    this.speech.stop()
    this.umbrellas.stop()
    this.walkers.length = this.fast.length = this.incidents.length = this.timers.length = 0
  }

  // ---- called by NPCs.js -----------------------------------------------------------------------
  tick(a, dt) {
    if (!this.on || !this.grid?.ready || a.vehicle) return
    try { tick(this, a, dt) } catch (e) {
      // one confused person must not stop the city: start them afresh
      if (!(this.errors ??= new Set()).has(e.message)) { this.errors.add(e.message); console.warn('[peds]', e) }
      a.vel.set(0, 0, 0)
      a.emote = null
      a.ped = null
    }
  }

  forget(a) {
    const t = a.ped?.task
    if (a.res) this.game.residents?.left(a)
    if (t?.slot && t.slot.by === a.id) t.slot.by = null
    if (t?.car?.wantedBy === a) t.car.wantedBy = null
    if (this.speech.who === a) this.speech.until = 0
  }

  district(x, z) { return districtAt(this.game.nav, x, z) }

  // ---- services for the brains -------------------------------------------------------------------
  nearest(x, z) { let b = 1e9; for (const p of this.players) { const d = (p.pos.x - x) ** 2 + (p.pos.z - z) ** 2; if (d < b) b = d } return Math.sqrt(b) }
  get players() { return this._players || (this._players = this.game.playerList()) }

  // path searches cost up to a millisecond or so: one per frame for everybody together
  maySearch() { return this.budget > 0 }
  path(a, p, x, z, maxNodes = 4000) { this.budget--; return this.grid.path(a.pos.x, a.pos.z, x, z, { offset: p.traits.offset * 0.5, sand: ARCHETYPES[p.kind].sand, road: p.traits.jaywalk ? 0.35 : 1, maxNodes }) }
  stroll(a, p) {
    this.budget--
    const sand = ARCHETYPES[p.kind].sand, here = this.grid.at(a.pos.x, a.pos.z), mask = WALKABLE | (R() < sand * 0.6 || here === G.sand ? 1 << G.sand : 0) | (here === G.grass ? 1 << G.grass : 0)
    // whoever drifts to the edge of what is simulated turns back towards the players, and others happen to come their way
    if (p.dist > 62 || (p.dist > 18 && R() < 0.4)) { let b = null, bd = 1e9; for (const q of this.players) { const d = (q.pos.x - a.pos.x) ** 2 + (q.pos.z - a.pos.z) ** 2; if (d < bd) { bd = d; b = q } } if (b) p.heading = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z) + (R() - 0.5) }
    const path = this.grid.stroll(a.pos.x, a.pos.z, p.heading, p.kind === 'jogger' ? 130 : 45 + R() * 60, mask, { offset: p.traits.offset, sand, road: p.traits.jaywalk ? 0.35 : 0.8, turn: p.lost ? 1 : 0.35 })
    if (path && path.length > 1) { const e = path[path.length - 1], b = path[Math.max(0, path.length - 3)]; p.heading = Math.atan2(e.x - b.x, e.z - b.z); return path }
    p.heading += Math.PI * (0.6 + R() * 0.8)
    // nowhere to go at all: put back on the nearest street when nobody looks
    if (p.lost > 3) { const i = this.grid.nearest(a.pos.x, a.pos.z, WALKABLE, 12); if (i >= 0 && !this.seen(a.pos.x, a.pos.y, a.pos.z)) { a.pos.set(this.grid.cx(i), this.grid.height(i), this.grid.cz(i)); p.groundT = 0; p.floor = null } else if (p.lost > 5 && p.dist > 40) a.gone = true }
    return null
  }

  taken(x, z, r, me) { for (const a of this.walkers) { if (a === me) continue; const t = a.ped?.task, tx = t?.x ?? a.pos.x, tz = t?.z ?? a.pos.z; if ((tx - x) ** 2 + (tz - z) ** 2 < r * r) return true } return false }

  // things to walk round that the grid does not know: furniture and standing cars
  obstacles(a, out) {
    out.length = 0
    const near = (o, r) => { const dx = o.x - a.pos.x, dz = o.z - a.pos.z; return dx * dx + dz * dz < r * r }
    const own = a.ped?.task?.slot?.item
    for (const s of this.game.streetlife?.solids || []) if (near(s, 7) && s.item !== own) out.push(s)
    for (const s of this.things) if (near(s, 7) && s.stand !== a.stand) out.push(s)
    for (const c of this.parked) if (near(c, 9) && c.v !== a.ped?.task?.car) out.push(c)
  }

  // direction with the furthest view, for photographs
  view(a) {
    const w = this.game.world
    if (!w.ready(a.pos.x, a.pos.z, 8)) return null
    let best = null, bd = 9
    for (let i = 0; i < 5; i++) { const h = R() * 6.28; _d.set(Math.sin(h), 0, Math.cos(h)); _v.set(a.pos.x, a.pos.y + 1.6, a.pos.z); const d = (w.raycast(_v, _d, 40, _hit) ? _hit.distance : 40) * (0.7 + R() * 0.3); if (d > bd) { bd = d; best = h } }
    return best
  }

  // a place at the edge of the pavement, looking at the traffic
  kerbward(a) {
    const g = this.grid, q = g.pull(a.pos.x, a.pos.z, 4, k => k === G.road)
    if (!q.n) return null
    let x = a.pos.x, z = a.pos.z
    for (let d = 0.5; d < 8; d += 0.5) { const nx = a.pos.x + q.x * d, nz = a.pos.z + q.z * d, k = g.at(nx, nz); if (!k) return null; if (g.isRoad(k)) return this.taken(x, z, 1.5, a) ? null : { x, z, yaw: Math.atan2(q.x, q.z) }; x = nx; z = nz }
    return null
  }

  // somewhere dry
  shelter(a, p) {
    const w = this.game.world
    if (!w.ready(a.pos.x, a.pos.z, 20)) return null
    for (let i = 0; i < 14; i++) {
      const c = this.grid.pick(a.pos.x, a.pos.z, 2, 28, OPEN, 3)
      if (c < 0) continue
      const x = this.grid.cx(c), z = this.grid.cz(c), y = this.grid.height(c)
      if (Math.abs(y - a.pos.y) > 1.5 || !w.raycast(_v.set(x, y + 1.9, z), UP, 14, _hit) || this.taken(x, z, 0.8, a)) continue
      const path = this.path(a, p, x, z)
      if (path) return { path, pace: 1.6, acts: [[null, 14 + R() * 14], ['watch', 4], [null, 10 + R() * 10]] }
      return null
    }
    return null
  }

  // a parked car they came in: walk to the door, get in, drive off
  carFor(a, p) {
    const g = this.game, T = g.traffic
    if (!T?.adopt || !g.roads || p.mates) return null
    for (const v of g.vehicles.list) {
      if (v.ai || v.mission || v.wrecked || v.sunk || v.beacon || v.wantedBy || v.owner !== null || v.occupants.some(Boolean) || v.vel.lengthSq() > 0.1) continue
      if ((v.pos.x - a.pos.x) ** 2 + (v.pos.z - a.pos.z) ** 2 > 1300 || !g.roads.nearestLane(v.pos.x, v.pos.z, v.yaw, v.pos.y, 10)) continue
      if (g.local?.lastCar === v) continue
      v.exitPoint(0, _v)
      const x = _v.x, z = _v.z, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), side = v.def.width / 2 + 0.6
      // the driver's door is on the left (+X); from the other side they walk round the nearer end of the car
      const at = (l, f) => ({ x: v.pos.x + fz * l + fx * f, z: v.pos.z - fx * l + fz * f, road: false })
      const rx = a.pos.x - v.pos.x, rz = a.pos.z - v.pos.z, across = rx * fz - rz * fx, end = (rx * fx + rz * fz >= 0 ? 1 : -1) * (v.halfLen + 0.6)
      const round = across > 0 ? [at(side, 0)] : [at(-side, end), at(side, end)]
      if (![...round, { x, z }].every(q => this.grid.at(q.x, q.z)) || (across > 0 && this.grid.isRoad(this.grid.at(a.pos.x, a.pos.z)))) continue
      const path = this.path(a, p, round[0].x, round[0].z)
      if (!path) return null
      // the door may be on the road side: these last steps need no permission
      for (let k = path.length - 1; k >= 0 && k > path.length - 3; k--) path[k].road = false
      path.push(...round.slice(1), { x, z, road: false })
      v.wantedBy = a
      return { path, x, z, yaw: v.yaw - Math.PI / 2, car: v, onEnd: () => { if (v.wantedBy === a) v.wantedBy = null }, enter: () => this.driveOff(a, p, v), acts: [[null, 0.5]] }
    }
    return null
  }

  driveOff(a, p, v) {
    const g = this.game
    drop(a, p)
    if (v.occupants.some(Boolean) || v.wrecked || v.ai || !g.vehicles.byId?.has(v.id)) return
    v.enter(a, 0)
    a.driver = true
    g.audio?.play('door', { pos: v.pos })
    if (g.traffic.adopt(v, a)) { a.ped = null; this.drove = (this.drove || 0) + 1; return }
    v.removeOccupant(a)
    a.driver = false
    v.exitPoint(0, a.pos)
    a.pos.y = floorAt(g, a.pos.x, a.pos.z, v.pos.y) ?? v.pos.y
    p.groundT = 0; p.floor = null
  }

  begin(a, id, task) { return start(a, a.ped, id, task) }
  later(secs, fn) { this.timers.push([this.game.time + secs, fn]) }

  // ---- words and gestures: shown here and on every guest -----------------------------------------
  say(a, kind, loud = false) {
    const p = a.ped, now = this.game.time
    if (!p || p.dist > 32 || (now < p.sayT && !loud)) return
    if (!loud && now < (this.quiet || 0) && p.dist > 6) return
    const key = lineFor(kind, p.kind)
    if (!key) return
    p.sayT = now + 4
    this.quiet = now + 0.7
    this.speech.show(a, key, p.traits.voice, loud)
    if (this.game.net) this.game.sysSend('peds', { s: a.id, k: key, v: p.traits.voice, l: loud ? 1 : 0 })
  }
  // one particular line, with its variables: seconds it takes to say
  line(a, key, vars = null, loud = false) {
    const p = a.ped, now = this.game.time, v = p?.traits.voice ?? 0
    if (p) p.sayT = now + 4
    this.quiet = now + 1.4
    this.speech.show(a, key, v, loud, vars)
    if (this.game.net) this.game.sysSend('peds', { s: a.id, k: key, v, l: loud ? 1 : 0, a: vars || undefined })
    return readTime(lineText(key, vars))
  }
  gesture(a, what, l = null) { if (this.game.net) this.game.sysSend('peds', { g: a.id, w: what, x: l ? +l.x.toFixed(1) : 0, z: l ? +l.z.toFixed(1) : 0 }) }

  onNet(from, m) {
    const g = this.game
    if (g.isHost) return
    const a = g.npcs.byId.get(m.s || m.g)
    if (!a) return
    if (m.s) this.speech.show(a, String(m.k), m.v, !!m.l, m.a)
    else if (m.w === 'p') a.vis.punch?.()
    else a.vis[m.w === 's' ? 'stagger' : 'dodge']?.({ x: m.x, z: m.z })
  }

  // ---- things that happen --------------------------------------------------------------------------
  // gunfire or an explosion: nearly everybody runs, a few freeze on the spot
  alarm(x, z, r, kind, by) {
    const now = this.game.time
    for (const a of this.walkers) {
      const p = a.ped
      if (!p || p.mode === 'fight') continue
      const d = Math.hypot(a.pos.x - x, a.pos.z - z)
      if (d > r || by === a) continue
      // gangs do not run from a shot; they look where it came from
      if (a.gang) { a.gaze = { pos: { x, y: a.pos.y - 0.6, z } }; p.gazeT = now + 2.5; continue }
      if (by?.isPlayer && d < 24 && kind === 'shooting' && now > (p.notedT || 0)) { p.notedT = now + 30; this.game.city?.memory.note(a, 'saw', by) }
      if (by?.isPlayer) p.saw = { kind, pos: { x, y: a.pos.y, z }, suspect: by }
      if (p.mode === 'cower') { p.until = Math.max(p.until, now + 4); continue }
      if (p.mode === 'hands' && d < 6) continue
      if (p.mode !== 'flee' && d < 14 && R() < 0.34 * (1.3 - p.traits.nerve)) cower(this, a, p, x, z, 4 + R() * 5)
      else { const was = p.mode; flee(this, a, p, x, z, 7 + R() * 6, was === 'flee' ? 0 : 0.08 + d * 0.012 + R() * 0.25) }
      if (R() < 0.3) this.say(a, 'scared')
    }
  }

  // a bang: heads turn
  startle(x, z, r) {
    for (const a of this.walkers) { const p = a.ped; if (p?.mode === 'calm' && !a.gaze && (a.pos.x - x) ** 2 + (a.pos.z - z) ** 2 < r * r * 4) { a.gaze = { pos: { x, y: a.pos.y - 0.6, z } }; p.gazeT = this.game.time + 1.5 + R() * 2 } }
  }

  // something comes flying: those in its way duck aside
  flyer(b, by) {
    const now = this.game.time, sp = Math.hypot(b.vx, b.vz)
    for (const a of this.walkers) {
      const p = a.ped
      if (!p || p.mode !== 'calm' || a.downT || now < (p.duckT || 0)) continue
      const dx = a.pos.x - b.x, dz = a.pos.z - b.z, along = (dx * b.vx + dz * b.vz) / sp, off = (dx * b.vz - dz * b.vx) / sp
      if (along < 0 || along > sp * 0.55 + 0.6 || Math.abs(off) > 1.5 || Math.abs(b.y - a.pos.y - 1) > 2.2) continue
      p.duckT = now + 2.5
      if (R() < 0.2) continue
      const side = off >= 0 ? 1 : -1, wx = b.vz / sp * side, wz = -b.vx / sp * side, s = Math.sin(a.yaw), c = Math.cos(a.yaw), l = { x: wx * c - wz * s, z: wx * s + wz * c }
      a.vis.dodge?.(l)
      this.gesture(a, 'd', l)
      if (!a.sit && this.grid.at(a.pos.x + wx, a.pos.z + wz)) { jolt(a, p); p.jx = wx * 2.6; p.jz = wz * 2.6; p.mode = 'dodge'; p.why = 'dodge'; p.until = now + 0.4 }
      if (R() < 0.5) this.say(a, 'dodge', true)
      if (by?.isPlayer) { a.gaze = by; p.gazeT = now + 2.5 }
    }
  }

  horn(v) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
    for (const a of this.walkers) {
      const p = a.ped, dx = a.pos.x - v.pos.x, dz = a.pos.z - v.pos.z, f = dx * fx + dz * fz, s = dx * fz - dz * fx
      if (!p || p.mode !== 'calm' || a.sit || f < 0 || f > 16 || Math.abs(s) > 2.6) { if (p?.mode === 'calm' && dx * dx + dz * dz < 400) { a.gaze = v; p.gazeT = this.game.time + 1.5 } continue }
      let side = s >= 0 ? 1 : -1
      if (!this.grid.at(a.pos.x + fz * side * 2, a.pos.z - fx * side * 2)) side = -side
      p.jx = fz * side * 3.6; p.jz = -fx * side * 3.6
      jolt(a, p)
      p.mode = 'dodge'; p.why = 'dodge'; p.until = this.game.time + 0.5
      p.rush = 3
    }
  }

  incident(kind, x, y, z, secs, suspect) {
    for (const i of this.incidents) if (i.kind === kind && (i.x - x) ** 2 + (i.z - z) ** 2 < 100) { i.until = Math.max(i.until, this.game.time + secs); return i }
    const i = { kind, x, y, z, pos: { x, y, z }, until: this.game.time + secs, suspect, n: 0, told: false, tended: null }
    this.incidents.push(i)
    return i
  }
  show(a, t) { const i = this.incident('show', a.pos.x, a.pos.y, a.pos.z, 60, null); i.star = a; t.onEnd = () => { i.until = 0 } }

  // is there something worth a look nearby?
  curious(a, p) {
    if (a.sit || p.lead || a.scene || a.stand) return
    const t = p.task
    if (t && (t.talk || t.watching || t.car || t.show || t.tends)) return
    for (const i of this.incidents) {
      const d = Math.hypot(i.x - a.pos.x, i.z - a.pos.z), show = i.kind === 'show'
      if (d > (show ? 30 : i.kind === 'body' ? 42 : 32) || i.star === a || i.n >= (show ? 8 : 7) || p.seenIt === i || Math.abs(i.y - a.pos.y) > 3) continue
      p.seenIt = i
      if (R() > (show ? 0.8 : (i.kind === 'body' ? 0.55 : 0.35) + p.traits.curious * 0.6)) { a.gaze = i; p.gazeT = this.game.time + 2.5; continue }
      if (!this.maySearch()) { p.seenIt = null; return }
      if (i.kind === 'body' && !i.tended && p.traits.friendly > 0.35 && d < 24) { if (this._gather(a, p, i, 0.95, 1)) { i.tended = a; this.say(a, 'body') } return }
      const r = i.kind === 'fight' ? 5 : i.kind === 'crash' ? 7.5 : i.kind === 'fire' ? 13 : show ? 3.6 : 3.4
      if (this._gather(a, p, i, r + R() * 2.2, 0)) return
    }
  }

  // stand in a loose ring round it, on the side they came from
  _gather(a, p, i, r, tend) {
    const from = Math.atan2(a.pos.x - i.x, a.pos.z - i.z)
    for (let k = 0; k < 7; k++) {
      const h = from + (k ? (R() - 0.5) * (1 + k * 0.7) : 0), x = i.x + Math.sin(h) * r, z = i.z + Math.cos(h) * r, c = this.grid.at(x, z)
      if (!c || (!tend && this.grid.isRoad(c)) || this.taken(x, z, tend ? 0.5 : 0.95, a)) continue
      const path = this.path(a, p, x, z)
      if (!path) return false
      let far = 0
      for (let n = 1; n < path.length; n++) far += Math.hypot(path[n].x - path[n - 1].x, path[n].z - path[n - 1].z)
      if (far > 12 + 1.8 * Math.hypot(x - a.pos.x, z - a.pos.z)) return false
      const show = i.kind === 'show', acts = tend ? [[null, 3], ['talk', 3], [null, 9]] : show ? [['watch', 5], ['clap', 4], [null, 4], ['clap', 5], ['watch', 6], ['clap', 4]] : [['watch', 3.5], ['point', 2], [null, 3], [p.kind === 'tourist' ? 'photo' : 'talk', 3], ['watch', 7]]
      if (!show && !tend) acts.push([null, 4], ['talk', 3], ['watch', 4])
      if (!start(a, p, tend ? 'tend' : 'watch', { path, x, z, at: i.pos, acts, crouch: !!tend, tends: !!tend, watching: i, pace: show ? 1 : Math.max(1.2, 2.7 / p.traits.speed), onEnd: () => { i.n--; if (i.tended === a) i.tended = null } })) return false
      i.n++
      if (!tend && R() < 0.4) this.say(a, show ? 'cheer' : 'gawk')
      if (!show && i.kind !== 'crash' && !i.told && !tend) { i.told = true; this.later(4 + R() * 3, () => { if (a.alive && p.task?.watching === i) { drop(a, p); p.fx = i.x; p.fz = i.z; p.call = { kind: i.crime || i.kind, pos: i.pos, suspect: i.suspect }; p.mode = 'call'; p.until = this.game.time + 5 } }) }
      return true
    }
    return false
  }

  // off their feet, with a push in metres per second
  floor(a, x, y, z) {
    if (!a.alive || a.vehicle || a.downT || !this.game.knockDown) return false
    this.game.knockDown(a, _k.set(x, y, z))
    return !!a.downT
  }
  // called every frame while somebody is down
  floored(a) {
    const p = a.ped
    if (!p || p.down) return
    drop(a, p)
    p.down = true
  }
  blast(v) {
    for (const a of this.walkers) {
      if (!a.ped) continue
      const dx = a.pos.x - v.pos.x, dz = a.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1
      if (d < 11 && Math.abs(a.pos.y - v.pos.y) < 5) { const k = 7.5 * (1 - d / 14) / d; this.floor(a, dx * k, 2.2 + 2.5 * (1 - d / 11), dz * k) }
    }
  }

  hurt({ npc, by, weapon, died, amount }) {
    if (!by || died) return
    // a can or a cardboard box is an insult, not an attack
    if (weapon === 'object' && npc.kind === 'ped' && npc.ped && amount < 9) { npc.ai.fleeT = 0; bump(this, npc, npc.ped, by, 3); this.say(npc, 'thrown', true); return }
    const p = npc.kind === 'ped' ? npc.ped : null, now = this.game.time
    if (by.isPlayer) for (const a of this.walkers) if (a.ped?.mode === 'fight' && a !== npc && npc.ped?.foe === a) remember(a.ped, by, 0).grateful = now + 300
    if (by.isPlayer) for (const a of this.walkers) if (a.ped?.mode === 'fight' && a !== npc && npc.ped?.foe === a) this.game.city?.memory.note(a, 'helped', by)
    if (p) {
      if (npc.hp < npc.maxHp * 0.45 && weapon !== 'fist') this.game.npcs.setLimp(npc, true)
      const fists = weapon === 'fist' || weapon === 'fists' || !weapon
      if (by.isPlayer) { remember(p, by, 210); this.game.city?.memory.note(npc, weapon === 'fist' || weapon === 'fists' || !weapon || weapon === 'car' ? 'hit' : 'shot', by) }
      if (npc.sit) drop(npc, p)
      const brave = fists && p.traits.nerve > (by.isPlayer ? 0.6 : 0.3) && npc.hp > npc.maxHp * 0.36
      this.say(npc, brave && R() < 0.6 ? 'angry' : 'pain', true)
      if (p.mode === 'fight' && p.foe === by) npc.ai.fleeT = 0
      else if (brave) { npc.ai.fleeT = 0; fight(this, npc, p, by) }
      // a punch that lands well; the weaker they are the sooner they go down
      if (fists && !npc.downT && R() < (by.isPlayer ? 0.22 : 0.1) + 0.4 * (1 - npc.hp / npc.maxHp)) {
        const dx = npc.pos.x - by.pos.x, dz = npc.pos.z - by.pos.z, d = Math.hypot(dx, dz) || 1
        this.floor(npc, dx / d * 2.6, 1.1, dz / d * 2.6)
      }
      if (p.saw === null && by.isPlayer) p.saw = { kind: 'assault', pos: { x: npc.pos.x, y: npc.pos.y, z: npc.pos.z }, suspect: by }
    }
    if (weapon !== 'car') { const i = this.incident('fight', npc.pos.x, npc.pos.y, npc.pos.z, 7, by); i.crime = 'assault'; i.x = i.pos.x = npc.pos.x; i.z = i.pos.z = npc.pos.z } else this._shock(npc, by)
  }

  // robbed and let go
  spook(a, by) { if (a.ped && a.kind === 'ped') { this.say(a, 'scared', true); flee(this, a, a.ped, by.pos.x, by.pos.z, 9) } }

  killed({ npc, by }) {
    if (by?.isPlayer) this.game.city?.memory.note(npc, 'killed', by)
    const i = this.incident('body', npc.pos.x, npc.pos.y, npc.pos.z, 42, by || null)
    i.crime = 'murder'
    this.later(0.05, () => this._shock(npc, by))
  }

  // those close by who saw it happen
  _shock(npc, by) {
    for (const a of this.walkers) {
      const p = a.ped
      if (!p || a === npc || p.mode !== 'calm' || a.gang) continue
      const d = Math.hypot(a.pos.x - npc.pos.x, a.pos.z - npc.pos.z)
      if (d > 15 || R() < 0.25) continue
      if (by) p.saw = { kind: npc.alive ? 'assault' : 'murder', pos: { x: npc.pos.x, y: npc.pos.y, z: npc.pos.z }, suspect: by }
      if (by?.isPlayer && !npc.alive) { remember(p, by, 90); this.game.city?.memory.note(a, 'saw', by) }
      this.say(a, 'scared')
      // nobody near to be afraid of: most stop and stare, and some of them walk over
      if ((!by || by.vehicle || Math.hypot(by.pos.x - npc.pos.x, by.pos.z - npc.pos.z) > 30) && R() < 0.75) { a.gaze = npc; p.gazeT = this.game.time + 3; p.seenIt = null; if (!a.sit) { p.over = 'cower'; p.overT = 0.9 } continue }
      flee(this, a, p, npc.pos.x, npc.pos.z, 5 + R() * 4, 0.2 + R() * 0.5)
    }
  }

  // an argument that got out of hand
  brawl(k) {
    const [a, b] = k.members
    if (!a?.alive || !b?.alive || !a.ped || !b.ped || a.ped.mode !== 'calm' || b.ped.mode !== 'calm') return
    fight(this, a, a.ped, b, 16); fight(this, b, b.ped, a, 16)
    this.incident('fight', a.pos.x, a.pos.y, a.pos.z, 12, null)
    this.brawls = (this.brawls || 0) + 1
  }

  // two strolling people who come close stop for a word, and rarely for a row
  _meet(row) {
    const free = (a) => { const p = a.ped; return p && p.mode === 'calm' && p.dist < 70 && !p.lead && !p.mates && !p.crossing && p.kind !== 'jogger' && !a.stand && !a.scene && !a.brain && (p.task?.id === 'stroll' || (p.dist < 20 && p.task?.step === 'act' && !a.sit && !p.task.slot && !p.task.talk && LOOSE[p.task.id])) && !(p.chatT > this.game.time) }
    // those a player can overhear first, most of the time
    const l = this.walkers.filter(free), s = Math.floor(R() * l.length), first = R() < 0.8
    if (first) l.sort((a, b) => a.ped.dist - b.ped.dist)
    for (let n = 0; n < l.length; n++) {
      const a = l[first ? n : (n + s) % l.length]
      if (!free(a)) continue
      for (const b of l) {
        if (b === a || !free(b)) continue
        const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)
        if (!(d < (a.ped.dist < 18 ? 11 : 6.5))) continue
        const x = (a.pos.x + b.pos.x) / 2, z = (a.pos.z + b.pos.z) / 2, k = this.grid.at(x, z)
        if (!k || [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => this.grid.isRoad(this.grid.at(x + i, z + j)))) continue
        a.ped.chatT = b.ped.chatT = this.game.time + 60
        const talk = chatPlan(this, x, z, [a, b], row ? 7 + R() * 6 : a.ped.dist < 45 ? 24 + R() * 26 : 9 + R() * 16, row ? 'argue' : 'chat')
        if (row) talk.brawl = R() < 0.45
        return true
      }
    }
    return false
  }

  // ---- coming and going -----------------------------------------------------------------------------
  // could a player see somebody appear here?
  seen(x, y, z) {
    const g = this.game, cam = g.camera.position
    for (const p of this.players) {
      const here = p === g.player, d = Math.hypot(x - p.pos.x, z - p.pos.z)
      if (d < 14) return true
      if (d > 55) continue
      if (!here) { if (((x - p.pos.x) * Math.sin(p.yaw) + (z - p.pos.z) * Math.cos(p.yaw)) / d > 0.1) return true; continue }
      _d.set(x - cam.x, y + 1.2 - cam.y, z - cam.z)
      const l = _d.length()
      g.camera.getWorldDirection(_v)
      if (_d.dot(_v) / l < 0.45) continue
      if (!g.world.raycast(cam, _d.multiplyScalar(1 / l), l - 0.6, _hit)) return true
    }
    return false
  }

  want() {
    const g = this.game, f = this.players[0]?.pos
    if (!f) return 0
    const k = SETTING[g.ui?.settings?.get?.('pedestrians')] ?? 1
    const n = g.quality.peds * 1.3 * k * busyness(this.district(f.x, f.z), g.sky.hour, this.rain) * Math.min(1.8, Math.max(1, this.players.length * 0.7)) * (g.pedDensity ?? 1)
    return Math.min(CAP, n)
  }

  _spawn(open) {
    const g = this.game, grid = this.grid, l = this.players.filter(p => p.alive || p === g.player), who = l[Math.floor(R() * l.length)]
    if (!who) return null
    // somebody who lives here and has to be somewhere
    if (R() < 0.75) { const a = g.residents?.appear(open); if (a) return a }
    const hour = g.sky.hour, f = who.pos, car = who.vehicle ? 1.5 : 1, sp = Math.hypot(who.vel.x, who.vel.z)
    const ax = f.x + (sp > 6 ? who.vel.x * 2 : 0), az = f.z + (sp > 6 ? who.vel.z * 2 : 0)
    let kind = pickArchetype(this.district(f.x, f.z), hour, this.rain), x, y, z, slot = null
    // out of a real door, in plain sight if need be
    if (!open && R() < 0.45) { const a = g.routines?.arrive(kind); if (a) return a }
    // some are already sitting, sunbathing or waiting when you get there
    if (R() < 0.4 && this.rain < 0.3 && !(this.resting > 0.3)) {
      const uses = Object.keys(SLOT_HABIT).filter(u => SLOT_HABIT[u].some(h => ARCHETYPES[kind].habits[h]))
      const all = (g.streetlife?.slots || []).filter(s => !s.by && uses.includes(s.use) && (s.use !== 'sit' || R() < 0.35) && (s.x - ax) ** 2 + (s.z - az) ** 2 < 4900)
      const s = all[Math.floor(R() * all.length)]
      if (s && (open ? Math.hypot(s.x - f.x, s.z - f.z) > 7 : !this.seen(s.x, s.y, s.z))) { slot = s; x = s.fx; y = s.y; z = s.fz }
    }
    if (!slot) {
      const sand = R() < ARCHETYPES[kind].sand * 0.5
      const i = grid.pick(ax, az, open ? 9 : 22, (R() < 0.6 ? 58 : 80) * car, sand ? 1 << G.sand : GROUND, 14)
      if (i < 0) return null
      x = grid.cx(i); z = grid.cz(i); y = grid.height(i)
      if (y < 0.15 || y > 60 || (!open && this.seen(x, y, z)) || this.walkers.some(a => (a.pos.x - x) ** 2 + (a.pos.z - z) ** 2 < 4)) return null
      const fl = floorAt(g, x, z, y)
      if (fl === null) return null
      y = fl
    }
    const old = slot ? null : g.city?.memory.again(x, z), a = this._person(old ? old.kind : kind, x, y, z, old?.seed)
    if (slot) {
      const h = SLOT_HABIT[slot.use].find(k => ARCHETYPES[kind].habits[k]), acts = slot.use === 'busk' ? [['dance', 40 + R() * 40]] : slot.sit === 'lie' ? [[null, 40 + R() * 80]] : [[R() < 0.5 ? 'read' : null, 10 + R() * 25], [null, 5 + R() * 20]]
      slot.by = a.id
      a.yaw = slot.yaw
      start(a, a.ped, h, { x: slot.x, y: slot.y, z: slot.z, yaw: slot.yaw, sit: slot.sit, slot, acts, show: slot.use === 'busk' })
    } else {
      a.ped.heading = a.yaw = R() * 6.28
      if (R() < ARCHETYPES[kind].mates) {
        // company: they walk side by side
        const n = R() < 0.25 ? 2 : 1
        for (let k = 0; k < n; k++) {
          const b = this._person(R() < 0.8 ? kind : 'local', x + (k ? -0.8 : 0.8), y, z)
          b.ped.lead = a
          b.ped.side = k ? -1 : 1
          a.ped.mates++
        }
        a.ped.traits.speed = Math.min(a.ped.traits.speed, 1.35)
      }
    }
    return a
  }

  // looks are drawn from a limited set of seeds, so that meshes are shared and arrive without a hitch
  _person(kind, x, y, z, seed = Math.floor(R() * SEEDS), res = null) {
    const a = this.game.npcs.spawn('ped', x, y, z, { lookKind: kind, seed })
    a.res = res
    prime(this, a)
    this.game.city?.memory.meet(a)
    a.crowd = true
    return a
  }

  _cull(want) {
    const g = this.game
    let n = 0
    for (const a of g.npcs.list) if (a.crowd) n++
    for (const a of [...g.npcs.list]) {
      if (a.kind !== 'ped' || !a.alive || a.vehicle || a.driver || a.brain || a.group || a.scene || a.stand || !a.ped) continue
      const d = this.nearest(a.pos.x, a.pos.z), p = a.ped
      const knows = p.mem && [...p.mem.values()].some(m => m.fear > g.time || m.grateful > g.time)
      const over = n > want + 2
      if (a.gone || d > (knows ? 190 : 112) || (over && d > (a.res ? 80 : 45) && !knows && p.task?.id !== 'errand' && !this.seen(a.pos.x, a.pos.y, a.pos.z))) { g.npcs.remove(a); n-- }
    }
  }

  warm() { this.umbrellas.warm(); return [] }

  // ---- frame ------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.game
    this.rain = g.weather?.rain ?? 0
    this.speech.update()
    this.umbrellas.update()
    if (!g.isHost || !this.grid?.ready || !g.player) return
    const t0 = performance.now()
    this._players = g.playerList()
    this.grid.forget(g.time)
    this.budget = this.fill > 0 ? 2 : g.room('paths', 4) ? 1 : 0
    if (g.roads && this.stamped !== g.roads) { this.stamped = g.roads; for (const c of g.roads.crossings) this.grid.stampCrossing(c.x, c.z, Math.cos(c.yaw), -Math.sin(c.yaw), c.width + 3, 4) }
    this.walkers.length = 0
    for (const p of this._players) if (p.alive && !p.vehicle) this.walkers.push(p)
    for (const a of g.npcs.list) if (a.alive && !a.vehicle && a.kind === 'ped') { this.walkers.push(a); if (this.rain > 0.12 !== !!a.umbrella && a.ped) a.umbrella = this.rain > 0.12 && a.ped.traits.umbrella && !a.sit && a.ped.mode === 'calm' && a.ped.kind !== 'beachgoer' }
    this.fast.length = 0
    for (const v of g.vehicles.list) if (v.vel.x * v.vel.x + v.vel.z * v.vel.z > 9) this.fast.push(v)
    if (g.input?.down?.has?.('horn') && g.player.vehicle && !(this.hornT > g.time)) { this.hornT = g.time + 0.7; this.horn(g.player.vehicle) }
    if ((this.obstT -= dt) <= 0) {
      this.obstT = 0.7
      this.parked.length = 0
      for (const v of g.vehicles.list) {
        if (v.vel.lengthSq() > 1 || this.nearest(v.pos.x, v.pos.z) > 100) continue
        const r = v.def.width / 2 + 0.12, e = v.halfLen - r * 0.7, s = Math.sin(v.yaw), c = Math.cos(v.yaw)
        for (const k of [-e, -e / 3, e / 3, e]) this.parked.push({ x: v.pos.x + s * k, z: v.pos.z + c * k, r, v })
      }
    }
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i][0] <= g.time) { const [, fn] = this.timers.splice(i, 1)[0]; fn() }
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const k = this.incidents[i]
      if (k.until > g.time) continue
      this.incidents.splice(i, 1)
      for (const a of this.walkers) if (a.ped?.task?.watching === k) drop(a, a.ped)
    }
    // somebody arrived somewhere else at once: fill the new place quickly
    const f = g.player.pos
    if (this.was && Math.hypot(f.x - this.was.x, f.z - this.was.z) > 50) this.fill = 2.5
    this.was = { x: f.x, z: f.z }
    if (this.fill > 0) this.fill -= dt
    const want = this.want()
    if ((this.spawnT -= dt) <= 0 && (this.fill > 0 || g.room('people'))) {
      const open = this.fill > 0
      let n = 0, still = 0
      for (const a of g.npcs.list) if (a.crowd && a.alive) { n++; if (a.sit) still++ }
      this.resting = n > 5 ? still / n : 0
      this.spawnT = open ? 0.05 : 0.3
      if (n < want) this._spawn(open)
      // people with somewhere to be do not wait for a place in the crowd; a nameless passer-by makes room
      else if (n < want + 5) g.residents?.appear(open, true)
    }
    if ((this.cullT -= dt) <= 0) { this.cullT = 1; this._cull(want) }
    if ((this.meetT -= dt) <= 0) { this.meetT = 3 + R() * 4; this._meet(false) }
    if ((this.rowT -= dt) <= 0) this.rowT = this._meet(true) ? 70 + R() * 80 : 4
    if ((this.leaveT -= dt) <= 0) {
      this.leaveT = 25 + R() * 30
      const T = g.traffic
      if (T?.release && T.agents?.length) { const near = T.agents.filter(q => { const d = this.nearest(q.v.pos.x, q.v.pos.z); return d > 25 && d < 110 }); const q = near[Math.floor(R() * near.length)]; if (q) { const npc = T.release(q.v); if (npc?.alive) npc.driver = false } }
    }
    this.last = performance.now() - t0
    this.ms += (this.last - this.ms) * 0.02
  }

  // numbers for tests
  stats() {
    const tasks = {}, modes = {}, kinds = {}
    for (const a of this.game.npcs.list) { const p = a.ped; if (!p || a.vehicle) continue; const t = p.lead ? 'with' : p.task?.id || 'none'; tasks[t] = (tasks[t] || 0) + 1; modes[p.mode] = (modes[p.mode] || 0) + 1; kinds[p.kind] = (kinds[p.kind] || 0) + 1 }
    return { want: +this.want().toFixed(1), n: this.game.npcs.list.length, tasks, modes, kinds, incidents: this.incidents.map(i => i.kind + ':' + i.n), drove: this.drove || 0, brawls: this.brawls || 0, errors: [...(this.errors || [])], ms: +this.ms.toFixed(3) }
  }
}

const SLOT_HABIT = { sit: ['sit', 'read'], cafe: ['cafe'], sun: ['sun'], sand: ['sand', 'sun'], bus: ['busstop'], busk: ['busk'], vendor: [], shop: [] }
