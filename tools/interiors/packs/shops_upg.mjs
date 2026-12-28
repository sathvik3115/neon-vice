// The mall shop units again, furnished from the packs (fork "upg"). Same signature as shops.mjs S, same anchors and people.
import { m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import { S } from '../shops.mjs'

const wh = m('white', 0xffffff, { gloss: 0.5 })
const clerk = (c, x, z, yaw, look = 'shopkeeper') => c.npc('clerk', x, z, yaw, { does: 'serve', look, route: [[...((p) => [p[0], p[2]])(c.p(x, 0, z))]], y: 0 })
// a counter across the back with a till, a clerk behind it and a place to be served
function desk(c, x, z, w, shop, { front = 0x58c0b8, look, till = 'u_fb_till' } = {}) {
  F.counter(c, x - w / 2, z, x + w / 2, z, { h: 1.05, top: m('marble', 0xffffff), front: m('white', front, { gloss: 0.4 }) }); c.item(till, x + w * 0.22, z, Math.PI, { y: 1.05 })
  clerk(c, x, z + 0.75, Math.PI, look); c.use('shop', x, z - 0.8, 0, { shop }); c.anchor('counter', x, z - 0.8, 0)
}
const look = (c, l) => { for (const [x, z, y] of l) c.spot('browse', x, z, y) }
const TINT = [0xf08aa0, 0x58c8c0, 0xf0c060, 0x7a8ad8, 0xf4f0e8, 0xc04a5a]

export const P = {
  shut: S.shut,
  clothes(c, w, d) {
    const x = w / 2, rz = d < 6 ? 2.0 : 2.6
    c.item('shp_clothes_a', -x + 1.5, rz, Math.PI / 2, { s: 1.1 }); c.item('shp_clothes_b', x - 1.5, rz, Math.PI / 2, { s: 1.1 })
    c.item('u_l_man_a', -x + 0.7, 0.75, Math.PI); c.item('u_l_man_dress', x - 0.7, 0.75, Math.PI, { tint: TINT[1] })
    for (const [i, z] of [d - 2.9, d - 2.0].entries()) c.item(i ? 'u_l_shirts' : 'u_l_tier', -x + 0.32, z, Math.PI / 2, { tint: TINT[(i + 2) % 6] })
    for (const [i, z] of [d - 3.6, d - 2.7].entries()) c.item(i ? 'u_l_tier' : 'u_l_shirts', x - 0.32, z, -Math.PI / 2, { tint: TINT[(i + 4) % 6] })
    F.rug(c, 0, rz, 0, 2.6, 1.9, 'rug', 0xffd8e0); F.table(c, 0, rz, 0, { w: 1.3, d: 0.75, h: 0.72, top: wh, leg: wh })
    for (const [i, [px, pz]] of [[-0.4, -0.17], [0.05, -0.15], [0.45, -0.18], [-0.32, 0.18], [0.3, 0.17]].entries()) c.item('u_cl_folded', px, rz + pz, 0.1 * i, { y: 0.72, s: 0.85, tint: TINT[i % 6] })
    c.picture(-x, 2.45, d * 0.45, Math.PI / 2, 1.7, 0.95, 'sunset', { frame: 0xffffff }); c.picture(x, 2.45, d * 0.45, -Math.PI / 2, 1.7, 0.95, 'memphis', { frame: 0xffffff })
    F.curtainBox(c, x - 0.8, d - 0.75, Math.PI, { w: 1.5, d: 1.4, h: 2.6, col: 0xd04a78 }); c.use('wardrobe', x - 0.8, d - 1.9, 0)
    desk(c, -0.6, d - 1.5, 2.6, 'clothes'); c.picture(-0.6, 2.4, d, Math.PI, 1.8, 0.8, 'memphis', { frame: 0xffffff })
    look(c, [[-x + 2.4, 2.6, -1.57], [x - 2.4, 2.6, 1.57], [-x + 1.1, d - 2.4, -1.57]])
  },
  gadgets(c, w, d) {
    const x = w / 2, blk = m('white', 0x2a2a34)
    for (const s of [-1, 1]) { c.at(s * (x - 0.2), d * 0.46, -s * Math.PI / 2, () => { c.box(-1.8, 0, -0.2, 1.8, 2.1, 0.12, { side: blk, top: blk, z: null }, { col: true }); c.quad([-1.75, 0.1, 0.13], [3.5, 0, 0], [0, 1.95, 0], m('gadgets', 0xffffff, { sizeV: 1.95, size: 1.75, e: 0.25 }), { dens: 0.8 }) }); c.neon([[s * (x - 0.36), 2.2, d * 0.46 - 1.8], [s * (x - 0.36), 2.2, d * 0.46 + 1.8]], s < 0 ? 0xff5ab0 : 0x58d8ff, { out: [-s, 0, 0], power: 0.8 }) }
    c.item('shp_console', 0, d * 0.36, Math.PI / 2, { s: 0.6 })
    for (const s of [-1, 1]) { F.table(c, s * 2.3, d * 0.3, 0, { w: 1.7, d: 0.55, h: 0.72, top: wh, leg: blk }); c.item(s < 0 ? 'shp_trays' : 'shp_trays_b', s * 2.3, d * 0.3, 0, { y: 0.72, s: 0.8, col: false }); F.computer(c, s * 2.3, 0.72, d * 0.3 + 0.02, Math.PI) }
    for (const s of [-1, 1]) F.shelf(c, s * (x - 0.2), d - 0.9, -s * Math.PI / 2, { w: 1.2, h: 1.9, tile: 'boxes', tint: 0xb8c8ff, mat: blk })
    desk(c, 0, d - 1.5, 2.8, 'electronics', { front: 0x3a3a5a }); c.at(0, d, Math.PI, () => c.quad([-2, 1.5, 0.02], [4, 0, 0], [0, 1.5, 0], m('gadgets', 0xffffff, { size: 2, sizeV: 1.5, e: 0.25 })))
    look(c, [[-x + 1.1, d * 0.3, -1.57], [x - 1.1, d * 0.5, 1.57], [-1.1, d * 0.44, 1.57], [1.1, d * 0.44, -1.57]])
  },
  gifts(c, w, d) {
    const x = w / 2, tx = d < 6 ? -1.8 : 0, tz = d < 6 ? 2.1 : 2.7
    F.shelf(c, -x + 0.2, d * 0.42, Math.PI / 2, { w: 2.6, h: 1.9, tile: 'boxes', tint: 0xfff0c8, mat: m('white', 0xff9a80) })
    c.item('shp_trays', x - 0.3, d * 0.42, -Math.PI / 2, { y: 0.7 }); F.table(c, x - 0.3, d * 0.42, -Math.PI / 2, { w: 2.1, d: 0.5, h: 0.7, top: wh, leg: wh })
    c.item('shp_display', tx, tz, 0, { s: 0.85 })
    F.shelf(c, x - 0.2, d * 0.42 + 2.0, -Math.PI / 2, { w: 1.2, h: 1.9, tile: 'boxes', tint: 0xc8f0e8, mat: m('white', 0x58b8b0) }); F.shelf(c, -x + 0.2, d - 1.0, Math.PI / 2, { w: 1.3, h: 1.9, tile: 'cans', mat: m('white', 0xff9a80) })
    for (const [px, pz, k] of [[-x + 0.55, 0.55, 0.5], [-x + 1.15, 0.45, 0.36], [x - 0.55, 0.55, 0.45], [x - 0.6, 0.55, 0.0]]) if (k) c.box(px - k / 2, 0, pz - k / 2, px + k / 2, k * 0.8, pz + k / 2, m('white', [0xe0586a, 0x40a8b0, 0xf0c050][Math.round(k * 10) % 3], { gloss: 0.5 }), { col: true })
    c.picture(-x, 2.5, d * 0.42, Math.PI / 2, 1.2, 0.8, 'flamingo', { frame: 0xffffff }); c.picture(x, 2.5, d * 0.42, -Math.PI / 2, 1.2, 0.8, 'sunset', { frame: 0xffffff }); c.item('off_snakeplant', -x + 0.45, d - 0.5, 0, { s: 1.4 })
    desk(c, 0.2, d - 1.5, 2.4, 'gifts', { front: 0xff8a70 }); look(c, [[-x + 1.0, d * 0.42, -1.57], [x - 1.1, d * 0.42, 1.57], [0, 1.4, 0]])
  },
  shoes(c, w, d) {
    const x = w / 2
    for (const s of [-1, 1]) {
      for (const [n, y] of [0.7, 1.2, 1.7].entries()) c.at(s * x, d * 0.42, -s * Math.PI / 2, () => { c.box(-1.6, y, 0, 1.6, y + 0.03, 0.32, wh, { bot: true }); for (let i = 0; i < 5; i++) c.item((i + n) % 2 ? 'u_l_shoe' : 'u_l_heel', -1.3 + i * 0.64, 0.17, (i + n) % 2 ? Math.PI / 2 : 0, { y: y + 0.03, s: 0.9, tint: TINT[(i + n) % 6], col: false }) })
      c.col(s > 0 ? x - 0.34 : -x, 0, d * 0.42 - 1.6, s > 0 ? x : -x + 0.34, 1.8, d * 0.42 + 1.6)
    }
    for (const s of [-1, 1]) c.item('shp_bench', s * 0.25, d * 0.36, 0, { s: 0.75 })
    F.rug(c, 0, d * 0.36, 0, 2.8, 2.2, 'rug', 0xd8c8ff)
    c.item('pol_boxes_a', -x + 1.2, d - 0.55, Math.PI, { s: 0.7 }); c.item('pol_boxes_b', x - 1.0, d - 0.4, Math.PI, { s: 0.8 })
    c.picture(0, 2.45, d, Math.PI, 2.2, 0.8, 'flamingo', { frame: 0xffffff })
    for (const z of [-0.45, 0.45]) c.seat(-0.25, d * 0.36 + z, -Math.PI / 2, 'bench', { exit: [-0.95, d * 0.36 + z] })
    desk(c, 0, d - 1.5, 2.4, 'clothes', { front: 0x5a3a8a }); look(c, [[-x + 1.1, d * 0.42, -1.57], [x - 1.1, d * 0.5, 1.57]])
  },
  kiosk(c, w, d) {
    const x = w / 2
    F.shelf(c, -x + 0.2, d * 0.42, Math.PI / 2, { w: 2.4, h: 2.0, tile: 'mags', mat: wh }); F.shelf(c, -x + 0.2, d - 1.1, Math.PI / 2, { w: 1.4, h: 2.0, tile: 'bottles', mat: wh })
    F.crate(c, x - 0.45, d * 0.45 - 1.7, 0.2, 0.55); F.crate(c, x - 0.45, d * 0.45 - 2.3, -0.15, 0.5)
    c.item('u_aisle_c', -x + 2.0, d * 0.42, 0, { s: 0.62 }); desk(c, 0.2, d - 1.5, 2.2, 'grocery', { front: 0x3a6a5a }); F.cooler(c, x - 0.45, d * 0.45, -Math.PI / 2, { n: 2 }); F.shelf(c, 0.2, d - 0.2, Math.PI, { w: 2.2, h: 1.9, tile: 'cans', mat: wh })
    look(c, [[-x + 2.4, d * 0.42, -1.57], [x - 1.4, d * 0.5, 1.57]])
  },
}

// a cafe table with its two wooden chairs from the shop pack
export function cafeTable(c, x, z, yaw) {
  c.item('shp_table_b', x, z, yaw, { s: 0.9, col: [[-0.35, 0, -0.45, 0.35, 0.75, 0.45]] })
  c.at(x, z, yaw, () => { for (const s of [-1, 1]) c.seat(s * 0.7, 0, -s * Math.PI / 2, 'chair', { exit: [s * 0.7, 0.75] }) })
}
