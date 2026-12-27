// The safehouse: living room with a kitchen along one side, bedroom, bathroom, and through a door the parking garage
// with 4, 6 or 10 stalls (by the price of the house) where the player's own cars and bikes stand, plus a workbench.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export const variants = 3
const BAYS = [4, 6, 10], W = 2.75, D = 5.4
export default (v = 0) => {
  const c = new Cell('safehouse', { env: 'interior', ambient: [0.05, 0.045, 0.05], groups: { a: [1, 0.74, 0.44], b: [1, 0.55, 0.75] }, sheet: 1024, density: 9 })
  const n = BAYS[v], rows = n === 4 ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)]
  const gw = rows[0] * W + 1.0, gd = rows.length === 1 ? D + 7.2 : D * 2 + 6.6, gx1 = -4.4, gx0 = gx1 - gw
  c.level(0, gx0, 0, 9.6, Math.max(8.4, gd))
  c.paints = [0xffffff, 0xf4e8ff, 0xe8fff4, 0xfff0e4]
  const H = 3.2, sk = m('wood', 0xf2ece0), living = m('plaster', 0xf3dcc4, { paint: true }), bedw = m('stripes', 0xbfe0dc, { paint: true })
  c.suite(H, [
    [-4.2, 0, 4.2, 8.4, { floor: m('planks', 0xb98a5c), ceil: m('plaster', 0xfaf4ea), wall: living, skirt: sk, cornice: sk }],
    [4.4, 3.2, 9.6, 8.4, { floor: m('carpet', 0xd99aa4), ceil: m('plaster', 0xfaf4ea), wall: bedw, skirt: sk, cornice: sk }],
    [4.4, 0, 9.6, 3.0, { floor: m('mosaic', 0xe8f0ee), ceil: m('plaster', 0xffffff), wall: m('tile', 0xf6c9c4) }],
    [gx0, 0, gx1, gd, { floor: c.pm('srf_concrete', 0xc8c8c4, { size: 3, gloss: 0.3 }), ceil: c.pm('srf_plaster', 0xc8c4be, { size: 3 }), wall: c.pm('srf_brick', 0xd8d0c8, { size: 2.6 }), h: 3.4 }],
  ], [[0, -0.05, 1.3, { h: 2.4, frame: null }], [4.3, 5.0, 1.1], [7.0, 3.1, 1.1], [-4.3, 6.4, 1.1]])
  garage(c, gx0, gx1, gd, rows)
  F.entrance(c, { w: 1.3, h: 2.4, mat: m('wood', 0x9a6238) })
  F.door(c, 4.3, 5.0, -Math.PI / 2); F.door(c, 7.0, 3.1, 0)
  // balcony doors and windows on the bay
  c.window(-1.2, 8.4, Math.PI, 3.4, 2.35, 0.12, { bars: 3, curtain: 0xf4b8a0, power: 6, view: [0, 0.12, 1, 0.88], sill: false }); c.window(7.0, 8.4, Math.PI, 2.2, 1.4, 1.0, { bars: 1, curtain: 0x8accc4, power: 6 })
  // living room
  F.rug(c, -1.2, 5.1, 0, 3.2, 2.3); F.sofa(c, -1.2, 6.6, Math.PI, { col: 0x3f9f98, n: 3 }); F.armchair(c, 1.35, 5.2, -Math.PI / 2, { col: 0xe88a6a }); F.coffeeTable(c, -1.2, 5.2, 0)
  F.drawers(c, -1.2, 3.55, 0, { w: 1.6, d: 0.45, h: 0.62, n: 2, move: 2 }); F.tv(c, -1.2, 0.62, 3.55, 0, { w: 0.72 }); c.floorLamp(1.4, 6.9, { group: 'a', power: 5 }); F.plant(c, 3.6, 7.8, { h: 1.9 }); F.plant(c, -3.7, 7.8, { h: 1.4, kind: 'leaves' })
  c.picture(4.2, 1.95, 6.9, -Math.PI / 2, 1.5, 1.1, 'sunset', { frame: 0xe8e0d0 }); F.shelf(c, 3.98, 3.3, -Math.PI / 2, { w: 1.3, h: 2.0 });
  // kitchen along the west wall, table in front
  F.kitchen(c, -3.86, 2.3, Math.PI / 2, { w: 3.6, mat: m('panel', 0xf6d98a) }); F.table(c, 1.6, 1.9, 0, { w: 1.2, d: 0.8 }); F.chair(c, 1.6, 1.15, 0, { seat: 0xe0566a }); F.chair(c, 1.6, 2.65, Math.PI, { seat: 0x3fb8b0 }); c.pendant(1.6, 1.9, H, 1.05, { shade: 0xe8a040, power: 4.5, group: 'a' }); c.pendant(-2.6, 2.3, H, 0.8, { shade: 0x3f9f98, power: 5, group: 'a' })
  c.lathe(1.6, 0.8, 1.9, [[0.06, 0], [0.17, 0.05], [0.18, 0.08]], m('tile', 0x58b8b0, { fit: true, gloss: 0.7 }), { two: true }); for (const [x, z, k] of [[1.55, 1.87, 0xf0a030], [1.66, 1.9, 0xe04a3a], [1.58, 1.97, 0x9ac04a]]) c.lathe(x, 0.85, z, [[0.01, 0], [0.045, 0.03], [0.045, 0.06], [0.01, 0.085]], m('white', k), { seg: 8 })
  c.use('switch', 1.0, 0.6, Math.PI, { group: 'a' }); c.box(0.95, 1.2, 0, 1.05, 1.34, 0.015, m('white', 0xf0ead8)); F.phone(c, 2.6, 0.62, 0.32, 0); F.drawers(c, 2.6, 0.3, 0, { w: 0.6, d: 0.4, h: 0.62, n: 2, move: 1 }); c.use('phone', 2.6, 0.95, Math.PI); c.anchor('phone', 2.6, 0.95, Math.PI); c.picture(2.6, 1.9, 0, 0, 0.8, 0.8, 'memphis')
  // bedroom
  F.bed(c, 8.4, 5.9, -Math.PI / 2, { w: 1.8 });
  F.cupboard(c, 5.35, 8.06, Math.PI, { w: 1.5, h: 2.25 }); c.anchor('wardrobe', 5.35, 7.2, 0); c.use('wardrobe', 5.35, 7.2, 0)
  F.drawers(c, 9.32, 4.45, -Math.PI / 2, { w: 0.6, d: 0.46, h: 0.62, n: 2, move: 1 }); c.tableLamp(9.35, 0.62, 4.45, { group: 'a', power: 3.4 }); F.drawers(c, 9.32, 7.3, -Math.PI / 2, { w: 0.6, d: 0.46, h: 0.62, n: 2, move: 1 }); c.tableLamp(9.35, 0.62, 7.3, { group: 'a', power: 3.4, base: 0xe0708a }); F.rug(c, 6.9, 5.8, Math.PI / 2, 2.4, 1.5); c.picture(9.6, 2.1, 5.9, -Math.PI / 2, 1.5, 0.85, 'deco', { frame: 0xc9a24e }); c.picture(4.4, 1.8, 3.9, Math.PI / 2, 0.6, 0.9, 'flamingo')
  c.pendant(7, 5.8, H, 0.5, { shade: 0xf4e8d8, power: 4, group: 'a', r: 0.28 })
  // bathroom
  F.toilet(c, 5.3, 0.45, 0); F.basin(c, 6.6, 0.26, 0); const tub = m('white', 0xf6f6f2, { gloss: 0.8 }); c.box(7.9, 0, 0, 9.6, 0.62, 0.12, tub); c.box(7.9, 0, 0.12, 8.02, 0.62, 2.4, tub); c.box(7.9, 0, 2.28, 9.6, 0.62, 2.4, tub); c.box(8.02, 0.2, 0.12, 9.6, 0.24, 2.28, tub); c.box(9.48, 0.2, 0.12, 9.6, 0.62, 2.28, tub); c.col(7.9, 0, 0, 9.6, 0.62, 2.4); c.curtain(8.0, 0.35, 1.9, 0.9, 1.9, 0x9ad4cc, Math.PI / 2); c.bar([8.0, 2.25, 0], [8.0, 2.25, 2.45], 0.014, m('metal', 0xe8e8e8)); c.use('shower', 7.5, 1.3, Math.PI / 2); c.panel(6.6, 1.6, H, { w: 0.9, d: 0.3, power: 5, color: 0xfff2dc })
  c.down(-2.8, 7.4, H, { power: 2.5, group: 'a' }); c.down(2.9, 6.2, H, { power: 2.5, group: 'a' }); c.down(0, 0.9, H, { power: 2.4 })
  c.anchor('safe', 4.95, 6.9, 0); c.anchor('property', 0, 1.4)
  // the door to the garage
  F.door(c, -4.3, 6.4, Math.PI / 2, { tint: 0x8aa0b8 })
  return c
}

// stalls in one row (north) or two facing each other over the lane; the roller door ends the lane in the west
function garage(c, x0, x1, gd, rows) {
  const st = m('metal', 0x7a848c), yl = m('white', 0xe8b030), red = m('metal', 0xc83a34, { gloss: 0.6 })
  const one = rows.length === 1, lane = one ? (gd - D) / 2 : gd / 2
  rows.forEach((k, r) => {
    // the stalls of a row start at the door side, away from the flat
    const north = one || r === 0, z = north ? gd - D / 2 - 0.2 : D / 2 + 0.2, left = x0 + 0.5
    for (let i = 0; i <= k; i++) c.box(left + i * W - 0.05, 0.002, z - D / 2 + 0.1, left + i * W + 0.05, 0.004, z + D / 2 - 0.1, yl, { dens: 0.4 })
    for (let i = 0; i < k; i++) { const x = left + (i + 0.5) * W; c.anchor('stall', x, z, north ? Math.PI : 0); c.box(x - 0.6, 0, north ? gd - 0.45 : 0.3, x + 0.6, 0.14, north ? gd - 0.3 : 0.45, m('rubber', 0x2a2a2e)) }
    for (let i = 0; i < k; i += 2) c.panel(left + (i + 0.9) * W, z, 3.4, { w: 0.35, d: 1.6, power: 10, color: 0xf0f6ff })
  })
  for (let x = x0 + 2.4; x < x1 - 1; x += 3.4) for (const z of one ? [lane] : [lane - 1.6, lane + 1.6]) c.panel(x, z, 3.4, { w: 1.6, d: 0.35, power: 9, color: 0xf0f6ff })
  // the roller door at the west end of the lane
  c.box(x0, 0, lane - 2.1, x0 + 0.05, 3.0, lane + 2.1, { X: m('shutter', 0xc8ccd0) }); c.box(x0, 3.0, lane - 2.3, x0 + 0.35, 3.4, lane + 2.3, st, { bot: true }); c.col(x0 - 0.1, 0, lane - 2.1, x0 + 0.05, 3.0, lane + 2.1)
  for (const s of [-1, 1]) c.box(x0, 0, lane + s * 2.2 - 0.06, x0 + 0.1, 3.0, lane + s * 2.2 + 0.06, yl)
  c.anchor('garageBay', x0 + (x1 - x0) * 0.45, lane, -Math.PI / 2); c.anchor('entry', 0, 1.4)
  // workbench with its tool wall on the flat's side of the garage
  const bz = one ? 2.2 : lane, bx = x1 - 0.45
  F.counter(c, bx, bz - 1.5, bx, bz + 1.5, { h: 0.95, d: 0.7, top: wood(0x8a6238), front: m('panel', 0x5a4630) })
  c.picture(x1, 1.95, bz, -Math.PI / 2, 2.8, 1.3, 'pegboard', { frame: 0x3a3a3a })
  c.cb(bx, 0.95, bz - 0.9, 0.3, 0.3, 0.4, m('metal', 0x3a6a8a)); c.cb(bx, 0.95, bz + 0.6, 0.3, 0.26, 0.5, red)
  c.use('shop', bx - 0.85, bz, Math.PI / 2, { shop: 'garage', label: 'bench' }); c.anchor('counter', bx - 0.85, bz, Math.PI / 2)
  F.toolbox(c, x1 - 0.35, bz + (one ? 2.3 : 2.2), -Math.PI / 2); F.tyres(c, x0 + 0.6, lane + 2.9, 4); F.tyres(c, x0 + 0.55, lane - 2.9, 3)
  c.item('pol_boxes_b', x1 - 0.3, one ? 9.4 : lane + 3.5, -Math.PI / 2, { s: 0.9 })
  c.picture(x1, 2.5, one ? 8.5 : lane + 3.6, -Math.PI / 2, 2.2, 0.55, 'sign4', { sub: 1, frame: null, e: 0.6 })
}
