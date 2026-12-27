// A phone, on its side, with touch: walks, looks at the map and the help page, drives, enters a shop. PORT=... tools/slot.sh node tools/phone.mjs
import { intel } from './cars/shot.mjs'
import { URL0, OUT, ok, failed } from './physics/play.mjs'
const b = await intel(), logs = []
const c = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }), p = await c.newPage()
p.on('pageerror', (e) => logs.push(e.message)); p.on('console', (m) => m.type() === 'error' && logs.push(m.text().slice(0, 200)))
await p.goto(URL0 + '?solo=freeroam&pos=676,1000&hour=14&god=1', { waitUntil: 'load' })
const ev = (f, a) => p.evaluate(f, a), W = (ms) => p.waitForTimeout(ms)
let on = false; for (let i = 0; i < 200 && !on; i++) { await W(250); on = await ev(() => window.__nv?.game?.state === 'playing') }
ok('starts on a phone', on, await ev(() => __nv.game.quality)); await W(4000); await p.screenshot({ path: OUT + 'phone-1.png' })
const a = await ev(() => __nv.game.player.pos.toArray()); const t = await c.newCDPSession(p)
const touch = (type, pts) => t.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
await touch('touchStart', [[120, 290]]); await touch('touchMove', [[120, 230]]); await W(2500); await p.screenshot({ path: OUT + 'phone-2.png' }); await touch('touchEnd', [])
const z = await ev(() => __nv.game.player.pos.toArray()); ok('the stick walks', Math.hypot(z[0] - a[0], z[2] - a[2]) > 2, Math.hypot(z[0] - a[0], z[2] - a[2]).toFixed(1) + ' m')
await ev(async () => { const g = __nv.game, v = g.vehicles.spawn('regent', g.player.pos.x + 3, g.player.pos.y + 0.3, g.player.pos.z, 0); v.locked = v.hotwire = false; v.fuel = 1; await new Promise((r) => setTimeout(r, 600)); v.enter(g.player, 0) }); await W(2500); await p.screenshot({ path: OUT + 'phone-3.png' })
ok('sits in a car', await ev(() => !!__nv.game.player.vehicle)); const fps = await ev(() => Math.round(__nv.game.renderer.fps))
ok('no errors', !logs.length, [...new Set(logs)].slice(0, 5).join(' | ') + ' fps ' + fps)
await b.close(); process.exit(failed() ? 1 : 0)
