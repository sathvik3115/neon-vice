// A laundrette: a row of washers going round, stacked dryers, the folding table, soap from a machine and people waiting.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
// a machine with a round glass door; lit: something turns inside
function washer(c, x, z, yaw, { y = 0, lit = false, col = 0xf4f4f0, load = 0x5a78b8 } = {}) {
  c.at(x, z, yaw, () => {
    const body = m('white', col, { gloss: 0.6 }), ch = m('metal', 0xc8ccd4, { gloss: 0.9 })
    c.box(-0.34, y, -0.32, 0.34, y + 0.88, 0.3, body); c.box(-0.34, y + 0.88, -0.32, 0.34, y + 1.0, 0.24, body)
    c.box(-0.28, y + 0.9, 0.24, -0.02, y + 0.98, 0.252, m('keyboard', 0xd8d8e0, { fit: [0.1, 0.4, 0.6, 0.9] })); c.box(0.14, y + 0.9, 0.24, 0.2, y + 0.96, 0.252, glow(lit ? 0x40ff80 : 0xff5040, 1.2))
    const Y = y + 0.44
    c.patch(14, 1, (s, t) => { const a = s * 6.2832, r = 0.25 - t * 0.055; return [Math.cos(a) * r, Y + Math.sin(a) * r, 0.302 + t * 0.03] }, 1.5, 0.08, ch, { wrap: true, dens: 0.3, two: true })
    c.patch(14, 1, (s, t) => { const a = s * 6.2832, r = 0.195 * (1 - t); return [Math.cos(a) * r, Y + Math.sin(a) * r, 0.315 + t * 0.03] }, 0.4, 0.4, m('white', 0x1a2a38, { gloss: 1, e: lit ? 0.12 : 0 }), { wrap: true, dens: 0.3 })
    if (lit) for (let i = 0; i < 4; i++) { const a = i * 1.7; c.disc(Math.cos(a) * 0.08, Y + Math.sin(a) * 0.08, 0.35, 0.001, ch); c.patch(6, 1, (s, t) => { const q = s * 6.2832, r = 0.055 * (1 - t); return [Math.cos(a) * 0.09 + Math.cos(q) * r, Y + Math.sin(a) * 0.09 + Math.sin(q) * r * 0.7, 0.348] }, 0.2, 0.2, m('fabric', i % 2 ? load : 0xf4f4f4), { dens: 0.3 }) }
    c.col(-0.34, y, -0.32, 0.34, y + 1.0, 0.3)
  })
}
const basket = (c, x, y, z, col) => { c.lathe(x, y, z, [[0.17, 0], [0.22, 0.24], [0.23, 0.25]], m('pegboard', col), { seg: 9, two: true }); G.ball(c, x, y + 0.1, z, 0.17, 0xe8e0d0, { seg: 7, sq: 0.6 }); G.ball(c, x + 0.07, y + 0.19, z - 0.04, 0.08, 0x5a78b8, { seg: 6, sq: 0.6 }) }
export default (v = 0) => {
  const c = new Cell('laundrette', { env: 'hall', ambient: [0.052, 0.056, 0.06] })
  c.paints = [0xffffff, 0xc8ecf4, 0xfff0c8, 0xf8d8e4]
  const H = 3.2, D = 8.6, W = 4, s = v ? -1 : 1, blue = m('white', 0x3a9ac8, { gloss: 0.6 }), mt = m('metal', 0xc8ccd4, { gloss: 0.8 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('checker', v ? 0xd0e4f0 : 0xe8d8d0, { size: 1.4 }), wall: m('tile', 0xe4f0f0, { paint: true }), skirt: blue, windows: [[-2.3, 2.3], [2.3, 2.3]], wy: 0.6, wh: 1.9 })
  c.box(-W, 2.2, D - 0.02, W, 2.34, D, { z: blue }); for (const x of [-W, W - 0.02]) c.box(x, 2.2, 0, x + 0.02, 2.34, D, { X: blue, x: blue })
  // washers down one side and along the back
  for (let i = 0; i < 6; i++) washer(c, -(W - 0.34) * s, 1.7 + i * 0.72, s * Math.PI / 2, { lit: (i + v) % 3 !== 0, load: [0x5a78b8, 0xd8455a, 0x40a080][i % 3] })
  c.box(-W * s, 1.35, 1.34, -(W - 0.3) * s, 1.4, 5.66, mt, { bot: true }); for (let i = 0; i < 5; i++) G.cylCan(c, -(W - 0.14) * s, 1.4, 1.7 + i * 0.85, [0x3060c0, 0xf0a030, 0x40a060][i % 3], 0.06, 0.18)
  // stacked dryers at the back
  for (let i = 0; i < 4; i++) for (const y of [0.05, 1.08]) washer(c, -2.1 + i * 0.72, D - 0.34, Math.PI, { y, col: 0xd8dce0, lit: (i + (y > 0.5 ? 1 : 0)) % 3 === 0 })
  // the folding table, baskets, benches back to back in the middle
  F.table(c, 0.5 * s, 4.6, Math.PI / 2, { w: 2.0, d: 0.9, h: 0.9, top: m('white', 0xf4f0e4, { gloss: 0.5 }), leg: mt }); for (let i = 0; i < 3; i++) c.soft(0.5 * s - 0.2, 0.9 + i * 0.05, 4.0, 0.5 * s + 0.2, 0.95 + i * 0.05, 4.4, m('fabric', [0xf4a0b0, 0x80c0e0, 0xf4f0e8][i]), { k: 4 })
  basket(c, 0.5 * s, 0.9, 5.2, 0x3a9ac8); basket(c, -2.6 * s, 0, 6.6, 0xd8455a); basket(c, 0.9 * s, 0, 3.0, 0xf0b820)
  for (const z of [2.0, 2.65, 3.3]) F.steelChair(c, (W - 0.45) * s, z, -s * Math.PI / 2, { seat: 0xf0a830 })
  for (const z of [4.2, 4.85]) F.steelChair(c, (W - 0.45) * s, z, -s * Math.PI / 2, { seat: 0x3a9ac8 })
  F.vending(c, (W - 0.45) * s, 6.2, -s * Math.PI / 2); c.use('vending', (W - 1.35) * s, 6.2, s * Math.PI / 2)
  // change machine
  c.at((W - 0.22) * s, 7.4, -s * Math.PI / 2, () => { c.box(-0.3, 0.7, -0.22, 0.3, 1.75, 0.1, m('metal', 0xd83858, { gloss: 0.6 })); c.quad([-0.2, 1.36, 0.104], [0.4, 0, 0], [0, 0.28, 0], m('keyboard', 0xf4f0e0, { fit: [0.05, 0.35, 0.95, 0.95], e: 0.35 })); c.box(-0.12, 1.66, 0.1, 0.12, 1.71, 0.11, glow(0x40ff80, 1.4)); c.box(-0.08, 1.05, 0.1, 0.08, 1.2, 0.13, mt); c.col(-0.3, 0.7, -0.22, 0.3, 1.75, 0.12) })
  c.use('service', (W - 1.2) * s, 7.4, s * Math.PI / 2, { id: 'changecoins', price: 0, emote: 'point', sound: 'till', time: 1.5 })
  c.anchor('counter', -(W - 1.3) * s, 2.4, -s * Math.PI / 2); c.use('service', -(W - 1.15) * s, 2.42, -s * Math.PI / 2, { id: 'washload', price: 2, emote: 'point', sound: 'bubbles', time: 4 })
  F.tv(c, 2.9 * s, 2.2, D - 0.3, Math.PI, { w: 0.55, use: false }); c.box(2.6 * s - 0.0, 2.14, D - 0.55, 3.2 * s + 0.0, 2.2, D, mt, { bot: true })
  G.board(c, 'food_laundrette', W * s, 1.75, 3.2, -s * Math.PI / 2, 2.4, 'board', { e: 0.4 }); G.board(c, 'food_laundrette', 0.6 * s, 2.72, D, Math.PI, 2.6); G.board(c, 'food_laundrette', -W * s, 2.65, 3.5, s * Math.PI / 2, 2.8, 'strip', { e: 0.6 })
  F.plant(c, (W - 0.45) * s, 0.6, { h: 1.3, pot: 0xffffff })
  G.lights(c, [-1.8, 1.8], [2.2, 4.6, 7.0], H, { color: 0xf4fbff, power: 2.8, w: 0.3, d: 1.5 })
  c.npc('clerk', -1.6 * s, 3.0, -s * Math.PI / 2, { does: 'work', look: 'receptionist', route: [[-2.4 * s, 2.4], [-2.4 * s, 4.6], [-0.4 * s, 4.6], [0, 7.2]] }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 3 }); c.npc('patron', 0, 0, 0, { does: 'browse', n: 1 })
  for (const [x, z, y] of [[-2.6, 2.4, -1.57], [-0.6, 4.6, 1.57], [0.0, 7.4, 0], [1.8, 2.4, -1.57]]) c.spot('browse', x * s, z, y * s)
  return c
}
