// An ice cream parlour: pastel stripes, the freezer of flavours under glass, stools at the window and little round tables.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const FLAVOURS = [0xf6c0d0, 0xf4e6b0, 0x8a5a3a, 0xb8e4c0, 0xd0b8ec, 0xf8a060, 0xf0f0e8, 0xe05068, 0xa8d8f0, 0xc8e070]
export default (v = 0) => {
  const c = new Cell('icecream', { env: 'interior', ambient: [0.045, 0.042, 0.048] })
  c.paints = [0xffffff, 0xffd8e8, 0xd8f4e8, 0xfff4c8, 0xdce4ff]
  const H = 3.2, D = 8.2, W = 4.2, s = v ? -1 : 1, wh = m('white', 0xfbf8f4, { gloss: 0.7 }), pink = m('white', 0xf08ab0, { gloss: 0.5 }), mint = m('white', 0x70c8c0, { gloss: 0.5 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('tile', v ? 0xb8d8d4 : 0xe0b8c8), wall: m('stripes', 0xf0c8d8, { paint: true }), ceil: m('plaster', 0xffffff), skirt: pink, windows: [[-2.4, 2.2], [2.4, 2.2]], frame: 0xffffff })
  // the freezer: a long case with tubs of colour under a glass rail
  c.box(-2.4, 0, 4.6, 1.8, 0.92, 5.35, { side: v ? mint : pink, Z: v ? mint : pink, z: v ? mint : pink, top: wh }, { col: true })
  c.box(-2.42, 0.1, 4.58, 1.82, 0.16, 4.6, wh)
  for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) { const x = -2.2 + i * 0.4, z = 4.77 + j * 0.34; c.box(x - 0.17, 0.92, z - 0.14, x + 0.17, 0.96, z + 0.14, m('metal', 0xb8c0c8), { dens: 0.2 }); c.lathe(x, 0.945, z, [[0.14, 0], [0.11, 0.045], [0.05, 0.075], [0.002, 0.085]], m('white', FLAVOURS[(i * 3 + j * 5 + v) % 10], { gloss: 0.25 }), { seg: 7, dens: 0.25 }) }
  for (const x of [-2.4, -0.3, 1.8]) c.bar([x, 0.92, 4.6], [x, 1.22, 4.66], 0.012, G.st, 4)
  c.bar([-2.4, 1.22, 4.66], [1.8, 1.22, 4.66], 0.015, G.st, 5)
  F.counter(c, 1.85, 4.98, 2.9, 4.98, { h: 0.95, d: 0.75, top: wh, front: v ? mint : pink }); F.till(c, 2.45, 0.95, 5.0, 0)
  for (let i = 0; i < 3; i++) { c.lathe(-2.9 + i * 0.01, 0.92 + i * 0.09, 4.98, [[0.02, 0], [0.055, 0.09]], m('white', 0xd8a860), { seg: 8, two: true, dens: 0.25 }) }
  G.service(c, { x: 0.2 * s, z: 4.98, shop: 'icecream', clerk: 'waitress', route: [[0.2 * s, 5.95], [-1.8, 5.95], [2.3, 5.95]], anchor: 1.05 })
  F.cooler(c, -2.6 * s, D - 0.4, Math.PI, { n: 2, tint: 0xd0f0ff }); F.counter(c, -0.8 * s, D - 0.36, 1.6 * s, D - 0.36, { h: 0.95, d: 0.6, top: wh, front: m('tile', 0xf8c8d8) })
  for (let i = 0; i < 6; i++) G.cylCan(c, (-0.55 + i * 0.36) * s, 0.95, D - 0.3, FLAVOURS[i], 0.08, 0.22)
  G.board(c, 'food_icecream', -0.1, 2.35, D, Math.PI, 3.0, 'board', { e: 0.6 }); G.board(c, 'food_icecream', 3.1 * s, 2.55, D, Math.PI, 1.7)
  G.board(c, 'food_icecream', -W, 2.3, 2.9, Math.PI / 2, 2.4, 'strip'); c.neonSign(W - 0.001, 2.4, 3.2, -Math.PI / 2, 2.0, 'neon1', 3, 0xff70b0, { power: 3 })
  // a ledge with stools at the window, tables by the walls
  c.box(-W, 0.98, 0.9, -W + 0.34, 1.03, 3.6, wh, { bot: true }); for (let i = 0; i < 4; i++) F.stool(c, -W + 0.68, 1.2 + i * 0.7, -Math.PI / 2, { seat: i % 2 ? 0xf08ab0 : 0x70c8c0 })
  G.table(c, 2.7, 1.8, { a: Math.PI / 2, seat: 0xf08ab0, frame: 0xf0f0f0 }); G.table(c, 2.7, 3.4, { a: Math.PI / 2, seat: 0x70c8c0, frame: 0xf0f0f0 })
  for (const [x, z, k] of [[2.7, 1.8, 0], [2.7, 3.4, 5]]) { c.lathe(x, 0.8, z, [[0.02, 0], [0.05, 0.09]], m('white', 0xffffff, { gloss: 0.8 }), { seg: 8, two: true }); G.ball(c, x, 0.87, z, 0.045, FLAVOURS[k]) }
  for (const [x, z] of [[-0.4, 4.9], [-2.0, 1.0]]) c.pendant(x + 1, z - 2, H, 0.9, { shade: 0xf4a0c0, power: 3, color: 0xfff0f4 })
  G.lights(c, [-2.1, 2.1], [2.0, 4.8, 6.8], H, { color: 0xfff6fa, power: 2.4 })
  c.npc('patron', 0, 0, 0, { does: 'eat', n: 3 }); c.npc('patron', 0.2 * s, 3.9, 0, { does: 'queue', n: 2 })
  for (const [x, z] of [[0, 2.0], [1.0, 3.4], [-1.4, 3.6]]) c.spot('walk', x, z)
  return c
}
