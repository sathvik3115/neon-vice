// A jeweller's: glass cases lit from above, velvet, a mirror wall, the safe in the back and a guard by the door.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const gold = m('metal', 0xf0c060, { gloss: 1 }), silver = m('metal', 0xe4e8f0, { gloss: 1 })
// a display case with rings, watches and chains on velvet under a glass rim
function showcase(c, x, z, yaw, velvet, k) {
  c.at(x, z, yaw, () => {
    const w = 1.5, body = m('wood', 0x3a2418, { gloss: 0.7 })
    c.box(-w / 2, 0, -0.32, w / 2, 0.78, 0.32, body, { col: true }); c.box(-w / 2 + 0.03, 0.78, -0.29, w / 2 - 0.03, 0.8, 0.29, { side: m('fabric', velvet), top: m('fabric', velvet) })
    for (const [a, b] of [[-w / 2, -w / 2 + 0.025], [w / 2 - 0.025, w / 2]]) for (const d of [-0.32, 0.3]) c.box(a, 0.78, d, b, 1.0, d + 0.02, G.st)
    for (const d of [-0.32, 0.3]) c.box(-w / 2, 0.98, d, w / 2, 1.0, d + 0.02, G.st, { bot: true }); for (const a of [-w / 2, w / 2 - 0.02]) c.box(a, 0.98, -0.32, a + 0.02, 1.0, 0.32, G.st, { bot: true })
    for (let i = 0; i < 12; i++) {
      const X = -0.6 + (i % 6) * 0.24, Z = i < 6 ? -0.13 : 0.11, mt = (i + k) % 3 ? gold : silver
      if ((i + k) % 4 === 0) { c.cb(X, 0.8, Z, 0.07, 0.02, 0.11, m('white', 0x141418)); c.disc(X, 0.823, Z, 0.03, mt, { seg: 9 }) } else if ((i + k) % 4 === 1) { for (let j = 0; j < 10; j++) G.ball(c, X + Math.cos(j * 0.628) * 0.07, 0.8, Z + Math.sin(j * 0.628) * 0.055, 0.009, 0xf4f0e8, { seg: 4 }) } else { c.lathe(X, 0.8, Z, [[0.016, 0], [0.028, 0.012], [0.016, 0.024]], mt, { seg: 9, dens: 0.3 }); G.ball(c, X, 0.822, Z + 0.02, 0.009, [0xd03060, 0x60a0f0, 0x40c080, 0xf4f8ff][(i + k) % 4], { seg: 4 }) }
    }
  })
}
export default (v = 0) => {
  const c = new Cell('jeweller', { env: 'interior', ambient: [0.04, 0.036, 0.045] })
  c.paints = [0xffffff, 0xc8d4ff, 0xffd8d0, 0xd0f0e0]
  const H = 3.2, D = 7.6, W = 3.8, s = v ? -1 : 1, velvet = v ? 0x1a3a6a : 0x5a1430, dk = wood(0x3a2418)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: m('marble', v ? 0xb8b0a8 : 0x8a8490, { gloss: 0.9 }), wall: m('panel', v ? 0x8aa0c0 : 0xa87888, { paint: true }), ceil: m('plaster', 0xf0e8dc), skirt: dk, windows: [[-2.3, 1.8], [2.3, 1.8]], door: 1.3, frame: 0xc9a24e })
  c.box(-W, 2.5, D - 0.02, W, 2.56, D, { z: gold })
  // cases: a row across with a gap, and one along the side
  showcase(c, -1.7 * s, 4.7, Math.PI, velvet, 0); showcase(c, -0.15 * s, 4.7, Math.PI, velvet, 1); showcase(c, 1.4 * s, 4.7, Math.PI, velvet, 2)
  showcase(c, -(W - 0.34) * s, 2.3, s * Math.PI / 2, velvet, 3); showcase(c, -(W - 0.34) * s, 3.85, s * Math.PI / 2, velvet, 5)
  F.till(c, 2.45 * s, 0.95, 4.75, 0); c.box(2.15 * s - 0.0, 0, 4.4, 2.15 * s + 0.6 * s, 0.95, 5.05, dk, { col: true })
  G.service(c, { x: -0.3 * s, z: 4.7, shop: 'jeweller', clerk: 'clerk', look: 'receptionist', route: [[-0.3 * s, 5.5], [-1.7 * s, 5.5], [1.2 * s, 5.5]], anchor: 0.95 })
  // the wall behind: mirrors, the safe, watches on stands in niches
  for (const x of [-2.3, 0, 2.3]) { c.box(x - 0.62, 0.95, D - 0.3, x + 0.62, 1.0, D, dk, { bot: true }); c.picture(x, 1.85, D, Math.PI, 1.0, 1.2, 'marble', { tint: 0x5a6a86, frame: 0xc9a24e, e: 0.12 }); for (let i = 0; i < 4; i++) { c.cb(x - 0.42 + i * 0.28, 1.0, D - 0.15, 0.1, 0.19, 0.04, m('fabric', velvet)); c.disc(x - 0.42 + i * 0.28, 1.14, D - 0.125, 0.001, gold); G.ball(c, x - 0.42 + i * 0.28, 1.11, D - 0.11, 0.032, i % 2 ? 0xf0c060 : 0xd8dce4, { seg: 6, sq: 0.9 }) } c.down(x, D - 0.45, H, { power: 2.8, cone: 2 }) }
  c.at((W - 0.45) * s, D - 0.75, -s * Math.PI / 2, () => { c.box(-0.45, 0, -0.38, 0.45, 1.25, 0.36, m('metal', 0x3a4448, { gloss: 0.7 }), { col: true }); c.lathe(0, 0.55, 0.36, [[0.11, 0], [0.11, 0.02]], G.st, { seg: 14 }); c.disc(0, 0.7, 0.385, 0.09, m('clock', 0xd0d4d8)); c.bar([0.17, 0.62, 0.4], [0.32, 0.72, 0.4], 0.018, G.st, 5) })
  // spotlights over every case, a mirrored column, two chairs for the customers
  for (const x of [-1.7, -0.15, 1.4]) c.down(x * s, 4.35, H, { power: 3.6, cone: 2.5, color: 0xfff2dc }); for (const z of [2.3, 3.85]) c.down(-(W - 0.6) * s, z, H, { power: 3, cone: 2.5, color: 0xfff2dc })
  F.armchair(c, (W - 0.75) * s, 2.0, -s * Math.PI / 2, { col: v ? 0x2a3a6a : 0x6a2038 }); c.floorLamp((W - 0.4) * s, 3.1, { power: 2.8 }); F.plant(c, (W - 0.45) * s, 0.55, { h: 1.3, pot: 0x222228 })
  G.board(c, 'food_jeweller', 0, 2.85, D, Math.PI, 2.2); G.board(c, 'food_jeweller', (W - 0.001) * s, 2.05, 3.6, -s * Math.PI / 2, 2.0, 'board', { e: 0.4 }); G.board(c, 'food_jeweller', -W * s, 2.45, 3.1, s * Math.PI / 2, 2.2, 'strip', { e: 0.35 })
  F.rug(c, 0, 2.4, 0, 2.6, 2.0, 'carpetdeco', v ? 0x8aa0d8 : 0xd88aa0)
  G.lights(c, [-1.8, 1.8], [2.0, 6.0], H, { power: 2.4, color: 0xfff0e0, w: 0.5, d: 0.5 })
  c.npc('guard', 1.9 * s, 1.1, Math.PI * (v ? 0.75 : -0.75), { does: 'work' }); c.npc('patron', 0, 0, 0, { does: 'browse', n: 2 })
  for (const [x, z, y] of [[-1.7, 4.0, 0], [1.4, 4.0, 0], [-2.7, 2.3, -1.57], [-2.7, 3.85, -1.57], [0, 3.0, 0]]) c.spot('browse', x * s, z, y * s)
  return c
}
