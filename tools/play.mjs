// Scripted playtest. usage: node tools/play.mjs <scenario> [url]
import { chromium } from 'playwright-core'
const scenario = process.argv[2] || 'basic'
const url = process.argv[3] || 'http://localhost:3100/'
const browser = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true,
  args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
if (process.env.QUALITY) await page.addInitScript((q) => localStorage.setItem('nv.settings', JSON.stringify({ quality: q })), process.env.QUALITY)
const logs = []
page.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text().slice(0, 300)}`) })
page.on('pageerror', e => logs.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')))
const ev = (fn, arg) => page.evaluate(fn, arg)
const sleep = (ms) => page.waitForTimeout(ms)
const shot = (n) => page.screenshot({ path: `tools/preview/out/play-${scenario.replace(':', '-')}-${n}.png` })
const info = () => ev(() => { const { game: g } = window.__nv; const p = g.player; return { state: g.state, pos: p?.pos.toArray().map(n => +n.toFixed(1)), hp: p && Math.round(p.hp), fps: +g.renderer.fps.toFixed(0), pr: g.renderer.pr, calls: g.renderer.three.info.render.calls, tris: g.renderer.three.info.render.triangles, npcs: g.npcs.list.length, cars: g.vehicles.list.length, veh: p?.vehicle?.def.name, speed: p?.vehicle && +p.vehicle.speed.toFixed(1), wanted: p?.wanted, obj: g.mission?.hud()?.text } })
await page.goto(url, { waitUntil: 'load' })
await sleep(5000)
console.log('gpu', await ev(() => { const gl = window.__nv.game.renderer.three.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a' }))
const mission = scenario.startsWith('auto:') ? scenario.slice(5) : { perf: 'freeroam', basic: 'freeroam', drive: 'freeroam', fight: 'freeroam', heat: 'heat', lts: 'lts', runway: 'runway', sting: 'sting' }[scenario] || scenario
await ev((m) => window.__nv.ui.emit('solo', { name: 'Tester', missionId: m }), mission)
const tStart = Date.now()
for (let i = 0; i < 80; i++) { await sleep(500); if ((await info()).state === 'playing') break }
console.log('time to playing', ((Date.now() - tStart) / 1000).toFixed(1), 's')
await sleep(2500)
console.log('start', JSON.stringify(await info()))
await shot(0)
if (scenario === 'perf') {
  await ev(() => { window.__nv.game.debug.god = true; window.__nv.input.down.add('up'); window.__nv.input.down.add('sprint') })
  for (let k = 0; k < 4; k++) { await sleep(4000); const i = await info(); console.log('perf', process.env.QUALITY, JSON.stringify({ fps: i.fps, pr: i.pr, calls: i.calls, tris: i.tris, npcs: i.npcs, cars: i.cars })) }
  await shot(1)
}
if (scenario === 'basic') {
  await ev(() => window.__nv.input.down.add('up')); await sleep(3000)
  await ev(() => { window.__nv.input.down.add('sprint') }); await sleep(2000)
  await shot(1)
  await ev(() => { window.__nv.input.down.clear(); window.__nv.input.pressed.add('jump') }); await sleep(300)
  await shot(2)
  console.log('walked', JSON.stringify(await info()))
}
if (scenario === 'drive') {
  const ok = await ev(() => { const { game: g } = window.__nv; const v = g.vehicles.list.filter(v => v.settled && !v.driver && !v.rail && !v.locked)[0] || g.vehicles.list.find(v => !v.driver) || g.vehicles.list[0]; if (!v) return false; const p = new g.camera.position.constructor(); v.exitPoint(0, p); g.local.teleport(p.x, p.y + 0.5, p.z, v.yaw); return v.def.name })
  console.log('car', ok); await sleep(1500); await shot(1)
  await ev(() => window.__nv.input.pressed.add('enterExit')); await sleep(800); await shot(2)
  await ev(() => window.__nv.input.down.add('up')); await sleep(4000); await shot(3)
  console.log('driving', JSON.stringify(await info()))
  await ev(() => window.__nv.input.down.add('left')); await sleep(1500); await shot(4)
  await ev(() => { window.__nv.input.down.clear(); window.__nv.input.down.add('jump') }); await sleep(2500)
  console.log('stopped', JSON.stringify(await info()))
  await ev(() => { window.__nv.input.down.clear(); window.__nv.input.pressed.add('enterExit') }); await sleep(1000); await shot(5)
  console.log('exited', JSON.stringify(await info()))
}
if (scenario === 'fight') {
  await ev(() => { const { game: g } = window.__nv; const p = g.player; const h = g.cam.viewYaw; const x = p.pos.x + Math.sin(h) * 9, z = p.pos.z + Math.cos(h) * 9; window.__e = g.npcs.spawn('enemy', x, p.pos.y, z, { weapon: 'smg' }); g.cam.pitch = 0.02 })
  await sleep(1500); await shot(1)
  await ev(() => { const { game: g } = window.__nv; g.local.inv.give('smg'); g.local.inv.select('smg'); g.debug.god = true
    window.__aim = setInterval(() => { const e = window.__e, p = g.camera.position; if (!e.alive) return; const dx = e.pos.x - p.x, dy = e.pos.y + 1.2 - p.y, dz = e.pos.z - p.z; g.cam.yaw = Math.atan2(dx, dz) - Math.PI; g.cam.pitch = -Math.atan2(dy, Math.hypot(dx, dz)) }, 16); window.__nv.input.fire = true })
  await sleep(1500); await shot(2)
  console.log('enemy', await ev(() => ({ hp: window.__e.hp, alive: window.__e.alive, state: window.__e.ai.state, myhp: window.__nv.game.player.hp, clip: window.__nv.game.local.inv.ammo.clip })))
  await sleep(2500); await ev(() => { window.__nv.input.fire = false }); await shot(3)
  console.log('after', await ev(() => ({ hp: window.__e.hp, alive: window.__e.alive, myhp: window.__nv.game.player.hp, pickups: window.__nv.game.pickups.list.length })), JSON.stringify(await info()))
}
if (['heat', 'runway', 'sting', 'lts'].includes(scenario)) {
  await sleep(4000); await shot(1)
  console.log('mission', JSON.stringify(await info()), await ev(() => { const g = window.__nv.game; return { stage: g.mission.stage, enemies: g.npcs.list.filter(n => n.kind === 'enemy').length, bots: g.npcs.list.filter(n => n.bot).map(b => [b.name, b.team, b.alive, Math.round(b.hp)]) } }))
  if (scenario === 'lts') { await ev(() => { window.__nv.game.debug.god = true }); for (let k = 0; k < 4; k++) { await sleep(12000); await shot(2 + k); console.log('t+' + (k + 1) * 12, JSON.stringify(await ev(() => { const g = window.__nv.game; return { st: g.state, bots: g.npcs.list.filter(n => n.bot).map(b => [b.name, b.team, b.alive ? 1 : 0, Math.round(b.hp), Math.round(b.pos.x), Math.round(b.pos.z), b.ai.path ? b.ai.path.length : -1].join(' ')) } }))) } }
}
if (scenario.startsWith('auto:')) {
  await ev(() => { window.__nv.game.debug.god = true })
  let last = -2
  for (let k = 0; k < 90; k++) {
    const r = await ev(() => {
      const g = window.__nv.game, m = g.mission, st = m.cur
      if (g.state !== 'playing') return { state: g.state }
      const tp = (x, z) => { const y = g.nav.heightAt(x, z) ?? 5; g.local.teleport(x, y + 1, z, 0) }
      if (st) {
        if (st.type === 'goto' || st.type === 'survive') tp(st.at[0], st.at[1])
        if (st.type === 'deliver') { const pk = g.pickups.list.find(p => p.kind === 'package' && p.active); if (pk && m.carrier !== g.player) tp(pk.pos.x, pk.pos.z); else tp(st.at[0], st.at[1]) }
        if (st.type === 'kill') for (const n of [...g.npcs.list]) if (n.group === 'm' + m.stage && n.alive) g._hurtNpc(n, 999, g.player, null, 'torso', 'smg')
        if (st.type === 'collect') { const pk = g.pickups.list.find(p => p.kind === 'package' && p.active); if (pk) tp(pk.pos.x, pk.pos.z) }
      }
      return { state: g.state, stage: m.stage, type: st?.type, title: st?.title, hud: m.hud(), wanted: g.player.wanted, enemies: g.npcs.list.filter(n => n.kind === 'enemy' && n.alive).length, cops: g.npcs.list.filter(n => n.kind === 'cop').length, pos: g.player.pos.toArray().map(Math.round) }
    })
    if (r.stage !== last) { console.log('stage', JSON.stringify(r)); last = r.stage; await sleep(1200); await shot('s' + r.stage) }
    if (r.state !== 'playing') { console.log('ended', JSON.stringify(r)); break }
    await sleep(1500)
  }
  await sleep(5000); await shot('end')
  console.log('final', await ev(() => ({ state: window.__nv.game.state, screen: window.__nv.ui.screen })))
}
console.log(logs.slice(0, 30).join('\n'))
await browser.close()
