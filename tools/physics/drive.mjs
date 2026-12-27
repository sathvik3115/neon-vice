// First look: does the game run on the new physics? PORT=3163 tools/slot.sh node tools/physics/drive.mjs [car]
import { open, ok } from './play.mjs'
const id = process.argv[2] || 'regent', o = await open({ quality: 'low' })
await o.sleep(1500)
console.log(await o.ev(() => { const g = __nv.game, l = g.vehicles.list, m = {}; for (const v of l) m[v.motion.mode] = (m[v.motion.mode] || 0) + 1; return JSON.stringify({ n: l.length, m, stats: g.physics.stats(), fps: Math.round(g.renderer.fps) }) }))
console.log(await o.ev(async (id) => { const g = __nv.game, p = g.player.pos, r = g.roads.nearestLane(p.x, p.z, null, p.y, 80), q = g.roads.pointAt(r.lane, r.s ?? 0, {}); window.V = g.vehicles.spawn(id, q.x, q.y + 0.3, q.z, q.yaw); g.local.teleport(q.x + 3, q.y + 0.5, q.z, 0); return JSON.stringify([q.x, q.y, q.z, q.yaw].map(n => +n.toFixed(1))) }, id))
await o.sleep(1200)
const st = (n) => o.ev((n) => { const g = __nv.game, v = V, c = v.motion.car; return n + ' ' + JSON.stringify({ mode: v.motion.mode, p: v.pos.toArray().map(q => +q.toFixed(2)), v: +v.speed.toFixed(2), yaw: +v.yaw.toFixed(2), up: +v.rb.R[4].toFixed(3), on: c.on, gear: v.gear, rpm: Math.round(v.rpm), load: c.wheels.map(w => Math.round(w.load)), hp: Math.round(v.hp), steps: g.physics.clock.steps, ms: g.physics.stats().ms }) }, n).then(s => console.log(s))
await st('spawned')
await o.ev(() => { const g = __nv.game; g.vehicles._wake(V); V.enter(g.player, 0); g.local.entry.phase = null }); await o.sleep(300); await st('entered')
await o.page.keyboard.down('w'); for (let i = 0; i < 6; i++) { await o.sleep(700); await st('gas') } await o.shot('phys-drive1'); await o.page.keyboard.down('a'); await o.sleep(900); await st('left'); await o.shot('phys-drive2'); await o.page.keyboard.up('a'); await o.page.keyboard.up('w'); await o.page.keyboard.down('s'); await o.sleep(2500); await st('brake'); await o.page.keyboard.up('s')
console.log(await o.ev(() => JSON.stringify(__nv.game.physics.stats())))
await o.done()
