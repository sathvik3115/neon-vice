// Sushi and seafood: a wooden counter with stools where the chef works, a lit fish tank, lanterns and two booths.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const lantern = (c, x, z, H) => { c.bar([x, H - 0.45, z], [x, H, z], 0.005, m('metal', 0x222222), 4); c.lathe(x, H - 0.92, z, [[0.07, 0], [0.19, 0.1], [0.21, 0.26], [0.16, 0.4], [0.07, 0.47]], m('white', 0xd8402a, { e: 1.3 }), { seg: 10 }); c.light(x, H - 0.7, z, { size: [0.3, 0.3], color: 0xff8a50, power: 2.6, dir: null }) }
function tank(c, x, z, yaw) {
  c.at(x, z, yaw, () => {
    const fr = m('metal', 0x26262a), w = 2.2
    c.box(-w / 2, 0, -0.3, w / 2, 0.75, 0.2, wood(0x3a2418), { col: true }); c.col(-w / 2, 0.75, -0.18, w / 2, 1.82, 0.18)
    c.quad([-w / 2, 0.8, -0.14], [w, 0, 0], [0, 0.9, 0], m('white', 0x1a6ab0, { e: 0.55 }), { dens: 0.4 })
    for (const [a, b] of [[-w / 2, -w / 2 + 0.05], [w / 2 - 0.05, w / 2]]) c.box(a, 0.75, -0.18, b, 1.75, 0.18, fr)
    c.box(-w / 2, 1.7, -0.18, w / 2, 1.82, 0.18, fr, { bot: true }); c.box(-w / 2, 0.75, -0.18, w / 2, 0.82, 0.18, fr)
    for (let i = 0; i < 9; i++) G.capsule(c, -0.85 + (i % 5) * 0.42 + (i > 4 ? 0.2 : 0), 0.92 + (i > 4 ? 0.38 : 0) + (i % 3) * 0.08, -0.03 + (i % 2) * 0.06, 0.2, 0.045, [0xf08030, 0xf0e070, 0xe04040, 0x80e0f0][i % 4], { sq: 1.3 })
    for (let i = 0; i < 6; i++) c.patch(1, 2, (s, t) => [-0.9 + i * 0.36 + (s - 0.5) * 0.08 + Math.sin(t * 6 + i) * 0.05, 0.82 + t * (0.3 + (i % 3) * 0.14), -0.08], 0.1, 0.5, m('white', 0x2a8a4a), { two: true, dens: 0.3 })
    c.light(0, 1.3, 0.25, { size: [1.8, 0.7], color: 0x60b8ff, power: 2.2, dir: [0, 0, 1], range: 5 })
  })
}
export default (v = 0) => {
  const c = new Cell('seafood', { env: 'interior', ambient: [0.05, 0.045, 0.045] })
  c.paints = [0xffffff, 0xf4e0c0, 0xd8ecf4, 0xf0d0c8]
  const H = 3.2, D = 9.4, W = 4.8, s = v ? -1 : 1, lw = wood(0xc89a62), dk = wood(0x3a2418)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('planks', 0x9a7a58), wall: m('plaster', 0xf0e6d0, { paint: true }), ceil: m('planks', 0x7a5a40), skirt: dk, windows: [[-2.7, 2.2], [2.7, 2.2]], frame: 0x3a2418 })
  // wooden slats along the side walls
  for (const x of [-W, W - 0.02]) c.box(x, 0.13, 0, x + 0.02, 1.2, D, { X: m('panel', 0x8a5a3a), x: m('panel', 0x8a5a3a) })
  // the counter with stools: down one side, the chef behind it
  c.box(1.75 * s - 0.35, 0, 2.6, 1.75 * s + 0.35, 1.02, 7.0, { side: m('panel', 0xa87448), top: null }, { col: true }); c.box(1.75 * s - 0.45, 1.02, 2.55, 1.75 * s + 0.45, 1.08, 7.05, lw, { bot: true })
  c.box(1.75 * s + 0.12 * s - 0.14, 1.08, 3.0, 1.75 * s + 0.12 * s + 0.14, 1.3, 6.6, { side: m('metal', 0xd0e8f0, { gloss: 1 }), top: m('metal', 0xd0e8f0, { gloss: 1 }) })
  for (let i = 0; i < 12; i++) G.capsule(c, 1.87 * s, 1.3, 3.15 + i * 0.3, 0.14, 0.035, [0xf08050, 0xf4f0e0, 0xd03848, 0xf0b0a0][i % 4], { yaw: Math.PI / 2 })
  for (let i = 0; i < 5; i++) { const z = 3.0 + i * 0.85; F.stool(c, 0.92 * s, z, s * Math.PI / 2, { seat: 0xb02a20 }); c.lathe(1.52 * s, 1.08, z, [[0.09, 0], [0.11, 0.015]], m('white', 0x2a3a5a, { gloss: 0.8 }), { seg: 10, two: true }) }
  c.anchor('counter', 0.95 * s, 6.0, s * Math.PI / 2); c.anchor('till', 0.95 * s, 6.5, s * Math.PI / 2); c.use('shop', 0.8 * s, 7.5, s * Math.PI / 2, { shop: 'seafood' }); F.counter(c, 1.75 * s, 7.15, 1.75 * s, 7.9, { h: 1.08, d: 0.7, top: lw, front: m('panel', 0xa87448) }); F.till(c, 1.75 * s, 1.08, 7.5, -s * Math.PI / 2)
  c.npc('cook', 2.65 * s, 4.6, -s * Math.PI / 2, { does: 'serve', route: [[2.65 * s, 4.6], [2.65 * s, 3.2], [2.65 * s, 6.2], [2.65 * s, 7.5]] })
  F.counter(c, (W - 0.33) * s, 2.8, (W - 0.33) * s, 6.6, { h: 0.95, d: 0.55, top: m('metal', 0xc8ccd0, { gloss: 0.9 }), front: dk }); for (let i = 0; i < 5; i++) G.cylCan(c, (W - 0.33) * s, 0.95, 3.2 + i * 0.7, [0xf0f0e8, 0x2a3a6a, 0xb03028][i % 3], 0.09, 0.2)
  tank(c, -1.2 * s, D - 0.32, Math.PI)
  // booths and tables on the other side
  for (const z of [2.2, 4.6]) { const x = -(W - 0.9) * s; c.item('f_booth', x, z, 0); for (const [dz, yaw] of [[-0.72, 0], [0.72, Math.PI]]) c.seat(x, z + dz, yaw, 'bench', { exit: [x + 1.25 * s, z + dz] }); c.lathe(x, 0.8, z, [[0.13, 0], [0.15, 0.015]], m('white', 0x2a3a5a, { gloss: 0.8 }), { seg: 10, two: true }) }
  G.table(c, -3.6 * s, 7.0, { seat: 0x3a2418, a: Math.PI / 2 }); G.table(c, -1.3 * s, 3.4, { seat: 0x3a2418 })
  for (const z of [3.2, 4.9, 6.6]) lantern(c, 1.3 * s, z, H); for (const z of [2.2, 4.6]) lantern(c, -(W - 0.9) * s, z, H)
  G.board(c, 'food_seafood', 1.4 * s, 2.3, D, Math.PI, 2.6, 'board', { e: 0.35 }); G.board(c, 'food_seafood', -W * s, 2.35, 3.4, s * Math.PI / 2, 2.8); G.board(c, 'food_seafood', W * s, 2.35, 4.7, -s * Math.PI / 2, 2.4, 'strip')
  F.plant(c, -(W - 0.45) * s, 0.6, { h: 1.6, pot: 0x2a3a5a, kind: 'leaves' })
  G.lights(c, [-2.4, 2.4], [1.8, 5.4, 8.0], H, { color: 0xffe0b8, power: 2.6, w: 0.5, d: 0.5 })
  c.npc('waitress', -0.4 * s, 6.4, Math.PI, { does: 'work', route: [[-0.4, 6.4], [-2.6 * s, 3.4], [-0.6 * s, 1.8]] }); c.npc('patron', 0, 0, 0, { does: 'eat', n: 7 })
  for (const [x, z] of [[-0.3, 1.8], [-0.4, 5.6], [-2.2, 6.4]]) c.spot('walk', x * s, z)
  return c
}
