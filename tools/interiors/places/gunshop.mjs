// Ammo Depot: a pegboard wall of long guns, glass counters, crates, and a two-lane range behind a steel door.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export default () => {
  const c = new Cell('gunshop', { env: 'interior', ambient: [0.035, 0.035, 0.03] })
  c.level(0, -5, 0, 5, 9); c.level(0, 5.2, 0, 9.4, 14)
  const H = 3.2, sk = m('rubber', 0x3a3a3a), st = m('metal', 0x6a7278)
  c.suite(H, [
    [-5, 0, 5, 9, { floor: m('concrete', 0xb0a898), ceil: m('ceiltile', 0xd8d4c8), wall: m('planks', 0x9a7a50), skirt: sk }],
    [5.2, 0, 9.4, 14, { floor: m('concrete', 0x9a9a98), ceil: m('ceiltile', 0x9a9a98), wall: m('brick', 0xc8b8a8), skirt: sk }],
  ], [[0, -0.05, 1.8, { h: 2.5, frame: null }], [5.1, 4.4, 1.1, { frame: st }]])
  F.entrance(c, { frame: 0x5a6068 }); c.anchor('entry', 0, 1.4)
  c.window(-3.2, 0, 0, 2.2, 1.3, 1.2, { frame: 0x3a3a3a, blinds: 0.7, power: 5, bars: 5 }); c.window(3.2, 0, 0, 2.2, 1.3, 1.2, { frame: 0x3a3a3a, blinds: 0.7, power: 5, bars: 5 })
  // the wall of guns
  c.picture(-1.4, 1.95, 9, Math.PI, 5.6, 1.7, 'pegboard', { frame: 0x4a3424, tint: 0xd8c8a8 }); for (let i = 0; i < 3; i++) c.at(-3.2 + i * 1.8, 8.93, Math.PI, () => c.quad([-0.86, 1.2, 0], [1.72, 0, 0], [0, 1.5, 0], m('gunboard', 0xffffff, { fit: true })))
  c.picture(3.6, 2.4, 9, Math.PI, 2.2, 0.55, 'sign2', { sub: 3, frame: 0x222222, e: 1.2 })
  for (const x of [-3.2, -1.4, 0.4]) c.down(x, 8.0, H, { power: 6, cone: 1 })
  F.vitrine(c, -3.5, 6.6, Math.PI, { w: 2, tile: 'gunboard', fit: [0, 0, 1, 0.3] }); F.vitrine(c, -1.4, 6.6, Math.PI, { w: 2, tile: 'gunboard', fit: [0, 0.35, 1, 0.65] }); F.vitrine(c, 0.7, 6.6, Math.PI, { w: 2, tile: 'gunboard', fit: [0, 0.68, 1, 0.98] }); F.till(c, 1.35, 1.05, 6.6, 0)
  // shelves of cartridges, crates, a stuffed barrel of rods
  F.shelf(c, -4.82, 2.2, Math.PI / 2, { w: 1.8, h: 2.1, tile: 'cans', tint: 0xa8a890, mat: st }); for (const z of [3.6, 4.4, 5.2]) c.item('pol_shelf', -4.75, z, Math.PI / 2, { tint: 0xd8d0b0 }); c.item('pol_boxes_b', -4.7, 6.0, Math.PI / 2, { s: 0.9 }); c.item('pol_box', -3.6, 1.0, 0.4); c.item('pol_box', 4.6, 3.6, 2.0); c.item('shp_case', 2.9, 6.7, Math.PI, { tint: 0xd0c8b8 }); F.gondola(c, 1.6, 3.4, Math.PI / 2, { w: 2.4, h: 1.4, tiles: ['boxes', 'boxes'] }); F.lockers(c, 4.72, 7.8, -Math.PI / 2, { n: 4, tint: 0xb0c0a0 })
  F.crate(c, 4.4, 1.0, 0.1, 0.8); F.crate(c, 4.35, 1.05, 0.4, 0.55, null, 0.64); F.crate(c, 3.6, 0.75, 0.3, 0.6); for (const [x, z] of [[4.4, 2.2], [4.5, 2.95]]) c.lathe(x, 0, z, [[0.27, 0], [0.29, 0.05], [0.29, 0.4], [0.3, 0.42], [0.29, 0.44], [0.29, 0.82], [0.27, 0.85], [0, 0.85]], m('metal', 0x5a6a48)); c.col(4.1, 0, 1.9, 4.8, 0.85, 3.3)
  c.item('pol_frame', 4.94, 6.0, -Math.PI / 2, { y: 1.6 }); c.item('pol_poster', -4.95, 6.9, Math.PI / 2, { y: 1.7 }); c.picture(-5, 2.6, 7.2, Math.PI / 2, 0.8, 0.8, 'shield', { frame: 0x5a4020 })
  for (const [x, z] of [[-2.5, 3], [1.8, 3], [-2.5, 5.4], [1.8, 5.4]]) c.panel(x, z, H, { w: 1.2, d: 0.3, power: 5.6, color: 0xfff0d0 })
  // the range
  F.door(c, 5.1, 4.4, -Math.PI / 2, { tint: 0x7a8a90 }); for (const x of [5.25, 7.3, 9.35]) c.box(x - 0.05, 0, 5.6, x + 0.05, 2.2, 7.0, m('panel', 0x5a6a58), { col: true }); for (const x of [6.28, 8.32]) { c.box(x - 0.97, 0.98, 6.2, x + 0.97, 1.04, 6.7, wood(0x6a4a30), { bot: true }); c.col(x - 0.97, 0, 6.2, x + 0.97, 1.04, 6.7); c.at(x, 13.4, Math.PI, () => { c.box(-0.3, 1.0, -0.02, 0.3, 1.9, 0, m('white', 0xf0ead8)); for (const [r, k] of [[0.26, 0x222222], [0.19, 0xf0ead8], [0.12, 0x222222], [0.05, 0xd03030]]) c.at(0, 0, 0, () => c.patch(16, 1, (s, t) => { const a = s * 6.2832; return [Math.cos(a) * r * (1 - t), 1.45 + Math.sin(a) * r * (1 - t), 0.01 + (0.3 - r) * 0.03] }, 1, 1, m('white', k), { wrap: true, dens: 0.3 })) }); c.panel(x, 12.6, H, { w: 1, d: 0.3, power: 7 }); c.panel(x, 4.2, H, { w: 1, d: 0.3, power: 6 }) }
  c.box(5.2, 0, 13.7, 9.4, 1.0, 14, m('concrete', 0xb09870)); c.box(5.25, 0, 8.5, 9.35, 0.04, 8.56, m('white', 0xe0b030)); c.anchor('range', 6.28, 5.7, 0); c.anchor('range', 8.32, 5.7, 0); c.picture(7.3, 2.5, 0, 0, 1.6, 1.1, 'notices'); for (const x of [6.0, 6.9]) { c.item('pol_visitor', x, 0.6, 0); c.at(x, 0.6, 0, () => c.seat(0, 0.03, 0, 'chair', { exit: [0, 0.65] })) }
  c.anchor('counter', -1.4, 5.8, 0); c.anchor('till', 1.35, 5.8, 0); c.use('shop', 1.0, 5.8, 0, { shop: 'ammo' })
  c.npc('clerk', -1.4, 7.7, Math.PI, { does: 'serve', route: [[-1.4, 7.7], [0.9, 7.7], [-3.3, 7.7]] }); c.npc('patron', -3.2, 4.6, -Math.PI / 2, { does: 'browse', n: 1 }); for (const [x, z] of [[-3.8, 3.4], [0, 4.6], [3.1, 4.2]]) c.spot('walk', x, z)
  return c
}
