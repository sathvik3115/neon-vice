// What follows by itself: the trailer of the car carrier in a bend, the pedals of the bicycle.
//   PORT=... tools/slot.sh node tools/physics/trailer.mjs
import { open, ok, failed } from './play.mjs'
const o = await open({ quality: 'medium', hour: 14 }); await o.sleep(3000)
const run = (id) => o.ev(async (id) => {
  const g = __nv.game, I = __nv.input, C = await import('/src/vehicles/CarModels.js'); g.wanted.crime = () => {}; g.traffic.update = () => {}
  await C.ensureVehicle(id)
  if (g.player.vehicle) g.local.entry.leave(true)
  const l = g.roads.nearestLane(676, 1000, null, null, 200), q = g.roads.pointAt(l.lane, l.s, {})
  for (const v of [...g.vehicles.list]) g.vehicles.remove(v)
  g.local.teleport(q.x, q.y + 1, q.z, q.yaw)
  const v = window.V = g.vehicles.spawn(id, q.x, q.y + 0.3, q.z, q.yaw); v.fuel = 1; v.locked = v.hotwire = false; v.settled = v.active = v.mission = true
  fast(0.5); v.enter(g.player, 0); g.local.entry.phase = null; fast(0.3)
  const n = v.vis.userData.nodes, T = () => +(n.trailer?.rotation.y ?? 0).toFixed(3), K = () => +(n.crank?.rotation.x ?? 0).toFixed(2), r = { nodes: !!(n.trailer || n.crank), from: [T(), K()] }
  I.down.add('up'); let t = 0; while (v.speed < 4 && t < 12) { fast(0.2); t += 0.2 } r.speed = +v.speed.toFixed(1); r.up = t
  r.pedal = K(); fast(0.5); r.pedal2 = K()
  I.down.add('left'); fast(0.7); r.bend = T(); r.yaw = +v.yawRate?.toFixed(2); I.down.delete('left'); fast(3); r.after = T()
  I.down.clear(); fast(0.3); const k = K(); fast(0.5); r.roll = +(K() - k).toFixed(2); r.last = +v.speed.toFixed(1)
  return r
}, id)
const f = await run('flatbed'); await o.sleep(400); await o.shot('trailer-flatbed')
ok('the trailer swings in a bend and comes back', f.nodes && Math.abs(f.bend) > 0.02 && Math.abs(f.after) < Math.abs(f.bend) * 0.5, JSON.stringify(f))
const b = await run('bicycle'); await o.sleep(400); await o.shot('trailer-bicycle')
ok('the pedals turn under power and rest when it rolls', b.nodes && Math.abs(b.pedal2 - b.pedal) > 0.2 && Math.abs(b.roll) < 0.1, JSON.stringify(b))
await o.done(failed() ? 1 : 0)
