// A small radio station: reception with a sofa, and behind the big window the studio on air: the desk with its
// sliders, microphones on arms, turntables, tape machines, foam on the walls and the red lamp.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { board, poster, lights, seat, wall, DEEP, m, F, wood, desk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('radiostudio', { env: 'interior', ambient: [0.08, 0.072, 0.08], paints: DEEP })
  const H = 3.2, sk = wood(0x3a2418), foam = m('carpet', 0x34343e), W = wall(0xc8a878), br = m('metal', 0x9aa0a8, { gloss: 0.8 }), blk = m('white', 0x1c1c20, { gloss: 0.4 })
  c.level(0, -4.6, 0, 4.6, 10.6)
  c.suite(H, [[-4.6, 0, 4.6, 4.8, { floor: m('carpet', 0x8a4a3a), ceil: m('ceiltile'), wall: W, skirt: sk }], [-4.6, 5.0, 4.6, 10.6, { floor: m('carpet', 0x3a3a4a), ceil: m('ceiltile', 0x8a8a90), wall: foam, skirt: sk }]],
    [[0, -0.05, 1.5, { h: 2.4, frame: null }], [3.3, 4.9, 1.0, { frame: sk }], [-0.9, 4.9, 4.4, { h: 1.3, y: 1.05, frame: m('metal', 0x8a9098) }]])
  F.entrance(c, { w: 1.5, h: 2.4, frame: 0x8a9098 }); c.anchor('entry', 0, 1.3)
  c.col(-3.1, 1.05, 4.86, 1.3, 2.35, 4.94)   // the pane of the studio window: the camera does not pass through it
  for (const x of [-2.8, 2.8]) c.window(x, 0, 0, 2.0, 1.4, 1.0, { frame: 0x3a2418, blinds: 0.45, power: 6 })
  // reception
  desk(c, -4.6, -2.4, 2.9, { front: m('panel', 0x5a3420) }); F.phone(c, -3.6, 1.05, 2.9, 0); F.computer(c, -4.0, 1.05, 2.95, 0)
  c.npc('receptionist', -3.5, 3.7, Math.PI, { does: 'serve', look: 'receptionist', route: [[-3.5, 3.7], [-2.8, 3.7]] })
  G.row(c, 't_sofa', 3.9, 2.0, -Math.PI / 2, { n: 3, pitch: 0.5, kind: 'sofa', tint: 0x3a7a8a, s: 0.74 }); c.item('pol_lowtable', 2.7, 2.0, Math.PI / 2, { s: 0.7 })
  for (const [i, x] of [[2, 1.6], [0, -1.6]]) poster(c, 'town_post1', i, x, 1.75, 0.02, 0, 0.6, 0.8, { frame: 0x222222 })
  poster(c, 'town_post2', 3, -4.6, 1.8, 1.4, Math.PI / 2, 0.9, 0.9); board(c, 'town_sign5', 0, 3.3, 2.75, 4.8, Math.PI, 1.0, { e: 1.6, frame: 0x222222 }); c.light(3.3, 2.7, 4.6, { size: [0.6, 0.15], color: 0xff3020, power: 1.5, range: 4 })
  c.anchor('counter', -3.2, 2.0, 0); c.use('service', -2.8, 2.0, 0, { id: 'request', price: 0, emote: 'point', time: 2 })
  F.plant(c, 4.2, 4.3, { h: 1.6 }); c.item('t_cooler', -4.2, 4.3, Math.PI / 2)
  lights(c, H, [-2.3, 2.3], [2.3], { power: 4.6 })
  // the studio: a U of desk before the window, the presenter facing the glass
  F.door(c, 3.3, 4.9, 0, { w: 1.0, tint: 0x8a9098 })
  const top = m('wood', 0x8a5a34, { gloss: 0.6 }), leg = m('metal', 0x2a2a2e)
  c.box(-2.8, 0.74, 6.1, 1.0, 0.8, 7.0, top, { bot: true }); c.box(-2.8, 0, 6.1, 1.0, 0.74, 6.16, m('panel', 0x3a2a20)); c.col(-2.8, 0, 6.1, 1.0, 0.8, 7.0)
  for (const x of [-2.8, 0.34]) { c.box(x, 0.74, 7.0, x + 0.66, 0.8, 8.2, top, { bot: true }); c.box(x, 0, 7.0, x + 0.06, 0.74, 8.2, leg); c.col(x, 0, 7.0, x + 0.66, 0.8, 8.2) }
  // the mixing desk with its sliders and meters
  c.box(-1.75, 0.8, 6.3, -0.05, 0.9, 6.95, m('metal', 0x3a3c44, { gloss: 0.6 }))
  for (let i = 0; i < 12; i++) { const x = -1.66 + i * 0.135; c.box(x, 0.9, 6.6, x + 0.012, 0.903, 6.9, blk); c.box(x - 0.02, 0.9, 6.68 + (i * 37 % 7) * 0.02, x + 0.032, 0.93, 6.72 + (i * 37 % 7) * 0.02, m('white', i % 4 ? 0xe8e8e8 : 0xd02030)); c.cyl(x + 0.006, 0.9, 6.45, 0.025, 0.03, m('white', 0xc8c8c8, { gloss: 0.8 }), { seg: 7 }) }
  for (const x of [-1.4, -0.45]) c.box(x - 0.18, 0.9, 6.32, x + 0.18, 0.92, 6.4, glow(0xffd060, 1.2))
  // turntables, microphones on their arms, headphones
  for (const x of [-2.45, 0.66]) { c.box(x - 0.24, 0.8, 6.3, x + 0.24, 0.87, 6.82, blk); c.cyl(x, 0.87, 6.56, 0.18, 0.012, m('white', 0x101014, { gloss: 0.9 }), { seg: 16 }); c.disc(x, 0.884, 6.56, 0.06, m('white', x < 0 ? 0xd02030 : 0x2070c0)); c.bar([x + 0.2, 0.9, 6.36], [x + 0.06, 0.9, 6.52], 0.008, br, 4) }
  const mic = (bx, bz, hx, hz) => { c.bar([bx, 0.8, bz], [bx, 1.35, bz], 0.014, br, 5); c.bar([bx, 1.35, bz], [hx, 1.25, hz], 0.012, br, 5); c.lathe(hx, 1.14, hz, [[0.01, 0], [0.04, 0.03], [0.045, 0.14], [0.02, 0.17]], blk, { seg: 9 }) }
  mic(-1.9, 6.4, -1.15, 7.1); mic(0.5, 7.6, 0.1, 8.0)
  c.item('t_reels', -4.15, 6.4, Math.PI / 2); c.item('t_reels_b', -4.15, 7.4, Math.PI / 2); F.shelf(c, -4.4, 9.2, Math.PI / 2, { w: 1.8, h: 2.1, tile: 'books', mat: wood(0x3a2418) })
  c.item('t_speaker', -1.9, 10.2, Math.PI, { s: 0.9 }); c.item('t_speaker', 1.6, 10.2, Math.PI, { s: 0.9 })
  seat(c, 't_officechair', -0.9, 7.65, Math.PI, { back: true }); c.npc('dj', -0.9, 7.65, Math.PI, { does: 'desk', near: [-0.9, 7.65], look: 'shopkeeper' })
  seat(c, 't_deskchair', 1.6, 7.6, -Math.PI / 2, { back: true }); c.npc('worker', 1.6, 7.6, -Math.PI / 2, { does: 'desk', near: [1.6, 7.6], look: 'office' })
  c.neon([[-4.55, 2.9, 10.56], [4.55, 2.9, 10.56]], 0xff4060, { out: [0, 0, -1], power: 0.6 })
  c.down(-0.9, 6.6, H, { power: 11 }); c.down(-0.9, 9.0, H, { power: 9 }); c.down(2.6, 7.4, H, { power: 9 }); c.down(-3.4, 8.4, H, { power: 7 })
  for (const [x, z] of [[0, 2.0], [2.4, 3.6], [3.3, 6.0], [2.6, 9.2], [-0.8, 9.4]]) c.spot('walk', x, z)
  return c
}
