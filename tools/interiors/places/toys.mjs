// A toy shop: bright shelves, the sweet-striped display, plush animals, a train set going nowhere and a ride by the door.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const plush = (c, x, y, z, col, r = 0.14) => { G.ball(c, x, y, z, r, col, { seg: 7 }); G.ball(c, x, y + r * 1.75, z, r * 0.7, col, { seg: 7 }); for (const d of [-1, 1]) G.ball(c, x + d * r * 0.55, y + r * 2.85, z, r * 0.24, col, { seg: 5 }); for (const d of [-1, 1]) G.ball(c, x + d * r * 0.24, y + r * 2.45, z + r * 0.62, r * 0.08, 0x141414, { seg: 4 }) }
const balloon = (c, x, y, z, col) => { c.bar([x, y - 0.9, z], [x, y, z], 0.003, m('white', 0xeeeeee), 3); G.ball(c, x, y, z, 0.16, col, { seg: 8, sq: 1.15 }) }
export default (v = 0) => {
  const c = new Cell('toys', { env: 'interior', ambient: [0.065, 0.06, 0.065] })
  c.paints = [0xffffff, 0xd8f0ff, 0xfff0c8, 0xe8ffd8]
  const H = 3.4, D = 9, W = 4.6, s = v ? -1 : 1, red = m('white', 0xe03c50, { gloss: 0.6 }), yl = m('white', 0xf8c830, { gloss: 0.6 }), bl = m('white', 0x3a78d0, { gloss: 0.6 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('checker', v ? 0xc8e8f8 : 0xffe8b0, { size: 1.8 }), wall: m('plaster', 0xfcd8e0, { paint: true }), ceil: m('plaster', 0xfffaf0), skirt: bl, windows: [[-2.6, 2.4], [2.6, 2.4]], frame: 0xf04060 })
  for (const x of [-1, 1]) { c.box(x * W - (x > 0 ? 0.02 : 0), 2.5, 0, x * W + (x < 0 ? 0.02 : 0), 2.64, D, { X: yl, x: yl }) }
  for (const [i, z] of [1.8, 3.4, 5.0].entries()) F.shelf(c, -(W - 0.19) * s, z, s * Math.PI / 2, { w: 1.55, h: 2.2, tile: 'boxes', tint: [0xffd0d0, 0xd0e8ff, 0xfff0b0][(i + v) % 3], mat: [red, bl, yl][i] })
  c.item('f_candy', v ? 1.4 : -1.4, D - 2.1, Math.PI / 2, { s: 0.75 })
  // plush on stepped boxes
  c.at((W - 0.55) * s, 2.8, -s * Math.PI / 2, () => { c.box(-1.2, 0, -0.45, 1.2, 0.35, 0.45, red, { col: true }); c.box(-1.2, 0.35, -0.45, 1.2, 0.75, 0.0, yl); for (let i = 0; i < 5; i++) { plush(c, -0.95 + i * 0.47, 0.35, 0.22, [0xc89058, 0xf0a0b8, 0x80b8e8, 0xa8d870, 0xe8e0d0][i]); plush(c, -0.9 + i * 0.45, 0.75, -0.24, [0x9a6a48, 0xf8d860, 0xc0a0e8, 0xf08860, 0x60c0b8][i], 0.12) } })
  // a train set on a low table
  c.at((v ? 1.2 : -1.2), 3.6, 0, () => {
    c.box(-0.9, 0.52, -0.6, 0.9, 0.58, 0.6, m('white', 0x3a8a4a), { bot: true }); for (const [a, b] of [[-0.8, -0.5], [0.8, -0.5], [-0.8, 0.5], [0.8, 0.5]]) c.cb(a, 0, b, 0.07, 0.52, 0.07, wood(0x8a5a34)); c.col(-0.9, 0, -0.6, 0.9, 0.62, 0.6)
    for (const r of [0.04, -0.04]) { const ring = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * 6.2832; ring.push([Math.cos(a) * (0.65 + r), 0.59, Math.sin(a) * (0.4 + r)]) } for (let i = 0; i < 16; i++) c.bar(ring[i], ring[i + 1], 0.007, G.st, 3) }
    for (let i = 0; i < 3; i++) { const a = 1.2 + i * 0.42; c.at(Math.cos(a) * 0.65, Math.sin(a) * 0.4, -a, () => { c.cb(0, 0.61, 0, 0.09, 0.09, 0.19, i ? m('white', [0x3060c0, 0xe0b030][i - 1]) : red); if (!i) c.cyl(0, 0.7, 0.05, 0.025, 0.08, m('white', 0x222228)) }) }
    for (const [a, b] of [[-0.2, 0.05], [0.25, -0.08]]) { c.lathe(a, 0.58, b, [[0.09, 0], [0.002, 0.2]], m('white', 0x2a6a32), { seg: 7 }) }
  })
  c.item('shp_toyride', (W - 0.85) * s, 0.9 + 0.3, -s * Math.PI / 2, { s: 0.85 }); c.use('service', (W - 2.0) * s, 1.2, s * Math.PI / 2, { id: 'ride', price: 1, emote: 'cheer', sound: 'tune', time: 4 })
  for (const [x, z] of [[-0.3, 1.2], [0.2, 6.2], [2.4, 6.6]]) for (let i = 0; i < 4; i++) balloon(c, x * s + (i % 2) * 0.22 - 0.1, H - 0.35 - (i % 3) * 0.17, z + (i > 1 ? 0.18 : 0), [0xe83850, 0xf8c830, 0x3a90e0, 0x50c870][i])
  F.counter(c, 1.6 * s, 7.4, 3.4 * s, 7.4, { h: 1.0, d: 0.65, top: yl, front: red })
  for (let i = 0; i < 4; i++) c.lathe((1.85 + i * 0.2) * s, 1.0, 7.3, [[0.06, 0], [0.075, 0.18], [0.055, 0.2], [0.002, 0.23]], m('white', [0xf04060, 0xf8c830, 0x40c070, 0x8060d0][i], { gloss: 0.9 }), { seg: 9 })
  G.service(c, { x: 2.4 * s, z: 7.4, shop: 'toys', clerk: 'clerk', tillAt: [3.0 * s, 1.0, 7.45], route: [[2.4 * s, 8.2], [3.2 * s, 8.2]] })
  F.shelf(c, -3.2 * s, D - 0.18, Math.PI, { w: 2.0, h: 2.3, tile: 'boxes', tint: 0xc0f0d0, mat: bl }); F.shelf(c, -1.0 * s, D - 0.18, Math.PI, { w: 2.0, h: 2.3, tile: 'boxes', tint: 0xf8d0f0, mat: red })
  for (const [i, z] of [5.2, 6.6].entries()) F.shelf(c, (W - 0.19) * s, z, -s * Math.PI / 2, { w: 1.3, h: 1.8, tile: 'cans', tint: 0xf0f0ff, mat: i ? yl : bl })
  G.board(c, 'food_toys', 1.4 * s, 2.6, D, Math.PI, 2.3, 'sign', { e: 0.8 }); G.board(c, 'food_toys', -W * s, 2.95, 3.4, s * Math.PI / 2, 1.5, 'board'); G.board(c, 'food_toys', W * s, 2.95, 4.2, -s * Math.PI / 2, 2.8, 'strip')
  G.lights(c, [-2.4, 2.4], [2.0, 4.6, 7.0], H, { power: 3.6, color: 0xfff6ec })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 })
  for (const [x, z, y] of [[-3.4, 2.4, -1.57], [-3.4, 4.6, -1.57], [3.2, 3.4, 1.57], [0.0, 2.6, 0], [1.2, 5.2, 0], [-2.4, 7.6, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
