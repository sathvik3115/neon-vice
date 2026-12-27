// A law office: secretary and waiting room in front; behind it two lawyers' rooms, or a meeting room with its wall of books.
import { Cell } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, DEEP, m, F, wood, officeDesk } from '../packs/groups_town.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('lawoffice', { env: 'interior', ambient: [0.055, 0.05, 0.045], paints: DEEP })
  const H = 3.2, W = wall(0xe9e0cc), sk = wood(0x4a2c1c), carpet = m('carpet', v ? 0x3a4a6a : 0x6a2a30), planks = m('planks', 0x9a6a40)
  c.level(0, -4.8, 0, 4.8, 11.2)
  const rooms = [[-4.8, 0, 4.8, 5.8, { floor: planks, ceil: m('ceiltile'), wall: W, skirt: sk, dado: sk }]], open = [[0, -0.05, 1.6, { h: 2.45, frame: null }]]
  if (v) { rooms.push([-4.8, 6, 4.8, 11.2, { floor: carpet, ceil: m('ceiltile'), wall: W, skirt: sk }]); open.push([0, 5.9, 2.4, { h: 2.6, frame: sk }]) }
  else { rooms.push([-4.8, 6, -0.1, 11.2, { floor: carpet, ceil: m('ceiltile'), wall: W, skirt: sk }], [0.1, 6, 4.8, 11.2, { floor: carpet, ceil: m('ceiltile'), wall: W, skirt: sk }]); open.push([-2.4, 5.9, 1.1, { frame: sk }], [2.4, 5.9, 1.1, { frame: sk }]) }
  c.suite(H, rooms, open)
  F.entrance(c, { w: 1.6, h: 2.45, frame: 0x6a4426 }); c.anchor('entry', 0, 1.4)
  for (const x of [-3, 3]) c.window(x, 0, 0, 2.2, 1.5, 1.0, { frame: 0x6a4426, blinds: 0.35, power: 6 })
  // secretary with a computer, clients waiting on the leather sofa
  officeDesk(c, 2.6, 3.0, 0, { desk: 'pol_desk_c', chair: 't_deskchair', use: 'office' })
  G.row(c, 'hos_sofa_b', -4.34, 3.0, Math.PI / 2, { n: 3, pitch: 0.7, kind: 'sofa' }); c.item('pol_lowtable', -2.9, 3.0, Math.PI / 2, { s: 0.85 })
  for (const z of [1.2, 1.95]) c.item('t_filecab', 4.45, z, -Math.PI / 2); c.item('t_coatstand', -4.35, 0.55, 0); F.plant(c, 4.3, 5.3, { h: 1.6, pot: 0x6a4426 })
  board(c, 'town_sign1', 0, 0, 2.75, 5.8, Math.PI, 1.9, { e: 0.6 }); c.item('t_clock60', -4.75, 4.9, Math.PI / 2, { y: 2.0 }); c.picture(4.8, 1.8, 3.6, -Math.PI / 2, 1.1, 0.8, 'sunset', { frame: 0xc9a24e }); c.picture(-4.8, 1.85, 3.0, Math.PI / 2, 1.4, 0.9, 'deco', { frame: 0xc9a24e })
  lights(c, H, [-2.6, 2.6], [1.7, 4.4], { power: 5 })
  c.anchor('counter', 2.6, 1.8, 0); c.use('service', 1.9, 1.9, 0, { id: 'advice', price: 40, emote: 'shrug', time: 2.5 })
  c.npc('receptionist', 2.6, 3.8, Math.PI, { does: 'desk', near: [2.6, 4.1], look: 'receptionist' })
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 2 })
  if (!v) for (const [i, x] of [-2.45, 2.45].entries()) {
    F.shelf(c, x, 11.0, Math.PI, { w: 3.4, h: 2.3, tile: 'books' })
    officeDesk(c, x, 8.55, 0, { desk: i ? 'pol_desk_c' : 'pol_desk_d', chair: 't_execchair', use: 'office', gap: 0.25 })
    seat(c, 'pol_armchair', x - 0.55, 7.25, 0, { back: true }); seat(c, 'pol_armchair', x + 0.55, 7.25, 0, { back: true })
    c.window(i ? 4.8 : -4.8, 8.8, i ? -Math.PI / 2 : Math.PI / 2, 1.5, 1.3, 1.1, { frame: 0x6a4426, blinds: 0.5, power: 5 })
    poster(c, 'town_post3', 3, i ? 4.8 : -4.8, 1.8, 6.9, i ? -Math.PI / 2 : Math.PI / 2, 0.8, 0.8)
    lights(c, H, [x], [8.4], { power: 5 }); c.tableLamp(x + (i ? -0.55 : 0.45), 1.02, 8.45, { power: 1.6, base: 0x2a6a4a, shade: 0xbfe0a8 })
    c.npc('boss', x, 9.6, Math.PI, { does: 'desk', near: [x, 9.4], look: 'office' })
  } else {
    for (const x of [-3.0, 0, 3.0]) F.shelf(c, x, 11.0, Math.PI, { w: 2.9, h: 2.3, tile: 'books' })
    F.table(c, 0, 8.6, 0, { w: 3.6, d: 1.15, h: 0.78, top: m('wood', 0x5a3420, { gloss: 0.6 }) })
    for (const x of [-1.2, 0, 1.2]) { seat(c, 'pol_armchair', x, 7.55, 0, { back: true }); seat(c, 'pol_armchair', x, 9.65, Math.PI, { back: true }) }
    for (const [x, z] of [[-0.9, 8.5], [0.4, 8.75], [1.3, 8.4]]) c.item('t_papers', x, z, x, { y: 0.79, s: 0.75 })
    c.window(-4.8, 8.6, Math.PI / 2, 1.8, 1.4, 1.1, { frame: 0x6a4426, blinds: 0.4, power: 5 }); poster(c, 'town_post3', 3, 4.8, 1.8, 8.6, -Math.PI / 2, 1.1, 1.1)
    c.pendant(0, 8.6, H, 0.7, { shade: 0x2a6a4a, power: 5, r: 0.3, color: 0xfff0d0 }); lights(c, H, [-2.6, 2.6], [8.6], { power: 4 })
    c.npc('boss', 0, 9.65, Math.PI, { does: 'desk', near: [0, 9.6], look: 'office' }); c.npc('worker', -1.2, 7.55, 0, { does: 'desk', near: [-1.2, 7.6], look: 'office' })
    c.spot('walk', 3.4, 7.0); c.spot('walk', -3.4, 10)
  }
  c.spot('walk', 0, 2.6); c.spot('walk', -1.5, 4.6); c.spot('walk', 0.6, 4.8)
  return c
}
