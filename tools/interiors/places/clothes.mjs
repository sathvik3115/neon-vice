// A loud mid-eighties boutique: pastel racks, mannequins on a lit plinth, three fitting rooms, a mirrored column.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export default () => {
  const c = new Cell('clothes', { env: 'interior', ambient: [0.07, 0.06, 0.07] })
  c.level(0, -5.6, 0, 5.6, 10)
  const H = 3.6, wh = m('plaster', 0xffffff), sk = m('white', 0xffffff, { gloss: 0.4 })
  c.room(-5.6, 0, 5.6, 10, H, { floor: m('tile', 0xf6eef0), ceil: wh, wall: m('plaster', 0xf8d6e0), walls: { w: m('stripes', 0xbfe6e2) }, holes: { s: [{ at: 5.6, w: 1.8, h: 2.5, frame: null }] }, skirt: sk, cornice: sk })
  F.entrance(c, { frame: 0xf0f0f0 }); c.anchor('entry', 0, 1.4)
  for (const x of [-3.5, 3.5]) c.window(x, 0, 0, 3, 2.3, 0.5, { bars: 0, frame: 0xffffff, power: 4.5 })
  F.mannequin(c, -4.4, 0.75, 0, { top: 0xf0708a, legs: 0xf4ead4 }); F.mannequin(c, -2.9, 0.75, 0, { top: 0xf4ead4, legs: 0x58b8b0 }); F.mannequin(c, 3.6, 0.75, 0, { top: 0x5a78b8, legs: 0xf4ead4 })
  // plinth
  c.lathe(0, 0, 4.2, [[1.25, 0], [1.25, 0.02], [1.25, 0.28], [1.2, 0.3], [0, 0.3]], m('white', 0xffffff, { gloss: 0.5 }), { seg: 28 }); c.lathe(0, 0.03, 4.2, [[1.27, 0], [1.27, 0.04]], glow(0xff70a8, 3), { seg: 28 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; c.light(Math.sin(a) * 1.4, 0.06, 4.2 + Math.cos(a) * 1.4, { size: [0.6, 0.05], color: 0xff70a8, power: 0.5, dir: null, range: 3 }) } c.col(-1.1, 0, 3.1, 1.1, 0.3, 5.3)
  F.mannequin(c, -0.45, 4.35, -0.4, { top: 0xf4f0e8, legs: 0xf4f0e8, y: 0.3 }); F.mannequin(c, 0.5, 4.1, 0.5, { top: 0x58c8c0, legs: 0xf08aa0, y: 0.3 }); c.down(0, 4.2, H, { power: 4, cone: 2 })
  F.rack(c, -3.4, 3.4, Math.PI / 2, { w: 2.2 }); F.rack(c, -3.4, 6.0, Math.PI / 2, { w: 1.8, pal: [0x2a2a34, 0xe8e0d0, 0x8a3a4a, 0x3a5a8a] }); F.rack(c, 3.2, 3.2, 0, { w: 1.9, pal: [0xf4f0e8, 0xf0c060, 0xf08aa0] }); F.rack(c, 3.2, 4.8, 0, { w: 1.9, pal: [0x5ab8c8, 0x8a5ab0, 0xf0f0f0] })
  for (const z of [2.6, 5.0]) { F.shelf(c, 5.42, z, -Math.PI / 2, { w: 2, h: 1.9, tile: 'boxes', tint: 0xf4d8e0, mat: m('white', 0xffffff) }) }
  // shoes on wall shelves
  for (const y of [1.0, 1.5, 2.0]) { c.box(-5.6, y, 1.9, -5.28, y + 0.03, 4.3, m('white', 0xffffff), { bot: true }); for (let i = 0; i < 6; i++) for (const d of [0, 0.11]) c.soft(-5.52, y + 0.03, 2.05 + i * 0.38 + d, -5.3, y + 0.11, 2.14 + i * 0.38 + d, m('vinyl', [0xf0f0f0, 0xe0506a, 0x2a2a30, 0x3fb8b0, 0xf0c050, 0xffffff][(i + y * 2) % 6 | 0]), { k: 3 }) }
  // fitting rooms
  for (const [i, x] of [-4.3, -2.8, -1.3].entries()) { F.curtainBox(c, x, 9.25, Math.PI, { w: 1.5, d: 1.5, h: 2.7, col: [0xd04a78, 0x3f9f98, 0x7a5ab0][i] }); c.down(x, 9.2, H, { power: 4 }); c.use('wardrobe', x, 8.9, 0) } c.anchor('wardrobe', -2.8, 8.9, 0); c.box(-5.05, 2.7, 8.45, -0.55, 3.1, 8.52, m('white', 0xf8d6e0)); c.picture(-2.8, 2.9, 8.45, Math.PI, 1.5, 0.375, 'sign2', { sub: 0, frame: null, e: 1.3 })
  // counter
  F.counter(c, 1.4, 8.0, 4.4, 8.0, { h: 1.08, top: m('marble', 0xffffff), front: m('white', 0x58c0b8, { gloss: 0.4 }) }); c.neon([[1.4, 0.16, 7.66], [4.4, 0.16, 7.66]], 0xff70a8, { out: [0, -0.2, -1], power: 0.8 }); F.till(c, 3.8, 1.08, 8.0, 0); c.neonSign(2.9, 2.75, 10, Math.PI, 2.8, 'neon1', 3, 0xff6aa8, { power: 6 }); c.neon([[1.3, 2.35, 9.95], [4.5, 2.35, 9.95]], 0x58e8e0, { out: [0, 0, -1], power: 1.2 }); F.shelf(c, 2.9, 9.8, Math.PI, { w: 2.6, h: 1.5, tile: 'boxes', tint: 0xe8d0d8, mat: m('white', 0xffffff) })
  c.picture(5.6, 2.85, 3.8, -Math.PI / 2, 2.4, 0.9, 'memphis', { frame: 0xffffff }); F.sofa(c, 0.2, 7.0, Math.PI, { col: 0xf4f0e8, n: 2, cush: 0xf08aa0 }); F.plant(c, 5.1, 9.4, { h: 1.9, pot: 0xffffff }); F.plant(c, 5.1, 0.6, { h: 1.7, pot: 0xf08aa0 }); c.picture(-5.59, 1.5, 7.2, Math.PI / 2, 0.9, 2.1, 'metal', { tint: 0xd0dce0, frame: 0xffffff })
  for (const [x, z] of [[-3.2, 2.2], [3.2, 2.2], [-3.2, 6.6], [3.2, 6.2]]) c.panel(x, z, H, { w: 1.2, d: 1.2, power: 3.2, color: 0xfff4ea }); for (const z of [2.6, 5]) c.down(4.6, z, H, { power: 3 })
  c.anchor('counter', 2.2, 7.2, 0); c.anchor('till', 3.8, 7.2, 0); c.use('shop', 3.6, 7.2, 0, { shop: 'clothes' }); c.npc('clerk', 2.9, 8.8, Math.PI, { does: 'serve', route: [[2.9, 8.8], [3.8, 8.8], [1.9, 8.8]] }); c.npc('patron', 3.2, 4.0, 0, { does: 'browse', n: 2 })
  for (const [x, z] of [[3.2, 4.0], [-2.5, 4.6], [1.9, 5.8], [-4.4, 4.7], [0, 2.2]]) c.spot('walk', x, z)
  return c
}
