// Who makes garbage: a sampling profile of everything allocated, per function, calm and in a firefight with explosions.
// usage: alloc.mjs [seconds]; TAG names the scenario lines
import { open } from './lib.mjs'
const S = +(process.argv[2] || 12), top = +(process.env.TOP || 26)
const o = await open({ pos: '676,1000', hour: 15, extra: '&nocheck=1' })
const c = await o.ctx.newCDPSession(o.page)
await c.send('HeapProfiler.enable')
await o.sleep(9000)
async function measure(name) {
  await o.ev(() => { window.gc(); const g = window.__nv.game; window.F = 0; if (!window.W) { window.W = 1; const f = g._frame; g._frame = function () { window.F++; f.call(this) } } })
  await c.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
  const t0 = Date.now(); await o.sleep(S * 1000)
  const { profile } = await c.send('HeapProfiler.stopSampling'), s = (Date.now() - t0) / 1000, frames = await o.ev(() => window.F)
  const by = new Map(), files = new Map(); let all = 0
  const walk = (n, inside) => {
    const f = n.callFrame, file = (f.url.match(/\/src\/([^?]+)/) || f.url.match(/deps\/([^?]+)/) || [])[1] || 'browser'
    const where = file === 'browser' ? inside : file === inside ? inside : file
    all += n.selfSize
    if (n.selfSize) { const k = `${f.functionName || '(anon)'} ${file}:${f.lineNumber + 1}`; by.set(k, (by.get(k) || 0) + n.selfSize); files.set(where, (files.get(where) || 0) + n.selfSize) }
    for (const x of n.children) walk(x, where)
  }
  walk(profile.head, 'browser')
  const kb = (n) => (n / 1024 / frames).toFixed(2).padStart(7)
  console.log(`\n== ${name}: ${(all / 1048576 / s).toFixed(2)} MB/s, ${(all / 1024 / frames).toFixed(1)} KB a frame, ${frames} frames`)
  console.log('files KB/frame: ' + [...files].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, n]) => `${k} ${kb(n).trim()}`).join(', '))
  console.log([...by].sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, n]) => kb(n) + '  ' + k).join('\n'))
  const own = /game\/(FX|Pickups|Game|NPCs)|vehicles\/(Debris|Holes|Damage)|Vehicles\.js|combat|props\/(debris|damage|kinds|look)|World\.js|WeaponModels|Collision|Ropes|ropes|Slots|Instances|Water/
  console.log('  spawn and hit code: ' + [...by].filter(([k]) => own.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 34).map(([k, n]) => `${k} ${kb(n).trim()}`).join(', '))
}
await measure('calm')
// a machine gun held on a wall and a car, a gang shooting back, a blast every two seconds, money and pickups falling
await o.ev(() => { const g = window.__nv.game, a = g.player, V = a.pos.constructor; g.debug.god = true; g.debug.fight = true
  const inv = g.local.inv; inv.give('smg'); inv.select('smg'); const spare = () => { const m = inv.ammo['smg']; if (m) m.spare = m.reserve = 900 }; setInterval(spare, 1000)
  const e = []; for (let i = 0; i < 6; i++) e.push(g.npcs.spawn('enemy', a.pos.x + 14 + i * 1.5, a.pos.y, a.pos.z + 12 - i * 3, { hp: 4000, weapon: 'smg', seed: i }))
  const car = g.vehicles.spawn('regent', a.pos.x + 9, a.pos.y + 0.2, a.pos.z, 1); car.hp = 1e6; const from = new V(), to = new V()
  let n = 0; window.FIGHT = setInterval(() => { n++; const w = inv.def
    g.input.down.add('fire'); g.input.fire = true
    from.copy(a.pos); from.y += 1.5; to.set(car.pos.x + Math.sin(n) * 1.2, car.pos.y + 0.8, car.pos.z + Math.cos(n * 1.7)); g.fx.tracer(from, to); g.fx.muzzle(from); g.fx.impact(to, new V(0, 1, 0), n % 3); g.fx.blood(to, new V(1, 0, 0))
    if (n % 20 === 0) { to.set(a.pos.x - 12, a.pos.y, a.pos.z + 8); g.props?.explode ? g.props.explode({ x: to.x, y: to.y + 0.2, z: to.z }, 1, null) : g.fx.explosion(to) }
    if (n % 8 === 0) { const p = g.pickups.add('cash', to.x + 20, a.pos.y, to.z + (n % 5), { value: 5 }); if (p) setTimeout(() => g.pickups.remove?.(p), 1500) }
  }, 100) })
await o.sleep(2500)
console.log('fight', JSON.stringify(await o.ev(() => { const g = window.__nv.game; return { w: g.local.inv.def?.id, npcs: g.npcs.list.length, pick: g.pickups.list?.length } })))
await measure('firefight')
await o.ev(() => clearInterval(window.FIGHT))
console.log('broken', await o.ev(() => [...window.__nv.game.systems.broken].map(s => s.id).join())); console.log(o.logs.slice(0, 6).join('\n'))
await o.browser.close()
