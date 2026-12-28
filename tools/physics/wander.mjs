// Wanders through the city far faster than life, on keys, bumping into everything: does a car or its driver ever end up under the city?
//   PORT=... tools/slot.sh node tools/physics/wander.mjs [x,z] [seed] [seconds]
import { open, ok, failed } from './play.mjs'
const [pos = '676,1000', seed = '1', secs = '60'] = process.argv.slice(2), o = await open({ quality: 'low', pos }); await o.sleep(3000)
await o.ev(async ([seed, pos]) => {
  const g = __nv.game, I = __nv.input, C = await import('/src/vehicles/CarModels.js'); g.debug.god = true; g.wanted.crime = () => {}; await C.ensureVehicle('regent')
  let s = seed * 7919 + 13; window.R = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); const W = window.W = { falls: [], km: 0, n: 0, spots: 0 }
  window.begin = (at) => { if (g.player.vehicle) g.local.entry.leave(true); if (W.v) g.vehicles.remove(W.v); const l = g.roads.nearestLane(at[0], at[1], null, null, 300), q = g.roads.pointAt(l.lane, l.s, {}); g.local.teleport(q.x, q.y + 1, q.z, q.yaw); return [q.x, q.y, q.z, q.yaw] }
  window.go = (q) => { const v = W.v = g.vehicles.spawn('regent', q[0], q[1] + 0.1, q[2], q[3]); v.locked = v.hotwire = false; v.fuel = 1; v.mission = true; v.enter(g.player, 0); g.local.entry.phase = null; W.way = []; W.keyT = 0; W.stuck = 0; W.p = [q[0], q[2]] }
  window.each = (dt) => { const v = W.v; if (!v || W.over) return; W.keyT -= dt; v.fuel = 1; if (v.hp < 400) g.vehicles.repair(v)
    if (W.keyT <= 0) { W.keyT = 0.25 + R() * 1.3; I.down.clear(); const slow = Math.abs(v.speed) < 1, r = R(); I.down.add(slow && r < 0.5 || r < 0.12 ? 'down' : 'up'); const h = R(); if (h < 0.33) I.down.add('left'); else if (h < 0.66) I.down.add('right'); if (R() < 0.06) I.down.add('jump') }
    W.km += Math.hypot(v.pos.x - W.p[0], v.pos.z - W.p[1]) / 1000; W.p = [v.pos.x, v.pos.z]
    if (++W.n % 6 === 0) { W.way.push([v.pos.x, v.pos.y, v.pos.z, v.speed * 3.6, v.rb.R[4]].map((c) => +c.toFixed(1)).join(' ')); if (W.way.length > 12) W.way.shift() }
    const surf = g.nav.surfAt(v.pos.x, v.pos.z), under = v.pos.y < 1.2 && g.nav.heightAt(v.pos.x, v.pos.z) > 2.5, out = g.player.vehicle !== v
    if (under || out) { W.over = true; W.falls.push({ under, out, sunk: !!v.sunk, wrecked: !!v.wrecked, surf, nav: g.nav.heightAt(v.pos.x, v.pos.z), ready: g.world.ready(v.pos.x, v.pos.z, 5), way: W.way.slice(-7) }) } }
}, [+seed, pos])
const t0 = Date.now(); let first = pos.split(',').map(Number), k = 0
while (Date.now() - t0 < +secs * 1000) {
  const q = await o.ev((at) => { W.over = false; W.spots++; return begin(at) }, k++ ? [first[0] + (k * 97 % 500) - 250, first[1] + (k * 173 % 500) - 250] : first); await o.sleep(1300)
  await o.ev((q) => go(q), q); for (let i = 0; i < 4; i++) { await o.ev(() => { if (!W.over) fast(7, 40) }); await o.sleep(120) }
}
const r = await o.ev(() => ({ km: +W.km.toFixed(1), starts: W.spots, falls: W.falls })); const down = r.falls.filter((f) => f.under)
for (const f of r.falls) console.log(JSON.stringify(f)); ok('nobody ends up under the city', !down.length, `${r.km} km, ${r.starts} starts, ${down.length} falls, ${r.falls.length - down.length} other`); await o.done(failed() ? 1 : 0)
