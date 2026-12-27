// What the physics costs a frame: 8 cars and 40 awake things round the player, medium and low.
//   PORT=3134 node tools/physics/cost.test.mjs   (alone on the machine: tools/slot.sh -x)
import { open, ok, failed } from './play.mjs'
const quality = process.argv[2] || 'medium', cars = quality === 'low' ? 4 : 8, things = quality === 'low' ? 20 : 40
const o = await open({ quality, pos: '676,1000', size: [1280, 720] }); await o.sleep(8000)
await o.ev(([cars, things]) => {
  const g = __nv.game, P = g.props, ph = g.physics, p = g.player.pos
  window.T = { phys: [], props: [], veh: [] }
  const u = ph.update.bind(ph); ph.update = (dt) => { const t = performance.now(); u(dt); T.phys.push(performance.now() - t) }
  const q = P.update.bind(P); P.update = (dt) => { const t = performance.now(); q(dt); T.props.push(performance.now() - t) }
  window.stir = () => { let n = P.solver.awake.length; const kinds = ['crate', 'barrel', 'box', 'cone', 'bin', 'trolley', 'chair', 'can']; for (let i = n; i < things; i++) { const a = Math.random() * 6.28, r = 3 + Math.random() * 7, x = p.x + Math.sin(a) * r, z = p.z - 14 + Math.cos(a) * r, y = g.world.ground(x, z, 12, 30, {})?.y ?? 4; P.spawn(kinds[i % 8], x, y + 0.5 + Math.random() * 2, z, { vel: { x: Math.random() * 4 - 2, y: 2, z: Math.random() * 4 - 2 } }) } while (P.byId.size > 1400) { const l = [...P.byId.values()].filter(q => q.id >= 5e7 && q.body.asleep); if (!l.length) break; P.remove(l[0]) } }
  window.C = []
  for (let i = 0; i < cars; i++) { const a = i / cars * 6.28, x = p.x + Math.sin(a) * 9, z = p.z - 14 + Math.cos(a) * 9, y = g.world.ground(x, z, 12, 30, {})?.y ?? 4, v = g.vehicles.spawn(['regent', 'pico', 'palmetto', 'taxi'][i % 4], x, y + 0.05, z, a + 1.6); v.mission = v.settled = v.active = true; C.push(v) }
}, [cars, things])
await o.sleep(1500)
await o.ev(() => { T.phys.length = T.props.length = 0 })
let awake = 0, moving = 0
for (let i = 0; i < 16; i++) { await o.ev(() => { stir(); C.forEach((v, i) => { if (!v.wrecked && v.vel.length() < 4) { const a = Math.random() * 6.28; v.vel.set(Math.sin(a) * 7, 0, Math.cos(a) * 7); v.active = true; v.idle = 0 } }) }); await o.sleep(900); const s = await o.ev(() => [__nv.game.physics.solver.awake.length, __nv.game.physics.solver.cars.length]); awake += s[0]; moving += s[1] }
const r = await o.ev(() => { const S = (l) => { l.sort((a, b) => a - b); return { avg: +(l.reduce((s, x) => s + x, 0) / l.length).toFixed(2), p99: +l[Math.floor(l.length * 0.99)].toFixed(2), max: +l[l.length - 1].toFixed(2), n: l.length } }; return { phys: S(T.phys), props: S(T.props), fps: __nv.game.renderer.fps, stats: __nv.game.physics.stats(), debris: __nv.game.props.debris.live, fix: __nv.game.props.fixtures.stats() } })
console.log(quality, 'awake things', (awake / 16).toFixed(0), 'cars in the solver', (moving / 16).toFixed(0), JSON.stringify(r))
ok(`${quality}: physics under 3 ms on average`, r.phys.avg <= 3, r.phys.avg + ' ms'); ok(`${quality}: under 6 ms in 99 of 100 frames`, r.phys.p99 <= 6, `p99 ${r.phys.p99} ms, worst ${r.phys.max} ms`); ok('debris within its limit', r.debris <= (quality === 'low' ? 60 : 120), r.debris)
await o.done(failed())
