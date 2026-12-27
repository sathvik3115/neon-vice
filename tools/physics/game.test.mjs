// Balance and care in the real game: bullets, rockets, fire, garage, storing, damage sent as numbers.
//   PORT=3134 node tools/physics/game.test.mjs   (dev server with NO_HMR=1, through tools/slot.sh)
import { open, ok, failed } from './play.mjs'
const o = await open({ quality: 'low', pos: '676,1000' }); await o.sleep(4500)
await o.ev(() => { window.ev = {}; const g = __nv.game; for (const k of ['engineDead', 'vehicleFire', 'vehicleBlowing', 'vehicleBurnt', 'vehicleExploded']) g.events.on(k, () => { ev[k] = (ev[k] || 0) + 1 }); g.traffic.clear?.()
  window.make = (id = 'regent') => { const p = g.player.pos, y = g.world.ground(p.x + 5, p.z - 9, 12, 30, {})?.y ?? 4, v = g.vehicles.spawn(id, p.x + 5, y + 0.05, p.z - 9, 0); v.settled = v.active = v.mission = true; return (window.C = v) } })
const N = 14
// ---- pistol, 25 a shot, 5 a second
{ const r = await o.ev((N) => { const out = []; for (let k = 0; k < N; k++) { const v = make(); let dead = 0, fire = 0, boom = 0, t = 0; for (let i = 1; i < 400 && !v.wrecked; i++) { v.damage(25, null); if (!dead && v.dmg.dead) dead = i; if (!fire && v.dmg.fire) fire = i; t = i; v.dmg.engine(0.2, 0) } boom = v.wrecked ? t : 0; out.push([dead, fire, boom]); __nv.game.vehicles.remove(v) } return out }, N)
  const m = (i) => r.reduce((s, x) => s + x[i], 0) / N
  ok('pistol: engine dead after about 40 hits, on fire a few later, up in smoke before 75', Math.abs(m(0) - 40) < 2 && m(1) - m(0) < 8 && r.every(x => x[1]) && m(2) < 75, `dead ${m(0).toFixed(1)}, fire ${m(1).toFixed(1)}, end ${m(2).toFixed(1)} hits`) }
// ---- rocket
{ const r = await o.ev(() => { const v = make(); v.damage(700, null); const a = v.wrecked; __nv.game.vehicles.remove(v); const w = make(); w.damage(1200, null); const b = w.wrecked; __nv.game.vehicles.remove(w); return [a, b] }); ok('a rocket in a whole car: one of 1200 ends it, as before', r[1], JSON.stringify(r)) }
// ---- fire: how long, how often it blows up
{ const r = await o.ev(() => { let boom = 0; const t = [], n = 60, warn = []; for (let k = 0; k < n; k++) { const v = make(); v.fuel = 0.7; v.dmg.ignite(); t.push(v.dmg.fire); if (v.dmg.boom) { boom++; const before = ev.vehicleBlowing || 0; const was = v.explode; v.explode = () => { v.wrecked = true }; while (!v.wrecked) v.dmg.engine(0.1, 0); warn.push((ev.vehicleBlowing || 0) - before) } __nv.game.vehicles.remove(v) } return { boom: boom / n, lo: Math.min(...t), hi: Math.max(...t), warn: warn.every(x => x === 1) } })
  ok('fire burns 20 to 60 s, explodes often but not always, always warns', r.lo >= 20 && r.hi <= 60 && r.boom > 0.4 && r.boom < 0.98 && r.warn, JSON.stringify(r)) }
// ---- radiator: overheats after minutes, not at once
{ const r = await o.ev(() => { const g = __nv.game, v = make(), res = {}; v.dmg.inj.radiator = 0.7; v.dmg.changed(); v.enter(g.player, 0); let t = 0; v.throttle = 0.7; v.speed = 18; const E = v.driver?.isPlayer; const H = v._engine.bind(v); while (t < 900 && !v.boiled) { v.throttle = 0.7; v.speed = 18; v.fuel = 1; v.hold = false; H(0.1); g.time += 0.1; t += 0.1 } const c = v.dmg.coolant; v.removeOccupant(g.player); g.vehicles.remove(v); return [E, Math.round(t), +c.toFixed(2)] })
  ok('a torn radiator boils the engine after minutes', r[0] && r[1] > 60 && r[1] < 420, `${r[1]} s, water left ${r[2]}`) }
// ---- the wire: what one machine packs, the other shows
{ const r = await o.ev(() => { const g = __nv.game, a = make(), f = a.forward(a.pos.clone()), at = a.pos.clone().addScaledVector(f, a.halfLen); at.y += 0.6; at.x += 0.6; a.dmg.impact(at, 15, f.clone().negate()); a.dmg.burst(2); const s = JSON.parse(JSON.stringify(a.state())), b = g.vehicles.spawn('regent', a.pos.x + 6, a.pos.y, a.pos.z, 0); b.applyState({ ...s, p: [b.pos.x, b.pos.y, b.pos.z], id: b.id }); const same = JSON.stringify(b.dmg.pack()) === JSON.stringify(a.dmg.pack()), pull = [a.dmg.drive.pull, b.dmg.drive.pull]; g.vehicles.repair(a); const t = JSON.parse(JSON.stringify(a.state())); b.applyState({ ...t, p: [b.pos.x, b.pos.y, b.pos.z], id: b.id }); const whole = !b.dmg.any; g.vehicles.remove(a); g.vehicles.remove(b); return { same, pull, whole, size: JSON.stringify(s.x).length } })
  ok('what is sent arrives, and a repair as well', r.same && r.whole && Math.abs(r.pull[0] - r.pull[1]) < 0.05, JSON.stringify(r)) }
// ---- garage: by part, and stored with its dents
{ const r = await o.ev(() => { const g = __nv.game, G = g.economy.garage, v = make(), f = v.forward(v.pos.clone()), at = v.pos.clone().addScaledVector(f, v.halfLen); at.y += 0.6; v.dmg.impact(at, 14, f.clone().negate()); v.dmg.burst(0); const l = Object.keys(v.dmg.worn), hp0 = Math.round(v.hp), page = G.jobs(v).items.map(i => [i.label, i.price]), all = G.repairCost(v); const steps = []; for (const k of l) { v.dmg.mend(k); steps.push(Math.round(v.hp)) } const whole = !v.dmg.any && v.hp === 1000; v.dmg.sumT = -9; v.dmg.impact(at, 11, f.clone().negate()); const c = G.record(v, {}), pack = JSON.stringify(v.dmg.pack()); G.cars.push({ ...c, n: 99, st: 'in' }); const back = G.save().at(-1); G.load(JSON.parse(JSON.stringify(G.save()))); const w = G.place(G.cars.at(-1), v.pos.x + 6, v.pos.y, v.pos.z, 0); const kept = JSON.stringify(w.dmg.pack()) === pack; g.vehicles.remove(v); g.vehicles.remove(w); G.cars.pop(); return { l, hp0, page, all, steps, whole, kept, was: pack, now: JSON.stringify(w.dmg.pack()), n: back?.dmg?.length } })
  ok('garage: part by part to a whole car', r.whole && r.page.length === r.l.length, JSON.stringify([r.hp0, r.page, r.all, r.steps])); ok('a stored car keeps its damage', r.kept, r.kept ? '' : r.was + ' ' + r.now + ' ' + r.n) }
// ---- lost cars
{ const r = await o.ev(() => { const v = make(); const a = v.lost; v.dmg.inj.engine = 1; v.dmg._die(0); const b = v.lost, w = v.wrecked, hp = v.hp; v.dmg.limp(); const c = v.lost, d = v.dmg.drive.power; __nv.game.vehicles.remove(v); return [a, b, w, hp, c, d] }); ok('an engine that is finished: lost, not wrecked; a mission can get it going again', !r[0] && r[1] && !r[2] && !r[4] && r[5] > 0.2, JSON.stringify(r)) }
// ---- panes are heard once, a lost door as well
{ const r = await o.ev(async () => { const m = await import('/src/physics/contacts.js'), n = {}, v = make(), off = m.contacts.on((e) => { if (e.a === v.rb) n[e.kind] = (n[e.kind] || 0) + 1 }, ['shatter', 'break']), top = v.pos.clone(), down = top.clone().set(0, -1, 0); top.y += v.def.height; const out = []; for (let i = 0; i < 5; i++) { v.dmg.sumT = -9; v.dmg.impact(top, 9, down); out.push(n.shatter || 0) } v.dmg._lose(0); v.dmg.changed(); await new Promise((r) => setTimeout(r, 2500)); off(); __nv.game.vehicles.remove(v); return [out, n.break || 0] }); ok('a roof struck five times: the panes are heard once, and a door that comes off once', r[0][0] === 1 && r[0][4] === 1 && r[1] === 1, JSON.stringify(r)) }
// ---- a lost wheel: at every level, on a lorry with more axles, on a motorcycle, and for a model built anew
{ const r = await o.ev(async () => { const M = await import('/src/vehicles/CarModels.js'), g = __nv.game, D = g.vehicles.debris, add = D.add, out = {}, flown = []; D.add = (m) => { flown.push(m.name); m.removeFromParent() }
    const hidden = (v) => Object.entries(v.vis.userData.rt.hubs).filter(([, h]) => !h.visible).map(([k]) => k).join('+') || 'none'
    for (const [id, i, level] of [['regent', 0, 0], ['regent', 1, 1], ['regent', 2, 2], ['gravelback', 2, 1], ['razor', 0, 1]]) {
      await M.ensureVehicle(id); const v = make(id); g.vehicles.list.splice(g.vehicles.list.indexOf(v), 1)      // nobody else sets its level now
      M.setCarLod(v.vis, level); v.dmg.inj.off[i] = 1; v.dmg.offW = 0; flown.length = 0; v.dmg.apply(); v.dmg.apply()
      const rt = v.vis.userData.rt, a = [hidden(v), rt.level, flown.length]
      const w = M.createCarVisual(id, {}); M.setCarDamage(w, rt.damage); a.push(hidden({ vis: w })); M.disposeCarVisual(w)
      M.repairCar(v.vis); a.push(hidden(v), rt.level); out[id + i + '@' + level] = a; g.vehicles.list.push(v); g.vehicles.remove(v) }
    D.add = add; return out })
  const want = { 'regent0@0': ['fl', 0, 1, 'fl', 'none', 0], 'regent1@1': ['fr', 0, 1, 'fr', 'none', 1], 'regent2@2': ['rl', 2, 1, 'rl', 'none', 2], 'gravelback2@1': ['rl', 0, 1, 'rl', 'none', 1], 'razor0@1': ['f', 0, 1, 'f', 'none', 1] }
  ok('a lost wheel is gone at every level, also when the model is built anew, and back after a repair', JSON.stringify(r) === JSON.stringify(want), JSON.stringify(r)) }
// ---- riders: a jump is ridden out, a wall is not
{ const r = await o.ev(() => { const g = __nv.game, out = {}, X = 670, Z = 940, Y = g.world.ground(X, Z, 14, 30, {}).y; const sweep = () => { for (const q of [...g.vehicles.list]) if (q.pos.distanceTo(g.player.pos) < 200) { if (q.ai) g.traffic.drop(q.ai); g.vehicles.remove(q) } }      // traffic comes back
    const real = g.vehicles.throwRiders; let thrown = 0; const tu = g.traffic.update; g.traffic.update = () => {}; g.vehicles.throwRiders = (v) => { if (v.carId === 'razor') thrown++ }
    for (const [name, up, v] of [['drop 1.5 m', 1.5, 12], ['drop 3 m', 3, 14], ['drop 12 m', 12, 10]]) { sweep(); const b = make('razor'); b.motion.put(X, Y + up, Z, -0.2); b.vel.set(-Math.sin(0.2) * v, 0, Math.cos(0.2) * v); b.active = true; thrown = 0; fast(2.2); out[name] = thrown; g.vehicles.remove(b) }
    { sweep(); const b = make('razor'), w = g.vehicles.spawn('gravelback', X, Y + 0.05, Z, -0.2); w.settled = w.active = w.mission = true; b.motion.put(X + Math.sin(0.2) * 12, Y + 0.05, Z - Math.cos(0.2) * 12, -0.2); fast(0.3); b.vel.set(-Math.sin(0.2) * 13, 0, Math.cos(0.2) * 13); b.active = true; thrown = 0; fast(1.3); out['into a lorry'] = thrown; g.vehicles.remove(b); g.vehicles.remove(w) }
    g.vehicles.throwRiders = real; g.traffic.update = tu; return out })
  ok('motorcycle: a jump is ridden out, a lorry throws the rider', !r['drop 1.5 m'] && !r['drop 3 m'] && r['into a lorry'] > 0, JSON.stringify(r)) }
console.log('events', JSON.stringify(await o.ev(() => ev)))
await o.done(failed())
