// A family flat: living room with the sofa before the TV, a kitchen run and dining table, bedroom and bathroom.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { board, poster, lights, seat, wall, PASTEL, m, F, wood, bed } from '../packs/groups_town.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('flatMid', { env: 'interior', ambient: [0.055, 0.05, 0.048], paints: PASTEL })
  const H = 3.0, sk = m('wood', 0xf2ece0), W = wall(v ? 0xd8e4e0 : 0xf0dcc4), s = v ? -1 : 1
  const X = (a, b) => (s > 0 ? [a, b] : [-b, -a])
  c.level(0, -5.2, 0, 5.2, 10.2)
  const [b0, b1] = X(2.0, 5.2), [l0, l1] = X(-5.2, 1.8)
  c.suite(H, [[l0, 0, l1, 10.2, { floor: m('planks', v ? 0xc89a6a : 0xa8784a), ceil: m('plaster', 0xfaf4ea), wall: W, skirt: sk, cornice: sk }],
    [b0, 4.2, b1, 10.2, { floor: m('carpet', v ? 0x8aa0c0 : 0xc88a90), ceil: m('plaster', 0xfaf4ea), wall: wall(v ? 0xf0e0c8 : 0xc8dcd8), skirt: sk }],
    [b0, 0, b1, 4.0, { floor: m('mosaic', 0xc8dce0), ceil: m('plaster', 0xffffff), wall: m('tile', v ? 0xc8d8e8 : 0xf0d0c8) }]],
    [[0, -0.05, 1.3, { h: 2.4, frame: null }], [s * 1.9, 6.0, 1.0, { frame: sk }], [s * 1.9, 2.4, 0.95, { frame: sk }]])
  F.entrance(c, { w: 1.3, h: 2.4, mat: wood(0x9a6238) }); c.anchor('entry', 0, 1.3)
  c.window(-s * 1.7, 10.2, Math.PI, 3.2, 1.8, 0.6, { bars: 2, curtain: v ? 0x8accc4 : 0xf4b8a0, power: 6 }); c.window(s * 3.6, 10.2, Math.PI, 1.8, 1.3, 1.0, { curtain: 0xd8c8a0, power: 5 })
  // living: sofa faces the TV unit on the far wall side
  F.rug(c, -s * 1.8, 7.4, 0, 3.0, 2.2); c.item('t_tvunit', -s * 4.7, 7.6, s * Math.PI / 2, { s: 0.95 }); c.use('tv', -s * 3.55, 7.6, -s * Math.PI / 2)
  G.row(c, 't_sofa', -s * 0.3, 7.6, -s * Math.PI / 2, { n: 3, pitch: 0.55, kind: 'sofa', tint: v ? 0x4a7a9a : 0x3f9f98 })
  c.item('t_table_oval', -s * 1.9, 7.6, Math.PI / 2, { s: 0.75 }); F.armchair(c, -s * 2.0, 9.3, Math.PI, { col: 0xe88a6a })
  F.shelf(c, -s * 4.98, 9.4, s * Math.PI / 2, { w: 1.4, h: 1.9, tile: 'books' }); F.plant(c, -s * 0.2, 9.7, { h: 1.6 })
  c.picture(-s * 5.2, 1.9, 5.4, s * Math.PI / 2, 1.2, 0.85, v ? 'flamingo' : 'sunset', { frame: 0xe8e0d0 }); c.item('t_clock60', -s * 5.15, 6.2, s * Math.PI / 2, { y: 2.0 })
  // kitchen along the side wall, table in the middle
  c.item('t_kitchen', -s * 4.77, 2.5, s * Math.PI / 2); c.item('t_fridge', -s * 4.72, 4.85, s * Math.PI / 2); c.use('tap', -s * 3.9, 2.0, -s * Math.PI / 2)
  c.item('t_table_round', -s * 2.2, 2.7, 0, { s: 0.85 }); for (const [dx, dz, f] of [[-0.85, 0, Math.PI / 2], [0.85, 0, -Math.PI / 2], [0, -0.85, 0], [0, 0.85, Math.PI]]) seat(c, 't_chair', -s * 2.2 + dx, 2.7 + dz, f, { back: true })
  c.lathe(-s * 2.2, 0.59, 2.7, [[0.06, 0], [0.16, 0.05], [0.17, 0.08]], m('tile', 0x58b8b0, { fit: true, gloss: 0.7 }), { two: true })
  c.item('t_coatstand', s * 1.4, 0.55, 0)
  c.pendant(-s * 2.2, 2.7, H, 0.9, { shade: v ? 0x3f9f98 : 0xe8a040, power: 5 }); c.floorLamp(-s * 0.3, 8.95, { power: 4 }); lights(c, H, [-s * 2.4], [5.6], { power: 3.6 }); c.down(0, 1.0, H, { power: 2.5 }); c.down(-s * 1.8, 8.4, H, { power: 2.6 })
  // bedroom
  F.door(c, s * 1.9, 6.0, -s * Math.PI / 2, { w: 1.0, tint: 0xf0e8d8, label: 'room' })
  bed(c, s * 3.9, 7.7, -s * Math.PI / 2, { side: s }); c.item('t_wardrobe', s * 4.0, 4.66, 0, { s: 0.82 }); c.use('wardrobe', s * 4.0, 5.55, Math.PI)
  c.item('t_cabinet', s * 4.9, 9.0, -s * Math.PI / 2, { s: 0.6 }); c.tableLamp(s * 4.9, 0.39, 9.0, { power: 2.6 }); c.pendant(s * 3.4, 7.0, H, 0.4, { shade: 0xf4e8d8, power: 4, r: 0.28 })
  c.picture(s * 5.2, 2.0, 7.7, -s * Math.PI / 2, 1.3, 0.75, 'deco', { frame: 0xc9a24e })
  // bathroom
  F.door(c, s * 1.9, 2.4, -s * Math.PI / 2, { w: 0.95, tint: 0xf0e8d8, label: 'room' })
  c.item('t_bath', s * 3.9, 0.55, 0); c.use('shower', s * 2.9, 1.3, s * Math.PI / 2); c.item('t_toilet', s * 4.65, 3.45, -s * Math.PI / 2); c.item('t_sink', s * 3.0, 3.6, Math.PI)
  c.picture(s * 3.0, 1.55, 4.0, Math.PI, 0.55, 0.65, 'metal', { tint: 0xc8d8e0, frame: 0xf0f0f0 }); c.panel(s * 3.4, 2.0, H, { w: 0.9, d: 0.3, power: 4.5 })
  c.anchor('counter', -s * 3.6, 3.6, 0)
  c.npc('patron', -s * 0.3, 7.05, -s * Math.PI / 2, { does: 'sit', sit: true }); c.npc('patron', -s * 1.35, 2.7, -s * Math.PI / 2, { does: 'eat', sit: true })
  for (const [x, z] of [[0, 2.0], [-s * 1.0, 4.6], [-s * 2.4, 5.8], [s * 2.8, 6.0], [-s * 3.6, 4.4]]) c.spot('walk', x, z)
  return c
}
