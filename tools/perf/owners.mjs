// Who draws what. owners.mjs [quality] [hour,hour] [tag]: the same places and views every time.
import { open, countOwners, table } from './lib.mjs'
const quality = process.argv[2] || 'medium', hours = (process.argv[3] || '16.5').split(',').map(Number), tag = process.argv[4] || 'before'
const SPOTS = [['ocean drive north', 676, 1000, Math.PI], ['ocean drive south', 676, 1000, 0], ['ocean drive west', 690, 1010, -Math.PI / 2], ['washington', 560, 760, Math.PI], ['havana', -230, 70, 0.6]]
if (process.env.SPOTS) SPOTS.splice(0, 99, ...JSON.parse(process.env.SPOTS))
// DAY=3 carnival, DAY=24 holiday; X=<query> anything more
const o = await open({ quality, seed: +(process.env.SEED || 7), hour: hours[0], extra: (process.env.DAY ? `&day=${process.env.DAY}` : '') + (process.env.X || '') })
await o.sleep(9000)
const sums = []
for (const h of hours) {
  await o.ev((h) => { window.__nv.game.sky.hour = h }, h)
  for (const [name, x, z, yaw] of SPOTS) {
    await o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw); g.cam.yaw = yaw - Math.PI; g.cam.pitch = 0.08 }, [x, z, yaw])
    await o.sleep(name.startsWith('ocean') ? 3500 : 9000)
    const r = await o.ev(countOwners, 10)
    sums.push([h, name, r.calls, r.tris, r.npcs, r.cars])
    if (process.env.FULL !== '0') console.log(`== ${h}h ${name}: ${table(r, +process.env.MIN || 1500)}`)
    await o.shot(`perf-${tag}${process.env.DAY ? '-day' + process.env.DAY : ''}-${quality}-${h}-${name.replaceAll(' ', '_')}.jpg`)
  }
}
console.log(sums.map(s => s.join(' | ')).join('\n'))
console.log(o.logs.slice(0, 10).join('\n'))
await o.browser.close()
