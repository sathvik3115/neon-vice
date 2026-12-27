// A card and wheel room: roulette, two half-moon tables, a row of fruit machines and the cashier behind bars.
import { Cell, glow } from '../kit.mjs'
import { shell, board, poster, lights, seat, m, F, wood, desk, slot } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('casino', { env: 'interior', ambient: [0.085, 0.062, 0.055], sheet: 1024, density: 8 })
  const H = 3.8, dk = wood(0x3a1c10), gold = m('metal', 0xd8b050, { gloss: 0.9 }), felt = m('fabric', 0x1c6a44)
  shell(c, 11.4, 12, H, { floor: m('carpetdeco', 0x6a1828), ceil: m('plaster', 0x2a1c20), walls: m('plaster', 0x7a2838, { paint: true }), skirt: dk, dado: dk, cornice: gold, win: 0x3a1c10, blinds: 0.85, door: { w: 1.8 } })
  c.paints = [0xffffff, 0xb0c8b8, 0xb8b0d0]
  // roulette: a long table with its wheel at the far end
  c.box(-3.6, 0.55, 4.2, -1.8, 0.78, 7.2, dk); c.quad([-3.55, 0.782, 4.25], [0, 0, 2.9], [1.7, 0, 0], c.pm('town_felt', 0xffffff, { fit: true }), { dens: 1 })
  for (const [a, b] of [[-3.6, 4.2], [-1.8, 4.2], [-3.6, 7.2], [-1.8, 7.2]]) c.cb(a < -2 ? a + 0.12 : a - 0.12, 0, b < 5 ? b + 0.12 : b - 0.12, 0.14, 0.55, 0.14, dk)
  c.lathe(-2.7, 0.78, 6.6, [[0.56, 0], [0.58, 0.1], [0.5, 0.12]], dk, { seg: 20 }); c.disc(-2.7, 0.9, 6.6, 0.5, c.pm('town_wheel'), { seg: 24 }); c.lathe(-2.7, 0.9, 6.6, [[0.09, 0], [0.04, 0.09], [0.015, 0.16]], gold)
  for (let i = 0; i < 14; i++) c.cyl(-3.3 + (i % 5) * 0.28, 0.79, 4.5 + (i % 3) * 0.5, 0.035, 0.015 + (i % 4) * 0.012, m('white', [0xd02030, 0x2050c0, 0x208050, 0x111111][i % 4], { gloss: 0.8 }), { seg: 7 })
  c.col(-3.6, 0, 4.2, -1.8, 0.8, 7.2)
  c.use('service', -4.25, 5.2, Math.PI / 2, { id: 'roulette', price: 20, emote: 'point', time: 4, sound: 'click', win: [0.47, 2] })
  c.npc('clerk', -1.25, 6.4, -Math.PI / 2, { does: 'serve', route: [[-1.25, 6.4], [-1.25, 5.6]] })
  for (const z of [4.8, 5.7]) seat(c, 't_chair', -4.3, z + 0.4, Math.PI / 2, { back: true })
  // two half-moon card tables
  for (const [x, z] of [[2.0, 4.0], [2.0, 7.4]]) {
    c.lathe(x, 0, z, [[0.3, 0], [0.09, 0.1], [0.08, 0.7]], gold)
    c.disc(x, 0.79, z, 0.85, felt, { seg: 20 }); c.lathe(x, 0.72, z, [[0.8, 0], [0.9, 0.04], [0.87, 0.1], [0.83, 0.075]], dk, { seg: 20 }); c.col(x - 0.85, 0, z - 0.85, x + 0.85, 0.82, z + 0.85)
    for (let i = 0; i < 4; i++) c.box(x - 0.5 + i * 0.3, 0.795, z - 0.45, x - 0.42 + i * 0.3, 0.8, z - 0.33, m('white', 0xf4f4f0))
    for (const a of [-2.2, -3.14, -4.08]) { const sx = x + Math.sin(a) * 1.35, sz = z + Math.cos(a) * 1.35; F.stool(c, sx, sz, a + Math.PI, { seat: 0x7a1a24, h: 0.7 }) }
    c.npc('clerk', x, z + 1.25, Math.PI, { does: 'serve', route: [[x, z + 1.25], [x + 0.4, z + 1.25]] })
  }
  c.npc('patron', 0, 0, 0, { does: 'drink', n: 5 })
  // fruit machines
  for (let i = 0; i < 6; i++) { slot(c, 5.3, 2.4 + i * 1.1, -Math.PI / 2, { col: i % 2 ? 0x1a3a7a : 0x8a1a24 }); if (i % 2 === 0) F.stool(c, 4.45, 2.4 + i * 1.1, Math.PI / 2, { seat: 0x222226 }) }
  c.use('service', 4.4, 3.5, Math.PI / 2, { id: 'slots', price: 2, emote: 'point', time: 3, sound: 'till', win: [0.12, 6] })
  // cashier's cage
  c.box(-5.7, 0, 9.6, -2.0, 1.1, 10.2, dk, { col: true }); c.box(-5.7, 1.1, 9.5, -2.0, 1.15, 10.3, gold, { bot: true })
  for (let x = -5.6; x <= -2.05; x += 0.14) if (Math.abs(x + 3.85) > 0.35) c.bar([x, 1.15, 9.9], [x, 2.6, 9.9], 0.012, gold, 4)
  c.box(-5.7, 2.6, 9.8, -2.0, 2.72, 10.0, gold, { bot: true }); c.col(-5.7, 1.1, 9.8, -2.0, 2.7, 10.0)
  board(c, 'town_sign4', 0, -3.85, 3.15, 12, Math.PI, 2.6, { e: 0.8 }); F.shelf(c, -4.8, 11.75, Math.PI, { w: 1.6, h: 2.0, tile: 'boxes', mat: dk })
  c.anchor('counter', -3.85, 9.0, 0); c.use('atm', 0.9, 11.2, 0); F.atm(c, 0.9, 11.7, Math.PI)
  c.npc('clerk', -3.85, 10.8, Math.PI, { does: 'serve', route: [[-3.85, 10.8], [-3.0, 10.8]] }); c.npc('guard', 2.6, 11.2, Math.PI, { does: 'stand', look: 'security' })
  for (const [x, z] of [[-2.7, 5.6], [2.0, 4.0], [2.0, 7.4]]) c.pendant(x, z, H, 1.5, { shade: 0x2a6a4a, power: 9, r: 0.36, color: 0xffd890 })
  for (const [x, z] of [[0, 2], [-4, 2], [4, 1.4], [0, 9.6], [-3.6, 9]]) c.down(x, z, H, { power: 4.5 })
  poster(c, 'town_post2', 1, 3.6, 2.0, 12, Math.PI, 1.0, 1.0, { frame: 0xc9a24e }); F.plant(c, 5.1, 11.4, { h: 2, pot: 0xc9a24e }); F.plant(c, -5.2, 0.6, { h: 1.8, pot: 0xc9a24e })
  for (const [x, z] of [[0, 2.4], [-0.6, 4.0], [0, 9.0], [3.6, 9.4], [-4.6, 8.2], [0.2, 6]]) c.spot('walk', x, z)
  return c
}
