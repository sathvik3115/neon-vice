// A barber: red chairs before the mirrors, clippers and tonic on the ledges, the pole, a bench for the queue.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, DEEP, m, F, wood, desk, barberChair, mirrorStation } from '../packs/groups_town.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('barber', { env: 'interior', ambient: [0.06, 0.056, 0.05], paints: v ? DEEP : PASTEL })
  const H = 3.2, br = m('metal', 0xc9a24e, { gloss: 0.8 })
  shell(c, 7.6, 8.6, H, { floor: v ? m('planks', 0xa87848) : m('checker', 0xd8d0c4), walls: wall(v ? 0xb8d0c0 : 0xf0e4d0), skirt: wood(0x4a2c1c), dado: wood(0x4a2c1c), win: 0x6a4426, blinds: v ? 0.5 : 0 })
  const side = v ? 1 : -1
  for (const [i, z] of [3.0, 4.8, 6.6].entries()) {
    mirrorStation(c, side * 3.8, z, -side * Math.PI / 2, { frame: v ? 0x8a5a34 : 0xc9a24e })
    barberChair(c, side * 2.75, z, side * Math.PI / 2, { col: v ? 0x2a4a3a : 0x9a2a30 })
    if (i < 2) { c.npc('patron', side * 2.75, z, side * Math.PI / 2, { does: 'sit', sit: true }); c.npc('clerk', side * 1.75, z + 0.25, side * Math.PI / 2, { does: 'work', look: 'shopkeeper' }) }
  }
  // the queue: a bench along the other wall, magazines
  for (const z of [2.6, 3.4, 4.2, 5.0]) seat(c, 't_chair', -side * 3.45, z, -side * Math.PI / 2)
  F.table(c, -side * 3.4, 6.0, 0, { w: 0.55, d: 0.8, h: 0.5 }); c.cb(-side * 3.4, 0.5, 5.9, 0.24, 0.02, 0.3, m('mags', 0xffffff, { fit: [0, 0.75, 0.2, 1] }))
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 2 })
  // the pole by the door
  c.cyl(-side * 1.15, 1.2, 0.16, 0.09, 0.75, glow(0xffffff, 0.9), { topMat: br })
  for (let i = 0; i < 7; i++) c.lathe(-side * 1.15, 1.22 + i * 0.1, 0.16, [[0.093, 0], [0.093, 0.045]], glow(i % 2 ? 0x2040c0 : 0xd02030, 0.9), { seg: 12, dens: 0.3 })
  c.lathe(-side * 1.15, 1.12, 0.16, [[0.04, 0], [0.11, 0.06], [0.11, 0.08]], br); c.lathe(-side * 1.15, 1.95, 0.16, [[0.11, 0], [0.11, 0.02], [0.04, 0.09]], br)
  desk(c, -side * 1.2, -side * 3.0, 7.2, {}); F.till(c, -side * 2.2, 1.05, 7.2, 0); c.item('t_coatstand', -side * 3.4, 0.6, 0)
  F.shelf(c, -side * 2.1, 8.4, Math.PI, { w: 2.4, h: 1.9, tile: 'bottles', mat: wood(0x4a2c1c) })
  board(c, 'town_sign2', 2, side * 1.2, 2.55, 8.6, Math.PI, 2.2, { e: 0.7 })
  c.picture(-side * 3.8, 1.9, 3.8, side * Math.PI / 2, 1.2, 0.8, 'flamingo', { frame: 0x6a4426 }); c.item('t_clock60', -side * 3.75, 6.0, side * Math.PI / 2, { y: 2.0 })
  lights(c, H, [-2, 2], [2.4, 5.4], { power: 4.4, color: 0xfff2e0 }); c.pendant(-side * 2.1, 7.2, H, 0.5, { shade: 0x2a6a4a, power: 4 })
  c.anchor('counter', -side * 2.1, 6.4, 0); c.use('service', side * 1.6, 6.6, side * Math.PI / 2, { id: 'haircut', price: 15, hp: 5, emote: 'shrug', time: 3, sound: 'click' })
  for (const [x, z] of [[0, 2.2], [-side * 1.4, 4.2], [0, 6]]) c.spot('walk', x, z)
  return c
}
