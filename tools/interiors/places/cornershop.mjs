// The corner store: one packed aisle, shelves to the ceiling, the cold cabinets at the back and everything by the till.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('cornershop', { env: 'interior', ambient: [0.07, 0.07, 0.07] })
  c.paints = [0xffffff, 0xfff0d8, 0xe4f0e8, 0xe8e4ff]
  const H = 3.1, D = 8.2, W = 3.9, s = v ? -1 : 1, mat = m('metal', 0xd8d4c8, { gloss: 0.3 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('tile', v ? 0xd8d0c0 : 0xc8d8d0), wall: m('plaster', 0xf4ecd8, { paint: true }), windows: [[-2.3, 2.0], [2.3, 2.0]], door: 1.5 })
  // the aisle: two units back to back, goods on both faces
  c.item(v ? 'f_aisle_b' : 'f_aisle', -0.55 * s + 0.53, 4.3, 0); c.item(v ? 'f_aisle' : 'f_aisle_b', -0.55 * s - 0.53, 4.3, Math.PI)
  // stocked end caps: the aisle's bare ends would face the door and the fridges as blank walls
  for (const [z, yaw, tile] of [[2.11, Math.PI, 'bottles'], [6.49, 0, 'cans']]) F.shelf(c, -0.55 * s, z, yaw, { w: 2.16, h: 2.34, d: 0.28, tile, mat })
  // shelves along the far wall from the till, the fridges at the back
  for (const [i, z] of [1.9, 3.5, 5.1, 6.7].entries()) F.shelf(c, -(W - 0.19) * s, z, s * Math.PI / 2, { w: 1.55, h: 2.2, tile: ['cans', 'boxes', 'bottles', 'boxes'][(i + v) % 4], mat })
  F.cooler(c, -1.5 * s, D - 0.4, Math.PI, { n: 4 }); F.cooler(c, 2.4 * s, D - 0.4, Math.PI, { n: 2, tint: 0xd8e8ff, open: false })
  // counter by the door with the cigarette wall behind it
  F.counter(c, 2.3 * s, 2.0, 2.3 * s, 4.2, { h: 1.0, d: 0.65, top: m('wood', 0x9a7040), front: m('panel', 0x3a5a8a) }); F.till(c, 2.3 * s, 1.0, 3.6, -s * Math.PI / 2)
  c.anchor('counter', 1.5 * s, 3.2, s * Math.PI / 2); c.anchor('till', 1.5 * s, 3.7, s * Math.PI / 2); c.use('shop', 1.5 * s, 3.3, s * Math.PI / 2, { shop: 'corner' })
  c.npc('clerk', 3.1 * s, 3.2, -s * Math.PI / 2, { does: 'serve', route: [[3.1 * s, 3.2], [3.1 * s, 2.4]] })
  F.shelf(c, (W - 0.19) * s, 3.1, -s * Math.PI / 2, { w: 1.8, h: 2.2, tile: 'boxes', tint: 0xf0c8b8, mat }); G.board(c, 'food_cornershop', (W - 0.001) * s, 2.66, 3.1, -s * Math.PI / 2, 2.2)
  for (let i = 0; i < 6; i++) G.packets(c, 2.3 * s, 1.0 + 0, 2.15 + i * 0.001, 0, 0.001, [0xffffff])
  for (let i = 0; i < 5; i++) G.cylCan(c, 2.3 * s, 1.0, 2.2 + i * 0.17, [0xd04040, 0x3060a0, 0xe0b040][i % 3], 0.055, 0.12)
  F.shelf(c, (W - 0.19) * s, 5.3, -s * Math.PI / 2, { w: 1.9, h: 1.9, tile: 'mags', mat })
  F.vending(c, (W - 0.45) * s, 6.9, -s * Math.PI / 2)
  for (const [x, z, k] of [[2.9, 6.0, 0.55], [3.0, 7.0, 0.001]]) if (k > 0.1) F.crate(c, x * s * 0.6, z + 0.1, 0.2, k)
  G.board(c, 'food_cornershop', -(W - 0.001) * s, 2.66, 4.3, s * Math.PI / 2, 2.6, 'strip'); G.board(c, 'food_cornershop', 0.5 * s, 2.55, D, Math.PI, 2.0, 'board', { e: 0.4 })
  G.lights(c, [-1.9, 1.9], [2.0, 4.4, 6.6], H, { color: 0xf0f6ff, power: 3.8, w: 0.3, d: 1.6 })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); for (const [x, z, y] of [[-2.4, 3.0, -1.57], [-2.4, 5.4, -1.57], [0.8, 4.4, -1.57], [0.6, 6.4, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
