// Ropes in the game: tow truck pulls a car, crane load, trade signs, moored boats
import { open } from './lib.mjs'
const o = await open({ pos: process.env.POS || '-745,-45', hour: 10.5, extra: '&nocheck=1' })
const R = () => o.ev(() => window.__nv.game.ropes.stats())
const go = async (x, z, yaw = 0) => { await look(null); return o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw) }, [x, z, yaw]) }
// a camera of our own
const look = (e, a) => o.ev(([e, a]) => { const g = window.__nv.game, c = g.camera; window.EYE = e && [e, a]; if (!window.HOOKED) { window.HOOKED = 1; const u = g.renderer.render; const s = g.systems.update; g.systems.update = function (dt) { if (window.EYE) { c.position.set(...window.EYE[0]); c.lookAt(...window.EYE[1]); c.updateMatrixWorld(true) } s.call(this, dt); }; g.renderer.render = function (...x) { if (window.EYE) { c.position.set(...window.EYE[0]); c.lookAt(...window.EYE[1]); c.updateMatrixWorld(true) } return u.apply(this, x) } } }, [e, a])
const parts = (process.env.PART || 'tow,crane,sign,boat').split(',')
await o.sleep(6000)
if (parts.includes('tow')) {
  let T = null
  for (let i = 0; i < 12 && !T; i++) { await o.sleep(1000); T = await o.ev(() => { const g = window.__nv.game, k = [...g.ropes.trucks.keys()][0], v = k && g.vehicles.byId.get(k); return v && { id: k, p: v.pos.toArray(), yaw: v.yaw } }) }
  console.log('truck by itself', JSON.stringify(T), JSON.stringify(await R()))
  // onto a long straight lane, with a car behind it
  const L = await o.ev(() => { const g = window.__nv.game, a = g.player, r = g.roads; let b = null; for (const l of r.lanes) { if (l.turn || l.dead || l.length < 120) continue; const p = r.pointAt(l, 20, {}); const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z); if (!b || d < b.d) b = { d, id: l.id, len: l.length, p: { ...p } } } const s = r.pointAt(r.lanes[b.id], 30, {}); a.pos.set(s.x, s.y + 0.3, s.z); return { ...b, s: { x: s.x, y: s.y, z: s.z, yaw: s.yaw } } })
  await o.sleep(3500)
  console.log('lane', JSON.stringify(L))
  await o.ev(({ L, turn }) => { const g = window.__nv.game, s = L.s; for (const c of [...g.vehicles.list]) if (!c.driver?.isPlayer && Math.hypot(c.pos.x - s.x, c.pos.z - s.z) < 60) { if (c.ai) g.traffic.remove(c.ai); else g.vehicles.remove(c) }
    if (g.traffic) g.traffic.setting = 0
    const v = window.T = g.vehicles.spawn('hauler', s.x, s.y + 0.1, s.z, s.yaw, { color: 0xf0b32e }); g.ropes.fit(v); v.fuel = 1
    const c = window.C = g.vehicles.spawn('regent', s.x - Math.sin(s.yaw) * 6.6 + Math.cos(s.yaw) * 0.7, s.y + 0.1, s.z - Math.cos(s.yaw) * 6.6 - Math.sin(s.yaw) * 0.7, s.yaw + 0.25 + (turn ? Math.PI : 0)); c.locked = true
    v.enter(g.player, 0) }, { L, turn: !!process.env.TURN })
  await o.sleep(2500)
  console.log('prompt', await o.ev(() => window.__nv.game.interact.prompt), 'pos', JSON.stringify(await o.ev(() => [window.T.pos.toArray(), window.C.pos.toArray()].map(l => l.map(n => +n.toFixed(1))))))
  await o.ev(() => { window.__nv.input.down.add('interact') }); await o.sleep(1300); await o.ev(() => { window.__nv.input.down.delete('interact') })
  console.log('hooked', await o.ev(() => [...window.__nv.game.ropes.trucks.values()].map(t => t.car + ' ' + t.end).join()), 'prompt', await o.ev(() => window.__nv.game.interact.prompt))
  await o.sleep(600)
  const side = async (n) => { const p = await o.ev(() => { const v = window.T, s = Math.sin(v.yaw), c = Math.cos(v.yaw), m = [v.pos.x - s * 3, v.pos.y + 0.9, v.pos.z - c * 3]; return { e: [m[0] - c * 6.5 - s * 2, m[1] + 1.6, m[2] + s * 6.5 - c * 2], m } }); await look(p.e, p.m); await o.sleep(120); await o.shot(n); await look(null) }
  await side('w5-tow-hooked.jpg')
  const st = () => o.ev(() => { const v = window.T, c = window.C, e = [...window.__nv.game.ropes.trucks.values()].find(t => t.car)?.end || 1, f = (o, k) => [o.pos.x + Math.sin(o.yaw) * o.halfLen * k, o.pos.z + Math.cos(o.yaw) * o.halfLen * k], a = f(v, -1), b = f(c, e); return { kmh: Math.round(v.speed * 3.6), car: +(Math.hypot(c.vel.x, c.vel.z) * 3.6).toFixed(0), gap: +Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(2), turn: +(((c.yaw - v.yaw) * 57.3 + 540) % 360 - 180).toFixed(0), hp: [Math.round(v.hp), Math.round(c.hp)], pulls: v.pulls } })
  const keys = (l) => o.ev((l) => { const d = window.__nv.input.down; d.clear(); for (const k of l) d.add(k) }, l)
  const p0 = await o.ev(() => window.C.pos.toArray())
  await keys(['up'])
  for (let i = 0; i < 5; i++) { await o.sleep(900); console.log('driving', JSON.stringify(await st())); if (i === 3) await side('w5-tow-driving.jpg') }
  await keys(['up', 'left']); await o.sleep(700); console.log('bend', JSON.stringify(await st())); await keys(['up', 'right']); await o.sleep(900); console.log('bend', JSON.stringify(await st()))
  await keys(['down']); await o.sleep(1200); await keys(['jump']); await o.sleep(1800); await keys([]); console.log('stopped', JSON.stringify(await st()), 'car moved', await o.ev((p) => Math.hypot(window.C.pos.x - p[0], window.C.pos.z - p[2]).toFixed(1), p0))
  console.log('stats', JSON.stringify(await R()))
  await o.ev(() => { window.__nv.input.down.add('interact') }); await o.sleep(1300); await o.ev(() => { window.__nv.input.down.delete('interact') })
  console.log('unhooked', await o.ev(() => ![...window.__nv.game.ropes.trucks.values()].some(t => t.car)))
}
if (parts.includes('crane')) {
  await go(-25, -1040); await o.sleep(9000)
  const s = await o.ev(() => { const S = window.__nv.game.roadworks.sites.list[0]; return [S.def.x, S.y, S.def.z] })
  await look([s[0] + 30, s[1] + 9, s[2] + 42], [s[0], s[1] + 22, s[2]]); await o.sleep(2500); await o.shot('w5-crane.jpg')
  const at = () => o.ev(() => { const T = window.__nv.game.ropes.things.find(t => t.kind === 'tower'); return T && { live: T.live, p: [...T.s.p].map(n => +n.toFixed(2)) } })
  const a = await at(); console.log('crane', JSON.stringify(a), JSON.stringify(await R()))
  if (a) {
    const h = a.p.slice(3, 6)
    await look([h[0] + 12, h[1] + 1, h[2] + 14], [h[0], h[1] - 0.5, h[2]]); await o.sleep(400); await o.shot('w5-crane-hook.jpg')
    await o.ev((h) => { const g = window.__nv.game, V = g.camera.position.constructor; g.events.emit('shot', { by: g.player, from: new V(h[0] + 12, h[1], h[2] + 14), to: new V(h[0] - 12, h[1], h[2] - 14), weapon: { id: 'x' } }); g.ropes.blast(h[0] + 4, h[1] - 2, h[2] + 2) }, h)
    let most = 0; for (let i = 0; i < 12; i++) { await o.sleep(250); const b = await at(); most = Math.max(most, Math.hypot(b.p[3] - b.p[0], b.p[5] - b.p[2])) } console.log('swing after a hit', most.toFixed(2), 'm'); await o.shot('w5-crane-swing.jpg')
    await look([h[0] + 12, h[1] + 1, h[2] + 14], [h[0] + 30, h[1] + 1, h[2] + 40]); await o.sleep(500); console.log('looking away', JSON.stringify(await R()))
  }
  const h = await o.ev(() => { const S = window.__nv.game.roadworks.sites.list.find(S => S.spots.some(p => p.id === 'heron')), p = S.spots.find(p => p.id === 'heron'); return { x: p.x, y: p.y, z: p.z, gx: S.out[2].x, gz: S.out[2].z } })
  await go(h.gx, h.gz); await o.ev(() => { window.__nv.game.roadworks.sites.t = -30 }); await look([h.gx, 8, h.gz], [h.gx * 2 - h.x, 8, h.gz * 2 - h.z]); await o.sleep(14000); console.log('machines', JSON.stringify(await o.ev(() => [...window.__nv.game.roadworks.poses].map(([id, p]) => [window.__nv.game.vehicles.byId.get(id)?.carId, p.now]))), JSON.stringify(await o.ev(() => window.__nv.game.roadworks.sites.list.filter(S => S.dist < 200).map(S => S.spots.map(p => [p.id, p.v?.carId, p.again, window.__nv.game.vehicles.list.filter(o => Math.abs(o.pos.x - p.x) + Math.abs(o.pos.z - p.z) < 6).map(v => v.carId)])))))
  await look([h.x + 14, h.y + 9, h.z + 14], [h.x, h.y + 6, h.z]); await o.sleep(1500)
  const m = await o.ev(() => { const T = window.__nv.game.ropes.things.find(t => t.kind === 'mobile'); return T && { live: T.live, x: T.x, y: T.y, z: T.z, id: T.v.carId, p: [...T.s.p].map(n => +n.toFixed(1)) } }); console.log('mobile', JSON.stringify(m), JSON.stringify(h))
  if (m) { await look([m.p[9] + 7, m.p[10] + 1, m.p[11] + 7], [m.p[9], m.p[10], m.p[11]]); await o.sleep(600); await o.shot('w5-crane-mobile.jpg') }
}
if (parts.includes('sign')) {
  for (const [n, x, z] of [['cafe', 628.71, 991.54]]) {
    await go(x + 4, z + 4); await o.sleep(9000)
    const l = await o.ev(() => window.__nv.game.ropes.things.filter(t => t.kind.startsWith('sign')).map(t => [t.kind, t.p.id, +t.x.toFixed(1), +t.y.toFixed(1), +t.z.toFixed(1), t.p.at[3]]))
    console.log(n, JSON.stringify(l), 'tried', await o.ev(() => window.__nv.game.ropes.signs.filter(s => s.tried).map(s => s.p.id).join()))
    const s = l.find((s) => s[1].startsWith(n)); if (!s) continue
    const nx = Math.sin(s[5]), nz = Math.cos(s[5])
    await look([s[2] + nx * 2.2 + nz * 3, s[3] - 0.7, s[4] + nz * 2.2 - nx * 3], [s[2], s[3] + 0.1, s[4]]); await o.sleep(600); await o.shot(`w5-sign-${n}.jpg`)
    const ang = () => o.ev((id) => { const q = window.__nv.game.ropes.things.find(t => t.p?.id === id).s.p; return +(Math.atan2(Math.hypot(q[12] - q[6], q[14] - q[8]), q[7] - q[13]) * 57.3).toFixed(1) }, s[1])
    await o.ev(() => { const w = window.__nv.game.weather; w.set('storm', { seconds: 1 }) }); await o.sleep(2500); const w = [await o.ev(() => window.__nv.game.weather.wind.length().toFixed(1) + ' m/s:')]; for (let i = 0; i < 6; i++) { await o.sleep(200); w.push(await ang()) }
    await o.ev((s) => { const g = window.__nv.game, V = g.camera.position.constructor, nx = Math.sin(s[5]), nz = Math.cos(s[5]), p = [s[2], s[3] + 0.15, s[4]]; g.events.emit('shot', { by: g.player, from: new V(p[0] + nz * 6, p[1], p[2] - nx * 6), to: new V(p[0] - nz * 6, p[1], p[2] + nx * 6), weapon: { id: 'x' } }) }, s)
    const h = []; for (let i = 0; i < 6; i++) { await o.sleep(100); h.push(await ang()); if (i === 1) await o.shot(`w5-sign-${n}-hit.jpg`) }
    console.log('wind degrees', w.join(' '), '| hit', h.join(' '), JSON.stringify(await R()))
  }
}
if (parts.includes('boat')) {
  const all = await o.ev(() => window.__nv.game.roads.berths.map(b => [b.x, b.z]))
  const go2 = (process.env.AT || '340,-690;152,930;680,-710').split(';').map(s => s.split(',').map(Number))
  let done = false
  for (const [x, z] of go2) {
    await go(x, z); await o.sleep(9000)
    const b = await o.ev(() => window.__nv.game.ropes.things.filter(t => t.kind === 'moor' && t.v).map(M => ({ id: M.v.id, c: M.v.carId, r: M.v.def.width, p: M.v.pos.toArray().map(n => +n.toFixed(1)), l: M.lines.map(l => [l.q.x, l.q.y, l.q.z, l.s.length].map(n => +n.toFixed(1))) })))
    console.log('boats', x, z, JSON.stringify(b), JSON.stringify(await R()), 'berthed', JSON.stringify(await o.ev(() => { const g = window.__nv.game; return g.vehicles.list.filter(v => v.kind === 'boat').map(v => [v.carId, v.pos.x | 0, v.pos.z | 0, g.ropes.boats.get(v.id)?.lines.length]) })))
    const m = b.sort((p, q) => q.l.length - p.l.length)[0]
    if (!m?.l.length || done) continue
    done = true
    const q = m.l[0], dx = m.p[0] - q[0], dz = m.p[2] - q[2], d = Math.hypot(dx, dz), e = m.l[1] || q, mx = (q[0] + e[0]) / 2, mz = (q[2] + e[2]) / 2
    await look([mx + dx * 1.1 + (m.p[0] - mx) * 1.6, 2.6, mz + dz * 1.1 + (m.p[2] - mz) * 1.6], [mx, 1, mz]); await o.sleep(700); await o.shot('w5-moor.jpg')
    await o.ev((id) => { const v = window.__nv.game.vehicles.byId.get(id); v.active = true; v.vel.set(3, 0, 3) }, m.id); await o.sleep(3000)
    console.log('pushed', await o.ev(({ id, p }) => { const v = window.__nv.game.vehicles.byId.get(id); return Math.hypot(v.pos.x - p[0], v.pos.z - p[2]).toFixed(2) }, m))
    await o.ev((id) => { const g = window.__nv.game, v = g.vehicles.byId.get(id); v.hotwire = v.locked = false; v.enter(g.player, 0) }, m.id); await o.sleep(1500); await o.shot('w5-moor-off.jpg')
    console.log('sailing', JSON.stringify(await R())); await o.ev(() => { const g = window.__nv.game; g.player.vehicle?.removeOccupant(g.player) })
  }
}
console.log('broken', await o.ev(() => [...window.__nv.game.systems.broken].map(s => s.id).join()), 'stats', JSON.stringify(await R())); console.log(o.logs.slice(0, 8).join('\n'))
await o.browser.close()
