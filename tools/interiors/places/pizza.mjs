// A pizzeria: red booths, checked cloths, the wood oven at work behind the counter.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('pizza', { env: 'interior', ambient: [0.055, 0.045, 0.035] })
  c.paints = [0xffffff, 0xffe8c8, 0xe0ecd8, 0xf8d8d0]
  const H = 3.2, D = 9.4, W = 4.8, s = v ? -1 : 1, dk = wood(0x5a3420)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('checker', v ? 0xe0c0a0 : 0xf0e0d0, { size: 1.6 }), wall: m('plaster', 0xf0d8a0, { paint: true }), ceil: m('plaster', 0xf8f0e0), skirt: dk, windows: [[-2.6, 2.4], [2.6, 2.4]], frame: 0x7a2a20 })
  for (const x of [-W, W - 0.02]) c.box(x, 0.13, 0, x + 0.02, 1.15, 6.0, { X: c.pm('srf_brick', 0xffffff, { size: 1.2 }), x: c.pm('srf_brick', 0xffffff, { size: 1.2 }) })
  // booths down one side: two benches and a table between
  for (const z of v ? [2.0, 4.4] : [1.9, 4.2]) {
    const x = -(W - 0.9) * s
    c.item('f_booth', x, z, 0); for (const [dz, yaw] of [[-0.72, 0], [0.72, Math.PI]]) c.seat(x, z + dz, yaw, 'bench', { exit: [x + 1.25 * s, z + dz] })
    G.pizza(c, x, 0.8, z, 0.2, z | 0); c.pendant(x, z, H, 1.35, { shade: 0x9a2a20, power: 3.4, color: 0xffc070 })
  }
  // tables with checked cloths
  G.table(c, 1.4 * s, 2.0, { cloth: 0xff6a50, a: Math.PI / 2 }); G.table(c, 1.6 * s, 4.4, { cloth: 0xff6a50, a: Math.PI / 2 }); G.table(c, 3.6 * s, 3.2, { cloth: 0xff6a50 })
  for (const [x, z] of [[1.4, 2.0], [1.6, 4.4], [3.6, 3.2]]) { G.pizza(c, x * s, 0.8, z, 0.17, (x * 3) | 0); c.cyl(x * s + 0.22, 0.8, z + 0.16, 0.03, 0.14, m('white', 0x8a1a10, { gloss: 0.8 })) }
  // counter with the slices, the oven and the dough table behind it
  F.counter(c, -2.4, 6.4, 2.4, 6.4, { h: 1.05, d: 0.7, top: m('marble', 0xffffff), front: c.pm('srf_brick', 0xffffff, { size: 1.2 }) })
  for (let i = 0; i < 4; i++) { G.pizza(c, -1.9 + i * 0.55, 1.05, 6.4, 0.22, i * 2); }
  G.service(c, { x: 0.8 * s, z: 6.4, shop: 'pizza', tillAt: [1.7 * s, 1.05, 6.45], route: [[0.8 * s, 7.15], [-1.4 * s, 7.15]] })
  G.oven(c, -1.6 * s, D - 0.7, Math.PI, { w: 1.9 })
  F.table(c, 1.3 * s, D - 0.55, 0, { w: 1.7, d: 0.8, h: 0.9, top: m('marble', 0xf4f0e8), leg: G.st }); G.pizza(c, 0.9 * s, 0.9, D - 0.55, 0.22, 1); c.cyl(1.7 * s, 0.9, D - 0.5, 0.14, 0.14, m('white', 0xf4ead4)); F.shelf(c, 3.6 * s, D - 0.18, Math.PI, { w: 1.6, h: 2.2, tile: 'cans', mat: dk })
  c.npc('cook', -0.5 * s, 8.2, 0, { does: 'work', route: [[-1.6 * s, 7.6], [1.3 * s, 8.3], [-0.4 * s, 8.0]] })
  c.npc('waitress', 3.6 * s, 6.0, Math.PI, { does: 'work', route: [[0, 3.2], [3.2 * s, 5.4], [-2.4 * s, 3.1], [0.2 * s, 5.4]] })
  G.board(c, 'food_pizza', 0.3 * s, 2.45, D, Math.PI, 2.6, 'board'); G.board(c, 'food_pizza', -W * s, 2.45, 3.1, s * Math.PI / 2, 2.6); G.board(c, 'food_pizza', W * s, 2.4, 5.0, -s * Math.PI / 2, 2.2, 'strip')
  c.picture(W * s, 1.9, 1.7, -s * Math.PI / 2, 1.2, 0.8, 'sunset')
  F.jukebox(c, (W - 0.4) * s, 5.6, -s * Math.PI / 2); c.use('jukebox', (W - 1.3) * s, 5.6, s * Math.PI / 2)
  F.plant(c, (W - 0.45) * s, 0.6, { h: 1.5 }); for (const x of [-2.2, 2.2]) c.down(x, 7.6, H, { power: 4.5 })
  for (const z of [2.2, 5.0]) c.pendant(1.0 * s, z, H, 0.95, { shade: 0x2f6f4a, power: 4, color: 0xffd090 })
  G.lights(c, [-2.4, 2.4], [1.6, 4.6], H, { color: 0xffd8a8, power: 2.6, w: 0.5, d: 0.5 })
  c.npc('patron', 0, 0, 0, { does: 'eat', n: 6 }); c.npc('patron', 0.8 * s, 5.4, 0, { does: 'queue' })
  for (const [x, z] of [[0, 1.8], [0.2, 4.6], [2.8, 5.4]]) c.spot('walk', x * s, z)
  return c
}
