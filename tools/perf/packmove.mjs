// Triangles (mean / 95% / most, draws) of every single picture with ten parked cars close by: standing, looking about, walking. packmove.mjs [seed] [quality]; DAY as in owners.mjs
import { open, countOwners, table } from './lib.mjs'
import { readFileSync } from 'node:fs'
const seed = +(process.argv[2] || 7), day = process.env.DAY, PI = Math.PI
const o = await open({ quality: process.argv[3] || 'medium', seed, extra: day ? `&day=${day}` : '' })
const src = readFileSync(new URL('./parked.mjs', import.meta.url), 'utf8'), pack = '(' + src.slice(src.indexOf('(k) => {'), src.indexOf('\n}\nconst PACK') + 2).replaceAll('PI2', 'Math.PI / 2') + ')'
await o.sleep(8000)
await o.ev(() => { const g = window.__nv.game, R = g.renderer, f = R.render, i = R.three.info.render; window.__s = []; R.render = function (...a) { f.apply(this, a); window.__s.push([i.triangles, i.calls]) } })
let worst = 0
for (const [name, x, z, yaw] of [['north', 676, 1000, PI], ['south', 676, 1000, 0], ['west', 690, 1010, -PI / 2], ['west road', 676, 1000, -PI / 2], ['washington', 560, 760, PI], ['havana', -230, 70, 0.6]]) {
  await o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw); g.cam.yaw = yaw - Math.PI; g.cam.pitch = 0.08 }, [x, z, yaw])
  await o.sleep(/north|south|west/.test(name) ? 2500 : 8000)
  await o.ev(`${pack}(${seed % 2})`); await o.sleep(700)
  const out = []
  for (const how of ['standing', 'looking', 'walking']) {
    if (how === 'looking') await o.ev(() => { const g = window.__nv.game, y = g.cam.yaw, t0 = performance.now(); window.__t = setInterval(() => { g.cam.yaw = y + 0.5 * Math.sin((performance.now() - t0) / 500) }, 4) })
    if (how === 'walking') await o.page.keyboard.down('KeyW')
    await o.ev(() => { window.__s.length = 0 }); await o.sleep(how === 'looking' ? 3000 : 1800)
    const r = await o.ev(() => { clearInterval(window.__t); const s = window.__s, t = s.map(x => x[0]).sort((a, b) => a - b); return { n: s.length, med: Math.round(t.reduce((a, b) => a + b, 0) / t.length), p95: t[t.length * 0.95 | 0], max: t.at(-1), calls: Math.max(...s.map(x => x[1])) } })
    await o.page.keyboard.up('KeyW')
    worst = Math.max(worst, r.med); out.push(`${how} ${r.med} / ${r.p95} / ${r.max} (${r.calls})`)
  }
  if (process.env.WHO === name) { await o.ev(() => 0); console.log(table(await o.ev(countOwners, 10), 2500)) }
  console.log(`seed ${seed} day ${day || 1} ${name.padEnd(10)} ${out.join('   ')}`)
  await o.ev(() => { const g = window.__nv.game; for (const v of window.__pack) g.vehicles.remove(v) })
}
console.log('worst mean', worst)
await o.browser.close()
