// A car pressed against heavy vehicles from every side, with random keys: does it ever go through the road, or the player under the city?
//   PORT=... tools/slot.sh node tools/physics/press.mjs [seed] [seconds]
import { open, ok, failed } from './play.mjs'
const [seed = '1', secs = '45'] = process.argv.slice(2), o = await open({ quality: 'low', pos: '676,1000' }); await o.sleep(3000)
await o.ev(async () => { const g = __nv.game, C = await import('/src/vehicles/CarModels.js'); g.debug.god = true; g.wanted.crime = () => {}; g.traffic.update = () => {}; for (const id of ['grumble', 'bayline', 'packhorse', 'gravelback', 'colossus', 'regent']) await C.ensureVehicle(id); for (const v of [...g.vehicles.list]) g.vehicles.remove(v) })
const t0 = Date.now(); let n = 0, bad = 0; const how = {}
while (Date.now() - t0 < +secs * 1000) {
  const r = await o.ev(([seed, n]) => {
    const g = __nv.game, I = __nv.input; let s = seed * 7919 + n * 104729 + 7; const R = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
    const l = g.roads.randomLanePoint(676, 1000, 5, 90, R, 5); if (!l) return null
    const q = { x: l.x, z: l.z, yaw: l.yaw }, y = g.world.ground(q.x, q.z, 12, 30, {})?.y; if (!(y > 1)) return null
    const id = ['grumble', 'bayline', 'packhorse', 'gravelback', 'colossus'][(R() * 5) | 0], mode = ['rail', 'rail moving', 'parked', 'active'][(R() * 4) | 0], T = g.vehicles.spawn(id, q.x, y + 0.05, q.z, q.yaw); T.mission = true
    if (mode[0] === 'r') { T.rail = true; T.speed = 0 } else if (mode === 'active') { T.active = T.settled = true }
    const side = [Math.PI, 0, Math.PI / 2, -Math.PI / 2][(R() * 4) | 0], a = q.yaw + side + (R() - 0.5) * 0.5, d = (Math.abs(Math.cos(side)) > 0.5 ? T.halfLen + 3.4 : T.def.bodyWidth / 2 + 3.4) + R() * 5, x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d, y1 = g.world.ground(x, z, y + 3, 8, {})?.y
    if (!(y1 > 1)) { g.vehicles.remove(T); return null }
    const v = g.vehicles.spawn('regent', x, y1 + 0.05, z, a + Math.PI + (R() - 0.5) * 0.6); v.mission = true; v.locked = v.hotwire = false; v.fuel = 1; if (g.player.vehicle) g.local.entry.leave(true); v.enter(g.player, 0); g.local.entry.phase = null; fast(0.2)
    let low = 9, at = null, up = 0; const log = []
    for (let k = 0; k < 9 && low > -1; k++) { I.down.clear(); const w = R(); I.down.add(w < 0.65 ? 'up' : 'down'); const h = R(); if (h < 0.3) I.down.add('left'); else if (h < 0.6) I.down.add('right'); if (R() < 0.1) I.down.add('jump')
      for (let j = 0; j < 12; j++) { if (mode === 'rail moving') { const m = Math.sin((k * 12 + j) * 0.09) * 5; T.pos.x += Math.sin(T.yaw) * m * 0.05; T.pos.z += Math.cos(T.yaw) * m * 0.05; T.vel.set(Math.sin(T.yaw) * m, 0, Math.cos(T.yaw) * m); T.speed = m } fast(0.05)
        const h2 = v.pos.y - (g.nav.heightAt(v.pos.x, v.pos.z) ?? v.pos.y); if (h2 < low) { low = h2; at = [k, +v.rb.R[4].toFixed(2), +v.speed.toFixed(1), v.pos.toArray().map((c) => +c.toFixed(1)).join()] } up = Math.max(up, h2); if (v.sunk || !g.player.vehicle) { low = Math.min(low, -5); break } } }
    I.down.clear(); const out = { n, id, mode, side: +side.toFixed(1), low: +low.toFixed(2), up: +up.toFixed(1), at, sunk: v.sunk, tr: +(T.pos.y - y).toFixed(2), hp: Math.round(v.hp) }; if (g.player.vehicle) g.local.entry.leave(true); g.vehicles.remove(v); g.vehicles.remove(T); g.local.teleport(676, 5, 1000, 0); fast(0.1); return out
  }, [+seed, n]).catch((e) => ({ err: String(e).slice(0, 200) })); n++
  if (!r) continue; if (r.err) { console.log(r.err); break } how[r.mode] = (how[r.mode] || 0) + 1; if (r.low < -1.2 || r.up > 3) { bad++; console.log(JSON.stringify(r)) }
}
ok('no car goes through the road or up into the air', !bad, `${bad} of ${JSON.stringify(how)}`); await o.done(failed() ? 1 : 0)
