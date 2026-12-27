// A florist: the counter between racks of blooms, buckets everywhere, a cold cabinet and pots along the window.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const BLOOMS = [0xe82848, 0xf8a0c0, 0xf8d838, 0x9860d8, 0xf8f8f0, 0xf87828, 0xe050a0]
export default (v = 0) => {
  const c = new Cell('florist', { env: 'interior', ambient: [0.065, 0.068, 0.058] })
  c.paints = [0xffffff, 0xf8d8e0, 0xe0f0d8, 0xf8ecc8]
  const H = 3.2, D = 8, W = 4, s = v ? -1 : 1, dk = wood(0x5a3a22)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: c.pm('srf_brick', v ? 0xd8c0b0 : 0xffffff, { size: 2.2 }), wall: m('plaster', 0xe8f0d8, { paint: true }), ceil: m('planks', 0xf0e4c8), skirt: dk, windows: [[-2.3, 2.2], [2.3, 2.2]], wy: 0.6, wh: 1.9, frame: 0x2a5a3a })
  // the counter, and behind it three steps full of buckets
  F.counter(c, -1.5 * s, 5.7, 1.7 * s, 5.7, { h: 1.0, d: 0.65, top: wood(0xc89a68), front: m('panel', 0x3a6a48) }); F.till(c, 0.9 * s, 1.0, 5.75, 0)
  for (const [k, y, z] of [[0, 0.4, 6.75], [1, 0.75, 7.05]]) { c.box(-0.2, y - 0.04, z - 0.16, 2.3, y, z + 0.16, dk, { bot: true }); for (let i = 0; i < 6; i++) G.bucket(c, (0.0 + i * 0.42), y, z, BLOOMS[(i * 2 + k * 3 + v) % 7], { col: k ? 0x3a7a8a : 0x8a98a0 }) }
  for (let i = 0; i < 5; i++) G.bucket(c, -1.2 * s + i * 0.6 * s, 0, 5.15, BLOOMS[(i + 4 + v) % 7], { col: 0xd8a860 })
  G.bucket(c, -1.1 * s, 1.0, 5.65, BLOOMS[v], { col: 0xf4f0e8 }); G.pot(c, 1.5 * s, 1.0, 5.65, 0x3a8a9a, 0x3a9a4a, 0.08)
  G.service(c, { x: -0.4 * s, z: 5.7, shop: 'florist', clerk: 'waitress', route: [[-0.4 * s, 6.4], [-2.6 * s, 6.4], [-1.2 * s, 6.8]], anchor: 1.15 })
  // tiers of buckets down both walls
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 1.5 + i * 0.62; if (sd === s && i > 3) continue
      G.bucket(c, sd * (W - 0.24), 0.45, z, BLOOMS[(i + (sd > 0 ? 3 : 0) + v) % 7]); G.bucket(c, sd * (W - 0.58), 0.0, z + 0.3, BLOOMS[(i * 3 + 1 + v) % 7], { col: i % 2 ? 0x3a7a8a : 0x8a98a0 })
    }
    c.box(sd * (W - 0.42), 0, 1.2, sd * (W - 0.06), 0.45, sd === s ? 3.7 : 5.0, dk, { col: true }); c.col(Math.min(sd * W, sd * (W - 0.75)), 0, 1.2, Math.max(sd * W, sd * (W - 0.75)), 0.9, sd === s ? 3.7 : 5.0)
  }
  // a round stand of potted plants in the middle
  c.cyl(-1.0 * s, 0, 2.9, 0.55, 0.45, dk, { top: true }); c.col(-1.0 * s - 0.55, 0, 2.35, -1.0 * s + 0.55, 0.9, 3.45)
  for (let i = 0; i < 6; i++) { const a = i * 1.047; G.pot(c, -1.0 * s + Math.sin(a) * 0.38, 0.45, 2.9 + Math.cos(a) * 0.38, i % 2 ? 0xc87850 : 0x3a8a9a, i % 3 === 1 ? 0x5aaa4a : 0x2a7a3a, 0.09) }
  G.bucket(c, -1.0 * s, 0.45, 2.9, BLOOMS[(v + 2) % 7], { col: 0xd8a860 })
  // the cold cabinet with roses, hanging baskets, tall plants
  F.cooler(c, -2.9 * s, D - 0.4, Math.PI, { n: 2, tint: 0xd8ffe8 }); for (let i = 0; i < 4; i++) G.bucket(c, (-1.6 + i * 0.42) * s, 0, D - 0.3, BLOOMS[(i * 2 + v) % 7], { col: 0x2a2a30 })
  for (const [x, z] of [[-2.2, 1.0], [2.2, 1.0], [-1.4, 6.9], [1.6, 4.0]]) { c.bar([x, H - 0.55, z], [x, H, z], 0.004, m('metal', 0x3a3a3a), 3); G.pot(c, x, H - 0.8, z, 0x8a5a2a, 0x3a9a3a, 0.11); for (let i = 0; i < 5; i++) G.ball(c, x + Math.sin(i * 1.26) * 0.13, H - 0.66 + (i % 2) * 0.04, z + Math.cos(i * 1.26) * 0.13, 0.035, BLOOMS[(i + (x * 3 | 0) + 20) % 7], { seg: 5 }) }
  F.plant(c, (W - 0.45) * s, 7.4, { h: 2.1, pot: 0xc87850 }); F.plant(c, (W - 0.45) * s, 6.4, { h: 1.6, pot: 0x3a8a9a, kind: 'leaves' }); F.plant(c, -(W - 0.45) * s, 0.55, { h: 1.3, pot: 0xffffff })
  F.table(c, 2.5 * s, 5.0, 0, { w: 1.0, d: 0.7, h: 0.9, top: wood(0xc89a68) }); c.cb(2.3 * s, 0.9, 5.0, 0.4, 0.01, 0.55, m('fabric', 0xf4e8d0)); for (let i = 0; i < 4; i++) { c.bar([(2.55 + i * 0.05) * s, 0.91, 4.75], [(2.6 + i * 0.07) * s, 0.93, 5.2], 0.006, m('white', 0x3a7a3a), 3); G.ball(c, (2.6 + i * 0.07) * s, 0.91, 5.24, 0.035, BLOOMS[i], { seg: 5 }) }
  G.board(c, 'food_florist', -0.3 * s, 2.55, D, Math.PI, 2.2, 'sign', { e: 0.5 }); G.board(c, 'food_florist', -W * s, 2.4, 3.0, s * Math.PI / 2, 2.4, 'board', { e: 0.25 }); G.board(c, 'food_florist', W * s, 2.4, 2.8, -s * Math.PI / 2, 2.4, 'strip', { e: 0.4 })
  G.lights(c, [-1.8, 1.8], [2.2, 4.6, 6.8], H, { power: 3.8, color: 0xfff4e0 })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 2 }); for (const [x, z, y] of [[-2.6, 2.4, -1.57], [2.6, 2.6, 1.57], [-2.6, 4.6, -1.57], [0.3, 2.0, 0], [-0.4, 4.0, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
