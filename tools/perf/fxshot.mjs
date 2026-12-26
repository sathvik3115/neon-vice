// Pictures of one spot with settings of the pipeline changed in between. fxshot.mjs <tag> [quality] [hour] [weather]; JS=<code run with g and R before each picture, split by ;;>
import { open } from './lib.mjs'
const [tag = 'x', quality = 'medium', hour = '16.5', weather = 'clear'] = process.argv.slice(2)
const o = await open({ quality, hour: +hour, pos: process.env.POS || '676,1000', extra: `&weather=${weather}` + (process.env.X || '') })
await o.ev(() => { const R = window.__nv.game.renderer; R._adapt = () => {}; R.pr = 1; R.resize() })
await o.sleep(+(process.env.WAIT || 7000))
if (process.env.YAW) await o.ev((y) => { window.__nv.game.cam.yaw = y }, +process.env.YAW)
let i = 0
for (const js of (process.env.JS || '').split(';;')) {
  const r = await o.ev((c) => { const g = window.__nv.game, R = g.renderer; return JSON.stringify(new Function('g', 'R', c)(g, R)) }, js)
  if (r) console.log(r)
  await o.sleep(+(process.env.GAP || 2500))
  await o.shot(`fx-${tag}-${i++}.jpg`)
}
console.log(JSON.stringify(await o.ev(() => { const g = window.__nv.game, R = g.renderer; return { fps: +R.fps.toFixed(1), gpu: R.gpuMs, pr: R.pr, i: { ...R.three.info.render }, broken: [...g.systems.broken].map((s) => s.id), fx: R.effects ? Object.fromEntries([...R.effects.list.values()].map((e) => [e.name, e.on])) : 0 } })))
console.log(o.logs.slice(0, 12).join('\n'))
await o.browser.close()
