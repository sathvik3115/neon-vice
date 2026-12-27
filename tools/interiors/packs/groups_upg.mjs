// Pack furniture that several of the older rooms share (fork "upg"): booths, tables with chairs, stools, bar shelves.
import { m } from '../kit.mjs'
import { piece } from './mesh.mjs'

export const U = {
  // a desk with its chair on the near side (+z); use: what its computer shows
  desk(c, x, z, yaw, { desk = 'pol_desk_c', chair = 'pol_swivel', use = null, gap = 0.3, s = 1 } = {}) {
    const [, , d] = c.item(desk, x, z, yaw, { s })
    c.at(x, z, yaw, () => {
      const cz = d / 2 + gap
      c.item(chair, 0, cz, Math.PI)
      c.seat(0, cz, Math.PI, 'chair', { exit: [0.75, cz] })
      if (use) c.use('terminal', 0.55, cz + 0.05, Math.PI, { sys: use })
    })
  },
  // old school cafe booth: two benches that face each other along x, a table between them (1.8 x 1.0 x 1.5 m)
  cfBooth(c, x, z, yaw, o = {}) {
    c.item('u_cf_booth', x, z, yaw, { col: [[-0.9, 0, -0.75, -0.42, 0.95, 0.75], [0.42, 0, -0.75, 0.9, 0.95, 0.75], [-0.3, 0, -0.45, 0.3, 0.78, 0.45]], ...o })
    c.at(x, z, yaw, () => { for (const s of [-1, 1]) for (const q of [-0.36, 0.36]) c.seat(s * 0.62, q, -s * Math.PI / 2, 'bench', { exit: [s * 0.3, q < 0 ? -1.15 : 1.15] }) })
  },
  // shops pack booth: benches at both ends of z, table between (1.67 x 1.14 x 2.04 m)
  shpBooth(c, x, z, yaw, name = 'shp_booth', o = {}) {
    c.item(name, x, z, yaw, { col: [[-0.84, 0, -1.02, 0.84, 1.1, -0.58], [-0.84, 0, 0.58, 0.84, 1.1, 1.02], [-0.4, 0, -0.4, 0.4, 0.8, 0.4]], ...o })
    c.at(x, z, yaw, () => { for (const s of [-1, 1]) for (const q of [-0.4, 0.4]) c.seat(q, s * 0.72, s > 0 ? Math.PI : 0, 'bench', { exit: [q < 0 ? -1.2 : 1.2, s * 0.35] }) })
  },
  // a table with n chairs round it, each facing the middle
  table(c, x, z, table, chair, { n = 2, a0 = 0, r = 0.62, ts = 1, cs = 1, tint, ctint, top = 0, o = {} } = {}) {
    c.item(table, x, z, a0, { s: ts, tint })
    for (let i = 0; i < n; i++) {
      const a = a0 + i * Math.PI * 2 / n, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, yaw = a + Math.PI
      c.item(chair, X, Z, yaw, { s: cs, tint: ctint, ...o })
      c.at(X, Z, yaw, () => c.seat(0, 0.03, 0, 'chair', { exit: [0, -0.62] }))
    }
    if (top) c.lathe(x + 0.12, top, z + 0.05, [[0.02, 0], [0.065, 0.012]], m('white', 0xffffff, { gloss: 0.7 }), { seg: 7, dens: 0.3 })
  },
  // a stool at a counter; yaw: where the sitter looks
  stool(c, x, z, yaw, name, { s = 1, tint } = {}) {
    c.item(name, x, z, yaw, { s, tint })
    c.at(x, z, yaw, () => c.seat(0, 0, 0, 'stool', { exit: [0, -0.62] }))
  },
  // the old bar's back shelving against a wall (faces +z of its own space); bottles stand on its shelves
  backBar(c, x, z, yaw, { s = 1 } = {}) {
    c.item('u_bar_back', x, z, yaw, { s })
    c.at(x, z, yaw, () => {
      for (const [y, a, b] of [[0.735, -1.45, 1.45], [0.825, -2.7, -1.7], [0.825, 1.7, 2.7], [1.225, -2.7, -1.7], [1.225, -0.66, 0.46], [1.545, 0.7, 1.45], [1.8, -1.45, -0.85], [1.8, 1.7, 2.7]])
        for (let x = a + 0.13; x <= b - 0.12; x += 0.34) c.item('u_bar_bottles', x * s, -0.02, 0.2 * Math.sin(x * 9), { y: y * s, s: s * (0.9 + 0.12 * Math.sin(x * 7)), col: false })
    })
    return piece('u_bar_back').size.map(v => v * s)
  },
}
