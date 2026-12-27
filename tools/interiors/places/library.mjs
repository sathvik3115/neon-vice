// The public library: the loans desk, stacks of shelves, long tables under green lamps, a card catalogue.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, desk, guestChair } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('library', { env: 'hall', ambient: [0.055, 0.052, 0.046], paints: PASTEL, sheet: 1024, density: 8 })
  const H = 4.0, dk = wood(0x5a3420), br = m('metal', 0xc9a24e, { gloss: 0.8 })
  shell(c, 12, 13, H, { floor: m('planks', 0x9a6a40), walls: wall(0xd8d8c0), skirt: dk, dado: dk, win: 0x6a4426 })
  board(c, 'town_sign4', 2, 0, 3.2, 13, Math.PI, 3.4, { e: 0.6 })
  // the stacks: rows of double shelves on the left
  for (const z of [5.4, 7.4, 9.4, 11.4]) for (const dz of [-0.18, 0.18]) F.shelf(c, -3.7, z + dz, dz < 0 ? Math.PI : 0, { w: 3.0, h: 2.2, d: 0.34, tile: 'books', mat: dk })
  F.shelf(c, -1.6, 12.82, Math.PI, { w: 2.8, h: 2.4, tile: 'books', mat: dk }); F.shelf(c, 1.4, 12.82, Math.PI, { w: 2.8, h: 2.4, tile: 'books', mat: dk }); F.shelf(c, 4.4, 12.82, Math.PI, { w: 2.6, h: 2.4, tile: 'mags', mat: dk })
  // reading tables with green lamps
  for (const z of [6.2, 9.4]) {
    F.table(c, 2.6, z, 0, { w: 2.8, d: 1.1, h: 0.76, top: wood(0x6a3a20) })
    for (const x of [1.8, 3.4]) { c.lathe(x, 0.76, z, [[0.1, 0], [0.02, 0.04], [0.015, 0.3]], br, { seg: 8 }); c.lathe(x, 1.02, z, [[0.17, 0], [0.14, 0.09], [0.02, 0.12]], m('white', 0x2a7a4a, { gloss: 0.8, e: 0.4 }), { seg: 10, two: true }); c.light(x, 1.0, z, { size: [0.25, 0.25], color: 0xffe8b0, power: 1.6, range: 4 }) }
    for (const x of [1.8, 2.6, 3.4]) { seat(c, 't_chair', x, z - 0.95, 0, { back: true }); seat(c, 't_chair', x, z + 0.95, Math.PI, { back: true }) }
    for (const [x, k] of [[2.3, 0x8a2a2a], [2.9, 0x2a4a7a]]) c.cb(x, 0.76, z + 0.15, 0.2, 0.05, 0.27, m('white', k))
  }
  // loans desk near the door and the card catalogue
  desk(c, 2.2, 5.0, 2.8, { front: m('panel', 0x5a3420), top: wood(0x6a3a20) }); F.computer(c, 4.4, 1.05, 2.8, 0); c.item('t_phone', 3.6, 2.8, 0, { y: 1.05 }); c.item('t_papers', 2.6, 2.8, 0.4, { y: 1.05 })
  c.anchor('counter', 3.2, 1.9, 0); c.use('service', 2.8, 1.9, 0, { id: 'borrow', price: 0, emote: 'point', time: 2 })
  c.npc('worker', 3.4, 3.7, Math.PI, { does: 'serve', route: [[3.4, 3.7], [2.6, 3.7], [4.4, 3.7]] })
  for (const x of [-5.4, -4.5, -3.6]) F.drawers(c, x, 0.55, 0, { w: 0.85, d: 0.5, h: 1.2, n: 6, mat: dk, move: 1 })
  c.use('terminal', -4.6, 2.6, 0, { sys: 'office' }); F.table(c, -4.6, 3.3, 0, { w: 1.0, d: 0.6 }); F.computer(c, -4.6, 0.8, 3.3, Math.PI)
  board(c, 'town_sign6', 2, -6, 2.8, 8.4, Math.PI / 2, 1.8, { e: 0.3 }); poster(c, 'town_post3', 3, 6, 2.0, 4.6, -Math.PI / 2, 1.2, 1.2); c.item('t_clock60', 5.95, 7.8, -Math.PI / 2, { y: 2.6 })
  for (const z of [7.8, 10.9]) c.window(6, z, -Math.PI / 2, 1.8, 1.8, 1.1, { frame: 0x6a4426, power: 7 })
  F.plant(c, 5.5, 0.6, { h: 1.9, pot: 0xc9a24e }); F.plant(c, 5.5, 12.4, { h: 1.7 })
  lights(c, H, [-3.7], [6.4, 8.4, 10.4], { power: 3.5 }); for (const [x, z] of [[-3.6, 2.6], [2.6, 3.0], [2.6, 7.8], [2.6, 11.2]]) c.pendant(x, z, H, 0.9, { shade: 0xf0e0c0, power: 7, r: 0.34 }); c.down(0, 1.4, H, { power: 4 })
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 4 }); c.npc('patron', -1.6, 7.4, -Math.PI / 2, { does: 'browse', n: 2 })
  for (const [x, z] of [[-1.6, 4.4], [-1.6, 6.4], [-1.6, 8.4], [-1.6, 10.4], [-3.6, 12.2], [0.2, 11.4], [0, 4.0], [4.9, 7.8]]) c.spot('walk', x, z)
  return c
}
