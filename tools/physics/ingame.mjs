// The vehicles in the real game: PORT=3163 tools/slot.sh node tools/physics/ingame.mjs [part ...] [--write]
//   parts: same flip boat heli plane wing bike swing arms tow blast cost; plane, wing, swing and arms are left out while their models are not there; `two` opens two browsers
import { readFileSync, writeFileSync } from 'node:fs'
import { open, ok as say, failed } from './play.mjs'
const parts = process.argv.slice(2).filter(a => a[0] !== '-'), on = (p) => !parts.length || parts.includes(p), rows = []
const ok = (n, y, t = '') => { rows.push([n, y, t]); return say(n, y, t) }
const o = await open({ quality: 'medium', hour: 14 })
await o.ev(async () => { const g = __nv.game; g.debug.god = true; g.wanted.crime = () => {}; await (await import('/src/vehicles/CarModels.js')).allVehiclesReady()
  // the street to ourselves: no traffic and nothing parked, until `cost` wants it back
  const T = g.traffic, drive = T.update; window.empty = (yes) => { T.update = yes ? () => {} : drive; if (yes) for (const v of [...g.vehicles.list]) if (!v.keep && !v.occupants.includes(g.player)) g.vehicles.remove(v) }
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
  const game = await o.ev(async (ids) => { const { specOf } = await import('/src/physics/specs.js'), { defOf } = await import('/src/game/vehicles/kinds.js'); return Object.fromEntries(ids.filter(id => defOf(id)).map(id => { const s = specOf(defOf(id)); return [id, [s.mass, s.com, s.comZ, s.r, s.wheelBase, s.track, s.torque, s.drag, s.mu, s.stop, ...s.box, s.clear]] })) }, CARS.filter(c => !['boat', 'heli', 'plane', 'still'].includes(c.kind)).map(c => c.id))
  const off = Object.entries(game).filter(([id, g]) => { const s = specOf(defOf(id)), l = [s.mass, s.com, s.comZ, s.r, s.wheelBase, s.track, s.torque, s.drag, s.mu, s.stop, ...s.box, s.clear]; return l.some((v, i) => Math.abs(v - g[i]) > 0.002 * Math.max(1, Math.abs(v))) }).map(([id]) => id)
  ok('the lab measures the same vehicles as the game drives', !off.length, `${Object.keys(game).length} vehicles, different: ${off.join() || 'none'}`)
}
if (on('flip')) {
  await o.ev(() => empty(true))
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
  await o.ev(() => empty(true))
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000, 90), v = make('razor', p); fast(1); const stand = v.lean; sit(v); window.pedals = { throttle: 0.6 }; fast(3); const s = v.speed, up = v.rb.R[4]; window.pedals = { throttle: 0.2, steer: 1 }; fast(0.8); const lean = v.lean; window.pedals = { throttle: 0 }; await new Promise(r => setTimeout(r, 200)); v.vel.set(Math.sin(v.yaw) * 16, 0, Math.cos(v.yaw) * 16); const w = make('gravelback', { x: v.pos.x + Math.sin(v.yaw) * 12, y: v.pos.y, z: v.pos.z + Math.cos(v.yaw) * 12, yaw: v.yaw + 1.57 }); window.pedals = { throttle: 1 }; fast(2); window.pedals = null; const e = { stand: +stand.toFixed(2), s: +s.toFixed(1), up: +up.toFixed(2), lean: +lean.toFixed(2), thrown: g.player.vehicle !== v, fallen: v.fallen, lies: +v.rb.R[4].toFixed(2) }; g.vehicles.remove(w); if (g.player.vehicle === v) out(v); fast(3); const L = v.motion.mode; g.local.teleport(v.pos.x + 1, v.pos.y + 0.3, v.pos.z, 0); e.dead = v.dmg.dead; g.vehicles.repair(v); sit(v); fast(0.8); e.again = +v.rb.R[4].toFixed(2); v.motion.put(p.x, p.y + 0.1, p.z, p.yaw); window.pedals = { throttle: 0.5 }; fast(2); e.v2 = +v.speed.toFixed(1); window.pedals = null; out(v); return e })
  ok('motorcycle: stands, leans, throws its rider, is picked up again', Math.abs(r.stand + 0.2) < 0.14 && r.s > 6 && r.lean < -0.3 && r.thrown && r.fallen && r.lies < 0.6 && r.again > 0.9 && r.v2 > 3, JSON.stringify(r))
}
if (on('plane') && await o.ev(async () => !!(await import('/src/game/vehicles/kinds.js')).defOf('kestrelair'))) {
  const r = await o.ev(async () => { const g = __nv.game, W = g.world; g.local.teleport(-1175, 6, 780, 0); for (let i = 0; i < 80 && !W.ready(-1175, 780, 90); i++) await new Promise(r => setTimeout(r, 150)); fast(1)
    // the longest free strip near the hangars: level, dry, nothing at the height of the wings
    let best = null
    for (let x = -1300; x <= -1050; x += 25) for (let z = 650; z <= 1000; z += 25) { const h = W.ground(x, z, 30, 60, {}); if (!h || h.y < 0) continue; const y0 = h.y; for (let a = 0; a < 16; a++) { const yaw = a * Math.PI / 8, dx = Math.sin(yaw), dz = Math.cos(yaw); let n = 0; for (; n < 260; n += 8) { const q = W.ground(x + dx * n, z + dz * n, y0 + 3, 8, {}); if (!q || Math.abs(q.y - y0) > 0.6 || [-6, 0, 6].some(s => W.raycast({ x: x + dx * n + dz * s, y: y0 + 1.6, z: z + dz * n - dx * s }, { x: dx, y: 0, z: dz }, 8, {}))) break } if (!best || n > best.n) best = { n, x, z, yaw, y: y0 } } }
    const v = make('kestrelair', best); fast(1); sit(v); v.hp = v.def.hp || 1000; const hp = v.hp; window.pedals = { throttle: 1 }; let t = 0, rolled = 0; for (; t < 14 && v.landed; t += 0.25) { fast(0.25); if (v.speed > 24) window.pedals = { throttle: 1, handbrake: true } } rolled = Math.hypot(v.pos.x - best.x, v.pos.z - best.z)
    fast(8); const up = v.pos.y - best.y, s = v.speed; window.pedals = { throttle: 1, steer: 1 }; const y0 = v.yaw; fast(3); const turn = Math.atan2(Math.sin(v.yaw - y0), Math.cos(v.yaw - y0)), roll = v.roll, whole = v.hp; const moved = v.pos.clone(); fast(1); const real = v.pos.distanceTo(moved), said = v.vel.length()
    // down again on the strip it came from, then into a lorry that stands across it
    v.yaw = best.yaw; v.yawRate = v.steer = v.roll = 0; v.pitch = 0; v.climb = -0.05; v.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, best.yaw); v.pos.set(best.x, best.y + 5, best.z); v.vel.set(Math.sin(best.yaw) * 24, -1, Math.cos(best.yaw) * 24); window.pedals = { throttle: -1 }; fast(7.3); const e = { strip: best.n, rolled: +rolled.toFixed(), up: +up.toFixed(1), s: +s.toFixed(1), turn: +turn.toFixed(2), roll: +roll.toFixed(2), real: +real.toFixed(1), said: +said.toFixed(1), lost: Math.round(hp - whole), landed: v.landed, end: +v.speed.toFixed(1), y: +(v.pos.y - best.y).toFixed(2), hurt: Math.round(whole - v.hp) }
    const w = make('gravelback', { x: v.pos.x + Math.sin(v.yaw) * 22, y: v.pos.y, z: v.pos.z + Math.cos(v.yaw) * 22, yaw: v.yaw + 1.57 }); fast(0.5); const b = v.hp; v.vel.set(Math.sin(v.yaw) * 16, 0, Math.cos(v.yaw) * 16); window.pedals = { throttle: 1 }; fast(2.5); e.gap = +(v.pos.distanceTo(w.pos)).toFixed(1); e.crash = Math.round(b - v.hp); window.pedals = null; out(v); fast(12); e.mode = v.motion.mode; g.vehicles.remove(w); g.vehicles.remove(v); return e })
  ok('aeroplane: takes off, climbs, turns, moves as fast as it says, lands whole, is stopped by a lorry', r.up > 8 && r.s > 22 && Math.abs(r.turn) > 0.3 && Math.abs(r.real - r.said) < 0.12 * r.said && r.landed && Math.abs(r.end) < 3 && Math.abs(r.y) < 0.4 && r.hurt < 60 && r.gap > 3 && r.crash > 0 && r.mode === 'sleep', JSON.stringify(r))
}
if (on('wing') && await o.ev(async () => !!(await import('/src/game/vehicles/kinds.js')).defOf('kestrelair'))) {
  const r = await o.ev(async () => { const g = __nv.game, W = g.world, me = g.player, b = g.local.body, x = -1175, z = 740; empty(true); g.local.teleport(x, 9, z, 0); for (let i = 0; i < 80 && !W.ready(x, z, 60); i++) await new Promise(r => setTimeout(r, 150)); fast(1); const y = W.ground(x, z, 40, 60, {}).y, v = make('kestrelair', { x, y, z, yaw: 0 }); fast(1.5)
    let hits = 0; g.events.on('personHit', () => hits++); const half = v.def.width / 2, tip = (v.def.span || v.def.width) / 2, z0 = v.pos.z + (v.def.wing?.[2] ?? 0) * v._ms, e = { half: +half.toFixed(2), tip: +tip.toFixed(2) }
    const put = (dx, dz = 0) => { g.local.teleport(v.pos.x + dx, y + 0.05, z0 + dz, 0); fast(0.1) }
    // standing under the wing, then walking right along under it, from tail to nose
    put(tip * 0.6); fast(1); e.pushed = +Math.hypot(b.pos.x - v.pos.x - tip * 0.6, b.pos.z - z0).toFixed(2)
    put(tip * 0.6, -4); g.cam.yaw = Math.PI; g.cam.snap?.(); __nv.input.down.add('up'); fast(2.2); __nv.input.down.delete('up'); e.walked = [+(b.pos.x - v.pos.x - tip * 0.6).toFixed(2), +(b.pos.z - z0 + 4).toFixed(2), +(b.pos.y - y).toFixed(2)]; fast(0.5)
    // it rolls by: the wing goes over the head, the body knocks down
    const roll = (dx) => { hits = 0; v.pos.set(x, y, z); v.vel.set(0, 0, 0); v.active = true; put(dx, 9); let down = false; v.landed = true; for (let i = 0; i < 24; i++) { v.vel.set(0, 0, 8); v.active = true; fast(0.1); down ||= g.local.mover.state === 'ragdoll' } v.vel.set(0, 0, 0); const n = hits; fast(5); return [n, down] }
    e.wing = roll(tip * 0.6); e.body = roll(0.2)
    // in and out by the door, not round the wingtip
    v.vel.set(0, 0, 0); v.pos.set(x, y, z); fast(2); g.local.teleport(v.pos.x + half + 1.6, y + 0.05, v.pos.z + 1, 0); fast(0.3); e.started = g.local.entry.start(v); let far = 0; for (let i = 0; i < 50 && me.vehicle !== v; i++) { fast(0.1); far = Math.max(far, Math.abs(b.pos.x - v.pos.x)) } e.sits = me.vehicle === v; e.round = +far.toFixed(2)
    if (e.sits) { fast(0.5); g.local.entry.leave(); fast(3) } e.out = +Math.abs(b.pos.x - v.pos.x).toFixed(2); e.free = !me.vehicle; e.exit = +Math.abs(v.exitPoint(0, v.pos.clone()).x - v.pos.x).toFixed(2); g.vehicles.remove(v); return e })
  ok('aeroplane and people: under the wing nobody is pushed or hit, the body does hit, in and out beside the cabin', r.pushed < 0.05 && Math.abs(r.walked[0]) < 0.3 && r.walked[1] > 5 && Math.abs(r.walked[2]) < 0.2 && !r.wing[0] && !r.wing[1] && r.body[0] > 0 && r.sits && r.free && r.round < 3 && r.out < 3 && r.exit < 3, JSON.stringify(r))
}
if (on('swing')) {
  const r = await o.ev(async () => { const g = __nv.game, B = await import('/src/game/vehicles/bike.js'), C = await import('/src/vehicles/CarModels.js'), p = await lay(676, 1000, 60), L = {}
    for (const { id } of C.listCars('all').filter(d => d.kind === 'bike' && !d.quad)) { await C.ensureVehicle?.(id); const v = make(id, p); const n = v.vis.userData.nodes; if (!n.swing || n.slider?.parent !== n.fork) { g.vehicles.remove(v); continue }
      const sag = v.motion.car.spec.sag, at = (c) => { for (let i = 0; i < 40; i++) B.springs(v, [{ c: sag + c }, { c: sag + c }], true); v.vis.updateMatrixWorld(true); return ['f', 'r'].map(k => v.vis.worldToLocal(v.vis.userData.wheels[k].getWorldPosition(v.pos.clone())).y) }, a = at(0), b = at(0.05); L[id] = b.map((y, i) => +(y - a[i]).toFixed(3)); g.vehicles.remove(v) } return L })
  const L = Object.entries(r), off = L.filter(([, q]) => q.some(d => Math.abs(d - 0.05) > 0.012))
  if (L.length) ok('wheels go up into the frame when the springs give 5 cm, by as much', !off.length, `${L.length} motorcycles, off: ${JSON.stringify(off)}`)
}
if (on('arms') && await o.ev(async () => !!(await import('/src/game/vehicles/kinds.js')).defOf('burrow')?.arms)) {
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000, 60), v = make('burrow', p); fast(2); sit(v); fast(1); const n = v.vis.userData.nodes.boom, a = n.rotation.x; window.pedals = { handbrake: true }; let far = 0; for (let i = 0; i < 40; i++) { fast(0.25); far = Math.max(far, Math.abs(n.rotation.x - a)) } const works = v.rotor, sent = v.state().ro, moved = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); window.pedals = null; out(v); v.rotor = 0; fast(4); const mode = v.motion.mode; g.vehicles.remove(v); return { far: +far.toFixed(2), works, sent, moved: +moved.toFixed(2), mode } })
  ok('digger: arms move at work, others are told, sleeps afterwards', r.far > 0.1 && r.works === 1 && r.sent === 1 && r.moved < 0.5 && r.mode === 'sleep', JSON.stringify(r))
}
if (on('tow')) {
  await o.ev(() => empty(true))
  const r = await o.ev(async () => { const g = __nv.game, S = g.systems.get('ropes'), p = await lay(676, 1000, 90), T = make('towtruck', { ...p, x: p.x + Math.sin(p.yaw) * 6.6, z: p.z + Math.cos(p.yaw) * 6.6 }), c = make('pico', p); fast(1.5); S.fit(T); const b = S.behind(T), hooked = b === c && S.hook(T, c); sit(T); window.pedals = { throttle: 0.7 }; const a = c.pos.clone(); fast(5); window.pedals = { throttle: 0 }; const e = { hooked, moved: +c.pos.distanceTo(a).toFixed(1), gap: +(c.pos.distanceTo(T.pos) - c.halfLen - T.halfLen).toFixed(1), up: +c.rb.R[4].toFixed(2), v: +T.speed.toFixed(1), hp: Math.round(c.hp), seat: g.player.vehicle === T, gas: T.throttle, gear: T.gear, rpm: Math.round(T.rpm), power: T.motion.car.power, wheel: T.wheels.map(w => +w.spin.toFixed(1)).join('/'), touch: g.physics.solver.pool.slice(0, g.physics.solver.n).filter(k => k.a === T.rb || k.b === T.rb).map(k => (k.a === T.rb ? k.b : k.a)?.car?.carId || (k.a === T.rb ? k.b : k.a)?.prop?.kind || 'world').join() }; window.pedals = null; out(T); return e })
  ok('tow truck pulls a car', r.moved > 12 && r.gap < 4 && r.up > 0.9, JSON.stringify(r))
}
if (on('blast')) {
  await o.ev(() => empty(true))
  const r = await o.ev(async () => { const g = __nv.game, p = await lay(676, 1000, 60), v = make('regent', p), w = make('pico', { ...p, x: p.x + Math.cos(p.yaw) * 3.2, z: p.z - Math.sin(p.yaw) * 3.2 }); g.local.teleport(p.x - Math.sin(p.yaw) * 20, p.y + 0.4, p.z - Math.cos(p.yaw) * 20, p.yaw); fast(1.5); const a = w.pos.clone(); let top = 0; window.each = () => { top = Math.max(top, w.pos.y - a.y) }; v.explode(); fast(3); window.each = null; return { pushed: +w.pos.distanceTo(a).toFixed(2), top: +top.toFixed(2), wrecked: v.wrecked, broken: g.systems.broken.size } })
  ok('an exploding car shoves its neighbour', r.wrecked && r.pushed > 0.5 && r.pushed < 14 && !r.broken, JSON.stringify(r))
}
if (on('cost')) {
  await o.ev(() => { empty(false); fast(4) })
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
