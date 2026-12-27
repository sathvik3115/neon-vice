// Respray and repair: a drive-in bay with a lift, a spray corner, tools, tyres and a small office. The way in is the wide door.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('garage', { env: 'hall', ambient: [0.045, 0.046, 0.05], sheet: 1024, density: 8 })
  c.paints = [0xffffff, 0xf0e0d0, 0xd8e8f0, 0xe8f0d8]
  c.level(0, -5, 0, 9.4, 13)
  const H = 4.6, st = m('metal', 0x7a848c), red = m('metal', 0xc83a34, { gloss: 0.6 }), sk = m('white', 0x3a6a8a), yl = m('white', 0xe8b030)
  c.suite(H, [
    [-5, 0, 5, 13, { floor: c.pm('srf_concrete', v ? 0x9a9a96 : 0xc4c4c0, { size: 2.8, gloss: 0.35 }), ceil: m('metal', 0x8a9298, { size: 2 }), wall: v ? c.pm('srf_concrete', 0xd0ccc4, { size: 3, paint: true }) : c.pm('srf_brick', 0xd8d4cc, { size: 2.6, paint: true }), dado: sk }],
    [5.2, 0, 9.4, 6, { floor: m('checker', 0xd8d4c8), ceil: m('ceiltile'), wall: m('panel', 0xb89a70), skirt: m('rubber', 0x3a3a3a), h: 3.1 }],
  ], [[0, -0.05, 4.2, { h: 3.2, frame: st }], [5.1, 4.4, 1.1, { frame: st }], [5.1, 2.0, 1.8, { h: 1.1, y: 1.1, frame: st }]])
  // the roller door behind the player
  c.box(-2.1, 0, -0.12, 2.1, 3.2, -0.06, { Z: m('shutter', 0xc8ccd0) }); c.box(-2.4, 3.2, 0, 2.4, 3.75, 0.45, st, { bot: true }); c.col(-2.2, 0, -0.4, 2.2, 3.2, -0.06); for (const s of [-1, 1]) { c.box(s * 2.18 - 0.06, 0, 0, s * 2.18 + 0.06, 3.2, 0.1, yl); c.box(s * 1.5 - 0.05, 0.002, 0.4, s * 1.5 + 0.05, 0.004, 10.4, yl, { dens: 0.4 }) } c.picture(3.6, 2.9, 0, 0, 0.62, 0.155, 'sign2', { sub: 1, frame: 0x222222, e: 1.5 }); c.anchor('entry', 0, 1.6); c.anchor('garageBay', 0, 6.4, 0); c.anchor('door', 3.4, 0.9, Math.PI)
  for (const x of [-3.7, 3.7]) c.window(x, 0, 0, 1.3, 1.0, 2.2, { bars: 1, frame: 0x7a848c, power: 7, sill: false })
  // two-post lift
  for (const s of [-1, 1]) { c.cb(s * 1.95, 0, 6.4, 0.34, 3.3, 0.4, m('metal', 0x2a5aa0, { gloss: 0.6 }), { col: true }); c.box(s * 1.95 - 0.35, 0, 5.9, s * 1.95 + 0.35, 0.03, 6.9, st); c.bar([s * 1.75, 0.14, 6.4], [s * 1.0, 0.12, 5.4], 0.045, st); c.bar([s * 1.75, 0.14, 6.4], [s * 1.0, 0.12, 7.4], 0.045, st) } c.box(-1.95, 3.2, 6.3, 1.95, 3.35, 6.5, m('metal', 0x2a5aa0), { bot: true })
  // bench, tool wall, chests, tyres
  F.counter(c, -3.6, 12.6, 1.4, 12.6, { h: 0.95, d: 0.7, top: wood(0x8a6238), front: m('panel', 0x5a4630) }); c.picture(-1.1, 1.95, 13, Math.PI, 4.8, 1.5, 'pegboard', { frame: 0x3a3a3a }); c.cb(-2.8, 0.95, 12.5, 0.34, 0.3, 0.24, m('metal', 0x3a6a8a)); c.cb(0.6, 0.95, 12.6, 0.5, 0.26, 0.3, red); for (let i = 0; i < 5; i++) c.lathe(-1.9 + i * 0.22, 0.95, 12.7, [[0.05, 0], [0.05, 0.2], [0.03, 0.23]], m('white', [0xd04040, 0x3060a0, 0xe0b040, 0x40a070, 0xe8e8e8][i], { gloss: 0.5 }), { seg: 8 }); F.toolbox(c, 2.6, 12.55, Math.PI); F.toolbox(c, 3.7, 12.55, Math.PI); F.tyres(c, -4.5, 9.6, 5); F.tyres(c, -4.5, 8.7, 4); F.tyres(c, -4.45, 10.5, 3); for (let i = 0; i < 3; i++) { c.lathe(-4.55, 0, 2.2 + i * 0.7, [[0.27, 0], [0.29, 0.05], [0.29, 0.4], [0.3, 0.42], [0.29, 0.44], [0.29, 0.82], [0.27, 0.85], [0, 0.85]], m('metal', [0x3a6a9a, 0xc0a030, 0x9a3a30][i])) } c.col(-4.9, 0, 1.9, -4.2, 0.85, 3.9)
  // spray corner
  c.curtain(4.0, 0.2, 8.9, 1.9, 2.6, 0xc8d4d8); c.curtain(3.0, 0.2, 10.2, 2.4, 2.6, 0xc8d4d8, Math.PI / 2); c.bar([3.0, 2.8, 8.9], [5, 2.8, 8.9], 0.02, st); c.bar([3.0, 2.8, 8.9], [3.0, 2.8, 11.5], 0.02, st); for (const [i, z] of [9.6, 10.1, 10.6].entries()) c.lathe(4.7, 0, z, [[0.14, 0], [0.14, 0.34], [0.12, 0.36]], m('metal', [0xe0507a, 0x40b8b0, 0xe8b040][i], { gloss: 0.7 })); c.picture(5, 2.0, 10.2, -Math.PI / 2, 1.8, 0.45, 'sign4', { sub: 1, frame: null, e: 0.5 })
  c.picture(-5, 2.9, 6.4, Math.PI / 2, 4.4, 1.1, 'sign4', { sub: 1, frame: null, e: 0.8 }); c.picture(-5, 1.9, 4.6, Math.PI / 2, 0.8, 1.0, 'sunset'); F.vending(c, -4.5, 5.6, Math.PI / 2); c.picture(-5, 1.9, 7.4, Math.PI / 2, 0.9, 0.9, 'clock', { frame: null }); for (const z of [3.2, 6.4, 9.6]) for (const x of [-2.9, 2.9]) c.panel(x, z, H - 0.35, { w: 0.35, d: 1.9, power: 8, color: 0xf0f6ff }); for (const z of [3.2, 6.4, 9.6]) for (const x of [-2.9, 2.9]) c.bar([x, H - 0.35, z], [x, H, z], 0.012, st, 4)
  // parts shelving, a tool cart by the lift, boxed spares
  c.item('shp_rack', -4.55, 11.9, Math.PI / 2, { s: 0.8 }); c.item('hos_cart', v ? -2.9 : 2.9, 5.2, 0.4, { tint: 0xd86a5a }); c.item('pol_boxes_b', 1.9, 12.6, Math.PI, { s: 0.8 }); c.item('pol_box', -2.4, 8.2, 0.8); c.item('hos_bin', -4.6, 12.55, 0.3, { s: 1.4 })
  // office
  F.door(c, 5.1, 4.4, -Math.PI / 2, { tint: 0x9ab0b8 }); F.desk(c, 7.4, 2.0, -Math.PI / 2, { use: 'garage' }); F.steelChair(c, 6.0, 3.0, 0.6); F.files(c, 8.4, 5.65, Math.PI, { n: 2 }); F.waiting(c, 6.8, 5.65, Math.PI, { n: 2, col: 0x8a3a30 }); c.picture(7.3, 1.9, 0, 0, 1.4, 1.0, 'notices'); c.panel(7.2, 3, 3.1, { power: 6 }); F.plant(c, 9.0, 0.5, { h: 1.4 }); F.phone(c, 7.4, 0.82, 1.2, Math.PI / 2)
  c.anchor('counter', 4.2, 2.0, Math.PI / 2); c.anchor('terminal', 8.0, 1.8, -Math.PI / 2); c.use('shop', 4.2, 2.0, Math.PI / 2, { shop: 'garage' }); c.npc('mechanic', -1.1, 11.6, 0, { does: 'work', look: 'mechanic', route: [[-1.1, 11.6], [2.9, 11.6], [-3.0, 11.6]] }); c.npc('clerk', 0, 0, 0, { does: 'desk', near: [8.1, 2.0], look: 'mechanic' }); c.spot('walk', 0, 4)
  return c
}
