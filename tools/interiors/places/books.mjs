// A bookshop: tall shelves, narrow aisles, tables of new titles, a leather chair to read in and a quiet counter.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const stack = (c, x, y, z, n, k) => { for (let i = 0; i < n; i++) { const col = [0x8a2a2a, 0x2a4a78, 0x2a6a4a, 0xc89a40, 0x6a3a6a, 0xd8d0b8][(i + k) % 6]; c.at(x, z, ((i * 7 + k) % 5 - 2) * 0.08, () => c.cb(0, y + i * 0.045, 0, 0.2, 0.042, 0.28, { side: m('white', 0xf0ead8), Z: m('white', col), z: m('white', col), top: m('white', col, { gloss: 0.3 }) }, { dens: 0.25 })) } }
export default (v = 0) => {
  const c = new Cell('books', { env: 'interior', ambient: [0.05, 0.042, 0.034] })
  c.paints = [0xffffff, 0xd8ecd8, 0xf4dcc0, 0xe0dcf0]
  const H = 3.4, D = 9.2, W = 4.4, s = v ? -1 : 1, dk = wood(0x5a3420)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('planks', 0x8a5a38), wall: m('plaster', 0xe0c898, { paint: true }), ceil: m('plaster', 0xf4ecd8), skirt: dk, windows: [[-2.4, 2.2], [2.4, 2.2]], frame: 0x3a5a3a })
  // shelves round the walls
  for (const x of [-1, 1]) for (const [i, z] of [1.7, 3.3, 4.9, 6.5, 8.1].entries()) if (!(x === s && i < 1)) F.shelf(c, x * (W - 0.19), z, -x * Math.PI / 2, { w: 1.55, h: 2.6, tile: 'books', mat: dk, rows: 5 })
  for (const x of [-3.3, -1.7, -0.1, 1.5, 3.1]) if (!v || x < 2) F.shelf(c, x * (v ? 1 : 1), D - 0.18, Math.PI, { w: 1.55, h: 2.6, tile: 'books', mat: dk })
  // free standing shelves making aisles
  for (const z of [4.4, 6.5]) { F.shelf(c, -1.55 * s, z - 0.17, Math.PI, { w: 2.0, h: 1.55, d: 0.3, tile: 'books', mat: dk }); F.shelf(c, -1.55 * s, z + 0.17, 0, { w: 2.0, h: 1.55, d: 0.3, tile: 'books', mat: dk }); for (let i = 0; i < 3; i++) stack(c, -1.55 * s - 0.6 + i * 0.6, 1.57, z, 2 + i, i) }
  // tables of new titles
  for (const [j, z] of [2.3, 5.2].entries()) { F.table(c, 1.2 * s, z, 0, { w: 1.3, d: 0.8, h: 0.75, top: wood(0x8a6238) }); for (let i = 0; i < 6; i++) stack(c, 1.2 * s - 0.45 + (i % 3) * 0.45, 0.75, z - 0.18 + (i > 2 ? 0.36 : 0), 2 + (i * 5 + j) % 5, i + j * 3) }
  F.counter(c, 1.5 * s, 7.5, 3.2 * s, 7.5, { h: 1.05, d: 0.65, top: m('wood', 0x8a5a34, { gloss: 0.6 }), front: m('panel', 0x2a4a38) })
  F.tv(c, 2.9 * s, 1.05, 7.5, Math.PI, { w: 0.34, use: false }); stack(c, 1.8 * s, 1.05, 7.5, 4, 2)
  G.service(c, { x: 2.2 * s, z: 7.5, shop: 'books', clerk: 'clerk', tillAt: [2.45 * s, 1.05, 7.5], route: [[2.2 * s, 8.25], [1.6 * s, 8.25]] })
  // the reading corner
  F.rug(c, (W - 1.6) * s, 1.7, 0, 2.0, 1.9); F.armchair(c, (W - 1.05) * s, 1.3, -s * Math.PI / 2 * 0.6, { col: 0x6a3a2a }); F.armchair(c, (W - 1.1) * s, 2.9, -s * Math.PI / 2 * 1.3, { col: 0x2a5a4a }); c.floorLamp((W - 0.45) * s, 2.1, { power: 3.2 })
  c.use('service', (W - 2.1) * s, 2.1, s * Math.PI / 2, { id: 'browsebook', price: 0, emote: 'read', sound: 'uiPick', time: 4 })
  G.board(c, 'food_books', 0.1 * s, 2.95, D, Math.PI, 1.9); G.board(c, 'food_books', -(W - 0.4) * s, 3.02, 5.0, s * Math.PI / 2, 2.0, 'strip', { e: 0.35 })
  for (const x of [-2.6, 0.2, 2.6]) for (const z of [3.2, 6.6]) c.pendant(x * s, z, H, 0.55, { shade: 0x2a5a3a, power: 4.2, color: 0xffd498 })
  G.lights(c, [0], [1.6, 8.0], H, { power: 2.8, color: 0xffe8c8 })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 1 })
  for (const [x, z, y] of [[-2.9, 2.2, -1.57], [-2.9, 5.4, -1.57], [-0.1, 5.4, -1.57], [3.0, 5.8, 1.57], [-1.6, 8.0, 0], [1.2, 3.5, 3.14]]) c.spot('browse', x * s, z, y * s)
  return c
}
