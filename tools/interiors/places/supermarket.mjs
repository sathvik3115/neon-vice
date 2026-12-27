// Bright and cheap: aisles, a wall of bottle coolers, fresh produce, two checkouts and a stock room. Shelving, coolers,
// produce stand, checkouts and trolleys from the shop pack. Two layouts: aisles running in from the door, or across.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('supermarket', { env: 'hall', ambient: [0.07, 0.072, 0.075], sheet: 1024, density: 8 })
  c.level(0, -8, 0, 8, 19)
  c.paints = [0xffffff, 0xd8f0dc, 0xffe4cc, 0xdce6f8]
  const H = 4, st = m('metal', 0xd8dce0), sk = m('rubber', 0x4a5058), wl = m('plaster', 0xf6f2e4, { paint: true })
  c.suite(H, [
    [-8, 0, 8, 14.6, { floor: m('concrete'), ceil: m('ceiltile'), wall: wl, skirt: sk }],
    [-8, 14.8, 1, 19, { floor: m('concrete', 0xb0b0ac), ceil: m('ceiltile', 0xc8c8c0), wall: m('brick', 0xe0dcd0) }],
  ], [[0, -0.05, 2, { h: 2.6, frame: null }], [-6.4, 14.7, 1.3, { frame: st }]])
  c.floor(-8, 0, 8, 14.6, m('checker', 0xf8f4ec, { size: 2.4 }), 0.002)
  F.entrance(c, { w: 2, h: 2.6 }); c.anchor('entry', 0, 1.6)
  for (const x of [-4.8, 4.8]) c.window(x, 0, 0, 4.6, 2.3, 0.7, { bars: 3, frame: 0xd8dce0, power: 8 })
  for (const [y, k] of [[2.85, 0xe0506a], [2.98, 0x3fa8a0]]) { c.box(-8, y, 0, -7.98, y + 0.12, 14.6, { X: m('white', k) }); c.box(7.98, y, 0, 8, y + 0.12, 14.6, { x: m('white', k) }); c.box(-8, y, 14.58, 8, y + 0.12, 14.6, { z: m('white', k) }) }
  // aisles of packed shelving, with a number board over each
  const board = (x, z, a) => { c.at(x, z, a, () => { c.box(-0.5, 2.7, -0.03, 0.5, 3.1, 0.03, { Z: m('white', 0x2f8f88), z: m('white', 0x2f8f88), top: st }); for (const q of [-0.4, 0.4]) c.bar([q, 3.1, 0], [q, H, 0], 0.008, st, 4); c.quad([0.4, 2.8, -0.035], [-0.8, 0, 0], [0, 0.2, 0], m('sign4', 0xffffff, { sub: 2, e: 0.6 })) }) }
  const unit = ['u_aisle_b', 'u_aisle_c']
  if (!v) {
    for (let i = 0; i < 4; i++) { const x = -4.6 + i * 2.7; for (const [k, z] of [7.0, 10.4].entries()) for (const q of [1, -1]) c.item(unit[(i + k + (q > 0 ? 0 : 1)) % 2], x + q * 0.34, z, q > 0 ? 0 : Math.PI, { s: 0.62 }); board(x, 8.7, 0) }
  } else {
    for (const [j, z] of [6.6, 9.2, 11.8].entries()) { for (const [k, x] of [-3.6, -0.5].entries()) for (const q of [1, -1]) c.item(unit[(j + k + (q > 0 ? 0 : 1)) % 2], x, z + q * 0.34, -q * Math.PI / 2, { s: 0.62 }); board(-2.05, z, Math.PI / 2) }
    for (const z of [6.0, 8.6]) c.item('shp_shelf_b', 3.4, z, z > 7 ? Math.PI / 2 : -Math.PI / 2, { s: 0.85 })
  }
  F.cooler(c, -4.4, 14.2, Math.PI, { n: 1 }); for (let i = 0; i < 5; i++) c.item(['u_bottles_a', 'u_bottles_b', 'u_bottles_c'][i % 3], -3.25 + i * 1.19, 14.38, Math.PI, {}); c.neon([[-3.85, 1.9, 14.3], [2.1, 1.9, 14.3]], 0x9ae8ff, { out: [0, 0, -1], power: 2.2, r: 0.012 }); c.picture(-1.4, 2.6, 14.6, Math.PI, 3.2, 0.8, 'sign3', { sub: 1, frame: null, e: 1.1 })
  // chest freezers and produce
  for (const z of [6.4, 9.0]) { c.box(6.9, 0, z - 1.15, 7.95, 0.85, z + 1.15, { side: m('metal', 0xf0f4f6), top: m('white', 0xb8d8e8, { gloss: 1, e: 0.25 }) }, { col: true }); c.quad([7.0, 0.862, z + 1.05], [0.85, 0, 0], [0, 0, -2.1], m('boxes', 0xe8f4ff, { fit: [0, 0, 0.6, 0.98], e: 0.1 })) } c.picture(8, 2.3, 7.7, -Math.PI / 2, 2.4, 0.6, 'sign3', { sub: 1, frame: null, e: 1 })
  for (const z of [6.0, 10.2]) c.item('u_produce', -7.35, z, Math.PI / 2); c.picture(-8, 2.3, 8, Math.PI / 2, 3.6, 0.9, 'sign3', { sub: 0, frame: null, e: 0.9, tint: 0xd0ffd0 })
  // checkouts
  for (const [i, x] of [2.8, 5.6].entries()) { c.item(i ? 'u_checkout_b' : 'u_checkout', x, 3.0, 0, { s: 0.75 }); c.bar([x, 0.95, 1.55], [x, 2.6, 1.55], 0.03, st); c.box(x - 0.2, 2.5, 1.45, x + 0.2, 2.8, 1.65, glow(i ? 0x60ff90 : 0xffd060, 1.4)); c.cb(x + 0.95, 0, 3.4, 0.45, 0.7, 0.4, m('panel', 0xd8c8a8), { col: true }) } c.picture(4.4, 3.4, 0.02, 0, 3.2, 0.8, 'sign3', { sub: 2, frame: 0x222222, e: 1.2 })
  F.shelf(c, 7.8, 2.4, -Math.PI / 2, { w: 2, h: 1.6, tile: 'mags' }); F.vending(c, -7.45, 1.4, Math.PI / 2); F.atm(c, -7.6, 2.8, Math.PI / 2); c.item('shp_cart', -2.5, 1.0, 0.1); c.item('shp_cart_b', -2.6, 2.3, 0.15)
  for (const z of [3, 6.4, 9.8, 12.9]) for (const x of [-5.9, -3.2, -0.5, 2.2, 5.6]) c.panel(x, z, H, { w: 0.35, d: 2.2, power: 4.6, color: 0xf0f6ff })
  // stock room
  F.door(c, -6.4, 14.7, Math.PI, { w: 1.3, tint: 0x9ab0b8 }); for (const [x, z, s] of [[-2.6, 18.2, 0.9], [-1.6, 18.3, 0.8], [-2.2, 17.2, 0.8], [-2.0, 15.4, 0.8]]) F.crate(c, x, z, x, s); F.crate(c, -2.5, 18.2, 0.3, 0.6, null, 0.72); F.shelf(c, -5.4, 18.8, Math.PI, { w: 3, h: 2.6, tile: 'boxes', tint: 0xd8c8a8, mat: st }); F.lockers(c, 0.75, 17.6, -Math.PI / 2, { n: 3 }); for (const x of [-5.4, -1.4]) c.panel(x, 16.8, H, { w: 1.2, d: 0.3, power: 5 }); c.anchor('safe', -7.2, 16.6, -Math.PI / 2)
  c.anchor('counter', 1.95, 3.4, Math.PI / 2); c.anchor('till', 1.95, 3.9, Math.PI / 2); c.use('shop', 1.95, 3.9, Math.PI / 2, { shop: 'grocery' }); c.npc('clerk', 3.65, 3.95, -Math.PI / 2, { does: 'serve', look: 'shopkeeper', route: [[3.65, 3.95]] }); c.npc('clerk', 6.45, 4.0, -Math.PI / 2, { does: 'serve', look: 'shopkeeper', route: [[6.45, 4.0]] }); c.npc('patron', -3.25, 6, 0, { does: 'browse', n: 5 })
  const spots = !v ? [[-3.6, 6.2, -1.57], [-2.9, 10.2, 1.57], [-0.9, 7.4, -1.57], [-0.2, 11, 1.57], [1.8, 6.4, 1.57], [4.5, 10.6, -1.57], [-2.6, 13.3, 0], [0.4, 13.3, 0], [6.4, 7.6, 1.57], [-6.4, 8, -1.57]]
    : [[-3.6, 5.3, 0], [-0.5, 7.9, 0], [-3.6, 10.5, 0], [-0.5, 10.5, 3.14], [2.4, 6.0, 1.57], [4.6, 8.6, -1.57], [-2.6, 13.2, 0], [0.4, 13.2, 0], [6.4, 7.6, 1.57], [-6.4, 6, -1.57]]
  for (const [x, z, y] of spots) c.spot('browse', x, z, y)
  return c
}
