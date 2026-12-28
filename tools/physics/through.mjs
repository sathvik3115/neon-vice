// The ground list of a car in the busiest corner of the map, and the net below the streets. PORT=... tools/slot.sh node tools/physics/through.mjs
import { open, ok, failed } from './play.mjs'
const o = await open({ quality: 'low', pos: '668,722' }); await o.sleep(4500)
const r = await o.ev(async () => {
  const g = __nv.game, W = g.world, C = await import('/src/vehicles/CarModels.js'); g.debug.god = true; g.traffic.update = () => {}; await C.ensureVehicle('regent'); for (const v of [...g.vehicles.list]) g.vehicles.remove(v)
  const out = { through: 0, tried: 0, most: 0 }; let v
  for (let k = 0; k < 40; k++) { const x = 655 + (k % 8) * 3.2, z = 708 + ((k / 8) | 0) * 4, y = W.ground(x, z, 8, 8, {})?.y; if (!(y > 2 && y < 5)) continue; v = g.vehicles.spawn('regent', x, y + 0.3, z, k); v.mission = v.active = v.settled = true; fast(1.2); out.tried++; out.most = Math.max(out.most, v.motion.rb.nt || 0); if (v.pos.y < y - 0.8) out.through++; g.vehicles.remove(v) }
  // the net: put under the street, falling
  const y = W.ground(690, 760, 8, 8, {}).y; v = g.vehicles.spawn('regent', 690, y + 0.1, 760, 0); v.mission = v.active = v.settled = true; v.fuel = 1; v.locked = v.hotwire = false; v.enter(g.player, 0); g.local.entry.phase = null; __nv.input.down.add('up'); fast(1.2); out.awake = v.motion.mode; v.pos.y -= 2.4; v.vel.y = -5; fast(0.8); __nv.input.down.clear(); fast(1.2); out.car = +(v.pos.y - W.ground(v.pos.x, v.pos.z, y + 2, 6, {}).y).toFixed(2); out.at = v.pos.y; g.local.entry.leave(true); g.vehicles.remove(v)
  const L = g.local, b = L.body; L.teleport(690, y + 0.1, 764, 0); __nv.input.down.add('up'); fast(1.2); __nv.input.down.clear(); fast(0.6); const y2 = b.pos.y; b.pos.y -= 2.5; b.grounded = false; b.vel.y = -6; fast(1); out.me = +(b.pos.y - y2).toFixed(2); out.over = g.physics.over
  return out })
ok('no car drops through the road where there is most of it', !r.through && r.tried > 15, JSON.stringify(r)); ok('a car below the street is put back', Math.abs(r.car) < 0.6 && r.at > 3, r.car); ok('so is somebody on foot', Math.abs(r.me) < 0.6, r.me)
await o.done(failed() ? 1 : 0)
