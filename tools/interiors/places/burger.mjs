// A burger bar: the counter with the menu over it, the grill and fryer behind, red booths and a jukebox.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('burger', { env: 'interior', ambient: [0.065, 0.055, 0.05] })
  c.paints = [0xffffff, 0xffe8d0, 0xd8f4f0, 0xffdce4]
  const H = 3.3, D = 9.4, W = 4.8, s = v ? -1 : 1, red = m('white', 0xc8283a, { gloss: 0.6 }), sm = m('metal', 0xd0d4d8, { gloss: 0.9 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('checker', v ? 0xf0f0f0 : 0xf4d8d0, { size: 1.6 }), wall: m('plaster', 0xf6ecd8, { paint: true }), skirt: red, windows: [[-2.7, 2.6], [2.7, 2.6]], wy: 0.8, wh: 1.7 })
  for (const x of [-W, W - 0.02]) c.box(x, 0.14, 0, x + 0.02, 1.1, 6.2, { X: m('tile', 0xc8323e), x: m('tile', 0xc8323e) })
  c.box(-W, 2.55, D - 0.02, W, 2.62, D, { z: red })
  for (const z of v ? [2.2, 4.6] : [2.0, 4.4]) for (const sd of v ? [-1] : [-1, 1]) {
    const x = sd * (W - 0.9)
    c.item('f_booth', x, z, 0); for (const [dz, yaw] of [[-0.72, 0], [0.72, Math.PI]]) c.seat(x, z + dz, yaw, 'bench', { exit: [x - sd * 1.25, z + dz] })
    G.pizza(c, x - 0.15, 0.8, z, 0.07, 0); c.cyl(x + 0.18, 0.8, z + 0.12, 0.035, 0.13, red)
  }
  if (v) { for (const z of [2.2, 4.6]) G.table(c, 2.9, z, { a: Math.PI / 2, seat: 0xc8283a, frame: 0x8a8a90 }) }
  // counter in three lengths, chrome edge, the burger display at one end
  F.counter(c, -2.8, 6.6, 1.5, 6.6, { h: 1.05, d: 0.75, top: sm, front: m('tile', 0xc8323e) }); c.item('f_burgercounter', 2.2 * 1, 6.6, 0)
  c.box(-2.8, 0.12, 6.2, 1.5, 0.18, 6.22, sm)
  for (let i = 0; i < 3; i++) { const x = -2.4 + i * 1.3; F.till(c, x, 1.05, 6.6, 0) }
  G.service(c, { x: 0.2 * s, z: 6.6, shop: 'burger', clerk: 'waitress', route: [[0.2 * s, 7.35], [-2.2, 7.35], [1.2, 7.35]] })
  // the kitchen: grill, fryer, hood, shelves of buns
  c.item('f_grill', -2.3 * s, D - 0.75, Math.PI / 2); c.item('f_grill', -0.8 * s, D - 0.75, Math.PI / 2)
  c.box(-3.3 * s - 0.9 * s, 2.0, D - 1.2, -0.0 * s, 2.45, D, { side: sm, bot: m('vent', 0xa8acb0), Z: sm, top: sm })
  for (const x of [1.0, 1.55]) c.at(x * s, D - 0.45, Math.PI, () => { c.box(-0.25, 0, -0.35, 0.25, 0.92, 0.35, sm, { col: true }); c.box(-0.19, 0.92, -0.25, 0.19, 0.935, 0.2, m('white', 0x8a5a18, { gloss: 1 })); c.bar([-0.1, 1.05, -0.1], [-0.1, 1.05, 0.45], 0.012, m('metal', 0x2a2a2e)) })
  F.shelf(c, 3.4 * s, D - 0.18, Math.PI, { w: 1.6, h: 2.3, tile: 'boxes', tint: 0xe8c890, mat: sm })
  c.npc('cook', -1.5 * s, D - 1.55, 0, { does: 'work', route: [[-2.2 * s, D - 1.55], [-0.8 * s, D - 1.55], [1.3 * s, D - 1.2]] })
  G.board(c, 'food_burger', -0.9, 2.86, 7.0, Math.PI, 2.4, 'board', { e: 0.9 }); c.bar([-1.9, H, 7.03], [-1.9, 3.0, 7.03], 0.01, sm); c.bar([0.1, H, 7.03], [0.1, 3.0, 7.03], 0.01, sm)
  G.board(c, 'food_burger', 0.9, 2.5, D, Math.PI, 2.2); G.board(c, 'food_burger', -W, 2.4, v ? 3.4 : 3.2, Math.PI / 2, 2.4); G.board(c, 'food_burger', W, 2.4, 3.2, -Math.PI / 2, 2.4, 'strip')
  F.jukebox(c, W - 0.4, 6.0, -Math.PI / 2); c.use('jukebox', W - 1.3, 6.0, Math.PI / 2)
  F.vending(c, -W + 0.45, 6.2, Math.PI / 2)
  c.neon([[-2.8, 0.16, 6.18], [1.5, 0.16, 6.18]], 0x40e8d8, { out: [0, -0.2, -1], power: 0.7 })
  G.lights(c, [-2.4, 2.4], [1.9, 4.6], H, { power: 4.2, color: 0xfff0dc }); G.lights(c, [-1.8, 1.8], [8.2], H, { power: 5 })
  c.npc('patron', 0, 0, 0, { does: 'eat', n: 6 }); c.npc('patron', 0.2 * s, 5.5, 0, { does: 'queue', n: 1 })
  for (const [x, z] of [[0, 2.0], [-1.5, 4.0], [1.4, 4.4]]) c.spot('walk', x, z)
  return c
}
