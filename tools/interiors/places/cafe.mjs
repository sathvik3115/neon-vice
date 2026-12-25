// A Cuban coffee bar: yellow walls, patterned tiles, a pastry case, small marble tables, ceiling fans.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export default () => {
  const c = new Cell('cafe', { env: 'interior', ambient: [0.06, 0.055, 0.045] })
  c.level(0, -4.8, 0, 4.8, 8.6)
  const H = 3.5, dk = wood(0x5a3420), wh = m('plaster', 0xfff8ea), br = m('metal', 0xc9a24e, { gloss: 0.8 })
  c.room(-4.8, 0, 4.8, 8.6, H, { floor: m('mosaic', 0xe8c890), ceil: wh, wall: m('plaster', 0xf4c860), holes: { s: [{ at: 4.8, w: 1.8, h: 2.5, frame: null }] }, skirt: dk, cornice: dk, dado: dk })
  F.entrance(c, { frame: 0x7a4a2a }); c.anchor('entry', 0, 1.4)
  for (const [a, b] of [[-4.8, -1.05], [1.05, 4.8]]) c.box(a, 0.13, 0, b, 1.02, 0.02, { Z: m('panel', 0x3f8f80) }); c.box(-4.8, 0.13, 0, -4.78, 1.02, 8.6, { X: m('panel', 0x3f8f80) }); c.box(4.78, 0.13, 0, 4.8, 1.02, 8.6, { x: m('panel', 0x3f8f80) })
  for (const x of [-3, 3]) c.window(x, 0, 0, 2.6, 1.7, 1.15, { bars: 2, frame: 0x7a4a2a, power: 6 })
  F.counter(c, -4.3, 5.9, 1.9, 5.9, { h: 1.12, d: 0.62, top: m('marble', 0xffffff), front: m('tile', 0x3f9f8f) }); F.vitrine(c, 3.2, 5.9, Math.PI, { w: 1.8, h: 1.25, tile: 'boxes', fit: [0, 0.5, 0.9, 0.74] }); F.till(c, 1.4, 1.12, 5.9, 0)
  // espresso machine with an eagle-topped dome
  c.box(-3.1, 1.12, 5.7, -2.1, 1.5, 6.15, m('metal', 0xd8a850, { gloss: 0.9 })); c.lathe(-2.6, 1.5, 5.92, [[0.2, 0], [0.24, 0.06], [0.2, 0.2], [0.08, 0.28], [0.03, 0.38], [0, 0.4]], br); for (const x of [-2.9, -2.6, -2.3]) c.bar([x, 1.34, 6.15], [x, 1.3, 6.32], 0.02, dk); for (let i = 0; i < 6; i++) c.lathe(-3.9 + (i % 3) * 0.13, 1.12, 5.8 + Math.floor(i / 3) * 0.14, [[0.03, 0], [0.045, 0.07]], m('white', 0xffffff, { gloss: 0.6 }), { seg: 8, two: true })
  F.shelf(c, -2.6, 8.4, Math.PI, { w: 3.6, h: 2.3, tile: 'bottles', mat: dk }); F.counter(c, 1.0, 8.28, 3.6, 8.28, { h: 0.95, d: 0.55, top: m('marble', 0xffffff), front: dk }); c.picture(2.2, 2.2, 8.6, Math.PI, 2.0, 1.3, 'menu', { frame: 0x5a3420, e: 0.5 }); F.cooler(c, 4.36, 7.9, -Math.PI / 2, { open: false }); c.neonSign(-2.6, 2.95, 8.6, Math.PI, 2.6, 'neon2', 1, 0x7af0d8, { power: 5 })
  const tb = (x, z, a) => { F.roundTable(c, x, z, { r: 0.4 }); for (const k of [0, Math.PI]) F.chair(c, x + Math.sin(a + k) * 0.78, z + Math.cos(a + k) * 0.78, a + k + Math.PI, { seat: 0x8a4a2a, frame: 0x4a2a18 }); c.lathe(x + 0.1, 0.8, z, [[0.02, 0], [0.07, 0.01]], m('white', 0xffffff), { seg: 8 }); c.lathe(x + 0.1, 0.81, z, [[0.025, 0], [0.035, 0.05]], m('white', 0xffffff), { seg: 8, two: true }) }
  tb(-3.4, 1.7, Math.PI / 2); tb(-3.4, 3.9, 0.3); tb(3.4, 1.7, Math.PI / 2); tb(3.4, 3.9, -0.3); tb(-1.2, 3.2, 0.8)
  for (let i = 0; i < 4; i++) F.stool(c, -0.9 + i * 0.75, 5.1, 0, { seat: 0x8a4a2a })
  // ceiling fans with a lamp
  for (const [x, z] of [[-2.2, 2.8], [2.2, 2.8], [-1, 6.6]]) { c.bar([x, H - 0.45, z], [x, H, z], 0.02, br); c.cyl(x, H - 0.52, z, 0.1, 0.12, br); for (let i = 0; i < 4; i++) c.at(x, z, i * 1.5708 + 0.3, () => c.box(-0.08, H - 0.46, 0.12, 0.08, H - 0.45, 0.75, dk, { bot: true })); c.lathe(x, H - 0.72, z, [[0.02, 0], [0.13, 0.06], [0.14, 0.15], [0.08, 0.2]], m('tile', 0xffe8c0, { fit: true, e: 1.8 })); c.light(x, H - 0.62, z, { size: [0.2, 0.2], color: 0xffd49a, power: 4.6, dir: null }) }
  c.picture(-4.8, 2.1, 2.8, Math.PI / 2, 1.4, 0.95, 'sunset'); c.picture(-4.8, 2.1, 5.2, Math.PI / 2, 0.8, 0.95, 'flamingo'); c.picture(4.8, 2.1, 2.8, -Math.PI / 2, 1.4, 0.95, 'deco'); c.picture(4.8, 2.15, 4.7, -Math.PI / 2, 0.45, 0.45, 'clock', { frame: null }); F.plant(c, 4.3, 0.6, { h: 1.6, pot: 0xc87850 }); F.plant(c, -4.3, 0.6, { h: 1.6, pot: 0xc87850 })
  c.anchor('counter', -0.5, 5.1, 0); c.anchor('till', 1.5, 5.15, 0); c.use('shop', 1.85, 5.15, 0, { shop: 'food' }); c.npc('waitress', -1.2, 6.8, Math.PI, { does: 'serve', look: 'shopkeeper', route: [[-1.2, 6.8], [1.4, 6.8], [-2.6, 6.8]] }); c.npc('patron', 0, 0, 0, { does: 'eat', n: 5 }); c.spot('walk', 0.6, 3); c.spot('walk', 1.2, 4.4)
  return c
}
