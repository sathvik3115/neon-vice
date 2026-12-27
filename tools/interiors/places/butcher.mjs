// A butcher's: white tiles, a long glass meat counter, hams and sausages on the rail, the block and the cold room.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('butcher', { env: 'interior', ambient: [0.075, 0.075, 0.075] })
  c.paints = [0xffffff, 0xe8f4f4, 0xfff0e0, 0xf0f8e8]
  const wall = m('tile', 0xf2f4ee, { paint: true }), H = 3.2, D = 8.6, W = 4.2, s = v ? -1 : 1, red = m('white', 0xa02028, { gloss: 0.6 }), sm = m('metal', 0xc8ccd0, { gloss: 0.8 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('checker', v ? 0xe8d8c8 : 0xd8b8a8, { size: 1.2 }), wall, skirt: red, windows: [[-2.4, 2.2], [2.4, 2.2]] })
  for (const [a, b] of [[-W, W]]) { c.box(a, 2.3, D - 0.02, b, 2.42, D, { z: red }); c.box(-W, 2.3, 0, -W + 0.02, 2.42, D, { X: red }); c.box(W - 0.02, 2.3, 0, W, 2.42, D, { x: red }) }
  // the counter faces the door; the till end is beside it
  c.item('f_meatcounter', -0.9 * s, 5.0, 0); F.counter(c, 1.0 * s, 5.0, 2.6 * s, 5.0, { h: 1.05, d: 0.75, top: sm, front: m('tile', 0xc83840) }); c.cb(1.6 * s, 1.05, 5.0, 0.34, 0.12, 0.3, sm); c.lathe(1.6 * s, 1.17, 5.0, [[0.02, 0], [0.15, 0.03], [0.16, 0.05]], sm, { seg: 10, two: true })
  G.service(c, { x: 1.9 * s, z: 5.0, shop: 'butcher', clerk: 'clerk', tillAt: [2.3 * s, 1.05, 5.05], route: [[1.9 * s, 5.8], [-0.6 * s, 5.8], [-2.2 * s, 5.8]] })
  // rail of hams and sausages along the back
  c.bar([-3.4, 2.55, D - 0.35], [3.4, 2.55, D - 0.35], 0.018, sm)
  for (let i = 0; i < 11; i++) { const x = -3.1 + i * 0.62; if (i % 3 === 1) G.sausages(c, x, 2.05, D - 0.35); else G.ham(c, x, 1.98, D - 0.35, i % 2 ? 0x8a3a28 : 0xb86a52) }
  // the chopping block, knives on the wall and the cold room
  c.at(-2.9 * s, 7.2, 0, () => { c.cyl(0, 0.0, 0, 0.32, 0.86, wood(0xc8955a)); c.cb(0.05, 0.86, 0, 0.2, 0.025, 0.11, sm); c.cb(0.2, 0.86, 0, 0.1, 0.03, 0.04, m('wood', 0x3a2418)); c.col(-0.33, 0, -0.33, 0.33, 0.9, 0.33) })
  for (let i = 0; i < 5; i++) { const z = 6.5 + i * 0.22; c.box(-W * s - 0.01 * s, 1.5, z, -W * s + 0.015 * s, 1.85, z + 0.07, sm); c.box(-W * s - 0.01 * s, 1.34, z + 0.015, -W * s + 0.03 * s, 1.5, z + 0.055, m('wood', 0x3a2418)) }
  c.at((W - 0.06) * s, 7.2, -s * Math.PI / 2, () => { c.box(-0.65, 0, -0.06, 0.65, 2.2, 0.06, { side: sm, Z: m('liftdoor', 0xe8ecf0, { fit: true }), top: sm }); c.bar([0.35, 0.95, 0.09], [0.35, 1.25, 0.09], 0.018, m('metal', 0x2a2a2e)) })
  F.counter(c, 0.4 * s, D - 0.36, 2.2 * s, D - 0.36, { h: 0.9, d: 0.65, top: wood(0xc8955a), front: sm }); c.npc('cook', 1.3 * s, 7.4, 0, { does: 'work', route: [[1.3 * s, 7.6], [-2.2 * s, 7.2], [2.9 * s, 7.2]] })
  G.board(c, 'food_butcher', -W * s, 2.0, 3.2, s * Math.PI / 2, 2.4, 'board'); G.board(c, 'food_butcher', 0, 2.95, D, Math.PI, 2.2); G.board(c, 'food_butcher', W * s, 1.9, 2.8, -s * Math.PI / 2, 2.6, 'strip')
  // a shelf of jars for sauces on the customers' side, sawdust floor mat
  G.ledge(c, (W - 0.18) * s, 1.15, 4.0 - 0.9, -s * Math.PI / 2, 1.2, 0.3, wood(0x7a5030)); for (let i = 0; i < 6; i++) G.cylCan(c, (W - 0.18) * s, 1.15, 2.6 + i * 0.2, [0x8a2a1a, 0xc8901a, 0x3a6a2a][i % 3])
  F.rug(c, 0, 3.6, 0, 3.4, 1.4, 'carpet', 0x8a7a5a)
  G.lights(c, [-2, 2], [2, 4.6, 7.2], H, { color: 0xf4f8ff, power: 4.8 }); c.down(-0.9 * s, 5.2, H, { power: 3, color: 0xffd8c0 })
  c.npc('patron', -0.9 * s, 3.8, 0, { does: 'queue', n: 1 }); c.npc('patron', 0, 0, 0, { does: 'browse', n: 1 })
  for (const [x, z] of [[-1.8, 3.6], [1.4, 3.2], [-2.6 * s, 2.2]]) c.spot('browse', x, z, 0)
  return c
}
