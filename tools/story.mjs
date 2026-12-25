// Story bot. usage: node tools/story.mjs play all|<id,id> [url] | cut <mission>:<scene> | save | fail | calls | hunt | mp <id> | photos (LANG_NV=nl plays in Dutch)
// The bot moves by teleport, but talks, uses spots, boards, fights and drives through the real systems.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
const [cmd = 'play', arg = 'all', url = 'http://localhost:3125/'] = process.argv.slice(2)
const OUT = 'tools/preview/out/story'
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true,
  args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'],
})
const logs = new Map()
const note = (s) => { if (/WebGL: |GPU stall|favicon/.test(s)) return; logs.set(s, (logs.get(s) || 0) + 1) }
const open = async (ctx, tag = '', size = { width: 1280, height: 720 }) => {
  const page = await ctx.newPage(); await page.setViewportSize(size)
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) note(`${tag}[${m.type()}] ${m.text().slice(0, 260)}`) })
  page.on('pageerror', (e) => note(`${tag}[pageerror] ${e.message} ${(e.stack || '').split('\n').slice(1, 4).join(' | ')}`))
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForFunction(() => window.__nv?.ui, null, { timeout: 30000 })
  await page.waitForTimeout(2500)
  return page
}
const playing = (p) => p.waitForFunction(() => window.__nv.game.state === 'playing', null, { timeout: 60000 })

// one step of the bot, inside the page; returns what is going on
const install = (p) => p.evaluate(() => {
  const { game: g, input } = window.__nv, S = g.story
  g.debug.god = true
  const failed = S.failed.bind(S); S.failed = (R, why, v) => { B.log.push(`FAILED ${why} ${JSON.stringify(v || '')} at ${R.i} t=${R.t.toFixed(1)} ` + [...R.cars].map(([k, c]) => `${k} ${c.wrecked ? 'wrecked' : ''} ${c.sunk ? 'sunk' : ''} ${g.vehicles.byId.has(c.id) ? '' : 'gone'} hp ${Math.round(c.hp)} at ${c.pos.toArray().map(Math.round)}`).join('; ')); failed(R, why, v) }
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const press = (k) => { input.pressed.add(k) }
  const B = window.__bot = { t: 0, skip: true, log: [], hold: false }
  const tp = (p, r = 0) => { if (g.player.vehicle) g.local.entry.leave(true); const y = p.y ?? g.nav.heightAt(p.x, p.z) ?? 5; g.local.teleport(p.x + r, y + 0.4, p.z, 0) }
  const carTo = (v, p) => { if (v.kind === 'heli' && !g.world.ready(p.x, p.z, 20)) { v.place(p.x, (p.y || 0) + 45, p.z, v.yaw); v.vel.set(0, 0, 0); return } const up = v.kind === 'boat' ? -v.def.waterline : (p.y || 0) + (v.kind === 'heli' ? 0.6 : 0.5); v.place(p.x, up, p.z, p.yaw || v.yaw); v.vel.set(0, 0, 0) }
  const seat = (v) => { if (g.player.vehicle === v && g.player.seat === 0) return true; if (g.player.vehicle) g.local.entry.leave(true); if (flat(g.player.pos, v.pos) > 4) { const e = v.exitPoint(0, v.pos.clone()); g.local.teleport(e.x, e.y + 0.3, e.z, v.yaw) } B.seatT = (B.seatT || 0) + 1; if (B.seatT % 3 === 0) press('enterExit'); if (B.seatT > 24) { B.log.push('FORCED SEAT ' + v.carId + ' ' + JSON.stringify({ d: +flat(g.player.pos, v.pos).toFixed(1), dy: +(g.player.pos.y - v.pos.y).toFixed(1), v: +v.speed.toFixed(1), locked: v.locked, hp: Math.round(v.hp), occ: v.occupants.map((o) => o && (o.kind || 1) + (o.alive ? '' : ' dead')), phase: g.local.entry.phase, near: g.vehicles.list.filter((o) => o !== v && flat(o.pos, g.player.pos) < 6).map((o) => o.carId), use: !!g.interact.current })); v.enter(g.player, 0); g.local.entry.phase = null; B.seatT = 0 } return false }
  const useSpot = (p, key) => {
    if (B.key !== key) { B.key = key; B.n = 0; B.used = false }
    B.n++
    if (g.player.vehicle || flat(g.player.pos, p) > 1.3 || Math.abs(g.player.pos.y - p.y) > 2) { if (B.n % 4 === 1) tp(p, B.n > 20 ? 0.8 : 0.3); return }
    if (g.interact.current) { input.down.add('interact'); if (B.n % 3 === 0) press('interact') }
    if (B.n > 60) { B.log.push(`UNREACHABLE ${key} y=${g.player.pos.y.toFixed(1)}/${p.y.toFixed(1)}`); B.n = 0; S.use(+key.split('#')[1] || 0) }
  }
  B.step = () => {
    input.down.delete('interact')
    const R = S.run, k = R?.stage?.k, s = R?.stage, v = S.view
    if (S.cinema.active) { if (B.skip) S.skip(); return }
    if (!R) return
    if (R.state === 'failed') return
    if (R.state !== 'play') return
    for (const p of [g.player]) if (!p.alive) return
    if (k === 'kill' || k === 'hold' || k === 'guard') {
      if (k === 'hold') { const at = R.spot; if (flat(g.player.pos, at) > 6) tp(at) } else if (k === 'kill' && R.alive() && flat(g.player.pos, R.spot) > 30 && !s.inside) tp({ x: R.spot.x + 6, y: R.spot.y, z: R.spot.z })
      if ((B.t++ % 4) === 0) for (const n of [...R.foes]) if (n.alive && g.npcs.byId.has(n.id)) { g._hurtNpc(n, 999, g.player, null, 'torso', 'smg'); break }
      return
    }
    if (k === 'board') { if (s.car === true) return; const c = R.cars.get(s.car); if (c) seat(c); return }
    if (k === 'use') { const u = v?.uses?.[0]; if (u) useSpot({ x: u.p[0], y: u.p[1], z: u.p[2] }, R.i + '#' + u.i); return }
    if (k === 'lose') { if (R.t > 3) for (const p of [g.player]) g.wanted.clear(p, 'lost'); return }
    if (k === 'goto') {
      if (s.into) { if (B.key !== R.i) { B.key = R.i; tp({ x: R.spot.x, y: R.spot.y, z: R.spot.z }) } if (!g.interiors.busy && !g.interiors.current) { B.n = (B.n || 0) + 1; if (B.n % 4 === 0) press('interact'); if (B.n > 30) { B.log.push('FORCED DOOR ' + s.into); g.interiors.enter(s.into); B.n = 0 } } return }
      if (s.out) { if (!g.interiors.busy && g.interiors.current && (B.q = (B.q || 0) + 1) % 8 === 0) g.interiors.exit(); return }
      if (s.ride) { const c = s.ride === true ? g.player.vehicle || [...R.cars.values()][0] : R.cars.get(s.ride); if (c && seat(c)) { if (flat(c.pos, R.spot) > 5 || ((R.spot.y > 10 || c.kind === 'heli') && Math.abs(c.pos.y - R.spot.y) > 3)) carTo(c, R.spot) } return }
      if (s.with?.length) { if (flat(g.player.pos, R.spot) > 3) tp(R.spot); return }
      if (flat(g.player.pos, R.spot) > 2) tp(R.spot); return
    }
    if (k === 'gather') {
      const q = R.pts.find((o) => !o.done); if (!q) return
      if (s.ride) { const c = R.cars.get(s.ride); if (c && seat(c)) carTo(c, q.p) } else tp(q.p)
      return
    }
    if (k === 'fetch') {
      let c = s.ride ? R.cars.get(s.ride) : B.own && g.vehicles.byId.has(B.own.id) ? B.own : B.own = g.vehicles.spawn('regent', R.spot.x, R.spot.y + 0.3, R.spot.z, 0, { mission: true })
      if (c && seat(c) && (flat(c.pos, R.spot) > 4 || (c.kind === 'heli' && Math.abs(c.pos.y - R.spot.y) > 3))) carTo(c, R.spot)
      return
    }
    if (k === 'tail') {
      const c = R.cars.get('mine'); if (!c || !seat(c)) return
      const t = R.v, d = flat(c.pos, t.pos)
      const l = B.trail ||= []
      if (!l.length || flat(l[l.length - 1], t.pos) > 4) l.push({ x: t.pos.x, y: t.pos.y, z: t.pos.z, yaw: t.yaw })
      if (d > 70 || d < 32) { const f = l.findLast((q) => flat(q, t.pos) > 45); if (f) carTo(c, f) }
      return
    }
    if (k === 'chase') {
      const c = R.cars.get('mine') || g.player.vehicle; if (c && !seat(c)) return
      const t = R.v, d = flat(g.player.pos, t.pos)
      if (d > 40) carTo(c, { x: t.pos.x - Math.sin(t.yaw) * 16, y: t.pos.y, z: t.pos.z - Math.cos(t.yaw) * 16, yaw: t.yaw })
      if (R.t > 14) t.hp -= 60
      return
    }
    if (k === 'race') {
      const M = g.races.mine; if (!M || !M.v) return
      if (M.t > 0.5 && (B.t++ % 3) === 0) { const G = M.L.gates[M.gate % M.L.gates.length]; if (G && !M.done) M.v.place(G.x, (G.y ?? g.nav.heightAt(G.x, G.z) ?? 4) + 0.5, G.z, G.yaw || M.v.yaw) }
    }
  }
  setInterval(() => { try { B.step() } catch (e) { B.log.push('BOT ' + e.message) } }, 220)
  B.look = () => { const R = S.run, v = S.view; return { id: R?.m.id, i: R?.i, k: R?.stage?.k, st: R?.state, scene: S.cinema.on?.scene.id || null, text: g.guide.o.text, note: g.guide.o.note, foes: R?.foes.filter((n) => n.alive).length, pos: g.player.pos.toArray().map(Math.round), veh: g.player.vehicle?.carId, done: Object.keys(S.done).length, wanted: g.player.wanted, seenView: !!v } }
})

const begin = async (page, id, first) => {
  // everything before it counts as done, then walk up to the contact and talk
  await page.evaluate(({ id, first }) => {
    const g = window.__nv.game, S = g.story, l = S.list
    if (first) { S.done = {}; const m = l.find((q) => q.id === id), i = l.indexOf(m); for (const q of l) if (l.indexOf(q) < i && (q.act || !m.act)) S.done[q.id] = 1; if (!m.act) for (const q of l) if (q.act) S.done[q.id] = 1; for (const p of g.playerList()) g.wanted.clear(p); S.open = []; S.refresh(true) }
    if (g.interiors.current) g.interiors.exit()
    if (g.player.vehicle) g.local.entry.leave(true)
  }, { id, first })
  await page.waitForTimeout(1500)
  await page.waitForFunction((id) => window.__nv.game.story.spots?.has(id), id, { timeout: 12000 }).catch(() => note('NO SPOT ' + id))
  await page.evaluate((id) => { const g = window.__nv.game, q = g.story.spots.get(id); if (q) g.local.teleport(q.x + Math.sin(q.yaw) * 1.6, q.y + 0.4, q.z + Math.cos(q.yaw) * 1.6, q.yaw + Math.PI) }, id)
  for (let k = 0; k < 40; k++) {
    await page.waitForTimeout(400)
    const s = await page.evaluate((id) => { const g = window.__nv.game, S = g.story; if (S.run) return 'on'; const p = S.stands.get(id); if (p) g.input.pressed.add('interact'); return p ? 'stand' : 'none' }, id)
    if (s === 'on') return true
  }
  note('COULD NOT TALK TO ' + id)
  return page.evaluate((id) => window.__nv.game.story.begin(id), id)
}
const follow = async (page, id, { shots = true, limit = 260 } = {}) => {
  let last = '', t0 = Date.now(), at = t0
  while (Date.now() - t0 < limit * 1000) {
    const r = await page.evaluate(() => window.__bot.look())
    if (r.id !== id) return { ok: await page.evaluate((id) => !!window.__nv.game.story.done[id], id), s: Math.round((Date.now() - t0) / 1000) }
    const key = r.i + r.st + (r.scene || '')
    if (key !== last) { last = key; at = Date.now(); console.log(`  ${id} ${r.i} ${r.k} ${r.st} ${r.scene || ''} | ${r.text || ''} | ${r.note || ''} | foes ${r.foes} pos ${r.pos} ${r.veh || ''} *${r.wanted}`); if (shots && r.st === 'play' && !r.scene) { await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/${id}-${r.i}.jpg`, type: 'jpeg', quality: 70 }) } }
    if (r.st === 'failed') { await page.waitForTimeout(3500); await page.screenshot({ path: `${OUT}/${id}-failed.jpg`, type: 'jpeg', quality: 70 }); return { ok: false, why: 'failed at ' + r.i + ' ' + r.k } }
    if (Date.now() - at > 200000) return { ok: false, why: 'stuck at ' + JSON.stringify(r) }
    await page.waitForTimeout(300)
  }
  return { ok: false, why: 'time' }
}
const solo = async (page) => {
  if (process.env.LANG_NV) await page.evaluate((l) => localStorage.setItem('nv.settings', JSON.stringify({ ...(JSON.parse(localStorage.getItem('nv.settings') || '{}')), lang: l })), process.env.LANG_NV)
  if (process.env.LANG_NV) { await page.reload(); await page.waitForFunction(() => window.__nv?.ui); await page.waitForTimeout(2500) }
  await page.evaluate(() => window.__nv.ui.emit('solo', { name: 'Tester', missionId: 'freeroam' }))
  await playing(page); await page.waitForTimeout(3000); await install(page)
}

try {
  if (cmd === 'play') {
    const page = await open(await browser.newContext())
    await solo(page)
    const all = await page.evaluate(() => window.__nv.game.story.list.map((m) => m.id)), ids = arg === 'all' ? all : arg.split(',')
    for (const [n, id] of ids.entries()) {
      await begin(page, id, n === 0 || !!process.env.JUMP || !all.slice(0, all.indexOf(id)).every((q) => ids.includes(q)))
      const r = await follow(page, id)
      const log = await page.evaluate(() => window.__bot.log.splice(0))
      console.log(r.ok ? 'PASSED' : 'NOT PASSED', id, JSON.stringify(r), log.length ? log : '')
      if (!r.ok) await page.evaluate(() => { window.__nv.game.story.retry && window.__nv.game.story._closePanel(); window.__nv.game.story.quit() })
      await page.waitForTimeout(2500)
    }
    console.log('state', JSON.stringify(await page.evaluate(() => { const g = window.__nv.game; return { cash: g.local.cash, own: [...g.economy.property.own.keys()], flags: g.story.flags, turf: g.gangs.turf.list.filter((a) => a.owner !== a.first).map((a) => a.id + ':' + a.owner), cars: g.economy.garage.cars.map((c) => c.car), people: g.story.kit.people.size, npcs: g.npcs.list.length } })))
  }
  if (cmd === 'cut') {
    const page = await open(await browser.newContext(), '', { width: 960, height: 540 }); await solo(page)
    await page.evaluate(() => { window.__bot.skip = false; clearInterval; window.__bot.step = () => {} })
    const all = await page.evaluate(() => window.__nv.game.story.list.map((m) => m.id))
    for (const a of (arg === 'all' ? all : arg.split(',')).map((q) => q.split(':'))) {
      const cuts = a[1] ? [a[1]] : await page.evaluate((id) => [...window.__nv.game.story.scenes.keys()].filter((k) => k.startsWith('story.m.' + id + '.')).map((k) => k.split('.').pop()), a[0])
      for (const c of cuts) {
        await page.evaluate(async ([id, c]) => {
          const g = window.__nv.game, S = g.story, w = (s) => new Promise((r) => setTimeout(r, s * 1000)); if (S.run) S.quit(); if (g.interiors.current) g.interiors.exit(); await w(1.2)
          for (const m of S.list) S.done[m.id] = m.id === id ? undefined : 1
          const { byId } = await import('/src/systems/story/missions.js'), { Run } = await import('/src/systems/story/run.js')
          const R = S.run = new Run(S, byId(id)); R.caught = { ...g.player.pos }; R.state = 'load'; const q = await R.place(byId(id).cuts[c].at); if (q && !byId(id).cuts[c].cast?.you) { g.local.teleport(q.x + 12, q.y + 1, q.z, 0); await w(7) } window.__cut = 'on'; R.cut(c).then(() => { window.__cut = 'off' })
        }, [a[0], c])
        let last = -1
        for (let k = 0; k < 400; k++) {
          const r = await page.evaluate(() => { const C = window.__nv.game.story.cinema.on; return { i: C ? C.i : -1, cut: window.__cut } })
          if (r.cut === 'off') break
          if (r.i !== last && r.i >= 0) {
            last = r.i; await page.waitForTimeout(process.env.SLOW ? 300 : 900)
            const n = `${OUT}/cut-${a[0]}-${c}-${r.i}`
            await page.screenshot({ path: n + '.jpg', type: 'jpeg', quality: 70 })
            if (process.env.SLOW) { for (let f = 1; f < 7; f++) { await page.waitForTimeout(450); if (await page.evaluate((i) => window.__nv.game.story.cinema.on?.i !== i, r.i)) break; await page.screenshot({ path: `${n}-f${f}.jpg`, type: 'jpeg', quality: 60 }) } } else await page.evaluate(() => window.__nv.game.story.cinema.host?.wake?.())
          } else await page.waitForTimeout(120)
        }
        console.log(a[0], c, 'shots', last + 1)
      }
    }
  }
  const reach = async (page, id, i, limit = 120) => {
    const t0 = Date.now()
    while (Date.now() - t0 < limit * 1000) { const r = await page.evaluate(() => window.__bot.look()); if (r.id === id && r.i >= i && r.st === 'play' && !r.scene) return r; if (r.id !== id) return null; await page.waitForTimeout(200) }
    return null
  }
  const stopBot = (page, on = false) => page.evaluate((on) => { const B = window.__bot; B.real ||= B.step; B.step = on ? B.real : () => {} }, on)
  const clickPanel = async (page, n) => { for (let i = 0; i < n; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter') }
  const panel = (page) => page.waitForFunction(() => window.__nv.game.story.panel, null, { timeout: 25000 }).then(() => page.waitForTimeout(700))
  if (cmd === 'save') {
    const ctx = await browser.newContext(), page = await open(ctx); await solo(page)
    await begin(page, 'convoy', true)
    const a = await reach(page, 'convoy', 2); await stopBot(page)
    const before = await page.evaluate(() => { const g = window.__nv.game; g.addCash?.(1234); g.save.write(); const d = JSON.parse(localStorage.getItem(g.save.key)); return { story: d.story, cash: d.economy?.cash } })
    console.log('saved in stage', a?.i, JSON.stringify(before))
    const again = await open(ctx, 'second '); await page.close()
    await again.evaluate(() => window.__nv.ui.emit('continue', { name: 'Tester' })); await playing(again).catch(async () => { await again.screenshot({ path: OUT + '/save-stuck.jpg', type: 'jpeg' }); console.log('STUCK', await again.evaluate(() => JSON.stringify([window.__nv.game.state, window.__nv.ui.screen, localStorage.getItem(window.__nv.game.save.key)?.slice(0, 700)]))) })
    await panel(again); await again.screenshot({ path: OUT + '/save-resume.jpg', type: 'jpeg', quality: 75 })
    console.log('after reload', JSON.stringify(await again.evaluate(() => { const g = window.__nv.game, S = g.story; return { done: Object.keys(S.done).length, flags: S.flags, cash: g.local.cash, resume: !!S.resume } })))
    await install(again); await clickPanel(again, 0)
    await again.waitForFunction(() => window.__nv.game.story.run, null, { timeout: 15000 })
    console.log('continued', JSON.stringify(await follow(again, 'convoy', { shots: false })))
  }
  if (cmd === 'fail') {
    const page = await open(await browser.newContext()); await solo(page)
    await begin(page, 'closing', true); await reach(page, 'closing', 1)
    for (let k = 0; k < 3; k++) {
      await stopBot(page)
      await page.evaluate(() => { const g = window.__nv.game; g.debug.god = false; g.hurt(g.player, 9999, { by: g.npcs.list.find((n) => n.kind === 'enemy'), zone: 'torso', weapon: 'smg' }) })
      await panel(page)
      const n = await page.evaluate(() => (window.__fails = (window.__fails || 0) + 1))
      await page.screenshot({ path: `${OUT}/fail-${n}.jpg`, type: 'jpeg', quality: 75 })
      const st = () => page.evaluate(() => { const g = window.__nv.game, R = g.story.run; return { i: R?.i, st: R?.state, foes: R?.alive?.(), alive: g.player.alive, hp: g.player.hp, pos: g.player.pos.toArray().map(Math.round), panel: g.story.panel, modal: g.modal.id, people: R ? [...R.people?.keys?.() || []] : 0, death: g.ui.deathOpen } })
      console.log('dead', JSON.stringify(await st()))
      await clickPanel(page, n === 1 ? 0 : n === 2 ? 1 : 2); await page.evaluate(() => { window.__nv.game.debug.god = true }); await page.waitForTimeout(7000)
      console.log(['', 'checkpoint', 'whole mission', 'give up'][n], JSON.stringify(await st()))
      await page.evaluate(() => { window.__nv.game.debug.god = true }); await stopBot(page, true)
      if (n < 3) await reach(page, 'closing', 1)
    }
    console.log('offered again', await page.evaluate(() => window.__nv.game.story.open.map((o) => o.id)))
    await begin(page, 'closing', false); console.log('second try', JSON.stringify(await follow(page, 'closing', { shots: false })))
  }
  if (cmd === 'calls') {
    const page = await open(await browser.newContext()); await solo(page)
    await page.evaluate(() => { const g = window.__nv.game; for (const m of g.story.list) if (m.act) g.story.done[m.id] = 1; g.story.refresh(true); g.story.grant('bar-1') }); await page.waitForTimeout(1500)
    await page.evaluate(() => { const g = window.__nv.game; g.economy.phone.open() }); await page.waitForTimeout(900); await page.screenshot({ path: OUT + '/phone.jpg', type: 'jpeg', quality: 80 })
    await page.evaluate(() => { const g = window.__nv.game; g.ui.phone.close(); g.story.diary.open() }); await page.waitForTimeout(700); await page.screenshot({ path: OUT + '/crew.jpg', type: 'jpeg', quality: 80 })
    await page.keyboard.press('Enter'); await page.waitForTimeout(500); await page.screenshot({ path: OUT + '/crew-2.jpg', type: 'jpeg', quality: 80 }); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(500); await page.evaluate(() => { const g = window.__nv.game; g.ui.phone.close(); if (g.modal.isOpen) g.modal.close() })
    const jobs = [['odette', 'debt'], ['tess', 'steal'], ['junior', 'drops'], ['ines', 'sea'], ['coco', 'vip'], ['lionel', 'papers'], ['benny', 'spar'], ['stock'], ['vandals']]
    for (const [who, kind] of jobs.filter((j) => arg === 'all' || arg.split(',').includes(j[1] || j[0]))) {
      const ok = await page.evaluate(([who, kind]) => { const g = window.__nv.game, C = g.story.calls; for (const p of g.playerList()) g.wanted.clear(p); if (g.player.vehicle) g.local.entry.leave(true); g.local.teleport(700, 6, 1000, 0); C.next = {}; return kind ? C.ask(who, kind) : C[who](C.businesses()[0]) }, [who, kind])
      const id = await page.evaluate(() => window.__nv.game.story.run?.m.id)
      const cash = () => page.evaluate(() => window.__nv.game.local.cash)
      const c0 = await cash(); const r = id ? await follow(page, id, { shots: false }) : null
      const paid = (await cash()) - c0; console.log(ok && paid > 0 ? 'PASSED' : 'FAILED', kind || who, r?.why || '', 'paid', paid); await page.waitForTimeout(2500)
    }
  }
  if (cmd === 'hunt') {
    const page = await open(await browser.newContext()); await solo(page)
    for (let i = 0; i < 6; i++) {
      if (!i) await page.evaluate(() => { window.__bot.step = () => {} })
      await page.evaluate((i) => { const g = window.__nv.game, H = g.story.hunt; if (!i) g.story.done.anchor = 1; const p = H.spot(i); g.local.teleport(p.x + 0.9, p.y + 0.4, p.z, -Math.PI / 2) }, i)
      await page.waitForFunction(() => window.__nv.game.story.hunt.model, null, { timeout: 25000 }).catch(() => note('no box ' + i)); await page.waitForTimeout(2200)
      await page.screenshot({ path: `${OUT}/hunt-${i}-box.jpg`, type: 'jpeg', quality: 75 })
      for (let k = 0; k < 12 && await page.evaluate((i) => window.__nv.game.story.hunt.n === i, i); k++) { await page.evaluate(() => { const g = window.__nv.game; g.input.down.add('interact'); g.input.pressed.add('interact') }); await page.waitForTimeout(400) }
      await page.evaluate(() => window.__nv.game.input.down.clear()); await page.waitForTimeout(1200)
      await page.screenshot({ path: `${OUT}/hunt-${i}-photo.jpg`, type: 'jpeg', quality: 75 })
      console.log('box', i, await page.evaluate(() => { const g = window.__nv.game, im = document.querySelector('img[src*="story/photo"]'), p = g.player.pos; const o = { n: g.story.hunt.n, cash: g.local.cash, img: im && im.naturalWidth, at: [p.x, p.y, p.z].map(Math.round), loft: g.economy.owns('safehouse-5') }; g.story.hunt.close(); return JSON.stringify(o) }))
    }
  }
  if (cmd === 'mp') {
    const id = arg === 'all' ? 'beach' : arg, ctx = await browser.newContext(), size = { width: 800, height: 450 }
    const A = await open(ctx, 'host ', size), G = await open(await browser.newContext(), 'guest ', size)
    await A.evaluate(() => window.__nv.ui.emit('host', { name: 'Hosty' }))
    await A.waitForFunction(() => window.__nv.net?.lobby.code, null, { timeout: 30000 }); const code = await A.evaluate(() => window.__nv.net.lobby.code)
    await G.evaluate((c) => window.__nv.ui.emit('join', { name: 'Guesty', code: c }), code)
    await A.waitForFunction(() => window.__nv.net.lobby.players.length === 2, null, { timeout: 30000 })
    await A.evaluate(() => window.__nv.ui.emit('lobbyStart', { mode: 'coop', missionId: 'freeroam' }))
    await playing(A); await playing(G); await A.waitForTimeout(3000); await install(A)
    await G.evaluate(() => { window.__nv.game.debug.god = true })
    const run = begin(A, id, true)
    await A.waitForFunction((id) => window.__nv.game.story.stands.has(id), id, { timeout: 20000 }).catch(() => {})
    await G.evaluate((p) => window.__nv.game.local.teleport(p[0] + 1.5, p[1] + 0.4, p[2], 0), await A.evaluate(() => window.__nv.game.player.pos.toArray()))
    await run
    const see = () => G.evaluate(() => { const g = window.__nv.game, S = g.story, V = S.view; return { scene: S.cinema.on?.scene.id || null, shot: S.cinema.on?.i, sub: document.body.innerText.split('\n').filter((l) => l.length > 24)[0]?.slice(0, 70), text: g.guide.o?.text, i: V?.i ?? null, foes: g.npcs.list.filter((n) => n.kind === 'enemy' && n.alive).length, me: g.player.pos.toArray().map(Math.round), cash: g.local.cash, done: Object.keys(S.done).length } })
    await A.evaluate(() => { window.__bot.skip = false })
    await G.waitForFunction(() => window.__nv.game.story.cinema.on, null, { timeout: 20000 }).catch(() => note('guest saw no scene'))
    for (let i = 0; i < 2; i++) { await A.waitForTimeout(2500); await A.screenshot({ path: `${OUT}/mp-scene-${i}-host.jpg`, type: 'jpeg', quality: 75 }); await G.screenshot({ path: `${OUT}/mp-scene-${i}-guest.jpg`, type: 'jpeg', quality: 75 }); console.log('guest', JSON.stringify(await see())) }
    await G.evaluate(() => window.__nv.game.story.skip()); await A.waitForTimeout(1500); console.log('after the guest skips: host scene', await A.evaluate(() => window.__nv.game.story.cinema.on?.scene.id || null))
    await A.evaluate(() => { window.__bot.skip = true })
    let over = false, last = ''; const F = follow(A, id, { shots: false }).then((r) => { over = true; return r }), t0 = Date.now()
    while (!over && Date.now() - t0 < 240000) {
      const r = await see(), key = r.text + (r.scene || '')
      if (key !== last) { last = key; console.log('   guest', JSON.stringify(r)); await G.screenshot({ path: `${OUT}/mp-${r.i}-guest.jpg`, type: 'jpeg', quality: 70 }) }
      // the guest helps in the fights, over the network
      await G.evaluate(() => { const g = window.__nv.game, n = g.npcs.list.find((q) => q.kind === 'enemy' && q.alive); if (n && !g.story.cinema.active) { g.hurt(n, 999, { by: g.player, zone: 'torso', weapon: 'smg' }); window.__shots = (window.__shots || 0) + 1 } })
      await A.waitForTimeout(500)
    }
    console.log('host', JSON.stringify(await F)); await A.waitForTimeout(2500)
    console.log('guest at the end', JSON.stringify(await see()), 'shots by guest', await G.evaluate(() => window.__shots))
  }
  if (cmd === 'photos') {
    const page = await open(await browser.newContext(), '', { width: 720, height: 480 }); await page.evaluate(() => localStorage.setItem('nv.settings', JSON.stringify({ quality: 'high' }))); await solo(page)
    await page.addStyleTag({ content: 'body.nv-photo *:not(canvas){visibility:hidden!important} body.nv-photo canvas.nv-main{visibility:visible!important}' })
    await page.evaluate(() => { window.__nv.game.renderer?.domElement?.classList.add('nv-main'); document.body.classList.add('nv-photo') })
    for (const i of arg === 'all' ? [0, 1, 2, 3, 4, 5] : arg.split(',').map(Number)) {
      await page.evaluate(async (i) => { const g = window.__nv.game, p = window.__ph = g.story.hunt.spot(i); g.local.teleport(p.x, p.y + 0.4, p.z, 0); g.local.frozen = true; window.__phd = i === 2 ? 13 : 7; const u = g.player.updateVisual; if (!g.player.__hid) { g.player.__hid = true; g.player.updateVisual = function (...q) { u.apply(this, q); this.vis.root.visible = false } } }, i)
      await page.waitForTimeout(9000)
      for (let a = 0; a < 8; a++) {
        await page.evaluate((a) => { const g = window.__nv.game, p = window.__ph, V = g.camera.position.constructor, y = a * Math.PI / 4, D = window.__phd || 7; const c = new V(p.x - Math.sin(y) * D, p.y + 2.6, p.z - Math.cos(y) * D); g.cam.cinematic({ from: c, to: c.clone(), lookAt: new V(p.x + Math.sin(y) * 6, p.y + 2.4, p.z + Math.cos(y) * 6), seconds: 1, fov: 58, hold: 60 }) }, a)
        await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/photo-${i}-${a}.png` })
      }
    }
  }
  if (cmd === 'probe') {
    const page = await open(await browser.newContext()); await solo(page)
    console.log(JSON.stringify(await page.evaluate(async (src) => await (new Function('g', 'return (async () => {' + src + '})()'))(window.__nv.game), arg), null, 1))
    await page.screenshot({ path: OUT + '/probe.jpg', type: 'jpeg', quality: 75 })
  }
} catch (e) { console.log('TOOL', e.message.slice(0, 600)) }
console.log([...logs].slice(0, 30).map(([s, n]) => `${n}x ${s}`).join('\n'))
await browser.close()
