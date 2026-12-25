// Chrome and pink vinyl: booths under the windows, a long counter with stools, the kitchen behind the pass.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export default () => {
  const c = new Cell('diner', { env: 'interior', ambient: [0.06, 0.055, 0.06] })
  c.level(0, -7, 0, 7, 11.2)
  const wall = m('plaster', 0xf6d9d4), skirt = m('wood', 0xf4f0ea), H = 3.4, teal = m('mosaic', 0x6fd0c8), metal = m('metal', 0xd8dce0, { gloss: 0.9 })
  c.room(-7, 0, 7, 7.6, H, { floor: m('checker', 0xffffff), ceil: m('plaster', 0xfbf4ea), wall, walls: { n: null }, holes: { s: [{ at: 7, w: 1.8, h: 2.5, frame: null }] }, skirt, cornice: skirt })
  c.wall(7, 7.7, -7, 7.7, H, wall, m('tile', 0xf0f4f2), { holes: [{ at: 3.0, w: 1.1, h: 2.4 }, { at: 9.2, w: 3.6, h: 1.0, y: 1.25 }, { at: 12.9, w: 1.1, h: 2.4 }], skirt, cornice: skirt })
  // tiled band under the counter wall and along the booths
  for (const [a, b] of [[-7, -6.55], [-5.25, 2.2]]) c.box(a, 0.13, 7.55, b, 1.05, 7.6, { z: teal, top: skirt })
  F.entrance(c); c.anchor('entry', 0, 1.4)
  for (const x of [-4.4, 4.4]) c.window(x, 0, 0, 3.6, 1.5, 1.25, { bars: 2, frame: 0xd8dce0, blinds: 0.22 })
  c.neon([[-6.6, 3.02, 0.12], [-1.3, 3.02, 0.12]], 0xff5a9a, { out: [0, 0, 1], power: 1.2 }); c.neon([[1.3, 3.02, 0.12], [6.6, 3.02, 0.12]], 0xff5a9a, { out: [0, 0, 1], power: 1.2 })
  // booths: pairs face each other across a table, along the window wall and the west wall
  const pair = (x, z, yaw, col) => c.at(x, z, yaw, () => { F.booth(c, 0, -0.95, 0, { col, out: -1 }); F.booth(c, 0, 0.95, Math.PI, { col, out: 1 }); c.box(-0.6, 0.76, -0.36, 0.6, 0.8, 0.36, m('terrazzo'), { bot: true, dens: 1 }); c.lathe(0, 0, 0, [[0.26, 0], [0.26, 0.02], [0.04, 0.05], [0.04, 0.76]], metal); c.col(-0.6, 0, -0.36, 0.6, 0.8, 0.36); c.cb(0.4, 0.8, 0, 0.12, 0.16, 0.1, metal); c.lathe(0.42, 0.8, 0.18, [[0.03, 0], [0.035, 0.12], [0.012, 0.18]], m('white', 0xc83030, { gloss: 0.6 }), { seg: 8 }); c.lathe(-0.25, 0.8, 0.1, [[0.05, 0], [0.12, 0.012]], m('white', 0xffffff, { gloss: 0.5 }), { seg: 10 }) })
  for (const [i, x] of [-5.55, -2.9].entries()) { pair(x, 1.25, Math.PI / 2, i ? 0x3fb8b0 : 0xe0506a); c.pendant(x, 1.25, H, 1.15, { shade: 0xe0506a, power: 3.4 }) }
  for (const [i, x] of [2.9, 5.55].entries()) { pair(x, 1.25, Math.PI / 2, i ? 0xe0506a : 0x3fb8b0); c.pendant(x, 1.25, H, 1.15, { shade: 0x3fb8b0, power: 3.4 }) }
  // the counter
  F.counter(c, -5.6, 5.5, 1.2, 5.5, { h: 1.12, d: 0.62, top: m('terrazzo'), front: m('metal', 0xe8ecee, { gloss: 0.9 }) })
  c.box(-5.62, 0.5, 5.18, 1.22, 0.62, 5.2, m('white', 0xe0506a, { gloss: 0.5 })); c.neon([[-5.6, 1.02, 5.13], [1.2, 1.02, 5.13]], 0x58e8e0, { out: [0, 0, -1], power: 0.9, r: 0.014 })
  for (let i = 0; i < 7; i++) F.stool(c, -5.1 + i * 0.98, 4.72, 0, { seat: i % 2 ? 0x3fb8b0 : 0xe0506a })
  F.till(c, 0.6, 1.12, 5.5, 0); c.lathe(-3.2, 1.12, 5.55, [[0.2, 0], [0.04, 0.03], [0.04, 0.12], [0.22, 0.14]], metal); c.lathe(-3.2, 1.27, 5.55, [[0.2, 0], [0.2, 0.05], [0.17, 0.09], [0, 0.1]], m('fabric', 0xd89a50)); c.lathe(-3.2, 1.25, 5.55, [[0.24, 0], [0.24, 0.14], [0.14, 0.24], [0.02, 0.26]], m('white', 0xd8e4e8, { gloss: 1, tint: [0.75, 0.82, 0.84] }), { seg: 12 })
  // back bar
  F.counter(c, -5.1, 7.25, -3.8, 7.25, { h: 0.95, d: 0.55, top: metal, front: teal }); c.box(-5.0, 0.95, 7.02, -4.5, 1.5, 7.42, metal); c.box(-4.4, 0.95, 7.07, -4.0, 1.42, 7.37, m('metal', 0xc83030, { gloss: 0.8 })); for (const x of [-4.87, -4.63]) c.lathe(x, 1.0, 7.0, [[0.06, 0], [0.09, 0.06], [0.08, 0.15]], m('white', 0x4a2a1a, { gloss: 1 }), { seg: 8 })
  c.picture(-4.5, 2.35, 7.6, Math.PI, 1.6, 1.1, 'menu', { frame: 0xd8dce0, e: 0.5 }); c.neonSign(-0.4, 2.85, 7.6, Math.PI, 3.2, 'neon1', 1, 0xff5a9a, { e: 5, power: 6 })
  c.neon([[-2.2, 2.4, 7.55], [1.4, 2.4, 7.55]], 0x58e8e0, { out: [0, 0, -1], power: 1.2 })
  F.jukebox(c, 6.55, 5.6, -Math.PI / 2); F.vending(c, 6.5, 4.0, -Math.PI / 2); c.picture(6.98, 2.1, 6.75, -Math.PI / 2, 0.7, 0.9, 'sunset'); c.picture(-6.98, 2.05, 3.4, Math.PI / 2, 1.3, 1.0, 'flamingo'); c.picture(-6.98, 2.05, 5.4, Math.PI / 2, 1.0, 1.0, 'memphis')
  c.picture(4.0, 2.7, 7.6, Math.PI, 0.42, 0.42, 'clock', { frame: null }); F.plant(c, -6.5, 7.0, { h: 1.8 }); F.plant(c, 1.15, 0.5, { h: 1.3, kind: 'leaves' })
  for (const [x, z] of [[-4.5, 4.2], [-1.2, 4.2], [2.6, 4.2], [5.4, 4.4]]) c.panel(x, z, H, { w: 1.3, d: 0.5, power: 5, color: 0xffeed8 })
  // kitchen
  c.room(-7, 7.8, 1.6, 11.2, H, { floor: m('tile', 0xb8583c), ceil: m('ceiltile'), wall: m('tile', 0xf0f4f2), walls: { s: null }, skirt: null })
  F.kitchen(c, -2.6, 10.8, Math.PI, { w: 4.6, mat: metal, top: metal }); F.cooler(c, -6.4, 9.0, Math.PI / 2, { n: 1 }); F.shelf(c, 1.4, 9.6, -Math.PI / 2, { tile: 'cans', mat: metal }); F.table(c, -2.4, 9.1, 0, { w: 2.2, d: 0.7, h: 0.92, top: metal, leg: metal })
  for (const x of [-4.6, -0.8]) c.panel(x, 9.5, H, { power: 6 })
  F.door(c, 4.0, 7.7, Math.PI, { tint: 0x9adcd4 }); F.door(c, -5.9, 7.7, Math.PI, { tint: 0xd8dce0, glass: true })
  // washroom
  c.room(1.8, 7.8, 7, 11.2, H, { floor: m('mosaic', 0xd8e8e4), ceil: m('plaster'), wall: m('tile', 0xf4c8cc), walls: { s: null } })
  F.basin(c, 6.72, 9.0, -Math.PI / 2); F.basin(c, 6.72, 9.9, -Math.PI / 2); for (const x of [2.5, 3.9]) { F.toilet(c, x, 10.8, Math.PI); c.box(x + 0.7, 0.15, 9.7, x + 0.74, 2.2, 11.2, m('panel', 0x7ac8c0), { col: true }) }
  c.panel(4.4, 9.4, H, { w: 1.2, d: 0.4, power: 5 })
  c.anchor('counter', -2.4, 4.6, 0); c.anchor('till', 0.6, 4.75, 0); c.use('shop', 0.6, 4.75, 0, { shop: 'food' }); c.anchor('seats', -4.2, 2.6)
  c.npc('waitress', -2.6, 6.4, Math.PI, { does: 'serve', look: 'shopkeeper', route: [[-2.6, 6.4], [0.6, 6.4], [-4.4, 6.5]] }); c.npc('cook', -2.4, 9.75, 0, { does: 'work' })
  c.npc('patron', 0, 0, 0, { does: 'eat', seats: 5 }); c.spot('walk', 0, 3.2)
  return c
}
