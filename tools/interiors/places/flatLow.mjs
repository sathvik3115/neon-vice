// A cheap bedsit: peeling walls, a mattress, a stove and fridge along one side, a folding table, the toilet behind a
// curtain. Two layouts: mirrored, with other things in them.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { board, poster, lights, seat, wall, m, F, wood, bed } from '../packs/groups_town.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('flatLow', { env: 'interior', ambient: [0.05, 0.047, 0.043], paints: [0xffffff, 0xd8e8d0, 0xf0d8c8, 0xd0d8e8] })
  const H = 2.8, s = v ? -1 : 1, sk = wood(0x3a2a1c)
  c.level(0, -3.4, 0, 3.4, 7.2)
  c.room(-3.4, 0, 3.4, 7.2, H, { floor: m('planks', 0x8a6a4a), ceil: m('plaster', 0xd8d0c0), wall: v ? m('brick', 0xc8a890, { paint: true }) : wall(0xc8c4a8), skirt: sk, holes: { s: [{ at: 3.4, w: 1.2, h: 2.3, frame: null }] } })
  F.entrance(c, { w: 1.2, h: 2.3, mat: wood(0x6a4a30) }); c.anchor('entry', 0, 1.2)
  c.window(-s * 2.2, 0, 0, 1.4, 1.1, 1.1, { frame: 0x8a8270, blinds: 0.5, power: 5 }); c.window(s * 1.2, 7.2, Math.PI, 1.6, 1.2, 1.1, { frame: 0x8a8270, curtain: v ? 0x8a3a3a : 0x6a7a5a, power: 6 })
  // bed against the back wall
  if (v) { c.item('t_mattress', s * 2.45, 5.8, 0, { s: 0.72 }); c.at(s * 2.45, 5.8, 0, () => c.use('sleep', -s * 0.95, 0, s * Math.PI / 2, { bed: c.p(0, 0.3, 0), bedYaw: c.yaw(0), exit: c.p(-s * 1.0, 0, 0) })) } else bed(c, s * 2.6, 5.95, 0, { side: -s })
  // kitchen corner
  c.item('t_stove', s * 3.0, 2.2, -s * Math.PI / 2); c.item('t_fridge', s * 3.0, 1.1, -s * Math.PI / 2, { s: 0.85 }); c.item('t_sink', s * 3.05, 3.15, -s * Math.PI / 2)
  c.use('tap', s * 2.3, 3.15, s * Math.PI / 2)
  c.item('t_table_round', s * 0.9, 2.6, 0, { s: 0.6 }); seat(c, 't_foldchair', s * 0.05, 2.6, s * Math.PI / 2, { back: true }); seat(c, 't_foldchair', s * 0.9, 3.45, Math.PI, { back: true })
  c.lathe(s * 0.8, 0.42, 2.55, [[0.04, 0], [0.04, 0.18], [0.015, 0.22], [0.015, 0.28]], m('white', 0x3a6a3a, { gloss: 0.9 }), { seg: 7 })
  // TV on a crate, an old armchair
  F.crate(c, -s * 3.05, 4.6, 0, 0.55); F.tv(c, -s * 3.05, 0.44, 4.6, s * Math.PI / 2, { w: 0.5 })
  F.armchair(c, -s * 1.4, 4.6, -s * Math.PI / 2, { col: v ? 0x6a5a3a : 0x5a6a5a })
  // toilet behind a curtain by the door
  c.item('t_toilet', -s * 3.0, 0.75, s * Math.PI / 2); c.curtain(-s * 2.95, 0.2, 1.45, 0.85, 1.85, 0x6a7a6a); c.bar([-s * 2.45, 2.08, 1.45], [-s * 3.4, 2.08, 1.45], 0.012, m('metal', 0x8a8a8a))
  // things lying about
  c.item('t_papers', -s * 0.9, 6.6, 0.7); F.crate(c, -s * 2.9, 6.7, 0.3, 0.55); F.crate(c, -s * 2.3, 6.75, -0.2, 0.45)
  poster(c, 'town_post1', v, -s * 3.4, 1.6, 3.0, s * Math.PI / 2, 0.7, 0.95, { frame: null })
  c.bar([0, H, 3.6], [0, 2.25, 3.6], 0.006, m('metal', 0x222222), 4); c.lathe(0, 2.14, 3.6, [[0.005, 0], [0.05, 0.04], [0.05, 0.09], [0.02, 0.12]], glow(0xffd8a0, 4), { seg: 8, dens: 0.3 }); c.light(0, 2.18, 3.6, { size: [0.1, 0.1], color: 0xffd8a0, power: 7, dir: null })
  c.down(-s * 2.4, 0.9, H, { power: 2 })
  c.anchor('counter', s * 0.9, 1.6, 0)
  c.npc('patron', -s * 1.4, 4.6, -s * Math.PI / 2, { does: 'sit', sit: true }); c.seat(-s * 1.4, 4.6, -s * Math.PI / 2, 'chair', { exit: [-s * 0.6, 4.6] })
  for (const [x, z] of [[0, 2.0], [s * 1.8, 4.2], [0, 5.6]]) c.spot('walk', x, z)
  return c
}
