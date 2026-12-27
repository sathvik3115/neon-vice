// The drivers of the game (races, police, ambulances) on the real road graph, on a flat city, without a browser:
//   node tools/physics/drivers.mjs [track ...]      each kind of car alone on each course: time, how far off its line, bumps
import { readFileSync } from 'node:fs'
import { Roads } from '../../src/world/Roads.js'
import { Racer } from '../../src/systems/races/racer.js'
import { TRACKS, build, runway } from '../../src/systems/races/tracks.js'
import { Lab, defOf, pos, yawOf, f, upright } from './lab.mjs'

const roads = new Roads(JSON.parse(readFileSync(new URL('../../public/world/roads.json', import.meta.url))))
const quiet = { x: 0, y: 0, z: 0 }
export function drive(T, id, skill = 1, { most = 900, log = false } = {}) {
  build({ roads }, T)
  const way = runway(T), L = new Lab().floor(-3000, -3000, 3000, 3000), p = way.pts[Math.max(1, way.pts.findIndex(q => q.s >= way.zero))], q = way.pts[Math.max(2, way.pts.findIndex(q => q.s >= way.zero) + 1)]
  const c = L.car(id, p.x, 0, p.z, Math.atan2(q.x - p.x, q.z - p.z)), d = defOf(id)
  const game = { time: 0, roads, nav: { isOpen: () => true, heightAt: () => 0 }, vehicles: { list: [] }, npcs: { list: [] }, playerList: () => [{ pos: v.pos }], world: { ready: () => true }, weather: { wetness: c.wet }, traffic: { seen: () => true, agents: [] } }
  const v = { def: d, pos: { x: p.x, y: 0, z: p.z, set(x, y, z) { this.x = x; this.y = y; this.z = z } }, vel: { x: 0, y: 0, z: 0, set() {} }, quat: { setFromEuler() {}, setFromAxisAngle() {} }, yaw: 0, speed: 0, radius: d.width * 0.46, halfLen: d.length / 2, kind: d.kind, get yawRate() { return c.body.V[4] } }
  game.vehicles.list.push(v)
  const D = new Racer(game, v, way, way.zero, 0, skill, T.top); D.held = false; D.far = false; v.rail = false
  const step = () => { const s = pos(c); v.pos.x = s.x; v.pos.y = 0; v.pos.z = s.z; v.yaw = yawOf(c); v.speed = c.speed; v.vel.x = c.body.V[0]; v.vel.z = c.body.V[2] }
  let off = 0, far = 0, n = 0, sum = 0, tip = 0, at = null, slide = 0
  const total = T.line.total, steps = L.run(most, () => {
    game.time = L.time; step(); D.nearT = 9; D.dist = 0; D.update(1 / 60); c.ctl = D.control(v, 1 / 60)
    n++; sum += D.off; if (D.off > off) { off = D.off; at = [f(v.pos.x, 0), f(v.pos.z, 0), f(v.speed, 0)] } if (D.off > 3) far++; if (upright(c) < 0.7) tip++; slide = Math.max(slide, Math.abs(c.beta))
    if (log && n % 60 === 0) console.log(f(L.time, 0), f(D.run, 0), 'v', f(v.speed, 1), 'off', f(D.off, 1), 'steer', f(c.ctl.steer), 'gas', f(c.ctl.throttle), 'b', f(c.beta, 2))
    return D.run < total && D.jams < 3
  })
  return { track: T.id, id, done: D.run >= total, time: f(steps / 60, 1), kmh: f(D.run / (steps / 60) * 3.6, 0), off: f(off, 1), at, avg: f(sum / n, 2), wide: f(far / 60, 1), tip, slide: f(slide / Math.PI * 180, 0), jams: D.jams }
}
if (import.meta.url === 'file://' + process.argv[1]) {
  const want = process.argv.slice(2).filter(a => a[0] !== '-')
  for (const T of TRACKS) if (T.kind === 'car' && (!want.length || want.includes(T.id))) for (const id of new Set([T.cars[0], T.cars[T.cars.length - 1]])) console.log(JSON.stringify(drive(T, id, 1, { log: process.argv.includes('-v') })))
}
