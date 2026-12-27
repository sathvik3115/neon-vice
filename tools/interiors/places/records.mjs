// A record shop: bins of sleeves to leaf through, posters to the ceiling, a listening corner and the turntable on the counter.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('records', { env: 'interior', ambient: [0.05, 0.042, 0.055] })
  c.paints = [0xffffff, 0xd8c8ff, 0xffd0d8, 0xc8f0e8]
  const H = 3.2, D = 9, W = 4.4, s = v ? -1 : 1, dk = m('wood', 0x3a2a22)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('planks', 0x7a5a48), wall: m('brick', v ? 0xc8b0a8 : 0xb89088, { paint: true }), ceil: m('plaster', 0x2a2630), skirt: dk, windows: [[-2.4, 2.2], [2.4, 2.2]], frame: 0x2a2a30 })
  // bins in two rows, sleeves standing in them
  for (const [i, x] of (v ? [-1.7, 1.0] : [-1.0, 1.7]).entries()) for (const z of [2.9, 5.6]) c.item('f_recordtable', x, z, 0)
  // a wall of sleeves, made of the board picture repeated
  for (const x of [-(W - 0.03) * s]) for (const [z, y] of [[2.2, 1.95], [4.3, 1.95], [6.4, 1.95], [3.25, 2.75], [5.35, 2.75]]) G.board(c, 'food_records', x, y, z, s * Math.PI / 2, 1.9, 'board', { e: 0.2, frame: null })
  for (const z of [2.2, 4.3, 6.4]) { c.box(-(W - 0.1) * s - 0.1, 0, z - 0.95, -(W - 0.1) * s + 0.1, 0.9, z + 0.95, m('panel', 0x6a4a38), { col: true }); for (let i = 0; i < 9; i++) c.box(-(W - 0.1) * s - 0.06, 0.9, z - 0.85 + i * 0.2, -(W - 0.1) * s + 0.06, 1.2 - (i % 3) * 0.02, z - 0.82 + i * 0.2, m('white', [0xd84040, 0xf0b030, 0x3078a8, 0x40906a, 0xe87098, 0x222228][(i + z | 0) % 6]), { dens: 0.3 }) }
  c.col(-W, 0, 1.2, -W + 0.25, 1.2, 7.4)
  // the counter with a turntable, and the wall behind it
  F.counter(c, 2.3 * s, 5.0, 2.3 * s, 7.6, { h: 1.05, d: 0.65, top: m('wood', 0x8a5a34, { gloss: 0.6 }), front: m('panel', 0x2a2a34) })
  c.cb(2.3 * s, 1.05, 5.5, 0.44, 0.09, 0.4, m('metal', 0xc8c8cc, { gloss: 0.8 })); c.disc(2.26 * s, 1.145, 5.5, 0.16, m('white', 0x101014, { gloss: 1 })); c.disc(2.26 * s, 1.147, 5.5, 0.05, m('white', 0xd84040)); F.till(c, 2.3 * s, 1.05, 7.0, -s * Math.PI / 2)
  c.anchor('counter', 1.55 * s, 6.2, s * Math.PI / 2); c.anchor('till', 1.55 * s, 6.8, s * Math.PI / 2); c.use('shop', 1.55 * s, 6.9, s * Math.PI / 2, { shop: 'records' })
  c.npc('clerk', 3.05 * s, 6.2, -s * Math.PI / 2, { does: 'serve', route: [[3.05 * s, 6.2], [3.05 * s, 5.2]] })
  for (const z of [5.4, 6.9]) F.shelf(c, (W - 0.18) * s, z, -s * Math.PI / 2, { w: 1.4, h: 2.1, tile: 'books', tint: 0xf0c0d0, mat: dk })
  // the listening corner: two stools and headphones on hooks
  for (const [i, z] of [1.7, 2.7].entries()) {
    F.stool(c, (W - 0.62) * s, z, -s * Math.PI / 2, { seat: i ? 0x3a8a8a : 0xd84a6a })
    c.cb((W - 0.12) * s, 1.3, z, 0.2, 0.28, 0.34, { side: m('metal', 0x2a2a30), top: m('metal', 0x2a2a30) }); c.bar([(W - 0.24) * s, 1.42, z - 0.11], [(W - 0.24) * s, 1.58, z], 0.02, m('rubber', 0x222226), 6); c.bar([(W - 0.24) * s, 1.58, z], [(W - 0.24) * s, 1.42, z + 0.11], 0.02, m('rubber', 0x222226), 6)
  }
  c.use('service', (W - 1.2) * s, 2.2, s * Math.PI / 2, { id: 'listenrec', price: 0, hp: 5, emote: 'dance', sound: 'tune', time: 4 })
  F.jukebox(c, -2.6 * s, D - 0.36, Math.PI); c.use('jukebox', -2.6 * s, D - 1.3, 0)
  c.item('shp_drums', 1.2 * s, D - 0.95, Math.PI, { s: 0.75 }); c.item('shp_guitars', (v ? -1 : 1) * 1.1 * s, D - 0.12, Math.PI, { y: 1.45, col: false })
  G.board(c, 'food_records', -0.7 * s, 2.65, D, Math.PI, 2.2, 'sign', { e: 0.9 }); G.board(c, 'food_records', (W - 0.001) * s, 2.5, 4.0, -s * Math.PI / 2, 2.6, 'strip', { e: 0.6 })
  c.neon([[-W + 0.04, 3.05, 0.3], [-W + 0.04, 3.05, D - 0.1], [W - 0.04, 3.05, D - 0.1]], 0xff5aa8, { out: [0, -1, 0], power: 0.45 })
  for (const x of [-1.8, 1.8]) for (const z of [2.6, 5.4]) c.pendant(x, z, H, 0.65, { shade: 0x2a8a8a, power: 4, color: 0xffd8a8 })
  G.lights(c, [0], [1.6, 4.2, 7.0], H, { power: 2.6 })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); c.npc('patron', (W - 0.62) * s, 2.7, s * Math.PI / 2, { does: 'wander' })
  for (const [x, z, y] of (v ? [[-1.7, 1.9, 0], [1.0, 4.2, 0], [-1.7, 6.9, 3.14], [-3.4, 4.3, -1.57]] : [[-1.0, 1.9, 0], [1.7, 4.2, 0], [-1.0, 6.9, 3.14], [-3.4, 4.3, -1.57]])) c.spot('browse', x * (v ? 1 : 1), z, y)
  return c
}
