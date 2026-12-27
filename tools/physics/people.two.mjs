// People run over with two players: PORT=3163 tools/slot.sh node tools/physics/people.two.mjs
import { intel } from '../cars/shot.mjs'
import { ok, failed, URL0, OUT } from './play.mjs'
const b = await intel(), logs = []
const open = async (tag) => { const p = await (await b.newContext()).newPage(); await p.setViewportSize({ width: 640, height: 360 }); await p.addInitScript(() => localStorage.setItem('nv.settings', JSON.stringify({ quality: 'low' }))); p.on('pageerror', e => logs.push(tag + e.message)); await p.goto(URL0, { waitUntil: 'load' }); await p.waitForFunction(() => window.__nv?.ui, null, { timeout: 60000, polling: 250 }); await p.waitForTimeout(2500); return p }
const bail = async (e) => { console.log('FAILED', String(e?.message || e).slice(0, 500), logs.join('\n')); await b.close().catch(() => {}); process.exit(1) }
process.on('unhandledRejection', bail); process.on('uncaughtException', bail)
const A = await open('host '), G = await open('guest ')
// (polling: a page in the background may draw no frames, which is what waitForFunction counts by itself)
// the menu does nothing before the game has loaded: ask until it does
const press = async (p, what, o) => { for (let i = 0; i < 60; i++) { await p.evaluate(([w, o]) => window.__nv.ui.emit(w, o), [what, o]); if (await p.evaluate(() => !!window.__nv.net)) return; await p.waitForTimeout(1000) } }
await press(A, 'host', { name: 'Hosty' }); await A.waitForFunction(() => window.__nv.net?.lobby.code, null, { timeout: 40000, polling: 250 }); const code = await A.evaluate(() => window.__nv.net.lobby.code)
await press(G, 'join', { name: 'Guesty', code }); await A.waitForFunction(() => window.__nv.net.lobby.players.length === 2, null, { timeout: 40000, polling: 250 })
await A.evaluate(() => window.__nv.ui.emit('lobbyStart', { mode: 'coop', missionId: 'freeroam' }))
for (const p of [A, G]) await p.waitForFunction(() => window.__nv.game.state === 'playing', null, { timeout: 120000, polling: 250 })
for (const p of [A, G]) await p.evaluate(() => { const g = __nv.game; g.debug.god = true; g.wanted.crime = () => {}; g.traffic.update = () => {} }); await A.waitForTimeout(2500)
// a quiet straight, a resident on it, a car of the host's and one of the guest's
const P = await A.evaluate(async () => { const g = __nv.game; await (await import('/src/vehicles/CarModels.js')).allVehiclesReady(); for (const v of [...g.vehicles.list]) g.vehicles.remove(v); let best = null; for (const l of g.roads.lanes) { if (l.turn || l.length < 90) continue; const p = g.roads.pointAt(l, 6, {}), d = Math.hypot(p.x - 676, p.z - 1000); if (!best || d < best.d) best = { d, l } } const p = g.roads.pointAt(best.l, 6, {}); g.local.teleport(p.x + Math.cos(p.yaw) * 5, p.y + 0.5, p.z - Math.sin(p.yaw) * 5, p.yaw); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw } })
await G.evaluate((P) => __nv.game.local.teleport(P.x + Math.cos(P.yaw) * 7, P.y + 0.5, P.z - Math.sin(P.yaw) * 7, P.yaw), P); await A.waitForTimeout(5000)
const see = (p, id) => p.evaluate((id) => { const g = __nv.game, n = g.npcs.byId.get(id); if (!n) return null; const X = n.vis.rag?.X, f = n.vis.ragdollActive; return { down: f, x: f ? X[0] : n.pos.x, y: f ? X[1] : n.pos.y + 0.95, z: f ? X[2] : n.pos.z, hp: Math.round(n.hp), alive: n.alive } }, id)
for (const who of ['host', 'guest']) {
  const mine = who === 'host' ? A : G, id = await A.evaluate((P) => { const g = __nv.game, x = P.x + Math.sin(P.yaw) * 14, z = P.z + Math.cos(P.yaw) * 14, n = g.npcs.spawn('ped', x, g.world.ground(x, z, P.y + 3, 8).y, z, { yaw: P.yaw + 3 }); n.brain = (a) => a.vel.set(0, 0, 0); return n.id }, P); await A.waitForTimeout(1500)
  await mine.evaluate((P) => { const g = __nv.game, v = window.C = g.vehicles.spawn('regent', P.x, P.y + 0.2, P.z, P.yaw); v.locked = v.hotwire = false; v.enter(g.player, 0); v.owner = g.net.id; g.net.sendEnter?.(v, 0); g.onEnterVehicle(v) }, P).catch((e) => console.log('spawn', e.message.slice(0, 200)))
  const was = await see(A, id); await A.waitForTimeout(1200)
  await mine.evaluate((P) => { let k = 0; const t = setInterval(() => { C.onTouched(); C.vel.set(Math.sin(P.yaw) * 8, C.vel.y, Math.cos(P.yaw) * 8); if (++k > 130) clearInterval(t) }, 10) }, P)
  let both = 0, seenA = 0, seenG = 0, low = null; for (let i = 0; i < 34; i++) { await A.waitForTimeout(120); const [a, g] = await Promise.all([see(A, id), see(G, id)]); if (a?.down) seenA++; if (g?.down) seenG++; if (a?.down && g?.down) { both++; low = [a, g] } }
  const [a, g] = low || [await see(A, id), await see(G, id)], far = a && g ? Math.hypot(a.x - g.x, a.z - g.z) : 99
  ok(`${who} runs somebody over: down for both, hurt the same`, seenA > 3 && seenG > 3 && a.hp < was.hp && Math.abs(a.hp - g.hp) <= 1, JSON.stringify({ host: a, guest: g, was: was.hp }).replace(/(\.\d)\d+/g, '$1')); ok('  and lying in the same place, about', far < 3.5, far.toFixed(1) + ' m apart')
  await mine.evaluate(() => { const g = __nv.game; C.removeOccupant(g.player); g.net.sendExit?.(C); g.vehicles.remove(C) }); await A.evaluate((id) => { const g = __nv.game, n = g.npcs.byId.get(id); if (n) g.npcs.remove?.(n) }, id); await A.waitForTimeout(800)
}
if (logs.length) console.log([...new Set(logs)].slice(0, 5).join('\n')); await b.close(); process.exit(failed() ? 1 : 0)
