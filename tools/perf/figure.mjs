// The same people as real bodies and as far figures, close up. figure.mjs [quality]
import { open } from './lib.mjs'
const o = await open({ quality: process.argv[2] || 'medium', hour: 14 })
await o.sleep(6000)
await o.ev(() => {
  const g = window.__nv.game, p = g.player.pos, l = window.__l = []
  g.pedDensity = 0
  ;['tourist', 'office', 'beachgoer', 'cop', 'gang_a', 'shopper'].forEach((k, i) => { const n = g.npcs.spawn('ped', p.x - 3 + i * 1.2, p.y, p.z - 4.5, { lookKind: k, seed: 5 + i }); n.scene = true; n.yaw = 0; l.push(n) })
  g.npcs.update = function () { for (const a of l) { a.yaw = 0; a.vis.root.position.copy(a.pos); a.vis.root.rotation.set(0, 0, 0); a.vis.setLOD(window.__lod); a.vis.root.visible = true; if (window.__lod < 2) a.vis.update(0.016) } }
})
for (const lod of [0, 2]) {
  await o.ev((l) => { const g = window.__nv.game; window.__lod = l; const p = g.player.pos; g.cam.update = () => {}; g.camera.position.set(p.x, p.y + 1.7, p.z - 0.2); g.camera.fov = 60; g.camera.updateProjectionMatrix(); g.camera.lookAt(p.x, p.y + 0.9, p.z - 4.5); g.player.vis.root.visible = false }, lod)
  await o.sleep(1200)
  await o.shot(`perf-figure-${lod}.jpg`)
}
console.log(o.logs.join('\n'))
await o.browser.close()
