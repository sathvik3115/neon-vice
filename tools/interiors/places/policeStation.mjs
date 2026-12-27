// Front hall with a high desk, the squad room behind it, three cells and an interview room.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import { G } from '../packs/groups.mjs'
export default () => {
  const c = new Cell('policeStation', { env: 'hall', ambient: [0.05, 0.055, 0.06], sheet: 1024, density: 8 })
  c.level(0, -6, 0, 11.4, 17)
  const H = 3.6, dk = wood(0x6a4426), bl = m('white', 0x3a5a8a), sk = m('rubber', 0x3a4450), cr = m('plaster', 0xe4e0cc), st = m('metal', 0x7a8894)
  c.suite(H, [
    [-6, 0, 6, 7, { floor: m('checker', 0xd8dcd8), ceil: m('ceiltile'), wall: cr, skirt: sk, dado: bl }],
    [-6, 7.2, 6, 17, { floor: m('terrazzo', 0xa8b8b0), ceil: m('ceiltile'), wall: cr, skirt: sk }],
    [6.2, 7.2, 11.4, 17, { floor: m('concrete', 0xa0a4a4), ceil: m('concrete', 0xb0b0ac), wall: m('brick', 0xc0ccc8), skirt: sk }],
    [6.2, 0, 11.4, 7, { floor: m('terrazzo', 0x8a9490), ceil: m('ceiltile', 0xb8b8b0), wall: m('panel', 0x9ab0a8), skirt: sk }],
  ], [[0, -0.05, 1.8, { h: 2.5, frame: null }], [4.4, 7.1, 1.1, { frame: st }], [-2.4, 7.1, 3.0, { h: 1.1, y: 1.2, frame: st }], [6.1, 9.0, 1.1, { frame: st }], [8.0, 7.1, 1.1, { frame: st }]])
  F.entrance(c, { frame: 0x3a5a8a }); c.anchor('entry', 0, 1.4)
  for (const x of [-3.6, 3.6]) c.window(x, 0, 0, 2.4, 1.6, 1.2, { frame: 0xd8dce0, blinds: 0.45, power: 7 })
  // front desk: the long counter with its window frame, public side towards the door
  c.item('pol_counter', -1.75, 4.1, Math.PI, { col: [[-3.9, 0, -1.28, 3.9, 1.12, -0.45], [2.3, 0, -0.3, 3.9, 1.05, 1.28]] })
  c.picture(-2.4, 2.95, 7, Math.PI, 2.6, 0.65, 'sign1', { sub: 0, frame: 0x222222, e: 0.7 }); c.picture(1.6, 2.2, 7, Math.PI, 1.0, 1.0, 'shield', { frame: 0x3a2a1c }); c.picture(3.0, 2.8, 7, Math.PI, 0.5, 0.5, 'clock', { frame: null })
  for (const z of [0.9, 1.75, 2.45]) G.chair(c, 'pol_visitor', -5.45, z, Math.PI / 2)
  G.row(c, 'pol_bench', 5.45, 1.7, -Math.PI / 2, { n: 2, pitch: 0.58 }); G.row(c, 'pol_bench', 5.45, 3.2, -Math.PI / 2, { n: 2, pitch: 0.58 }); c.item('pol_lowtable', 4.6, 0.75, 0, { s: 0.8 })
  c.item('pol_frame', 6 - 0.06, 4.55, -Math.PI / 2, { y: 1.35 }); c.item('pol_poster', 6 - 0.04, 1.0, -Math.PI / 2, { y: 1.45 }); c.item('pol_poster', -5.96, 4.6, Math.PI / 2, { y: 1.45 }); c.picture(-6, 2.1, 2.4, Math.PI / 2, 1.2, 1.0, 'notices', { frame: 0x8a5a34 })
  F.vending(c, 5.4, 5.6, -Math.PI / 2); F.plant(c, -5.5, 0.6, { h: 1.5 }); for (const x of [-3, 3]) for (const z of [2, 5.6]) c.panel(x, z, H, { w: 1.2, d: 0.6, power: 5.5 })
  // squad room: desks in two rows, a briefing table at the back, evidence on the shelves
  F.door(c, 4.4, 7.1, 0, { tint: 0x8aa0b8, glass: true })
  G.desk(c, -4.6, 9.5, Math.PI, { desk: 'pol_desk_c', use: 'police' }); G.desk(c, -4.6, 12.2, 0, { desk: 'pol_desk_d', use: 'police' }); G.desk(c, -1.3, 9.7, Math.PI, { desk: 'pol_desk_d', use: 'police' }); G.desk(c, -1.3, 12.4, 0, { desk: 'pol_desk_c', use: 'police' })
  c.item('pol_table', -2.6, 15.0, 0, { s: 0.92 }); for (const x of [-3.6, -2.6, -1.6]) { G.chair(c, 'pol_armchair', x, 14.0, 0, { s: 0.9, back: true }); G.chair(c, 'pol_armchair', x, 16.0, Math.PI, { s: 0.9, back: true }) }
  c.item('pol_board', 0.2, 16.4, Math.PI - 0.4, { col: true }); c.picture(-2.6, 2.0, 17, Math.PI, 2.6, 1.4, 'notices', { frame: 0x8a5a34 })
  for (const x of [1.3, 2.0, 2.7]) c.item('pol_shelf', x, 16.75, Math.PI); c.item('pol_boxes_b', 4.0, 16.7, Math.PI); c.item('pol_box', 5.1, 16.4, 2.7)
  c.item('pol_shelves', 5.75, 9.9, Math.PI, {}); c.item('pol_boxes_a', 4.0, 12.2, -Math.PI / 2, { s: 0.85 }); c.item('off_cooler', 2.6, 7.5, 0)
  F.lockers(c, 5.72, 13.4, -Math.PI / 2, { n: 6, tint: 0x8aa0c0 }); F.cupboard(c, -5.7, 15.4, Math.PI / 2, { w: 1.6, h: 2.1, mat: m('metal', 0x6a7a88), label: 'cupboard', inside: 'gunboard', sound: 'metal' }); c.anchor('ammo', -4.9, 15.4, -Math.PI / 2)
  for (const x of [-3.6, 0, 3.6]) for (const z of [9.4, 12, 14.8]) c.panel(x, z, H, { w: 1.2, d: 0.6, power: 4.6 }); c.window(-6, 11, Math.PI / 2, 2.6, 1.4, 1.2, { frame: 0xd8dce0, blinds: 0.5, power: 5 })
  c.anchor('terminal', -3.3, 8.3, 0); F.files(c, -5.2, 16.65, Math.PI, { n: 1 })
  // cells: a corridor along x = 6.2..8, cells to the east
  F.door(c, 6.1, 9.0, -Math.PI / 2, { tint: 0x7a8894 }); c.picture(9.6, 3.0, 7.2, 0, 1.6, 0.4, 'sign3', { sub: 3, frame: 0x222222, e: 0.9 }); for (const [i, z] of [7.6, 10.7, 13.8].entries()) { F.bars(c, 8.3, z + 3.1, 8.3, z, H, { door: 1.55 }); if (i) c.box(8.3, 0, z - 0.06, 11.4, H, z + 0.06, m('concrete', 0xc0ccc8), { col: true }); c.box(9.0, 0.42, z + 2.3, 11.3, 0.5, z + 3.0, st, { bot: true }); c.soft(9.05, 0.5, z + 2.32, 11.25, 0.6, z + 2.98, m('fabric', 0x8a96a0), { k: 8 }); c.col(9.0, 0, z + 2.3, 11.3, 0.58, z + 3.0); for (const x of [9.6, 10.6]) c.seat(x, z + 2.55, Math.PI, 'bench', { exit: [x, z + 1.7], cell: true }); F.toilet(c, 11.0, z + 0.9, -Math.PI / 2); c.panel(9.9, z + 1.55, H, { w: 0.9, d: 0.3, power: 3.4 }); c.anchor('cell', 9.8, z + 1.4, -Math.PI / 2) } c.box(8.3, 0, 16.9, 11.4, H, 17, m('concrete', 0xc0ccc8)); c.box(8.25, 0, 7.2, 11.4, H, 7.6, m('concrete', 0xc0ccc8), { col: true }); for (const z of [9, 12, 15]) c.panel(7.2, z, H, { w: 0.4, d: 1.2, power: 4 })
  // interview room
  F.door(c, 8.0, 7.1, Math.PI, { tint: 0x7a8894 }); F.table(c, 9.0, 3.4, 0, { w: 1.6, d: 0.8, top: st, leg: st }); F.steelChair(c, 9.0, 2.5, 0); F.steelChair(c, 8.6, 4.3, Math.PI); F.steelChair(c, 9.4, 4.3, Math.PI); c.pendant(9.0, 3.4, H, 1.2, { shade: 0x3a4a44, power: 7, color: 0xfff0c8, r: 0.28 }); c.cb(9.4, 0.8, 3.3, 0.3, 0.09, 0.2, m('metal', 0x2a2a2e)); c.picture(11.4, 1.8, 3.4, -Math.PI / 2, 2.2, 1.1, 'metal', { tint: 0x8a98a0, frame: 0x2a2a2a })
  c.use('bell', 0, 4.3, 0); c.anchor('counter', -1.1, 4.2, 0); c.npc('deskSergeant', -1.1, 6.0, Math.PI, { does: 'serve', cop: true, route: [[-1.1, 6.0], [-3.4, 6.0], [0.6, 6.0]] }); c.npc('officer', 0, 0, 0, { does: 'desk', near: [-4.6, 8.6], cop: true }); c.npc('officer', 0, 0, 0, { does: 'desk', near: [-1.3, 13.3], cop: true }); c.npc('officer', 2.0, 11, 0, { does: 'wander', cop: true }); c.npc('prisoner', 9.6, 9.2, -Math.PI / 2, { does: 'cell' }); c.npc('prisoner', 9.6, 15.4, -Math.PI / 2, { does: 'cell', sit: true }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 2 })
  for (const [x, z] of [[2, 8.6], [2, 14], [-2.6, 14.6], [4.2, 10.6], [7.2, 12.5]]) c.spot('walk', x, z)
  return c
}
