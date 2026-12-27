// A dark wooden bar from the old bar pack: the shelving full of bottles, brass taps, bar chairs, a pool table and a jukebox.
// Two layouts: bar on the east with tables to the west, or bar on the west with red booths on the east.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import { U } from '../packs/groups_upg.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('bar', { env: 'interior', ambient: [0.055, 0.04, 0.043] })
  c.level(0, -6, 0, 6, 10); c.level(0, -6, 10.2, -1, 13)
  c.paints = v ? [0xffffff, 0xc8e0d0, 0xe8d0b0] : [0xffffff, 0xd8c0c8, 0xc0d0e0]
  const H = 3.3, dk = wood(0x6a3c22), br = m('metal', 0xc9a24e, { gloss: 0.8 })
  const wainscot = c.pm('bar_a4b9a15d', 0xffffff, { size: 1.3 }), floor = v ? m('checker', 0x8a6a52, { gloss: 0.4 }) : m('planks', 0x7a4e30)
  c.suite(H, [
    [-6, 0, 6, 10, { floor, ceil: m('plaster', 0x7a5a4a), wall: v ? c.pm('upg_barwall', 0xffffff, { size: 1.6, paint: true }) : m('brick', 0xb07860, { paint: true }), skirt: dk, cornice: dk, dado: dk }],
    [-6, 10.2, -1, 13, { floor: m('mosaic', 0x9ab0a8), ceil: m('plaster', 0xe8e0d0), wall: m('tile', 0xa8c8b8) }],
  ], [[0, -0.05, 1.5, { h: 2.4, frame: null }], [-3.6, 10.1, 1.1, { frame: dk }]])
  F.entrance(c, { w: 1.5, h: 2.4, mat: m('wood', 0x7a4a2a) }); c.anchor('entry', 0, 1.4)
  for (const x of [-3.6, 3.6]) c.window(x, 0, 0, 2.0, 1.1, 1.5, { bars: 1, frame: 0x5a3420, blinds: 0.6, power: 5 })
  c.box(-6, 0.13, 0, -5.97, 1.02, 10, { X: wainscot }); c.box(5.97, 0.13, 0, 6, 1.02, 10, { x: wainscot }); c.box(-1, 0.13, 9.97, 6, 1.02, 10, { z: wainscot })
  // the bar: side -1 = west, 1 = east
  const side = v ? -1 : 1, X = (x) => side * x, z0 = v ? 1.8 : 3.0, z1 = v ? 7.4 : 8.6, mid = (z0 + z1) / 2
  F.counter(c, X(3.4), z0, X(3.4), z1, { h: 1.14, d: 0.62, top: m('wood', 0xa86a3a, { gloss: 0.8 }), front: c.pm('bar_a4b9a15d', 0xc8a890, { size: 1.1 }) })
  c.bar([X(2.98), 0.25, z0], [X(2.98), 0.25, z1], 0.025, br)
  U.backBar(c, X(5.6), mid, -side * Math.PI / 2)
  c.at(X(5.96), mid, -side * Math.PI / 2, () => { c.quad([-2.75, 1.0, 0.0], [5.5, 0, 0], [0, 1.6, 0], m('metal', 0x8a7a70, { gloss: 1 })); for (const y of [1.2, 1.77]) { c.neon([[-2.7, y, 0.06], [2.7, y, 0.06]], 0xffa050, { out: [0, 0.3, 0.95], power: 0.9, r: 0.01, e: 2.2 }) } })
  for (const z of [z0 + 1.0, z0 + 1.9]) c.item('u_bar_tap', X(3.4), z, side * Math.PI / 2, { y: 1.14 })
  c.item('u_bar_till', X(3.42), z1 - 0.35, side * Math.PI / 2, { y: 1.14 }); c.item('u_bar_bottles', X(3.42), mid + 0.6, 0.6, { y: 1.14 }); c.item('u_bar_bottles', X(3.4), mid - 1.8, 2.0, { y: 1.14 })
  for (let i = 0; i < 6; i++) U.stool(c, X(2.55), z0 + 0.45 + i * ((z1 - z0 - 0.9) / 5), side * Math.PI / 2, 'u_bar_stool', { s: 1.1 })
  for (const z of [z0 + 0.8, mid, z1 - 0.8]) c.pendant(X(3.2), z, H, 1.0, { shade: 0x2a6a4a, power: 8, color: 0xffb868 })
  const pool = (px, pz, stand) => {
    c.at(px, pz, Math.PI / 2, () => { const f = m('fabric', v ? 0x9a2a34 : 0x1f7a58); c.box(-1.3, 0.62, -0.72, 1.3, 0.8, 0.72, dk); c.box(-1.16, 0.8, -0.58, 1.16, 0.81, 0.58, { top: f }); for (const s of [-1, 1]) { c.box(-1.3, 0.8, s > 0 ? 0.58 : -0.72, 1.3, 0.87, s > 0 ? 0.72 : -0.58, dk); c.box(s > 0 ? 1.16 : -1.3, 0.8, -0.58, s > 0 ? 1.3 : -1.16, 0.87, 0.58, dk); for (const q of [-1, 1]) c.cb(s * 1.1, 0, q * 0.55, 0.16, 0.62, 0.16, dk) } const k = [0xf4f0e0, 0xe8c030, 0x3050b0, 0xd03a30, 0x6a3a8a, 0xe07a30, 0x2a8a50, 0x222226]; k.forEach((q, i) => c.lathe(-0.7 + (i * 0.41) % 1.5, 0.81, -0.4 + (i * 0.29) % 0.85, [[0.004, 0], [0.03, 0.015], [0.03, 0.045], [0.004, 0.06]], m('white', q, { gloss: 0.9 }), { seg: 7 })); c.bar([-0.4, 0.9, 0.5], [0.8, 0.88, -0.2], 0.012, wood(0xc89a60), 5); c.col(-1.3, 0, -0.72, 1.3, 0.87, 0.72) })
    c.box(px - 0.4, 2.05, pz - 1.0, px + 0.4, 2.25, pz + 1.0, { side: m('metal', 0x2a6a4a), top: m('metal', 0x2a6a4a), bot: glow(0xffe0a8, 2.2) }); c.col(px - 0.4, 2.0, pz - 1.0, px + 0.4, 2.3, pz + 1.0); for (const z of [pz - 0.7, pz + 0.7]) c.bar([px, 2.25, z], [px, H, z], 0.01, br, 4); c.light(px, 2.02, pz, { size: [0.7, 1.8], color: 0xffe0a8, power: 13, range: 10 })
    const sx = px + stand * 1.05; c.use('pool', sx, pz, -stand * Math.PI / 2); c.anchor('pool', sx, pz, -stand * Math.PI / 2)
  }
  const tb = (x, z, a, n = 2) => { U.table(c, x, z, 'u_bar_table', 'u_bar_chair', { n, a0: a, ts: 0.8, cs: 0.86, r: 0.62, top: 0.78 }) }
  if (!v) {
    tb(-4.7, 2.0, 0); tb(-4.6, 4.5, Math.PI / 2); tb(0.3, 3.3, Math.PI / 2); tb(-2.3, 3.4, 0.5)
    pool(-1.7, 7.3, 1)
    c.item('u_bar_table', -4.9, 7.4, 0, { s: 1.08 }); c.item('u_bar_bottles', -4.9, 7.4, 0.4, { y: 1.04 }); c.item('u_bar_stool', -4.9, 6.6, 0)
    F.jukebox(c, 1.6, 9.6, Math.PI)
    c.npc('patron', -3.1, 7.3, Math.PI / 2, { does: 'stand', emote: 'watch' }); for (const [x, z] of [[0.4, 5.4], [-3.2, 5.6], [0.4, 8.4]]) c.spot('walk', x, z)
  } else {
    for (const z of [1.5, 3.8, 6.1]) { U.cfBooth(c, 4.95, z, 0); c.pendant(4.95, z, H, 1.25, { shade: 0x8a2a30, power: 4, color: 0xffb060 }) }
    tb(0.2, 2.6, 0.3, 3); tb(0.9, 4.9, Math.PI / 2)
    pool(1.6, 7.6, -1)
    c.item('u_bar_table', 4.6, 8.8, 0, { s: 1.08 }); c.item('u_bar_bottles', 4.6, 8.8, 0.4, { y: 1.04 }); c.item('u_bar_stool', 4.6, 8.0, 0)
    F.jukebox(c, -1.7, 9.6, Math.PI)
    c.npc('patron', 3.1, 7.6, -Math.PI / 2, { does: 'stand', emote: 'watch' }); for (const [x, z] of [[-1.0, 5.4], [1.9, 2.4], [0, 8.6]]) c.spot('walk', x, z)
  }
  c.neonSign(-1.6, 2.65, 10, Math.PI, 2.6, 'neon2', 3, 0xff5a8a, { power: 6 }); c.neonSign(-side * 5.99, 2.65, v ? 6.9 : 6.9, side * Math.PI / 2, 2.0, 'neon1', 2, 0x58e0ff, { power: 5 }); c.neonSign(2.0, 2.7, 0, 0, 1.6, 'neon2', 2, 0xffa040, { power: 5 })
  c.at(2.6, 10, Math.PI, () => c.quad([-0.8, 1.35, 0.02], [1.6, 0, 0], [0, 1.0, 0], c.pm('upg_goodold', 0xffffff, { fit: true, e: 0.35 }), { dens: 0.5 }))
  F.tv(c, -side * 5.6, 2.62, 9.2, side * Math.PI * 0.7, { w: 0.7, use: false }); c.item('u_fb_frame', -side * 5.95, 8.3, side * Math.PI / 2, { y: 1.3, s: 0.9 }); c.item('u_bar_phone', 5.92, 9.2, -Math.PI / 2, { y: 1.0, col: false }); c.item('u_bar_plant', -5.4, 0.6, 0.8); F.vending(c, X(4.6), 0.5, 0)
  for (const [x, z, p] of [[0, 1.4, 9], [-0.4, 4.6, 9], [1.6, 8.9, 7], [-4.6, 9.2, 7], [0.4, 3.4, 5]]) c.down(x, z, H, { power: p, cone: 1 })
  F.door(c, -3.6, 10.1, Math.PI, { tint: 0x9a6238 }); F.toilet(c, -5.3, 12.55, Math.PI); F.toilet(c, -3.9, 12.55, Math.PI); c.box(-4.62, 0.15, 11.6, -4.58, 2.1, 13, m('panel', 0x5a7a70), { col: true }); c.box(-3.22, 0.15, 11.6, -3.18, 2.1, 13, m('panel', 0x5a7a70), { col: true }); F.basin(c, -1.28, 11.2, -Math.PI / 2); F.basin(c, -1.28, 12.1, -Math.PI / 2); c.panel(-3, 11.2, H, { w: 1, d: 0.3, power: 8 })
  c.anchor('counter', X(2.4), mid, side * Math.PI / 2); c.anchor('till', X(2.4), z1 - 0.15, side * Math.PI / 2); c.use('shop', X(2.5), z1 + 0.15, side * Math.PI / 2, { shop: 'drink' })
  c.npc('barman', X(4.6), mid, -side * Math.PI / 2, { does: 'serve', look: 'shopkeeper', route: [[X(4.6), mid], [X(4.6), mid + 1.6], [X(4.6), mid - 2.0]] }); c.npc('patron', 0, 0, 0, { does: 'drink', n: 6 })
  return c
}
