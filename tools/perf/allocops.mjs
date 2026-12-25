// Bytes allocated per operation, whatever the frame rate: each is repeated under a sampling heap profile
import { open } from './lib.mjs'
const o = await open({ pos: '676,1000', hour: 15, extra: '&nocheck=1' })
const c = await o.ctx.newCDPSession(o.page)
await c.send('HeapProfiler.enable'); await o.sleep(8000)
await o.ev(() => { const g = window.__nv.game, V = g.player.pos.constructor, a = new V(680, 6, 1000), b = new V(690, 6, 1005), n = new V(0, 1, 0), C = g.systems.get('combat'), v = g.vehicles.list[0]
  window.OPS = {
    'bullet hits a wall (sparks, dust)': [6000, () => g.fx.impact(a, n, 0)], 'bullet hits a person': [6000, () => g.fx.blood(a, n)], 'sparks from metal': [6000, () => g.fx.spark(a, n)],
    'tracer and muzzle flash': [6000, () => { g.fx.tracer(a, b); g.fx.muzzle(a) }], 'bullet hole': [6000, () => C.marks.hole(680, 6, 1000, 0, 1, 0)], 'casing thrown out': [6000, () => { C.marks.eject(g.player, g.player.pos) }],
    'casings, one frame': [3000, () => C.marks.update(0.016)], 'splinters of a crate': [600, () => g.props.debris?.splinter(680, 6, 1000, .4, .4, .4, 14, .4, 0, 0, 0, [0x886644])],
    'pickup dropped and taken': [1500, () => { const p = g.pickups.add('cash', 690, 5, 1005, { silent: true }); g.pickups.remove(p, true) }],
    'cars against people, one frame': [1500, () => g._carsVsActors()], 'far people, one frame': [1500, () => g.figures.update(0.0001)], 'explosion': [400, () => g.fx.explosion(a)],
  }
  g._frame = function () {} })
await o.sleep(400)
const total = (n) => n.selfSize + n.children.reduce((s, x) => s + total(x), 0)
const st = await o.ev(() => { const g = window.__nv.game; return { cars: g.vehicles.list.length, people: g.npcs.list.length } }); console.log(JSON.stringify(st))
for (const k of await o.ev(() => Object.keys(window.OPS))) {
  await o.ev((k) => { const [n, f] = window.OPS[k]; for (let i = 0; i < n / 3; i++) f(); window.gc() }, k)
  await c.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
  const n = await o.ev((k) => { const [n, f] = window.OPS[k], t = performance.now(); for (let i = 0; i < n; i++) f(); return [n, (performance.now() - t) / n * 1000] }, k)
  const { profile } = await c.send('HeapProfiler.stopSampling')
  console.log(String(Math.round(total(profile.head) / n[0])).padStart(8) + ' bytes  ' + n[1].toFixed(1).padStart(7) + ' us  ' + k)
}
console.log(o.logs.slice(0, 4).join('\n')); await o.browser.close()
