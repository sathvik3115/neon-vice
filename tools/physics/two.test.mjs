// Two browsers in one room: what breaks on one machine is broken on the other, whoever did it, also for somebody who joins late.
//   PORT=3134 node tools/physics/two.test.mjs   (dev server with NO_HMR=1, through tools/slot.sh)
import { intel } from '../cars/shot.mjs'
import { URL0, OUT, ok, failed } from './play.mjs'
const browser = await intel(); setTimeout(() => { console.log('timeout'); browser.close(); process.exit(1) }, 230000)
const mk = async (tag) => { const c = await browser.newContext({ viewport: { width: 800, height: 450 } }), p = await c.newPage(); p.on('pageerror', e => console.log(tag, 'pageerror', e.message, (e.stack || '').split('\n')[1])); p.on('console', m => m.type() === 'error' && console.log(tag, m.text().slice(0, 300))); await p.addInitScript(() => localStorage.setItem('nv.settings', JSON.stringify({ quality: 'low' }))); await p.goto(URL0, { waitUntil: 'load' }); return p }
const A = await mk('host'), B = await mk('guest'), W = (ms) => A.waitForTimeout(ms)
await W(3500); await A.evaluate(() => window.__nv.ui.emit('host', { name: 'Hosty' }))
let code = ''; for (let i = 0; i < 40 && !code; i++) { await W(300); code = await A.evaluate(() => window.__nv.net?.lobby.code || '') }
const playing = async (p) => { for (let i = 0; i < 80; i++) { await W(300); if (await p.evaluate(() => window.__nv.game?.state === 'playing')) return true } return false }
const join = async (p) => { await p.evaluate((c) => window.__nv.ui.emit('join', { name: 'Guesty', code: c }), code); return playing(p) }
await A.evaluate(() => window.__nv.ui.emit('lobbyStart', { mode: 'coop', missionId: 'freeroam' }))
ok('both play', await playing(A) && await join(B)); await W(4000)
const put = (p, x, z) => p.evaluate(([x, z]) => { const G = __nv.game, h = G.world.ground(x, z, 30, 60, {}); G.local.teleport(x, (h?.y ?? 5) + 0.05, z, 0); if (G.debug) G.debug.god = true }, [x, z])
await put(A, 676, 1000); await put(B, 672, 996); await W(8000)
// the nearest posts, by number: the same number is the same post
const posts = await A.evaluate(() => { const P = __nv.game.props, me = __nv.game.player.pos, l = []; for (const p of P.byId.values()) if (p.kind === 'fix_signal' || p.kind === 'fix_lamp') l.push([Math.hypot(p.body.x - me.x, p.body.z - me.z), p.id, p.body.x, p.body.z]); return l.sort((a, b) => a[0] - b[0]).slice(0, 4) })
const same = await B.evaluate((l) => l.map(([, id, x, z]) => { const p = __nv.game.props.byId.get(id); return p ? Math.hypot(p.body.x - x, p.body.z - z) < 0.01 : null }), posts)
ok('the same number is the same post on both', same.every(Boolean), JSON.stringify(same))
const look = (id) => { const p = __nv.game.props.byId.get(id); return p ? { root: Math.round(p.body.root || 0), up: +p.body.R[4].toFixed(2), x: +p.body.x.toFixed(1), z: +p.body.z.toFixed(1), out: !!p.mesh, dent: p.dent } : null }
const act = (p, id, what) => p.evaluate(([id, what]) => { const P = __nv.game.props, p = P.byId.get(id); if (what === 'bend') P._bend(p, p.body.root * 0.85, 1, 0.2); else { P._loosen(p, p.body.root, 1, 0.2); P.wake(p); p.body.push(p.body.x, p.body.y - 2, p.body.z, p.body.mass * 4, 0, p.body.mass) } }, [id, what])
await act(A, posts[0][1], 'bend'); await act(A, posts[1][1], 'loose'); await W(6000)
for (const [k, n] of [[0, 'bent by the host'], [1, 'felled by the host']]) { const a = await A.evaluate(look, posts[k][1]), b = await B.evaluate(look, posts[k][1]); ok('post ' + n, a && b && (a.root > 0) === (b.root > 0) && Math.abs(a.up - b.up) < 0.08 && b.out, JSON.stringify([a, b])) }
// the guest drives a car of its own through a post
const G = await B.evaluate((t) => new Promise((done) => { const g = __nv.game, [, id, x, z] = t; import('/src/physics/contacts.js').then((m) => { window.L = []; m.contacts.on((e) => { if (e.kind === 'hit' && (e.a?.car || e.b?.car) && !e.remote) L.push([e.a?.prop?.kind || 'car', Math.round(e.impulse), +e.dvB.toFixed(2)]) }) }); const v = g.vehicles.nearest(g.player.pos, 60) || g.vehicles.list.find(v => !v.ai && !v.wrecked && v.kind === 'car' && !v.mission); window.C = v; done(v ? v.id : null) }), posts[2])
const id = await A.evaluate((t) => { const g = __nv.game, [, , x, z] = t, y = g.world.ground(x - 6, z, 14, 30, {})?.y ?? 4, v = g.vehicles.spawn('regent', x - 6, y + 0.05, z, Math.PI / 2, { color: 0xc03030 }); v.mission = true; v.settled = true; g.net.sendVehicleSpawn(v); return v.id }, posts[2]); await W(1500)
await B.evaluate((id) => { const g = __nv.game, v = g.vehicles.byId.get(id); window.C = v; g.local.teleport(v.pos.x, v.pos.y + 0.5, v.pos.z + 2, 0); v.enter(g.player, 0); g.net.sendEnter?.(v, 0); v.owner = g.net.id }, id); await W(1200)
await B.evaluate(() => { C.vel.set(14, 0, 0); C.active = true }); await W(4500)
{ const a = await A.evaluate(look, posts[2][1]), b = await B.evaluate(look, posts[2][1]), log = await B.evaluate(() => L.slice(0, 4)); ok('post run down by the guest', a && b && !a.root && !b.root, JSON.stringify([a, b, log])) }
const car = (id) => { const v = __nv.game.vehicles.byId.get(id); return v ? { hp: Math.round(v.hp), pack: JSON.stringify(v.dmg.pack()), owner: v.owner, off: v.dmg.wheelsOff } : null }
await B.evaluate(() => { const v = C, f = v.forward(v.pos.clone()), at = v.pos.clone().addScaledVector(f, v.halfLen); at.y += 0.6; v.dmg.crash.reset(); v.dmg.impact(at, 14, f.clone().negate()); v.dmg.inj.off[0] = 1; v.dmg.changed() }); await W(2500)
{ const a = await A.evaluate(car, id), b = await B.evaluate(car, id); ok('the guest\'s wreck looks the same to the host', a && b && a.pack === b.pack && Math.abs(a.hp - b.hp) < 3 && a.off === 1, JSON.stringify([a, b])) }
await A.screenshot({ path: OUT + 'two-host.png' }); await B.screenshot({ path: OUT + 'two-guest.png' })
// somebody who comes later
await B.reload({ waitUntil: 'load' }); await W(3500); ok('joins again', await join(B)); await W(3000); await put(B, 672, 996); await W(9000)
for (const k of [0, 1, 2]) { const a = await A.evaluate(look, posts[k][1]), b = await B.evaluate(look, posts[k][1]); ok(`post ${k + 1} for who joins late`, a && b && (a.root > 0) === (b.root > 0) && Math.abs(a.up - b.up) < 0.1 && b.out, JSON.stringify([a, b])) }
{ const a = await A.evaluate(car, id), b = await B.evaluate(car, id); ok('and the wreck', a && b && a.pack === b.pack, JSON.stringify([a?.hp, b?.hp])) }
for (const [n, p] of [['host', A], ['guest', B]]) { const br = await p.evaluate(() => [...__nv.game.systems.broken].map(b => b.id || b)); ok(n + ': nothing broken', !br.length, JSON.stringify(br)) }
await browser.close(); process.exit(failed() ? 1 : 0)
