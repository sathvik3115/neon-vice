// What each system of wave 5 costs where it is busiest: draws and script. wave5.mjs [quality]; DAY and X as in owners.mjs
import { open, countOwners, watchCost } from './lib.mjs'
const quality = process.argv[2] || 'medium', day = +(process.env.DAY || 1)
const N = Math.PI
const SPOTS = { 1: [['tower site', -25, -1048, N], ['road works', 584, 600, N], ['shop site', 273, 676, N], ['fruit stand', 696, 935, N]], 3: [['carnival', 0, 0, 0]], 24: [['holiday', 0, 0, 0]] }[day] || [['party', 0, 0, 0]]
const o = await open({ quality, extra: `&day=${day}` + (process.env.X || '') })
await o.sleep(8000)
const S = [['roadworks', /roadworks|works-|people crew|cars works/], ['seasons', /seasons|season-|people troupe/], ['adverts', /adverts|advert-/], ['vendors', /cart_|people vendor/], ['residents', /people resident/], ['weatherEvents', /weatherEvents|palm|flood/]]
await o.ev(watchCost)
for (let [name, x, z, yaw] of SPOTS) {
  if (!x) [x, z, yaw] = { 3: [700, 948, N], 24: [702, 985, N], 21: [706, 954, N], 7: [695, 916, N] }[day] || [676, 1000, N]
  await o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.debug.god = true; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw); g.cam.yaw = yaw - Math.PI; g.cam.pitch = 0.1 }, [x, z, yaw])
  await o.sleep(14000)
  await o.ev(() => window.__cost.read())
  await o.sleep(8000)
  const c = await o.ev(() => window.__cost.read()), r = await o.ev(countOwners, 12)
  console.log(`== ${name} (${x | 0}, ${z | 0}): ${r.calls} calls ${r.tris} tris, ${r.npcs} npcs, ${r.cars} cars, script ${c.script.mean} ms`)
  for (const [id, re] of S) {
    let n = 0, t = 0; const what = []
    for (const [k, e] of Object.entries(r.sum)) if (re.test(k)) { n += e.calls + e.sc; t += e.tris + e.st; what.push(k.replace(/^.*[:/]/, '')) }
    const p = c.parts.find(q => q[0] === 's:' + id)?.[1]
    console.log(`   ${id.padEnd(14)} ${String(n).padStart(3)} calls ${String(t).padStart(6)} tris  script ${p ? p.mean.toFixed(3) + ' p99 ' + p.p99 + ' max ' + p.max : '-'}  ${what.join(', ')}`)
  }
  const th = Object.entries(r.sum).filter(([k]) => k.includes(':things')).reduce((a, [, e]) => a + e.calls + e.sc, 0)
  if (th) console.log(`   shared draws of loose things: ${th}`)
  await o.shot(`w5-${process.env.TAG || 'x'}-${quality}-${day}-${name.replaceAll(' ', '_')}.jpg`)
}
console.log('broken', await o.ev(() => [...window.__nv.game.systems.broken].map(s => s.id)), o.logs.slice(0, 6).join('\n'))
await o.browser.close()
