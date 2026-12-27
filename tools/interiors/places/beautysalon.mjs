// A beauty salon, pink and white: mirrors ringed with bulbs, hair dryers in a row, a nail table.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, desk, barberChair, mirrorStation, guestChair } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('beautysalon', { env: 'interior', ambient: [0.05, 0.042, 0.046], paints: PASTEL })
  const H = 3.2, wh = m('white', 0xf8f4f2, { gloss: 0.5 }), chr = m('metal', 0xe4e8ec, { gloss: 0.9 })
  shell(c, 8.4, 9.2, H, { floor: m('marble', 0xc8a0aa), walls: wall(0xe8a8bc), skirt: wh, win: 0xffffff })
  for (const [i, z] of [2.6, 4.3, 6.0].entries()) { mirrorStation(c, -4.2, z, Math.PI / 2, { frame: 0xf4f0ea, bulbs: true }); barberChair(c, -3.15, z, -Math.PI / 2, { col: 0xe88aa8 }); if (i !== 1) { c.npc('patron', -3.15, z, -Math.PI / 2, { does: 'sit', sit: true }); c.npc('clerk', -2.25, z + 0.25, -Math.PI / 2, { does: 'work', look: 'receptionist' }) } }
  // dryers: a chair, a hood on a stand
  for (const z of [2.2, 3.4, 4.6]) {
    c.at(3.55, z, -Math.PI / 2, () => {
      F.armchair(c, 0, 0, 0, { col: 0xf4c8d4 })
      c.bar([0, 0.3, -0.5], [0, 1.6, -0.5], 0.02, chr); c.bar([0, 1.6, -0.5], [0, 1.62, -0.15], 0.02, chr)
      c.lathe(0, 1.3, -0.08, [[0.24, 0], [0.25, 0.14], [0.2, 0.28], [0.02, 0.36]], m('white', 0xf0a8c0, { gloss: 0.8 }), { seg: 14, two: true })
    })
  }
  c.npc('patron', 3.55, 2.2, -Math.PI / 2, { does: 'sit', sit: true })
  // nail table
  F.roundTable(c, 2.0, 6.8, { r: 0.42, h: 0.76 }); guestChair(c, 2.0, 6.0, 0, { seat: 0xf08aa8, frame: 0xf4f0ea }); guestChair(c, 2.0, 7.6, Math.PI, { seat: 0xf08aa8, frame: 0xf4f0ea })
  for (let i = 0; i < 6; i++) c.lathe(1.82 + i * 0.07, 0.8, 6.8 + (i % 2) * 0.1, [[0.018, 0], [0.018, 0.05], [0.008, 0.07], [0.008, 0.09]], m('white', [0xe0305a, 0xff6a9a, 0x9a30a0, 0xf0a030, 0xc02040, 0xff90b0][i], { gloss: 1 }), { seg: 6 })
  c.tableLamp(2.3, 0.8, 6.7, { power: 1.4, base: 0xffffff, shade: 0xf8d0dc })
  c.npc('worker', 2.0, 7.6, Math.PI, { does: 'desk', near: [2.0, 7.6], look: 'receptionist' })
  desk(c, -1.6, 1.2, 8.1, { front: m('panel', 0xf0a8c0), top: m('marble', 0xffffff) }); F.till(c, 0.6, 1.05, 8.1, 0)
  F.shelf(c, -2.9, 9.0, Math.PI, { w: 2.0, h: 1.9, tile: 'bottles', mat: wh }); F.shelf(c, 2.9, 9.0, Math.PI, { w: 2.0, h: 1.9, tile: 'bottles', mat: wh })
  board(c, 'town_sign2', 3, -0.2, 2.55, 9.2, Math.PI, 2.4, { e: 0.9, frame: null })
  F.plant(c, 3.7, 8.7, { h: 1.7, pot: 0xffffff }); F.plant(c, 3.7, 0.6, { h: 1.5, pot: 0xf08aa8 }); c.picture(4.2, 1.9, 6.0, -Math.PI / 2, 0.9, 1.1, 'flamingo', { frame: 0xffffff })
  lights(c, H, [-2.2, 2.2], [2.4, 5, 7.6], { power: 2.5, color: 0xfff2f0 })
  c.anchor('counter', 0, 7.2, 0); c.use('service', -0.9, 7.3, 0, { id: 'styling', price: 25, hp: 8, emote: 'handsup', time: 3 })
  for (const [x, z] of [[0, 2.0], [0, 5], [-0.8, 6.4], [3.2, 5.6]]) c.spot('walk', x, z)
  return c
}
