// The vehicles in the real game: PORT=3163 tools/slot.sh node tools/physics/ingame.mjs [part ...] [--write]
//   parts: flip boat heli bike tow blast cost touch; `two` opens two browsers
import { readFileSync, writeFileSync } from 'node:fs'
import { open, ok as say, failed } from './play.mjs'
const parts = process.argv.slice(2).filter(a => a[0] !== '-'), on = (p) => !parts.length || parts.includes(p), rows = []
const ok = (n, y, t = '') => { rows.push([n, y, t]); return say(n, y, t) }
const o = await open({ quality: 'medium', hour: 14 })
await o.ev(async () => { const g = __nv.game; g.debug.god = true; g.wanted.crime = () => {}; await (await import('/src/vehicles/CarModels.js')).allVehiclesReady()
  // a straight piece of road without traffic
  window.lay = async (x, z, len = 60) => { let best = null; for (const l of g.roads.lanes) { if (l.turn || l.length < len) continue; const p = g.roads.pointAt(l, 4, {}), d = Math.hypot(p.x - x, p.z - z); if (!best || d < best.d) best = { d, l } } const p = g.roads.pointAt(best.l, 6, {}); if (g.player.vehicle) out(g.player.vehicle); g.local.teleport(p.x + Math.cos(p.yaw) * 4, p.y + 0.6, p.z - Math.sin(p.yaw) * 4, p.yaw); for (let i = 0; i < 80 && !g.world.ready(p.x, p.z, 50); i++) await new Promise(r => setTimeout(r, 150)); for (const a of [...g.traffic.agents]) if (a.v.pos.distanceTo(g.player.pos) < 160) g.traffic.remove(a); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw } }
  window.make = (id, p, dy = 0.2) => { const v = g.vehicles.spawn(id, p.x, p.y + dy, p.z, p.yaw); v.locked = v.hotwire = false; return v }
  window.sit = (v) => { if (g.player.vehicle) g.player.vehicle.removeOccupant(g.player); v.enter(g.player, 0); v.owner = g.net?.id ?? null; g.onEnterVehicle(v) }
  window.out = (v) => { v.removeOccupant(g.player); const e = v.exitPoint(0, v.pos.clone()); g.local.teleport(e.x, e.y + 0.3, e.z, v.yaw) }
  // the driver of the tests: sets the pedals after the game has read the keys
  const was = g.local._drive.bind(g.local); window.pedals = null; g.local._drive = (dt, input) => { was(dt, input); if (window.pedals) Object.assign(g.carControl, { throttle: 0, steer: 0, handbrake: false }, typeof pedals === 'function' ? pedals(dt) : pedals) }
})
if (on('same')) {
  // the lab must measure what the game drives
  const { CARS, defOf } = await import('./lab.mjs'), { specOf } = await import('../../src/physics/specs.js')
  const game = await o.ev(async (ids) => { const { specOf } = await import('/src/physics/specs.js'), { defOf } = await import('/src/game/vehicles/kinds.js'); return Object.fromEntries(ids.filter(id => defOf(id)).map(id => { const s = specOf(defOf(id)); return [id, [s.mass, s.com, s.comZ, s.r, s.wheelBase, s.track, s.torque, s.drag, s.mu, s.stop, ...s.box, s.clear]] })) }, CARS.filter(c => c.kind !== 'boat' && c.kind !== 'heli').map(c => c.id))
  const off = Object.entries(game).filter(([id, g]) => { const s = specOf(defOf(id)), l = [s.mass, s.com, s.comZ, s.r, s.wheelBase, s.track, s.torque, s.drag, s.mu, s.stop, ...s.box, s.clear]; return l.some((v, i) => Math.abs(v - g[i]) > 0.002 * Math.max(1, Math.abs(v))) }).map(([id]) => id)
  ok('the lab measures the same vehicles as the game drives', !off.length, `${Object.keys(game).length} vehicles, different: ${off.join() || 'none'}`)
}
if (on('flip')) {
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000), v = make('regent', p); fast(1.5); v.quat.set(0, 0, 1, 0); v.pos.y += 1.9; v.active = true; fast(3)
    const lies = v.rb.R[4], hp = v.hp; out(v); const a = v.pos; g.local.teleport(a.x + Math.cos(v.yaw) * 1.9, g.world.ground(a.x + 2, a.z, a.y + 3, 8)?.y + 0.1 || a.y, a.z - Math.sin(v.yaw) * 1.9, 0); fast(1); const said = g.interact.prompt, { setLang, lang } = await import('/src/ui/i18n.js'); __nv.input.down.add('interact'); fast(1.4); __nv.input.down.delete('interact'); fast(5); return { lies, said, up: v.rb.R[4], on: v.motion.car.on, hp, rest: v.motion.mode } })
  ok('a car on its roof: prompt, push, back on its wheels', r.lies < -0.8 && /push|wheels/i.test(r.said || '') && r.up > 0.97 && r.on === 4, JSON.stringify(r)); await o.shot('phys-flip')
}
if (on('boat')) {
  const r = await o.ev(async () => { const g = __nv.game; g.local.teleport(300, 1, -930, 0); for (let i = 0; i < 60 && !g.world.ready(300, -930, 60); i++) await new Promise(r => setTimeout(r, 150)); const v = g.vehicles.spawn('squall', 300, -0.6, -930, -1.4); v.motion.put(300, -v.def.waterline, -930, -1.4); sit(v); window.pedals = { throttle: 1 }; fast(6); const s = v.speed, y = v.pos.y; window.pedals = { throttle: 1, steer: 1 }; const w = v.yaw; fast(2); const t = v.yaw - w; window.pedals = { throttle: 1 }; let hit = 0; const { contacts } = await import('/src/physics/contacts.js'), off = contacts.on((e) => { if (e.a === v.rb || e.b === v.rb) hit = Math.max(hit, e.speed) }); fast(25); off(); window.pedals = null; const e = { s: +s.toFixed(1), y: +y.toFixed(2), turn: +t.toFixed(2), hit: +hit.toFixed(1), end: v.pos.toArray().map(n => +n.toFixed(1)), up: +v.rb.R[4].toFixed(2), hp: Math.round(v.hp) }; out(v); return e })
  ok('boat: planes, turns, is stopped by the shore', r.s > 14 && Math.abs(r.turn) > 0.5 && r.hit > 1 && Math.abs(r.end[1]) < 2, JSON.stringify(r))
}
if (on('heli')) {
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000), v = make('dragonfly', p); fast(1); sit(v); const D = __nv.input.down; window.pedals = { handbrake: true }; fast(9); const up = v.pos.y - p.y; window.pedals = { throttle: 1 }; fast(4); const s = v.speed; window.pedals = {}; fast(4); const still = v.vel.length(); D.add('crouch'); let n = 0; while (!v.landed && n++ < 60) fast(0.5); D.delete('crouch'); fast(1); window.pedals = null; const e = { up: +up.toFixed(1), s: +s.toFixed(1), still: +still.toFixed(2), landed: v.landed, hp: Math.round(v.hp), tilt: +v.rb.R[4].toFixed(3), y: +(v.pos.y - (g.world.ground(v.pos.x, v.pos.z, v.pos.y + 2, 60)?.y ?? 0)).toFixed(2) }; out(v); return e })
  ok('helicopter: climbs, flies, hovers, lands whole', r.up > 15 && r.s > 14 && r.still < 3 && r.landed && r.hp > 900 && Math.abs(r.y) < 0.4, JSON.stringify(r))
}
if (on('bike')) {
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000, 90), v = make('razor', p); fast(1); const stand = v.lean; sit(v); window.pedals = { throttle: 0.6 }; fast(3); const s = v.speed, up = v.rb.R[4]; window.pedals = { throttle: 0.2, steer: 1 }; fast(0.8); const lean = v.lean; window.pedals = { throttle: 0 }; await new Promise(r => setTimeout(r, 200)); v.vel.set(Math.sin(v.yaw) * 16, 0, Math.cos(v.yaw) * 16); const w = make('gravelback', { x: v.pos.x + Math.sin(v.yaw) * 12, y: v.pos.y, z: v.pos.z + Math.cos(v.yaw) * 12, yaw: v.yaw + 1.57 }); window.pedals = { throttle: 1 }; fast(2); window.pedals = null; const e = { stand: +stand.toFixed(2), s: +s.toFixed(1), up: +up.toFixed(2), lean: +lean.toFixed(2), thrown: g.player.vehicle !== v, fallen: v.fallen, lies: +v.rb.R[4].toFixed(2) }; g.vehicles.remove(w); if (g.player.vehicle === v) out(v); fast(3); const L = v.motion.mode; g.local.teleport(v.pos.x + 1, v.pos.y + 0.3, v.pos.z, 0); e.dead = v.dmg.dead; g.vehicles.repair(v); sit(v); window.pedals = { throttle: 0.5 }; fast(2); e.again = +v.rb.R[4].toFixed(2); e.v2 = +v.speed.toFixed(1); window.pedals = null; out(v); return e })
  ok('motorcycle: stands, leans, throws its rider, is picked up again', Math.abs(r.stand + 0.2) < 0.14 && r.s > 6 && r.lean < -0.3 && r.thrown && r.fallen && r.lies < 0.6 && r.again > 0.9 && r.v2 > 3, JSON.stringify(r))
}
if (on('tow')) {
  const r = await o.ev(async () => { const g = __nv.game, S = g.systems.get('ropes'), p = await lay(676, 1000, 90), T = make('towtruck', { ...p, x: p.x + Math.sin(p.yaw) * 6.6, z: p.z + Math.cos(p.yaw) * 6.6 }), c = make('pico', p); fast(1.5); S.fit(T); const b = S.behind(T), hooked = b === c && S.hook(T, c); sit(T); window.pedals = { throttle: 0.7 }; const a = c.pos.clone(); fast(5); window.pedals = { throttle: 0 }; const e = { hooked, moved: +c.pos.distanceTo(a).toFixed(1), gap: +(c.pos.distanceTo(T.pos) - c.halfLen - T.halfLen).toFixed(1), up: +c.rb.R[4].toFixed(2), v: +T.speed.toFixed(1), hp: Math.round(c.hp), seat: g.player.vehicle === T, gas: T.throttle, gear: T.gear, rpm: Math.round(T.rpm), power: T.motion.car.power, wheel: T.wheels.map(w => +w.spin.toFixed(1)).join('/'), touch: g.physics.solver.pool.slice(0, g.physics.solver.n).filter(k => k.a === T.rb || k.b === T.rb).map(k => (k.a === T.rb ? k.b : k.a)?.car?.carId || (k.a === T.rb ? k.b : k.a)?.prop?.kind || 'world').join() }; window.pedals = null; out(T); return e })
  ok('tow truck pulls a car', r.moved > 12 && r.gap < 4 && r.up > 0.9, JSON.stringify(r))
}
if (on('blast')) {
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000, 60), v = make('regent', p), w = make('pico', { ...p, x: p.x + Math.cos(p.yaw) * 3.2, z: p.z - Math.sin(p.yaw) * 3.2 }); g.local.teleport(p.x - Math.sin(p.yaw) * 20, p.y + 0.4, p.z - Math.cos(p.yaw) * 20, p.yaw); fast(1.5); const a = w.pos.clone(); let top = 0; window.each = () => { top = Math.max(top, w.pos.y - a.y) }; v.explode(); fast(3); window.each = null; return { pushed: +w.pos.distanceTo(a).toFixed(2), top: +top.toFixed(2), wrecked: v.wrecked, broken: g.systems.broken.size } })
  ok('an exploding car shoves its neighbour', r.wrecked && r.pushed > 0.5 && r.pushed < 14 && !r.broken, JSON.stringify(r))
}
if (on('cost')) {
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000, 90), P = g.physics, kinds = ['crate', 'barrel', 'box', 'chair', 'cone', 'bin'], cars = []; for (let i = 0; i < 9; i++) cars.push(make(['regent', 'pico', 'palmetto', 'hauler', 'stallion'][i % 5], { x: p.x + Math.sin(p.yaw) * (i * 6.5) + Math.cos(p.yaw) * (i % 2 ? 2.2 : -1.2), y: p.y, z: p.z + Math.cos(p.yaw) * (i * 6.5) - Math.sin(p.yaw) * (i % 2 ? 2.2 : -1.2), yaw: p.yaw })); fast(1.5); sit(cars[0])
    for (let i = 0; i < 46; i++) g.props?.spawn(kinds[i % 6], p.x + (Math.random() - 0.5) * 7 + Math.sin(p.yaw) * 20, p.y + 1 + i * 0.12, p.z + (Math.random() - 0.5) * 7 + Math.cos(p.yaw) * 20)
    const L = [], N = []; let cn = 0, th = 0; const u = P.update.bind(P); P.update = (dt) => { const t = performance.now(); u(dt); L.push(performance.now() - t); N.push(P.solver.n); cn = Math.max(cn, P.solver.cars.filter(b => !b.fixed).length); th = Math.max(th, P.solver.awake.length) }
    cars.forEach((c, i) => { c.controller = { control: () => ({ throttle: i % 2 ? 0.5 : -0.4, steer: Math.sin(g.time * 2 + i), handbrake: false }) } }); window.pedals = () => ({ throttle: 0.6, steer: Math.sin(g.time) }); fast(5); window.pedals = null; P.update = u; cars.forEach(c => { c.controller = null }); out(cars[0]); L.sort((a, b) => a - b); return { avg: +(L.reduce((a, b) => a + b, 0) / L.length).toFixed(2), p99: +L[Math.floor(L.length * 0.99)].toFixed(2), worst: +L[L.length - 1].toFixed(2), cars: cn, things: th, contacts: Math.max(...N), over: P.over, over6: L.filter(m => m > 6).length, frames: L.length } })
  ok('cost with nine cars and 40 things in motion: 3 ms on average, 6 ms at worst', r.avg <= 3 && r.p99 <= 6 && r.cars >= 8, JSON.stringify(r)); await o.shot('phys-cost')
}
console.log(failed() ? 'FAILED ' + failed() : 'all pass')
if (process.argv.includes('--write')) {
  const P = new URL('../../docs/PHYSICS-RESULTS.md', import.meta.url), a = '<!-- ingame -->', b = '<!-- /ingame -->', was = readFileSync(P, 'utf8'), out = `${a}\n## Vehicles in the real game (nv-move)\n\n\`tools/physics/ingame.mjs\`, medium quality.\n\n| Test | | Result |\n|---|---|---|\n${rows.map(([n, y, t]) => `| ${n} | ${y ? 'pass' : '**FAIL**'} | ${t.replace(/[{}"]/g, '').replace(/,/g, ', ').replace(/:/g, ' ')} |`).join('\n')}\n${b}`
  writeFileSync(P, was.includes(a) ? was.slice(0, was.indexOf(a)) + out + was.slice(was.indexOf(b) + b.length) : was.trimEnd() + '\n\n' + out + '\n')
}
await o.done(failed() ? 1 : 0)
