// Two players, two machines: PORT=3163 tools/slot.sh node tools/physics/two.mjs
import { intel } from '../cars/shot.mjs'
import { ok, failed, URL0, OUT } from './play.mjs'
const b = await intel(), logs = []
const open = async (tag) => { const p = await (await b.newContext()).newPage(); await p.setViewportSize({ width: 640, height: 360 }); await p.addInitScript(() => localStorage.setItem('nv.settings', JSON.stringify({ quality: 'low' }))); p.on('pageerror', e => logs.push(tag + e.message)); await p.goto(URL0, { waitUntil: 'load' }); await p.waitForFunction(() => window.__nv?.ui, null, { timeout: 60000, polling: 250 }); await p.waitForTimeout(2500); return p }
const bail = async (e) => { console.log('FAILED', String(e?.message || e).slice(0, 500), logs.join('\n')); await b.close().catch(() => {}); process.exit(1) }
process.on('unhandledRejection', bail); process.on('uncaughtException', bail)
const A = await open('host '), G = await open('guest ')
// (polling: a page in the background may draw no frames, which is what waitForFunction counts by itself)
// the menu does nothing before the game has loaded: ask until it does
const until = async (p, what, fn, ms, arg = null) => { try { await p.waitForFunction(fn, arg, { timeout: ms, polling: 250 }) } catch { throw new Error('waited in vain for: ' + what) } }
const press = async (p, what, o) => { for (let i = 0; i < 60; i++) { await p.evaluate(([w, o]) => window.__nv.ui.emit(w, o), [what, o]); if (await p.evaluate(() => !!window.__nv.net)) return; await p.waitForTimeout(1000) } }
// the public PeerJS server is slow now and then: the game says so and lets go, a player presses again
for (let i = 0; i < 4; i++) { await press(A, 'host', { name: 'Hosty' }); await until(A, 'an answer of the public PeerJS server', () => !window.__nv.net || window.__nv.net.lobby.code, 40000); if (await A.evaluate(() => !!window.__nv.net?.lobby.code)) break; console.log('no room yet, again') }
await until(A, 'the code of the room', () => window.__nv.net?.lobby.code, 1000); const code = await A.evaluate(() => window.__nv.net.lobby.code)
await press(G, 'join', { name: 'Guesty', code }); await until(A, 'the guest in the room', () => window.__nv.net.lobby.players.length === 2, 40000)
await A.evaluate(() => window.__nv.ui.emit('lobbyStart', { mode: 'coop', missionId: 'freeroam' }))
for (const p of [A, G]) await until(p, 'the start of the game', () => window.__nv.game.state === 'playing', 120000)
const setup = () => { const g = window.__nv.game; g.debug.god = true; g.wanted.crime = () => {}; const was = g.local._drive.bind(g.local); window.pedals = null; g.local._drive = (dt, i) => { was(dt, i); if (window.pedals) Object.assign(g.carControl, { throttle: 0, steer: 0, handbrake: false }, window.pedals) } }
await A.evaluate(setup); await G.evaluate(setup);
// no traffic: a car that happens to pass would take the blow meant for the host's car
await A.evaluate(() => { const g = window.__nv.game; g.traffic.update = () => {}; for (const v of [...g.vehicles.list]) if (!v.occupants.some(o => o?.isPlayer)) { g.net.sendVehicleRemove(v); g.vehicles.remove(v) } }); await G.evaluate(() => { window.__nv.game.traffic.update = () => {} })
await A.waitForTimeout(2500)
// a quiet straight: the guest's car, and one of the host's in its way
const P = await A.evaluate(async () => { const g = window.__nv.game; await (await import('/src/vehicles/CarModels.js')).allVehiclesReady(); let best = null; for (const l of g.roads.lanes) { if (l.turn || l.length < 90) continue; const p = g.roads.pointAt(l, 6, {}), d = Math.hypot(p.x - 676, p.z - 1000); if (!best || d < best.d) best = { d, l } } const p = g.roads.pointAt(best.l, 6, {}), q = g.roads.pointAt(best.l, 60, {}); g.local.teleport(p.x + Math.cos(p.yaw) * 8, p.y + 0.6, p.z - Math.sin(p.yaw) * 8, 0); for (let i = 0; i < 80 && !g.world.ready(q.x, q.z, 60); i++) await new Promise(r => setTimeout(r, 200)); setInterval(() => { for (const a of [...g.traffic.agents]) if (a.v.pos.distanceTo(g.player.pos) < 220) g.traffic.remove(a) }, 400); await new Promise(r => setTimeout(r, 700)); const v = g.vehicles.spawn('regent', p.x, p.y + 0.2, p.z, p.yaw), w = g.vehicles.spawn('pico', q.x, q.y + 0.2, q.z, q.yaw); for (const c of [v, w]) { c.locked = c.hotwire = false; c.mission = true; g.net.sendVehicleSpawn(c) } return { v: v.id, w: w.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw } })
await G.evaluate((P) => window.__nv.game.local.teleport(P.x + 3, P.y + 0.5, P.z, 0), P); await A.waitForTimeout(5000)
const see = (p, id) => p.evaluate((id) => { const v = window.__nv.game.vehicles.byId.get(id); return v && { x: v.pos.x, y: v.pos.y, z: v.pos.z, up: v.rb.R[4], yaw: v.yaw, mode: v.motion.mode, v: v.vel.length(), owner: v.owner, gear: v.gear, rpm: Math.round(v.rpm), hp: Math.round(v.hp), w: +v.rb.V[4].toFixed(2) } }, id)
for (const [p, who] of [[A, 'host'], [G, 'guest']]) for (const id of [P.v, P.w]) await until(p, `car ${id} at the ${who}`, (id) => window.__nv.game.vehicles.byId.has(id), 15000, id)
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
{ const a = await see(A, P.w), g = await see(G, P.w); ok('a parked car stands in the same place for both', gap(a, g) < 0.15, `${gap(a, g).toFixed(2)} m, ${a.mode} and ${g.mode}`) }
await G.evaluate((id) => { const g = window.__nv.game, v = g.vehicles.byId.get(id); v.enter(g.player, 0); v.owner = g.net.id; g.net.sendEnter(v, 0); g.onEnterVehicle(v); window.pedals = { throttle: 1 } }, P.v)
let far = 0, turn = 0, n = 0, jump = 0, last = null
for (let i = 0; i < 18; i++) { await A.waitForTimeout(150); const [a, g] = await Promise.all([see(A, P.v), see(G, P.v)]); far = Math.max(far, gap(a, g) - g.v * 0.2); if (last) jump = Math.max(jump, gap(a, last) - 0.35 * Math.max(a.v, last.v)); last = a; n++; if (i === 9) await A.screenshot({ path: OUT + 'phys-two-host.png' }) }
const g1 = await see(G, P.v), a1 = await see(A, P.v)
ok('the host sees the guest drive along', g1.v > 5 && a1.mode === 'echo' && far < 1.5, `${(g1.v * 3.6).toFixed(0)} km/h, at most ${far.toFixed(1)} m behind beyond the way of a message; gear ${a1.gear}, ${a1.rpm} rpm`)
for (let i = 0; i < 40; i++) { await A.waitForTimeout(150); if ((await see(A, P.w)).v > 1.5) break }
const hitA = await see(A, P.w); await G.evaluate(() => { window.pedals = { throttle: 0, handbrake: true } }); await A.waitForTimeout(4500)
{ const [wa, wg, va, vg] = [await see(A, P.w), await see(G, P.w), await see(A, P.v), await see(G, P.v)]; const moved = Math.hypot(wa.x - hitA.x, wa.z - hitA.z)
  ok('a car of the host is pushed by the guest, and both agree where the two end', hitA.v > 1 && gap(wa, wg) < 0.4 && gap(va, vg) < 0.4, `left with ${hitA.v.toFixed(1)} m/s, apart ${gap(wa, wg).toFixed(2)} and ${gap(va, vg).toFixed(2)} m; health ${wa.hp}/${wg.hp} and ${va.hp}/${vg.hp}`) }
// turned over on the guest's machine: does the host see it roll?
await G.evaluate((id) => { const v = window.__nv.game.vehicles.byId.get(id); window.pedals = null; v.pos.y += 1.4; v.rb.V[1] = 3; const y = v.yaw; v.rb.V[3] = Math.sin(y) * 4.6; v.rb.V[5] = Math.cos(y) * 4.6 }, P.v)
let least = 1; for (let i = 0; i < 24; i++) { await A.waitForTimeout(120); least = Math.min(least, (await see(A, P.v)).up) }
{ const [va, vg] = [await see(A, P.v), await see(G, P.v)]; ok('a car that rolls on one machine rolls on the other', least < 0.3 && Math.abs(va.up - vg.up) < 0.12, `host saw it down to ${least.toFixed(2)}, ends at ${va.up.toFixed(2)} and ${vg.up.toFixed(2)}`) }
const broken = await Promise.all([A, G].map(p => p.evaluate(() => [...window.__nv.game.systems.broken].map(s => s.id || s)))); ok('no system switched off', !broken.flat().length && !logs.length, JSON.stringify(broken) + logs.slice(0, 4).join(' | '))
await b.close(); process.exit(failed() ? 1 : 0)
