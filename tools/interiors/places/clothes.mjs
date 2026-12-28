// A loud mid-eighties boutique: racks and mannequins from the clothing store pack, three fitting rooms, a counter.
// Two layouts: rails, wall displays and a lit plinth, or the shop pack's racks on a wooden floor.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export const variants = 2
export default (v = 0) => {
  const c = new Cell('clothes', { env: 'interior', ambient: [0.07, 0.06, 0.07] })
  c.level(0, -5.6, 0, 5.6, 10)
  c.paints = v ? [0xffffff, 0xc8e4d8, 0xf0d8c0] : [0xffffff, 0xd8f0ee, 0xffe4d0, 0xe4dcf4]
  const H = 3.6, wh = m('plaster', 0xffffff), sk = m('white', 0xffffff, { gloss: 0.4 })
  c.room(-5.6, 0, 5.6, 10, H, { floor: v ? m('planks', 0xb08660) : m('tile', 0xf6eef0), ceil: wh, wall: m('plaster', v ? 0xd8ccc0 : 0xf8d6e0, { paint: true }), walls: { w: m(v ? 'panel' : 'stripes', v ? 0xc8a478 : 0xbfe6e2) }, holes: { s: [{ at: 5.6, w: 1.8, h: 2.5, frame: null }] }, skirt: sk, cornice: sk })
  F.entrance(c, { frame: 0xf0f0f0 }); c.anchor('entry', 0, 1.4)
  for (const x of [-3.5, 3.5]) c.window(x, 0, 0, 3, 2.3, 0.5, { bars: 0, frame: 0xffffff, power: 4.5 })
  const cols = [0xf08aa0, 0x58c8c0, 0xf0c060, 0x7a8ad8, 0xf4f0e8, 0xc04a5a]
  c.item('u_cl_man_a', -4.4, 0.8, 0.2, { tint: 0xffffff }); c.item('u_cl_man_b', -2.9, 0.8, -0.3); c.item('u_cl_man_dress', 3.8, 0.8, -0.2, { tint: 0xf0c0d0 })
  if (!v) {
    // plinth
    c.lathe(0, 0, 4.2, [[1.25, 0], [1.25, 0.02], [1.25, 0.28], [1.2, 0.3], [0, 0.3]], m('white', 0xffffff, { gloss: 0.5 }), { seg: 28 }); c.lathe(0, 0.03, 4.2, [[1.27, 0], [1.27, 0.04]], glow(0xff70a8, 3), { seg: 28 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; c.light(Math.sin(a) * 1.4, 0.06, 4.2 + Math.cos(a) * 1.4, { size: [0.6, 0.05], color: 0xff70a8, power: 0.5, dir: null, range: 3 }) } c.col(-1.1, 0, 3.1, 1.1, 0.3, 5.3)
    c.item('u_cl_man_c', -0.45, 4.35, -0.4, { y: 0.3, col: false }); c.item('u_cl_man_dress', 0.55, 4.05, 0.6, { y: 0.3, col: false, tint: 0x90d8d0 }); c.down(0, 4.2, H, { power: 4, cone: 2 })
    c.item('u_cl_rail', -3.5, 3.3, Math.PI / 2, { s: 0.9, tint: cols[0] }); c.item('u_cl_rail', -3.5, 6.1, Math.PI / 2, { s: 0.9, tint: cols[3] })
    c.item('u_cl_dresses', 3.0, 3.2, 0, { tint: cols[2] }); c.item('u_cl_rail', 3.1, 4.9, 0, { s: 0.85, tint: cols[1] })
    for (const [i, z] of [2.0, 3.1, 4.2, 5.3].entries()) c.item(i % 2 ? 'u_cl_shirts' : 'u_cl_tier', 5.3, z, -Math.PI / 2, { tint: cols[(i + 1) % 6] })
    // a table of folded shirts
    F.table(c, -1.2, 2.0, 0, { w: 1.4, d: 0.8, h: 0.78, top: m('white', 0xf8f4f0), leg: m('metal', 0xc8a050) })
    for (let i = 0; i < 6; i++) for (let k = 0; k < 1 + (i % 3); k++) c.item('u_cl_folded', -1.68 + (i % 3) * 0.46, 1.8 + Math.floor(i / 3) * 0.4, 0.05 * i, { y: 0.78 + k * 0.05, tint: cols[(i + k) % 6], col: false })
    c.item('u_cl_torso', 1.75, 8.05, Math.PI, { y: 1.08 })
    c.picture(5.6, 2.85, 3.8, -Math.PI / 2, 2.4, 0.9, 'memphis', { frame: 0xffffff })
  } else {
    for (const [i, [x, z]] of [[-3.4, 2.9], [-3.4, 5.6], [3.2, 2.7], [3.2, 5.1]].entries()) c.item(['shp_clothes_a', 'shp_clothes_b', 'shp_clothes_c'][i % 3], x, z, Math.PI / 2, { s: 1.05 })
    // three dressed mannequins on a low wooden stage
    c.box(-1.05, 0, 3.7, 1.05, 0.16, 4.55, wood(0x5a3a22), { col: true })
    for (const [n, x, z, yaw, tint] of [['u_cl_man_a', -0.62, 4.1, -0.35, 0xffffff], ['u_cl_man_dress', 0.04, 4.2, 0.15, 0xf0c060], ['u_cl_man_b', 0.66, 4.05, 0.4, 0xffffff]]) c.item(n, x, z, yaw, { y: 0.16, col: false, tint })
    c.col(-0.9, 0.16, 3.9, 0.9, 1.8, 4.4); c.down(0, 4.1, H, { power: 4, cone: 2 })
    for (const [i, z] of [2.2, 3.6, 5.0].entries()) c.item('u_cl_wall', 5.3, z, -Math.PI / 2, { tint: cols[i] })
    c.item('u_cl_trousers', 5.35, 6.3, -Math.PI / 2, { tint: 0x8aa0d0, y: 0.2 })
    c.item('shp_sign_clothing', 5.56, 3.6, -Math.PI / 2, { y: 2.45, col: false })
    c.item('u_cl_man_c', 1.9, 6.9, Math.PI, { tint: 0xffffff })
  }
  // shoes on wall shelves
  for (const [n, y] of [1.0, 1.5, 2.0].entries()) { c.box(-5.6, y, 1.9, -5.28, y + 0.03, 4.3, m('white', 0xffffff), { bot: true }); for (let i = 0; i < 6; i++) c.item(n % 2 ? 'u_cl_shoe' : 'u_cl_heel', -5.42, 2.1 + i * 0.38, Math.PI / 2 + (n % 2 ? 0 : Math.PI / 2), { y: y + 0.03, tint: cols[(i + n * 2) % 6], s: n % 2 ? 0.95 : 0.85, col: false }) }
  // fitting rooms
  for (const [i, x] of [-4.3, -2.8, -1.3].entries()) { F.curtainBox(c, x, 9.25, Math.PI, { w: 1.5, d: 1.5, h: 2.7, col: [0xd04a78, 0x3f9f98, 0x7a5ab0][i] }); c.down(x, 9.2, H, { power: 4 }); c.use('wardrobe', x, 8.9, 0) } c.anchor('wardrobe', -2.8, 8.9, 0); c.box(-5.05, 2.7, 8.45, -0.55, 3.1, 8.52, m('white', 0xf8d6e0)); c.picture(-2.8, 2.9, 8.45, Math.PI, 1.5, 0.375, 'sign2', { sub: 0, frame: null, e: 1.3 })
  // counter
  F.counter(c, 1.4, 8.0, 4.4, 8.0, { h: 1.08, top: m('marble', 0xffffff), front: m('white', 0x58c0b8, { gloss: 0.4 }) }); c.neon([[1.4, 0.16, 7.66], [4.4, 0.16, 7.66]], 0xff70a8, { out: [0, -0.2, -1], power: 0.8 }); F.till(c, 3.8, 1.08, 8.0, 0); c.neonSign(2.9, 2.75, 10, Math.PI, 2.8, 'neon1', 3, 0xff6aa8, { power: 6 }); c.neon([[1.3, 2.35, 9.95], [4.5, 2.35, 9.95]], 0x58e8e0, { out: [0, 0, -1], power: 1.2 }); F.shelf(c, 2.9, 9.8, Math.PI, { w: 2.6, h: 1.5, tile: 'boxes', tint: 0xe8d0d8, mat: m('white', 0xffffff) })
  F.sofa(c, 0.2, 7.0, Math.PI, { col: 0xf4f0e8, n: 2, cush: 0xf08aa0 }); F.plant(c, 5.1, 9.4, { h: 1.9, pot: 0xffffff }); F.plant(c, 5.1, 0.6, { h: 1.7, pot: 0xf08aa0 }); c.picture(-5.59, 1.5, 7.2, Math.PI / 2, 0.9, 2.1, 'metal', { tint: 0xd0dce0, frame: 0xffffff })
  for (const [x, z] of [[-3.2, 2.2], [3.2, 2.2], [-3.2, 6.6], [3.2, 6.2]]) c.panel(x, z, H, { w: 1.2, d: 1.2, power: 3.2, color: 0xfff4ea }); for (const z of [2.6, 5]) c.down(4.6, z, H, { power: 3 })
  c.anchor('counter', 2.2, 7.2, 0); c.anchor('till', 3.8, 7.2, 0); c.use('shop', 3.6, 7.2, 0, { shop: 'clothes' }); c.npc('clerk', 2.9, 8.8, Math.PI, { does: 'serve', route: [[2.9, 8.8], [3.8, 8.8], [1.9, 8.8]] }); c.npc('patron', 3.2, 4.0, 0, { does: 'browse', n: 2 })
  for (const [x, z] of [[3.2, 4.0], [-2.5, 4.6], [1.9, 5.8], [-4.4, 4.7], [0, 2.2]]) c.spot('walk', x, z)
  return c
}
