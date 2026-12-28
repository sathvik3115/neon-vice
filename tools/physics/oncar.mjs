// On foot at vehicles: how close one gets from all sides, and standing on bonnet and roof. PORT=... tools/slot.sh node tools/physics/oncar.mjs
import { open, ok, failed } from './play.mjs'
const o = await open({ quality: 'low', pos: '676,1000' }); await o.sleep(3000)
const ids = process.argv[2]?.split(',') || ['regent', 'navaja', 'hauler', 'packhorse', 'razor']
const r = await o.ev(async (ids) => {
  const g = __nv.game, I = __nv.input, L = g.local, b = L.body, C = await import('/src/vehicles/CarModels.js'), out = {}; g.debug.god = true; g.traffic.update = () => {}; g.wanted.crime = () => {}
  for (const v of [...g.vehicles.list]) g.vehicles.remove(v); for (const n of [...g.npcs.list]) g.npcs.remove(n)
  const X = b.pos.x, Z = b.pos.z, dist = (v) => { const x = b.pos.x - v.pos.x, z = b.pos.z - v.pos.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw), lx = x * c - z * s, lz = x * s + z * c, qx = Math.max(0, Math.abs(lx) - v.def.bodyWidth / 2), qz = Math.max(0, Math.abs(lz) - v.halfLen); return Math.hypot(qx, qz) }
  for (const id of ids) {
    await C.ensureVehicle(id); const y = g.world.ground(X, Z, 12, 30, {}).y, v = g.vehicles.spawn(id, X, y + 0.05, Z, 0); v.mission = true; await new Promise((k) => setTimeout(k, 300)); fast(1)
    const gaps = []; let side = 0
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; I.down.clear(); L.teleport(v.pos.x + Math.sin(a) * (v.halfLen + 2.5), y + 0.1, v.pos.z + Math.cos(a) * (v.halfLen + 2.5), a + Math.PI); fast(0.3); g.cam.yaw = a; I.down.add('up'); let best = 9, jump = 0, px = b.pos.x, pz = b.pos.z; for (let i = 0; i < 40; i++) { fast(1 / 30); best = Math.min(best, dist(v)); jump = Math.max(jump, Math.hypot(b.pos.x - px, b.pos.z - pz)); px = b.pos.x; pz = b.pos.z } gaps.push(+best.toFixed(2)); side = Math.max(side, jump) }
    // onto it: run at the nose and jump
    I.down.clear(); L.teleport(v.pos.x, y + 0.1, v.pos.z + v.halfLen + 4, Math.PI); fast(0.3); g.cam.yaw = 0; I.down.add('up'); let on = 0; for (let i = 0; i < 80; i++) { if (dist(v) < 1.3) I.down.add('jump'); fast(1 / 30); I.down.delete('jump'); if (b.grounded && b.pos.y > v.pos.y + 0.45) on = Math.max(on, b.pos.y - v.pos.y) }
    I.down.clear(); L.teleport(v.pos.x, v.pos.y + v.def.height + 0.6, v.pos.z - v.halfLen * 0.15, 0); fast(1.5); const roof = [b.grounded, +(b.pos.y - v.pos.y).toFixed(2), +v.def.height.toFixed(2)], p = b.pos.clone(); fast(2); roof.push(+Math.hypot(b.pos.x - p.x, b.pos.z - p.z).toFixed(2))
    out[id] = { most: Math.max(...gaps), least: Math.min(...gaps), step: +side.toFixed(2), climbed: +on.toFixed(2), roof }; g.vehicles.remove(v)
  }
  I.down.clear(); return out
}, ids)
for (const id in r) ok(id + ': bodywork within reach from every side, nobody thrown aside, one stands still on the roof and gets onto the bonnet', r[id].most < 0.5 && r[id].step < 0.45 && (id === 'razor' || r[id].roof[0] && Math.abs(r[id].roof[1] - r[id].roof[2]) < 0.35 && r[id].roof[3] < 0.05 && (r[id].roof[2] > 2.3 || r[id].climbed > 0.6)), JSON.stringify(r[id]))
await o.done(failed() ? 1 : 0)
