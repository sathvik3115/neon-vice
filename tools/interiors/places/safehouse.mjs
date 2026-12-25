// A small flat above the street: living room with a kitchen along one side, bedroom, bathroom, and a view of the bay.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export default () => {
  const c = new Cell('safehouse', { env: 'interior', ambient: [0.05, 0.045, 0.05], groups: { a: [1, 0.74, 0.44], b: [1, 0.55, 0.75] } })
  c.level(0, -4.2, 0, 9.6, 8.4)
  const H = 3.2, sk = m('wood', 0xf2ece0), living = m('plaster', 0xf3dcc4), bedw = m('stripes', 0xbfe0dc)
  c.suite(H, [
    [-4.2, 0, 4.2, 8.4, { floor: m('planks', 0xb98a5c), ceil: m('plaster', 0xfaf4ea), wall: living, skirt: sk, cornice: sk }],
    [4.4, 3.2, 9.6, 8.4, { floor: m('carpet', 0xd99aa4), ceil: m('plaster', 0xfaf4ea), wall: bedw, skirt: sk, cornice: sk }],
    [4.4, 0, 9.6, 3.0, { floor: m('mosaic', 0xe8f0ee), ceil: m('plaster', 0xffffff), wall: m('tile', 0xf6c9c4) }],
  ], [[0, -0.05, 1.3, { h: 2.4, frame: null }], [4.3, 5.0, 1.1], [7.0, 3.1, 1.1]])
  F.entrance(c, { w: 1.3, h: 2.4, mat: m('wood', 0x9a6238) }); c.anchor('entry', 0, 1.4)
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
  return c
}
