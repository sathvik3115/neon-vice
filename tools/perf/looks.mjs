// Pictures to compare by eye: looks.mjs [quality] [tag]. Dented cars, a room, night with rain, a long street.
import { open } from './lib.mjs'
const q = process.argv[2] || 'medium', tag = process.argv[3] || 'new'
const o = await open({ quality: q, hour: 15 })
await o.sleep(6000)
const shot = (n) => o.shot(`look-${tag}-${q}-${n}.jpg`)
// dents: two cars side by side, hit hard at the front and in the door
await o.ev(async () => {
  const g = window.__nv.game, p = g.player.pos, V = p.constructor
  window.__cars = ['sedan', 'police'].map((id, i) => { const ids = Object.keys(window.__ids || {}); let v; try { v = g.vehicles.spawn(id, p.x - 2.5 + i * 5, p.y, p.z - 9, 0.5) } catch { v = g.vehicles.spawn('police', p.x - 2.5 + i * 5, p.y, p.z - 9, 0.5) } v.settled = true; return v })
  await new Promise(r => setTimeout(r, 1200))
  for (const v of window.__cars) for (let k = 0; k < 4; k++) {
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw)
    v._crumple(new V(v.pos.x + s * v.halfLen + c * (k - 1.5) * 0.4, v.pos.y + 0.6, v.pos.z + c * v.halfLen - s * (k - 1.5) * 0.4), 9)
    v._crumple(new V(v.pos.x + c * 0.9, v.pos.y + 0.6, v.pos.z - s * 0.9), 6)
  }
  g.cam.update = () => {}; g.camera.position.set(p.x + 1, p.y + 1.9, p.z - 3.5); g.camera.lookAt(p.x, p.y + 0.6, p.z - 9); g.player.vis.root.visible = false
})
await o.sleep(2500); await shot('dents')
await o.ev(() => { delete window.__nv.game.cam.update; for (const v of window.__cars) v.dmg.repair() })
await o.sleep(1500)
await o.ev(() => { const g = window.__nv.game, p = g.player.pos; g.cam.update = () => {}; g.camera.position.set(p.x + 1, p.y + 1.9, p.z - 3.5); g.camera.lookAt(p.x, p.y + 0.6, p.z - 9) })
await o.sleep(600); await shot('repaired')
await o.ev(() => { delete window.__nv.game.cam.update })
// far people along the promenade
await o.ev(() => { const g = window.__nv.game; g.cam.yaw = 0; g.cam.pitch = 0.05 }); await o.sleep(3000); await shot('street')
console.log('room', await o.ev(async () => { const I = window.__nv.game.interiors, l = I?.list || [], e = l.find(x => /club|hotel|bank|shop/.test(x.kind || x.id)) || l[0]; if (!e) return 'none'; await I.enter(e.id, { fade: 0 }); return e.id }))
await o.sleep(3000); await shot('room')
console.log(JSON.stringify(await o.ev(() => { const i = window.__nv.game.renderer.three.info.render; return i })))
await o.ev(async () => { await window.__nv.game.interiors.exit() })
await o.ev(() => { const g = window.__nv.game; g.sky.hour = 22; g.weather.set('rain', { seconds: 1 }); g.local.teleport(676, 7, 1000, 0) }); await o.sleep(6000); await shot('night')
console.log(o.logs.slice(0, 10).join('\n'))
await o.browser.close()
