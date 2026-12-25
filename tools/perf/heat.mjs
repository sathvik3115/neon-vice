// Overheating of the player's car: calm driving, wheelspin, boiling over, rest, repair
import { open } from './lib.mjs'
const o = await open({ pos: '676,1000', extra: '&nocheck=1' })
await o.sleep(6000)
await o.ev(() => { const g = window.__nv.game, a = g.player, v = g.vehicles.spawn('stallion', a.pos.x + 3, a.pos.y, a.pos.z, Math.PI); window.T = v; v.fuel = 1; v.hotwire = v.locked = false; v.enter(a, 0); g.debug.god = true; const n = g.ui.hud.notify; window.N = []; g.ui.hud.notify = function (x, k) { window.N.push([+g.time.toFixed(0), x]); return n.call(this, x, k) } })
const st = () => o.ev(() => { const v = window.T; return { t: +window.__nv.game.time.toFixed(0), temp: +v.temp.toFixed(2), power: +v.engineOn().toFixed(2), kmh: Math.round(v.speed * 3.6), hp: Math.round(v.hp), boiled: v.boiled, burn: +v.burn.toFixed(2), eng: window.__nv.game._vehHud(v).temp.toFixed(2) } })
const keys = (l) => o.ev((l) => { const d = window.__nv.input.down; d.clear(); for (const k of l) d.add(k) }, l)
console.log('in car', JSON.stringify(await o.ev(() => [!!window.__nv.game.player.vehicle, [...window.__nv.input.down], window.T.carId])))
// what steady states mean
console.log('steady', JSON.stringify(await o.ev(async () => { const E = await import('/src/game/vehicles/Engine.js'), v = window.T, f = (o, wx) => +E.aim({ throttle: 0, speed: 0, burn: 0, hp: 1000, def: v.def, dmg: { z: [0] }, body: {}, ...o }, wx).toFixed(2), top = v.def.topSpeed
  return { idle: f({}), cruise: f({ throttle: .5, speed: top * .5 }), flatOut: f({ throttle: 1, speed: top }), flatOutHeat: f({ throttle: 1, speed: top }, { heat: 1 }), idleHeat: f({}, { heat: 1 }), burnout: f({ throttle: 1, burn: 1 }), dentedFlatOut: f({ throttle: 1, speed: top * .8, hp: 500, dmg: { z: [.8] } }), dentedCalm: f({ throttle: .4, speed: top * .4, hp: 500, dmg: { z: [.8] } }), towing: f({ throttle: 1, speed: top * .5, pulls: 1 }), towingHeat: f({ throttle: 1, speed: top * .5, pulls: 1 }, { heat: 1 }) } })))
await keys(['up', 'jump'])
// held against a kerbstone that is not there: wheelspin on the spot
await o.ev(() => { const v = window.T, s = v.simulate, p = v.pos.clone(); v.simulate = function (dt, c) { s.call(this, dt, c); if (c.handbrake) { this.pos.x = p.x; this.pos.z = p.z; this.vel.set(0, 0, 0); this.speed = 0 } } })
let shot = false
for (let i = 0; i < 16; i++) { await o.sleep(3000); const s = await st(); console.log('wheelspin', JSON.stringify(s)); if (s.temp > .85 && !shot) { shot = true; await o.shot('w5-heat-hot.jpg') } if (s.boiled) { await o.sleep(900); await o.shot('w5-heat-boiled.jpg'); break } }
for (let i = 0; i < 8; i++) { await o.sleep(2000); const s = await st(); console.log('boiled', JSON.stringify(s)); if (!s.boiled) break }
await keys([])
for (let i = 0; i < 3; i++) { await o.sleep(3000); console.log('rest', JSON.stringify(await st())) }
await o.ev(() => { window.T.temp = 0.96 }); await keys(['up']); await o.sleep(500); console.log('0.96', JSON.stringify(await st()))
await o.ev(() => { window.__nv.game.vehicles.repair(window.T) }); console.log('repaired', JSON.stringify(await st())); await keys([])
console.log('told', JSON.stringify(await o.ev(() => window.N)), 'broken', await o.ev(() => [...window.__nv.game.systems.broken].length)); console.log(o.logs.slice(0, 6).join('\n'))
await o.browser.close()
