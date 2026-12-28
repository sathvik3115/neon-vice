// A car dealer: glossy floor, three cars on show (placed by the game at showCar), flags of paper, sales desks and
// a corner to wait in with coffee.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, desk, guestChair, officeDesk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('carshowroom', { env: 'hall', ambient: [0.075, 0.075, 0.08], sheet: 1024, density: 7, paints: PASTEL })
  const H = 4.8, wh = m('white', 0xf4f4f4, { gloss: 0.5 }), st = m('metal', 0xd8dee2, { gloss: 0.9 })
  shell(c, 17, 15, H, { floor: m('marble', 0xc8ccd0, { gloss: 1 }), walls: wall(0xe8e8ec), skirt: m('rubber', 0x2a2a30), win: 0xffffff, door: { w: 2.4, h: 2.6 } })
  board(c, 'town_sign5', 3, 0, 3.9, 15, Math.PI, 4.6, { e: 0.9, frame: 0xb01e32 })
  for (const x of [-1, 1]) c.box(x * 8.5 - 0.02, 3.2, 0.2, x * 8.5 + 0.02, 3.5, 14.8, m('white', 0xb01e32))
  // show places
  for (const [x, z, yaw] of [[-4.6, 5.2, 0.7], [4.6, 5.2, -0.7], [0, 9.6, 1.6]]) {
    c.lathe(x, 0, z, [[2.45, 0], [2.45, 0.05], [2.35, 0.07], [0, 0.07]], m('metal', 0x3a3c44, { gloss: 0.8 }), { seg: 32 })
    c.lathe(x, 0.02, z, [[2.47, 0], [2.47, 0.025]], glow(0xfff0d0, 2), { seg: 32, dens: 0.3 })
    c.anchor('showCar', x, z, yaw, 0.07)
    c.down(x - 1.1, z - 1.1, H, { power: 8, color: 0xfff6ea }); c.down(x + 1.1, z + 1.1, H, { power: 8, color: 0xfff6ea })
    const px = x + (x > 0 ? -2.6 : 2.6); if (x) { c.bar([px, 0, z - 1.9], [px, 1.05, z - 1.9], 0.02, st); c.box(px - 0.25, 1.05, z - 1.92, px + 0.25, 1.35, z - 1.89, wh); for (const [y, w, col] of [[1.27, 0.4, 0xb01e32], [1.27 - 0.08, 0.3, 0x2a2a30], [1.27 - 0.13, 0.34, 0x2a2a30], [1.27 - 0.18, 0.22, 0x2a2a30]]) c.box(px - w / 2, y, z - 1.925, px + w / 2, y + (y === 1.27 ? 0.06 : 0.02), z - 1.92, m('white', col)); c.lathe(px, 0, z - 1.9, [[0.2, 0], [0.2, 0.02], [0.02, 0.05]], st) }
  }
  // sales desks in the far corners
  for (const s of [-1, 1]) {
    officeDesk(c, s * 6.4, 11.9, 0, { desk: 'pol_desk_c', chair: 't_execchair', use: 'office', gap: 0.2 })
    for (const dx of [-0.5, 0.5]) seat(c, 'pol_armchair', s * 6.4 + dx, 10.5, 0, { back: true, o: { s: 0.9 } })
    c.npc('worker', s * 6.4, 13.0, Math.PI, { does: 'desk', near: [s * 6.4, 12.9], look: 'office' })
    c.box(s * 4.6 - 0.04, 0, 10.4, s * 4.6 + 0.04, 1.4, 13.6, m('mosaic', 0x8ab8c8), { col: true })
  }
  // waiting corner
  G.row(c, 't_sofa', -7.9, 2.4, Math.PI / 2, { n: 3, pitch: 0.55, kind: 'sofa', tint: 0x4a2a2a }); c.item('t_table_oval', -6.6, 2.4, 0, { s: 0.75 }); F.vending(c, 7.9, 2.4, -Math.PI / 2); c.item('t_coffee', 7.9, 3.8, -Math.PI / 2, { y: 0.8 }); F.table(c, 7.9, 3.8, 0, { w: 0.7, d: 0.7 })
  for (const [x, z] of [[-8, 0.6], [8, 0.6], [-8, 14.4], [8, 14.4], [-2.4, 14.4], [2.4, 14.4]]) F.plant(c, x, z, { h: 2.1, pot: 0x2a2a30 })
  poster(c, 'town_post2', 1, -8.5, 2.0, 8, Math.PI / 2, 1.4, 1.4); poster(c, 'town_post1', 2, 8.5, 2.0, 8, -Math.PI / 2, 1.4, 1.8)
  c.anchor('counter', 0, 12.4, 0); c.use('service', 6.4, 9.6, 0, { id: 'testdrive', price: 0, emote: 'shrug', time: 2 })
  c.npc('patron', -2.2, 7.4, -0.8, { does: 'browse' }); c.npc('patron', 2.4, 3.4, 0.8, { does: 'browse' }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 1 })
  for (const x of [-5.6, 0, 5.6]) for (const z of [2.2, 7.4, 12.6]) c.panel(x, z, H, { w: 1.2, d: 1.2, power: 5.5, color: 0xf8faff })
  for (const [x, z] of [[0, 2.4], [0, 5], [-2.2, 7.4], [2.4, 3.4], [-7.4, 6], [7.4, 6], [-7.6, 9], [2.8, 12.4], [-2.8, 12.4]]) c.spot('walk', x, z)
  return c
}
