// Shop units for the malls. Local frame of a unit: its front lies on z = 0 and opens towards -z, the shop runs to z = d.
import { glow, m } from './kit.mjs'
import { F, wood } from './furniture.mjs'
const wh = m('white', 0xffffff, { gloss: 0.5 }), st = m('metal', 0xd8dce0, { gloss: 0.7 })
const sk = m('white', 0xf6f2ea, { gloss: 0.4 })

// the box of a unit with its sign; open: width of the way in, 0 for a unit that is shut behind a shutter
export function unit(c, { w, d, h, sign, band = 0xff7ab0, wall, floor = m('tile', 0xf4f0ea), open = w - 2.4, face = m('plaster', 0xfaf2ea), neon = 0x58e8e0, power = 5 }, fn) {
  const H = 3.3, o = 2.9
  if (open) {
    c.floor(-w / 2, 0, w / 2, d, floor); c.ceil(-w / 2, 0, w / 2, d, H, m('plaster', 0xffffff))
    c.wall(-w / 2 - 0.1, d, -w / 2 - 0.1, 0, H, wall, wall, { side: 'A', skirt: sk }); c.wall(w / 2 + 0.1, 0, w / 2 + 0.1, d, H, wall, wall, { side: 'A', skirt: sk }); c.wall(w / 2, d + 0.1, -w / 2, d + 0.1, H, wall, wall, { side: 'A', skirt: sk })
    c.wall(-w / 2 - 0.1, -0.1, w / 2 + 0.1, -0.1, h, wall, face, { holes: [{ at: w / 2 + 0.1, w: open, h: o, frame: st }] })
    c.box(-w / 2, H, 0, w / 2, H + 0.02, 0.02, wh)
    for (let i = 0, nx = Math.max(1, Math.round(w / 3.4)), nz = Math.max(1, Math.round(d / 3.4)); i < nx * nz; i++) c.panel(-w / 2 + w * (i % nx + 0.5) / nx, d * (Math.floor(i / nx) + 0.5) / nz, H, { w: 1.2, d: 0.6, power, color: 0xfff6ec })
    fn?.(c, w, d, H)
  } else {
    c.wall(-w / 2 - 0.1, -0.1, w / 2 + 0.1, -0.1, h, face, face, { side: 'B' })
    const s = w - 2.4
    c.box(-s / 2, 0, -0.26, s / 2, o, -0.2, { z: m('shutter', 0xd8d4cc), side: st }); c.box(-s / 2 - 0.12, 0, -0.32, -s / 2, o + 0.12, -0.2, st); c.box(s / 2, 0, -0.32, s / 2 + 0.12, o + 0.12, -0.2, st); c.box(-s / 2, o, -0.36, s / 2, o + 0.12, -0.2, st, { bot: true })
    fn?.(c, w, d, H)
  }
  // fascia: a coloured band, the name on a lit board, a glass tube above it
  c.box(-w / 2, o + 0.16, -0.3, w / 2, o + 0.98, -0.2, { side: m('white', band, { gloss: 0.4 }), top: wh, bot: wh, Z: null }, { bot: true })
  const q = Math.min(3.1, w * 0.52)
  c.at(0, -0.31, Math.PI, () => c.quad([-q / 2, o + 0.57 - q / 8, 0.004], [q, 0, 0], [0, q / 4, 0], m(sign[0], 0xffffff, { sub: sign[1], e: 0.75 }), { dens: 1 }))
  c.light(0, o + 0.6, -0.5, { size: [q, 0.5], color: band, power: 3, dir: [0, -0.3, -0.95], range: 6 })
  if (neon) c.neon([[-w / 2 + 0.2, o + 1.06, -0.26], [w / 2 - 0.2, o + 1.06, -0.26]], neon, { out: [0, 0.2, -1], power: 0.5 })
}

const clerk = (c, x, z, yaw, look = 'shopkeeper') => c.npc('clerk', x, z, yaw, { does: 'serve', look, route: [[...((p) => [p[0], p[2]])(c.p(x, 0, z))]], y: 0 })
// a counter across the back with a till, a clerk behind it and a place to be served
function desk(c, x, z, w, shop, { front = 0x58c0b8, look } = {}) {
  F.counter(c, x - w / 2, z, x + w / 2, z, { h: 1.05, top: m('marble', 0xffffff), front: m('white', front, { gloss: 0.4 }) }); F.till(c, x + w * 0.22, 1.05, z, 0)
  clerk(c, x, z + 0.75, Math.PI, look); c.use('shop', x, z - 0.8, 0, { shop }); c.anchor('counter', x, z - 0.8, 0)
}
const look = (c, l) => { for (const [x, z, y] of l) c.spot('browse', x, z, y) }

export const S = {
  clothes(c, w, d) {
    const x = w / 2
    const rz = d < 6 ? 2.0 : 2.6; F.rack(c, -x + 1.5, rz, Math.PI / 2, { w: 1.8 }); F.rack(c, x - 1.5, rz, Math.PI / 2, { w: 1.8, pal: [0x5ab8c8, 0x8a5ab0, 0xf0f0f0] })
    F.mannequin(c, -x + 0.7, 0.75, Math.PI, { top: 0xf0708a, legs: 0xf4ead4 }); F.mannequin(c, x - 0.7, 0.75, Math.PI, { top: 0x58b8b0, legs: 0xf4f0e8 })
    F.shelf(c, -x + 0.2, d - 2.2, Math.PI / 2, { w: 1.8, h: 1.9, tile: 'boxes', tint: 0xf4d8e0, mat: wh })
    F.curtainBox(c, x - 0.8, d - 0.75, Math.PI, { w: 1.5, d: 1.4, h: 2.6, col: 0xd04a78 }); c.use('wardrobe', x - 0.8, d - 1.9, 0)
    desk(c, -0.6, d - 1.5, 2.6, 'clothes'); c.picture(-0.6, 2.4, d, Math.PI, 1.8, 0.8, 'memphis', { frame: 0xffffff })
    look(c, [[-x + 2.3, 2.6, -1.57], [x - 2.3, 2.6, 1.57], [-x + 1.0, d - 2.2, -1.57]])
  },
  gadgets(c, w, d) {
    const x = w / 2, blk = m('white', 0x2a2a34)
    for (const s of [-1, 1]) { c.at(s * (x - 0.2), d * 0.46, -s * Math.PI / 2, () => { c.box(-1.8, 0, -0.2, 1.8, 2.1, 0.12, { side: blk, top: blk, z: null }, { col: true }); c.quad([-1.75, 0.1, 0.13], [3.5, 0, 0], [0, 1.95, 0], m('gadgets', 0xffffff, { sizeV: 1.95, size: 1.75, e: 0.25 }), { dens: 0.8 }) }); c.neon([[s * (x - 0.36), 2.2, d * 0.46 - 1.8], [s * (x - 0.36), 2.2, d * 0.46 + 1.8]], s < 0 ? 0xff5ab0 : 0x58d8ff, { out: [-s, 0, 0], power: 0.8 }) }
    // a wall of televisions in the window and one island with radios
    c.cb(0, 0, d * 0.44, 1.0, 0.8, 2.2, { side: m('white', 0x40304e, { gloss: 0.5 }), top: wh }, { col: true }); for (const [i, z] of [-0.7, 0, 0.7].entries()) F.tv(c, 0, 0.8, d * 0.44 + z, i % 2 ? Math.PI / 2 : -Math.PI / 2, { use: false })
    desk(c, 0, d - 1.5, 2.8, 'electronics', { front: 0x3a3a5a }); c.at(0, d, Math.PI, () => c.quad([-2, 1.5, 0.02], [4, 0, 0], [0, 1.5, 0], m('gadgets', 0xffffff, { size: 2, sizeV: 1.5, e: 0.25 })))
    look(c, [[-x + 1.1, d * 0.3, -1.57], [x - 1.1, d * 0.5, 1.57], [-1.1, d * 0.44, 1.57], [1.1, d * 0.44, -1.57]])
  },
  gifts(c, w, d) {
    const x = w / 2, tx = d < 6 ? -1.8 : 0, tz = d < 6 ? 2.1 : 2.7
    F.shelf(c, -x + 0.2, d * 0.42, Math.PI / 2, { w: 2.6, h: 1.9, tile: 'boxes', tint: 0xfff0c8, mat: m('white', 0xff9a80) }); F.shelf(c, x - 0.2, d * 0.42, -Math.PI / 2, { w: 2.6, h: 1.9, tile: 'mags', mat: m('white', 0xff9a80) })
    c.lathe(tx, 0, tz, [[0.75, 0], [0.75, 0.7], [0.8, 0.74], [0, 0.74]], m('stripes', 0xffd8c8), { seg: 18 }); c.col(tx - 0.7, 0, tz - 0.7, tx + 0.7, 0.74, tz + 0.7)
    for (let i = 0; i < 7; i++) { const a = i * 0.9; c.lathe(tx + Math.sin(a) * 0.5, 0.74, tz + Math.cos(a) * 0.5, [[0.02, 0], [0.09, 0.05], [0.07, 0.16], [0.02, 0.24]], m('white', [0xff6a5a, 0x3fb8b0, 0xffd050, 0xff8ac0][i % 4], { gloss: 0.7 }), { seg: 7, dens: 0.4 }) }
    c.picture(-x, 2.5, d * 0.42, Math.PI / 2, 1.2, 0.8, 'flamingo', { frame: 0xffffff }); c.picture(x, 2.5, d * 0.42, -Math.PI / 2, 1.2, 0.8, 'sunset', { frame: 0xffffff }); F.plant(c, -x + 0.5, d - 0.6, { h: 1.6, pot: 0xff9a80 })
    desk(c, 0.2, d - 1.5, 2.4, 'gifts', { front: 0xff8a70 }); look(c, [[-x + 1.0, d * 0.42, -1.57], [x - 1.0, d * 0.42, 1.57], [0, 1.4, 0]])
  },
  shoes(c, w, d) {
    const x = w / 2, C = [0xf0f0f0, 0xe0506a, 0x2a2a30, 0x3fb8b0, 0xf0c050]
    for (const s of [-1, 1]) for (const y of [0.7, 1.2, 1.7]) c.at(s * x, d * 0.42, -s * Math.PI / 2, () => { c.box(-1.6, y, 0, 1.6, y + 0.03, 0.32, wh, { bot: true }); for (let i = 0; i < 6; i++) for (const q of [0, 0.12]) c.box(-1.45 + i * 0.52 + q, y + 0.03, 0.05, -1.36 + i * 0.52 + q, y + 0.12, 0.28, m('vinyl', C[(i + y * 2) % 5 | 0]), { dens: 0.4 }) })
    for (const s of [-1, 1]) c.col(s > 0 ? x - 0.34 : -x, 0, d * 0.42 - 1.6, s > 0 ? x : -x + 0.34, 1.8, d * 0.42 + 1.6)
    F.waiting(c, 0, d * 0.42, Math.PI / 2, { n: 3, col: 0x5a3a8a }); desk(c, 0, d - 1.5, 2.4, 'clothes', { front: 0x5a3a8a }); look(c, [[-x + 1.1, d * 0.42, -1.57], [x - 1.1, d * 0.5, 1.57]])
  },
  kiosk(c, w, d) {
    const x = w / 2
    F.cooler(c, x - 0.5, d * 0.5, -Math.PI / 2, { n: 2 }); F.gondola(c, -x + 1.5, d * 0.42, Math.PI / 2, { w: 2.4, tiles: ['mags', 'boxes'] }); desk(c, 0.2, d - 1.5, 2.2, 'grocery', { front: 0x3a6a5a }); F.shelf(c, 0.2, d - 0.2, Math.PI, { w: 2.2, h: 1.9, tile: 'cans', mat: wh })
    look(c, [[-x + 2.5, d * 0.42, -1.57], [x - 1.5, d * 0.5, 1.57]])
  },
  shut(tile) { return (c, w) => { c.at(0, -0.26, Math.PI, () => c.picture(0, 1.6, 0, 0, 1.1, 1.3, tile, { frame: 0xffffff })) } },
}
// a counter that serves over the front of a wall: its middle at the origin, customers stand on -z
export function snack(c, { w = 4.6, shop, sign, col, back = 'menu', look: lk = 'waitress' }) {
  F.counter(c, -w / 2, 1.0, w / 2, 1.0, { h: 1.1, top: m('metal', 0xd0d4d8, { gloss: 0.8 }), front: m('tile', col) }); F.till(c, w * 0.3, 1.1, 1.0, 0)
  for (const s of [-1, 1]) c.box(s < 0 ? -w / 2 - 0.15 : w / 2, 0, 0.7, s < 0 ? -w / 2 : w / 2 + 0.15, 3.1, 2.6, m('tile', col), { col: true })
  c.box(-w / 2 - 0.15, 2.5, 0.6, w / 2 + 0.15, 3.1, 0.75, { side: m('white', col), top: wh, bot: wh }, { bot: true }); c.at(0, 0.6, Math.PI, () => c.quad([-1.1, 2.53, 0.005], [2.2, 0, 0], [0, 0.55, 0], m(sign[0], 0xffffff, { sub: sign[1], e: 0.75 })))
  c.quad([w / 2, 0, 2.58], [-w, 0, 0], [0, 3.1, 0], m('tile', 0xf6f2ea)); for (const x of [-1.3, 0, 1.3]) c.picture(x, 2.05, 2.58, Math.PI, 0.95, 0.85, back, { e: 0.8 })
  F.counter(c, -w / 2, 2.32, w / 2, 2.32, { h: 0.95, d: 0.5, top: m('metal', 0xd0d4d8, { gloss: 0.8 }), front: m('panel', 0xe8e0d0) }); c.light(0, 2.45, 1.6, { size: [w * 0.8, 0.3], power: 7, color: 0xfff0d8 })
  clerk(c, 0.3, 1.65, Math.PI, lk); c.use('shop', 0.6, 0.1, 0, { shop }); c.anchor('counter', 0.6, 0.1, 0); c.npc('patron', -0.7, 0.1, 0, { does: 'queue', n: 2 })
}
// low railing with posts
export function railing(c, x0, z0, x1, z1, y) {
  const g = m('metal', 0xf2ece4, { gloss: 0.7 }), l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.6)), a = Math.min(x0, x1), b = Math.max(x0, x1), e = Math.min(z0, z1), f = Math.max(z0, z1)
  for (const q of [0.5, 1.04]) c.bar([x0, y + q, z0], [x1, y + q, z1], q > 1 ? 0.035 : 0.015, q > 1 ? m('metal', 0xff8ab4, { gloss: 0.6 }) : g, 5)
  c.quad([x0, y + 0.08, z0], [x1 - x0, 0, z1 - z0], [0, 0.34, 0], m('glassblock', 0xc8f4f0), { two: true, dens: 0.4 })
  for (let i = 0; i <= n; i++) c.bar([x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n], [x0 + (x1 - x0) * i / n, y + 1.04, z0 + (z1 - z0) * i / n], 0.022, g, 5)
  c.col(a - 0.05, y, e - 0.05, b + 0.05, y + 1.05, f + 0.05)
}
export function bench(c, x, z, yaw, col = 0x3fb0a8) {
  c.at(x, z, yaw, () => { const t = m('white', 0xf6f2ea, { gloss: 0.4 }); for (const s of [-0.75, 0.75]) c.cb(s, 0, 0, 0.12, 0.4, 0.42, t); c.soft(-1, 0.38, -0.24, 1, 0.5, 0.24, m('vinyl', col)); c.col(-1, 0, -0.22, 1, 0.5, 0.22); for (const s of [-0.55, 0.55]) c.seat(s, 0, 0, 'bench', { exit: [s, 0.7] }) })
}
export function fountain(c, x, z, r = 1.9) {
  const t = m('mosaic', 0x7fd8d0), s = m('terrazzo', 0xf4e8e0, { gloss: 0.6 })
  c.lathe(x, 0, z, [[r, 0], [r, 0.46], [r + 0.06, 0.5], [r - 0.3, 0.5], [r - 0.32, 0.1]], s, { seg: 24 }); c.disc(x, 0.36, z, r - 0.28, m('white', 0x58c8d8, { gloss: 1, e: 0.35 }), { seg: 24 })
  c.lathe(x, 0.3, z, [[0.3, 0], [0.2, 0.3], [0.16, 0.85], [0.8, 1.05], [0.84, 1.12], [0.1, 1.06], [0.08, 1.5], [0.4, 1.62], [0.42, 1.68], [0, 1.64]], t, { seg: 16 })
  // water that falls from both bowls
  for (const [q, h0, h1] of [[0.83, 1.4, 0.38], [0.41, 1.96, 1.4]]) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.bar([x + Math.sin(a) * q, h0, z + Math.cos(a) * q], [x + Math.sin(a) * (q + 0.16), h1, z + Math.cos(a) * (q + 0.16)], 0.014, glow(0xc8f4ff, 0.7), 4) }
  for (let i = 0; i < 4; i++) c.light(x + Math.sin(i * 1.57) * 1.2, 0.6, z + Math.cos(i * 1.57) * 1.2, { size: [0.3, 0.3], color: 0x70e8ff, power: 1.4, dir: null, range: 5 })
  c.col(x - r * 0.72, 0, z - r, x + r * 0.72, 0.5, z + r); c.col(x - r, 0, z - r * 0.72, x + r, 0.5, z + r * 0.72); c.col(x - 0.4, 0, z - 0.4, x + 0.4, 2, z + 0.4)
}
