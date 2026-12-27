// A private investigator: a secretary in front, behind the pebbled-glass door a desk, the case board with its red
// strings, filing cabinets and a hat stand under a slow fan.
import { Cell, glow } from '../kit.mjs'
import { board, poster, lights, seat, wall, DEEP, m, F, wood, officeDesk } from '../packs/groups_town.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('detective', { env: 'interior', ambient: [0.07, 0.063, 0.06], paints: DEEP })
  const H = 3.0, W = wall(v ? 0xa8b8a0 : 0xc8b490), sk = wood(0x3a2416), fl = m('planks', 0x6a4426)
  c.level(0, -3.6, 0, 3.6, 8.8)
  c.suite(H, [[-3.6, 0, 3.6, 3.6, { floor: fl, ceil: m('plaster', 0xd8cfbc), wall: W, skirt: sk, dado: sk }], [-3.6, 3.8, 3.6, 8.8, { floor: fl, ceil: m('plaster', 0xd8cfbc), wall: W, skirt: sk }]],
    [[0, -0.05, 1.5, { h: 2.4, frame: null }], [v ? 1.8 : -1.8, 3.7, 1.0, { frame: sk }]])
  F.entrance(c, { w: 1.5, h: 2.4, mat: wood(0x5a3420) }); c.anchor('entry', 0, 1.2)
  const s = v ? -1 : 1
  // front: secretary and two waiting chairs
  officeDesk(c, s * 2.2, 1.6, 0, { desk: 'pol_desk_d', chair: 't_deskchair', use: 'office', gap: 0.15 }); c.item('t_typewriter', s * 2.45, 1.55, Math.PI, { y: 0.99, s: 0.5 })
  c.npc('receptionist', s * 2.2, 2.7, Math.PI, { does: 'desk', near: [s * 2.2, 2.5], look: 'receptionist' })
  for (const z of [1.0, 2.2]) seat(c, 't_chair', -s * 3.2, z, s * Math.PI / 2)
  board(c, 'town_sign6', 3, s * 1.6, 2.35, 3.6, Math.PI, 1.8, { e: 0.3 }); c.pendant(0, 1.8, H, 0.55, { shade: 0x4a5a44, power: 7, color: 0xffe0b0 })
  // back room
  c.window(0, 8.8, Math.PI, 2.6, 1.4, 1.0, { frame: 0x5a3420, blinds: 0.65, power: 6 })
  officeDesk(c, 0, 6.8, 0, { desk: 'pol_desk_d', chair: 't_execchair', use: 'police', gap: 0.2 })
  c.tableLamp(-0.45, 0.99, 6.75, { power: 2.2, base: 0x6a4426, shade: 0x2a8a5a }); c.item('t_phone', 0.45, 6.7, 0.3, { y: 0.99 })
  c.lathe(0.1, 0.99, 6.55, [[0.05, 0], [0.05, 0.19], [0.02, 0.23], [0.015, 0.3]], m('white', 0x8a4a1a, { gloss: 0.9 }), { seg: 8 })
  seat(c, 'pol_armchair', 0, 5.45, 0, { back: true })
  c.npc('boss', 0, 8.0, Math.PI, { does: 'desk', near: [0, 7.8], look: 'office' })
  // the case board on the side wall: photos and red string
  const bx = s * 3.56
  c.picture(s * 3.6, 1.7, 6.4, -s * Math.PI / 2, 2.0, 1.25, 'notices', { frame: 0x5a3420 })
  for (const [y0, z0, y1, z1] of [[2.1, 5.8, 1.5, 6.6], [1.5, 6.6, 1.95, 7.1], [1.5, 6.6, 1.25, 5.9]]) c.bar([bx, y0, z0], [bx, y1, z1], 0.006, m('white', 0xd02020), 3)
  poster(c, 'town_post3', 3, -s * 3.6, 1.75, 5.2, s * Math.PI / 2, 1.0, 1.0)
  for (const z of [6.5, 7.25, 8.0]) c.item('t_filecab', -s * 3.2, z, s * Math.PI / 2)
  c.item('t_coatstand', -s * 3.1, 4.35, 0); c.lathe(-s * 3.1, 1.86, 4.35, [[0.22, 0], [0.13, 0.02], [0.12, 0.13], [0, 0.15]], m('fabric', 0x3a3028), { seg: 12 })
  c.item('pol_box', s * 3.0, 8.35, 0.4, { s: 0.8 }); c.item('t_papers', s * 2.9, 4.4, 1)
  c.pendant(0, 6.4, H, 0.5, { shade: 0x3a3a3a, power: 5.5, color: 0xffd8a0, r: 0.3 })
  c.anchor('counter', 0, 4.7, 0); c.use('service', v ? 1.2 : -1.2, 5.3, 0, { id: 'case', price: 100, emote: 'shrug', time: 3 })
  c.spot('walk', 0, 2.0); c.spot('walk', -s * 1.8, 5.8); c.spot('walk', s * 1.8, 8.0)
  return c
}
