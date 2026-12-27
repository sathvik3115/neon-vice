// Fruit and vegetables: sloped stands full of produce, crates on the floor, a hanging bunch and a scale at the till.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('greengrocer', { env: 'interior', ambient: [0.07, 0.075, 0.06] })
  c.paints = [0xffffff, 0xfff0d0, 0xe0f0ff, 0xffe4d8]
  const H = 3.3, D = 8.4, W = v ? 4.4 : 4, wall = m('planks', 0xc8d0a0, { paint: true }), crate = wood(0xb08a58)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: c.pm('srf_concrete', 0xffffff, { size: 2.4 }), wall, ceil: m('planks', 0xe8d8b8), windows: [[-2.3, 2.2], [2.3, 2.2]], frame: 0x3a6a3a, skirt: m('wood', 0x3a5a2a) })
  const bin = (x, z, col, fill, r = 0.075) => { c.at(x, z, 0, () => { c.cb(0, 0, 0, 0.62, 0.34, 0.46, m('panel', 0xa8824e), { col: true }); G.pile(c, 0, 0.31, 0, 0.58, 0.42, r, fill, 1) }) }
  if (!v) {
    for (const [i, z] of [2.4, 4.6, 6.6].entries()) { c.item(['f_prod_a', 'f_prod_b', 'f_prod_c'][i], -W + 0.95, z, Math.PI / 2); c.item(['f_prod_c', 'f_prod_d', 'f_prod_a'][i], W - 0.95, z, -Math.PI / 2) }
    bin(-0.6, 3.6, 0, [0xe8801a, 0xf09a20]); bin(0.1, 3.6, 0, [0xc8281e, 0xd84a2a]); bin(0.8, 3.6, 0, [0x8ac030, 0x6aa030])
    c.at(0.1, 4.25, 0, () => { c.cb(0, 0, 0, 2.0, 0.7, 0.55, m('panel', 0x8a6a3a), { col: true }); for (let i = 0; i < 3; i++) G.ball(c, -0.65 + i * 0.65, 0.7, 0, 0.2, 0x3a7a3a, { seg: 9, sq: 0.72 }) })
    F.counter(c, 0.9, 6.9, 2.3, 6.9, { h: 1.0, d: 0.65, top: wood(0x9a7040), front: crate }); G.service(c, { x: 1.4, z: 6.9, shop: 'greens', tillAt: [1.95, 1.0, 6.95], route: [[1.4, 7.65], [-2.0, 7.4], [1.4, 7.65]] })
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) bin(-2.4 + i * 0.7, D - 0.28 - k * 0.0, 0, [[0xe8c030, 0xd8b020], [0x8a3a6a, 0x6a2a5a], [0xc86a20, 0xe08a30], [0x4a8a30, 0x6aaa40]][(i + k) % 4])
  } else {
    // stands stand back to back in the middle, more along the walls
    for (const [x, yaw, list] of [[-1.05, -Math.PI / 2, ['f_prod_a', 'f_prod_c']], [1.05, Math.PI / 2, ['f_prod_b', 'f_prod_d']]]) list.forEach((n, i) => c.item(n, x * 0.72, 2.9 + i * 1.5, yaw))
    for (const [i, z] of [2.2, 3.6, 5.0].entries()) { bin(-W + 0.35, z, 0, [[0xe8801a, 0xf09a20], [0xc8281e, 0xa82018], [0x8ac030, 0xa8c838]][i]); bin(W - 0.35, z, 0, [[0xe8c030, 0xf0d040], [0x8a3a6a, 0x9a4a7a], [0xd86a3a, 0xe8884a]][i]) }
    F.counter(c, -3.2, 6.4, -1.4, 6.4, { h: 1.0, d: 0.65, top: wood(0x9a7040), front: crate }); G.service(c, { x: -2.6, z: 6.4, shop: 'greens', tillAt: [-1.85, 1.0, 6.45], route: [[-2.6, 7.15], [1.6, 7.3]] })
    for (let i = 0; i < 5; i++) bin(-1.0 + i * 0.75, D - 0.28, 0, [[0x3a7a2a, 0x5a9a3a], [0xc8281e, 0xe85030], [0xe8c030, 0xc8a020], [0xe8801a, 0xd86a10], [0x6a2a5a, 0x8a3a6a]][i])
    F.table(c, 3.0, 6.3, 0, { w: 1.3, d: 0.8, h: 0.75 }); for (let i = 0; i < 3; i++) G.ball(c, 2.6 + i * 0.4, 0.75, 6.3, 0.17, 0x3a7a3a, { seg: 9, sq: 0.72 })
  }
  // bananas on hooks, a scale, crates waiting
  for (const x of [-0.9, 0, 0.9]) { c.bar([x, H - 0.55, 1.5], [x, H, 1.5], 0.005, G.st, 4); for (let i = 0; i < 6; i++) G.capsule(c, x + Math.sin(i * 1.05) * 0.07, H - 0.75 + (i % 2) * 0.05, 1.5 + Math.cos(i * 1.05) * 0.07, 0.19, 0.022, 0xf0cc30, { yaw: i * 1.05 }) }
  for (const [x, z, s] of [[-W + 0.45, D - 0.5, 0.6], [W - 0.45, D - 0.55, 0.65], [W - 0.45, D - 1.25, 0.5]]) F.crate(c, x, z, x, s)
  G.board(c, 'food_greengrocer', -W, 2.45, 4.4, Math.PI / 2, 2.8, 'board'); G.board(c, 'food_greengrocer', 0, 2.55, D, Math.PI, 2.6); G.board(c, 'food_greengrocer', W, 2.4, 4.4, -Math.PI / 2, 2.6, 'strip')
  G.lights(c, [-2, 2], [2.2, 4.6, 6.8], H, { power: 4.8, color: 0xfff4dc })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); for (const [x, z, y] of v ? [[-2.4, 2.6, -1.57], [2.4, 3.6, 1.57], [-2.4, 4.6, -1.57], [0.0, 5.6, 0]] : [[-2.0, 2.6, -1.57], [2.0, 3.0, 1.57], [-2.0, 5.2, -1.57], [2.0, 5.4, 1.57], [0.1, 2.8, 0]]) c.spot('browse', x, z, y)
  return c
}
