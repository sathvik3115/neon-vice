// Two-browser multiplayer check: host + guest in one headless Chromium.
import { chromium } from 'playwright-core'
const url = process.argv[2] || 'http://localhost:3101/'
const mission = process.argv[3] || 'heat', mode = process.argv[4] || 'coop'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] })
const mk = async (tag) => {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } })
  const page = await ctx.newPage()
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(`[${tag} ${m.type()}] ${m.text().slice(0, 240)}`) })
  page.on('pageerror', e => console.log(`[${tag} pageerror] ${e.message}`))
  await page.goto(url, { waitUntil: 'load' })
  return page
}
const A = await mk('host'), B = await mk('guest')
await A.waitForTimeout(5000)
await A.evaluate(() => { localStorage.setItem('nv.settings', JSON.stringify({ quality: 'low' })); window.__nv.ui.emit('host', { name: 'Hosty' }) })
let code = ''
for (let i = 0; i < 40 && !code; i++) { await A.waitForTimeout(500); code = await A.evaluate(() => window.__nv.net?.lobby.code || '') }
console.log('room', code)
await B.evaluate((c) => window.__nv.ui.emit('join', { name: 'Guesty', code: c }), code)
for (let i = 0; i < 40; i++) { await A.waitForTimeout(500); if ((await A.evaluate(() => window.__nv.net.lobby.players.length)) === 2) break }
console.log('lobby', await A.evaluate(() => window.__nv.net.lobby.players.map(p => [p.name, p.team, p.isHost])), 'guest screen', await B.evaluate(() => window.__nv.ui.screen))
await A.screenshot({ path: 'tools/preview/out/mp-lobby-host.png' })
await B.screenshot({ path: 'tools/preview/out/mp-lobby-guest.png' })
if (mode === 'rivals') await B.evaluate(() => window.__nv.ui.emit('lobbySetTeam', { team: 2 }))
await A.waitForTimeout(500)
await A.evaluate(([mission, mode]) => window.__nv.ui.emit('lobbyStart', { mode, missionId: mission }), [mission, mode])
const st = (p) => p.evaluate(() => { const g = window.__nv.game; const pl = g.player; return { state: g.state, me: pl && pl.pos.toArray().map(Math.round), team: pl?.team, hp: pl && Math.round(pl.hp), remotes: [...g.remotePlayers.values()].map(r => [r.name, r.team, r.pos.toArray().map(Math.round), r.alive, r.vehicle?.id || null]), npcs: g.npcs.list.length, enemies: g.npcs.list.filter(n => n.kind === 'enemy' && n.alive).length, cars: g.vehicles.list.length, pickups: g.pickups.list.length, stage: g.mission?.stage, obj: g.mission?.hud()?.text, fps: Math.round(g.renderer.fps) } })
for (let i = 0; i < 80; i++) { await A.waitForTimeout(500); const a = await st(A), b = await st(B); if (a.state === 'playing' && b.state === 'playing') break }
await A.waitForTimeout(4000)
console.log('host ', JSON.stringify(await st(A)))
console.log('guest', JSON.stringify(await st(B)))
// host walks; guest should see it
await A.evaluate(() => { window.__nv.game.debug.god = true; window.__nv.input.down.add('up') })
await B.evaluate(() => { window.__nv.game.debug.god = true })
await A.waitForTimeout(3000)
await A.evaluate(() => window.__nv.input.down.clear())
console.log('after walk host ', JSON.stringify((await st(A)).me), 'guest sees', JSON.stringify((await st(B)).remotes))
// mission: host reaches the target, both should advance; guest then kills the enemies through the network
await A.evaluate(() => { const g = window.__nv.game, t = g.mission.target; if (t) g.local.teleport(t.x, t.y + 1, t.z, 0) })
await A.waitForTimeout(3000)
console.log('stage host', (await st(A)).stage, 'guest', (await st(B)).stage, 'guest enemies', (await st(B)).enemies)
await B.evaluate(() => { const g = window.__nv.game; for (const n of g.npcs.list) if (n.kind === 'enemy' && n.alive) g.hurt(n, 999, { by: g.player, zone: 'torso', weapon: 'smg' }) })
await A.waitForTimeout(3000)
console.log('after guest kills: host', JSON.stringify(await st(A)))
console.log('guest', JSON.stringify(await st(B)))
// guest gets in a car and drives; host should see it move with the guest inside
const car = await B.evaluate(() => { const g = window.__nv.game; const v = g.vehicles.list.find(v => !v.rail && !v.controller && !v.driver && !v.wrecked && !v.locked && Math.abs(v.speed) < 0.5 && (v.kind || "car") === "car"); if (!v) return null; const p = g.player.pos.clone(); v.exitPoint(0, p); g.local.teleport(p.x, p.y + 0.5, p.z, v.yaw); return v.id })
await B.waitForTimeout(1200)
await B.evaluate(() => window.__nv.input.pressed.add('enterExit'))
await B.waitForTimeout(600)
await B.evaluate(() => window.__nv.input.down.add('up'))
await B.waitForTimeout(3500)
console.log('car', car, 'guest in', await B.evaluate(() => { const v = window.__nv.game.player.vehicle; return v && [v.id, Math.round(v.speed), v.pos.toArray().map(Math.round)] }), 'host sees', await A.evaluate((id) => { const v = window.__nv.game.vehicles.byId.get(id); return v && [v.owner, Math.round(v.speed), v.pos.toArray().map(Math.round), v.driver?.name] }, car))
await A.evaluate(() => { const g = window.__nv.game, r = [...g.remotePlayers.values()][0]; g.cam.yaw = Math.atan2(r.pos.x - g.player.pos.x, r.pos.z - g.player.pos.z) - Math.PI })
await A.waitForTimeout(800)
await A.screenshot({ path: 'tools/preview/out/mp-game-host.png' })
await B.screenshot({ path: 'tools/preview/out/mp-game-guest.png' })
// host shoots the guest's player
await B.evaluate(() => { window.__nv.input.down.clear(); window.__nv.game.debug.god = false })
await A.evaluate(() => { const g = window.__nv.game, r = [...g.remotePlayers.values()][0]; g.mission.friendlyFire = true; g.hurt(r, 30, { by: g.player, zone: 'torso', weapon: 'pistol' }) })
await A.waitForTimeout(1500)
console.log('guest hp after hit', (await st(B)).hp, 'host sees remote hp', await A.evaluate(() => [...window.__nv.game.remotePlayers.values()][0].hp))
await browser.close()
