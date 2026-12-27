// The drivers of the game (races, police, ambulances) on the real road graph, on a flat city, without a browser:
//   node tools/physics/drivers.mjs [track ...]      each kind of car alone on each course: time, how far off its line, bumps
import { readFileSync } from 'node:fs'
import { Roads } from '../../src/world/Roads.js'
import { RoadDriver } from '../../src/systems/police/driver.js'
import { Racer } from '../../src/systems/races/racer.js'
import { TRACKS, build, runway } from '../../src/systems/races/tracks.js'
import { Lab, defOf, pos, yawOf, f, upright } from './lab.mjs'

const roads = new Roads(JSON.parse(readFileSync(new URL('../../public/world/roads.json', import.meta.url))))
const quiet = { x: 0, y: 0, z: 0 }
// a service driver through a string of places, as in the side jobs
export function errand(id, stops, top = 24, { log = false, most = 600 } = {}) {
  const at = (x, z) => { const n = roads.nearestLane(x, z, null, null, 120), l = roads.lanes[n.lane.id ?? n.lane]; return roads.pointAt(n.lane, Math.max(3, Math.min(n.lane.length - 3, n.s)), {}) }
  const a = at(...stops[0]), L = new Lab().floor(-3000, -3000, 3000, 3000), c = L.car(id, a.x, 0, a.z, a.yaw), d = defOf(id); c.ridden = d.kind === 'bike'
  const V = (x, y, z) => ({ x, y, z, set() {}, length() { return Math.hypot(this.x, this.z) } })
  const v = { def: d, pos: V(a.x, 0, a.z), vel: V(0, 0, 0), quat: { setFromEuler() {}, setFromAxisAngle() {} }, yaw: a.yaw, speed: 0, radius: d.width * 0.46, halfLen: d.length / 2, kind: d.kind, get yawRate() { return c.body.V[4] } }
  const game = { time: 0, roads, nav: { isOpen: () => true, heightAt: () => 0 }, vehicles: { list: [v] }, npcs: { list: [] }, playerList: () => [{ pos: v.pos }], world: { ready: () => true }, weather: { wetness: 0 }, traffic: { seen: () => true, agents: [] } }
  const D = new RoadDriver(game, v, top); D.far = false; v.rail = false
  let way = 0, off = 0, sum = 0, n = 0, where = null, px = a.x, pz = a.z, fell = 0, i = 1, slide = 0; const legs = []
  L.run(most, () => {
    game.time = L.time; const s = pos(c); v.pos.x = s.x; v.pos.z = s.z; v.yaw = yawOf(c); v.speed = c.speed; v.vel.x = c.body.V[0]; v.vel.z = c.body.V[2]
    way += Math.hypot(s.x - px, s.z - pz); px = s.x; pz = s.z
    const g = at(...stops[i]), q = Math.hypot(g.x - s.x, g.z - s.z)
    if (q < 6) D.halt(); else if (q < 34) D.direct(g.x, g.z, Math.max(3.5, q * 0.45)); else D.go(g.x, g.z)
    D.nearT = 9; D.update(1 / 60); c.ctl = D.control(v, 1 / 60)
    if (D.mode === 'route' && D.pts) { n++; sum += D.off; if (D.off > off) { off = D.off; where = [f(s.x, 0), f(s.z, 0), f(c.speed, 0)] } }
    slide = Math.max(slide, Math.abs(c.beta)); if (upright(c) < 0.4) fell++
    if (log && Math.round(L.time * 60) % 60 === 0) console.log(f(L.time, 0), D.mode, 'left', f(q, 0), 'v', f(c.speed, 1), 'off', f(D.off, 1), 'steer', f(c.ctl.steer), 'gas', f(c.ctl.throttle), 'lean', f(c.lean, 2), 'b', f(c.beta, 2))
    if (q < 6 && Math.abs(c.speed) < 1) { legs.push(f(L.time, 0)); if (++i >= stops.length) return false }
    return D.jams < 4 && fell < 30
  })
  return { id, done: i >= stops.length, legs, km: f(way / 1000, 2), kmh: f(way / L.time * 3.6, 0), off: f(off, 1), at: where, avg: f(sum / n, 2), fell, slide: f(slide / Math.PI * 180, 0), jams: D.jams }
}
// a place beside the road, close by: arrives, or goes round it?
export function beside(id, x, z) {
  const L = new Lab().floor(-100, -100, 100, 100), c = L.car(id), d = defOf(id); c.ridden = d.kind === 'bike'
  const V = (x, y, z) => ({ x, y, z, set() {}, length() { return Math.hypot(this.x, this.z) } }), v = { def: d, pos: V(0, 0, 0), vel: V(0, 0, 0), quat: { setFromEuler() {}, setFromAxisAngle() {} }, yaw: 0, speed: 0, radius: d.width * 0.46, halfLen: d.length / 2, kind: d.kind, get yawRate() { return c.body.V[4] } }
  const D = new RoadDriver({ time: 0, roads, nav: { isOpen: () => true, heightAt: () => 0 }, vehicles: { list: [v] }, npcs: { list: [] }, playerList: () => [{ pos: v.pos }], world: { ready: () => true }, weather: { wetness: 0 }, traffic: { seen: () => true, agents: [] } }, v, 24); D.far = false; v.rail = false
  let q = 0; const n = L.run(40, () => { const s = pos(c); v.pos.x = s.x; v.pos.z = s.z; v.yaw = yawOf(c); v.speed = c.speed; q = Math.hypot(x - s.x, z - s.z); if (q < 1.6) D.halt(); else D.direct(x, z, Math.max(3.5, q * 0.45)); D.nearT = 9; D.update(1 / 60); c.ctl = D.control(v, 1 / 60); return !(q < 1.8 && Math.abs(c.speed) < 0.6) })
  return n < 2400 ? f(n / 60, 1) : null
}
export function drive(T, id, skill = 1, { most = 900, log = false, traffic = 0, hands = null, top = 0 } = {}) {
  build({ roads }, T)
  const way = runway(T), L = new Lab().floor(-3000, -3000, 3000, 3000), p = way.pts[Math.max(1, way.pts.findIndex(q => q.s >= way.zero))], q = way.pts[Math.max(2, way.pts.findIndex(q => q.s >= way.zero) + 1)]
  const c = L.car(id, p.x, 0, p.z, Math.atan2(q.x - p.x, q.z - p.z)), d = defOf(id); c.ridden = d.kind === 'bike'
  const game = { time: 0, roads, nav: { isOpen: () => true, heightAt: () => 0 }, vehicles: { list: [] }, npcs: { list: [] }, playerList: () => [{ pos: v.pos }], world: { ready: () => true }, weather: { wetness: c.wet }, traffic: { seen: () => true, agents: [] } }
  const v = { def: d, pos: { x: p.x, y: 0, z: p.z, set(x, y, z) { this.x = x; this.y = y; this.z = z } }, vel: { x: 0, y: 0, z: 0, set() {} }, quat: { setFromEuler() {}, setFromAxisAngle() {} }, yaw: 0, speed: 0, radius: d.width * 0.46, halfLen: d.length / 2, kind: d.kind, get yawRate() { return c.body.V[4] } }
  game.vehicles.list.push(v)
  const D = new Racer(game, v, way, way.zero, 0, skill, top || T.top); D.held = false; D.far = false; v.rail = false
  const step = () => { const s = pos(c); v.pos.x = s.x; v.pos.y = 0; v.pos.z = s.z; v.yaw = yawOf(c); v.speed = c.speed; v.vel.x = c.body.V[0]; v.vel.z = c.body.V[2] }
  // slow cars on the same course, one every so many metres, and as many coming the other way
  const slow = []
  if (traffic) for (let s = way.zero + 60; s < way.end - 10; s += traffic) for (const way1 of [1, -1]) { const g = { s: s + (way1 < 0 ? traffic / 2 : 0), way: way1, sp: 8 + (s % 5), def: { ...defOf('regent'), balls: [-1.55, 0, 1.55] }, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, z: 0 }, radius: 0.95, halfLen: 2.5, yaw: 0, speed: 0 }; slow.push(g); game.vehicles.list.push(g) }
  const along = (g, h) => { g.s += g.sp * g.way * h; if (g.s < way.zero || g.s > way.end) g.s = g.way > 0 ? way.zero : way.end; D.i = 1; const o = {}; let lo = 1, hi = way.pts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (way.pts[m].s < g.s) lo = m + 1; else hi = m } const a = way.pts[lo - 1], b = way.pts[lo], t = Math.max(0, Math.min(1, (g.s - a.s) / (b.s - a.s || 1))), y = Math.atan2(b.x - a.x, b.z - a.z), side = g.way < 0 ? 3.6 : 0; g.pos.x = a.x + (b.x - a.x) * t + Math.cos(y) * side; g.pos.z = a.z + (b.z - a.z) * t - Math.sin(y) * side; g.yaw = g.way > 0 ? y : y + Math.PI; g.vel.x = Math.sin(g.yaw) * g.sp; g.vel.z = Math.cos(g.yaw) * g.sp; g.speed = g.sp }
  const held = []; let lateT = 0
  let knocks = 0, hard = 0, clear = new Map()
  const bump = () => { for (const g of slow) { const dx = g.pos.x - v.pos.x, dz = g.pos.z - v.pos.z; if (dx * dx + dz * dz > 40) continue; const f0 = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw), l = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw); if (Math.abs(f0) < v.halfLen + 2.3 && Math.abs(l) < 1.75) { if (!(L.time - (clear.get(g) ?? -9) < 1.5)) { knocks++; hard = Math.max(hard, Math.hypot(v.vel.x - g.vel.x, v.vel.z - g.vel.z)) } clear.set(g, L.time) } } }
  let off = 0, far = 0, n = 0, sum = 0, tip = 0, at = null, slide = 0
  const total = T.line.total, steps = L.run(most, () => {
    game.time = L.time; step(); if (slow.length) { const i = D.i; for (const g of slow) along(g, 1 / 60); D.i = i; bump() } D.nearT = 9; D.dist = 0; D.update(1 / 60); c.ctl = D.control(v, 1 / 60)
    if (hands) {
      // a person: sees it late, decides eight times a second, and a key knows no half
      const q = hands === 'keys' ? (x, e) => (x > e ? 1 : x < -e ? -1 : 0) : (x) => Math.round(x * 5) / 5
      if ((lateT -= 1 / 60) <= 0) { lateT = 0.125; held.push({ throttle: hands === 'keys' ? q(c.ctl.throttle, 0.12) : q(c.ctl.throttle), steer: q(c.ctl.steer, 0.3), handbrake: false }); if (held.length > 2) held.shift() }
      c.ctl = held[0]
    }
    n++; sum += D.off; if (D.off > off) { off = D.off; at = [f(v.pos.x, 0), f(v.pos.z, 0), f(v.speed, 0)] } if (D.off > 3) far++; if (upright(c) < 0.7) tip++; slide = Math.max(slide, Math.abs(c.beta))
    if (log && n % 60 === 0) console.log(f(L.time, 0), f(D.run, 0), 'v', f(v.speed, 1), 'off', f(D.off, 1), 'steer', f(c.ctl.steer), 'gas', f(c.ctl.throttle), 'b', f(c.beta, 2))
    return D.run < total && D.jams < 3
  })
  return { track: T.id, id, done: D.run >= total, time: f(steps / 60, 1), kmh: f(D.run / (steps / 60) * 3.6, 0), off: f(off, 1), at, avg: f(sum / n, 2), wide: f(far / 60, 1), tip, slide: f(slide / Math.PI * 180, 0), jams: D.jams, knocks, hard: f(hard, 0) }
}
if (import.meta.url === 'file://' + process.argv[1]) {
  const want = process.argv.slice(2).filter(a => a[0] !== '-')
  if (process.argv.includes('-b')) for (const id of ['marrow', 'razor', 'taxi', 'ambulance', 'bayline']) console.log(id, [[5, 0], [-6, 2], [4, -5], [0, -9], [9, 6], [-3, 12]].map(([x, z]) => `${x},${z}: ${beside(id, x, z) ?? 'NEVER'} s`).join('  ')); else if (process.argv.includes('-k')) { for (const hands of ['keys', 'stick']) for (const id of want.length ? want : ['pico', 'regent', 'stallion', 'kestrel', 'navaja', 'hauler', 'gravelback', 'razor', 'scooter']) { const r = drive(TRACKS[0], id, 0.85, { hands, top: 23 }); console.log(hands, id.padEnd(11), r.done ? r.time + ' s' : 'gave up', r.kmh + ' km/h', 'off its line', r.avg, 'on average,', r.off, 'at most', r.at, 'slides', r.slide) } } else if (process.argv.includes('-e')) { for (const id of want.length ? want : ['taxi', 'ambulance', 'firetruck', 'police', 'gravelback', 'packhorse', 'bayline', 'razor', 'marrow', 'scooter', 'quad']) console.log(JSON.stringify(errand(id, [[640, 1000], [430, 760], [700, 700], [560, 1335], [640, 1000]], 24, { log: process.argv.includes('-v') }))) } else for (const T of TRACKS) if (T.kind === 'car' && (!want.length || want.includes(T.id))) for (const id of new Set([T.cars[0], T.cars[T.cars.length - 1]])) console.log(JSON.stringify(drive(T, id, 1, { traffic: process.argv.includes('-t') ? 70 : 0, log: process.argv.includes('-v') })))
}
