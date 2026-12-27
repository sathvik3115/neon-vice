// A hardware store: pegboard of tools, aisles of boxed fittings, paint in stacks, lumber, a ladder and the key cutter.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const PAINT = [0xd83a30, 0x2a6ac0, 0xf0b820, 0x2a8a4a, 0xf4f4f0, 0x6a3a90]
function ladder(c, x, z, yaw, h = 2.1) {
  c.at(x, z, yaw, () => { const al = m('metal', 0xc8ccd0, { gloss: 0.8 }); for (const a of [-0.24, 0.24]) { c.bar([a, 0, 0.35], [a * 0.7, h, 0], 0.022, al, 5); c.bar([a, 0, -0.35], [a * 0.7, h, 0], 0.018, al, 5) } for (let i = 1; i < 7; i++) { const t = i / 7.4; c.cb(0, t * h - 0.012, 0.35 * (1 - t), 0.46 - t * 0.14, 0.022, 0.09, al) } c.cb(0, h - 0.02, 0, 0.38, 0.03, 0.16, m('white', 0xd83a30)); c.col(-0.28, 0, -0.38, 0.28, 1.4, 0.38) })
}
export default (v = 0) => {
  const c = new Cell('hardware', { env: 'hall', ambient: [0.062, 0.058, 0.05] })
  c.paints = [0xffffff, 0xf0e0c0, 0xd8e4d0, 0xe0e0e8]
  const H = 3.5, D = 9, W = 4.4, s = v ? -1 : 1, mt = m('metal', 0x8a98a0, { gloss: 0.5 }), org = m('white', 0xd86a1a, { gloss: 0.5 }), dk = wood(0x5a4028)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: c.pm('srf_concrete', 0xe0dcd4, { size: 2.6 }), wall: m('brick', 0xd8ccb8, { paint: true }), ceil: m('metal', 0x8a9298, { size: 2 }), skirt: org, windows: [[-2.5, 2.3], [2.5, 2.3]] })
  // the tool wall
  c.picture(-W * s, 1.7, 3.4, s * Math.PI / 2, 3.6, 1.5, 'pegboard', { frame: 0x5a4028 }); for (const z of [2.45, 4.35]) G.board(c, 'food_hardware', -(W - 0.05) * s, 1.72, z, s * Math.PI / 2, 1.7, 'board', { e: 0.15, frame: null })
  c.box(-W * s, 0, 1.6, -(W - 0.4) * s, 0.85, 5.2, m('panel', 0xa87a48)); c.col(Math.min(-W * s, -(W - 0.4) * s), 0, 1.6, Math.max(-W * s, -(W - 0.4) * s), 0.9, 5.2)
  for (let i = 0; i < 12; i++) c.cb(-(W - 0.2) * s, 0.85, 1.85 + i * 0.29, 0.22, 0.12, 0.2, m('white', [0x2a6ac0, 0xf0b820, 0xd83a30][i % 3]))
  // two aisles of boxed fittings, double sided
  for (const x of [-1.2, 1.1]) { F.gondola(c, x * s, 3.9, Math.PI / 2, { w: 3.0, h: 1.6, tiles: x < 0 ? ['boxes', 'cans'] : ['cans', 'boxes'] }) }
  // paint in stacks by the other wall, and shelves of it
  for (const [i, z] of [1.7, 3.3, 4.9].entries()) F.shelf(c, (W - 0.19) * s, z, -s * Math.PI / 2, { w: 1.55, h: 2.2, tile: 'boxes', tint: [0xc8b898, 0xa8c0d0, 0xd0c8b0][(i + v) % 3], mat: mt })
  c.at((W - 1.1) * s, 6.4, 0, () => { for (let k = 0; k < 3; k++) for (let i = 0; i < 3 - k; i++) for (let j = 0; j < 2; j++) G.cylCan(c, -0.32 + i * 0.3 + k * 0.15, k * 0.29, -0.14 + j * 0.28, PAINT[(i + j * 2 + k * 3 + v) % 6], 0.13, 0.28); c.col(-0.5, 0, -0.3, 0.5, 0.8, 0.3) })
  // lumber and pipes against the back wall, a ladder, a barrow of nails
  c.at(-2.6 * s, D - 0.25, 0, () => { c.box(-1.3, 0, -0.2, 1.3, 0.12, 0.2, dk); for (let i = 0; i < 14; i++) c.box(-1.25 + i * 0.18, 0.12, -0.13 + (i % 3) * 0.05, -1.1 + i * 0.18, 2.2 + ((i * 7) % 5) * 0.12, -0.06 + (i % 3) * 0.05, wood([0xd8a868, 0xc89050, 0xe0bc80][i % 3])); c.col(-1.3, 0, -0.25, 1.3, 2.6, 0.25) })
  for (let i = 0; i < 6; i++) c.bar([(-0.9 + i * 0.13) * s, 0.02, D - 0.35], [(-0.88 + i * 0.13) * s, 2.3 - (i % 3) * 0.2, D - 0.06], 0.03, m('metal', i % 2 ? 0xb87040 : 0x9aa0a8, { gloss: 0.8 }), 6)
  ladder(c, 0.3 * s, D - 0.55, 0.25)
  for (const [i, x] of [-2.9, -2.2].entries()) { c.lathe(x * s, 0, 6.6, [[0.25, 0], [0.28, 0.45], [0.29, 0.47]], m('metal', 0x6a7078), { seg: 10, two: true }); for (let k = 0; k < 8; k++) c.bar([x * s + Math.sin(k) * 0.15, 0.3, 6.6 + Math.cos(k * 2) * 0.15], [x * s + Math.sin(k) * 0.22, 0.85 + (k % 3) * 0.1, 6.6 + Math.cos(k * 2) * 0.22], 0.016, wood(0xc8a060), 4) }
  c.col(-3.2 * s - 0.0, 0, 6.3, -3.2 * s + 0.001, 0.8, 6.9)
  // counter with the key cutter
  F.counter(c, 1.7 * s, 7.6, 3.6 * s, 7.6, { h: 1.05, d: 0.65, top: m('wood', 0x8a5a34, { gloss: 0.5 }), front: m('panel', 0xd86a1a) })
  c.cb(3.2 * s, 1.05, 7.6, 0.34, 0.18, 0.26, m('metal', 0x2a6ac0, { gloss: 0.7 })); c.lathe(3.2 * s, 1.23, 7.6, [[0.07, 0], [0.07, 0.04]], G.st, { seg: 10 })
  for (let i = 0; i < 18; i++) { const x = (1.95 + (i % 9) * 0.19) * s, y = 2.0 + (i > 8 ? 0.22 : 0); c.cb(x, y, D - 0.02, 0.04, 0.13, 0.01, m('metal', 0xf0c860, { gloss: 1 })); c.disc(x, y + 0.14, D - 0.02, 0.001, G.st) }
  G.service(c, { x: 2.3 * s, z: 7.6, shop: 'hardware', clerk: 'clerk', look: 'mechanic', tillAt: [1.95 * s, 1.05, 7.65], route: [[2.3 * s, 8.4], [3.3 * s, 8.4]] })
  c.use('service', 3.2 * s, 6.75, 0, { id: 'keycopy', price: 3, emote: 'point', sound: 'metal', time: 3 })
  G.board(c, 'food_hardware', -1.0 * s, 2.95, D, Math.PI, 2.4); G.board(c, 'food_hardware', 2.7 * s, 2.75, D, Math.PI, 2.2, 'strip', { e: 0.5 })
  G.lights(c, [-2.2, 2.2], [2.0, 4.4, 6.8], H - 0.3, { power: 4.6, color: 0xf4f8ff, w: 0.35, d: 1.6 }); for (const x of [-2.2, 2.2]) for (const z of [2.0, 4.4, 6.8]) c.bar([x, H - 0.3, z], [x, H, z], 0.01, mt, 4)
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); for (const [x, z, y] of [[-2.4, 2.6, -1.57], [0.0, 3.6, 1.57], [2.4, 3.2, 1.57], [-0.1, 5.0, -1.57], [2.4, 5.4, 1.57], [-2.4, 4.8, -1.57]]) c.spot('browse', x * s, z, y * s)
  return c
}
