// An estate agent: listings in the window, agents at their desks, a model of a house under glass, a sofa to wait on.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, officeDesk } from '../packs/groups_town.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('estateagent', { env: 'interior', ambient: [0.06, 0.058, 0.055], paints: PASTEL })
  const H = 3.2, wh = m('white', 0xf4f2ee, { gloss: 0.4 })
  shell(c, 8.4, 9, H, { floor: v ? m('tile', 0xe4dccc) : m('carpet', 0x2a6a72), walls: wall(0xeee8da), skirt: wh, win: 0xd8d4cc })
  board(c, 'town_sign1', 2, 0, 2.6, 9, Math.PI, 2.6, { e: 0.7, frame: 0xc9a24e })
  // houses for sale on the walls, in rows
  for (const z of [3.0, 4.3, 5.6]) for (const y of [1.35, 2.05]) c.picture(v ? -4.2 : 4.2, y, z, v ? Math.PI / 2 : -Math.PI / 2, 0.9, 0.55, (z + y * 10 | 0) % 2 ? 'citydays' : 'notices', { frame: 0xd8d4cc })
  // the model of the new towers on a stand
  const mx = v ? 2.9 : -2.9
  c.box(mx - 0.7, 0, 3.2, mx + 0.7, 0.85, 4.4, wh, { col: true }); c.box(mx - 0.66, 0.85, 3.24, mx + 0.66, 0.87, 4.36, m('mosaic', 0x8ac878))
  for (const [a, b, h, t] of [[-0.35, 3.6, 0.5, 0xf4d8c8], [0.1, 3.8, 0.34, 0xbfe0dc], [0.4, 3.5, 0.22, 0xf0e0a8], [-0.1, 4.15, 0.16, 0xe8a8b8]]) c.cb(mx + a, 0.87, b, 0.22, h, 0.22, m('white', t))
  // desks: the agent behind, two chairs for the buyers
  const desks = v ? [[-1.6, 6.4], [1.6, 6.4]] : [[-1.8, 4.6], [-1.8, 7.3], [1.8, 7.3]]
  for (const [i, [x, z]] of desks.entries()) {
    officeDesk(c, x, z, 0, { desk: i % 2 ? 'pol_desk_d' : 'pol_desk_c', chair: 't_deskchair', use: i ? 'office' : null, gap: 0.2 })
    seat(c, 'pol_visitor', x, z - 1.05, 0, { back: true })
    if (i < 2) c.npc('worker', x, z + 0.9, Math.PI, { does: 'desk', near: [x, z + 0.8], look: 'office' })
  }
  G.row(c, 't_sofa', v ? -3.6 : 3.6, v ? 6.5 : 1.9, v ? Math.PI / 2 : -Math.PI / 2, { n: 3, pitch: 0.55, kind: 'sofa', tint: 0x4a8a90 })
  F.plant(c, -3.8, 0.6, { h: 1.6, pot: 0xffffff }); F.plant(c, 3.8, 8.5, { h: 1.8, pot: 0xffffff }); c.item('t_cooler', -3.8, 8.5, Math.PI / 2)
  c.item('t_filecab', v ? 3.85 : -3.85, 8.55, Math.PI)
  lights(c, H, [-2.2, 2.2], [2.2, 5, 7.6], { power: 4.6 })
  c.anchor('counter', 0, 4.2, 0); c.use('service', v ? -0.2 : 0.3, v ? 5.2 : 5.9, 0, { id: 'viewing', price: 0, emote: 'shrug', time: 2.5 })
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 2 })
  for (const [x, z] of [[0, 2.2], [0, 5.8], [mx * 0.4, 4.0], [0, 8.4]]) c.spot('walk', x, z)
  return c
}
