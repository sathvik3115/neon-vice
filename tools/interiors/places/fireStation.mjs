// A fire station: engine bay with two roller doors, watch room, kit room, and upstairs a dormitory and a mess. Stairs up, pole down.
import { Cell, glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import { railing } from '../shops.mjs'
export default () => {
  const c = new Cell('fireStation', { env: 'hall', ambient: [0.05, 0.05, 0.053], sheet: 1024, density: 8 })
  const U = 4, G = 3.7, B = 5.6, st = m('metal', 0x8a9298, { gloss: 0.5 }), red = m('metal', 0xc4242a, { gloss: 0.6 }), yl = m('white', 0xe8b030), sk = m('rubber', 0x3a3a40), con = m('concrete', 0xb8b8b4, { gloss: 0.4 }), br = m('brick', 0xe4d4c4), wt = m('tile', 0xf4f2ea), pl = m('plaster', 0xf2ecdc)
  c.level(0, -6, 0, 14, 20); c.level(U, -6, 0, 2, 20)
  const H = 7.4
  c.suite(G, [
    [-1.4, 0, 2, 11, { floor: m('checker', 0xf0e4dc), ceil: m('ceiltile'), wall: wt, skirt: sk }],
    [-6, 0, -1.6, 5.4, { floor: m('carpet', 0x5a6070), ceil: m('ceiltile'), wall: pl, skirt: sk }],
    [-6, 5.6, -1.6, 11, { floor: con, ceil: m('ceiltile'), wall: wt }],
    [2.2, 0, 14, 20, { h: B, floor: con, ceil: m('metal', 0x9aa2a8, { size: 2 }), wall: br, dado: red }],
  ], [[0, -0.05, 1.5, { h: 2.5, frame: null }], [2.1, 3.2, 1.3, { frame: red }], [2.1, 9.6, 1.6, { frame: red }], [-1.5, 1.7, 1.2, { frame: red }], [-1.5, 3.9, 1.6, { h: 1.1, y: 1.05, frame: red }], [-1.5, 7.4, 1.5, { frame: red }], [-0.5, 11.1, 1.2, { frame: null }], [5.2, -0.05, 4.4, { h: 4, frame: yl }], [10.8, -0.05, 4.4, { h: 4, frame: yl }]])
  // the tall room with the stairs, open to both storeys
  c.floor(-6, 11.2, 2, 20, con); c.wall(-6.05, 20, -6.05, 11.2, H, wt, wt, { side: 'A', t: 0.1 }); c.wall(2, 20.05, -6, 20.05, H, wt, wt, { side: 'A', t: 0.1 }); c.wall(2.05, 11.2, 2.05, 20, H, wt, wt, { side: 'A', t: 0.1, holes: [{ at: 1.6, w: 1.6, h: 2.4, frame: red }] }); c.floor(2, 12, 2.2, 13.6, st)
  c.wall(-6, 11.1, 2, 11.1, H, wt, wt, { t: 0.2, holes: [{ at: 5.5, w: 1.2, h: 2.4, frame: red }, { at: 7.1, w: 1.2, h: 2.4, y: U, frame: red }] })
  c.floor(0.5, 11, 1.7, 11.2, m('rubber', 0x5a5e64), U)
  F.entrance(c, { w: 1.5, h: 2.5, frame: 0xc4242a }); c.anchor('entry', 0, 1.6); c.anchor('door', 0, 0.55); c.picture(0.3, 3.2, 0, 0, 1.8, 0.45, 'sign7', { sub: 0, frame: 0x222222, e: 0.8 })
  // ---- engine bay
  for (const [i, x] of [5.2, 10.8].entries()) {
    c.box(x - 2.35, 4, 0.02, x + 2.35, 4.5, 0.5, st, { bot: true }); for (const s of [-1, 1]) c.box(x + s * 2.32 - 0.06, 0, 0.0, x + s * 2.32 + 0.06, 4, 0.12, yl)
    c.move({ kind: 'shutter', label: 'bay', at: [x - 1.6, 1.1, 0.7], slide: [0, 3.8, 0], sound: 'metal' }, () => { c.box(x - 2.2, 0, -0.1, x + 2.2, 4, -0.05, { Z: m('shutter', 0xd84a44), side: st }); c.col(x - 2.2, 0, -0.2, x + 2.2, 4, -0.02) }); c.col(x - 2.4, 0, -0.5, x + 2.4, 4, -0.25)
    for (const s of [-1.75, 1.75]) c.quad([x + s - 0.06, 0.003, 13.4], [0.12, 0, 0], [0, 0, -12.6], yl, { dens: 0.3 }); c.at(x, 13.6, Math.PI, () => c.quad([-0.8, 0.004, -0.4], [1.6, 0, 0], [0, 0, -0.4], yl)); c.picture(x, 4.95, 0, 0, 1, 0.9, i ? 'shield' : 'cross', { frame: 0x222222 })
  }
  c.anchor('garageBay', 5.2, 6.6, Math.PI); c.anchor('bay2', 10.8, 6.6, Math.PI)
  for (const x of [3.6, 8, 12.4]) for (const z of [3.2, 8.4, 13.6, 18]) { c.panel(x, z, B - 0.3, { w: 0.35, d: 2.1, power: 7.5, color: 0xf0f6ff }); c.bar([x, B - 0.3, z], [x, B, z], 0.012, st, 4) }
  // hoses on reels, tools, cylinders, a trolley, cones
  for (const [i, z] of [9.4, 11.2, 13].entries()) c.at(14, z, -Math.PI / 2, () => { c.box(-0.5, 0.6, 0, 0.5, 1.7, 0.3, red, { col: true }); c.at(0, 0.3, 0, () => { for (const r of [0.42, 0.33, 0.24]) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, b = a + Math.PI / 6; c.bar([Math.cos(a) * r, 1.15 + Math.sin(a) * r, 0.04], [Math.cos(b) * r, 1.15 + Math.sin(b) * r, 0.04], 0.04, m('fabric', i % 2 ? 0xd8c8a0 : 0xe8b030), 5) } }) })
  F.counter(c, 8.6, 19.5, 13.4, 19.5, { h: 0.95, d: 0.7, top: wood(0x8a6238), front: m('panel', 0x7a3030) }); c.picture(11, 2.1, 20, Math.PI, 4.6, 1.5, 'pegboard', { frame: 0x3a3a3a }); F.toolbox(c, 7.6, 19.5, Math.PI); F.tyres(c, 3.0, 18.9, 4); F.tyres(c, 4.0, 19.0, 3); c.item('pol_boxes_a', 13.25, 5.2, Math.PI / 2, { s: 0.85, tint: 0xd0c0a0 }); c.item('pol_box', 13.2, 16.5, 0.5); c.item('off_cooler', 2.6, 14.8, Math.PI / 2)
  for (let i = 0; i < 6; i++) c.lathe(6.6 - i * 0.3, 0, 19.6, [[0.11, 0], [0.12, 0.04], [0.12, 0.9], [0.05, 1.02], [0.05, 1.1]], m('metal', i % 2 ? 0xe8b030 : 0x3a6a9a, { gloss: 0.7 }), { seg: 8 }); c.col(4.9, 0, 19.4, 6.8, 1.1, 19.8)
  for (const [x, z] of [[8, 1], [8, 1.6], [13.4, 1.2]]) { c.lathe(x, 0, z, [[0.2, 0], [0.2, 0.03], [0.13, 0.03], [0.03, 0.5]], m('white', 0xff6a20), { seg: 8 }) } c.picture(2.2, 3.4, 6.4, Math.PI / 2, 2.6, 0.65, 'sign7', { sub: 0, frame: 0x222222, e: 0.7 }); c.picture(2.2, 1.9, 16.8, Math.PI / 2, 1.8, 1.2, 'notices')
  // ---- watch room: the desk with the calls, a map of the city, the bell
  F.door(c, -1.5, 1.7, -Math.PI / 2, { tint: 0xd84a44 }); F.desk(c, -2.4, 4.0, -Math.PI / 2, { use: 'office' }); F.desk(c, -4.2, 4.7, Math.PI, { pc: true, chair: 0x8a2a2a }); F.phone(c, -2.4, 0.82, 4.6, -Math.PI / 2); c.picture(-6, 1.9, 2.6, Math.PI / 2, 2.4, 1.5, 'notices', { frame: 0x333333 }); c.picture(-3.8, 2, 0, 0, 1.6, 1.1, 'notices'); F.files(c, -5.6, 0.5, 0, { n: 2 }); c.item('off_cabinet', -2.0, 5.0, Math.PI); c.item('off_clock', -5.94, 3.9, Math.PI / 2, { y: 2.3, col: false }); c.picture(-1.4, 2.95, 1.7, Math.PI / 2, 1.2, 0.3, 'sign7', { sub: 1, frame: 0x222222, e: 0.8 }); c.picture(-3.8, 2.7, 5.4, Math.PI, 0.6, 0.6, 'clock', { frame: null })
  c.lathe(-1.75, 2.9, 0.5, [[0.02, 0], [0.16, 0.02], [0.14, 0.1], [0, 0.14]], m('metal', 0xd0a040, { gloss: 0.9 }), { seg: 10 }); c.use('firebell', -2.2, 0.9, 0); c.npc('worker', -2.9, 4, Math.PI / 2, { does: 'desk', near: [-3.1, 4], look: 'firefighter' })
  // ---- kit room: coats and helmets on open lockers
  c.picture(-1.4, 2.95, 7.4, Math.PI / 2, 1.2, 0.3, 'sign7', { sub: 2, frame: 0x222222, e: 0.8 }); F.lockers(c, -5.75, 7.4, Math.PI / 2, { n: 4, tint: 0xf0a090 }); F.waiting(c, -3.6, 8.2, 0, { n: 3, col: 0x8a5a34 })
  for (let i = 0; i < 6; i++) { const x = -5.5 + i * 0.6; c.box(x - 0.28, 0, 10.5, x - 0.25, 2.1, 11, wood(0xa87848)); c.soft(x - 0.2, 0.75, 10.55, x + 0.24, 1.55, 10.85, m('fabric', 0x3a3630), { k: 3 }); c.box(x - 0.2, 0.98, 10.53, x + 0.24, 1.05, 10.56, glow(0xe8ff60, 0.25)); c.lathe(x + 0.02, 1.75, 10.75, [[0.2, 0], [0.13, 0.03], [0.12, 0.12], [0, 0.18]], m('white', i % 3 ? 0xe8c020 : 0xd8302a, { gloss: 0.6 }), { seg: 9 }); for (const q of [0, 0.16]) c.box(x - 0.1 + q, 0, 10.55, x + q, 0.32, 10.8, m('rubber', 0x26262a)) } c.box(-5.78, 1.7, 10.45, -1.9, 1.74, 11, wood(0xa87848), { bot: true }); c.col(-5.8, 0, 10.45, -1.9, 2.1, 11); c.use('wardrobe', -3.6, 9.9, 0)
  // ---- stairs, gallery and pole
  c.at(-5.1, 12.35, 0, () => c.flight(1.5, 6.05, U, { side: m('metal', 0xc4242a, { gloss: 0.4 }), tread: m('tread', 0x9a9a9e), riser: st }))
  for (const [a, b, d, e] of [[-6, 18.4, 2, 20], [-0.4, 11.2, 2, 18.4]]) { c.floor(a, b, d, e, m('rubber', 0x5a5e64), U); c.ceil(a, b, d, e, G, m('ceiltile')) } for (const [a, b, d, e] of [[-0.4, 11.2, -0.4, 18.4], [-4.2, 18.4, -0.4, 18.4]]) c.quad([a, G, b], [d - a, 0, e - b], [0, U - G, 0], yl, { two: true })
  railing(c, -0.4, 13.5, -0.4, 18.4, U); railing(c, -4.2, 18.4, -0.4, 18.4, U); railing(c, -0.4, 11.2, -0.4, 12.3, U)
  c.cyl(-1.05, 0, 12.9, 0.05, H, m('metal', 0xe8c860, { gloss: 0.9 }), { seg: 10 }); c.col(-1.1, 0, 12.85, -1.0, 1.9, 12.95); c.lathe(-1.05, 0, 12.9, [[0.75, 0], [0.75, 0.06], [0, 0.07]], m('vinyl', 0x2a4a7a), { seg: 18 }); c.use('pole', -0.1, 12.9, -Math.PI / 2, { y: U, foot: [-1.05, 0, 12.25], top: [-1.05, U, 12.9] })
  c.ceil(-6, 11.2, 2, 20, H, m('ceiltile')); for (const z of [13.4, 17]) c.panel(-3, z, H, { w: 1.2, d: 1.2, power: 11 }); c.panel(0.9, 15, G, { power: 5 }); c.panel(0.9, 15, H, { power: 6 }); c.window(-6, 15.4, Math.PI / 2, 2.4, 1.6, 4.9, { bars: 2, frame: 0xc4242a, power: 9 })
  for (const [x, z] of [[0.3, 2.6], [0.3, 7.6], [-3.8, 2.6], [-3.8, 8]]) c.panel(x, z, G, { power: 6 })
  // ---- upstairs: dormitory in front, mess behind it
  const K = H - U
  c.suite(K, [
    [-6, 0, 2, 5.6, { floor: m('planks', 0xa87848), ceil: m('plaster', 0xffffff), wall: m('panel', 0xc8dce0), skirt: sk }],
    [-6, 5.8, 2, 11, { floor: m('checker', 0xf4ece0), ceil: m('plaster', 0xffffff), wall: pl, walls: { n: null }, skirt: sk }],
  ], [[1.1, 5.7, 1.2, { frame: red }]], { y: U })
  c.at(0, 0, 0, () => {
    for (const x of [-4.55, -2.65, -0.7]) { F.bed(c, x, 1.15, 0, { w: 1.0, quilt: m('fabric', 0xb03038), head: 0x6a4426 }); F.lockers(c, x + 0.95, 0.3, 0, { n: 1 }) } F.bed(c, -5.0, 4.6, Math.PI, { w: 1.0, quilt: m('fabric', 0x3a5a8a), head: 0x6a4426 }); F.bed(c, -2.9, 4.6, Math.PI, { w: 1.0, quilt: m('fabric', 0x3a5a8a), head: 0x6a4426 })
    for (const x of [-3.85, 0.4]) c.window(x, 0, 0, 1.1, 1.3, 1.3, { bars: 1, frame: 0xffffff, power: 7 }); for (const x of [-4, 0]) c.panel(x, 2.9, K, { power: 4, group: 'b' })
    F.kitchen(c, -4.2, 6.15, 0, { w: 3.4, mat: m('panel', 0xd85a50) }); F.table(c, -1.6, 8.8, Math.PI / 2, { w: 1.1, d: 3.2 }); for (const x of [-2.75, -1.75, -0.65]) for (const s of [-1, 1]) F.steelChair(c, x, 8.8 + s * 0.85, s > 0 ? Math.PI : 0, { seat: 0xc4242a })
    c.item('hos_sofa_b', -5.5, 9.2, -Math.PI / 2, { s: 0.85 }); for (const q of [-0.45, 0.45]) c.at(-5.5, 9.2, Math.PI / 2, () => c.seat(q, 0.04, 0, 'bench', { exit: [q, 0.75] })); F.tv(c, -5.6, 0.9, 7.8, Math.PI / 2); F.cooler(c, 1.6, 6.9, -Math.PI / 2, { n: 1 }); c.picture(-3.6, 2.1, 11, Math.PI, 1.6, 0.9, 'flamingo', { frame: 0xffffff }); for (const x of [-3.8, -0.4]) c.panel(x, 8.4, K, { power: 6 })
    c.npc('patron', -1.6, 8.8, 0, { does: 'eat', seats: 3, look: 'firefighter' }); c.npc('worker', 0.6, 14, 0, { does: 'wander', look: 'firefighter' })
    for (const [x, z] of [[1.0, 10], [1, 16], [0.8, 4.4], [-3, 19.2]]) c.spot('walk', x, z)
  }, U)
  c.npc('worker', 8, 12, 0, { does: 'wander', look: 'firefighter' }); c.npc('worker', 11, 18.6, 0, { does: 'work', look: 'firefighter', route: [[11, 18.6], [9.4, 18.6], [12.8, 18.6]] }); for (const [x, z, y] of [[8, 5, 1.57], [8, 14, 0], [3, 15.5, 1.57], [13.2, 6, -1.57], [-3.6, 9.8, 0], [0, 6, 0]]) c.spot('walk', x, z, y)
  return c
}
