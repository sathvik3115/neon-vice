// Road works: a stretch of one lane behind cones, somewhere else every one to three days, and lamp repairs that last a
// few hours. What there is follows from the day and the number of the place, so everybody can work it out; the host only
// says which ones stand (they come and go while nobody looks) and who may drive past.
import { operate, machineFor } from './operator.js'
import * as THREE from 'three'
import { MASK } from '../../world/Nav.js'
import { Build } from '../streetlife/build.js'
import { Closures } from '../traffic/closures.js'
import { seeded } from '../peds/grid.js'
import { TRACKS, build } from '../races/tracks.js'
import { SHIFT } from './data.js'
import { Boards, signMaterial } from './signs.js'
import { boxes } from './sites.js'
import { CREW, Worker } from './crew.js'

const SLOTS = 14, NEAR = 120, AWAY = 165, CONES = 150
const R = Math.random
const hash = (a, b = 0) => { let h = Math.imul(a ^ 0x5bd1e995, 0x85ebca6b) ^ Math.imul(b + 77, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); return ((h ^ (h >>> 15)) >>> 0) / 4294967296 }
const KINDS = ['pave', 'dig', 'cable']
const _a = {}, _b = {}

export class Works {
  constructor(main) { this.m = main; this.game = main.game; this.list = new Map(); this.days = 0; this.salt = 1; this.places = null }

  start() {
    this.stop()
    const g = this.game
    this.on = true; this.t = 0; this.tick = 0; this.slowT = 0
    this.hour = g.sky.hour
    if (g.isHost && !this.kept) { this.days = 1 + g.sky.hour / 24; this.salt = 1 + Math.floor(R() * 1e6) }
    this.kept = false
  }
  // solo progress: the same works stand there next time
  keep() { return { days: +this.days.toFixed(3), salt: this.salt } }
  resume(d) { if (!(d?.days > 0 && d.salt > 0)) return; this.days = d.days; this.salt = d.salt; if (this.on) { this.hour = this.game.sky.hour; for (const W of [...this.list.values()]) if (!W.lamp) this.close(W); this.t = 0 } else this.kept = true }
  stop() { for (const W of [...this.list.values()]) this._drop(W); this.on = false }

  // the street races need their road: one track at a time, a route search is not free
  _races() {
    const l = this.line ||= [], T = TRACKS.filter(t => t.kind === 'car')[this.nTrack = (this.nTrack ?? -1) + 1]
    if (!T) return true
    try { for (const p of build(this.game, T)?.pts || []) l.push(p.x, p.z) } catch (e) { console.warn('[works] track', T.id, e) }
    return false
  }

  // every stretch of road where one lane can be missed
  _places() {
    const roads = this.game.roads, nav = this.game.nav, out = []
    for (const l of roads.lanes) {
      if (l.turn || l.dead || l.right >= 0 || l.limit > 18 || l.length < 104) continue
      const long = l.left >= 0 ? 36 : 25
      for (let s = 40; s + long < l.length - 32; s += 46) {
        const o = Closures.other(roads, l.id, s, s + long)
        if (!o) continue
        const a = roads.pointAt(l, s, _a), b = roads.pointAt(l, s + long, _b), turn = Math.abs(Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw)))
        if (turn > 0.22 || Math.abs(a.y - b.y) > 1.6) continue
        // not on bridges, and not in front of a gate, a pump or a site
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, rx = -Math.cos(a.yaw), rz = Math.sin(a.yaw), h = nav.heightAt(x + rx * 7, z + rz * 7)
        if (h === null || Math.abs(h - a.y) > 1.2) continue
        if (this.m.sites.at(x + rx * 12, z + rz * 12, 22) || (roads.fuelStations || []).some(f => Math.hypot(f.x - x, f.z - z) < 45)) continue
        let race = false
        for (let i = 0; i < this.line.length && !race; i += 2) race = Math.abs(this.line[i] - x) < 24 && Math.abs(this.line[i + 1] - z) < 24
        if (race) continue
        out.push({ lane: l.id, s0: s, s1: s + long, x, z, mode: o.mode })
      }
    }
    return out
  }

  // which works belong in slot i now
  _due(i) {
    const P = this.places, period = 1 + hash(i, this.salt) * 2, epoch = Math.floor(this.days / period + hash(i, this.salt + 9)), seed = Math.floor(hash(i * 131 + epoch, this.salt) * 1e6)
    // each slot has its own part of the list, so two never land on one spot
    const n = Math.floor(P.length / SLOTS), k = i + SLOTS * Math.floor(hash(seed, 5) * n), p = P[k]
    return p && { id: `w${i}.${epoch}`, slot: i, lane: p.lane, s0: p.s0, s1: p.s1, x: p.x, z: p.z, seed, kind: KINDS[Math.floor(hash(seed, 3) * 3)] }
  }

  _clock() {
    const h = this.game.sky.hour
    let d = h - this.hour
    if (d < -12) d += 24
    if (d > 0) this.days += d / 24
    this.hour = h
  }

  // ---- host: what stands where ------------------------------------------------------------------
  host(dt) {
    const g = this.game, roads = g.roads
    if (!roads?.lanes || !g.traffic || !this.m.sites.ready) return
    this._clock()
    if (!this.places) { if (this._races()) { this.places = this._places(); this.t = 0 } return }
    for (const W of this.list.values()) this._run(W, 0.25)
    if ((this.slowT -= 0.25) > 0) return
    this.slowT = 1
    for (let i = 0; i < SLOTS; i++) {
      const d = this._due(i), old = [...this.list.values()].find(W => W.slot === i)
      if (!d || old?.id === d.id || this.off?.has(i)) continue
      if (old) { if (this.quiet(old)) this.close(old); continue }
      if (this.t > 3 && !this.quiet(d)) continue
      if ([...this.list.values()].some(W => Math.hypot(W.x - d.x, W.z - d.z) < 90 || W.lane === d.lane)) continue
      this.open(d)
    }
  }

  // nobody would see it change
  quiet(W) { const d = this.m.nearest(W.x, W.z), y = this.game.nav.heightAt(W.x, W.z) ?? 5; return d > 230 || (d > 45 && !this.m.seen(W.x, y + 1.2, W.z) && !this.game.traffic.agents.some(a => a.lane.id === W.lane && Math.hypot(a.v.pos.x - W.x, a.v.pos.z - W.z) < 34)) }

  open(d, told = false) {
    const g = this.game, C = g.traffic.closures
    if (this.list.has(d.id)) return this.list.get(d.id)
    const c = C.add(d)
    if (!c) return null
    const W = { ...d, c, mode: c.mode, phase: c.phase, t: 0, green: 0, clear: false, crew: [], cones: [], posts: null }
    this.list.set(W.id, W)
    if (g.isHost && !told) {
      // cars that were left standing here are towed
      for (const v of [...g.vehicles.list]) if (v.bay && !v.occupants.some(Boolean) && C.covers(v.pos.x, v.pos.z, 2) === c && !g.traffic.seen(v.pos.x, v.pos.y + 1, v.pos.z)) this.m.dismiss(v)
      this._ground(W, true)
      this.m.send({ k: 'open', w: d })
    }
    return W
  }

  close(W) { if (this.game.isHost) { this.m.send({ k: 'close', id: W.id }); this._ground(W, false) } this._drop(W) }

  _drop(W) {
    if (W.lamp && this.game.isHost) this.m.fleet._pack(W)
    this.list.delete(W.id)
    this.game.traffic?.closures.remove(W.id)
    this._hide(W)
    for (const w of W.crew) if (!w.gone && w.alive) w.remove()
    for (const p of W.cones) if (p && !p.gone) this.game.props?.remove(p)
    for (const v of W.cars || []) if (v && !v.occupants.some(Boolean) && Math.hypot(v.pos.x - W.x, v.pos.z - W.z) < 40) this.m.dismiss(v)
    W.cones = []; W.crew = []; W.cars = []
  }

  // walkers go round it
  _ground(W, on) {
    const G = this.m.grid
    if (!G?.c) return
    if (!on) { for (const [i, v] of W.cells || []) G.c[i] = v; W.cells = null; return }
    W.cells = []
    for (let s = W.s0 + 4; s <= W.s1; s += 1) for (let d = -1.4; d <= 1.6; d += 1) { const p = this.at(W, s, d), i = G.idx(p.x, p.z); if (i >= 0 && G.c[i]) { W.cells.push([i, G.c[i]]); G.c[i] = 0 } }
  }

  // a point of the works: s along the shut lane, d to the right of its middle
  at(W, s, d, up = 0) { const p = this.game.roads.pointAt(this.game.roads.lanes[W.lane], s, _a), c = Math.cos(p.yaw), n = Math.sin(p.yaw); return { x: p.x - c * d, y: p.y + up, z: p.z + n * d, yaw: p.yaw } }
  other(W, s, d, up = 0) { const p = this.game.roads.pointAt(this.game.roads.lanes[W.c.open], s, _a), c = Math.cos(p.yaw), n = Math.sin(p.yaw); return { x: p.x - c * d, y: p.y + up, z: p.z + n * d, yaw: p.yaw } }
  // where the pavement begins beside lane metre s
  verge(at) { const nav = this.game.nav; for (let d = 1.7; d < 7; d += 0.4) { const p = at(d); if (nav.isOpen(p.x, p.z, MASK.pave | MASK.walk) && !nav.isOpen(p.x, p.z, MASK.road)) { const h = nav.heightAt(p.x, p.z); return { ...at(d + 0.35), y: h !== null && Math.abs(h - p.y) < 0.6 ? h : p.y, d: d + 0.35 } } } return { ...at(2.3), d: 2.3 } }

  // ---- host: one of them, four times a second -----------------------------------------------------
  _run(W, dt) {
    const g = this.game, d = this.m.nearest(W.x, W.z), h = g.sky.hour, day = h >= SHIFT[0] && h < SHIFT[1], T = g.traffic
    W.t += dt; W.dist = d
    if (W.mode === 'shuttle') this._shuttle(W, dt)
    // cones and barriers are loose things: they stand while somebody is near, and are put back when nobody looks
    if (d < CONES && g.props?.on) {
      if (!W.cones.length && g.room('cones', 3)) this.cones(W)
      else if ((W.fix = (W.fix || 20) - dt) <= 0) {
        W.fix = 12
        for (let i = 0; i < W.cones.length; i++) { const p = W.cones[i], q = W.where[i]; if (p && !p.gone && Math.hypot(p.body.x - q.x, p.body.z - q.z) < 1.2) continue; if (d < 25 || this.m.seen(q.x, q.y + 0.6, q.z)) continue; if (p && !p.gone) g.props.remove(p); W.cones[i] = g.props.spawn(q.kind, q.x, q.y, q.z, { yaw: q.yaw }); break }
      }
    } else if (d > AWAY && W.cones.length) { for (const p of W.cones) if (p && !p.gone) g.props?.remove(p); W.cones = [] }
    if (W.lamp) { this.m.fleet.repair(W, dt); return }
    // people
    for (let i = W.crew.length - 1; i >= 0; i--) { const w = W.crew[i]; if (w.gone || !w.alive) { w.release(); W.crew.splice(i, 1); W.hireT = w.left ? 0 : 45 } }
    W.hireT = (W.hireT || 0) - dt
    if (d > AWAY - 20) { for (const w of W.crew) w.remove(); W.crew = [] } else if (!day) { if (W.crew.length && W.hireT <= 0) { W.crew.find(w => !w.left)?.leave(); W.hireT = 1.5 + R() * 3 } } else if (d < NEAR && W.hireT <= 0) {
      const P = W.posts ||= this.posts(W), most = g.quality.name === 'low' ? 2 : g.quality.name === 'medium' ? 3 : 4, free = P.filter(p => !p.by && (p.act === 'flag') === (W.mode === 'shuttle' && !W.crew.some(w => w.stay)))
      if (W.crew.length < most && free.length && g.room('works', 4)) {
        const p = free[Math.floor(R() * free.length)]
        if (W.t > 6 && this.m.seen(p.x, p.y + 1.4, p.z)) W.hireT = 2
        else { W.crew.push(new Worker(g, CREW, this.n = (this.n || 0) + 1, P.filter(q => q.act !== 'flag'), p, [this.verge((k) => this.at(W, W.s0 - 6, k)), this.verge((k) => this.at(W, Math.max(2, W.s0 - 30), k))], p.act === 'flag')); W.hireT = 0.3 }
      }
    }
    // a machine in the shut lane
    if (this.m.sites.cars && d < 170 && !W.cars && W.kind !== 'cable') {
      const p = this.at(W, W.s1 - 6, 0.1)
      if (W.t < 4 || !this.m.seen(p.x, p.y + 1.4, p.z)) { const v = g.vehicles.spawn(machineFor(W.kind === 'pave' ? 'flatfoot' : 'lane', W.id), p.x, p.y + 0.05, p.z, p.yaw + (W.kind === 'pave' ? 0 : Math.PI)); v.fuel = 0.6; v.works = true; W.cars = [v]; g.net?.sendVehicleSpawn(v) }
    } else if (W.cars) for (const v of W.cars) operate(g, v, g.sky.hour >= 7 && g.sky.hour < 17.5, d)
    if (W.cars && d > 260) { for (const v of W.cars) if (!v.occupants.some(Boolean)) this.m.dismiss(v); W.cars = null }
  }

  // one lane for two directions: let one side go until its queue is through, empty the lane, change over
  _shuttle(W, dt) {
    const c = W.c, T = this.game.traffic, L = T.roads.lanes, e = T.closures.map.get(W.lane)?.find(q => q.id === W.id), o = T.closures.map.get(c.open)?.find(q => q.id === W.id)
    if (!e || !o) return
    const wait = [0, 0]
    let inside = 0
    for (const a of T.agents) {
      if (a.lane.id !== W.lane && a.lane.id !== c.open) continue
      const q = a.lane.id === W.lane ? e : o, front = a.s + a.v.halfLen
      if (front > q.hold + 1.5 && a.s - a.v.halfLen < q.s1 + 3) inside++
      else if (front <= q.hold + 1.5 && front > q.hold - 45) wait[q.dir]++
    }
    for (const p of this.game.playerList()) { const v = p.vehicle; if (v && Math.abs(v.speed) > 1) { const q = T.roads.project(L[W.lane], v.pos.x, v.pos.z, _b); if (q.s > W.s0 - 6 && q.s < W.s1 + 6 && q.d < 1 && q.d > -7) inside++ } }
    W.queue = wait; W.inside = inside
    W.green += dt
    const set = (p) => { if (W.phase === p) return; W.phase = c.phase = p; W.green = 0; this.m.lamps.touch(); this.m.send({ k: 'phase', id: W.id, p }) }
    if (W.phase >= 0) {
      W.last = W.phase
      const other = 1 - W.phase
      if (wait[other] && W.green > 7 && (!wait[W.phase] || W.green > 20)) set(-1)
    } else if ((!inside && W.green > 1.5) || W.green > 30) set(1 - (W.last ?? 1))
  }

  cones(W) {
    const g = this.game, l = []
    const put = (kind, s, d, turn = 0) => { const p = this.at(W, s, d), y = g.world.ready(p.x, p.z, 3) ? g.world.ground(p.x, p.z, p.y + 1, 2.5, this._hit ||= {})?.y : null; l.push({ kind, x: p.x, y: y ?? p.y, z: p.z, yaw: p.yaw + turn }) }
    const n = W.lamp ? 4 : 6
    for (let i = 0; i < n; i++) put('cone', W.s0 + i * (W.lamp ? 1.1 : 1.7), 1.7 - 3.3 * i / (n - 1))
    if (!W.lamp) { put('barrier', W.s0 + 10.6, -0.75); put('barrier', W.s0 + 10.6, 0.95); put('barrier', W.s1 + 0.4, 0) }
    for (let s = W.s0 + (W.lamp ? 7 : 13); s < W.s1; s += W.lamp ? 4 : 5.2) put('cone', s, -1.62)
    if (W.lamp) put('cone', W.s1 + 0.6, 0.6)
    W.where = l
    W.cones = l.map(q => g.props.spawn(q.kind, q.x, q.y, q.z, { yaw: q.yaw }))
  }

  posts(W) {
    const P = (s, d, turn, act) => { const p = this.at(W, s, d); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw + turn, act, by: null } }, m = (W.s0 + W.s1) / 2
    const l = [P(m - 1.6, -0.75, 1.2, 'dig'), P(m + 1.8, 0.6, -2, 'dig'), P(m + 4, -0.6, 2.6, 'lay'), P(W.s0 + 12.4, 0.3, 0.3, 'plan'), P(m - 0.4, 1.7, -1.4, 'look')]
    if (W.mode === 'shuttle') { const v = this.verge((k) => this.at(W, W.s0 - 4, k)); l.push({ x: v.x, y: v.y, z: v.z, yaw: v.yaw + Math.PI, act: 'flag', by: null }) }
    return l
  }

  // ---- everybody: how it looks ------------------------------------------------------------------------
  update(dt) {
    if (!this.on) return
    this.t += dt
    if ((this.tick -= dt) <= 0) {
      this.tick = 0.25
      if (this.game.isHost) this.host(dt)
      const cam = this.game.camera.position
      for (const W of this.list.values()) {
        const d = Math.hypot(W.x - cam.x, W.z - cam.z)
        if (d < 230) { if (!W.mesh && (this.game.world.ready(W.x, W.z, 6) || d > 120) && this.game.room('works-mesh', 3)) this._show(W) } else if (d > 270 && W.mesh) this._hide(W)
        if (W.mesh) { W.mesh.castShadow = d < 50; if (W.signs) W.signs.visible = d < 130 }
        if (W.paddle) { const h = this.game.sky.hour; W.paddle.visible = h >= SHIFT[0] && h < SHIFT[1]; W.paddle.rotation.y = W.paddleYaw + (W.phase === 0 ? Math.PI : 0) }
      }
    }
  }

  _show(W) {
    const g = this.game, b = new Build(), S = new Boards(), rnd = seeded('works', W.seed), o = this.at(W, (W.s0 + W.s1) / 2, 0), solids = [], lamps = []
    const O = { x: o.x, y: o.y, z: o.z }, hit = {}
    const floor = (p) => { if (!g.world.ready(p.x, p.z, 3)) return p.y; const q = g.world.ground(p.x, p.z, p.y + 0.9, 2, hit); return q && Math.abs(q.y - p.y) < 0.8 ? q.y : p.y }
    // place something: fn(x, y, z, yaw) in the frame of the mesh
    const put = (s, d, turn, fn) => { const p = this.at(W, s, d); fn(p.x - O.x, floor(p) - O.y, p.z - O.z, p.yaw + turn) }
    const off = (x, z, yaw, a, k) => [x + a * Math.cos(yaw) + k * Math.sin(yaw), z - a * Math.sin(yaw) + k * Math.cos(yaw)]
    const lamp = (kind, x, y, z, w = 0.14, h = 0.16, is = null) => lamps.push({ kind, x: x + O.x, y: y + O.y, z: z + O.z, w, h, d: w, is })
    const strip = (s0, s1, d0, d1, c, up) => {
      const v = []
      for (let s = s0; s < s1 - 0.1; s += 3) { const e = Math.min(s1, s + 3), q = [[s, d0], [s, d1], [e, d1], [e, d0]].map(([a, k]) => { const p = this.at(W, a, k); return [p.x - O.x, floor(p) - O.y + up, p.z - O.z] }); v.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]) }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); G.computeVertexNormals(); b.add(G, c)
    }
    const sign = (cell, p, size = 0.95, y = 1.5) => { const x = p.x - O.x, z = p.z - O.z, h = p.y - O.y, yaw = p.yaw + Math.PI; b.box(0.07, y, 0.07, 0x8a9096, x, h + y / 2, z, 0, yaw).box(0.7, 0.06, 0.06, 0x8a9096, x, h + 0.04, z, 0, yaw).box(0.06, 0.06, 0.7, 0x8a9096, x, h + 0.04, z, 0, yaw).box(size * 0.62, size * 0.62, 0.02, 0x9aa0a6, x, h + y, z, 0, yaw); const [fx, fz] = off(x, z, yaw, 0, 0.05); S.add(cell, size, size, fx, h + y, fz, yaw); lamp('amber', x, h + y + size * 0.55, z) }
    const crate = (w, h, d, c, x, y, z, yaw, solid = true) => { b.box(w, h, d, c, x, y + h / 2, z, 0, yaw); if (solid) solids.push([[w, h, d, 0, 0, 0], x + O.x, y + h / 2 + O.y, z + O.z, Math.sin(yaw), Math.cos(yaw)]) }
    const m = (W.s0 + W.s1) / 2, shut = W.mode === 'shuttle'
    const V = (s) => this.verge((k) => this.at(W, s, k)), VO = (s) => this.verge((k) => this.other(W, s, k))
    if (W.lamp) {
      sign('men', V(Math.max(3, W.s0 - 12)), 0.9, 1.3)
      put(W.s1 - 1, 1.2, 0, (x, y, z, w) => { crate(0.5, 0.35, 0.7, 0xd8332a, x, y, z, w); b.box(0.52, 0.04, 0.2, 0x8a9096, x, y + 0.4, z, 0, w) })
    } else {
      sign('men', V(W.s0 - 34)); sign(shut ? 'onelane' : 'merge', V(W.s0 - 20))
      put(W.s0 + 11.4, 0, Math.PI, (x, y, z, w) => { if (shut) return; for (const s of [-0.9, 0.9]) { const [px, pz] = off(x, z, w, s, 0); b.box(0.08, 1.9, 0.08, 0x3a3f45, px, y + 0.95, pz) } b.box(2, 1, 0.08, 0x17181b, x, y + 1.6, z, 0, w); const [fx, fz] = off(x, z, w, 0, 0.06); S.add('arrow', 1.9, 1.9, fx, y + 1.6, fz, w); lamp('amber', x - 0.8 * Math.cos(w), y + 2.2, z + 0.8 * Math.sin(w)); lamp('amber', x + 0.8 * Math.cos(w), y + 2.2, z - 0.8 * Math.sin(w)) })
      if (W.kind === 'pave') {
        strip(m - 4, W.s1 - 1.5, -1.5, 1.6, 0x1d1e21, 0.035); strip(W.s0 + 14, m - 4, -1.5, 1.6, 0x57534c, 0.03)
        put(m - 7.4, 0.7, 0.1, (x, y, z, w) => { // tar kettle
          crate(1.1, 0.8, 1.7, 0xd8652a, x, y + 0.45, z, w); b.cyl(0.42, 0.42, 1.5, 0x26282b, x, y + 1.45, z, 10, Math.PI / 2, 0, -w).cyl(0.08, 0.08, 1, 0x26282b, ...((q) => [q[0], y + 2.1, q[1]])(off(x, z, w, 0.3, -0.5)), 7)
          for (const s of [-0.62, 0.62]) { const [px, pz] = off(x, z, w, s, 0); b.box(0.16, 0.56, 0.56, 0x17181b, px, y + 0.28, pz, 0, w) }
          solids[solids.length - 1][0][1] = 2; lamp('red', ...((q) => [q[0], y + 0.6, q[1]])(off(x, z, w, 0, 0.88)), 0.4, 0.2)
        })
        put(m - 4.4, 0, 0, (x, y, z) => { b.add(new THREE.ConeGeometry(1.05, 0.62, 8).translate(0, 0.31, 0), 0x141517, x, y, z) })
      } else if (W.kind === 'dig') {
        strip(m - 2.8, m + 5.4, -1.2, 0.9, 0x4a3524, 0.03); strip(m - 2.4, m + 5, -0.8, 0.5, 0x120d09, 0.045)
        for (const d of [-0.95, 0.65]) put(m + 1.3, d, 0, (x, y, z, w) => crate(0.08, 0.3, 7.6, 0xb98a4e, x, y, z, w, false))
        for (const s of [m - 2.4, m + 1.2, m + 5]) put(s, -0.15, Math.PI / 2, (x, y, z, w) => b.box(0.1, 0.1, 1.7, 0xc79a5a, x, y + 0.26, z, 0, w))
        put(m - 4.6, 0.5, 0.2, (x, y, z) => { b.add(new THREE.ConeGeometry(1.25, 0.95, 9).translate(0, 0.47, 0), 0x6f4f33, x, y, z); solids.push([[1.4, 0.7, 1.4, 0, 0, 0], x + O.x, y + 0.3 + O.y, z + O.z, 0, 1]) })
        for (let i = 0; i < 3; i++) put(m + 1, 1.25 + i * 0.27, 0, (x, y, z, w) => b.cyl(0.13, 0.13, 4.2, 0x2f7ab0, x, y + 0.14, z, 8, Math.PI / 2, 0, -w))
      } else {
        // a little tent over an open manhole, and a drum of cable
        put(m + 2, 0, 0, (x, y, z, w) => {
          b.cyl(0.42, 0.42, 0.03, 0x0c0d0f, ...((q) => [q[0], y + 0.03, q[1]])(off(x, z, w, 0, -1.5)), 12).cyl(0.44, 0.44, 0.06, 0x55595e, ...((q) => [q[0], y + 0.05, q[1]])(off(x, z, w, 0.75, -1.9)), 12)
          for (const k of [-1, 1]) { const [px, pz] = off(x, z, w, k * 0.95, 0); b.box(0.04, 1.5, 1.8, k > 0 ? 0xe8e2d2 : 0xd8433a, px, y + 0.8, pz, 0, w); const [qx, qz] = off(x, z, w, k * 0.5, 0); const r = new THREE.BoxGeometry(1.12, 0.04, 1.9); r.rotateZ(-k * 0.42); r.rotateY(w); b.add(r, k > 0 ? 0xd8433a : 0xe8e2d2, qx, y + 1.74, qz) }
          solids.push([[2, 1.7, 1.9, 0, 0, 0], x + O.x, y + 0.85 + O.y, z + O.z, Math.sin(w), Math.cos(w)])
        })
        put(m + 5.6, 0.4, 0.25, (x, y, z, w) => { for (const k of [-0.42, 0.42]) { const [px, pz] = off(x, z, w, k, 0), c = new THREE.CylinderGeometry(0.85, 0.85, 0.08, 14); c.rotateZ(Math.PI / 2); c.rotateY(w); b.add(c, 0xb98a4e, px, y + 0.85, pz) } const c = new THREE.CylinderGeometry(0.6, 0.6, 0.8, 12); c.rotateZ(Math.PI / 2); c.rotateY(w); b.add(c, 0x1d1f24, x, y + 0.85, z); solids.push([[1, 1.7, 1.6, 0, 0, 0], x + O.x, y + 0.85 + O.y, z + O.z, Math.sin(w), Math.cos(w)]) })
      }
      // compressor on two wheels, with its hose
      put(W.s0 + 14.6, 0.55, 0, (x, y, z, w) => {
        crate(1.25, 0.95, 2, 0xf2b51c, x, y + 0.4, z, w); b.box(1.27, 0.3, 1.2, 0x26282b, x, y + 0.95, z, 0, w).box(0.1, 0.1, 1.2, 0x26282b, ...((q) => [q[0], y + 0.45, q[1]])(off(x, z, w, 0, -1.5)), 0, w)
        for (const s of [-0.68, 0.68]) { const [px, pz] = off(x, z, w, s, 0.1), t = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10); t.rotateZ(Math.PI / 2); t.rotateY(w); b.add(t, 0x17181b, px, y + 0.3, pz) }
        solids[solids.length - 1][0][1] = 1.4
        W.noise = { x: x + O.x, y: y + O.y + 0.8, z: z + O.z }
      })
      strip(W.s0 + 15.8, m - 1.6, 0.98, 1.05, 0x17181b, 0.05)
      put(W.s0 + 12.6, 1.2, 0.3, (x, y, z, w) => crate(0.55, 0.4, 0.9, 0x3f7fb0, x, y, z, w))
    }
    if (shut) {
      // a lamp on a stand at either end
      const E = [V(W.s0 - 4.6), VO(this.game.traffic.closures.map.get(W.c.open).find(q => q.id === W.id).s0 - 8.4)]
      if (!W.lamp) { sign('men', VO(Math.max(3, this.game.traffic.closures.map.get(W.c.open).find(q => q.id === W.id).s0 - 30))) }
      E.forEach((p, dir) => {
        const x = p.x - O.x, y = p.y - O.y, z = p.z - O.z, w = p.yaw + Math.PI, [fx, fz] = off(x, z, w, 0, 0.13)
        b.box(0.5, 0.3, 0.5, 0xd8a21c, x, y + 0.15, z, 0, w).box(0.09, 2.2, 0.09, 0x8a9096, x, y + 1.3, z, 0, w).box(0.4, 0.86, 0.2, 0x17181b, x, y + 2.5, z, 0, w)
        lamps.push({ kind: 'wait', x: fx + O.x, y: y + 2.72 + O.y, z: fz + O.z, w: 0.24, h: 0.24, d: 0.05, yaw: w, is: () => W.phase !== dir }, { kind: 'go', x: fx + O.x, y: y + 2.3 + O.y, z: fz + O.z, w: 0.24, h: 0.24, d: 0.05, yaw: w, is: () => W.phase === dir })
      })
    }
    W.mesh = new THREE.Mesh(b.done(), this.m.solidMat); W.mesh.position.set(O.x, O.y, O.z); W.mesh.receiveShadow = true; W.mesh.name = 'road-works'
    W.signs = new THREE.Mesh(S.done(), signMaterial()); W.signs.position.copy(W.mesh.position); W.signs.name = 'works-signs'
    g.scene.add(W.mesh, W.signs)
    for (const l of lamps) this.m.lamps.add(W, l)
    if (shut) {
      // the flagger's paddle, its foot on the ground
      const p = this.verge((k) => this.at(W, W.s0 - 4, k)), P = new Boards()
      P.add('stop', 0.62, 0.62, 0, 1.95, 0.012, 0).add('slow', 0.62, 0.62, 0, 1.95, -0.012, Math.PI).add('stripes', 0.06, 1.7, 0, 0.85, 0, 0, { both: true, part: [0.4, 0.5] }).add('stripes', 0.06, 1.7, 0, 0.85, 0, Math.PI / 2, { both: true, part: [0.4, 0.5] })
      W.paddle = new THREE.Mesh(P.done(), signMaterial()); W.paddleYaw = p.yaw + Math.PI
      const c = Math.cos(p.yaw), n = Math.sin(p.yaw)
      W.paddle.position.set(p.x - n * 0.45 + c * 0.2, p.y, p.z - c * 0.45 - n * 0.2); W.paddle.name = 'works-paddle'
      g.scene.add(W.paddle)
    }
    if (solids.length) W.solid = g.world.addCollider(boxes(solids), { surf: 2 })
  }

  _hide(W) {
    for (const k of ['mesh', 'signs', 'paddle']) if (W[k]) { W[k].removeFromParent(); W[k].geometry.dispose(); W[k] = null }
    if (W.solid) { this.game.world.removeCollider(W.solid); W.solid = null }
    this.m.lamps.drop(W)
  }

  // ---- guests -------------------------------------------------------------------------------------------
  brief(W) { const { id, slot, lane, s0, s1, x, z, seed, kind, lamp } = W; return { id, slot, lane, s0, s1, x, z, seed, kind, lamp, p: W.phase } }
  snapshot() { return { days: this.days, salt: this.salt, list: [...this.list.values()].map(W => this.brief(W)) } }
  hear(m) {
    if (m.k === 'open') { this.open(m.w, true); return true }
    const W = this.list.get(m.id)
    if (m.k === 'close') { if (W) this._drop(W); return true }
    if (m.k === 'phase') { if (W) { W.phase = m.p; this.m.lamps.touch() } return true }
    return false
  }
}
