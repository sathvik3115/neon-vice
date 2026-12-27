// A tattoo parlour: black and red, flash sheets on every wall, the artist at the couch, a counter with the books.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, DEEP, m, F, wood, desk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('tattoo', { env: 'interior', ambient: [0.05, 0.04, 0.045], paints: DEEP })
  const H = 3.1, red = m('metal', 0x8a1a24, { gloss: 0.6 }), blk = m('vinyl', 0x222226), st = m('metal', 0x9aa0a8, { gloss: 0.8 })
  shell(c, 7.4, 8.4, H, { floor: m('planks', 0x4a3428), walls: wall(0x8a3a40), ceil: m('plaster', 0x3a3236), skirt: wood(0x1a1210), win: 0x222222, blinds: 0.4 })
  for (const [z, k] of [[2.2, 0], [3.5, 0], [4.8, 0]]) poster(c, 'town_post3', 0, -3.7, 1.75, z, Math.PI / 2, 1.0, 1.0, { frame: 0xc9a24e })
  for (const z of [2.6, 4.2]) poster(c, 'town_post3', 0, 3.7, 1.8, z, -Math.PI / 2, 0.8, 0.8, { frame: 0x111111 })
  board(c, 'town_sign3', 0, 0, 2.5, 8.4, Math.PI, 2.6, { e: 1.0 })
  c.neon([[-3.6, 2.9, 8.38], [3.6, 2.9, 8.38]], 0xff3060, { out: [0, 0, -1], power: 1 })
  desk(c, -3.7, -1.4, 3.6, { front: m('panel', 0x2a2024), top: wood(0x3a2418) }); c.item('t_papers', -2.3, 3.6, 0.4, { y: 1.05, s: 0.8 }); F.till(c, -3.0, 1.05, 3.6, Math.PI)
  c.anchor('counter', -2.4, 2.7, 0); c.npc('clerk', -2.8, 4.4, Math.PI, { does: 'serve', route: [[-2.8, 4.4], [-2.0, 4.4], [-3.3, 4.4]] })
  G.row(c, 't_sofa', 3.15, 2.0, -Math.PI / 2, { n: 3, pitch: 0.52, kind: 'sofa', tint: 0x7a2a30 })
  // two stations: couch, stool, tray of inks, lamp
  for (const [x, z, s] of [[-2.3, 6.6, 1], [1.8, 6.4, -1]]) {
    c.at(x, z, 0, () => {
      for (const [a, b] of [[-0.3, -0.8], [0.3, -0.8], [-0.3, 0.8], [0.3, 0.8]]) c.bar([a, 0, b], [a, 0.55, b], 0.025, st)
      c.soft(-0.36, 0.52, -0.95, 0.36, 0.68, 0.95, blk, { k: 8 }); c.soft(-0.22, 0.66, -0.9, 0.22, 0.78, -0.55, blk, { k: 3 }); c.col(-0.36, 0, -0.95, 0.36, 0.66, 0.95)
    })
    const tx = x + s * 0.95
    c.box(tx - 0.2, 0.7, z - 0.25, tx + 0.2, 0.74, z + 0.25, st, { bot: true }); c.bar([tx, 0, z], [tx, 0.7, z], 0.03, st)
    for (let i = 0; i < 8; i++) c.lathe(tx - 0.12 + (i % 4) * 0.08, 0.74, z - 0.08 + Math.floor(i / 4) * 0.12, [[0.025, 0], [0.025, 0.05], [0.012, 0.07]], m('white', [0x111111, 0xc02030, 0x2050a0, 0x208050, 0xe0b020, 0x702080, 0xe06020, 0xf0f0f0][i], { gloss: 0.9 }), { seg: 6 })
    F.stool(c, x - s * 0.75, z - 0.3, 0, { seat: 0x222226, h: 0.6 }); c.floorLamp(x + s * 0.9, z + 0.9, { h: 1.5, power: 3.2, shade: 0x222222, color: 0xfff0d0 })
    c.npc('worker', x - s * 0.75, z - 0.3, s * Math.PI / 2, { does: 'work', look: 'shopkeeper' })
  }
  c.npc('patient', -2.3, 6.6, 0, { does: 'lie', bedY: 0.7 }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 2 })
  F.shelf(c, 0, 8.25, Math.PI, { w: 1.2, h: 1.6, tile: 'boxes', mat: wood(0x1a1210) }); F.plant(c, 3.3, 7.9, { h: 1.6, pot: 0x222222 }); F.vending(c, 3.2, 0.7, -Math.PI / 2)
  c.pendant(-2.3, 6.6, H, 0.4, { shade: red.name === 'metal' ? 0x8a1a24 : 0, power: 4, color: 0xffd8b0 }); c.pendant(1.8, 6.4, H, 0.4, { shade: 0x222222, power: 4, color: 0xffd8b0 }); c.down(0, 2.2, H, { power: 4 }); c.down(-2.6, 2.4, H, { power: 4 }); c.down(2.6, 4.2, H, { power: 3 })
  c.use('service', 0.0, 5.8, 0, { id: 'tattoo', price: 40, emote: 'handsup', time: 3.5 })
  for (const [x, z] of [[0, 2.0], [0.4, 3.4], [-0.2, 4.6], [3.0, 5.4]]) c.spot('walk', x, z)
  return c
}
