// Fire stations. game.places.fireStations: [{ id, name, x, z, at, bay, road, kind }]. Engines leave through the bay door
// (or are already under way when the call is far off), come home the same way, and one stands inside while nobody needs it.
import * as THREE from 'three'
import { allVehiclesReady } from '../../vehicles/CarModels.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _h = {}, _q = {}
const HEAD = 330      // metres of road left when an engine from far away first appears

// moves a vehicle along a line of points without tyres: out of a bay, over an apron, back in
export class Track {
  constructor(game, v, pts, top) {
    this.game = game; this.v = v; this.top = top; this.p = pts; this.s = 0; this.t = 0
    this.d = [0]; for (let i = 1; i < pts.length; i++) this.d.push(this.d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    this.end = this.d[pts.length - 1]
    v.rail = true; v.speed = 0
    this.lookT = 0; this.free = true
    this._put(0)
  }
  at(s, o) {
    const { p, d } = this
    let i = 1; while (i < p.length - 1 && d[i] < s) i++
    const k = Math.max(0, Math.min(1, (s - d[i - 1]) / (d[i] - d[i - 1] || 1)))
    o.x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k; o.z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k; o.y = p[i - 1][2] ?? null
    return o
  }
  _put(dt) {
    const v = this.v, g = this.game, L = Math.min(4, v.halfLen)
    // corners are cut: the nose and the tail each follow the line
    const a = this.at(Math.max(0, this.s - L), _q), ax = a.x, az = a.z, ay = a.y, b = this.at(Math.min(this.end, this.s + L), _q), yaw = Math.hypot(b.x - ax, b.z - az) > 0.5 ? Math.atan2(b.x - ax, b.z - az) : v.yaw
    const x = (ax + b.x) / 2, z = (az + b.z) / 2, f = ay ?? (g.world.ready(x, z, 8) ? g.world.ground(x, z, v.pos.y + 1.6, 6, _h)?.y : null) ?? g.nav.heightAt(x, z)
    const y = Number.isFinite(f) ? f : v.pos.y
    v.pos.set(x, dt ? v.pos.y + (y - v.pos.y) * Math.min(1, dt * 8) : y, z)
    v.yaw = dt ? v.yaw + wrap(yaw - v.yaw) * Math.min(1, dt * 6) : yaw
    v.quat.setFromEuler(_e.set(0, v.yaw, 0))
  }
  // true at the end
  update(dt) {
    const v = this.v, g = this.game
    this.t += dt
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.15; this.free = true
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), hit = (q, r) => { const dx = q.x - v.pos.x, dz = q.z - v.pos.z, f = dx * fx + dz * fz; return f > 0 && f < v.halfLen + 4 + v.speed * 0.6 && Math.abs(dx * fz - dz * fx) < r && Math.abs(q.y - v.pos.y) < 3 }
      for (const o of g.vehicles.list) if (o !== v && hit(o.pos, 2.6)) this.free = false
      for (const l of [g.playerList(), g.npcs.list]) for (const a of l) if (a.alive && !a.vehicle && hit(a.pos, 1.9)) this.free = false
    }
    const want = this.free ? Math.min(this.top, 1.5 + (this.end - this.s) * 0.8, 3 + this.s * 0.6 + this.t) : 0
    v.speed += Math.max(-10 * dt, Math.min(4 * dt, want - v.speed))
    this.s = Math.min(this.end, this.s + v.speed * dt)
    this._put(dt)
    v.vel.set(Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed)
    v.spin += v.speed / (v.def.wheelRadius || 0.4) * dt
    return this.s >= this.end - 0.6
  }
}

export class Stations {
  constructor(sys) {
    this.sys = sys; this.game = sys.game; this.t = 0; this.ready = false; this.away = new Map(); this.parked = new Map(); this.inside = new Map()
    this.list = sys.list.filter(p => p.type === 'fireStation').map(p => ({ id: p.id, name: p.name, kind: 'fireStation', x: p.at[0], z: p.at[2], at: p.at, bay: p.bay, park: p.park, way: p.way, road: { x: p.way[p.way.length - 1][0], z: p.way[p.way.length - 1][1] } }))
    ;(this.game.places ??= {}).fireStations = this.list
    allVehiclesReady().then(() => { this.ready = true }, () => {})
  }
  nearest(x, z) { let b = null, bd = Infinity; for (const s of this.list) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s } } return b }
  _near(x, z, r) { return this.game.playerList().some(p => p.pos.y < 300 && Math.hypot(p.pos.x - x, p.pos.z - z) < r) }

  // the line from the back of the bay to the street
  line(st, back = false) {
    const [x, y, z, yaw] = st.bay, s = Math.sin(yaw), c = Math.cos(yaw), l = [[x - s * 13, z - c * 13, y], [x - s * 6, z - c * 6, y], [x + s * 5, z + c * 5], ...st.way]
    return back ? l.reverse().map(([a, b], i, q) => (i >= q.length - 3 ? [a, b, y] : [a, b])) : l
  }

  // where an engine for this job begins: { x, y, z, yaw, bay } or null when no road leads there
  start(st, to) {
    const g = this.game, r = g.roads?.route(st.road, to)
    if (!r) return null
    const p = g.roads.routePoints(r, 6)
    let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)
    if (!(this.away.get(st.id) > this.sys.time) && (L < 420 || this._near(st.x, st.z, 170))) return { x: st.bay[0], y: st.bay[1], z: st.bay[2], yaw: st.bay[3], bay: true }
    let left = L
    for (let i = 1; i < p.length; i++) {
      left -= Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)
      if (left > HEAD) continue
      if (left < 90) break
      if (this._near(p[i].x, p[i].z, 75) || g.traffic?.seen(p[i].x, p[i].y + 1, p[i].z)) continue
      return { x: p[i].x, y: p[i].y, z: p[i].z, yaw: Math.atan2(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z), bay: false }
    }
    return null
  }

  // the door goes up, the engine rolls out
  leave(st, v) { this.away.set(st.id, this.sys.time + 25); this._home(st, false); this.sys.fronts?.open(st.id, 9); return new Track(this.game, v, this.line(st), 9) }
  back(st, v) { this.sys.fronts?.open(st.id, 6); const l = this.line(st, true); l.unshift([v.pos.x, v.pos.z]); return new Track(this.game, v, l, 7) }
  // keeps the door up while something is on its way through
  hold(st, v) { if (Math.hypot(v.pos.x - st.bay[0], v.pos.z - st.bay[2]) < 26) this.sys.fronts?.open(st.id, 2.2) }
  parkedIn(st) { this.away.delete(st.id); this._home(st, true) }
  _home(st, on) { this.sys.fronts?.engine(st.id, on); this.sys.tell({ f: st.id, h: on ? 1 : 0 }); if (!on) { const v = this.inside.get(st.id); if (v && this._mine(v)) this._remove(v); this.inside.delete(st.id) } }

  _mine(v) { return this.game.vehicles.byId.has(v.id) && !v.occupants.some(Boolean) && v.owner === null && !v.taken }
  _remove(v) { this.game.net?.sendVehicleRemove(v); this.game.vehicles.remove(v) }
  _spawn(x, y, z, yaw) { const g = this.game, v = g.vehicles.spawn('firetruck', x, y, z, yaw); v.station = true; g.net?.sendVehicleSpawn(v); return v }

  // host: the engine in the hall and the one on the apron
  update(dt) {
    if ((this.t -= dt) > 0 || !this.ready) return
    this.t = 0.5
    const g = this.game
    for (const v of [...this.inside.values(), ...this.parked.values()]) if (v.occupants.some(o => o?.isPlayer)) v.taken = true
    for (const st of this.list) {
      const room = this.sys.rooms.get(st.id), p = st.park
      if (!room) this.inside.delete(st.id)
      else if (!this.inside.has(st.id) && !(this.away.get(st.id) > this.sys.time)) { const b = room.head.anchors.garageBay[0], w = room.out([b[0], b[1] + 0.05, b[2]], new THREE.Vector3()); this.inside.set(st.id, this._spawn(w.x, w.y, w.z, room.dir(b[3]))) }
      if (!p) continue
      const v = this.parked.get(st.id), near = this._near(p[0], p[2], v ? 220 : 150)
      if (!v && near && g.world.ready(p[0], p[2], 12)) this.parked.set(st.id, this._spawn(p[0], (g.world.ground(p[0], p[2], p[1] + 1.5, 4, _h)?.y ?? p[1]) + 0.05, p[2], p[3]))
      else if (v && !g.vehicles.byId.has(v.id)) { if (!near) this.parked.delete(st.id) } else if (v && !near && this._mine(v)) { this._remove(v); this.parked.delete(st.id) }
    }
  }
}
