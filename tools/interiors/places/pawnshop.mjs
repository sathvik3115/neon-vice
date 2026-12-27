// A pawn shop: other people's guitars, sets and drum kits, shelves of boxes, the safe and a clerk behind bars.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('pawnshop', { env: 'interior', ambient: [0.045, 0.042, 0.036] })
  c.paints = [0xffffff, 0xd8e0c8, 0xe8d0b8, 0xc8d4dc]
  const H = 3.2, D = 8.4, W = 4, s = v ? -1 : 1, st = m('metal', 0x7a7a70, { gloss: 0.6 }), dk = wood(0x4a3424)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('concrete', 0x9a9088), wall: m('planks', 0xa8906a, { paint: true }), windows: [[-2.3, 1.9], [2.3, 1.9]], door: 1.4, blinds: 0.3, frame: 0x3a3a34 })
  // the counter across the back with the bars up to the ceiling
  F.counter(c, -2.6, 5.6, 2.6, 5.6, { h: 1.1, d: 0.7, top: m('wood', 0x7a4a28, { gloss: 0.6 }), front: m('panel', 0x4a4438) })
  F.bars(c, -2.6, 5.6, -0.5, 5.6, 2.45, { gap: 0.15, mat: st }); F.bars(c, 0.7, 5.6, 2.6, 5.6, 2.45, { gap: 0.15, mat: st }); c.box(-2.6, 2.45, 5.55, 2.6, 2.55, 5.65, st, { bot: true }); c.col(-W, 0, 5.45, -2.6, 2.4, 5.6); c.box(-W, 0, 5.45, -2.6, 1.1, 5.6, m('panel', 0x4a4438)); c.col(2.6, 0, 5.45, W, 2.4, 5.6); c.box(2.6, 0, 5.45, W, 1.1, 5.6, m('panel', 0x4a4438))
  F.till(c, 0.55, 1.1, 5.65, 0); c.anchor('counter', 0.1, 4.8, 0); c.anchor('till', 0.7, 4.8, 0); c.use('shop', 0.1, 4.8, 0, { shop: 'pawn' }); c.npc('clerk', 0.1, 6.35, Math.PI, { does: 'serve', route: [[0.1, 6.35], [1.6, 7.3], [-1.6, 7.3]] })
  // behind: the safe, shelves of tagged things
  c.at(2.9, D - 0.5, Math.PI, () => { c.box(-0.5, 0, -0.42, 0.5, 1.4, 0.4, m('metal', 0x2a3a34, { gloss: 0.7 }), { col: true }); c.lathe(0, 0.66, 0.4, [[0.11, 0], [0.11, 0.02]], G.st, { seg: 14 }); c.disc(0, 0.78, 0.425, 0.09, m('clock', 0xd0d4d8)); c.bar([0.2, 0.6, 0.45], [0.34, 0.78, 0.45], 0.018, G.st, 5) })
  for (const [i, x] of [-3.0, -1.4, 0.2].entries()) F.shelf(c, x, D - 0.18, Math.PI, { w: 1.55, h: 2.3, tile: ['boxes', 'books', 'boxes'][i], tint: [0xc8b898, 0xb0a890, 0xa8b0a0][i], mat: st })
  // guitars over the shelves and on the side wall, a drum kit, sets for sale
  c.item('shp_guitars', -1.2, D - 0.1, Math.PI, { y: 2.3, col: false, s: 0.85 }); c.item(v ? 'shp_guitarwall' : 'shp_guitars', -(W - 0.12) * s, 3.4, s * Math.PI / 2, { y: 1.35, col: false })
  c.item('shp_drums', (W - 1.25) * s, 1.9, -s * Math.PI / 2, { s: 0.7 })
  c.box(-(W - 0.5) * s - 0.45, 0.5, 1.2, -(W - 0.5) * s + 0.45, 0.56, 3.0, dk, { bot: true }); c.col(-(W - 0.5) * s - 0.45, 0, 1.2, -(W - 0.5) * s + 0.45, 1.0, 3.0)
  for (const [i, z] of [1.5, 2.15, 2.75].entries()) F.tv(c, -(W - 0.5) * s, 0.56, z, s * Math.PI / 2, { w: 0.5 - i * 0.04, use: false })
  F.table(c, -(W - 0.55) * s, 4.4, Math.PI / 2, { w: 1.3, d: 0.75, h: 0.8, top: dk }); for (let i = 0; i < 3; i++) c.cb(-(W - 0.55) * s, 0.8, 4.0 + i * 0.4, 0.34, 0.18, 0.2, m('metal', [0xc8c8cc, 0x2a2a30, 0x8a3a30][i], { gloss: 0.6 }))
  c.item('f_shoes', (W - 0.3) * s, 4.2, -s * Math.PI / 2, { s: 0.85 }); F.shelf(c, (W - 0.18) * s, 3.0, -s * Math.PI / 2, { w: 1.2, h: 1.7, tile: 'cans', tint: 0xc0b090, mat: st })
  // a crate of records nobody came back for, two suitcases, a lamp
  F.crate(c, 1.5 * s, 1.1, 0.2, 0.55); for (let i = 0; i < 6; i++) c.box(1.5 * s - 0.2 + i * 0.07, 0.3, 0.92, 1.5 * s - 0.17 + i * 0.07, 0.58, 1.24, m('white', [0xb83a3a, 0x3a5a9a, 0xd8a830][i % 3]), { dens: 0.3 })
  for (const [y, col] of [[0, 0x6a3a22], [0.24, 0x2a4a3a]]) c.cb(2.25 * s, y, 1.05, 0.62 - y * 0.5, 0.23, 0.42, m('vinyl', col)); c.col(Math.min(1.9 * s, 2.6 * s), 0, 0.8, Math.max(1.9 * s, 2.6 * s), 0.5, 1.3)
  c.floorLamp((W - 0.45) * s, 5.0, { power: 2.6, shade: 0xc86a3a })
  G.board(c, 'food_pawnshop', 0, 2.85, 5.52, Math.PI, 2.0, 'sign', { e: 0.8 }); G.board(c, 'food_pawnshop', (W - 0.001) * s, 2.45, 3.4, -s * Math.PI / 2, 2.2, 'board', { e: 0.4 }); G.board(c, 'food_pawnshop', -W * s, 2.6, 3.4, s * Math.PI / 2, 2.6, 'strip', { e: 0.4 })
  G.lights(c, [-1.8, 1.8], [2.0, 4.2], H, { power: 4.8, color: 0xffecc8 }); G.lights(c, [0], [7.2], H, { power: 4, color: 0xffe0b0 })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 2 }); for (const [x, z, y] of [[-2.5, 2.2, -1.57], [-2.5, 4.3, -1.57], [2.3, 3.6, 1.57], [0.6, 3.0, 0], [-1.6, 4.7, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
