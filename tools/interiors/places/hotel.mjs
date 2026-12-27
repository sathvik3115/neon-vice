// Deco lobby with a desk, palms and a working lift; upstairs a corridor, two rooms you can enter and four you can only knock on.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
export default () => {
  const c = new Cell('hotel', { env: 'hall', ambient: [0.055, 0.05, 0.05], sheet: 1024, density: 9, groups: { a: [1, 0.76, 0.48], b: [1, 0.7, 0.8] } })
  const H = 4.0, U = 8, W = m('plaster', 0xf6dccb), wh = m('plaster', 0xffffff), gold = m('metal', 0xd0a850, { gloss: 0.8 }), sk = m('marble', 0xe8c8b8)
  c.level(0, -7, 0, 7, 13.2); c.level(U, -8, 3, 8, 13.6)
  c.room(-7, 0, 7, 11, H, { floor: m('terrazzo', 0xfff0ea), ceil: wh, wall: W, holes: { s: [{ at: 7, w: 2, h: 2.6, frame: null }], n: [{ at: 7, w: 1.4, h: 2.4, frame: gold }] }, skirt: sk, cornice: wh, t: 0.2 })
  F.entrance(c, { w: 2, h: 2.6, frame: 0xd0a850 }); c.anchor('entry', 0, 1.6)
  for (const x of [-4.4, 4.4]) c.window(x, 0, 0, 3, 2.4, 0.6, { bars: 2, frame: 0xffffff, curtain: 0x5ab0a8, power: 4 })
  F.lift(c, 0, 11.2, Math.PI, 0); F.lift(c, 0, 11.2, Math.PI, 1, { y: U })
  // stepped ceiling with a hidden glow, and a rug of inlaid stone under it
  c.box(-3.4, H - 0.25, 2.6, 3.4, H, 2.75, { side: wh, bot: wh }); c.box(-3.4, H - 0.25, 7.2, 3.4, H, 7.35, { side: wh, bot: wh }); c.box(-3.4, H - 0.25, 2.75, -3.25, H, 7.2, { side: wh, bot: wh }); c.box(3.25, H - 0.25, 2.75, 3.4, H, 7.2, { side: wh, bot: wh })
  c.neon([[-3.2, H - 0.12, 2.85], [3.2, H - 0.12, 2.85]], 0xffb070, { out: [0, 0.3, 0.95], power: 0.8 }); c.neon([[-3.2, H - 0.12, 7.1], [3.2, H - 0.12, 7.1]], 0xffb070, { out: [0, 0.3, -0.95], power: 0.8 })
  F.rug(c, 0, 5, 0, 5.2, 3.6, 'carpetdeco', 0xe89aa0)
  c.lathe(0, H - 1.0, 5, [[0.02, 0], [0.5, 0.18], [0.55, 0.24], [0.5, 0.3]], m('tile', 0xfff0d8, { fit: true, e: 1.4 }), { two: true, seg: 16 }); c.bar([0, H - 0.8, 5], [0, H, 5], 0.015, gold); c.light(0, H - 0.75, 5, { size: [0.6, 0.6], color: 0xffdcb0, power: 5.5, dir: null, range: 16 })
  for (const x of [-3.9, 3.9]) for (const z of [2.7, 6.9]) F.column(c, x, z, H, { mat: m('marble', 0xf0b8a8), r: 0.24 })
  // the desk
  F.counter(c, -6.3, 8.6, -2.4, 8.6, { h: 1.12, d: 0.7, top: m('marble', 0xffffff), front: m('panel', 0xb87850) }); F.counter(c, -2.35, 8.6, -2.35, 9.6, { h: 1.12, d: 0.5, top: m('marble', 0xffffff), front: m('panel', 0xb87850) }); c.neon([[-6.2, 0.14, 8.2], [-2.4, 0.14, 8.2]], 0xff80a0, { out: [0, -0.3, -0.95], power: 0.8 })
  c.neonSign(-4.4, 3.0, 11, Math.PI, 2.6, 'sign1', 0, 0xffd090, { e: 1.6, power: 3 }); F.shelf(c, -4.4, 10.8, Math.PI, { w: 3, h: 2.2, tile: 'boxes', tint: 0xd8c0a0, mat: wood(0x8a5a34) }); F.computer(c, -5.6, 1.12, 8.65, 0); F.phone(c, -3.2, 1.12, 8.65, 0); c.lathe(-4.4, 1.12, 8.4, [[0.05, 0], [0.05, 0.02], [0.035, 0.05], [0, 0.06]], gold, { seg: 8 }); c.use('bell', -4.4, 7.8, 0); c.anchor('counter', -4.4, 7.8, 0); c.anchor('terminal', -5.6, 7.8, 0)
  // seating, from the hospital pack's leather
  const sofa = (x, z, yaw, name = 'hos_sofa_b', s = 1) => { c.item(name, x, z, yaw + Math.PI, { s }); c.at(x, z, yaw, () => { for (const q of [-0.68, 0, 0.68]) c.seat(q * s, 0.04, 0, 'bench', { exit: [q * s, 0.8] }) }) }
  const armchair = (x, z, yaw) => { c.item('hos_armchair', x, z, yaw + Math.PI); c.at(x, z, yaw, () => c.seat(0, 0.05, 0, 'chair', { exit: [0, 0.8] })) }
  
  sofa(6.35, 5, -Math.PI / 2, 'hos_sofa', 0.95); armchair(3.0, 3.4, 0.6); armchair(3.0, 6.6, Math.PI - 0.6); c.item('hos_coffee', 4.4, 5, Math.PI / 2); armchair(-6.2, 3.3, Math.PI / 2); armchair(-6.2, 5.7, Math.PI / 2); c.item('shp_bench', 2.6, 10.6, Math.PI / 2); F.roundTable(c, -5.9, 4.5, { r: 0.35, h: 0.5 }); c.tableLamp(-5.95, 0.5, 4.5, { power: 3 }); c.floorLamp(6.4, 7.0, { power: 5 })
  for (const [x, z] of [[-6.4, 0.8], [6.4, 0.8], [-1.6, 10.4], [1.7, 10.4]]) F.plant(c, x, z, { h: 2.2, pot: 0xe8b8a0 }); F.atm(c, 6.7, 9.6, -Math.PI / 2); F.vending(c, 6.55, 8.3, -Math.PI / 2); c.picture(-7, 2.4, 4.5, Math.PI / 2, 2.6, 1.5, 'deco', { frame: 0xc9a24e }); c.picture(7, 2.5, 5, -Math.PI / 2, 2.2, 1.4, 'flamingo', { frame: 0xc9a24e }); c.sconce(3.6, 2.4, 11, Math.PI); c.sconce(5.6, 2.4, 11, Math.PI); c.picture(4.6, 2.2, 11, Math.PI, 1.2, 0.8, 'sunset', { frame: 0xc9a24e }); c.down(-4.4, 9.6, H, { power: 6 }); c.down(0, 9.8, H, { power: 6 })
  // upstairs: corridor along x, lift at the back
  const h2 = 3.1, cw = m('stripes', 0xf0c8b8), cs = m('wood', 0xf4ece0), rs = [[-7.4, 3.2, -0.1, 8.2], [0.1, 3.2, 7.4, 8.2]]
  c.suite(h2, [
    [-7.4, 8.4, 7.4, 11, { floor: m('carpetdeco', 0xc06a78), ceil: wh, wall: cw, skirt: cs, cornice: cs, dado: cs }],
    [...rs[0], { floor: m('carpet', 0x6ab0a8), ceil: wh, wall: m('fans', 0xf6e0c8), skirt: cs, cornice: cs }],
    [...rs[1], { floor: m('carpet', 0xd88a94), ceil: wh, wall: m('fans', 0xcfe6e2), skirt: cs, cornice: cs }],
  ], [[-1.6, 8.3, 1.1], [1.6, 8.3, 1.1], [0, 11.05, 1.4, { frame: gold }]], { y: U })
  c.at(0, 0, 0, () => {
    F.door(c, -1.6, 8.3, 0, { tint: 0xe0b890, label: 'room' }); F.door(c, 1.6, 8.3, 0, { tint: 0xe0b890, label: 'room' })
    for (const [x, z, y] of [[-5.4, 8.42, 0], [5.4, 8.42, 0], [-4.2, 10.98, Math.PI], [4.2, 10.98, Math.PI]]) c.at(x, z, y, () => { c.box(-0.62, 0, 0, 0.62, 2.46, 0.05, { side: cs, top: cs, z: null }); c.quad([-0.54, 0.01, 0.055], [1.08, 0, 0], [0, 2.36, 0], m('door', 0xe0b890, { fit: true })); c.use('knock', 0, 0.8, Math.PI, {}) })
    for (const x of [-3.4, 3.4]) c.sconce(x, 1.9, 8.4, 0); for (const x of [-6.2, -2.2, 2.2, 6.2]) c.sconce(x, 1.9, 11, Math.PI); F.plant(c, -7.0, 10.6, { h: 1.6 }); F.vending(c, 7.0, 9.7, -Math.PI / 2)
    // two rooms
    const room = (s) => { const X = (v) => s * v
      F.bed(c, X(6.25), 5.0, -s * Math.PI / 2, { w: 1.8, quilt: s < 0 ? m('fabric', 0xe07a86) : m('quilt') }); F.drawers(c, X(7.1), 3.6, -s * Math.PI / 2, { w: 0.55, d: 0.45, h: 0.62, n: 2, move: 1 }); c.tableLamp(X(7.12), 0.62, 3.6, { power: 4 }); F.phone(c, X(7.1), 0.62, 6.45, -s * Math.PI / 2); F.drawers(c, X(7.1), 6.45, -s * Math.PI / 2, { w: 0.55, d: 0.45, h: 0.62, n: 2, move: 0 })
      c.window(X(3.6), 3.2, 0, 2.4, 1.7, 0.8, { bars: 1, curtain: s < 0 ? 0x5ab0a8 : 0xe88a9a, power: 7 }); F.drawers(c, X(3.6), 7.92, Math.PI, { w: 1.4, d: 0.48, h: 0.75, n: 2, move: 1 }); F.tv(c, X(3.6), 0.75, 7.92, Math.PI, { w: 0.62 }); c.item('hos_armchair', X(1.25), 4.2, s * 0.7 + Math.PI, { s: 0.85 }); c.at(X(1.25), 4.2, s * 0.7, () => c.seat(0, 0.05, 0, 'chair', { exit: [0, 0.75] })); F.cupboard(c, X(5.8), 7.88, Math.PI, { w: 1.2, h: 2.1, d: 0.55 }); c.picture(X(7.4), 2.0, 5.0, -s * Math.PI / 2, 1.6, 0.9, s < 0 ? 'deco' : 'memphis', { frame: 0xc9a24e }); c.lathe(X(3), h2 - 0.2, 5.6, [[0.05, 0], [0.24, 0.05], [0.28, 0.2]], m('tile', 0xfff2dc, { fit: true, e: 1.2 }), { two: true }); c.light(X(3), h2 - 0.28, 5.6, { size: [0.3, 0.3], color: 0xffdcb0, power: 5, dir: null }) }
    room(-1); room(1)
  }, U)
  c.npc('receptionist', -4.4, 9.4, Math.PI, { does: 'serve', route: [[-4.4, 9.4], [-5.6, 9.4], [-3.2, 9.5]] }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 3 }); c.npc('patron', 1.2, 8.8, Math.PI, { does: 'wander', n: 2 })
  for (const [x, z] of [[1.2, 8.4], [0, 2.2], [-3, 7.2], [5, 9.4], [2, 5]]) c.spot('walk', x, z)
  return c
}
