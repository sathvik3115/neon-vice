// A neighbourhood bakery: pastry cases, bread racks on the wall, a wood oven at the back and two small tables.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('bakery', { env: 'interior', ambient: [0.07, 0.062, 0.05] })
  c.paints = [0xffffff, 0xffe8d0, 0xe8f4e0, 0xffe0e4, 0xe4ecff]
  const wall = m('plaster', 0xf6dca8, { paint: true }), W = v ? 4.2 : 4.6, D = v ? 9.8 : 9, H = 3.2, dk = wood(0x5a3420)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('tile', v ? 0xd8a070 : 0xe8c8a0), wall, skirt: dk, windows: [[-W / 2 - 0.3, 2.1], [W / 2 + 0.3, 2.1]], frame: 0x7a4a2a })
  if (!v) {
    // counter across: two pastry cases with a marble run between them
    c.item('f_donuts', -2.6, 5.4, Math.PI); c.item('f_donuts_b', -1.35, 5.4, Math.PI); F.counter(c, -0.7, 5.4, 1.7, 5.4, { h: 1.0, d: 0.7, top: m('marble', 0xffffff), front: c.pm('srf_brick', 0xffffff, { size: 1.2 }) }); c.item('f_case', 2.35, 5.4, Math.PI)
    for (let i = 0; i < 4; i++) G.pizza(c, -0.45 + i * 0.5, 1.0, 5.45, 0.16, 2 + i)
    G.service(c, { x: 0.9, z: 5.4, shop: 'bakery', tillAt: [1.45, 1.0, 5.45] })
    c.item('f_breadrack', -2.55, D - 0.28, 0); c.item('f_breadrack', 1.45, D - 0.28, 0)
    for (let i = 0; i < 8; i++) G.capsule(c, -4.2 + i * 0.42, 1.68, D - 0.28, 0.34, 0.065, 0xb87838)
    G.oven(c, W - 0.95, 7.2, -Math.PI / 2, { w: 1.5 })
    F.table(c, -3.2, 7.3, 0, { w: 1.5, d: 0.75, h: 0.9, top: wood(0xc89a68) }); for (let i = 0; i < 4; i++) G.capsule(c, -3.75 + i * 0.36, 0.9, 7.35, 0.26, 0.055, 0xe8c890, { yaw: 1.57 }); c.cyl(-2.7, 0.9, 7.15, 0.09, 0.2, m('white', 0xf4f0e4))
    c.npc('cook', -3.2, 8.0, Math.PI, { does: 'work', route: [[-3.2, 8.0], [2.4, 7.2], [-1.0, 7.6]] })
    G.table(c, -3.3, 1.9, { a: Math.PI / 2 }); G.table(c, 3.3, 1.9, { a: Math.PI / 2 })
    G.board(c, 'food_bakery', -0.55, 2.5, D, Math.PI, 2.2, 'board'); G.board(c, 'food_bakery', -W, 2.45, 4.6, Math.PI / 2, 2.6); G.board(c, 'food_bakery', W, 2.3, 3.6, -Math.PI / 2, 1.8, 'strip')
    for (const y of [1.3, 1.75]) { G.ledge(c, W - 0.2, y, 4.0, -Math.PI / 2, 2.0, 0.34, dk); for (let i = 0; i < 7; i++) G.ball(c, W - 0.2, y, 3.2 + i * 0.27, 0.1, 0xc8843c, { sq: 0.6 }) }
    c.npc('patron', 0.2, 3.6, 0, { does: 'queue' }); c.npc('patron', 0, 0, 0, { does: 'eat', n: 2 })
  } else {
    // counter down the left side, racks on the right wall, the oven in the middle of the back
    F.counter(c, -1.9, 7.4, -1.9, 4.6, { h: 1.0, d: 0.7, top: m('marble', 0xffffff), front: m('panel', 0x3f8f80) }); c.item('f_donuts', -1.9, 3.95, Math.PI / 2); c.item('f_donuts_b', -1.9, 2.7, Math.PI / 2)
    for (let i = 0; i < 3; i++) G.pizza(c, -1.9, 1.0, 5.0 + i * 0.55, 0.17, 4 + i)
    F.till(c, -1.9, 1.0, 6.9, Math.PI / 2); c.anchor('counter', -1.0, 6.2, -Math.PI / 2); c.anchor('till', -1.0, 6.8, -Math.PI / 2); c.use('shop', -1.0, 6.4, -Math.PI / 2, { shop: 'bakery' })
    c.npc('clerk', -2.9, 6.2, Math.PI / 2, { does: 'serve', route: [[-2.9, 6.2], [-2.9, 4.6]] })
    c.item('f_breadrack', W - 0.28, 4.8, -Math.PI / 2); G.oven(c, 0.4, D - 0.7, Math.PI, { w: 1.8 })
    F.table(c, 2.6, 8.3, 0, { w: 1.4, d: 0.75, h: 0.9, top: wood(0xc89a68) }); for (let i = 0; i < 4; i++) G.capsule(c, 2.1 + i * 0.34, 0.9, 8.3, 0.26, 0.055, 0xe8c890, { yaw: 1.57 })
    c.npc('cook', 2.6, 9.0, Math.PI, { does: 'work', route: [[2.6, 9.0], [-1.0, 8.6]] })
    G.table(c, 2.6, 1.9, { a: Math.PI / 2 }); F.stool(c, 3.75, 6.9, -Math.PI / 2, { seat: 0x8a4a2a }); F.stool(c, 3.75, 7.7, -Math.PI / 2, { seat: 0x8a4a2a }); c.box(W - 0.35, 1.02, 6.5, W, 1.07, 8.1, dk, { bot: true })
    G.board(c, 'food_bakery', -W, 2.45, 5.8, Math.PI / 2, 2.8, 'board'); G.board(c, 'food_bakery', -1.9, 2.5, D, Math.PI, 2.4); G.board(c, 'food_bakery', W, 2.3, 2.6, -Math.PI / 2, 2.0, 'strip')
    c.npc('patron', -0.9, 5.2, -Math.PI / 2, { does: 'queue' }); c.npc('patron', 0, 0, 0, { does: 'eat', n: 2 }); c.npc('patron', 1.0, 3.0, 0, { does: 'browse' })
  }
  F.plant(c, W - 0.45, 0.6, { h: 1.3, pot: 0xc87850 })
  G.lights(c, [-2.2, 2.2], [2.2, 5.4, D - 1.4], H, { color: 0xffe6c0, power: 4.6 })
  for (const [x, z] of [[1.2, 2.4], [-0.4, 4.2], [1.6, 4.0]]) c.spot('browse', x, z, 0)
  return c
}
