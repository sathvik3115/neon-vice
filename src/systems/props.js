// The loose objects of the city. At rest a prop is only an instance in a mesh and some triangles in the world's
// collision; touched, it leaves both and becomes a body in the solver until it lies still again.
// Host decides, guests run the same solver so that nothing waits for the network, and are corrected by the host.
// What holds, bends or breaks is a matter of newton seconds (props/strength.js); what is heard of it goes out through
// physics/contacts.js and through nothing else.
import * as THREE from 'three'
import { Hands } from './props/hands.js'
import { Debris, Fountains } from './props/debris.js'
import { FIRST, Fixtures } from './props/fixtures.js'
import { KINDS, NAMES } from './props/kinds.js'
import { scatter } from './props/scatter.js'
import { Strength, leanOf, plant, uproot } from './props/strength.js'
import { contacts } from '../physics/contacts.js'
import { MATERIALS } from '../physics/materials.js'
import { BOX, Body, CYL } from '../physics/solver.js'
import { Stock } from './props/stock.js'
import { Tidy } from './props/tidy.js'
import { pushBox, solid } from './streetlife.js'
import { TYPES } from './streetlife/models.js'

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _hit = {}, _box = new THREE.Box3(), _show = {}
const R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const CELL = 3, AREA = 32, AWAKE_MAX = { low: 24, medium: 40, high: 64 }
const FURN = 64, PARTS = 4e6, DYN = 5e7
const key = (x, z) => (Math.floor(x / CELL) + 4096) * 16384 + Math.floor(z / CELL) + 4096
const WOODS = [0xa9793f, 0x8d6233, 0xb98a4e, 0xf7f5ef]

class Prop {
  constructor(id, kind, tint) {
    const K = KINDS[kind]
    this.id = id; this.kind = kind; this.K = K; this.tint = tint
    this.slot = -1; this.scale = 1
    this.body = new Body({ shape: K.shape, h: K.h, mass: K.mass, mat: K.mat, friction: K.roll ? 0.09 : undefined, bounce: K.bounce, pts: K.pts, floats: K.floats })
    this.body.prop = this
    this.item = null; this.chunk = null; this.home = null
    this.body.ns = K.ns ? K.ns * (0.85 + (id * 0.61803 % 1) * 0.5) : 0      // no two crates break alike
    this.loose = !K.root       // off its foot
    this.dent = 0; this.up = true
    this.hp = K.hp || 0; this.uses = K.uses || 1
    this.by = null; this.byT = -99; this.soundT = 0; this.hurtT = 0
    this.held = null; this.towed = null; this.area = null; this.from = 0; this.len = 0; this.cell = 0
    this.net = null; this.mine = false; this.gone = false
  }
  get pos() { return this.body }
  // which model of its kind is drawn: whole, dented, crushed
  get look() { return this.dent ? this.kind + '~' + this.dent : this.kind }
}

export default class Props {
  static id = 'props'
  static order = 41

  constructor(game) {
    this.game = game
    this.on = false
    this.ms = 0
  }

  start() {
    const g = this.game, S = g.streetlife
    if (!S) return
    this.on = true
    this.byId = new Map(); this.grid = new Map(); this.areas = new Map(); this.stale = new Set()
    this.chunks = new Map(); this.queue = []
    this.mods = new Map()            // what happened to props of the city: id -> { t, s } (null = gone)
    this.fuses = []
    this.stepping = false; this.after = []
    this.people = []
    this.dyn = DYN
    this.netT = 0; this.slowT = 0; this.sounds = 0; this.shoveX = this.shoveZ = 0
    this.parts = []
    this.stock = new Stock(g, S.mat)
    this.debris = new Debris(g)
    this.water = new Fountains(g)
    // what the solver asks of the things; whoever runs the solver uses this (see `step`)
    this.env = {
      near: (b, out) => this._near(b, out),
      extra: (b, s) => this._extra(b, s),
      wake: (b, c) => this._nudged(b.prop, c),
    }
    // cars and things share one solver, run by src/physics/world.js before the systems
    this.env.step = (h, run) => { if (this.solver.awake.length || this.solver.cars.length) this.step(h, run) }
    this.solver = g.physics.solver
    this.strength = this.solver.strength ||= new Strength(this.solver)
    g.physics.things = this.env
    this.alpha = 1; this.wind = { x: 0, z: 0 }
    this.gave = []
    this.fixtures = new Fixtures(this)
    this.hands = new Hands(this)
    this.tidy = new Tidy(this)
    S.onUp = (c) => this.queue.push({ c, step: 0 })
    S.onDown = (c) => this._chunkDown(c)
    this.offs = [
      g.events.on('vehicleExploded', ({ vehicle: v }) => this._blast(v.pos.x, v.pos.y + 0.5, v.pos.z, 1.25, v.lastHitBy)),
      g.events.on('debris', (e) => { if (e?.mesh) this.adopt(e.mesh, e.pos, e.vel, e) }),
      g.events.on('shot', (e) => this._shot(e)),
      contacts.on((e) => this._heard(e), ['hit']),
    ]
    g.props = this
  }

  stop() {
    if (!this.on) return
    this.on = false
    for (const f of this.offs) f()
    this.hands.stop(); this.tidy.stop(); this.fixtures.stop()
    const S = this.game.streetlife
    if (S) S.onUp = S.onDown = null
    for (const p of this.byId.values()) if (p.mesh) this._unmesh(p)
    for (const a of this.areas.values()) this._liftArea(a)
    this.stock.dispose(); this.debris.dispose(); this.water.stop()
    this.byId.clear(); this.grid.clear(); this.areas.clear(); this.chunks.clear(); this.mods.clear()
    this.solver.awake.length = 0
    this.game.physics.things = null
    this.game.props = null
  }

  // ==== for other builders ==========================================================================================
  // a new loose object, standing with its base at y; { yaw, vel, tint, spin }. Host only; guests see it appear.
  spawn(kind, x, y, z, { yaw = 0, vel = null, tint = 0xffffff, spin = null, by = null, centre = false } = {}) {
    if (!this.on || !KINDS[kind] || !this.game.isHost) return null
    const p = this._make(this.dyn++, kind, x, centre ? y : y + this._lift(kind), z, yaw, tint)
    this.stock.show(p)
    if (by) { p.by = by; p.byT = this.game.time }
    if (vel) { p.body.vx = vel.x; p.body.vy = vel.y; p.body.vz = vel.z }
    if (spin) { p.body.wx = spin.x; p.body.wy = spin.y; p.body.wz = spin.z }
    p.body.asleep = true
    this.wake(p)
    return p
  }

  // push everything within radius away from a point; strength in metres per second at the centre for something of 10 kg
  impulse(pos, radius, strength, by = null, { breaks = true } = {}) {
    if (!this.on) return
    const list = this._within(pos.x, pos.y, pos.z, radius + 1)
    for (const p of list) {
      const b = p.body, dx = b.x - pos.x, dy = b.y - pos.y + 0.35, dz = b.z - pos.z, d = Math.max(0, Math.hypot(dx, dy, dz) - b.min)
      if (d > radius || p.held) continue
      const k = 1 - d / radius, l = 1 / (Math.hypot(dx, dy, dz) || 1), dv = strength * k * Math.pow(10 / (b.mass + 4), 0.42)
      if (by) { p.by = by; p.byT = this.game.time }
      if (p.K.glass) { if (dv > 1.2) this.smash(p, dx * l * dv * 0.5, dv * 0.2, dz * l * dv * 0.5); continue }
      if (b.root > 0) { const J = dv * b.mass * 1.6; if (J < b.root) { if (J > b.root * 0.35) this._bend(p, J, dx * l, dz * l); continue } this._loosen(p, J, dx * l, dz * l) }
      if (breaks && b.ns > 0 && dv * b.mass > b.ns * 1.1 && p.kind !== 'fuel') { this.smash(p, dx * l * dv * 0.5, dv * 0.4, dz * l * dv * 0.5); continue }
      if (p.kind === 'fuel' && k > 0.3) { this._fuse(p, 0.08 + R() * 0.3 + d * 0.02, by); }
      const parts = this.wake(p, true)
      for (const q of parts || [p]) {
        const c = q.body
        c.vx += dx * l * dv; c.vy += (dy * l * 0.55 + 0.45) * dv; c.vz += dz * l * dv
        // several blasts at once do not add up to a cannon
        const v = Math.hypot(c.vx, c.vy, c.vz), top = Math.max(13, dv)
        if (v > top) { const f = Math.min(top, 15) / v; c.vx *= f; c.vy *= f; c.vz *= f }
        c.wx += (R() - 0.5) * dv * 1.3; c.wy += (R() - 0.5) * dv; c.wz += (R() - 0.5) * dv * 1.3
      }
    }
  }

  // an explosion: fire, noise, damage, people off their feet, props through the air. Host decides.
  explode(pos, power = 1, by = null) {
    if (!this.on) return
    const g = this.game
    if (!g.isHost) return
    g.sysSend('props', { k: 'x', p: [pos.x, pos.y, pos.z].map(r2), w: r2(power), by: by?.id ?? null })
    this._bang(pos, power)
    const reach = 6.5 * Math.sqrt(power)
    for (const t of [...g.targets()]) {
      if (!t.alive) continue
      const d = Math.hypot(t.pos.x - pos.x, t.pos.y + 0.8 - pos.y, t.pos.z - pos.z)
      if (d > reach * 1.35) continue
      const dir = new THREE.Vector3(t.pos.x - pos.x, 0, t.pos.z - pos.z).normalize()
      if (d < reach && !t.vehicle && !(by && t !== by && !g.canHurt(by, t))) g.hurt(t, 120 * power * (1 - d / reach) * (this._sheltered(pos, t) ? 0.35 : 1), { by, dir, zone: 'torso', weapon: 'explosion' })
      if (t.vehicle || t.isPlayer) continue
      const k = 8 * Math.sqrt(power) * (1 - d / (reach * 1.5))
      if (t.alive && k > 1.5) g.knockDown(t, _a.set(dir.x * k, 2 + k * 0.4, dir.z * k))
    }
    for (const v of g.vehicles.list) {
      const d = v.pos.distanceTo(pos)
      if (d < reach) g.hurtVehicle(v, 700 * power * (1 - d / reach), by)
    }
    g.npcs.makeNoise(pos.x, pos.z, by)
    const crowd = g.systems.get('peds')
    crowd?.incident?.('fire', pos.x, pos.y, pos.z, 25, by)
    this._blast(pos.x, pos.y, pos.z, power, by)
  }

  // turns a loose mesh (a car door, a wheel) into a tumbling object. The mesh is moved, never copied; it is removed
  // from the scene after `life` seconds. Local to this machine.
  adopt(mesh, pos = null, vel = null, { spin = null, mass = 14, life = 40, mat = 'sheet', by = null, size = null, dispose = null, round = false } = {}) {
    if (!this.on || !mesh) return null
    mesh.updateWorldMatrix(true, true)
    const q = new THREE.Quaternion(), s = new THREE.Vector3(), p0 = new THREE.Vector3()
    mesh.matrixWorld.decompose(p0, q, s)
    const inv = mesh.matrixWorld.clone().invert(), b = new THREE.Box3()
    // a car part shares the car's geometry, so its own size has to be told; its origin is its middle
    if (size) b.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(size.x, size.y, size.z))
    else mesh.traverse(o => { if (!o.geometry) return; o.geometry.computeBoundingBox(); b.union(_box.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))) })
    if (b.isEmpty()) return null
    const mid = b.getCenter(new THREE.Vector3()).multiply(s), h = b.getSize(new THREE.Vector3()).multiply(s).multiplyScalar(0.5)
    const p = new Prop(this.dyn++, 'plank', 0xffffff)
    p.K = { ...KINDS.barrel, id: 'part', mass, mat, hold: null, solid: false, ns: 0, root: 0 }
    p.kind = 'part'
    const H = [Math.max(0.04, h.x), Math.max(0.04, h.y), Math.max(0.04, h.z)]
    p.loose = true
    // a wheel turns about its x axis: a ring of points lets it roll
    p.body = new Body({ shape: BOX, h: H, mass, mat, pts: round ? Array.from({ length: 24 }, (_, i) => [i & 1 ? H[0] : -H[0], Math.sin((i >> 1) * 0.5236) * H[1], Math.cos((i >> 1) * 0.5236) * H[2]]).flat() : null, floats: mat === 'rubber' })
    p.body.prop = p
    if (pos) p0.set(pos.x, pos.y, pos.z)
    const c = mid.clone().applyQuaternion(q).add(p0)
    p.mesh = mesh; p.mid = mid; p.until = this.game.time + life; p.local = true; p.dispose = dispose
    this.game.scene.add(mesh)
    mesh.scale.copy(s)
    Object.assign(p.body, { x: c.x, y: c.y, z: c.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w })
    if (vel) { p.body.vx = vel.x; p.body.vy = vel.y; p.body.vz = vel.z }
    p.body.wx = spin?.x ?? (R() - 0.5) * 8; p.body.wy = spin?.y ?? (R() - 0.5) * 6; p.body.wz = spin?.z ?? (R() - 0.5) * 8
    p.body.turn()
    p.by = by; p.byT = this.game.time
    this.byId.set(p.id, p)
    this.parts.push(p)
    if (this.parts.length > 16) this.remove(this.parts[0], true)
    this.wake(p)
    return p
  }

  // the closest object within radius, or null; filter(prop) may leave some out
  nearest(pos, radius = 2, filter = null) {
    let best = null, bd = radius
    if (this.on) for (const p of this._within(pos.x, pos.y, pos.z, radius)) {
      const d = Math.hypot(p.body.x - pos.x, p.body.y - pos.y, p.body.z - pos.z)
      if (d < bd && !p.held && (!filter || filter(p))) { bd = d; best = p }
    }
    return best
  }

  // ==== keeping them =================================================================================================
  _lift(kind) { const K = KINDS[kind]; return K.at ? K.at[1] : K.h[1] }

  _make(id, kind, x, y, z, yaw, tint = 0xffffff) {
    const p = new Prop(id, kind, tint)
    p.body.place(x, y, z, yaw)
    this.byId.set(id, p)
    return p
  }

  // props of a chunk: first the plan, then standing them on the ground a few at a time
  _chunkStep() {
    const q = this.queue[0]
    if (!q) return
    const c = q.c, g = this.game, w = g.world
    if (!g.room('props')) return
    const base = ((c.cx + 64) * 128 + c.cz + 64) * 128
    if (c.state !== 2 || !c.colliders) { this.queue.shift(); return }
    if (!q.step) {
      const work = q.work ||= scatter(g.streetlife.grid, c), end = performance.now() + 1
      let step
      do step = work.next(); while (!step.done && performance.now() < end)
      if (!step.done) return
      q.e = { c, defs: new Map(), items: new Map() }
      this.chunks.set(c, q.e)
      q.plan = step.value
      let n = 0
      for (const it of c.items) {
        const T = TYPES[it.type]
        if (KINDS[it.type] && n < 128 - FURN) this._furnish(q.e, it, base + FURN + n)
        n++
        for (const s of T.panes || []) q.plan.push({ pane: s, it })
      }
      q.step = 1; q.i = 0
      return
    }
    // only the city itself counts as ground, or a stack would depend on what happened to be standing already
    w.bare = true
    try { this._place(q, base) } finally { w.bare = false }
    if (q.i >= q.plan.length) this.queue.shift()
  }

  _place(q, base) {
    const g = this.game, w = g.world, end = performance.now() + 1
    for (let k = 0; k < 7 && q.i < q.plan.length && performance.now() < end; k++, q.i++) {
      if (q.i >= FURN) { q.i = q.plan.length; break }
      const d = q.plan[q.i], id = base + q.i
      if (d.pane) {
        const [pw, ph, pd, lx, ly, lz] = d.pane, s = Math.sin(d.it.yaw), co = Math.cos(d.it.yaw), side = pw < pd
        this._define(q.e, id, { kind: 'pane', x: d.it.x + lx * co + lz * s, y: d.it.y + ly, z: d.it.z - lx * s + lz * co, yaw: d.it.yaw + (side ? Math.PI / 2 : 0), tint: 0xffffff, h: [(side ? pd : pw) / 2, ph / 2, 0.015], of: d.it })
        continue
      }
      const guess = g.nav.heightAt(d.x, d.z)
      if (guess === null) continue
      const gr = w.ground(d.x, d.z, guess + 1.6, 3.4, _hit)
      if (!gr || gr.normal.y < 0.94 || Math.abs(gr.y - guess) > 1.2) continue
      const y = gr.y, K = KINDS[d.kind]
      if (K.wall) { // prop pack: a dumpster slides back until it stands against its wall, or is not there at all
        const s = Math.sin(d.yaw), c = Math.cos(d.yaw), hit = w.raycast(_v.set(d.x + s * 0.6, y + 0.5, d.z + c * 0.6), _d.set(-s, 0, -c), 3.4, _hit)
        if (!hit || Math.abs(hit.normal.y) > 0.3 || hit.normal.x * s + hit.normal.z * c < 0.9) continue
        const back = hit.distance - 0.6 - K.h[2] - 0.1
        d.x -= s * back; d.z -= c * back
      }
      const r = Math.hypot(K.h[0], K.h[2]) * (K.small ? 1 : 0.95) + 0.04
      let ok = true
      if (!d.up) for (let i = 0; i < 4 && ok; i++) { const a = K.wall ? d.yaw + (i > 1 ? Math.PI : 0) + (i & 1 ? 1 : -1) * Math.atan2(K.h[0], K.h[2]) : d.yaw + 0.785 + i * 1.571; _d.set(Math.sin(a), 0, Math.cos(a)); if (w.raycast(_v.set(d.x, y + Math.min(0.5, K.h[1]) + 0.05, d.z), _d, r, _hit)) ok = false; else if (!K.small) { const h = w.ground(d.x + _d.x * r * 0.8, d.z + _d.z * r * 0.8, y + 0.4, 1, _hit); if (!h || Math.abs(h.y - y) > 0.05) ok = false } }
      // a thing on top of another needs the one below
      else if (d.up < 0.8 && K.id !== 'bottle') { ok = false; for (const o of this._within(d.x, y + 0.2, d.z, 0.7)) if (Math.hypot(o.body.x - d.x, o.body.z - d.z) < 0.5) ok = true }
      if (ok) this._define(q.e, id, { kind: d.kind, x: d.x, y: y + d.up + this._lift(d.kind), z: d.z, yaw: d.yaw, tint: d.tint })
    }
  }

  _define(e, id, def) { e.defs.set(id, def); this._birth(e, id, def) }

  _birth(e, id, def) {
    const m = this.mods.get(id)
    if (m && !m.s) return
    const p = this._make(id, def.kind, def.x, def.y, def.z, def.yaw, def.tint)
    p.chunk = e; p.home = def
    if (def.h) { const b = p.body = new Body({ h: def.h, mass: 14, mat: 'glass' }); b.prop = p; b.ns = 6; b.place(def.x, def.y, def.z, def.yaw) }
    if (m) this._apply(p, m.s)
    this.stock.show(p)
    this._settle(p)
  }

  // furniture that is still standing in its place: drawn and kept solid by streetlife, known here so it can be hit
  _furnish(e, it, id) {
    const K = KINDS[it.type], s = Math.sin(it.yaw), c = Math.cos(it.yaw), m = this.mods.get(id)
    e.items.set(id, it)
    const p = this._make(id, it.type, it.x + K.at[0] * c + K.at[2] * s, it.y + K.at[1], it.z - K.at[0] * s + K.at[2] * c, it.yaw, it.tint)
    p.chunk = e; p.item = it; p.home = { kind: it.type, item: it, x: p.body.x, y: p.body.y, z: p.body.z, yaw: it.yaw, tint: it.tint }
    if (m) {
      this.game.streetlife.take(it)
      p.item = null
      if (!m.s) { this.byId.delete(id); return }
      this._apply(p, m.s)
      this.stock.show(p)
    }
    this._settle(p)
  }

  _apply(p, s) { const b = p.body; b.x = s[0] / 100; b.y = s[1] / 100; b.z = s[2] / 100; b.qx = s[3] / 1000; b.qy = s[4] / 1000; b.qz = s[5] / 1000; b.qw = s[6] / 1000; if (s.length > 7) { const was = p.look; p.dent = s[7] & 3; if (!(s[7] & 4)) p.loose = true; if (was !== p.look && p.slot >= 0) this.stock.relook(p, was) } const l = Math.hypot(b.qx, b.qy, b.qz, b.qw) || 1; b.qx /= l; b.qy /= l; b.qz /= l; b.qw /= l; b.turn() }

  _chunkDown(c) {
    const e = this.chunks.get(c)
    this.queue = this.queue.filter(q => q.c !== c)
    if (!e) return
    this.chunks.delete(c)
    for (const p of [...this.byId.values()]) if (p.chunk === e) this.remove(p, true)
    for (const id of [...e.defs.keys(), ...e.items.keys()]) if (!this.byId.has(id)) this._forget(id)
  }

  _forget(id) { this.mods.delete(id); for (let i = 0; i < 4; i++) this.mods.delete(PARTS + id * 4 + i) }

  // take a prop out of everything
  remove(p, quiet = false) {
    if (p.gone) return
    p.gone = true
    const loose = p.held
    if (p.held || p.towed) this.hands.lost(p)
    if (loose) { /* in somebody's hands: neither resting nor moving */ } else if (p.body.asleep) this._unrest(p); else this.solver.drop(p.body)
    this.stock.hide(p)
    if (p.mesh) this._unmesh(p)
    this.byId.delete(p.id)
    if (!quiet && !p.local && this.game.isHost) { if (p.home) this.mods.set(p.id, { t: this.game.time, s: null }); this.game.sysSend('props', { k: 'd', id: p.id }) }
  }
  _unmesh(p) { this.game.scene.remove(p.mesh); p.dispose?.(); p.mesh = null; const i = this.parts.indexOf(p); if (i >= 0) this.parts.splice(i, 1) }

  // ---- at rest: in the lookup grid and in the world's collision -------------------------------------------------------
  _settle(p) {
    const b = p.body
    b.asleep = true; b.still = 0
    if (p.loose) { if (b.root > 0) uproot(b) } else plant(b, p.root || p.K.root)
    p.up = b.R[4] > 0.8
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0
    b.turn()
    this.game.physics.release(b)
    p.cell = key(b.x, b.z)
    let l = this.grid.get(p.cell)
    if (!l) this.grid.set(p.cell, l = [])
    l.push(p)
    if (p.K.solid !== false && !p.item && (!p.mesh || p.fix)) {
      const k = Math.floor(b.x / AREA) * 4096 + Math.floor(b.z / AREA)
      let a = this.areas.get(k)
      if (!a) this.areas.set(k, a = { list: new Set(), col: null })
      a.list.add(p); p.area = a
      this.stale.add(a)
    }
    if (p.fix) this.fixtures.shape(p)
    if (p.mesh) this._pose(p); else this.stock.write(p)
  }
  _unrest(p) {
    const l = this.grid.get(p.cell)
    if (l) { const i = l.indexOf(p); if (i >= 0) { l[i] = l[l.length - 1]; l.pop() } if (!l.length) this.grid.delete(p.cell) }
    const a = p.area
    if (a) {
      a.list.delete(p); p.area = null
      if (p.len && a.col) { const v = a.col.geometry.attributes.position.array; for (let i = p.from + 1; i < p.from + p.len; i += 3) v[i] -= 1000 }
      p.len = 0
      if (!a.list.size) this.stale.add(a)
    }
  }
  _liftArea(a) { if (a.col) { this.game.world.removeCollider(a.col); a.col.geometry.dispose(); a.col = null } }
  _rebuild() {
    if (this.stale.size && !this.game.room('hulls', 3)) return
    for (const a of this.stale) {
      this.stale.delete(a)
      this._liftArea(a)
      const pos = []
      for (const p of a.list) { p.from = pos.length; hull(pos, p); p.len = pos.length - p.from }
      if (pos.length) { a.col = solid(new Float32Array(pos), 'props'); a.col.props = true; this.game.world.colliders.push(a.col) } else for (const [k, v] of this.areas) if (v === a) this.areas.delete(k)
      return
    }
  }

  // set in motion. Furniture leaves its place, a cafe set falls into its parts (returned as a list).
  wake(p, force = false) {
    const b = p.body
    if (p.gone || p.held) return null
    if (!b.asleep) { b.still = 0; b.awakeT = Math.min(b.awakeT, 2); return null }
    if (b.root > 0) { if (!force) return null; p.loose = true; uproot(b); if (p.fix) this.fixtures.broke(p) }
    if (p.K.glass) { this.smash(p, 0, 0, 0); return null }
    const S = this.game.streetlife
    this._unrest(p)
    if (p.fix) this.fixtures.lift(p)
    if (p.item) {
      const it = p.item
      p.item = null
      S.take(it)
      for (const q of [...this.byId.values()]) if (q.kind === 'pane' && q.home?.of === it) this.smash(q, b.vx, b.vy, b.vz)
      if (p.K.parts) return this._fallApart(p, it)
      if (p.K.spill && R() < 0.8 && this.game.isHost) for (let i = 0; i < 2; i++) this.spawn(R() < 0.6 ? 'can' : 'bottle', b.x + (R() - 0.5) * 0.3, b.y + 0.55, b.z + (R() - 0.5) * 0.3, { vel: { x: (R() - 0.5) * 2, y: 1.5, z: (R() - 0.5) * 2 }, tint: it.tint })
      this.stock.show(p)
    }
    if (p.K.id === 'hydrant' && p.home && !p.wet) { p.wet = true; this.water.add(p.home.x, p.home.y - 0.35, p.home.z) }
    b.cx0 = 1; b.cx1 = 0
    this.solver.add(b)
    p.mine = !this.game.isHost
    this._above(b)
    return null
  }

  // whatever rests on something that moves has to find new support
  _above(b) {
    const near = this._list || (this._list = [])
    near.length = 0
    this._near(b, near)
    for (const o of near.slice()) if (o.asleep && !(o.root > 0) && o.y - o.ay > b.y - 0.1 && o.y - o.ay < b.y + b.ay + 0.12 && Math.abs(o.x - b.x) < o.ax + b.ax && Math.abs(o.z - b.z) < o.az + b.az) this.wake(o.prop)
  }

  _fallApart(p, it) {
    this.byId.delete(p.id); p.gone = true
    this.mods.set(p.id, { t: this.game.time, s: null })
    const s = Math.sin(it.yaw), c = Math.cos(it.yaw), out = []
    p.K.parts.forEach(([kind, lx, lz, turn], i) => {
      const q = this._make(PARTS + p.id * 4 + i, kind, it.x + lx * c + lz * s, it.y + this._lift(kind), it.z - lx * s + lz * c, it.yaw + turn, kind === 'shade' ? it.tint : 0xffffff)
      q.chunk = p.chunk
      q.home = { kind, part: it, x: q.body.x, y: q.body.y, z: q.body.z, yaw: it.yaw + turn, tint: q.tint }
      q.body.asleep = true
      q.body.vx = p.body.vx; q.body.vy = p.body.vy; q.body.vz = p.body.vz
      this.stock.show(q)
      b0(q.body)
      this.wake(q)
      out.push(q)
    })
    return out
  }

  // ---- questions --------------------------------------------------------------------------------------------------------
  _near(b, out) {
    const x0 = Math.floor((b.x - b.ax - 1.2) / CELL), x1 = Math.floor((b.x + b.ax + 1.2) / CELL), z0 = Math.floor((b.z - b.az - 1.2) / CELL), z1 = Math.floor((b.z + b.az + 1.2) / CELL)
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = this.grid.get((i + 4096) * 16384 + j + 4096); if (l) for (const p of l) if (b.car || !(p.K.struct && p.item)) out.push(p.body) }
  }
  // everything within r of a point, asleep or awake; the list is reused
  _within(x, y, z, r) {
    const out = this._found || (this._found = [])
    out.length = 0
    const x0 = Math.floor((x - r - 1) / CELL), x1 = Math.floor((x + r + 1) / CELL), z0 = Math.floor((z - r - 1) / CELL), z1 = Math.floor((z + r + 1) / CELL)
    const test = (p) => { const b = p.body; if (Math.abs(b.x - x) < r + b.ax && Math.abs(b.y - y) < r + b.ay && Math.abs(b.z - z) < r + b.az) out.push(p) }
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = this.grid.get((i + 4096) * 16384 + j + 4096); if (l) l.forEach(test) }
    for (const b of this.solver.awake) if (b.prop) test(b.prop)
    return out.slice()
  }

  // ==== contacts with cars and people ================================================================================
  _gather(dt) {
    const g = this.game, awake = this.solver.awake, eye = g.player.pos
    this.people.length = 0
    const all = g.targets()
    this.tick = (this.tick || 0) + 1
    for (let i = 0; i < all.length; i++) {
      const t = all[i]
      if (!t.alive || t.vehicle || t.downT || !t.vis.root.visible && t !== g.player) continue
      let near = false
      for (const b of awake) if ((b.x - t.pos.x) ** 2 + (b.z - t.pos.z) ** 2 < 6) { near = true; break }
      if (near) this.people.push(t)
      const sp = Math.hypot(t.vel.x, t.vel.z)
      if (sp > 0.7 && (t.isPlayer || (i + this.tick) % 4 === 0) && (t.pos.x - eye.x) ** 2 + (t.pos.z - eye.z) ** 2 < 2500) this._stepInto(t, sp)
    }
  }
  _byPlayer(p, r) { for (const q of this.game.playerList()) if ((q.pos.x - p.x) ** 2 + (q.pos.z - p.z) ** 2 < r * r) return true; return false }

  // feet and hips against resting things: light ones give way
  _stepInto(t, sp) {
    const x = t.pos.x + t.vel.x * 0.05, y = t.pos.y, z = t.pos.z + t.vel.z * 0.05, most = t.isPlayer ? 14 : 5
    const l = this._list || (this._list = [])
    l.length = 0
    const x0 = Math.floor((x - 1) / CELL), x1 = Math.floor((x + 1) / CELL), z0 = Math.floor((z - 1) / CELL), z1 = Math.floor((z + 1) / CELL)
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const q = this.grid.get((i + 4096) * 16384 + j + 4096); if (q) for (const p of q) if (p.body.mass <= most && !p.item && !p.K.glass) l.push(p.body) }
    for (const b of l.slice()) {
      if (b.y + b.ay < y + 0.03 || b.y - b.ay > y + 1.5) continue
      const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz)
      if (d > Math.max(b.ax, b.az) + 0.42 || dx * t.vel.x + dz * t.vel.z < 0 || b.asleep && gap(b, x, z) > 0.36) continue
      const p = b.prop
      if (p.K.small && !(R() < 0.6 && t.isPlayer)) continue
      this._blame(p, t)
      this.wake(p)
      if (b.mass < 3) { const k = Math.min(1.25, 0.5 + sp * 0.14) * (p.K.small ? 0.8 : 1); b.vx += t.vel.x * k; b.vz += t.vel.z * k; b.vy += p.K.small ? 0.5 : 0.8; b.wx += t.vel.z * 2; b.wz -= t.vel.x * 2 }
    }
  }

  // contacts for one awake body that the solver cannot find by itself
  _extra(b, s) {
    for (const t of this.people) {
      if (b.prop.skip === t && this.game.time < b.prop.skipT) continue
      const dx = b.x - t.pos.x, dz = b.z - t.pos.z
      if (dx * dx + dz * dz > (b.rad + 0.4) ** 2 || Math.abs(b.y - t.pos.y - 0.9) > b.rad + 1) continue
      this._person(b, t, s)
    }
  }

  _person(b, t, s) {
    const Q = b.R, r = 0.33, drag = b.prop.towed === t
    let bd = 1e9, bx = 0, by = 0, bz = 0, nx = 0, ny = 0, nz = 0
    for (let k = 0; k < 4; k++) {
      const x = t.pos.x - b.x, y = t.pos.y + 0.33 + k * 0.42 - b.y, z = t.pos.z - b.z
      const lx = Q[0] * x + Q[3] * y + Q[6] * z, ly = Q[1] * x + Q[4] * y + Q[7] * z, lz = Q[2] * x + Q[5] * y + Q[8] * z
      const cx = clamp(lx, -b.hx, b.hx), cy = clamp(ly, -b.hy, b.hy), cz = clamp(lz, -b.hz, b.hz), ex = cx - lx, ey = cy - ly, ez = cz - lz, d = Math.hypot(ex, ey, ez)
      if (d >= bd) continue
      bd = d
      if (d < 1e-4) { const l = Math.hypot(x, z) || 1; nx = -x / l; ny = 0; nz = -z / l; bx = t.pos.x; by = b.y; bz = t.pos.z; continue }
      nx = (Q[0] * ex + Q[1] * ey + Q[2] * ez) / d; ny = (Q[3] * ex + Q[4] * ey + Q[5] * ez) / d; nz = (Q[6] * ex + Q[7] * ey + Q[8] * ez) / d
      bx = b.x + Q[0] * cx + Q[1] * cy + Q[2] * cz; by = b.y + Q[3] * cx + Q[4] * cy + Q[5] * cz; bz = b.z + Q[6] * cx + Q[7] * cy + Q[8] * cz
    }
    if (bd >= r) return
    const rel = (b.vx - t.vel.x) * nx + (b.vy - t.vel.y) * ny + (b.vz - t.vel.z) * nz, own = Math.hypot(b.vx, b.vy, b.vz), sp = Math.hypot(t.vel.x, t.vel.z)
    const flying = own > 3 && own > sp + 1
    const c = s.contact(b, null, bx, by, bz, nx, ny, nz, r - bd, 0.25, 0.1, t.vel.x, 0, t.vel.z, flying ? Infinity : 420 * s.h)
    c.who = t.bulk ||= Object.assign(new Body({ shape: CYL, h: [0.25, 0.88, 0.25], mass: 78, mat: 'flesh' }), { actor: t })
    c.matB = 'flesh'
    if (rel < -3.2 && flying) this._bonk(b.prop, t, -rel, c)
    // too heavy or wedged: it is the person who gives way
    if (!drag && !flying && r - bd > 0.03 && Math.abs(ny) < 0.8) {
      const k = b.mass / (b.mass + 22) * (r - bd) * 0.6
      if (t === this.game.player) { this.shoveX -= nx * k; this.shoveZ -= nz * k } else if (this.game.isHost && !t.isPlayer && !t.sit) { t.pos.x -= nx * k * 0.5; t.pos.z -= nz * k * 0.5 }
    }
  }

  // something flew into somebody
  _bonk(p, t, speed, c) {
    const g = this.game, now = g.time, m = p.body.mass
    if (now < p.hurtT || p.by === t && now - p.byT < 0.6) return
    const blow = Math.sqrt(m) * speed
    if (blow < 5) return
    p.hurtT = now + 0.5
    if (!g.isHost) return
    const by = p.by && now - p.byT < 5 ? p.by : null
    const dir = new THREE.Vector3(-c.nx, 0, -c.nz).normalize()
    if (!by || g.canHurt(by, t)) g.hurt(t, clamp((p.K.hurt ? 6 : 0) + (blow - 4) * 1.05, 2, 65), { by, dir, zone: p.body.y > t.pos.y + 1.55 ? 'head' : 'torso', weapon: 'object' })
    if (!t.isPlayer && t.alive && (blow > 24 || R() < blow / 40)) g.knockDown(t, _a.copy(dir).multiplyScalar(clamp(blow / 7, 2, 6)).setY(1.4))
    else if (t === g.player && blow > 30 && !g.local.mover.scripted) g.local.mover.ragdoll(new THREE.Vector3(dir.x * 3, 1.5, dir.z * 3))
    g.events.emit('propHit', { target: t, prop: p, by, speed })
  }

  _blame(p, who) { if (who) { p.by = who; p.byT = this.game.time } }

  // ==== what a blow does ================================================================================================
  // what gave way in the last step (props/strength.js); done once the step is over
  _gave(b, what, J, c) {
    if (what === 'wake' && !b.prop.gone) { this.wake(b.prop); return }
    const s = c.a === b ? 1 : -1, o = c.a === b ? c.b : c.a
    this.gave.push({ b, what, J, x: c.nx * s, z: c.nz * s, px: c.px, py: c.py, pz: c.pz, v: -c.v0, o: o || null, vx: o ? o.vx : 0, vy: o ? o.vy : 0, vz: o ? o.vz : 0 })
  }
  _give() {
    if (!this.gave.length) return
    for (const { b, what, J, x, z, v, o, vx, vy, vz } of this.gave.splice(0)) {
      const p = b.prop
      if (p.gone || p.held) continue
      if (o?.car) this._blame(p, o.car.driver); else if (o?.prop?.by && this.game.time - o.prop.byT < 6) { p.by = o.prop.by; p.byT = o.prop.byT }
      if (what === 'bend') this._bend(p, J, x, z)
      else if (what === 'loose') { this._loosen(p, J, x, z, o); this.wake(p) } else if (p.kind === 'fuel') this._fuse(p, 0.05, p.by)
      else if (this.game.isHost || p.local) this.smash(p, o ? vx * 0.55 : b.vx * 0.4, Math.max(0.5, vy * 0.4), o ? vz * 0.55 : b.vz * 0.4, false, { J, v, o })
      else if (p.K.glass) this.smash(p, vx * 0.55, 0.5, vz * 0.55, false, { J, v, o })
    }
  }

  // torn off its foot by a blow along (x, z)
  _loosen(p, J, x, z, other = null) {
    const b = p.body
    if (!(b.root > 0)) return
    const foot = { x: b.x - b.R[1] * b.hy, y: b.y - b.R[4] * b.hy, z: b.z - b.R[7] * b.hy }
    p.loose = true
    uproot(b)
    contacts.emit({ kind: 'break', a: b, b: other?.car || other?.prop ? other : null, matB: other?.mat || 'concrete', pos: foot, normal: { x, y: 0, z }, speed: J / b.mass, impulse: J, energy: Math.min(4000, J * J / b.mass * 0.05) })
    if (b.mat === 'metal') this.game.fx?.spark(_v.set(foot.x, foot.y + 0.1, foot.z), _d.set(x, 0.5, z).normalize())
    if (p.fix) this.fixtures.broke(p)
  }

  // it held, but it will never stand straight again: leans away about its foot
  _bend(p, J, x, z) {
    const b = p.body, slim = b.hy > 2.4 * Math.max(b.hx, b.hz) || p.kind.startsWith('fix_')
    if (!slim || p.item || p.fix?.tree || !this.game.isHost && !p.mine && this.game.net) return
    const l = Math.hypot(x, z) || 1, was = Math.acos(clamp(b.R[4], -1, 1)), a = Math.min(leanOf(J, b.root), 0.75 - was)
    p.root = b.root * 0.8
    if (a < 0.02) return
    if (p.fix) this.fixtures.lift(p)
    const root = p.root, fx = b.x - b.R[1] * b.hy, fy = b.y - b.R[4] * b.hy, fz = b.z - b.R[7] * b.hy
    this._unrest(p)
    // turn about the level axis across the blow
    const s = Math.sin(a / 2), ax = z / l * s, az = -x / l * s, w = Math.cos(a / 2), { qx, qy, qz, qw } = b
    b.qx = w * qx + ax * qw - az * qy; b.qy = w * qy + az * qx - ax * qz; b.qz = w * qz + ax * qy + az * qw; b.qw = w * qw - ax * qx - az * qz
    b.turn()
    b.x = fx + b.R[1] * b.hy; b.y = fy + b.R[4] * b.hy; b.z = fz + b.R[7] * b.hy
    b.turn(); b.keep()
    contacts.emit({ kind: 'crumple', a: b, matB: 'sheet', pos: { x: fx, y: fy + 0.4, z: fz }, speed: J / b.mass, impulse: J, energy: Math.min(1500, J * 0.4) })
    this._settle(p); b.root = root
    this._rested(p)
  }

  // sheet metal keeps the dent
  _dented(p, v) {
    if (p.dent > 1 || p.item || p.fix || p.local || p.slot < 0 || v < (p.dent ? 9 : 5.5)) return
    const was = p.look
    p.dent = v > 12 ? 2 : p.dent + 1
    this.stock.relook(p, was)
    const b = p.body
    contacts.emit({ kind: 'crumple', a: b, pos: b, speed: v, impulse: v * b.mass, energy: v * v * b.mass * 0.2 })
  }

  // what others in the city make of a blow: they hear it and look; dust and sparks fly. The sound itself is audio/impacts.js
  _heard(e) {
    for (const [b, o, dv] of [[e.a, e.b, e.dvA], [e.b, e.a, e.dvB]]) {
      const p = b?.prop
      if (!p || p.gone || !p.kind || e.remote) continue
      const g = this.game, now = g.time, m = b.mass, q = o?.prop
      if (o?.car) this._blame(p, o.car.driver)
      else if (q) { if (q.by && now - q.byT < 6 && !(now - p.byT < 1)) { p.by = q.by; p.byT = q.byT } }
      if (b.mat === 'sheet' && dv > 5.5) this._dented(p, dv)
      if (now < p.soundT || e.speed < 1) continue
      p.soundT = now + 0.13
      const M = MATERIALS[b.mat] || MATERIALS.wood, loud = clamp((e.speed - 0.7) * Math.pow(m, 0.22) / 11, 0, 1) * (1 - 0.6 * M.soft)
      if (loud < 0.04 || !this._byPlayer(b, 60)) continue
      _v.set(e.pos.x, e.pos.y, e.pos.z)
      if (e.speed > 3.5 && m > 1 && M.dust) g.fx.burst(_v, Math.min(5, 1 + Math.round(e.speed * 0.5)), 1.2, 0.5, 0.12, M.dust, { gravity: 3, alpha: 0.5, grow: 0.3 })
      if (!M.dust && b.mat !== 'flesh' && e.speed > 5) g.fx.spark(_v, _d.set(e.normal.x, e.normal.y, e.normal.z))
      if (g.isHost && loud > 0.12) {
        g.events.emit('noise', { x: e.pos.x, z: e.pos.z, by: p.by && now - p.byT < 8 ? p.by : null, loudness: loud, kind: 'object' })
        g.npcs.heard?.(e.pos.x, e.pos.z, 10 + loud * 26)
      }
    }
  }

  // someone resting is knocked by an awake neighbour
  _nudged(p, c) {
    if (!p || p.gone) return
    const dv = c.jn * p.body.im, by = c.a.prop
    if (by?.by && this.game.time - by.byT < 6) { p.by = by.by; p.byT = by.byT }
    if (p.body.root > 0 || dv < 0.02) return
    this.wake(p)
  }

  _shot({ by, from, to, weapon }) {
    if (!this.on) return
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, len = Math.hypot(dx, dy, dz) || 1
    let hit = null, best = 1e9
    for (const p of this._within(to.x, to.y, to.z, 0.25)) { const d = Math.max(0, gap(p.body, to.x, to.z)) + Math.max(0, Math.abs(p.body.y - to.y) - p.body.ay); if (d < best && d < 0.16) { best = d; hit = p } }
    // things in the air are not in the world's collision
    if (!hit) for (const b of this.solver.awake) { if (!b.prop) continue; const t = clamp(((b.x - from.x) * dx + (b.y - from.y) * dy + (b.z - from.z) * dz) / (len * len), 0, 1); if (Math.hypot(from.x + dx * t - b.x, from.y + dy * t - b.y, from.z + dz * t - b.z) < b.min + 0.05) { hit = b.prop; break } }
    if (!hit) return
    const power = clamp((weapon?.dmg || 20) / 22, 0.6, 3.5) * (weapon?.pellets ? 3 : 1)
    this._tell({ k: 'q', id: hit.id, p: [to.x, to.y, to.z].map(r2), v: [dx / len, dy / len, dz / len].map(r2), w: r2(power) })
    this._bullet(hit, to, dx / len, dy / len, dz / len, power, by)
  }
  _bullet(p, at, dx, dy, dz, power, by) {
    if (p.K.mat === 'wood') this.game.audio?.play('impact:wood', { pos: { x: at.x, y: at.y, z: at.z } }) // nv-audio
    this._blame(p, by)
    if (p.K.glass || p.kind === 'bottle') return this.smash(p, dx * 3, 0.5, dz * 3)
    if (p.K.hp) { p.hp -= 12 * power; if (p.hp <= 0) this._fuse(p, 0.02, by) }
    if (p.kind === 'hydrant' || p.K.struct) return
    if (p.K.ns && p.K.mat === 'wood' && p.body.mass < 20) { p.wear = (p.wear || 0) + power; if (p.wear > 4) return this.smash(p, dx * 3, 1, dz * 3); this.debris.splinter(at.x, at.y, at.z, 0.03, 0.03, 0.03, 3, 0.12, -dx * 2, 1, -dz * 2, WOODS, 1.5) }
    if (p.body.root > 0) return
    this.wake(p)
    if (p.body.asleep || p.gone) return
    p.body.push(at.x, at.y, at.z, dx * 9 * power, dy * 9 * power + 2 * power, dz * 9 * power)
  }

  // break: into shards, planks, litter or fire
  smash(p, vx = 0, vy = 0, vz = 0, told = false, how = null) {
    if (p.gone) return
    const g = this.game, b = p.body, K = p.K
    if (!told) this._tell({ k: 'b', id: p.id, v: [vx, vy, vz].map(r2) })
    if (p.kind === 'fuel') { this._fuse(p, 0.02, p.by); return }
    const pos = new THREE.Vector3(b.x, b.y, b.z), seen = this._byPlayer(b, 80), J = how?.J || b.ns || b.mass * 6, M = MATERIALS[K.mat] || MATERIALS.wood
    if (p.fix) this.fixtures.lift(p)
    contacts.emit({ kind: K.mat === 'glass' ? 'shatter' : 'break', a: b, b: how?.o?.prop || how?.o?.car ? how.o : null, matB: how?.o?.mat || 'concrete', pos, speed: how?.v || J / b.mass, impulse: J, energy: Math.min(3000, 0.5 * J * (how?.v || 4)), remote: told })
    const item = p.item
    if (item) { p.item = null; g.streetlife.take(item); for (const q of [...this.byId.values()]) if (q.kind === 'pane' && q.home?.of === item) this.smash(q, vx, vy, vz, true) }
    if (K.parts) { this._unrest(p); this._fallApart(p, item); return }
    if (seen) {
      const D = this.debris, v = b.hx * b.hy * b.hz * 8, long = Math.max(b.hx, b.hy, b.hz) * 2
      if (K.glass) { const n = b.R; D.sheet(b.x, b.y, b.z, b.hx * 2, b.hy * 2, n[2], n[8], vx, vy, vz) } else if (M.breaks === 'shatter') D.crumbs(b.x, b.y, b.z, 12, 0.045, vx, vy, vz, 0x6fbf7c)
      else if (M.breaks === 'splinter') {
        D.along(b, K.bits || 6 + Math.min(12, Math.round(v * 34)), Math.min(1.1, long * 0.75), vx, vy, vz, K.from || K.bits ? [0xf7f5ef, 0x9a6a3e, 0xcfcabb] : WOODS)
        g.fx.burst(pos, 6, 1.8, 0.8, 0.35, 0xb9a27c, { alpha: 0.4, grow: 0.8, gravity: 1 })
        if (p.kind === 'fruit') D.splinter(b.x, b.y, b.z, 0.2, 0.1, 0.2, 10, 0.07, vx, vy + 1, vz, [p.tint], 3)
      } else if (M.breaks === 'chunk') { D.chunks(b, 7 + Math.min(12, Math.round(v * 20)), Math.min(0.3, long * 0.16), vx, vy, vz, [0xb9b4aa, 0x9d988e, 0xc9c5bc]); g.fx.burst(pos, 12, 2.2, 1.1, 0.5, M.dust, { alpha: 0.5, grow: 1.2, gravity: 0.6 }) } else if (M.breaks === 'crack') D.chunks(b, 6, long * 0.12, vx, vy, vz, [p.tint, 0xdadada], 0.25)
      else if (M.breaks === 'tear') D.splinter(b.x, b.y, b.z, 0.2, 0.2, 0.2, 9, 0.16, vx, vy, vz, [0xe8e4da, 0xc79a63, 0x2d3038, 0xe23b2e], 2.4)
    }
    const was = { by: p.by, tint: p.tint }
    this.remove(p)
    if (p.home && !this.mods.has(p.id)) this.mods.set(p.id, { t: g.time, s: null })
    if (!g.isHost) return
    if (K.mat === 'card' && p.kind !== 'flat') this.spawn('flat', b.x, b.y - b.ay * 0.5, b.z, { yaw: R() * 6, vel: { x: vx * 0.5, y: 0.5, z: vz * 0.5 } })
    if (K.mat === 'wood' && K.mass > 8 && R() < 0.5) this.spawn('plank', b.x, b.y, b.z, { yaw: R() * 6, vel: { x: vx * 0.6 + R() - 0.5, y: 2.5, z: vz * 0.6 + R() - 0.5 }, spin: { x: 6, y: 1, z: 4 } })
    for (const k of K.loot || []) this.spawn(k, b.x + (R() - 0.5) * 1.6, b.y + (R() - 0.5) * 0.8, b.z + (R() - 0.5) * 0.6, { yaw: R() * 6, tint: was.tint, by: was.by, vel: { x: vx + (R() - 0.5) * 3, y: 2 + R() * 2, z: vz + (R() - 0.5) * 3 } })
  }

  _fuse(p, secs, by) {
    if (p.fused || p.gone) return
    if (!this.game.isHost) { this._tell({ k: 'b', id: p.id, v: [0, 0, 0], at: [p.body.x, p.body.y, p.body.z].map(r2) }); return }
    p.fused = true
    this.fuses.push({ p, t: this.game.time + secs, by: by || (this.game.time - p.byT < 10 ? p.by : null) })
  }
  _burn() {
    const now = this.game.time
    for (let i = this.fuses.length - 1; i >= 0; i--) {
      const f = this.fuses[i]
      if (now < f.t) continue
      this.fuses.splice(i, 1)
      const b = f.p.body
      if (f.p.gone) continue
      const at = new THREE.Vector3(b.x, b.y, b.z)
      this.remove(f.p)
      this.explode(at, 0.85, f.by)
    }
  }

  _bang(pos, power) {
    const g = this.game
    g.fx.explosion(_a.set(pos.x, pos.y + 0.2, pos.z), power) // gfx: a small charge makes a small cloud
    g.audio?.play(power > 0.95 ? 'explosion' : 'explosionSmall', { pos: _a.clone() })
    g.cam.shake = Math.max(g.cam.shake, 0.5 * Math.sqrt(power) * Math.max(0, 1 - g.camera.position.distanceTo(_a) / 50))
    this.debris.splinter(pos.x, pos.y, pos.z, 0.3, 0.3, 0.3, 9, 0.3, 0, 5, 0, [0x2a2a2a, 0x9c231c, 0x44403a], 9)
    const p = g.player, d = Math.hypot(p.pos.x - pos.x, p.pos.y + 0.8 - pos.y, p.pos.z - pos.z), reach = 7 * Math.sqrt(power)
    if (p.alive && !p.vehicle && d < reach) { const k = 10 * (1 - d / (reach * 1.3)), l = 1 / (Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) || 1); g.local.entry?.cancel?.(); g.local.mover.ragdoll(new THREE.Vector3((p.pos.x - pos.x) * l * k, 2.5 + k * 0.35, (p.pos.z - pos.z) * l * k)) }
  }
  _sheltered(pos, t) { _d.set(t.pos.x - pos.x, t.pos.y + 1 - pos.y, t.pos.z - pos.z); const l = _d.length(); return l > 1.2 && !!this.game.world.raycast(_v.set(pos.x, pos.y + 0.3, pos.z), _d.multiplyScalar(1 / l), l - 0.6, _hit) }
  // the part of a blast that moves things; runs on every machine
  _blast(x, y, z, power, by) {
    if (!this.on) return
    if (this.stepping) { this.after.push(() => this._blast(x, y, z, power, by)); return }
    this.impulse({ x, y, z }, 8.5 * Math.sqrt(power), 17 * Math.sqrt(power), by)
    for (const v of this.game.vehicles.list) {
      const dx = v.pos.x - x, dz = v.pos.z - z, d = Math.hypot(dx, dz)
      if (d > 7 * power || d < 0.5 || v.rail || !this.game.vehicles.isMine(v)) continue
      const k = 6 * power * (1 - d / (7 * power)) * Math.min(1.3, 1300 / v.def.mass) / d
      v.vel.x += dx * k; v.vel.z += dz * k; v.active = true; v.idle = 0
    }
  }

  settle() { if (this.on) this._chunkStep(); this.stock.flush(); return !this.on || !this.queue.length }
  warm() { return this.water.warm() }

  // ==== the frame =========================================================================================================
  update(dt) {
    if (!this.on) return
    const t0 = performance.now(), g = this.game, S = this.solver
    this.sounds = 0
    this._chunkStep()
    this._burn()
    this._gather(dt)
    this.hands.drive(dt)
    this.fixtures.update()
    this.alpha = g.physics.clock.alpha
    // what heavy things did to the player in the steps of this picture, once: left standing it would push them for ever
    const l = Math.hypot(this.shoveX, this.shoveZ)
    if (l > 1e-3 && !g.player.vehicle) { const k = Math.min(1, 0.09 / l), p = g.local.body.pos; p.x += this.shoveX * k; p.z += this.shoveZ * k }
    this.shoveX = this.shoveZ = 0
    if (S.awake.length) {
      for (const f of this.after.splice(0)) f()
      this._follow(dt)
      for (let i = S.awake.length - 1; i >= 0; i--) {
        const b = S.awake[i], p = b.prop
        if (!p) continue
        // something tall has gone over
        if (p.up && b.R[4] < 0.5) { p.up = false; if (b.hy > 0.3 && b.mass > 2) contacts.emit({ kind: 'topple', a: b, pos: b, speed: Math.hypot(b.wx, b.wy, b.wz) * b.hy, impulse: b.mass, energy: b.mass * 9.81 * b.hy * 0.3 }) } else if (b.R[4] > 0.9) p.up = true
        if (b.still > 0.35 && !p.towed && !p.net) { S.drop(b); this._settle(p); this._rested(p) } else if (p.mesh) this._pose(p); else this.stock.write(p, this.alpha)
      }
      this._limit()
      if (g.isHost && this.tick % 6 === 0) { const crowd = g.systems.get('peds'); if (crowd?.flyer) for (const b of S.awake) if (b.mass > 0.4 && b.vx * b.vx + b.vz * b.vz > 25) crowd.flyer(b, b.prop.by) }
    }
    this._rebuild()
    this.water.update(dt, (f, k) => this._spout(f, k, dt))
    this.debris.update(dt)
    this.hands.pose(dt)
    this.tidy.update(dt)
    this.stock.flush()
    this._send(dt)
    this.slowT -= dt
    if (this.slowT <= 0) { this.slowT = 1; this._slowly() }
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }

  // one step of the shared solver (`run`) with everything that belongs to the things: wind before it, what gave way after it
  step(h, run) {
    const S = this.solver, w = this.game.weather?.wind
    this.stepping = true
    if (w && w.x * w.x + w.z * w.z > 9) for (const b of S.awake) if (b.prop && b.mass < 6) blow(b, w, h)
    run(h)
    this.strength.tell(this._tell1 ||= (b, what, J, c) => this._gave(b, what, J, c))
    this.stepping = false
    this._give()
  }

  _pose(p) {
    const b = p.body.show(this.alpha, _show), m = p.mesh
    if (p.fix || p.panel) { m.quaternion.set(b.qx, b.qy, b.qz, b.qw); m.position.set(b.x, b.y, b.z); return }
    m.quaternion.set(b.qx, b.qy, b.qz, b.qw)
    m.position.copy(p.mid).applyQuaternion(m.quaternion).negate()
    m.position.x += b.x; m.position.y += b.y; m.position.z += b.z
  }

  // water under a thing lifts it, and pushes people off
  _spout(f, k, dt) {
    for (const p of this._within(f.x, f.y + 1.5, f.z, 0.8)) { const b = p.body; if (p.kind === 'hydrant' || b.mass > 20 || p.item || b.root > 0) continue; if (b.asleep) this.wake(p); b.vy += (34 * k * Math.min(1, 7 / (b.mass + 2)) + 6) * dt; b.vx += (R() - 0.5) * 20 * dt; b.vz += (R() - 0.5) * 20 * dt; b.still = 0 }
  }

  // never more bodies than the machine can take: the slowest and furthest are put to rest first
  _limit() {
    const S = this.solver, max = AWAKE_MAX[this.game.quality.name] || 48
    while (S.awake.length > max) {
      let worst = null, w = -1
      for (const b of S.awake) { if (b.prop.towed) continue; const s = b.awakeT / (1 + Math.hypot(b.vx, b.vy, b.vz)); if (s > w && (b.touch || b.awakeT > 4)) { w = s; worst = b } }
      if (!worst) break
      S.drop(worst); this._settle(worst.prop); this._rested(worst.prop)
    }
  }

  _slowly() {
    const g = this.game, now = g.time
    for (const p of [...this.byId.values()]) {
      const b = p.body
      if (b.y < -14) { this.remove(p); continue }
      // what came off cars lies about until nobody looks, or somebody has looked long enough
      if (p.local && now > p.until && (now > p.until + 50 || !this._seen(b))) { this.remove(p, true); continue }
      if (p.home && (p.chunk || p.home.part) || p.held || p.towed) continue
      // spawned things and planks do not pile up for ever
      if (b.asleep && g.isHost && !p.keep) { if (!this._byPlayer(b, 150) || now - (p.lay ??= now) > (p.K.small || p.kind === 'flat' ? 90 : 240) && !this._byPlayer(b, 25)) this.remove(p) } else p.lay = undefined
    }
    if (g.isHost) this.tidy.recover()
    this._gust()
  }
  _seen(b) { const cam = this.game.camera, dx = b.x - cam.position.x, dz = b.z - cam.position.z, e = cam.matrixWorld.elements; return dx * dx + dz * dz < 4900 && -(dx * e[8] + dz * e[10]) > 0 }

  // a strong wind sets off what weighs next to nothing: cartons, flattened boxes, cans
  _gust() {
    const w = this.game.weather?.wind, S = this.solver
    if (!w || !this.game.isHost || S.awake.length > (AWAKE_MAX[this.game.quality.name] || 40) * 0.5) return
    const v2 = w.x * w.x + w.z * w.z
    if (v2 < 30) return
    let n = 0
    for (const p of this.byId.values()) {
      const b = p.body
      if (!b.asleep || b.mass > 3 || b.root > 0 || p.held || p.item || p.keep || !this._byPlayer(b, 45)) continue
      if (0.62 * 4 * b.ay * Math.max(b.ax, b.az) * v2 < b.friction * 0.75 * b.mass * 9.81 || R() < 0.6) continue
      this.wake(p)
      if (++n > 3) break
    }
  }

  // back to the way the day began
  reset(id, told = false) {
    if (this.fixtures.first?.size && id >= FIRST && id < PARTS) { const yes = this.fixtures.reset(id); if (yes && this.game.isHost && !told) this.game.sysSend('props', { k: 't', id }); return yes }
    for (const e of this.chunks.values()) {
      const it = e.items.get(id), def = e.defs.get(id)
      if (!it && !def) continue
      const p = this.byId.get(id)
      if (p) this.remove(p, true)
      this._forget(id)
      if (it) {
        for (let i = 0; i < 4; i++) { const q = this.byId.get(PARTS + id * 4 + i); if (q) this.remove(q, true) }
        this.game.streetlife.put(it)
        this._furnish(e, it, id)
        for (const [k, d] of e.defs) if (d.of === it && this.mods.has(k)) { this.mods.delete(k); this._birth(e, k, d) }
      } else if (!(def.of && def.of.off)) this._birth(e, id, def)
      if (this.game.isHost && !told) this.game.sysSend('props', { k: 't', id })
      return true
    }
    this.mods.delete(id)
    return false
  }

  // ==== network ==============================================================================================================
  _pack(p) { const b = p.body; return [p.id, NAMES.indexOf(p.kind), p.tint, Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.z * 100), Math.round(b.qx * 1000), Math.round(b.qy * 1000), Math.round(b.qz * 1000), Math.round(b.qw * 1000), Math.round(b.vx * 10), Math.round(b.vy * 10), Math.round(b.vz * 10), b.asleep ? 1 : 0, p.dent | (b.root > 0 ? 4 : 0)] }
  _tell(m) { if (this.game.net) this.game.sysSend('props', m) }

  // a prop has come to rest: remember where, and say so
  _rested(p) {
    if (p.local) return
    const s = this._pack(p)
    const h = p.home, b = p.body
    if (h) this.mods.set(p.id, { t: this.game.time, s: kept(s), fine: b.R[4] > 0.98 && Math.hypot(b.x - h.x, b.y - h.y, b.z - h.z) < 0.25 })
    if (!this.game.net) return
    if (this.game.isHost) this._tell({ k: 's', p: [s] }); else if (p.mine && p.id < DYN) this._tell({ k: 'r', s })
  }

  _send(dt) {
    const g = this.game
    if (!g.net || !g.isHost) return
    this.netT -= dt
    if (this.netT > 0) return
    this.netT = 0.1
    const out = []
    for (const b of this.solver.awake) if (!b.prop.local) out.push(this._pack(b.prop))
    if (out.length) g.sysSend('props', { k: 's', p: out })
  }

  _take(s, from) {
    let p = this.byId.get(s[0])
    if (!p && s[0] >= PARTS && s[0] < DYN) { const q = this.byId.get(Math.floor((s[0] - PARTS) / 4)); if (q?.item) { this.wake(q); p = this.byId.get(s[0]) } }
    if (!p) {
      if (s[0] < PARTS) { this.mods.set(s[0], { t: this.game.time, s: kept(s) }); return null }
      const kind = NAMES[s[1]]
      if (!kind) return null
      p = this._make(s[0], kind, s[3] / 100, s[4] / 100, s[5] / 100, 0, s[2])
      this._apply(p, kept(s))
      this.stock.show(p)
      p.body.asleep = true; b0(p.body)
      this.wake(p)
    }
    return p
  }

  onNet(from, m) {
    if (!this.on) return
    const g = this.game, who = g.actorById(from)
    if (g.isHost) {
      const p = m.id !== undefined ? this.byId.get(m.id) : null
      if (m.k === 'b') { if (p && p.kind === 'fuel') this._fuse(p, 0.02, who); else if (p) { this._blame(p, who); this.smash(p, ...m.v) } else if (m.at) this.explode({ x: m.at[0], y: m.at[1], z: m.at[2] }, 0.85, who) } else if (m.k === 'q') { if (p) this._bullet(p, { x: m.p[0], y: m.p[1], z: m.p[2] }, ...m.v, clamp(m.w, 0, 10), who) } else if (m.k === 'r') {
        // a guest far away has seen this one come to rest where nothing is loaded here
        if (!p) { this.mods.set(m.s[0], { t: g.time, s: kept(m.s) }); g.sysSend('props', { k: 's', p: [m.s] }) }
      } else this.hands.onNet(who, m, p)
      return
    }
    if (m.k === 's') {
      for (const s of m.p) {
        const p = this._take(s, from)
        if (!p || p.held === g.player) continue
        const off = p.body.root > 0 && !(s[14] & 4)      // the host tore it off its foot
        if (off) contacts.emit({ kind: 'break', a: p.body, pos: p.body, speed: 4, impulse: p.body.root, energy: Math.min(4000, p.body.root), remote: true })
        if (s[13] && p.body.asleep && !p.item) { if (p.fix) this.fixtures.lift(p); if (off && p.fix) this.fixtures.broke(p); this._unrest(p); this._apply(p, kept(s)); this._settle(p); this.mods.set(p.id, { t: g.time, s: kept(s) }); continue }
        if (p.body.asleep) this.wake(p, off)
        if (p.gone || p.body.asleep) continue
        p.mine = false
        p.net = { s, t: 0, rest: !!s[13] }
      }
    } else if (m.k === 'b') { const p = this.byId.get(m.id); if (p) this.smash(p, ...m.v, true); else if (m.id < PARTS) this.mods.set(m.id, { t: g.time, s: null }) } else if (m.k === 'd') { const p = this.byId.get(m.id); if (p) { if (p.item) { g.streetlife.take(p.item); p.item = null } this.remove(p, true) } if (m.id < PARTS) this.mods.set(m.id, { t: g.time, s: null }) } else if (m.k === 't') { if (m.g) this.tidy.glide(m.id); else this.reset(m.id) }
    else if (m.k === 'x') { const [x, y, z] = m.p; this._bang({ x, y, z }, m.w); this._blast(x, y, z, m.w, g.actorById(m.by)) } else if (m.k === 'q') { const p = this.byId.get(m.id); if (p && !p.K.hp) this._bullet(p, { x: m.p[0], y: m.p[1], z: m.p[2] }, ...m.v, m.w, null) } else this.hands.onNet(m.a ? g.actorById(m.a) : null, m, m.id !== undefined ? this.byId.get(m.id) : null)
  }

  // guest: bend what we simulate towards what the host says
  _follow(dt) {
    if (this.game.isHost) return
    for (const b of this.solver.awake) {
      const p = b.prop, n = p.net
      if (!n) continue
      n.t += dt
      const s = n.s, v = n.rest ? 0 : Math.min(n.t, 0.2) / 10, k = Math.min(1, dt * (n.rest ? 14 : 9))
      const tx = s[3] / 100 + s[10] * v, ty = s[4] / 100 + s[11] * v, tz = s[5] / 100 + s[12] * v
      const far = Math.hypot(tx - b.x, ty - b.y, tz - b.z)
      const f = far > 3 ? 1 : k
      b.x += (tx - b.x) * f; b.y += (ty - b.y) * f; b.z += (tz - b.z) * f
      const d = b.qx * s[6] + b.qy * s[7] + b.qz * s[8] + b.qw * s[9] < 0 ? -0.001 : 0.001
      b.qx += (s[6] * d - b.qx) * f; b.qy += (s[7] * d - b.qy) * f; b.qz += (s[8] * d - b.qz) * f; b.qw += (s[9] * d - b.qw) * f
      const l = 1 / (Math.hypot(b.qx, b.qy, b.qz, b.qw) || 1)
      b.qx *= l; b.qy *= l; b.qz *= l; b.qw *= l
      b.vx += (s[10] / 10 - b.vx) * k; b.vy += (s[11] / 10 - b.vy) * k; b.vz += (s[12] / 10 - b.vz) * k
      b.still = 0
      if (n.rest && n.t > 0.35) { this._apply(p, kept(s)); p.net = null; b.still = 1 } else if (n.t > 1.5) p.net = null
    }
  }

  snapshot() {
    if (!this.on) return null
    const gone = [], p = []
    for (const [id, m] of this.mods) if (!m.s && !this.byId.has(id)) gone.push(id)
    for (const q of this.byId.values()) if (!q.local && !q.held && (q.id >= PARTS || this.mods.has(q.id) || !q.body.asleep)) p.push(this._pack(q))
    for (const [id, m] of this.mods) if (m.s && !this.byId.has(id)) p.push([id, 0, 0, ...m.s.slice(0, 7), 0, 0, 0, 1, m.s[7] ?? 0])
    return { gone, p, h: this.hands.state() }
  }
  restore(d) {
    if (!d || !this.on) return
    for (const id of d.gone) { this.mods.set(id, { t: 0, s: null }); const p = this.byId.get(id); if (p) { if (p.item) { this.game.streetlife.take(p.item); p.item = null } this.remove(p, true) } }
    this.onNet(null, { k: 's', p: d.p })
    this.hands.restore(d.h)
  }

  stats() {
    let asleep = 0
    for (const p of this.byId.values()) if (p.body.asleep) asleep++
    const kinds = {}
    for (const p of this.byId.values()) kinds[p.kind] = (kinds[p.kind] || 0) + 1
    return { asleep, awake: this.solver.awake.length, contacts: this.solver.n, debris: this.debris.live, ms: +this.ms.toFixed(3), kinds }
  }
}

const r2 = (n) => Math.round(n * 100) / 100
// of what is sent, the part that is remembered: place, turn, and in what state (dent, 4 = on its foot)
const kept = (s) => [s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[14] ?? 0]
// air against a light body: half density, about one for the shape, its broad side
function blow(b, w, h) {
  const x = w.x - b.vx, z = w.z - b.vz, v = Math.sqrt(x * x + z * z), k = Math.min(0.2, 0.62 * 4 * b.ay * Math.max(b.ax, b.az) * v * b.im * h)
  b.vx += x * k; b.vz += z * k
  if (v > 7) { b.vy += v * k * 0.12; b.wx += z * k * 0.8; b.wz -= x * k * 0.8 }
}
const b0 = (b) => { b.turn(); b.cx0 = 1; b.cx1 = 0 }

// how far a point is from the outline of a body, seen from above
function gap(b, x, z) {
  const R0 = b.R, dx = x - b.x, dz = z - b.z
  if (Math.abs(R0[4]) < 0.9) return Math.max(0, Math.hypot(Math.max(0, Math.abs(dx) - b.ax), Math.max(0, Math.abs(dz) - b.az)))
  const lx = Math.abs(R0[0] * dx + R0[6] * dz) - b.hx, lz = Math.abs(R0[2] * dx + R0[8] * dz) - b.hz
  return Math.hypot(Math.max(0, lx), Math.max(0, lz))
}

// a resting prop as triangles for the world: its box, a little slimmer for round things
function hull(out, p) {
  const b = p.body, k = p.K.shape === CYL ? 0.86 : 1, n = out.length
  pushBox(out, [b.hx * 2 * k, b.hy * 2, b.hz * 2 * k, 0, 0, 0], 0, 0, 0, 0, 1)
  const Q = b.R
  for (let i = n; i < out.length; i += 3) { const x = out[i], y = out[i + 1], z = out[i + 2]; out[i] = b.x + Q[0] * x + Q[1] * y + Q[2] * z; out[i + 1] = b.y + Q[3] * x + Q[4] * y + Q[5] * z; out[i + 2] = b.z + Q[6] * x + Q[7] * y + Q[8] * z }
}
