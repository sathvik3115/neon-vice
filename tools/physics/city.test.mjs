// The city with damage switched on, run faster than life: does traffic wreck itself, does the police still arrive, can a
// fleeing car be stopped by ramming.   PORT=3134 node tools/physics/city.test.mjs (dev server with NO_HMR=1, tools/slot.sh)
import { open, ok, failed } from './play.mjs'
const MIN = +(process.argv[2] || 8), o = await open({ quality: 'medium', pos: '676,1000', size: [960, 540] }); await o.sleep(6000)
await o.ev(async () => { const g = __nv.game; g.debug && (g.debug.god = true); window.N = {}; for (const k of ['engineDead', 'vehicleFire', 'vehicleExploded', 'vehicleBurnt', 'vehicleImpact', 'lampBroken']) g.events.on(k, (e) => { if (k === 'lampBroken' && !e.off) return; N[k] = (N[k] || 0) + 1 }); window.F = []; window.each = () => {} })
const spots = [[676, 1000], [740, 470], [-468, -1120], [-592, 142], [700, 903]]
let heap = []
const cdp = await o.page.context().newCDPSession(o.page)
for (let m = 0; m < MIN * 2; m++) {
  await o.ev(([x, z]) => { const g = __nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 0.6, z, 0); g.wanted.clear(g.player) }, spots[Math.floor(m / 2) % spots.length]); await o.sleep(2500)
  for (let i = 0; i < 3; i++) { await o.ev(() => fast(10)); await o.sleep(150) }
  if (m % 2) await cdp.send('HeapProfiler.collectGarbage')
  heap.push(await o.ev(() => [__nv.game.vehicles.list.length, __nv.game.vehicles.list.filter(v => v.hp < 700).length, __nv.game.vehicles.list.filter(v => v.lost).length, __nv.game.props.fixtures.stats().out, Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6)]))
}
const n = await o.ev(() => ({ ...N }))
console.log('minutes of city', MIN, JSON.stringify(n), 'cars, hurt, lost, posts out, MB:', heap.filter((_, i) => i % 2).map(h => h.join('/')).join('  '))
ok('traffic left to itself does not wreck itself', (n.engineDead || 0) <= MIN / 2 && (n.vehicleExploded || 0) <= 1, JSON.stringify(n)); ok('hardly a post is run down by traffic', (n.lampBroken || 0) <= 2, n.lampBroken || 0)
// ---- police: four stars, the player drives in circles
await o.ev(() => { for (const k in N) delete N[k]; const g = __nv.game, p = g.player.pos, v = g.vehicles.spawn('regent', p.x + 3, p.y + 0.1, p.z, 0); v.settled = v.active = true; v.hp = 3000; v.enter(g.player, 0); window.ME = v; g.wanted.set(g.player, 4) }); await o.sleep(500)
for (let i = 0; i < 12; i++) { await o.ev((i) => { const g = __nv.game; g.carControl.throttle = 0.6; g.carControl.steer = i % 3 ? 0.25 : -0.3; if (g.wanted.stars(g.player.id) < 3) g.wanted.set(g.player, 4); fast(8) }, i); await o.sleep(200) }
{ const r = await o.ev(() => { const g = __nv.game, S = g.systems.get('police'), u = S.units?.filter(u => !u.gone) || []; return { stars: g.wanted.stars(g.player.id), units: u.length, lost: u.filter(u => u.v.lost).length, hp: u.map(u => Math.round(u.v.hp)), near: u.filter(u => u.v.pos.distanceTo(g.player.pos) < 80).length, n: { ...N } } }); ok('police: units on the road, most of them whole', r.units > 0 && r.lost <= r.units / 2, JSON.stringify(r)) }
// ---- a fleeing car is stopped by ramming
await o.ev(() => __nv.game.local.teleport(676, (__nv.game.nav.heightAt(676, 960) ?? 4) + 0.5, 960, 0)); await o.ev(() => { const g = __nv.game, p = g.player.pos; if (!g.vehicles.byId.has(ME.id) || ME.lost) { window.ME = g.vehicles.spawn('regent', p.x, p.y, p.z, 0); ME.hp = 3000; ME.settled = ME.mission = true } if (g.player.vehicle !== ME) { g.player.vehicle?.removeOccupant(g.player); ME.enter(g.player, 0) } ME.motion.put(676, p.y, 940, 0) }); await o.sleep(2500)
{ const r = await o.ev(() => { const g = __nv.game, a = ME, out = [], X = 670, Z = 940, Y = g.world.ground(X, Z, 12, 30, {}).y; g.wanted.clear(g.player); for (const q of [...g.vehicles.list]) if (q !== a && q.pos.distanceTo(g.player.pos) < 200) { if (q.ai) g.traffic.drop(q.ai); g.vehicles.remove(q) } for (let k = 0; k < 6; k++) { const v = g.vehicles.spawn('stallion', X, Y + 0.05, Z, -0.2); v.settled = v.active = v.mission = true; v.hp = 665; fast(0.4); let hits = 0; for (; hits < 12 && v.hp > 665 * 0.55; hits++) { v.motion.put(X, Y + 0.02, Z, -0.2); a.motion.put(X + Math.sin(0.2) * 7, Y + 0.05, Z - Math.cos(0.2) * 7, -0.2); fast(0.2); a.vel.set(-Math.sin(0.2) * 11, 0, Math.cos(0.2) * 11); a.active = v.active = true; fast(1.1) } out.push([hits, Math.round(v.hp)]); g.vehicles.remove(v) } return out }); const h = r.map(x => x[0]); ok('vigilante: 2 to 8 rams at 40 km/h stop a car of the first level', h.every(x => x >= 2 && x <= 8), JSON.stringify(r)) }
console.log('physics', JSON.stringify(await o.ev(() => __nv.game.physics.stats())))
await o.done(failed())
