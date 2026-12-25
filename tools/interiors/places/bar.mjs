// A dark wooden bar with a back wall of bottles, booths, a pool table, beer neon and a jukebox.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export default () => {
  const c = new Cell('bar', { env: 'interior', ambient: [0.05, 0.036, 0.04] })
  c.level(0, -6, 0, 6, 10); c.level(0, -6, 10.2, -1, 13)
  const H = 3.3, dk = wood(0x6a3c22), br = m('metal', 0xc9a24e, { gloss: 0.8 })
  c.suite(H, [
    [-6, 0, 6, 10, { floor: m('planks', 0x7a4e30), ceil: m('plaster', 0x7a5a4a), wall: m('brick', 0xb07860), skirt: dk, cornice: dk, dado: dk }],
    [-6, 10.2, -1, 13, { floor: m('mosaic', 0x9ab0a8), ceil: m('plaster', 0xe8e0d0), wall: m('tile', 0xa8c8b8) }],
  ], [[0, -0.05, 1.5, { h: 2.4, frame: null }], [-3.6, 10.1, 1.1, { frame: dk }]])
  F.entrance(c, { w: 1.5, h: 2.4, mat: m('wood', 0x7a4a2a) }); c.anchor('entry', 0, 1.4)
  for (const x of [-3.6, 3.6]) c.window(x, 0, 0, 2.0, 1.1, 1.5, { bars: 1, frame: 0x5a3420, blinds: 0.6, power: 5 })
  c.box(-6, 0.13, 0, -5.97, 1.02, 10, { X: m('panel', 0x6a3c22) }); c.box(5.97, 0.13, 0, 6, 1.02, 10, { x: m('panel', 0x6a3c22) })
  // the bar on the east side
  F.counter(c, 3.4, 3.0, 3.4, 8.6, { h: 1.14, d: 0.62, top: m('wood', 0xa86a3a, { gloss: 0.8 }), front: m('panel', 0x7a4426) }); c.bar([2.98, 0.25, 3.0], [2.98, 0.25, 8.6], 0.025, br); for (let i = 0; i < 6; i++) F.stool(c, 2.55, 3.45 + i * 0.94, Math.PI / 2, { seat: 0x8a2a30 })
  c.at(5.72, 5.8, -Math.PI / 2, () => { c.box(-2.8, 0, -0.26, 2.8, 0.95, 0.24, { side: dk, top: dk }); for (const y of [1.25, 1.72, 2.19]) { c.box(-2.7, y, -0.26, 2.7, y + 0.03, 0.02, dk, { bot: true }); c.quad([-2.65, y + 0.03, -0.1], [5.3, 0, 0], [0, 0.4, 0], m('bottles', 0xffffff, { fit: [0, 0.02, 3, 0.23], e: 0.22 })); c.bar([-2.7, y + 0.02, 0.04], [2.7, y + 0.02, 0.04], 0.012, glow(0xffa050, 2.2), 4); c.light(0, y + 0.08, 0.1, { size: [5, 0.05], color: 0xffa050, power: 1.7, dir: [0, 0.3, 0.95], range: 4 }) } c.quad([-2.7, 0.95, -0.24], [5.4, 0, 0], [0, 1.7, 0], m('metal', 0x8a7a70, { gloss: 1 })); c.col(-2.8, 0, -0.26, 2.8, 2.6, 0.24) })
  F.till(c, 5.6, 0.95, 8.2, -Math.PI / 2); for (const z of [5.4, 5.7]) { c.lathe(3.4, 1.14, z, [[0.05, 0], [0.03, 0.05], [0.03, 0.3]], br, { seg: 8 }); c.bar([3.4, 1.42, z], [3.5, 1.55, z], 0.02, m('white', z > 5.5 ? 0xd03030 : 0x2a8a5a)) }
  for (const z of [3.8, 5.8, 7.8]) c.pendant(3.2, z, H, 1.0, { shade: 0x2a6a4a, power: 8, color: 0xffb868 })
  // booths on the west side
  for (const z of [2.2, 4.6]) c.at(-5.1, z, 0, () => { F.booth(c, 0, -0.95, 0, { col: 0x8a2a30, col2: 0x6a3c22, w: 1.7, out: 1 }); F.booth(c, 0, 0.95, Math.PI, { col: 0x8a2a30, col2: 0x6a3c22, w: 1.7, out: -1 }); c.box(-0.8, 0.76, -0.36, 0.75, 0.8, 0.36, m('wood', 0x8a5430, { gloss: 0.7 }), { bot: true }); c.lathe(0, 0, 0, [[0.26, 0], [0.04, 0.05], [0.04, 0.76]], br); c.col(-0.8, 0, -0.36, 0.75, 0.8, 0.36); c.pendant(0, 0, H, 1.2, { shade: 0x8a2a30, power: 6, color: 0xffb060 }); c.lathe(0.2, 0.8, 0.1, [[0.035, 0], [0.04, 0.14]], m('white', 0xe0a040, { gloss: 0.8 }), { seg: 8 }) })
  // pool table
  c.at(-1.6, 7.3, Math.PI / 2, () => { const f = m('fabric', 0x1f7a58); c.box(-1.3, 0.62, -0.72, 1.3, 0.8, 0.72, dk); c.box(-1.16, 0.8, -0.58, 1.16, 0.81, 0.58, { top: f }); for (const s of [-1, 1]) { c.box(-1.3, 0.8, s > 0 ? 0.58 : -0.72, 1.3, 0.87, s > 0 ? 0.72 : -0.58, dk); c.box(s > 0 ? 1.16 : -1.3, 0.8, -0.58, s > 0 ? 1.3 : -1.16, 0.87, 0.58, dk); for (const q of [-1, 1]) c.cb(s * 1.1, 0, q * 0.55, 0.16, 0.62, 0.16, dk) } const k = [0xf4f0e0, 0xe8c030, 0x3050b0, 0xd03a30, 0x6a3a8a, 0xe07a30, 0x2a8a50, 0x222226]; k.forEach((q, i) => c.lathe(-0.7 + (i * 0.41) % 1.5, 0.81, -0.4 + (i * 0.29) % 0.85, [[0.004, 0], [0.03, 0.015], [0.03, 0.045], [0.004, 0.06]], m('white', q, { gloss: 0.9 }), { seg: 7 })); c.bar([-0.4, 0.9, 0.5], [0.8, 0.88, -0.2], 0.012, wood(0xc89a60), 5); c.col(-1.3, 0, -0.72, 1.3, 0.87, 0.72) })
  c.box(-2.0, 2.05, 6.3, -1.2, 2.25, 8.3, { side: m('metal', 0x2a6a4a), top: m('metal', 0x2a6a4a), bot: glow(0xffe0a8, 2.2) }); c.col(-2.0, 2.0, 6.3, -1.2, 2.3, 8.3); for (const z of [6.6, 8.0]) c.bar([-1.6, 2.25, z], [-1.6, H, z], 0.01, br, 4); c.light(-1.6, 2.02, 7.3, { size: [0.7, 1.8], color: 0xffe0a8, power: 13, range: 10 }); c.use('pool', -0.55, 7.3, -Math.PI / 2); c.anchor('pool', -0.55, 7.3, -Math.PI / 2)
  c.neonSign(-1.6, 2.65, 10, Math.PI, 2.6, 'neon2', 3, 0xff5a8a, { power: 6 }); c.neonSign(-6, 2.65, 6.9, Math.PI / 2, 2.0, 'neon1', 2, 0x58e0ff, { power: 5 }); c.neonSign(2.0, 2.7, 0, 0, 1.6, 'neon2', 2, 0xffa040, { power: 5 })
  F.jukebox(c, 1.6, 9.6, Math.PI); F.tv(c, 5.6, 2.62, 9.2, -Math.PI * 0.7, { w: 0.7, use: false }); c.picture(-6, 2.0, 8.6, Math.PI / 2, 1.1, 0.8, 'sunset'); F.roundTable(c, 0.2, 3.4, { r: 0.4, top: m('wood', 0x8a5430) }); F.chair(c, -0.55, 3.4, Math.PI / 2, { seat: 0x8a2a30 }); F.chair(c, 0.95, 3.4, -Math.PI / 2, { seat: 0x8a2a30 }); F.vending(c, 4.6, 0.5, 0)
  for (const [x, z, p] of [[0, 1.4, 9], [-0.4, 4.6, 9], [1.6, 8.9, 7], [-4.6, 9.2, 7], [0.4, 3.4, 5]]) c.down(x, z, H, { power: p, cone: 1 })
  F.door(c, -3.6, 10.1, Math.PI, { tint: 0x9a6238 }); F.toilet(c, -5.3, 12.55, Math.PI); F.toilet(c, -3.9, 12.55, Math.PI); c.box(-4.62, 0.15, 11.6, -4.58, 2.1, 13, m('panel', 0x5a7a70), { col: true }); c.box(-3.22, 0.15, 11.6, -3.18, 2.1, 13, m('panel', 0x5a7a70), { col: true }); F.basin(c, -1.28, 11.2, -Math.PI / 2); F.basin(c, -1.28, 12.1, -Math.PI / 2); c.panel(-3, 11.2, H, { w: 1, d: 0.3, power: 8 })
  c.anchor('counter', 2.4, 5.8, Math.PI / 2); c.anchor('till', 2.4, 8.45, Math.PI / 2); c.use('shop', 2.5, 8.75, Math.PI / 2, { shop: 'drink' }); c.npc('barman', 4.6, 5.6, -Math.PI / 2, { does: 'serve', look: 'shopkeeper', route: [[4.6, 5.6], [4.6, 7.4], [4.6, 3.8]] }); c.npc('patron', 0, 0, 0, { does: 'drink', n: 6 }); c.npc('patron', -2.9, 7.3, Math.PI / 2, { does: 'stand', emote: 'watch' }); for (const [x, z] of [[0.4, 5.4], [-3.2, 3.4], [0.4, 8.4]]) c.spot('walk', x, z)
  return c
}
