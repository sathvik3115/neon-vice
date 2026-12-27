// A rich flat: marble, a long corner sofa before tall windows on the city, a bar, a study corner and a wide bed.
import { Cell, glow } from '../kit.mjs'
import { board, poster, lights, seat, wall, PASTEL, m, F, wood, bed, officeDesk } from '../packs/groups_town.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('flatHigh', { env: 'interior', ambient: [0.055, 0.052, 0.052], paints: [0xffffff, 0xe0e8f8, 0xf8e8d8, 0xe0f4ec], sheet: 1024, density: 9 })
  const H = 3.6, s = v ? -1 : 1, sk = m('white', 0xf8f6f2, { gloss: 0.6 }), W = wall(v ? 0x3a4a5a : 0xf2ede4), gold = m('metal', 0xd8b050, { gloss: 0.95 })
  const X = (a, b) => (s > 0 ? [a, b] : [-b, -a])
  c.level(0, -6, 0, 6, 12)
  const [l0, l1] = X(-6, 2.0), [b0, b1] = X(2.2, 6)
  c.suite(H, [[l0, 0, l1, 12, { floor: m('marble', v ? 0x6a6a78 : 0xf0ece4), ceil: m('plaster', 0xfaf8f4), wall: W, skirt: sk, cornice: sk }],
    [b0, 5.0, b1, 12, { floor: m('carpet', v ? 0x7a2a3a : 0x2a4a5a), ceil: m('plaster', 0xfaf8f4), wall: wall(0xd8d0c0), skirt: sk }],
    [b0, 0, b1, 4.8, { floor: m('marble', 0xc8d0d8), ceil: m('plaster', 0xffffff), wall: m('marble', 0xe8e4dc) }]],
    [[0, -0.05, 1.8, { h: 2.6, frame: null }], [s * 2.1, 7.0, 1.2, { h: 2.6, frame: gold }], [s * 2.1, 2.6, 1.0, { frame: gold }]])
  F.entrance(c, { w: 1.8, h: 2.6, mat: wood(0x3a2416) }); c.anchor('entry', 0, 1.4)
  for (const x of [-s * 4.4, -s * 1.6, s * 0.95]) c.window(x, 12, Math.PI, x === s * 0.95 ? 1.4 : 2.5, 2.7, 0.15, { bars: 1, frame: 0x222222, power: 5, sill: false, view: [0, 0.12, 1, 0.88] })
  c.window(s * 4.1, 12, Math.PI, 2.6, 2.0, 0.6, { frame: 0x222222, curtain: 0xd8d0c0, power: 5 })
  // the corner sofa round a low table, facing the windows
  F.rug(c, -s * 2.6, 8.4, 0, 4.2, 3.2); c.item('t_sofa_l', -s * 2.9, 7.9, v ? 0 : 0, { tint: v ? 0xf0e8dc : 0x8a2a30 })
  c.at(-s * 2.9, 7.9, 0, () => { for (const x of [-0.6, 0.2, 1.0]) c.seat(x, -0.75, 0, 'sofa', { exit: [x, 0.3] }) })
  c.item('t_table_oval', -s * 2.4, 9.1, Math.PI / 2, { s: 0.9 }); c.item('shp_planter', -s * 5.3, 11.0, Math.PI / 2)
  c.item('t_speaker', -s * 5.6, 9.0, s * Math.PI / 2); c.item('t_speaker', -s * 5.6, 6.6, s * Math.PI / 2)
  c.picture(-s * 6, 2.0, 7.8, s * Math.PI / 2, 2.2, 1.3, v ? 'memphis' : 'deco', { frame: 0xc9a24e, e: 0.15 })
  c.floorLamp(-s * 5.3, 7.3, { power: 4, h: 1.9, shade: 0xf8f0e0 })
  // bar with stools along the other side, bottles behind
  F.counter(c, -s * 4.4, 2.0, -s * 4.4, 5.0, { h: 1.12, d: 0.6, top: m('marble', 0x222228), front: m('panel', 0x3a2416) })
  F.shelf(c, -s * 5.8, 3.5, s * Math.PI / 2, { w: 2.8, h: 2.2, tile: 'bottles', mat: wood(0x3a2416) }); c.item('t_coffee', -s * 4.4, 4.5, s * Math.PI / 2, { y: 1.12 })
  for (let i = 0; i < 3; i++) F.stool(c, -s * 3.65, 2.4 + i * 0.95, -s * Math.PI / 2 * 0 + s * -Math.PI / 2, { seat: 0x222228 })
  c.use('tap', -s * 4.9, 2.6, -s * Math.PI / 2)
  // study corner near the door
  officeDesk(c, s * 0.15, 3.2, 0, { desk: 'pol_desk_c', chair: 't_execchair', use: 'office', gap: 0.15 })
  poster(c, 'town_post2', 3, s * 2.0, 1.9, 4.6, -s * Math.PI / 2, 1.1, 1.1, { frame: 0xc9a24e }); c.item('t_clock60', -s * 6 + s * 0.05, 3.5, s * Math.PI / 2, { y: 2.6 })
  // dining table under the chandelier
  c.item('t_table_round', -s * 1.2, 5.2, 0, { s: 0.95, tint: v ? 0xffffff : 0xc8a890 }); for (const [dx, dz, f] of [[-0.95, 0, Math.PI / 2], [0.95, 0, -Math.PI / 2], [0, -0.95, 0], [0, 0.95, Math.PI]]) seat(c, 't_chair', -s * 1.2 + dx, 5.2 + dz, f, { back: true })
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, x = -s * 1.2 + Math.sin(a) * 0.45, z = 5.2 + Math.cos(a) * 0.45; c.bar([-s * 1.2, H - 0.9, 5.2], [x, H - 0.72, z], 0.012, gold, 4); c.lathe(x, H - 0.72, z, [[0.008, 0], [0.04, 0.05], [0.012, 0.12]], glow(0xffe0a8, 4), { seg: 6, dens: 0.3 }) } c.bar([-s * 1.2, H - 0.9, 5.2], [-s * 1.2, H, 5.2], 0.015, gold, 5); c.light(-s * 1.2, H - 0.8, 5.2, { size: [0.6, 0.6], color: 0xffdca8, power: 9, dir: null })
  F.plant(c, s * 1.5, 11.4, { h: 2.1, pot: 0xc9a24e }); F.plant(c, -s * 5.5, 0.6, { h: 1.8, pot: 0x222228 }); F.plant(c, s * 1.5, 0.6, { h: 1.6, pot: 0x222228 })
  lights(c, H, [-s * 3.8, -s * 0.6], [2.6, 9.4], { power: 2.6 })
  // bedroom
  F.door(c, s * 2.1, 7.0, -s * Math.PI / 2, { w: 1.2, h: 2.55, mat: wood(0x3a2416), label: 'room' })
  bed(c, s * 4.55, 9.0, -s * Math.PI / 2, { side: s, s: 0.95, tint: v ? 0xffffff : 0xf0e0c8 }); c.item('t_wardrobe', s * 3.3, 5.5, 0, { s: 0.95 }); c.item('t_wardrobe', s * 4.95, 5.5, 0, { s: 0.95 }); c.use('wardrobe', s * 4.0, 6.6, Math.PI)
  for (const z of [7.7, 10.3]) { c.item('t_cabinet', s * 5.7, z, -s * Math.PI / 2, { s: 0.6 }); c.tableLamp(s * 5.7, 0.39, z, { power: 2.4, shade: 0xf8ecd8, base: 0xc9a24e }) }
  c.picture(s * 6, 2.2, 9.0, -s * Math.PI / 2, 1.6, 0.9, 'sunset', { frame: 0xc9a24e }); c.pendant(s * 4.0, 8.4, H, 0.6, { shade: 0xf8f0e0, power: 4.5, r: 0.34 })
  // bathroom
  F.door(c, s * 2.1, 2.6, -s * Math.PI / 2, { w: 1.0, h: 2.35, tint: 0xf8f4ee, label: 'room' })
  c.item('t_bath', s * 4.7, 0.62, 0, { s: 0.9 }); c.use('shower', s * 3.5, 1.4, s * Math.PI / 2); c.item('t_toilet', s * 5.45, 3.9, -s * Math.PI / 2); c.item('t_sink', s * 3.4, 4.4, Math.PI); c.item('t_sink', s * 4.3, 4.4, Math.PI)
  c.box(s * 2.9 - 0.02, 1.15, 4.77, s * 4.8 + 0.02, 2.2, 4.8, gold); c.quad([Math.min(s * 2.92, s * 4.78), 1.17, 4.765], [0, 0, 0], [0, 1.0, 0], gold); c.picture(s * 3.85, 1.68, 4.8, Math.PI, 1.75, 0.95, 'metal', { tint: 0xc8d8e0, frame: null })
  c.panel(s * 4.0, 2.4, H, { w: 1.2, d: 0.4, power: 4.5 }); F.plant(c, s * 5.6, 2.6, { h: 1.3, pot: 0xffffff })
  c.anchor('counter', -s * 3.2, 3.4, 0)
  c.npc('patron', -s * 2.9, 7.15, 0, { does: 'sit', sit: true }); c.npc('patron', -s * 3.65, 3.35, -s * Math.PI / 2, { does: 'browse' })
  for (const [x, z] of [[0, 2.2], [-s * 2.4, 3.4], [s * 0.4, 6.4], [-s * 1.0, 10.6], [s * 3.2, 6.8], [s * 3.4, 2.4]]) c.spot('walk', x, z)
  return c
}
