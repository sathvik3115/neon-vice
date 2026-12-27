// The loose objects of the city. At rest a prop is only an instance in a mesh and some triangles in the world's
// collision; touched, it leaves both and becomes a body in the solver until it lies still again.
// Host decides, guests run the same solver so that nothing waits for the network, and are corrected by the host.
import * as THREE from 'three'
import { Hands } from './props/hands.js'
import { Debris, Fountains } from './props/debris.js'
import { KINDS, MATS, NAMES } from './props/kinds.js'
import { scatter } from './props/scatter.js'
import { BOX, Body, CYL, Solver } from './props/solver.js'
import { Stock } from './props/stock.js'
import { Tidy } from './props/tidy.js'
import { pushBox, solid } from './streetlife.js'
import { TYPES } from './streetlife/models.js'

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _hit = {}, _box = new THREE.Box3()
const R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const CELL = 3, AREA = 32, MAX_TRI = 220, AWAKE_MAX = { low: 28, medium: 48, high: 80 }
const FURN = 64, PARTS = 4e6, DYN = 5e7
const key = (x, z) => (Math.floor(x / CELL) + 4096) * 16384 + Math.floor(z / CELL) + 4096
const WOODS = [0xa9793f, 0x8d6233, 0xb98a4e, 0xf7f5ef]

class Prop {
  constructor(id, kind, tint) {
    const K = KINDS[kind], M = MATS[K.mat]
    this.id = id; this.kind = kind; this.K = K; this.tint = tint
    this.slot = -1; this.scale = 1
    this.body = new Body({ shape: K.shape, h: K.h, mass: K.mass, friction: K.roll ? 0.09 : M.friction, bounce: K.bounce ?? M.bounce, pts: K.pts, floats: K.floats ?? (K.mat === 'wood' || K.mat === 'card' || K.mat === 'rubber') })
    this.body.prop = this
    this.item = null; this.chunk = null; this.home = null
    this.tough = K.tough ? K.tough * (0.85 + (id * 0.61803 % 1) * 0.9) : 0      // no two crates break alike
    this.hp = K.hp || 0; this.uses = K.uses || 1
    this.by = null; this.byT = -99; this.soundT = 0; this.hurtT = 0
    this.held = null; this.towed = null; this.area = null; this.from = 0; this.len = 0; this.cell = 0
    this.net = null; this.mine = false; this.gone = false
  }
  get pos() { return this.body }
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
    this.people = []; this.cars = []; this.carPool = []
    this.dyn = DYN
    this.netT = 0; this.slowT = 0; this.sounds = 0; this.shoveX = this.shoveZ = 0
    this.tris = []; this.parts = []
    this.stock = new Stock(g, S.mat)
    this.debris = new Debris(g)
    this.water = new Fountains(g)
    this.solver = new Solver({
      fetch: (b, ...q) => this._fetch(b, ...q),
      near: (b, out) => this._near(b, out),
      extra: (b, s) => this._extra(b, s),
      hit: (a, b, speed, c) => this._struck(a, b, speed, c),
      wake: (b, c) => this._nudged(b.prop, c),
    })
    this.hands = new Hands(this)
    this.tidy = new Tidy(this)
    S.onUp = (c) => this.queue.push({ c, step: 0 })
    S.onDown = (c) => this._chunkDown(c)
    this.offs = [
      g.events.on('vehicleExploded', ({ vehicle: v }) => this._blast(v.pos.x, v.pos.y + 0.5, v.pos.z, 1.25, v.lastHitBy)),
      g.events.on('debris', (e) => { if (e?.mesh) this.adopt(e.mesh, e.pos, e.vel, e) }),
      g.events.on('shot', (e) => this._shot(e)),
    ]
    g.props = this
  }

  stop() {
    if (!this.on) return
    this.on = false
    for (const f of this.offs) f()
    this.hands.stop(); this.tidy.stop()
    const S = this.game.streetlife
    if (S) S.onUp = S.onDown = null
    for (const p of this.byId.values()) if (p.mesh) this._unmesh(p)
    for (const a of this.areas.values()) this._liftArea(a)
    this.stock.dispose(); this.debris.dispose(); this.water.stop()
    this.byId.clear(); this.grid.clear(); this.areas.clear(); this.chunks.clear(); this.mods.clear()
    this.solver.awake.length = 0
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
      if (b.asleep && p.K.fix && dv < p.K.fix * 0.8) continue
      if (breaks && p.tough && dv > p.tough * 1.25 && p.kind !== 'fuel') { this.smash(p, dx * l * dv * 0.5, dv * 0.4, dz * l * dv * 0.5); continue }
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
  adopt(mesh, pos = null, vel = null, { spin = null, mass = 14, life = 45, mat = 'heavy', by = null, size = null, dispose = null } = {}) {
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
    p.K = { ...KINDS.barrel, id: 'part', mass, mat: MATS[mat] ? mat : 'heavy', hold: null, solid: false, tough: 0, fix: 0 }
    p.kind = 'part'
    p.body = new Body({ shape: BOX, h: [Math.max(0.04, h.x), Math.max(0.04, h.y), Math.max(0.04, h.z)], mass, friction: 0.45, bounce: 0.18 })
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
    if (def.h) { const b = p.body = new Body({ h: def.h, mass: 14, friction: 0.35 }); b.prop = p; b.place(def.x, def.y, def.z, def.yaw) }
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

  _apply(p, s) { const b = p.body; b.x = s[0] / 100; b.y = s[1] / 100; b.z = s[2] / 100; b.qx = s[3] / 1000; b.qy = s[4] / 1000; b.qz = s[5] / 1000; b.qw = s[6] / 1000; const l = Math.hypot(b.qx, b.qy, b.qz, b.qw) || 1; b.qx /= l; b.qy /= l; b.qz /= l; b.qw /= l; b.turn() }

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
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0
    b.turn()
    if (b.tri) { this.tris.push(b.tri); b.tri = null; b.cx0 = 1; b.cx1 = 0 }
    p.cell = key(b.x, b.z)
    let l = this.grid.get(p.cell)
    if (!l) this.grid.set(p.cell, l = [])
    l.push(p)
    if (p.K.solid !== false && !p.item && !p.mesh) {
      const k = Math.floor(b.x / AREA) * 4096 + Math.floor(b.z / AREA)
      let a = this.areas.get(k)
      if (!a) this.areas.set(k, a = { list: new Set(), col: null })
      a.list.add(p); p.area = a
      this.stale.add(a)
    }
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
    if (p.K.glass) { this.smash(p, 0, 0, 0); return null }
    const S = this.game.streetlife
    this._unrest(p)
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
    b.tri = this.tris.pop() || new Float32Array(MAX_TRI * 12)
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
    for (const o of near.slice()) if (o.asleep && !o.prop.K.fix && o.y - o.ay > b.y - 0.1 && o.y - o.ay < b.y + b.ay + 0.12 && Math.abs(o.x - b.x) < o.ax + b.ax && Math.abs(o.z - b.z) < o.az + b.az) this.wake(o.prop)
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
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = this.grid.get((i + 4096) * 16384 + j + 4096); if (l) for (const p of l) if (!(p.K.struct && p.item)) out.push(p.body) }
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

  // triangles of the city round a body
  _fetch(b, x0, y0, z0, x1, y1, z1) {
    _box.min.set(x0, y0, z0); _box.max.set(x1, y1, z1)
    const T = b.tri || (b.tri = this.tris.pop() || new Float32Array(MAX_TRI * 12))
    let n = 0
    const cb = { intersectsBounds: (q) => q.intersectsBox(_box), intersectsTriangle: (t) => {
      if (n >= MAX_TRI) return true
      const p = t.a, q = t.b, r = t.c, o = n * 12
      const ux = q.x - p.x, uy = q.y - p.y, uz = q.z - p.z, vx = r.x - p.x, vy = r.y - p.y, vz = r.z - p.z
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz)
      if (l < 1e-8 || Math.max(p.y, q.y, r.y) < y0 || Math.min(p.y, q.y, r.y) > y1 || Math.max(p.x, q.x, r.x) < x0 || Math.min(p.x, q.x, r.x) > x1 || Math.max(p.z, q.z, r.z) < z0 || Math.min(p.z, q.z, r.z) > z1) return false
      T[o] = p.x; T[o + 1] = p.y; T[o + 2] = p.z; T[o + 3] = q.x; T[o + 4] = q.y; T[o + 5] = q.z; T[o + 6] = r.x; T[o + 7] = r.y; T[o + 8] = r.z; T[o + 9] = nx / l; T[o + 10] = ny / l; T[o + 11] = nz / l
      n++
      return false
    } }
    this.game.world.forEachCollider(_box, (c) => { if (!c.props) c.bvh.shapecast(cb) })
    b.nt = n
  }

  // ==== contacts with cars and people ================================================================================
  _gather(dt) {
    const g = this.game, cars = this.cars, awake = this.solver.awake
    cars.length = 0; this.people.length = 0
    const eye = g.player.pos
    let n = 0
    for (const v of g.vehicles.list) {
      const sp = Math.hypot(v.vel.x, v.vel.z)
      let by = sp > 0.8 && this._byPlayer(v.pos, 95)
      if (!by && awake.length) for (const b of awake) if ((b.x - v.pos.x) ** 2 + (b.z - v.pos.z) ** 2 < 49) { by = true; break }
      if (!by) continue
      const c = this.carPool[n] || (this.carPool[n] = new Body({ mass: 1000 }))
      n++
      c.fixed = true; c.asleep = false; c.car = v
      c.x = v.pos.x; c.y = v.pos.y; c.z = v.pos.z; c.qx = v.quat.x; c.qy = v.quat.y; c.qz = v.quat.z; c.qw = v.quat.w
      c.vx = v.vel.x; c.vy = 0; c.vz = v.vel.z; c.wx = c.wz = 0; c.wy = v.rail ? 0 : v.yawRate || 0
      c.im = g.vehicles.isMine(v) && !v.rail ? 1 / v.def.mass : 0; c.mass = v.def.mass
      c.hx = v.def.width / 2; c.hy = v.def.height; c.hz = v.halfLen
      c.turn()
      c.speed = sp
      cars.push(c)
      if (sp > 0.8) this._ahead(c, v, dt)
    }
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

  // free what a moving car is about to touch, before the car runs into it as if it were a wall
  _ahead(c, v, dt) {
    const R0 = c.R, reach = 0.15 + c.speed * dt * 2.2, fwd = c.vx * R0[2] + c.vz * R0[8], side = c.vx * R0[0] + c.vz * R0[6]
    const r = c.hz + reach
    const x0 = Math.floor((c.x - r) / CELL), x1 = Math.floor((c.x + r) / CELL), z0 = Math.floor((c.z - r) / CELL), z1 = Math.floor((c.z + r) / CELL)
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const l = this.grid.get((i + 4096) * 16384 + j + 4096)
      if (l) for (const p of l.slice()) {
        const b = p.body, dx = b.x - c.x, dz = b.z - c.z
        if (b.y + b.ay < c.y + 0.16 || b.y - b.ay > c.y + c.hy) continue
        const lx = dx * R0[0] + dz * R0[6], lz = dx * R0[2] + dz * R0[8]
        const ex = Math.abs(R0[0] * b.R[0] + R0[6] * b.R[6]) * b.hx + Math.abs(R0[0] * b.R[1] + R0[6] * b.R[7]) * b.hy + Math.abs(R0[0] * b.R[2] + R0[6] * b.R[8]) * b.hz
        const ez = Math.abs(R0[2] * b.R[0] + R0[8] * b.R[6]) * b.hx + Math.abs(R0[2] * b.R[1] + R0[8] * b.R[7]) * b.hy + Math.abs(R0[2] * b.R[2] + R0[8] * b.R[8]) * b.hz
        const px = Math.abs(lx) - ex - c.hx, pz = Math.abs(lz) - ez - c.hz
        if (px > (lx * side > 0 ? reach : 0.06) || pz > (lz * fwd > 0 ? reach : 0.06)) continue
        // only what lies in the way, or is already being touched
        if (px > 0 && lx * side <= 0 || pz > 0 && lz * fwd <= 0) continue
        const dv = c.speed * c.mass / (c.mass + b.mass)
        this._blame(p, v.driver)
        if (p.K.glass) { if (dv > 1.5) this.smash(p, c.vx * 0.6, 1, c.vz * 0.6); continue }
        if (p.K.fix && dv < p.K.fix) continue
        // tearing something out of the ground costs speed
        if (p.K.fix && c.im) { const k = 1 - Math.min(0.5, p.K.fix * b.mass / c.mass / c.speed * 1.4); v.vel.x *= k; v.vel.z *= k; c.vx *= k; c.vz *= k }
        if (p.K.fix && b.mass > 10) this._crash(c, v, b, Math.min(12, 2 + b.mass * dv / 180))
        if (p.tough && dv > p.tough && p.kind !== 'fuel' && (p.K.bits || p.K.mat === 'wood')) { this._slow(c, v, b.mass * 0.5, dv); this.smash(p, c.vx * 0.55, 2.2, c.vz * 0.55); continue }
        this.wake(p)
      }
    }
  }
  _slow(c, v, m, dv) { if (c.im) { const k = 1 - m / (c.mass + m); v.vel.x *= k; v.vel.z *= k; c.vx *= k; c.vz *= k } }
  _crash(c, v, b, impact) {
    const g = this.game
    if (!g.vehicles.isMine(v) || g.time - (v._propT || -9) < 0.35) return
    v._propT = g.time
    const n = new THREE.Vector3(c.x - b.x, 0, c.z - b.z).normalize()
    if (impact > 3) v.damage(impact * 5, v.driver)
    g.onVehicleImpact(v, new THREE.Vector3(b.x, c.y + 0.5, b.z), n, impact)
  }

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
    for (const c of this.cars) carHit(b, c, s)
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
    g.audio?.play('thud', { pos: t.pos, volume: clamp(blow / 40, 0.2, 1) })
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
  // called by the solver for every contact that closes faster than 0.6 m/s
  _struck(a, b, speed, c) {
    const now = this.game.time
    if (a.awakeT < 0.05 && !b) { /* freshly woken things settle silently */ if (speed < 1.5) return }
    const p = a.prop, q = b?.prop
    if (b?.car) { const v = b.car; this._blame(p, v.driver); if (a.mass > 24 && speed > 4) this._crash(b, v, a, clamp(speed * a.mass / 260, 1.5, 11)) }
    if (q && p) { if (p.by && now - p.byT < 6 && !(now - q.byT < 1)) { q.by = p.by; q.byT = p.byT } else if (q.by && now - q.byT < 6) { p.by = q.by; p.byT = q.byT } }
    for (const [x, o] of [[p, b], [q, a]]) {
      if (!x || x.gone) continue
      const m = o ? o.mass : 1e6, dv = speed * m / (m + x.body.mass), at = o === a ? a : null
      if (speed > 1 && now > x.soundT) this._sound(x, speed, c)
      if (x.K.glass) {
        const by = at ? a : b
        if (x.cracked) return true
        if (!by || speed * Math.min(1, by.mass / 2) < x.K.tough) continue
        x.cracked = true
        ;(this.broken ||= []).push([x, by.vx * 0.55, by.vy * 0.4, by.vz * 0.55])
        by.vx *= 0.82; by.vz *= 0.82
        return true
      }
      if (x.kind === 'fuel') { if (dv > x.K.tough) this._fuse(x, 0.05, x.by); continue }
      if (x.tough && dv > x.tough) (this.broken ||= []).push([x, x.body.vx * 0.5, 1, x.body.vz * 0.5])
    }
  }

  _sound(p, speed, c) {
    const M = MATS[p.K.mat], m = p.body.mass, loud = clamp((speed - 0.7) * Math.pow(m, 0.22) / 11, 0, 1) * (M.soft || 1), g = this.game
    p.soundT = g.time + 0.13
    if (loud < 0.04 || this.sounds > 3 || !this._byPlayer(p.body, 60)) return
    this.sounds++
    g.audio?.play(M.sound[0], { ...M.sound[1], pos: _a.set(c.px, c.py, c.pz).clone(), volume: loud, pitch: clamp(1.35 - Math.log10(m + 1) * 0.28, 0.75, 1.4) })
    if (speed > 3.5 && m > 1) g.fx.burst(_v.set(c.px, c.py, c.pz), Math.min(5, 1 + Math.round(speed * 0.5)), 1.2, 0.5, 0.12, M.dust, { gravity: 3, alpha: 0.5, grow: 0.3 })
    if (p.K.mat === 'heavy' && speed > 5) g.fx.spark(_v, _d.set(c.nx, c.ny, c.nz))
    if (g.isHost && loud > 0.12) {
      g.events.emit('noise', { x: c.px, z: c.pz, by: p.by && g.time - p.byT < 8 ? p.by : null, loudness: loud, kind: 'object' })
      g.npcs.heard?.(c.px, c.pz, 10 + loud * 26)
    }
  }

  // someone resting is knocked by an awake neighbour
  _nudged(p, c) {
    if (!p || p.gone) return
    const dv = c.jn * p.body.im, by = c.a.prop
    if (by?.by && this.game.time - by.byT < 6) { p.by = by.by; p.byT = by.byT }
    if (p.K.fix && (p.item || !p.loose) && dv < p.K.fix) return
    this.wake(p)
    p.loose = true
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
    if (p.K.tough && p.K.mat === 'wood' && p.body.mass < 20) { p.wear = (p.wear || 0) + power; if (p.wear > 4) return this.smash(p, dx * 3, 1, dz * 3); this.debris.splinter(at.x, at.y, at.z, 0.03, 0.03, 0.03, 3, 0.12, -dx * 2, 1, -dz * 2, WOODS, 1.5) }
    if (p.K.fix && p.body.asleep) return
    this.wake(p)
    if (p.body.asleep || p.gone) return
    p.body.push(at.x, at.y, at.z, dx * 9 * power, dy * 9 * power + 2 * power, dz * 9 * power)
  }

  // break: into shards, planks, litter or fire
  smash(p, vx = 0, vy = 0, vz = 0, told = false) {
    if (p.gone) return
    const g = this.game, b = p.body, K = p.K
    if (!told) this._tell({ k: 'b', id: p.id, v: [vx, vy, vz].map(r2) })
    if (p.kind === 'fuel') { this._fuse(p, 0.02, p.by); return }
    const pos = new THREE.Vector3(b.x, b.y, b.z), seen = this._byPlayer(b, 80)
    const item = p.item
    if (item) { p.item = null; g.streetlife.take(item); for (const q of [...this.byId.values()]) if (q.kind === 'pane' && q.home?.of === item) this.smash(q, vx, vy, vz, true) }
    if (K.parts) { this._unrest(p); this._fallApart(p, item); return }
    if (seen) {
      if (K.glass) {
        const n = b.R
        this.debris.sheet(b.x, b.y, b.z, b.hx * 2, b.hy * 2, n[2], n[8], vx, vy, vz)
        g.audio?.play('glass', { size: b.hx * b.hy > 0.2 ? 'large' : 'small', pos, volume: 1 })
      } else if (K.mat === 'glass') { this.debris.crumbs(b.x, b.y, b.z, 12, 0.045, vx, vy, vz, 0x6fbf7c); g.audio?.play('glass', { size: 'small', pos, volume: 0.8 }) } else if (K.mat === 'wood') {
        const v = b.hx * b.hy * b.hz * 8
        this.debris.splinter(b.x, b.y, b.z, b.ax, b.ay, b.az, K.bits || 6 + Math.min(12, Math.round(v * 34)), Math.min(1.1, Math.max(b.hx, b.hy, b.hz) * 1.5), vx, vy, vz, K.from || K.bits ? [0xf7f5ef, 0x9a6a3e, 0xcfcabb] : WOODS)
        g.audio?.play('wood', { pos, volume: 1 })
        g.fx.burst(pos, 6, 1.8, 0.8, 0.35, 0xb9a27c, { alpha: 0.4, grow: 0.8, gravity: 1 })
        if (p.kind === 'fruit') this.debris.splinter(b.x, b.y, b.z, 0.2, 0.1, 0.2, 10, 0.07, vx, vy + 1, vz, [p.tint], 3)
      } else if (K.mat === 'cloth') { this.debris.splinter(b.x, b.y, b.z, 0.2, 0.2, 0.2, 9, 0.16, vx, vy, vz, [0xe8e4da, 0xc79a63, 0x2d3038, 0xe23b2e], 2.4); g.audio?.play('thud', { pos, volume: 0.6 }) } else g.audio?.play('thud', { pos, volume: 0.5 })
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
    if (S.awake.length) {
      const n = dt > 0.022 ? 2 : 1, h = Math.min(0.02, dt / n)
      this.shoveX = this.shoveZ = 0
      for (let i = 0; i < n; i++) {
        this.stepping = true
        S.step(h)
        this.stepping = false
        if (this.broken) { for (const [p, x, y, z] of this.broken) this.smash(p, x, y, z); this.broken = null }
      }
      for (const f of this.after.splice(0)) f()
      for (const c of this.cars) if (c.im && (Math.abs(c.vx - c.car.vel.x) > 0.01 || Math.abs(c.vz - c.car.vel.z) > 0.01)) { const v = c.car; v.vel.x = c.vx; v.vel.z = c.vz; v.active = true }
      const l = Math.hypot(this.shoveX, this.shoveZ)
      if (l > 1e-3 && !g.player.vehicle) { const k = Math.min(1, 0.09 / l), p = g.local.body.pos; p.x += this.shoveX * k; p.z += this.shoveZ * k }
      this._follow(dt)
      for (let i = S.awake.length - 1; i >= 0; i--) {
        const b = S.awake[i], p = b.prop
        if (b.still > 0.35 && !p.towed && !p.net) { S.drop(b); this._settle(p); this._rested(p) } else if (p.mesh) this._pose(p); else this.stock.write(p)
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

  _pose(p) {
    const b = p.body, m = p.mesh
    m.quaternion.set(b.qx, b.qy, b.qz, b.qw)
    m.position.copy(p.mid).applyQuaternion(m.quaternion).negate()
    m.position.x += b.x; m.position.y += b.y; m.position.z += b.z
  }

  // water under a thing lifts it, and pushes people off
  _spout(f, k, dt) {
    for (const p of this._within(f.x, f.y + 1.5, f.z, 0.8)) { const b = p.body; if (p.kind === 'hydrant' || b.mass > 20 || p.item || p.K.fix) continue; if (b.asleep) this.wake(p); b.vy += (34 * k * Math.min(1, 7 / (b.mass + 2)) + 6) * dt; b.vx += (R() - 0.5) * 20 * dt; b.vz += (R() - 0.5) * 20 * dt; b.still = 0 }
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
      if (p.mesh && now > p.until) { this.remove(p, true); continue }
      if (p.home && (p.chunk || p.home.part) || p.held || p.towed) continue
      // spawned things and planks do not pile up for ever
      if (b.asleep && g.isHost && !p.keep) { if (!this._byPlayer(b, 150) || now - (p.lay ??= now) > (p.K.small || p.kind === 'flat' ? 90 : 240) && !this._byPlayer(b, 25)) this.remove(p) } else p.lay = undefined
    }
    if (g.isHost) this.tidy.recover()
  }

  // back to the way the day began
  reset(id, told = false) {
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
  _pack(p) { const b = p.body; return [p.id, NAMES.indexOf(p.kind), p.tint, Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.z * 100), Math.round(b.qx * 1000), Math.round(b.qy * 1000), Math.round(b.qz * 1000), Math.round(b.qw * 1000), Math.round(b.vx * 10), Math.round(b.vy * 10), Math.round(b.vz * 10), b.asleep ? 1 : 0] }
  _tell(m) { if (this.game.net) this.game.sysSend('props', m) }

  // a prop has come to rest: remember where, and say so
  _rested(p) {
    if (p.local) return
    const s = this._pack(p)
    const h = p.home, b = p.body
    if (h) this.mods.set(p.id, { t: this.game.time, s: s.slice(3, 10), fine: b.R[4] > 0.98 && Math.hypot(b.x - h.x, b.y - h.y, b.z - h.z) < 0.25 })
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
      if (s[0] < PARTS) { this.mods.set(s[0], { t: this.game.time, s: s.slice(3, 10) }); return null }
      const kind = NAMES[s[1]]
      if (!kind) return null
      p = this._make(s[0], kind, s[3] / 100, s[4] / 100, s[5] / 100, 0, s[2])
      this._apply(p, s.slice(3, 10))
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
        if (!p) { this.mods.set(m.s[0], { t: g.time, s: m.s.slice(3, 10) }); g.sysSend('props', { k: 's', p: [m.s] }) }
      } else this.hands.onNet(who, m, p)
      return
    }
    if (m.k === 's') {
      for (const s of m.p) {
        const p = this._take(s, from)
        if (!p || p.held === g.player) continue
        if (s[13] && p.body.asleep && !p.item) { this._unrest(p); this._apply(p, s.slice(3, 10)); this._settle(p); this.mods.set(p.id, { t: g.time, s: s.slice(3, 10) }); continue }
        if (p.body.asleep) this.wake(p)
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
      if (n.rest && n.t > 0.35) { this._apply(p, s.slice(3, 10)); p.net = null; b.still = 1 } else if (n.t > 1.5) p.net = null
    }
  }

  snapshot() {
    if (!this.on) return null
    const gone = [], p = []
    for (const [id, m] of this.mods) if (!m.s && !this.byId.has(id)) gone.push(id)
    for (const q of this.byId.values()) if (!q.local && !q.held && (q.id >= PARTS || this.mods.has(q.id) || !q.body.asleep)) p.push(this._pack(q))
    for (const [id, m] of this.mods) if (m.s && !this.byId.has(id)) p.push([id, 0, 0, ...m.s, 0, 0, 0, 1])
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

// Body against car. A car crosses a chair in one step, so the side it came in by is told from the speeds, not from
// the depth; what is hit low by the nose goes up over the bonnet.
function carHit(b, c, s) {
  const dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z, Q = c.R, P = b.R
  if (dx * dx + dz * dz > (c.hz + b.rad + 0.3) ** 2 || dy < -b.rad || dy > c.hy + b.rad) return
  const lx = Q[0] * dx + Q[3] * dy + Q[6] * dz, ly = Q[1] * dx + Q[4] * dy + Q[7] * dz, lz = Q[2] * dx + Q[5] * dy + Q[8] * dz
  const ext = (k) => Math.abs(Q[k] * P[0] + Q[3 + k] * P[3] + Q[6 + k] * P[6]) * b.hx + Math.abs(Q[k] * P[1] + Q[3 + k] * P[4] + Q[6 + k] * P[7]) * b.hy + Math.abs(Q[k] * P[2] + Q[3 + k] * P[5] + Q[6 + k] * P[8]) * b.hz
  const ex = ext(0), ey = ext(1), ez = ext(2)
  // the cabin is shorter than the car: bonnet and boot are lower
  const low = 0.17, high = Math.abs(lz) > c.hz * 0.55 ? c.hy * 0.62 : c.hy, my = (low + high) / 2, hy = (high - low) / 2
  const ox = c.hx + ex - Math.abs(lx), oy = hy + ey - Math.abs(ly - my), oz = c.hz + ez - Math.abs(lz)
  if (ox <= 0 || oy <= 0 || oz <= 0) return
  const vx = b.vx - c.vx, vy = b.vy, vz = b.vz - c.vz
  const rx = (Q[0] * vx + Q[3] * vy + Q[6] * vz) * Math.sign(lx), ry = (Q[1] * vx + Q[4] * vy + Q[7] * vz) * Math.sign(ly - my), rz = (Q[2] * vx + Q[5] * vy + Q[8] * vz) * Math.sign(lz)
  const t = (o, r) => (r < -0.3 ? o / -r : 9 + o)
  const tx = t(ox, rx), ty = ly > my ? t(oy, ry) : 99, tz = t(oz, rz)
  let nx = 0, ny = 0, nz = 0, pen
  if (tz <= tx && tz <= ty) { nz = Math.sign(lz) || 1; pen = oz; if (c.speed > 5 && nz * (Q[2] * c.vx + Q[8] * c.vz) > 0) ny = Math.min(0.75, 0.25 + Math.max(0, 0.75 - ly) * 0.5) } else if (tx <= ty) { nx = Math.sign(lx) || 1; pen = ox } else { ny = 1; pen = oy }
  const l = 1 / Math.hypot(nx, ny, nz)
  nx *= l; ny *= l; nz *= l
  const px = Math.max(-c.hx, Math.min(c.hx, lx)) * (nx ? 0 : 1) + (nx ? lx - nx * ex : 0), pz = nz ? lz - Math.sign(nz) * ez : lz, py = ny === 1 ? ly - ey : Math.max(ly - ey * 0.7, Math.min(ly + ey * 0.4, 0.55))
  const wx = c.x + Q[0] * px + Q[1] * py + Q[2] * pz, wy = c.y + Q[3] * px + Q[4] * py + Q[5] * pz, wz = c.z + Q[6] * px + Q[7] * py + Q[8] * pz
  s.contact(b, c, wx, wy, wz, Q[0] * nx + Q[1] * ny + Q[2] * nz, Q[3] * nx + Q[4] * ny + Q[5] * nz, Q[6] * nx + Q[7] * ny + Q[8] * nz, Math.min(pen, 0.35), 0.3, 0.12)
}
