// A surf shop: boards standing in their racks, wetsuits and shirts, bamboo, the sunset and the counter with the wax.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
// one board: an outline with a picture on the deck, leaning a little against what is behind it
function surfboard(c, x, z, yaw, i, { h = 2.05, w = 0.27, lean = 0.14, y = 0.02 } = {}) {
  const deck = c.pm('food_boards', 0xffffff, { fit: [i / 4, 0, (i + 1) / 4, 1], gloss: 0.6 })
  const half = (t) => w * Math.sin(Math.PI * (0.06 + 0.9 * t)) ** 0.55
  c.at(x, z, yaw, () => {
    c.patch(1, 12, (s, t) => [(s - 0.5) * 2 * half(t), y + t * h, 0.035 - lean * t], w * 2, h, deck, { dens: 0.5 })
    c.patch(1, 12, (s, t) => [(0.5 - s) * 2 * half(t), y + t * h, -0.035 - lean * t], w * 2, h, m('white', 0xf0ead8, { gloss: 0.6 }), { dens: 0.3 })
    for (const d of [-1, 1]) c.patch(1, 12, (s, t) => [d * half(t), y + t * h, (s - 0.5) * 0.07 * d - lean * t], 0.07, h, m('white', 0xe0d8c0), { dens: 0.3, two: true })
  })
}
export default (v = 0) => {
  const c = new Cell('surfshop', { env: 'interior', ambient: [0.068, 0.06, 0.055] })
  c.paints = [0xffffff, 0xd0f0f0, 0xffe0c0, 0xf0e8b8]
  const H = 3.4, D = 9, W = 4.4, s = v ? -1 : 1, bam = wood(0xd8b470), dk = wood(0x6a4426), teal = m('white', 0x1f8fa0, { gloss: 0.5 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('planks', 0xc8a070), wall: m('planks', v ? 0x9ad0d0 : 0xf0c898, { paint: true }), ceil: m('planks', 0xb89060), skirt: dk, windows: [[-2.5, 2.3], [2.5, 2.3]], frame: 0x1f8fa0 })
  // boards along one wall in a rail, more at the back
  c.bar([-(W - 0.3) * s, 1.1, 1.4], [-(W - 0.3) * s, 1.1, 6.6], 0.035, bam, 8); c.box(-W * s, 0, 1.4, -(W - 0.45) * s, 0.09, 6.6, dk, { col: true })
  for (let i = 0; i < 8; i++) surfboard(c, -(W - 0.24) * s, 1.75 + i * 0.66, s * Math.PI / 2, (i + v) % 4, { h: 2.0 + (i % 3) * 0.18, lean: 0.13 })
  c.col(Math.min(-W * s, -(W - 0.4) * s), 0, 1.4, Math.max(-W * s, -(W - 0.4) * s), 2, 6.7)
  for (const [i, x] of [-3.3, -2.55, 2.55, 3.3].entries()) surfboard(c, x, D - 0.22, Math.PI, (i + 2) % 4, { h: 2.2, lean: -0.12 })
  surfboard(c, 0, D - 0.06, Math.PI, 1, { h: 1.9, lean: 0, y: 0.95 })
  for (const x of [-2.93, 2.93]) c.col(x - 0.65, 0, D - 0.42, x + 0.65, 2.3, D)   // the camera stays out of the boards
  // wetsuits and shirts
  F.rack(c, (W - 0.55) * s, 2.8, Math.PI / 2, { w: 1.9, pal: [0x141418, 0x1a2a4a, 0x141418, 0xd83858] }); c.item('f_clothes', 0.9 * s, 3.2, Math.PI / 2); c.item('f_clothes', 0.9 * s, 5.2, Math.PI / 2)
  c.item('f_jars', (W - 0.25) * s, 5.0, -s * Math.PI / 2); c.item('f_shoes', (W - 0.3) * s, 7.3, -s * Math.PI / 2, { s: 0.85 })
  // a shaping board on trestles
  c.at(-1.5 * s, 4.2, 0, () => { for (const z of [-0.5, 0.5]) { c.box(-0.35, 0.72, z - 0.04, 0.35, 0.8, z + 0.04, dk); for (const a of [-0.3, 0.3]) c.bar([a, 0, z], [a * 0.6, 0.72, z], 0.025, dk, 5) } c.patch(1, 10, (q, t) => { const hw = 0.27 * Math.sin(Math.PI * (0.06 + 0.9 * t)) ** 0.55; return [(q - 0.5) * 2 * hw, 0.84, 0.95 - t * 1.9] }, 0.54, 1.9, c.pm('food_boards', 0xffffff, { fit: [0.75, 0, 1, 1], gloss: 0.6 }), { dens: 0.6 }); c.col(-0.35, 0, -0.95, 0.35, 0.86, 0.95) })
  // the counter: bamboo front, a thatch edge, wax and coconuts
  F.counter(c, -1.3 * s, 7.2, 1.2 * s, 7.2, { h: 1.05, d: 0.65, top: wood(0x8a5a34), front: bam })
  for (let i = 0; i < 16; i++) c.bar([(-1.25 + i * 0.16) * s, 0.1, 6.86], [(-1.25 + i * 0.16) * s, 1.0, 6.86], 0.045, bam, 6)
  for (let i = 0; i < 3; i++) G.ball(c, (-0.9 + i * 0.2) * s, 1.05, 7.15, 0.085, 0x7a5a2a, { seg: 7 }); for (let i = 0; i < 6; i++) c.cb((0.1 + (i % 3) * 0.13) * s, 1.05 + (i > 2 ? 0.035 : 0), 7.2, 0.1, 0.035, 0.07, m('white', [0xf4e8a0, 0xf4a0b8, 0xa0e0d8][i % 3]))
  G.service(c, { x: -0.3 * s, z: 7.2, shop: 'surf', clerk: 'clerk', look: 'gym', tillAt: [0.8 * s, 1.05, 7.25], route: [[-0.3 * s, 7.95], [1.0 * s, 7.95]] })
  F.table(c, 2.4 * s, 6.3, 0, { w: 0.8, d: 0.8, h: 0.5, top: bam }); c.tableLamp(2.4 * s, 0.5, 6.3, { base: 0x2a8a6a, shade: 0xf8d890 })
  F.plant(c, (W - 0.5) * s, 0.6, { h: 1.9, pot: 0xc87850 }); F.plant(c, -(W - 0.5) * s, 7.8, { h: 1.7, pot: 0x3a8a9a }); F.plant(c, (W - 0.5) * s, 8.5, { h: 1.6, pot: 0xc87850, kind: 'leaves' })
  c.picture(W * s, 2.3, 2.8, -s * Math.PI / 2, 1.5, 1.0, 'sunset'); G.board(c, 'food_surfshop', W * s, 2.35, 6.0, -s * Math.PI / 2, 2.6, 'board', { e: 0.45 })
  G.board(c, 'food_surfshop', 0, 3.02, D, Math.PI, 2.4, 'sign', { e: 0.7 }); G.board(c, 'food_surfshop', -W * s, 2.75, 3.6, s * Math.PI / 2, 2.8, 'strip')
  for (const x of [-1.8, 1.8]) for (const z of [2.6, 5.6]) c.pendant(x, z, H, 0.6, { shade: 0xf0a050, power: 4, color: 0xffd8a0 })
  G.lights(c, [-2.2, 2.2], [4.2, 7.6], H, { power: 3, color: 0xfff0dc, w: 0.6, d: 0.6 })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 })
  for (const [x, z, y] of [[-3.3, 2.6, -1.57], [-3.3, 5.0, -1.57], [2.0, 3.2, 1.57], [-0.3, 5.0, 1.57], [3.0, 5.4, 1.57], [0.2, 2.0, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
