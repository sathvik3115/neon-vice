// A liquor store: walls of bottles, the beer coolers, wine crates and the clerk behind a counter with a grille.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('liquor', { env: 'interior', ambient: [0.05, 0.045, 0.05] })
  c.paints = [0xffffff, 0xf8e0c8, 0xd8e4f4, 0xe8d8ec]
  const H = 3.1, D = 8.4, W = 4, s = v ? -1 : 1, dk = wood(0x4a2a18)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('planks', 0x8a6440), wall: m('panel', 0xb88a60, { paint: true }), windows: [[-2.3, 1.9], [2.3, 1.9]], door: 1.4, blinds: 0.35, frame: 0x3a2a1c })
  for (const [i, z] of [1.6, 2.85, 4.1, 5.35].entries()) c.item(i % 2 ? 'f_bottles' : 'f_bottles_b', -(W - 0.2) * s, z, s * Math.PI / 2)
  F.cooler(c, -1.4 * s, D - 0.4, Math.PI, { n: 4 })
  for (const [i, x] of [1.3, 2.55].entries()) c.item(i ? 'f_bottles' : 'f_bottles_b', x * s, D - 0.2, Math.PI)
  // a low island of crates and wine in the middle
  c.at(-0.7 * s, 3.4, 0, () => {
    c.cb(0, 0, 0, 0.9, 0.45, 1.6, m('panel', 0xa87a48), { col: true }); c.cb(0, 0.45, 0, 0.62, 0.35, 1.2, m('panel', 0x8a6a42))
    for (const [y, xs, zs] of [[0.8, [-0.18, 0, 0.18], [-0.45, -0.15, 0.15, 0.45]], [0.45, [-0.38, 0.38], [-0.65, -0.35, 0.35, 0.65]]]) for (const x of xs) for (const z of zs) c.lathe(x, y, z, [[0.04, 0], [0.042, 0.19], [0.016, 0.24], [0.015, 0.31]], m('white', [0x2a4a28, 0x4a1a20, 0x6a4a18][(Math.abs(Math.round((x + z) * 10))) % 3], { gloss: 0.9 }), { seg: 7, dens: 0.25 })
  })
  for (const [x, z] of [[-1.9, 6.4], [-0.9, 6.7]]) { F.crate(c, x * s, z, x, 0.55); for (let i = 0; i < 4; i++) G.cylCan(c, x * s - 0.15 + (i % 2) * 0.3, 0.44, z - 0.12 + (i > 1 ? 0.24 : 0), 0x3a7a3a, 0.06, 0.14) }
  // counter with the grille, rum behind it
  F.counter(c, 2.1 * s, 2.2, 2.1 * s, 5.0, { h: 1.05, d: 0.6, top: m('wood', 0x8a5a34, { gloss: 0.6 }), front: m('panel', 0x3a2a20) }); F.till(c, 2.1 * s, 1.05, 4.4, -s * Math.PI / 2)
  F.bars(c, 2.1 * s, 4.0, 2.1 * s, 2.2, 2.35, { gap: 0.14, mat: m('metal', 0x8a8a70, { gloss: 0.7 }) })
  c.anchor('counter', 1.35 * s, 3.8, s * Math.PI / 2); c.anchor('till', 1.35 * s, 4.4, s * Math.PI / 2); c.use('shop', 1.35 * s, 4.45, s * Math.PI / 2, { shop: 'liquor' })
  c.npc('clerk', 2.9 * s, 4.4, -s * Math.PI / 2, { does: 'serve', route: [[2.9 * s, 4.4], [2.9 * s, 2.8]] })
  for (const z of [2.2, 3.4]) c.item('f_bottles', (W - 0.2) * s, z, -s * Math.PI / 2)
  F.shelf(c, (W - 0.18) * s, 6.2, -s * Math.PI / 2, { w: 2.0, h: 2.0, tile: 'bottles', mat: dk })
  G.board(c, 'food_liquor', (W - 0.001) * s, 2.55, 4.3, -s * Math.PI / 2, 2.0, 'board'); G.board(c, 'food_liquor', -(W - 0.001) * s, 2.5, 3.5, s * Math.PI / 2, 2.6); G.board(c, 'food_liquor', 0.5 * s, 2.55, D, Math.PI, 2.0, 'strip')
  c.neonSign(-(W - 0.001) * s, 2.45, 6.6, s * Math.PI / 2, 2.0, 'neon2', 2, 0xff5aa0, { power: 3 })
  G.lights(c, [-1.8, 1.8], [2.2, 4.4, 6.6], H, { color: 0xffe8cc, power: 3.6 })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 2 }); for (const [x, z, y] of [[-2.7, 2.2, -1.57], [-2.7, 4.6, -1.57], [0.2, 3.4, -1.57], [-1.2, 7.1, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
