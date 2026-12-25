// The city from a height and over the water, to judge what the fog cut leaves out. roofs.mjs <tag>
import { open } from './lib.mjs'
const o = await open({ hour: 15 })
await o.sleep(9000)
await o.ev(() => { const g = window.__nv.game, c = g.camera, r = g.renderer.render; g.renderer.render = function (...x) { const e = window.EYE; if (e) { c.position.set(e[0], e[1], e[2]); c.lookAt(e[3], e[4], e[5]); c.updateMatrixWorld(true) } return r.apply(this, x) } })
let i = 0
for (const e of [[676, 45, 1000, 560, 10, 700], [780, 9, 1000, 600, 14, 800], [676, 110, 1000, 400, 0, 800]]) { await o.ev((e) => { window.EYE = e }, e); await o.sleep(2500); await o.shot(`roof-${process.argv[2]}-${++i}.jpg`) }
await o.browser.close()
