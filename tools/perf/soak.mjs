// Two stars, a gang fight and rain while the player moves about. soak.mjs [seconds] [quality] [w] [h] [throttle]
import { open, watchCost, costTable } from './lib.mjs'
const [secs = 60, quality = 'medium', w = 1280, h = 720, throttle = 0] = process.argv.slice(2).map(v => isNaN(v) ? v : +v)
const o = await open({ quality, w, h, throttle, hour: 17, touch: throttle > 0 })
await o.sleep(8000)
await o.ev(watchCost)
await o.ev(() => {
  const g = window.__nv.game, I = window.__nv.input
  g.weather.set('rain', { seconds: 3 })
  const at = g.player.pos
  const S = window.__soak = { t: 0, n: 0, fps: [], tris: [], calls: [], heap: [] }
  const route = [[676, 1000], [676, 900], [690, 820], [640, 760], [560, 760], [570, 880], [640, 960]]
  let leg = 0
  const fight = () => {
    const p = g.player.pos, sp = (dx, dz) => { const x = p.x + dx, z = p.z + dz; const c = g.nav.findNear(x, z, 0, 8, 6) || { x, y: p.y, z }; return c }
    const mk = (f, dx, dz) => { const c = sp(dx, dz); return g.gangs.member(f, c.x, c.y, c.z, 0) }
    const a = [mk('sharks', 18, 10), mk('sharks', 20, 14), mk('sharks', 22, 8)], b = [mk('vipers', 18, -14), mk('vipers', 22, -16), mk('vipers', 15, -18)]
    a.forEach((n) => n && g.gangs.fight(n, 'vipers', 30)); b.forEach((n) => n && g.gangs.fight(n, 'sharks', 30))
  }
  let ft = 0
  S.id = setInterval(() => {
    S.n++
    g.debug.god = true; g.player.hp = 100
    if (g.wanted.stars(g.player.id) !== 2) g.wanted.set(g.player, 2)
    if ((ft -= 0.5) <= 0) { ft = 40; try { fight() } catch (e) { console.warn('fight', e) } }
    const [x, z] = route[leg % route.length], p = g.player.pos
    if (Math.hypot(x - p.x, z - p.z) < 6 || S.n % 50 === 0) { if (S.n % 50 === 0 && Math.hypot(x - p.x, z - p.z) > 6) g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1, z, 0); leg++ }
    if (!g.player.vehicle) { g.cam.yaw = Math.atan2(x - p.x, z - p.z) - Math.PI; I.down.add('up'); if (S.n % 14 < 8) I.down.add('sprint'); else I.down.delete('sprint') }
    S.fps.push(g.renderer.fps); S.tris.push(g.renderer.three.info.render.triangles); S.calls.push(g.renderer.three.info.render.calls)
  }, 500)
})
// PROFILE=1: which functions run in the slow frames
let cdp = null
if (process.env.PROFILE) {
  cdp = await o.ctx.newCDPSession(o.page)
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start')
  await o.ev((n) => { window.__over = n }, +process.env.OVER || 14)
  await o.ev(() => { window.__slow = []; const g = window.__nv.game, f = g._frame; g._frame = function () { const t = performance.now(); f.call(this); const d = performance.now() - t; if (d > (window.__over || 14)) window.__slow.push([t, d]) }; window.__syncAt = performance.now(); (function __syncMark() { const t = performance.now(); while (performance.now() - t < 12); })() })
}
// shaders built while playing: each one can stop a frame
await o.ev(() => {
  const g = window.__nv.game, R = g.renderer.three, seen = new Set(R.info.programs.map(p => p.cacheKey)), out = window.__late = []
  const real = R.renderBufferDirect, all = window.__geo = new Map()
  R.renderBufferDirect = function (cam, scene, geo, mat, obj, group) {
    if (!all.has(geo)) { let t = obj; while (t.parent && t.parent !== g.scene) t = t.parent; all.set(geo, `${t.userData.__by || t.name || t.type}:${geo.name || obj.name || obj.type}:${geo.attributes.position?.count}${t.userData.__by || t.name ? '' : [geo.type, mat.type, mat.color?.getHexString(), mat.map ? 'map' : '', JSON.stringify(geo.parameters || {}).slice(0, 60), window.__nv.game.time | 0].join(' ')}`); const off = () => { all.delete(geo); geo.removeEventListener('dispose', off) }; geo.addEventListener('dispose', off) }
    const n = R.info.programs.length
    real.call(this, cam, scene, geo, mat, obj, group)
    if (R.info.programs.length > n) for (const p of R.info.programs) if (!seen.has(p.cacheKey)) { seen.add(p.cacheKey); let top = obj; while (top.parent && top.parent !== g.scene) top = top.parent; out.push(`${g.time.toFixed(1)}s ${mat.type} '${mat.name}' on '${obj.name}' in '${top.name}' ${mat.isMeshDepthMaterial ? 'depth' : ''} by ${top.userData.__by || ''}`) }
  }
})
const step = Math.min(60, secs)
let heap = null, gc = null
for (let t = 0; t < secs; t += step) {
  await o.sleep(step * 1000)
  const r = await o.ev(async () => { const g = window.__nv.game, S = window.__soak, a = (l) => Math.round(l.reduce((x, y) => x + y, 0) / l.length); window.gc?.(); const out = { cost: window.__cost.read(), t: Math.round(g.time), fps: a(S.fps), tris: a(S.tris), maxTris: Math.max(...S.tris), calls: a(S.calls), maxCalls: Math.max(...S.calls), npcs: g.npcs.list.length, cars: g.vehicles.list.length, pr: +g.renderer.pr.toFixed(2), heap: Math.round(performance.memory.usedJSHeapSize / 1e6), geo: g.renderer.three.info.memory.geometries, tex: g.renderer.three.info.memory.textures, scene: g.scene.children.length, stars: g.player.wanted, broken: [...g.systems.broken].map(s => s.id), q: g.renderer.gpuMs?.toFixed(1) }; S.fps.length = S.tris.length = S.calls.length = 0; return out })
  const { cost, ...rest } = r
  {
    const c = gc ||= await o.ctx.newCDPSession(o.page)
    await c.send('HeapProfiler.enable'); await c.send('HeapProfiler.collectGarbage')
    const h = await c.send('Runtime.getHeapUsage')
    console.log('  arrays of', await o.ev(() => {
      const g = window.__nv.game, live = new Set(), done = new Set(), c = {}
      g.scene.traverse(o => { if (o.geometry) live.add(o.geometry) })
      for (const [q, why] of window.__geo) for (const at of [q.index, ...Object.values(q.attributes)]) { const x = at?.array || at?.data?.array; if (!x || done.has(x.buffer)) continue; done.add(x.buffer); const k = (live.has(q) ? 'live ' : 'kept ') + why.split(':')[0]; (c[k] ||= [0, 0])[0]++; c[k][1] += x.buffer.byteLength }
      const mem = (o) => o?.size ?? o?.length ?? 0, sizes = {}
      const look = (o, name, d) => { if (!o || typeof o !== 'object' || d > 2) return; for (const k of Object.keys(o)) { const v = o[k]; if (v instanceof Map || v instanceof Set || Array.isArray(v)) { if (mem(v) > 60) sizes[name + '.' + k] = mem(v) } else if (v && typeof v === 'object' && v.constructor !== Object && !v.isObject3D && !ArrayBuffer.isView(v) && v !== g && !['game', 'g', 'sys', 'world', 'S'].includes(k)) look(v, name + '.' + k, d + 1) } }
      look(g, 'game', 0)
      return JSON.stringify(Object.entries(c).sort((a, b) => b[1][1] - a[1][1]).slice(0, 9).map(([k, [n, b]]) => `${k} ${n}x ${(b / 1e6).toFixed(1)}`)) + '\n  lists ' + JSON.stringify(sizes)
    }))
    console.log(`after collection ${t + step}s: heap ${(h.usedSize / 1e6).toFixed(1)} MB, arrays ${((h.backingStorageSize || 0) / 1e6).toFixed(1)} MB`)
  }
  // HEAP=1: what was made after the first minute and is still there at the end
  if (process.env.HEAP && !heap) { heap = await o.ctx.newCDPSession(o.page); await heap.send('HeapProfiler.enable'); await heap.send('HeapProfiler.collectGarbage'); await heap.send('HeapProfiler.startSampling', { samplingInterval: 8192 }) }
  console.log(`-- ${t + step}s`, JSON.stringify(rest)); console.log(costTable(cost))
}
if (heap) {
  await heap.send('HeapProfiler.collectGarbage')
  const { profile } = await heap.send('HeapProfiler.stopSampling'), self = {}, total = {}
  const walk = (n, up) => { const c = n.callFrame, me = `${c.functionName || '(anon)'} ${c.url.split('/').slice(-2).join('/').split('?')[0]}:${c.lineNumber + 1}`, mine = n.selfSize; self[me] = (self[me] || 0) + mine; for (const u of new Set([...up, me])) total[u] = (total[u] || 0) + mine; for (const k of n.children) walk(k, [...up, me]) }
  walk(profile.head, [])
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${(v / 1e6).toFixed(2).padStart(6)} MB ${k}`).join('\n')
  console.log(`still held, by maker:\n${top(self, 25)}\nwith callers:\n${top(total, 45)}`)
}
if (cdp) {
  const { profile: P } = await cdp.send('Profiler.stop'), { slow, sync } = await o.ev(() => ({ slow: window.__slow, sync: window.__syncAt }))
  const by = new Map(P.nodes.map(n => [n.id, n])), up = new Map()
  for (const n of P.nodes) for (const c of n.children || []) up.set(c, n.id)
  const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/').split('?')[0]}:${n.callFrame.lineNumber + 1}`
  let t = P.startTime / 1000, off = null
  const times = P.timeDeltas.map((d) => (t += d / 1000))
  P.samples.forEach((id, i) => { if (off === null && by.get(id).callFrame.functionName === '__syncMark') off = times[i] - sync })
  const self = {}, total = {}, selfAll = {}, totAll = {}
  let k = 0
  P.samples.forEach((id, i) => {
    const at = times[i] - off, dt = (times[i + 1] ?? times[i]) - times[i], me = name(by.get(id))
    selfAll[me] = (selfAll[me] || 0) + dt
    { const seen = new Set(); for (let n = id; n; n = up.get(n)) { const m = name(by.get(n)); if (!seen.has(m)) { seen.add(m); totAll[m] = (totAll[m] || 0) + dt } } }
    while (k < slow.length && slow[k][0] + slow[k][1] < at) k++
    if (!slow[k] || at < slow[k][0]) return
    self[me] = (self[me] || 0) + dt
    const seen = new Set()
    for (let n = id; n; n = up.get(n)) { const m = name(by.get(n)); if (!seen.has(m)) { seen.add(m); total[m] = (total[m] || 0) + dt } }
  })
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${v.toFixed(0).padStart(6)} ms ${k}`).join('\n')
  console.log(`slow frames ${slow.length}, self:\n${top(self, 22)}\ntotal:\n${top(total, 45)}\nwhole run, self:\n${top(selfAll, 30)}\nwhole run, total:\n${top(totAll, 60)}`)
}
console.log('cars ' + await o.ev(() => { const g = window.__nv.game, p = g.player.pos, c = {}; for (const v of g.vehicles.list) { const k = [v.carId === 'police' ? 'police' : v.gang ? 'gang' : 'civil', v.wrecked ? 'wreck' : '', v.ai ? 'ai' : '', v.bay ? 'bay' : '', v.mission ? 'mission' : '', v.owner ? 'owned' : '', v.occupants.some(Boolean) ? 'manned' : 'empty', v.dmg.any ? 'dented' : '', Math.hypot(v.pos.x - p.x, v.pos.z - p.z) > 190 ? 'far' : ''].filter(Boolean).join(' '); c[k] = (c[k] || 0) + 1 } return JSON.stringify(c) }))
console.log('undisposed ' + await o.ev(() => { const g = window.__nv.game, live = new Set(), c = {}; g.scene.traverse(o => { if (o.geometry) live.add(o.geometry) }); for (const [q, why] of window.__geo || []) if (!live.has(q)) c[why] = (c[why] || 0) + 1; return JSON.stringify(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 14)) }))
console.log('geometry ' + await o.ev(() => { const g = window.__nv.game, c = {}, seen = new Set(); g.scene.traverse(o => { if (!o.geometry || seen.has(o.geometry)) return; seen.add(o.geometry); let t = o; while (t.parent && t.parent !== g.scene) t = t.parent; const k = t.userData.__by || t.name || t.type; c[k] = (c[k] || 0) + 1 }); return JSON.stringify({ alive: seen.size, ...c }) }))
console.log('late shaders:\n  ' + (await o.ev(() => window.__late)).join('\n  '))
await o.shot(`perf-soak-${process.env.TAG || 'before'}-${quality}.jpg`)
console.log(o.logs.slice(0, 12).join('\n'))
await o.browser.close()
