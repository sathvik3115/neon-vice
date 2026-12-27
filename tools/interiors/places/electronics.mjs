// An electronics shop: a wall of screens all showing the same channel, home computers to try, speakers and the counter.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const gadget = (c, x, y, z, k) => {
  const col = [0x2a2a30, 0xc8c8cc, 0xc83848, 0x3060a8][k % 4]
  c.cb(x, y, z, 0.3, 0.14 + (k % 2) * 0.05, 0.14, { side: m('metal', col, { gloss: 0.7 }), top: m('metal', col) })
  for (const d of [-0.08, 0.08]) c.disc(x + d, y + 0.07, z + 0.001, 0.001, m('white', 0x222222), { seg: 4, dens: 0.2 })
  c.bar([x - 0.12, y + 0.14, z], [x + 0.02, y + 0.36, z], 0.004, G.st, 4)
}
export default (v = 0) => {
  const c = new Cell('electronics', { env: 'interior', ambient: [0.045, 0.045, 0.06] })
  c.paints = [0xffffff, 0xd8e0ff, 0xf0d8f0, 0xd8f0f0]
  const H = 3.3, D = 9, W = 4.6, s = v ? -1 : 1, mt = m('metal', 0x3a3a48, { gloss: 0.5 }), wt = m('white', 0xf0f0f4, { gloss: 0.5 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('carpet', v ? 0x4a4a6a : 0x5a3a5a), wall: m('plaster', 0xb8b8d0, { paint: true }), ceil: m('ceiltile', 0xd0d0d8), windows: [[-2.6, 2.4], [2.6, 2.4]], frame: 0x2a2a34 })
  // a wall of sets on three shelves
  for (const y of [0.55, 1.2, 1.85]) { c.box(-3.3, y - 0.04, D - 0.55, 0.9, y, D, mt, { bot: true }); for (let i = 0; i < 5; i++) F.tv(c, -2.9 + i * 0.85, y, D - 0.3, Math.PI, { w: 0.6, use: false }) }
  c.col(-3.3, 0, D - 0.55, 0.9, 2.4, D); c.use('tv', -1.2, D - 1.3, 0)
  // hi-fi corner
  F.speaker(c, 1.5, D - 0.4, Math.PI, { w: 0.55, h: 1.3 }); F.speaker(c, 3.1, D - 0.4, Math.PI, { w: 0.55, h: 1.3 })
  F.table(c, 2.3, D - 0.4, 0, { w: 0.9, d: 0.5, h: 0.6, top: mt, leg: G.st }); c.cb(2.3, 0.6, D - 0.4, 0.62, 0.16, 0.38, { side: m('metal', 0xc8c8cc), top: m('metal', 0x2a2a30), Z: m('keyboard', 0xc8c8d0, { fit: [0, 0.3, 1, 0.8] }) }); c.disc(2.15, 0.765, D - 0.4, 0.14, m('white', 0x101014, { gloss: 0.9 }))
  // two display tables of small things, and a desk of home computers
  for (const [j, x] of [-1.7, 0.6].entries()) { F.table(c, x * s, 3.4, 0, { w: 1.5, d: 0.85, h: 0.85, top: wt, leg: G.st }); for (let i = 0; i < 4; i++) gadget(c, x * s - 0.52 + i * 0.35, 0.85, 3.4, i + j * 2); c.box(x * s - 0.75, 0.86, 2.96, x * s + 0.75, 0.93, 2.98, glow(j ? 0xff5aa0 : 0x50d8ff, 1.2)) }
  for (const [i, z] of [2.0, 3.7, 5.4].entries()) { F.table(c, (W - 0.55) * s, z, Math.PI / 2, { w: 1.4, d: 0.75, h: 0.75, top: wt, leg: mt }); F.computer(c, (W - 0.55) * s, 0.75, z, -s * Math.PI / 2); if (i < 2) F.steelChair(c, (W - 1.35) * s, z, s * Math.PI / 2, { seat: 0x3a3a48, sit: false }) }
  c.use('terminal', (W - 1.4) * s, 5.4, s * Math.PI / 2, { sys: 'office' })
  // shelves of boxed goods, the counter
  for (const z of [2.0, 3.6]) F.shelf(c, -(W - 0.19) * s, z, s * Math.PI / 2, { w: 1.5, h: 2.0, tile: 'boxes', tint: 0xc8d0ff, mat: mt })
  c.item('f_rack', -(W - 0.45) * s, 6.0, s * Math.PI / 2, { s: 0.8 })
  F.counter(c, 1.7 * s, 6.4, 3.4 * s, 6.4, { h: 1.05, d: 0.65, top: m('marble', 0xe8e8f0), front: m('panel', 0x3a3a5a) })
  G.service(c, { x: 2.2 * s, z: 6.4, shop: 'hifi', clerk: 'clerk', tillAt: [3.0 * s, 1.05, 6.45], route: [[2.2 * s, 7.15], [3.2 * s, 7.15]] })
  c.neon([[1.7 * s, 0.14, 6.06], [3.4 * s, 0.14, 6.06]], 0x50d8ff, { out: [0, -0.2, -1], power: 0.6 })
  c.use('service', -1.9 * s, 2.55, 0, { id: 'boombox', price: 0, emote: 'dance', sound: 'radio', time: 3 })
  G.board(c, 'food_electronics', -W * s, 2.55, 2.8, s * Math.PI / 2, 2.4, 'board', { e: 0.8 }); G.board(c, 'food_electronics', -1.2, 2.75, D, Math.PI, 2.4, 'sign', { e: 0.9 }); G.board(c, 'food_electronics', W * s, 2.4, 3.7, -s * Math.PI / 2, 2.8, 'strip')
  c.neon([[-W + 0.03, 2.9, 0.4], [-W + 0.03, 2.9, D - 0.1]], 0xff4a9a, { out: [1, 0, 0], power: 0.35 }); c.neon([[W - 0.03, 2.9, 0.4], [W - 0.03, 2.9, D - 0.1]], 0x40d0ff, { out: [-1, 0, 0], power: 0.35 })
  G.lights(c, [-2.3, 2.3], [2.0, 4.6, 7.0], H, { power: 3.4, color: 0xe8ecff })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); c.npc('clerk', -0.4 * s, 5.0, Math.PI, { does: 'work', route: [[-0.4, 5.0], [2.6 * s, 2.8], [-2.8 * s, 4.6]] })
  for (const [x, z, y] of [[-1.7, 2.6, 0], [0.6, 4.4, 3.14], [3.0, 2.0, 1.57], [-3.4, 3.6, -1.57], [-1.0, 7.2, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
