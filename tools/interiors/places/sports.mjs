// A sports shop: team shirts on the racks, a wall of shoes, balls in bins, weights to try and a punching bag.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const bin = (c, x, z, col, seam) => {
  for (const [a, b, d, e] of [[-0.35, -0.35, 0.35, -0.31], [-0.35, 0.31, 0.35, 0.35], [-0.35, -0.31, -0.31, 0.31], [0.31, -0.31, 0.35, 0.31]]) c.box(x + a, 0, z + b, x + d, 0.62, z + e, m('pegboard', 0x8a929a), { dens: 0.4 })
  c.col(x - 0.35, 0, z - 0.35, x + 0.35, 0.85, z + 0.35)
  for (let i = 0; i < 7; i++) { const a = i * 2.4, q = i ? 0.17 : 0; G.ball(c, x + Math.sin(a) * q, 0.42 + (i % 3) * 0.09, z + Math.cos(a) * q, 0.12, i % 3 ? col : seam, { seg: 9 }) }
}
export default (v = 0) => {
  const c = new Cell('sports', { env: 'interior', ambient: [0.068, 0.068, 0.075] })
  c.paints = [0xffffff, 0xd8e4ff, 0xffe4c8, 0xd8f4d8]
  const H = 3.4, D = 9.4, W = 4.8, s = v ? -1 : 1, blue = m('white', 0x1f4a98, { gloss: 0.6 }), yl = m('white', 0xf8bc28, { gloss: 0.6 }), mt = m('metal', 0xc8ccd4, { gloss: 0.8 })
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('planks', v ? 0xc89050 : 0xd8a868), wall: m('plaster', 0xe8ecf4, { paint: true }), skirt: blue, windows: [[-2.7, 2.6], [2.7, 2.6]] })
  for (const x of [-W, W - 0.02]) { c.box(x, 2.45, 0, x + 0.02, 2.6, D, { X: blue, x: blue }); c.box(x, 2.3, 0, x + 0.02, 2.38, D, { X: yl, x: yl }) }
  // court lines on the floor
  for (const [a, b, d, e] of [[-1.5, 2.2, 1.5, 2.25], [-1.5, 5.6, 1.5, 5.65], [-1.52, 2.2, -1.47, 5.65], [1.47, 2.2, 1.52, 5.65]]) c.box(a, 0.001, b, d, 0.004, e, m('white', 0xf4f4f0), { dens: 0.3 })
  // racks of shirts in the middle
  for (const [x, z] of [[-1.2, 3.1], [1.0, 3.1], [-1.2, 4.9]]) c.item('f_clothes', x * s, z, 0)
  // shoes on shelves along one wall, bench to try them on
  for (const [j, y] of [1.0, 1.45, 1.9].entries()) { c.box(-W * s, y - 0.03, 1.8, -(W - 0.3) * s, y, 5.2, m('white', 0xf8f8f8), { bot: true, dens: 0.4 }); for (let i = 0; i < 7; i++) { const col = [0xf4f4f4, 0xe0405a, 0x2a2a30, 0x30a8a0, 0xf8c040, 0x3060c0][(i + j * 2) % 6]; for (const d of [0, 0.13]) G.capsule(c, -(W - 0.16) * s, y, 2.0 + i * 0.46 + d, 0.26, 0.055, col, { yaw: 0, sq: 0.8 }) } }
  c.item('shp_bench', -(W - 1.15) * s, 3.4, 0); for (const z of [2.9, 3.9]) c.seat(-(W - 1.15) * s, z, -s * Math.PI / 2, 'bench', { exit: [-(W - 1.9) * s, z] })
  // balls
  bin(c, -(W - 0.55) * s, 6.3, 0xe87828, 0xc85a18); bin(c, -(W - 1.4) * s, 6.6, 0xf4f4f0, 0x2a2a2e); bin(c, -(W - 0.55) * s, 7.2, 0xd8e838, 0xf0f8a0)
  // the gym corner: dumbbell rack and a hanging bag
  c.at((W - 0.45) * s, 3.0, -s * Math.PI / 2, () => { for (const y of [0.35, 0.75]) { c.box(-0.9, y - 0.03, -0.22, 0.9, y, 0.22, m('metal', 0x2a2a30), { bot: true }); for (let i = 0; i < 5; i++) { const x = -0.7 + i * 0.35; c.bar([x, y + 0.07, -0.13], [x, y + 0.07, 0.13], 0.018, mt, 5); for (const d of [-0.13, 0.13]) c.bar([x, y + 0.07, d - 0.035], [x, y + 0.07, d + 0.035], 0.07, m('rubber', i % 2 ? 0x2a2a2e : 0x2a4a9a), 8) } } for (const a of [-0.88, 0.88]) c.box(a - 0.03, 0, -0.2, a + 0.03, 0.75, 0.2, m('metal', 0x2a2a30)); c.col(-0.9, 0, -0.22, 0.9, 0.9, 0.22) })
  c.use('weights', (W - 1.25) * s, 3.0, s * Math.PI / 2)
  c.bar([(W - 0.8) * s, 1.75, 5.2], [(W - 0.8) * s, H, 5.2], 0.008, mt, 4); c.lathe((W - 0.8) * s, 0.65, 5.2, [[0.002, 0], [0.19, 0.03], [0.2, 0.5], [0.19, 1.05], [0.05, 1.12]], m('vinyl', 0xb82838), { seg: 12 }); c.col((W - 0.8) * s - 0.2, 0.6, 5.0, (W - 0.8) * s + 0.2, 1.8, 5.4)
  c.use('bag', (W - 1.45) * s, 5.2, s * Math.PI / 2)
  // tennis rackets on the wall, a hoop
  for (let i = 0; i < 4; i++) { const z = 6.3 + i * 0.42; c.at((W - 0.04) * s, z, -s * Math.PI / 2, () => { const ring = []; for (let k = 0; k <= 10; k++) ring.push([Math.cos(k * 0.628) * 0.14, 1.75 + Math.sin(k * 0.628) * 0.18, 0]); for (let k = 0; k < 10; k++) c.bar(ring[k], ring[k + 1], 0.012, m('white', [0xe0405a, 0x30a8a0, 0xf8c040, 0x3060c0][i]), 4); c.bar([0, 1.57, 0], [0, 1.2, 0], 0.022, m('white', 0x2a2a2e), 5); c.quad([-0.11, 1.62, -0.005], [0.22, 0, 0], [0, 0.27, 0], m('vent', 0xe8e8e8), { dens: 0.2 }) }) }
  c.at(2.6 * s, D - 0.02, Math.PI, () => { c.box(-0.55, 2.35, 0, 0.55, 3.05, 0.04, m('white', 0xf4f4f4)); c.box(-0.18, 2.45, 0.04, 0.18, 2.7, 0.045, m('white', 0xd83030)); const ring = []; for (let k = 0; k <= 12; k++) ring.push([Math.cos(k * 0.5236) * 0.22, 2.45, 0.27 + Math.sin(k * 0.5236) * 0.22]); for (let k = 0; k < 12; k++) c.bar(ring[k], ring[k + 1], 0.012, m('white', 0xf06820), 4); for (let k = 0; k < 12; k += 2) c.bar(ring[k], [ring[k][0] * 0.55, 2.12, 0.27 + (ring[k][2] - 0.27) * 0.55], 0.004, m('white', 0xffffff), 3) })
  F.counter(c, -1.5 * s, 7.7, 0.6 * s, 7.7, { h: 1.05, d: 0.65, top: yl, front: blue })
  G.service(c, { x: -0.7 * s, z: 7.7, shop: 'sports', clerk: 'clerk', look: 'gym', tillAt: [0.2 * s, 1.05, 7.75], route: [[-0.7 * s, 8.45], [0.4 * s, 8.45]] })
  for (const x of [-3.3, -1.3, 0.7]) F.shelf(c, x * s, D - 0.18, Math.PI, { w: 1.55, h: 2.1, tile: 'boxes', tint: [0xc0d0ff, 0xffe0a0, 0xd0f0d0][(x * 3 + 9 + v) % 3 | 0] ?? 0xffffff, mat: blue })
  G.board(c, 'food_sports', -W * s, 2.95, 3.6, s * Math.PI / 2, 2.6); G.board(c, 'food_sports', -W * s, 1.75, 8.1, s * Math.PI / 2, 2.0, 'board', { e: 0.3 }); G.board(c, 'food_sports', -0.4 * s, 2.75, D, Math.PI, 3.0, 'strip')
  G.lights(c, [-2.4, 2.4], [2.0, 4.6, 7.4], H, { power: 4.4, color: 0xf8faff })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 1 })
  for (const [x, z, y] of [[-0.1, 3.1, -1.57], [2.4, 3.1, -1.57], [-3.0, 2.2, -1.57], [0.6, 5.8, 3.14], [3.3, 7.0, 1.57], [-2.6, 7.6, 3.14]]) c.spot('browse', x * s, z, y * s)
  return c
}
