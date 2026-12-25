// Parked cars near the camera. parked.mjs cost [quality] [seed]: the five views as they are and with ten cars packed within 15 m in view (two layouts).
// parked.mjs look [tag]: pictures of a row of parked cars from close by to 40 m, as the game draws them, all full and all at the middle level.
import { open, countOwners } from './lib.mjs'
const [mode = 'cost', a1, a2] = process.argv.slice(2), day = process.env.DAY
const PI = Math.PI, VIEWS = [['north', 676, 1000, PI], ['south', 676, 1000, 0], ['west', 690, 1010, -PI / 2], ['washington', 560, 760, PI], ['havana', -230, 70, 0.6]]
const o = await open({ quality: mode === 'cost' && a1 || 'medium', seed: +(a2 || 7), extra: day ? `&day=${day}` : '' })
const go = ([x, z, yaw]) => { const g = window.__nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw); g.cam.yaw = yaw - Math.PI; g.cam.pitch = 0.08 }
// k 0: two rows like a car park; k 1: two kerbs, nose to tail, and a few behind
const pack = (k) => {
  const g = window.__nv.game, c = g.camera, m = c.matrixWorld.elements, f = Math.atan2(-m[8], -m[10]), F = [Math.sin(f), Math.cos(f)], R = [-F[1], F[0]], out = window.__pack = []
  const spots = k ? [[2, -3.2], [2, 3.2], [7, -3.2], [7, 3.2], [12, -3.2], [12, 3.2], [7, -5.6], [7, 5.6], [12, -5.6], [12, 5.6]] : [0, 1, 2, 3, 4].flatMap(i => [[3 + i * 2.6, -4.6], [3 + i * 2.6, 4.6]])
  const ids = [...new Set(g.vehicles.list.filter(v => v.kind === 'car').map(v => v.carId))].sort()
  spots.forEach(([d, s], i) => {
    const x = c.position.x + F[0] * d + R[0] * s, z = c.position.z + F[1] * d + R[1] * s
    const v = g.vehicles.spawn(ids[(i * 3 + k) % ids.length], x, g.player.pos.y - 0.1, z, f + (k ? 0 : PI2))
    v.active = false; v.settled = true; v.mission = true; out.push(v)
  })
  return ids.length
}
const PACK = `(${pack.toString().replaceAll('PI2', 'Math.PI / 2')})`
const clear = () => { const g = window.__nv.game; for (const v of window.__pack || []) g.vehicles.remove(v); window.__pack = [] }
await o.sleep(8000)
if (mode === 'cost') {
  for (const [name, x, z, yaw] of VIEWS) {
    await o.ev(go, [x, z, yaw])
    await o.sleep(/north|south|west/.test(name) ? 3500 : 9000)
    for (const lay of ['street', 'packed', 'kerbs']) {
      if (lay !== 'street') { await o.ev(`${PACK}(${lay === 'packed' ? 0 : 1})`); await o.sleep(1500) }
      const r = await o.ev(countOwners, 10), c = { t: 0, n: 0 }
      for (const [k, e] of Object.entries(r.sum)) if (/^cars/.test(k)) { c.t += e.tris + e.st; c.n += e.calls + e.sc }
      const near = await o.ev(() => { const g = window.__nv.game, c = g.camera.position; return g.vehicles.list.filter(v => v.pos.distanceTo(c) < 15).length + ' near, full ' + g.vehicles.list.filter(v => v._lod === 0).length })
      console.log([a1, 'seed ' + (a2 || 7), 'day ' + (day || 1), name, lay, r.calls, r.tris, `cars ${c.n}/${c.t}`, near].join(' | '))
      if (process.env.SHOT) await o.shot(`cars-${process.env.SHOT}-${name}-${lay}.jpg`)
      await o.ev(clear)
    }
  }
} else {
  const tag = a1 || 'x'
  await o.ev(go, [676, 1000, PI]); await o.sleep(3500)
  await o.ev(() => {
    const g = window.__nv.game, ids = [...new Set(g.vehicles.list.filter(v => v.kind === 'car').map(v => v.carId))].sort()
    for (const v of [...g.vehicles.list]) if (v.pos.distanceTo(g.player.pos) < 60) g.vehicles.remove(v)
    g.local.update = () => {}; g.cam.update = () => {}; g.player.vis.root.visible = false
    const y = g.player.pos.y - 0.1, X = 676, Z = 985
    window.__row = ids.slice(0, 8).map((id, i) => { const v = g.vehicles.spawn(id, X + 1, g.world.ground(X + 1, Z - i * 5.4, y + 3, 8)?.y ?? y, Z - i * 5.4, 0); v.settled = true; v.active = false; v.mission = true; return v })
    window.__view = (d, side) => { const c = g.camera; c.position.set(X + 1 - side, y + 1.7, Z + 3 + d); c.lookAt(X + 1, y + 0.6, Z - (side > 3 ? 4 : 8)); c.updateMatrixWorld() }
  })
  for (const [n, d, side] of [['close', 0, 4], ['side', -8, 6], ['10m', 8, 4], ['20m', 18, 4], ['40m', 38, 4]]) for (const [q, set] of [['game', null], ['full', [500, 900]], ['mid', [0, 900]]]) {
    await o.ev(([d, side, set]) => { const g = window.__nv.game; window.__q ??= g.quality.car; g.quality.car = set || window.__q; window.__view(d, side); window.__v = setInterval(() => window.__view(d, side), 5) }, [d, side, set])
    await o.sleep(700); await o.shot(`row-${tag}-${n}-${q}.jpg`)
    console.log(n, q, await o.ev(() => { clearInterval(window.__v); return window.__row.map(v => v.carId + ':' + v._lod).join(' ') }))
  }
}
console.log('broken', await o.ev(() => [...window.__nv.game.systems.broken].map(s => s.id)), o.logs.slice(0, 6).join('\n'))
await o.browser.close()
