// Roadblocks on the road ahead: cars across the lanes, officers behind them, a spike strip in front.
import * as THREE from 'three'
import { OLIVE } from './army.js'
import { dist } from './officer.js'
import { Unit } from './units.js'

const R = Math.random
const _o = {}, _p = new THREE.Vector3(), _q = new THREE.Quaternion()
let geo = null, mat = null

function strip(n) {
  if (!geo) {
    geo = new THREE.ConeGeometry(0.05, 0.13, 4)
    geo.translate(0, 0.075, 0)
    mat = new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.5, roughness: 0.5 })
  }
  const m = new THREE.InstancedMesh(geo, mat, n), a = new THREE.Matrix4()
  for (let i = 0; i < n; i++) m.setMatrixAt(i, a.makeTranslation((i / (n - 1) - 0.5), 0, (i % 3 - 1) * 0.14))
  return m
}

export class Blocks {
  constructor(S) { this.S = S; this.game = S.game; this.strips = new Map(); this.list = []; this.left = []; this.leftT = 0; this.seq = 0 }

  // host: put one on the road the player is taking; false when there is no good place now
  place(p) {
    const g = this.game, roads = g.roads, v = p.vehicle
    if (!v || v.speed < 9 || !g.carsReady) return false
    const here = roads.nearestLane(v.pos.x, v.pos.z, Math.atan2(v.vel.x, v.vel.z), v.pos.y, 12)
    if (!here) return false
    const at = roads.laneAhead(here.lane, here.s, 140 + R() * 60, null, _o), l = at.lane
    if (l.turn || at.s < 18 || at.s > l.length - 9 || Math.abs(at.y - v.pos.y) > 14) return false
    if (dist(at, p.pos) < 95 || g.playerList().some(q => dist(q.pos, at) < 80) || this.S.traffic?.seen(at.x, at.y + 1, at.z)) return false
    if (this.list.some(b => dist(b, at) < 120)) return false
    // across the whole street: where the lanes lie as seen from ours
    const fx = Math.sin(at.yaw), fz = Math.cos(at.yaw), c = { x: at.x, y: at.y, z: at.z, yaw: at.yaw }
    let lo = 0, hi = 0
    for (const id of roads.edges[l.edge].lanes) {
      const L = roads.lanes[id], q = roads.pointAt(L, roads.project(L, c.x, c.z, {}).s, {}), off = (q.x - c.x) * fz - (q.z - c.z) * fx
      if (Math.abs(off) < 24) { lo = Math.min(lo, off); hi = Math.max(hi, off) }
    }
    lo -= 1.9; hi += 1.9
    const width = hi - lo, n = Math.max(1, Math.min(3, Math.round(width / 5.6))), step = width / n
    for (const o of g.vehicles.list) if (dist(o.pos, c) < 9 && !o.driver) return false
    const b = { id: 'b' + (++this.seq), x: c.x, y: c.y, z: c.z, fx, fz, target: p, units: [], todo: [], t: 0 }
    for (let i = 0; i < n; i++) {
      const off = lo + step * (i + 0.5), x = c.x + fz * off, z = c.z - fx * off
      const heavy = p.wanted >= 6 && i === 0, kind = heavy ? 'army' : p.wanted >= 4 && i === 0 ? 'swat' : 'patrol'
      // traffic that happens to stand there makes room
      for (const a of [...(this.S.traffic?.agents || [])]) if (dist(a.v.pos, { x, z }) < 7) { const w = a.v; this.S.traffic.drop(a); for (const o of [...w.occupants]) if (o && !o.isPlayer) g.npcs.remove(o); g.net?.sendVehicleRemove(w); g.vehicles.remove(w) }
      const f = { patrol: 'police', swat: 'swat', army: 'packhorse' }[kind]
      const car = g.vehicles.spawn(f, x, c.y, z, c.yaw + (i % 2 ? -1 : 1) * (1.57 + (R() - 0.5) * 0.35), heavy ? { color: OLIVE } : {})
      const u = new Unit(this.S, kind, car, p)
      u.mode = 'block'
      u.blocked = true
      u.need = 2
      u.extra = 0
      u.manned = true
      u.due = 2          // officers still to be put behind it
      this.S.units.push(u)
      b.units.push(u)
      g.net?.sendVehicleSpawn(car)
      for (const s of [-1, 1]) b.todo.push({ u, x: x + fx * 2 + fz * s * 1.5, z: z + fz * 2 - fx * s * 1.5, yaw: c.yaw + Math.PI })
    }
    this.list.push(b)
    if (p.wanted >= 3) {
      const m = { k: 'spk', id: b.id, x: +(c.x - fx * 15 + fz * (lo + hi) / 2).toFixed(2), y: +c.y.toFixed(2), z: +(c.z - fz * 15 - fx * (lo + hi) / 2).toFixed(2), a: +c.yaw.toFixed(3), w: +width.toFixed(1) }
      this.addStrip(m)
      g.sysSend('police', m)
    }
    return true
  }

  addStrip(m) {
    if (this.strips.has(m.id)) return
    const mesh = strip(Math.round(m.w * 9)), g = this.game
    mesh.scale.x = m.w
    mesh.position.set(m.x, m.y + 0.02, m.z)
    mesh.rotation.y = m.a
    // cones keep their shape although the row is stretched
    const a = new THREE.Matrix4(), n = mesh.count
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, a.makeScale(1 / m.w, 1, 1).setPosition(i / (n - 1) - 0.5, 0, (i % 3 - 1) * 0.14))
    mesh.instanceMatrix.needsUpdate = true
    mesh.frustumCulled = false
    g.scene.add(mesh)
    this.strips.set(m.id, { ...m, mesh, fx: Math.sin(m.a), fz: Math.cos(m.a), set: false })
  }

  dropStrip(id) { const s = this.strips.get(id); if (!s) return; this.game.scene.remove(s.mesh); s.mesh.dispose(); this.strips.delete(id) }

  // every machine looks after the tyres of the cars it moves
  tyres() {
    const g = this.game
    for (const s of this.strips.values()) {
      if (!s.set) { const h = g.world.ready(s.x, s.z, 8) && g.world.ground(s.x, s.z, s.y + 2, 5, _o); if (h) { s.mesh.position.y = h.y + 0.02; s.set = true } }
      for (const v of g.vehicles.list) {
        if (v.rail || !v.def.wheels || Math.abs(v.speed) < 2 || !g.vehicles.isMine(v)) continue
        const dx = v.pos.x - s.x, dz = v.pos.z - s.z
        if (dx * dx + dz * dz > 400 || Math.abs(v.pos.y - s.y) > 2.5) continue
        v.def.feet.forEach((f, i) => {
          _p.set(f[0], 0, f[2]).applyQuaternion(_q.copy(v.quat)).add(v.pos)
          const x = _p.x - s.x, z = _p.z - s.z
          if (Math.abs(x * s.fx + z * s.fz) > 0.45 || Math.abs(x * s.fz - z * s.fx) > s.w / 2) return
          const k = v.kind === 'bike' ? i >> 1 : i
          if (!(v.dmg.tyres & (1 << k))) { v.dmg.burst(k); v.dmg.changed() }
        })
      }
    }
  }

  update(dt) {
    const g = this.game
    this.tyres()
    if (!g.isHost) return
    this._tow(dt)
    for (const b of [...this.list]) {
      b.t += dt
      if (b.todo.length && this.S.maySpawn()) {
        const q = b.todo.shift()
        if (q.u.gone) continue
        const n = q.u.recruit()
        q.u.due--
        const h = g.world.ready(q.x, q.z, 6) ? g.world.ground(q.x, q.z, b.y + 2, 6, _o)?.y : g.nav.heightAt(q.x, q.z)
        n.pos.set(q.x, h ?? b.y, q.z)
        n.yaw = q.yaw
        n.cop.mode = 'block'
        n.cop.post = { x: q.x, z: q.z, yaw: q.yaw }
      }
      const p = b.target, past = (p.pos.x - b.x) * b.fx + (p.pos.z - b.z) * b.fz, d = dist(p.pos, b)
      if (p.wanted && p.alive && b.t < 75 && d < 260 && !(past > 35) && !(p.vehicle === null && d < 40 && b.t > 6)) continue
      // every car needs somebody to drive it away: the officers still on their way out come first
      if ((b.over = (b.over || 0) + dt) < 9 && b.todo.some(q => !q.u.gone && !q.u.crew.length)) continue
      this.list.splice(this.list.indexOf(b), 1)
      setTimeout(() => { this.dropStrip(b.id); g.sysSend('police', { k: 'spkx', id: b.id }) }, 9000)
      for (const u of b.units) {
        u.due = 0
        this.left.push(u)
        if (!this.S.units.includes(u)) continue
        for (const n of u.crew) if (n.alive) { n.cop.post = null; n.cop.cover = null; n.cop.mode = 'hunt' }
        u.mode = 'foot'
        u.t = 5
      }
    }
  }

  // cars whose crew is gone (dead, or off on foot) go as soon as nobody sees them
  _tow(dt) {
    if ((this.leftT -= dt) > 0) return
    this.leftT = 1
    const g = this.game
    for (let i = this.left.length - 1; i >= 0; i--) {
      const u = this.left[i], v = u.v
      if (!g.vehicles.byId.has(v.id) || v.occupants.some(o => o?.isPlayer) || v.owner !== null) { this.left.splice(i, 1); continue }
      if (!u.gone || g.playerList().some(p => dist(p.pos, v.pos) < 45) || this.S.traffic?.seen(v.pos.x, v.pos.y + 1, v.pos.z)) continue
      this.left.splice(i, 1)
      g.net?.sendVehicleRemove(v)
      g.vehicles.remove(v)
    }
  }

  clear() { this.left.length = 0; for (const id of [...this.strips.keys()]) this.dropStrip(id); this.list.length = 0 }
}
