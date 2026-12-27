// A pharmacy: white shelves, the dispensing counter with the cabinets behind it, chairs to wait on and a scale.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('pharmacy', { env: 'interior', ambient: [0.055, 0.06, 0.06] })
  c.paints = [0xffffff, 0xe0f4ec, 0xe4ecfc, 0xf4f0e4]
  const H = 3.2, D = 8.6, W = 4.4, s = v ? -1 : 1, wh = m('white', 0xf4f6f6, { gloss: 0.4 }), grn = m('white', 0x1e8a62, { gloss: 0.6 }), sh = m('metal', 0xf0f2f2, { gloss: 0.3 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('terrazzo', v ? 0xe8f4ee : 0xf0f0e8), wall: m('plaster', 0xd8e8e0, { paint: true }), skirt: grn, windows: [[-2.5, 2.4], [2.5, 2.4]] })
  c.box(-W, 2.6, D - 0.02, W, 2.7, D, { z: grn })
  for (const [i, z] of [2.0, 3.7, 5.4].entries()) F.shelf(c, -(W - 0.19) * s, z, s * Math.PI / 2, { w: 1.6, h: 2.0, tile: ['boxes', 'bottles', 'boxes'][(i + v) % 3], tint: 0xf4fffa, mat: sh })
  F.gondola(c, -1.2 * s, 3.2, Math.PI / 2, { w: 2.2, h: 1.25, tiles: ['boxes', 'bottles'] })
  // the counter, cabinets and drawers of the dispensary behind it
  F.counter(c, -2.6, 6.1, 2.0, 6.1, { h: 1.1, d: 0.65, top: wh, front: m('panel', 0x8ac8b0) })
  c.item('f_jars', -1.7, D - 0.25, Math.PI); c.item('hos_cupboard', -0.05, D - 0.22, Math.PI); c.item('hos_medcab', 0.9, D - 0.28, Math.PI); c.item('hos_medcab', 1.6, D - 0.28, Math.PI); c.item('f_jars', 3.1, D - 0.25, Math.PI)
  F.computer(c, -1.9, 1.1, 6.15, 0); for (let i = 0; i < 5; i++) G.cylCan(c, -0.9 + i * 0.16, 1.1, 6.2, [0xf0f0f0, 0x3080c0, 0xd84040][i % 3], 0.04, 0.09)
  G.service(c, { x: 0.3 * s, z: 6.1, shop: 'pharmacy', clerk: 'receptionist', tillAt: [1.4, 1.1, 6.15], route: [[0.3 * s, 6.85], [1.5 * s, 7.6], [-1.4 * s, 7.6]] })
  c.npc('clerk', -1.9 * s, 7.5, 0, { does: 'work', look: 'medic', route: [[-1.9 * s, 7.5], [1.0 * s, 7.6]] })
  // the other wall: waiting chairs, a scale, the blood pressure corner
  for (const z of [1.6, 2.35, 3.1]) F.steelChair(c, (W - 0.45) * s, z, -s * Math.PI / 2, { seat: 0x3a9a80 })
  c.at((W - 0.55) * s, 4.4, -s * Math.PI / 2, () => { c.cb(0, 0, 0, 0.42, 0.09, 0.5, m('metal', 0x8a929a), { col: true }); c.bar([0, 0.09, -0.2], [0, 1.3, -0.2], 0.03, G.st); c.cyl(0, 1.3, -0.2, 0.16, 0.07, wh); c.disc(0, 1.371, -0.2, 0.13, m('clock', 0xffffff, { e: 0.2 })) })
  c.use('service', (W - 1.2) * s, 4.4, -s * Math.PI / 2, { id: 'weigh', price: 0, emote: 'read', sound: 'click', time: 2 })
  F.shelf(c, (W - 0.19) * s, 6.0, -s * Math.PI / 2, { w: 1.8, h: 2.0, tile: 'bottles', tint: 0xeafff4, mat: sh })
  // the green cross, lit
  for (const [x, y, z, yaw] of [[0.2 * s, 2.95, D - 0.001, Math.PI], [-(W - 0.001) * s, 2.55, 6.9, s * Math.PI / 2]]) c.at(x, z, yaw, () => { c.box(-0.07, y - 0.2, 0, 0.07, y + 0.2, 0.05, glow(0x30d880, 2)); c.box(-0.2, y - 0.07, 0, 0.2, y + 0.07, 0.055, glow(0x30d880, 2)) })
  G.board(c, 'food_pharmacy', -2.2 * s, 2.3, D, Math.PI, 2.2, 'board', { e: 0.35 }); G.board(c, 'food_pharmacy', 2.3 * s, 2.3, D, Math.PI, 2.2); G.board(c, 'food_pharmacy', (W - 0.001) * s, 2.3, 2.3, -s * Math.PI / 2, 2.2, 'strip', { e: 0.35 })
  F.plant(c, (W - 0.45) * s, 0.6, { h: 1.4, pot: 0xffffff })
  G.lights(c, [-2.2, 2.2], [2.0, 4.6, 7.2], H, { color: 0xf4fbff, power: 2.9 })
  c.npc('patron', 0.2 * s, 5.2, 0, { does: 'queue', n: 1 }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 1 }); c.npc('patron', 0, 0, 0, { does: 'browse', n: 1 })
  for (const [x, z, y] of [[-3.3, 3.7, -1.57], [-2.1, 2.6, 1.57], [0.6, 2.4, 0], [3.0, 5.6, 1.57]]) c.spot('browse', x * s, z, y * s)
  return c
}
