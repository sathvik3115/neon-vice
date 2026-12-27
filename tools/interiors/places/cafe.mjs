// A Cuban coffee bar. Two layouts: the counter across the back with marble tables and a coffee grinder (food bar pack),
// or the counter along the side with red booths (old school cafe). Walls take another colour at every door.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import { U } from '../packs/groups_upg.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('cafe', { env: 'interior', ambient: [0.06, 0.055, 0.045] })
  c.level(0, -4.8, 0, 4.8, 8.6)
  c.paints = [0xffffff, 0xd6f0ea, 0xffdccc, 0xe6f2cc]
  const H = 3.5, dk = wood(0x5a3420), wh = m('plaster', 0xfff8ea), br = m('metal', 0xc9a24e, { gloss: 0.8 })
  const floor = v ? m('mosaic', 0xd88a60, { gloss: 0.45 }) : m('checker', 0xf0dcc0, { gloss: 0.6 })
  c.room(-4.8, 0, 4.8, 8.6, H, { floor, ceil: wh, wall: m('plaster', v ? 0xf2d8b0 : 0xf4c860, { paint: true }), holes: { s: [{ at: 4.8, w: 1.8, h: 2.5, frame: null }] }, skirt: dk, cornice: dk, dado: dk })
  F.entrance(c, { frame: 0x7a4a2a }); c.anchor('entry', 0, 1.4)
  const low = c.pm(v ? 'bar_a4b9a15d' : 'upg_fbstone', 0xffffff, { size: v ? 1.4 : 2.0 })
  for (const [a, b] of [[-4.8, -1.05], [1.05, 4.8]]) c.box(a, 0.13, 0, b, 1.02, 0.02, { Z: low }); c.box(-4.8, 0.13, 0, -4.78, 1.02, 8.6, { X: low }); c.box(4.78, 0.13, 0, 4.8, 1.02, 8.6, { x: low }); c.box(-4.8, 0.13, 8.58, 4.8, 1.02, 8.6, { z: low })
  for (const x of [-3, 3]) c.window(x, 0, 0, 2.6, 1.7, 1.15, { bars: 2, frame: 0x7a4a2a, power: 6 })
  const top = 1.07, cups = (x, y, z, n) => { for (let i = 0; i < n; i++) c.lathe(x + (i % 3) * 0.11, y, z + Math.floor(i / 3) * 0.12, [[0.03, 0], [0.045, 0.07]], m('white', 0xffffff, { gloss: 0.6 }), { seg: 7, two: true, dens: 0.3 }) }
  const fan = (x, z, a) => { c.item('u_cf_fan', x, z, a, { y: H - 0.36, col: false }); c.lathe(x, H - 0.62, z, [[0.02, 0], [0.12, 0.06], [0.12, 0.12], [0.06, 0.18]], m('tile', 0xffe8c0, { fit: true, e: 1.8 }), { seg: 10 }); c.light(x, H - 0.68, z, { size: [0.2, 0.2], color: 0xffd49a, power: 4.8, dir: null }) }
  c.neonSign(v ? 2.6 : -2.6, 2.95, 8.6, Math.PI, 2.6, 'neon2', 1, 0x7af0d8, { power: 5 })
  F.shelf(c, v ? -2.6 : -2.6, 8.4, Math.PI, { w: 3.6, h: 2.3, tile: 'bottles', mat: dk })
  F.counter(c, 1.0, 8.28, 3.6, 8.28, { h: 0.95, d: 0.55, top: m('marble', 0xffffff), front: dk }); c.item('u_fb_urn', 1.4, 8.28, 0, { y: 0.95, s: 1.3 }); cups(1.9, 0.95, 8.15, 6); c.item('u_fb_mill', 3.0, 8.28, Math.PI, { y: 0.95 })
  c.item('u_fb_menu', v ? 0.15 : 2.25, 8.53, Math.PI, { y: 1.45, s: v ? 0.95 : 1 })
  F.cooler(c, 4.36, 7.9, -Math.PI / 2, { open: false })
  if (!v) {
    c.item('u_fb_counter', -0.4, 5.9, 0)
    F.counter(c, -4.3, 5.9, -2.65, 5.9, { h: top, d: 0.7, top: wood(0x8a5a34), front: c.pm('fbr_96fa564', 0xffffff, { size: 1.2 }) })
    c.item('u_fb_till', 1.4, 5.85, Math.PI, { y: top }); c.item('u_fb_cake', 0.45, 5.9, 0, { y: top }); c.item('u_fb_pie', 0.0, 5.95, 0, { y: top }); c.item('u_fb_case', -0.75, 5.95, 0, { y: top }); c.item('u_fb_bowl', -1.6, 5.9, 0, { y: top }); c.item('u_fb_fruit', -2.25, 5.9, 0, { y: top })
    c.item('u_fb_grinder', -3.7, 5.95, 0, { y: top, s: 0.62 }); c.item('u_fb_mill', -3.1, 5.95, 0, { y: top }); cups(-2.95, top, 5.6, 6)
    const tb = (x, z, a) => U.table(c, x, z, 'u_fb_table', 'u_fb_chair', { a0: a, ts: 1.1, r: 0.62, top: 0.755 })
    tb(-3.4, 1.7, Math.PI / 2); tb(-3.4, 3.9, 0.3); tb(3.4, 1.7, Math.PI / 2); tb(3.4, 3.9, -0.3); tb(-1.3, 3.0, 0.8)
    for (let i = 0; i < 4; i++) U.stool(c, -0.9 + i * 0.75, 5.1, 0, 'u_fb_stool')
    for (const [x, z, a] of [[-2.2, 2.8, 0.3], [2.2, 2.8, 1.1], [-1, 6.9, 0.7]]) fan(x, z, a)
    c.item('u_fb_frame', -4.76, 2.8, Math.PI / 2, { y: 1.35 }); c.picture(-4.8, 2.1, 5.0, Math.PI / 2, 0.8, 0.95, 'flamingo'); c.item('u_fb_frame', 4.76, 2.8, -Math.PI / 2, { y: 1.35 }); c.picture(4.8, 2.15, 4.7, -Math.PI / 2, 0.45, 0.45, 'clock', { frame: null })
    c.item('u_bar_plant', 4.3, 0.55, -0.4); c.item('u_bar_plant', -4.3, 0.55, 0.9); c.item('u_bar_phone', -4.72, 7.3, Math.PI / 2, { y: 1.05 })
    c.anchor('counter', -0.5, 4.5, 0); c.anchor('till', 1.5, 5.15, 0); c.use('shop', 1.85, 5.1, 0, { shop: 'food' })
    c.npc('waitress', -1.2, 6.8, Math.PI, { does: 'serve', look: 'shopkeeper', route: [[-1.2, 6.8], [1.4, 6.8], [-2.6, 6.8]] }); c.npc('patron', 0, 0, 0, { does: 'eat', n: 5 }); c.spot('walk', 0.6, 3); c.spot('walk', 1.2, 4.4)
  } else {
    // the counter runs along the west wall, booths along the east
    c.item('u_fb_counter', -3.5, 4.2, Math.PI / 2)
    c.item('u_fb_till', -3.45, 6.1, Math.PI / 2, { y: top }); c.item('u_fb_cake', -3.45, 5.1, 0, { y: top }); c.item('u_fb_case', -3.5, 4.1, Math.PI / 2, { y: top }); c.item('u_fb_pie', -3.45, 3.2, 0, { y: top }); c.item('u_fb_fruit', -3.5, 2.5, Math.PI / 2, { y: top })
    F.counter(c, -4.5, 6.9, -4.5, 8.0, { h: 0.95, d: 0.5, top: wood(0x8a5a34), front: dk }); c.item('u_fb_grinder', -4.5, 7.2, Math.PI / 2, { y: 0.95, s: 0.7 }); cups(-4.55, 0.95, 7.7, 6)
    F.shelf(c, -4.62, 3.0, Math.PI / 2, { w: 2.4, h: 1.6, tile: 'cans', mat: dk })
    for (const z of [1.2, 3.5, 5.8]) { U.cfBooth(c, 3.86, z, 0); c.pendant(3.86, z, H, 1.2, { shade: 0xc8402a, power: 3.4 }); c.lathe(3.86, 0.79, z + 0.12, [[0.03, 0], [0.035, 0.1], [0.012, 0.15]], m('white', 0xc83030, { gloss: 0.6 }), { seg: 7 }) }
    U.table(c, -0.2, 2.6, 'u_fb_table', 'u_fb_chair', { n: 4, a0: 0.2, ts: 1.15, r: 0.66, top: 0.79 }); U.table(c, 0.5, 5.6, 'u_fb_table', 'u_fb_chair', { n: 2, a0: Math.PI / 2, ts: 1.15, top: 0.79 })
    for (let i = 0; i < 4; i++) U.stool(c, -2.78, 2.5 + i * 0.9, -Math.PI / 2, 'u_cf_stool', { s: 0.77 })
    for (const [x, z, a] of [[-1.6, 2.4, 0.3], [1.4, 5.2, 1.1], [-1.6, 6.4, 0.7]]) fan(x, z, a)
    c.item('u_fb_frame', 4.76, 7.0, -Math.PI / 2, { y: 1.35 }); c.picture(4.8, 2.1, 2.35, -Math.PI / 2, 1.4, 0.95, 'sunset'); c.picture(4.8, 2.1, 4.65, -Math.PI / 2, 1.2, 0.9, 'deco'); c.picture(-4.8, 2.6, 4.9, Math.PI / 2, 0.45, 0.45, 'clock', { frame: null })
    c.item('u_bar_plant', 4.3, 7.0, -0.6); c.item('u_bar_plant', -4.3, 0.55, 0.9); c.item('u_bar_phone', 4.72, 6.2, -Math.PI / 2, { y: 1.05 })
    c.anchor('counter', -2.5, 4.7, -Math.PI / 2); c.anchor('till', -2.6, 6.2, -Math.PI / 2); c.use('shop', -2.55, 6.15, -Math.PI / 2, { shop: 'food' })
    c.npc('waitress', -4.3, 4.6, Math.PI / 2, { does: 'serve', look: 'shopkeeper', route: [[-4.25, 4.6], [-4.25, 5.9], [-4.2, 2.4]] }); c.npc('patron', 0, 0, 0, { does: 'eat', n: 5 }); c.spot('walk', 1.6, 3.8); c.spot('walk', 1.6, 7); c.spot('walk', -1.2, 4.4)
  }
  return c
}
