// A roadside motel: the office with its key rack and coffee, and through the door a room with a bed, TV and bathroom.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { board, poster, lights, seat, wall, PASTEL, m, F, wood, desk, bed } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('motel', { env: 'interior', ambient: [0.055, 0.05, 0.046], paints: PASTEL })
  const H = 3.0, sk = wood(0x5a3a22), W = wall(0xe8d8b8)
  c.level(0, -4.4, 0, 4.4, 11.4)
  c.suite(H, [[-4.4, 0, 4.4, 5.2, { floor: m('tile', 0xc8a888), ceil: m('ceiltile'), wall: W, skirt: sk }],
    [-4.4, 5.4, 1.4, 11.4, { floor: m('carpet', 0x8a5a7a), ceil: m('plaster', 0xf0e8dc), wall: wall(0xb8d8d0), skirt: sk }],
    [1.6, 5.4, 4.4, 8.8, { floor: m('mosaic', 0xa8d0d8), ceil: m('plaster', 0xffffff), wall: m('tile', 0xe8d8d0) }]],
    [[0, -0.05, 1.5, { h: 2.4, frame: null }], [-1.5, 5.3, 1.05, { frame: sk }], [1.5, 6.6, 0.95, { frame: sk }]])
  F.entrance(c, { w: 1.5, h: 2.4, frame: 0x3a7a8a }); c.anchor('entry', 0, 1.3)
  for (const x of [-2.7, 2.7]) c.window(x, 0, 0, 2.0, 1.4, 1.0, { frame: 0x3a7a8a, blinds: 0.4, power: 6 })
  // the office
  desk(c, -4.4, -1.6, 3.4, { front: m('panel', 0x3a7a8a) }); F.phone(c, -3.6, 1.05, 3.35, 0); F.till(c, -2.2, 1.05, 3.4, Math.PI)
  c.box(-3.8, 1.25, 5.14, -2.4, 2.15, 5.2, wood(0x6a4426)); for (let i = 0; i < 12; i++) { const x = -3.65 + (i % 4) * 0.36, y = 1.4 + Math.floor(i / 4) * 0.26; c.cb(x, y, 5.12, 0.04, 0.1, 0.02, m('metal', 0xd8b050, { gloss: 0.9 })); c.cb(x, y - 0.08, 5.12, 0.07, 0.07, 0.015, m('white', i % 3 ? 0xd02030 : 0xf0f0f0)) }
  board(c, 'town_sign4', 1, 1.8, 2.45, 5.2, Math.PI, 1.9, { e: 0.8 })
  F.vending(c, 3.85, 4.4, -Math.PI / 2); G.row(c, 't_sofa', 3.75, 2.0, -Math.PI / 2, { n: 3, pitch: 0.5, kind: 'sofa', tint: 0xd8a060, s: 0.74 }); F.plant(c, 4.0, 0.5, { h: 1.5, pot: 0xd87850 })
  F.table(c, -4.0, 1.2, 0, { w: 0.6, d: 0.9, h: 0.8 }); c.item('t_coffee', -4.0, 1.2, Math.PI / 2, { y: 0.8 })
  poster(c, 'town_post2', 0, -4.4, 1.75, 2.3, Math.PI / 2, 0.8, 0.8)
  c.anchor('counter', -3.0, 2.5, 0); c.use('service', -2.4, 2.5, 0, { id: 'room', price: 25, emote: 'shrug', time: 2 })
  c.npc('receptionist', -3.0, 4.2, Math.PI, { does: 'serve', look: 'receptionist', route: [[-3.0, 4.2], [-2.0, 4.2], [-3.8, 4.2]] })
  lights(c, H, [-2.2, 2.2], [2.4], { power: 5 })
  // the room
  F.door(c, -1.5, 5.3, 0, { w: 1.05, tint: 0xc8785a, label: 'room' })
  bed(c, -3.05, 8.7, Math.PI / 2, { side: 1 }); c.item('t_cabinet', -3.95, 7.55, Math.PI / 2, { s: 0.65 }); c.tableLamp(-3.95, 0.43, 7.55, { power: 2.4, group: 'main' })
  c.item('t_tvunit', 0.95, 9.4, -Math.PI / 2, { s: 0.85 }); c.use('tv', -0.2, 9.4, Math.PI / 2)
  c.item('t_wardrobe', -3.6, 10.9, Math.PI, { s: 0.85 }); c.use('wardrobe', -3.6, 10.0, 0)
  c.item('t_table_round', -0.6, 10.5, 0, { s: 0.55 }); seat(c, 't_foldchair', -1.35, 10.5, Math.PI / 2)
  c.box(-0.6, 0, 5.55, 0.5, 0.45, 6.1, m('fabric', 0x3a4a6a), { col: true }); c.box(-0.5, 0.45, 5.6, 0.4, 0.68, 6.05, m('panel', 0x5a3a2a))
  c.window(-4.4, 9.8, Math.PI / 2, 1.4, 1.2, 1.0, { frame: 0x6a4426, curtain: 0xd8785a, power: 5 }); c.picture(-2.6, 1.95, 11.4, Math.PI, 1.0, 0.7, 'sunset', { frame: 0xc9a24e })
  c.pendant(-1.5, 8.4, H, 0.4, { shade: 0xf0e0c0, power: 5, r: 0.3 })
  F.door(c, 1.5, 6.6, -Math.PI / 2, { w: 0.95, tint: 0xf0f0f0, label: 'room' })
  c.item('t_toilet', 3.9, 8.35, Math.PI); c.item('t_sink', 2.2, 8.45, Math.PI); c.item('t_bath', 3.55, 6.0, 0, { s: 0.62 }); c.use('shower', 2.7, 6.9, Math.PI / 2); c.panel(3.0, 7.2, H, { w: 0.8, d: 0.3, power: 4 })
  c.picture(2.2, 1.55, 8.8, Math.PI, 0.5, 0.6, 'metal', { tint: 0xc8d8e0, frame: 0xf0f0f0 })
  for (const [x, z] of [[0, 2.0], [-1.5, 6.6], [-1.6, 8.6], [-1.0, 9.6], [2.4, 7.2]]) c.spot('walk', x, z)
  return c
}
