// Fork "food": shared shapes of the food and shop rooms. Cheap ones: a room full of goods must stay small.
import { m, glow } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'

export const PART = { sign: [0, 0.75, 1, 1], board: [0, 0.25, 1, 0.75], strip: [0, 0, 1, 0.25] }
export const st = m('metal', 0xd8dce0, { gloss: 0.8 })

// a part of the kind's own picture on a wall facing yaw
// parts with a pale ground: the lamps light them enough; with a full glow the lettering washes out
const PALE = { food_florist: ['sign'], food_pharmacy: ['sign', 'board'], food_icecream: ['sign', 'board'], food_burger: ['board'], food_butcher: ['board'], food_cornershop: ['board'], food_furniture: ['board'], food_laundrette: ['board'], food_seafood: ['board'], food_toys: ['board'], food_bakery: ['strip'], food_books: ['strip'], food_jeweller: ['strip'] }
export function board(c, tex, x, y, z, yaw, w, part = 'sign', { e = 0.55, frame = 0x2a2a2a } = {}) {
  const h = w * (part === 'board' ? 0.5 : 0.25), pale = PALE[tex]?.includes(part)
  c.at(x, z, yaw, () => {
    if (frame !== null) { const f = m('wood', frame); c.box(-w / 2 - 0.05, y - h / 2 - 0.05, 0, w / 2 + 0.05, y + h / 2 + 0.05, 0.035, { side: f, top: f, bot: f, z: null }, { dens: 0.3 }) }
    c.quad([-w / 2, y - h / 2, 0.042], [w, 0, 0], [0, h, 0], c.pm(tex, pale ? 0x8e8e8e : 0xffffff, { fit: PART[part], e: e * (pale ? 0.25 : 1), gloss: 0 }), { dens: 0.3 })
  })
}

// the room itself: floor, walls, ceiling, the way out with two shop windows
export function shell(c, { x0 = -5, x1 = 5, d = 9, h = 3.2, floor, wall, ceil = m('ceiltile'), skirt = m('rubber', 0x3a3a3a), walls, windows = [[-3, 2.2], [3, 2.2]], wy = 0.85, wh = 1.6, door = 1.6, frame = 0xd8dce0, blinds = 0, extra = [] }) {
  c.level(0, x0, 0, x1, d)
  c.room(x0, 0, x1, d, h, { floor, ceil, wall, walls, skirt, holes: { s: [{ at: -x0, w: door, h: 2.45, frame: null }], n: extra } })
  F.entrance(c, { w: door, h: 2.45, frame }); c.anchor('entry', 0, 1.4)
  for (const [x, w] of windows) c.window(x, 0, 0, w, wh, wy, { frame, power: 6.5, bars: 1, blinds })
}
export function lights(c, xs, zs, h, o = {}) { for (const x of xs) for (const z of zs) c.panel(x, z, h, { w: 1.1, d: 0.5, power: 5, ...o }) }

// small goods: a closed round shape from a short profile
export function ball(c, x, y, z, r, col, { seg = 6, sq = 1 } = {}) { c.lathe(x, y, z, [[0.002, 0], [r * 0.74, r * 0.32 * sq], [r, r * sq], [r * 0.74, r * 1.68 * sq], [0.002, 2 * r * sq]], m('white', col, { gloss: 0.35 }), { seg, dens: 0.25 }) }
export function pile(c, x, y, z, w, dp, r, cols, layers = 2) {
  const nx = Math.max(1, Math.floor(w / (r * 2.05))), nz = Math.max(1, Math.floor(dp / (r * 2.05)))
  for (let k = 0; k < layers; k++) for (let i = 0; i < nx - k; i++) for (let j = 0; j < nz - k; j++) ball(c, x - w / 2 + r * (2 * i + 1 + k), y + k * r * 1.5, z - dp / 2 + r * (2 * j + 1 + k), r, cols[(i + j + k) % cols.length], { seg: 6 })
}
// a long closed shape along local x (a loaf, a sausage, a fish)
export function capsule(c, x, y, z, len, r, col, { yaw = 0, sq = 0.8, gloss = 0.25 } = {}) {
  c.at(x, z, yaw, () => c.patch(6, 4, (s, t) => { const a = -s * 6.2832, k = Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, t))) ** 0.45; return [(t - 0.5) * len, y + r * sq + Math.sin(a) * r * sq * k, Math.cos(a) * r * k] }, len, r * 6, m('white', col, { gloss }), { dens: 0.25, wrap: true }))
}
// little boxes in a row on a shelf, along local x
export function packets(c, x, y, z, yaw, len, cols, { w = 0.12, h = 0.16, d = 0.1 } = {}) {
  c.at(x, z, yaw, () => { const n = Math.floor(len / (w + 0.025)); for (let i = 0; i < n; i++) c.cb(-len / 2 + (w + 0.025) * (i + 0.5), y, 0, w, h * (1 - (i % 3) * 0.12), d, { side: m('white', cols[i % cols.length], { gloss: 0.3 }), top: m('white', cols[(i + 1) % cols.length]) }, { dens: 0.3 }) })
}
// a free-standing shelf board with its own bits, for stock put on by hand
export function ledge(c, x, y, z, yaw, len, dp, mat) { c.at(x, z, yaw, () => c.box(-len / 2, y - 0.03, -dp / 2, len / 2, y, dp / 2, mat, { bot: true, dens: 0.4 })) }

export function ham(c, x, y, z, col = 0x9a4a32) {
  c.bar([x, y + 0.34, z], [x, y + 0.52, z], 0.006, st, 4)
  c.lathe(x, y - 0.1, z, [[0.002, 0], [0.11, 0.07], [0.12, 0.18], [0.07, 0.32], [0.025, 0.4], [0.02, 0.45]], m('white', col, { gloss: 0.45 }), { seg: 7, dens: 0.3 })
}
export function sausages(c, x, y, z, n = 4) {
  c.bar([x, y + 0.3, z], [x, y + 0.5, z], 0.005, st, 4)
  for (let i = 0; i < n; i++) { const dx = (i - (n - 1) / 2) * 0.05; c.bar([x + dx * 0.4, y + 0.3, z], [x + dx, y + 0.02, z], 0.022, m('white', 0x8a3a2a, { gloss: 0.5 }), 5); ball(c, x + dx, y - 0.02, z, 0.022, 0x8a3a2a, { seg: 5 }) }
}
export function bucket(c, x, y, z, bloom, { col = 0x8a98a0, leaf = 0x3a7a3a } = {}) {
  c.lathe(x, y, z, [[0.1, 0], [0.14, 0.3], [0.145, 0.31]], m('metal', col, { gloss: 0.6 }), { seg: 9, two: true, dens: 0.3 })
  for (let i = 0; i < 7; i++) { const a = i * 2.4, q = i ? 0.09 : 0, X = x + Math.sin(a) * q, Z = z + Math.cos(a) * q, top = y + 0.5 + (i % 3) * 0.07; c.bar([x + Math.sin(a) * q * 0.3, y + 0.15, z + Math.cos(a) * q * 0.3], [X, top, Z], 0.006, m('white', leaf), 4); ball(c, X, top - 0.03, Z, 0.045, bloom, { seg: 5, sq: 0.7 }) }
}
export function pot(c, x, y, z, col = 0xc87850, green = 0x3a8a3a, r = 0.09) {
  c.lathe(x, y, z, [[r * 0.7, 0], [r, r * 1.6], [r * 1.1, r * 1.8]], m('white', col, { gloss: 0.2 }), { seg: 8, two: true, dens: 0.3 })
  ball(c, x, y + r * 1.4, z, r * 1.15, green, { seg: 7 })
}
export function cylCan(c, x, y, z, col, r = 0.07, h = 0.16) { c.lathe(x, y, z, [[r, 0], [r, h], [0.002, h + 0.004]], m('white', col, { gloss: 0.55 }), { seg: 7, dens: 0.3 }); c.lathe(x, y + h * 0.28, z, [[r * 1.02, 0], [r * 1.02, h * 0.4]], m('white', 0xf4f0e4), { seg: 7, dens: 0.3 }) }

// a flat round pizza or cake with something on top
export function pizza(c, x, y, z, r = 0.2, k = 0) {
  c.lathe(x, y, z, [[r, 0], [r * 0.98, 0.022], [r * 0.86, 0.026]], m('white', 0xd89a48), { seg: 12, dens: 0.3 }); c.disc(x, y + 0.026, z, r * 0.86, m('white', k % 3 === 2 ? 0xf0d878 : 0xd8502a), { seg: 12, dens: 0.3 })
  for (let i = 0; i < 6; i++) { const a = i * 2.2 + k, q = r * (0.25 + (i % 3) * 0.2); c.disc(x + Math.sin(a) * q, y + 0.029, z + Math.cos(a) * q, r * 0.13, m('white', [0x9a2a1c, 0xf4ecc8, 0x4a8a3a][(i + k) % 3]), { seg: 6, dens: 0.25 }) }
}

// a brick oven with a glowing mouth, front towards yaw
export function oven(c, x, z, yaw, { w = 1.6 } = {}) {
  c.at(x, z, yaw, () => {
    const br = c.pm('srf_brick', 0xffffff, { size: 1.1 }), dk = m('white', 0x140a06)
    c.box(-w / 2, 0, -0.65, w / 2, 0.95, 0.45, br, { col: true })
    c.box(-w / 2 - 0.04, 0.95, -0.69, w / 2 + 0.04, 1.02, 0.55, m('concrete', 0xc8c0b0), { bot: true })
    c.lathe(0, 1.02, -0.12, [[w * 0.45, 0], [w * 0.42, 0.28], [w * 0.3, 0.5], [w * 0.1, 0.62], [0.002, 0.64]], br, { seg: 14 })
    c.box(-0.3, 1.02, 0.14, 0.3, 1.36, w * 0.45 - 0.12, { side: br, top: br, Z: dk })
    c.quad([-0.22, 1.05, w * 0.45 - 0.115], [0.44, 0, 0], [0, 0.22, 0], m('white', 0xff7a20, { e: 2.2 }), { dens: 0.2 })
    c.cyl(0, 1.62, -0.2, 0.09, 0.9, m('metal', 0x3a3a40))
    c.light(0, 1.2, w * 0.45 + 0.02, { size: [0.4, 0.2], color: 0xff7a20, power: 2.4, dir: [0, 0, 1], range: 6 })
  })
}

// a stool at a high ledge or counter, somebody can sit
export const stool = (c, x, z, yaw, col = 0xd8455a) => F.stool(c, x, z, yaw, { seat: col })

// round table with two chairs that face it
export function table(c, x, z, { a = 0, cloth = null, seat = 0x8a3a2a, frame = 0x4a2a18, chairs = 2 } = {}) {
  F.roundTable(c, x, z, { r: 0.38, top: cloth ? m('checker', cloth, { size: 0.5 }) : m('marble', 0xffffff) })
  for (let i = 0; i < chairs; i++) { const q = a + i * Math.PI; F.chair(c, x + Math.sin(q) * 0.74, z + Math.cos(q) * 0.74, q + Math.PI, { seat, frame }) }
}

// the way round a counter: the counter, its till, where one orders, and who serves behind it
export function service(c, { x, z, shop, clerk = 'clerk', look, route, tillAt = null, anchor = 0.85, face = 0 }) {
  if (tillAt) F.till(c, tillAt[0], tillAt[1], tillAt[2], tillAt[3] || 0)
  c.anchor('counter', x, z - anchor, face); c.anchor('till', x + 0.6, z - anchor, face); c.use('shop', x, z - anchor, face, { shop })
  c.npc(clerk, x, z + 0.75, Math.PI, { does: 'serve', ...(look ? { look } : {}), route: route || [[x, z + 0.75], [x + 0.9, z + 0.75]] })
}
