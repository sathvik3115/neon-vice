// Where the wave 5 things stand: building sites, open road works, stands, decorations and boards
import { open } from './lib.mjs'
const o = await open({ extra: process.env.DAY ? `&day=${process.env.DAY}` : '' })
await o.sleep(6000)
console.log(JSON.stringify(await o.ev(() => { const g = window.__nv.game, r = (v) => Math.round(v)
  return { day: g.seasons.day, active: [...g.seasons.active || []], broken: [...g.systems.broken].map(s => s.id),
    sites: [...(g.roadworks.sites.list?.values?.() || g.roadworks.sites.list || [])].map(s => [s.id ?? s.def?.id, r(s.x ?? s.def?.x), r(s.z ?? s.def?.z)]),
    works: [...g.roadworks.works.list.values()].map(w => [w.kind, r(w.x), r(w.z)]),
    stands: (g.vendors.shared || []).map(s => [s.kind, r(s.x), r(s.z)]).slice(0, 40),
    scene: g.scene.children.reduce((c, x) => { const k = x.userData.__by || x.type; c[k] = (c[k] || 0) + 1; return c }, {}) } }), null, 0))
await o.browser.close()
