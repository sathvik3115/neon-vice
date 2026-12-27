// The large mall: two floors of shops around an atrium with a glass roof, two escalators, stairs, a fountain and a food court.
import { Cell, glow, m } from '../kit.mjs'
import { F } from '../furniture.mjs'
import { bench, fountain, railing, snack, unit } from '../shops.mjs'
import { P as S, cafeTable } from '../packs/shops_upg.mjs'
export default () => {
  const c = new Cell('mall', { env: 'hall', ambient: [0.075, 0.072, 0.078], sheet: 1024, density: 7 })
  const U = 5, G = 4.7, T = 9.7, L = 30, W = 16, C = 8
  c.level(0, -W, 0, W, L); c.level(U, -W, 0, W, L)
  const ter = m('terrazzo', 0xf4e4dc, { gloss: 0.7 }), pink = m('tile', 0xf0a8b8, { gloss: 0.6 }), teal = m('tile', 0x6cc4bc, { gloss: 0.6 }), pl = m('plaster', 0xfaf0e8), wh = m('plaster', 0xffffff), sk = m('white', 0xf6f2ea, { gloss: 0.4 }), st = m('metal', 0xd8dce0, { gloss: 0.7 })
  // ground floor of the hall, with bands of coloured tile
  c.floor(-C, 0, C, L, ter); for (const [z, k] of [[0.3, teal], [5, pink], [20, pink], [29.2, teal]]) c.quad([-C, 0.003, z + 0.5], [2 * C, 0, 0], [0, 0, -0.5], k); for (const s of [-1, 1]) c.quad([s * 4 - 0.25, 0.004, L], [0.5, 0, 0], [0, 0, -L], teal)
  // end walls: the way in, and a big picture at the back
  c.wall(-C, -0.1, C, -0.1, T, pl, pl, { side: 'A', skirt: sk, holes: [{ at: C, w: 3, h: 2.8, frame: null }] }); F.entrance(c, { w: 3, h: 2.8 }); c.anchor('entry', 0, 1.8)
  c.wall(C, L + 0.1, -C, L + 0.1, T, pl, pl, { side: 'A', skirt: sk }); c.picture(0, 7.6, L, Math.PI, 8, 3, 'sunset', { frame: 0xffffff, e: 0.3 }); for (const s of [-1, 1]) c.picture(s * 5.2, 2.2, L, Math.PI, 1.8, 2.2, s < 0 ? 'flamingo' : 'deco', { frame: 0xffffff })
  for (const s of [-1, 1]) c.window(s * 4.7, 0, 0, 4.4, 2.6, 0.6, { bars: 3, frame: 0xffffff, power: 7 }); c.window(0, 0, 0, 9, 3, 5.9, { bars: 5, frame: 0xffffff, power: 9 }); c.picture(0, 3.5, 0, 0, 2.4, 0.6, 'sign2', { sub: 1, frame: 0x222222, e: 1.4 })
  // upper floor: galleries, two landings; open over the escalators and the fountain
  const up = [[-C, 0, -4, L], [4, 0, C, L], [-4, 0, 4, 5], [-4, 16.4, 4, 19.4], [-4, 26, 4, 26.6], [2.6, 26.6, 4, L], [-4, 29, 2.6, L]]
  for (const [a, b, d, e] of up) { c.floor(a, b, d, e, ter, U); c.ceil(a, b, d, e, G, wh) }
  const lip = m('white', 0xff9ec0, { gloss: 0.4 }), edge = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), q = [x1 - x0, 0, z1 - z0]; c.quad([x0, G, z0], q, [0, U - G, 0], lip, { two: true, dens: 0.6 }); if (l > 2) c.neon([[x0, G + 0.02, z0], [x1, G + 0.02, z1]], 0x58e8e0, { power: 0.45, r: 0.022 }) }
  for (const s of [-4, 4]) { edge(s, 5, s, 16.4); edge(s, 19.4, s, 26); railing(c, s, 5, s, 16.4, U); railing(c, s, 19.4, s, 26, U) } edge(-4, 5, 4, 5); railing(c, -4, 5, 4, 5, U); edge(-4, 16.4, 4, 16.4); edge(-4, 19.4, 4, 19.4); railing(c, -4, 19.4, 4, 19.4, U); edge(-4, 26, 4, 26); railing(c, -4, 26, 4, 26, U)
  railing(c, -4, 16.4, -2.15, 16.4, U); railing(c, 2.15, 16.4, 4, 16.4, U); railing(c, -0.33, 16.4, 0.33, 16.4, U)
  // escalators side by side, one up and one down
  const by = m('metal', 0xf4eee6, { gloss: 0.6 }); for (const [s, b] of [[1, 1], [-1, -1]]) c.at(s * 1.2, 7.8, 0, () => c.flight(1.3, 8.6, U, { belt: b, steps: 25, tread: m('tread', 0x707078, { gloss: 0.5 }), riser: m('metal', 0x56565e), side: by, rail: st })); c.picture(0, 4.1, 4.98, Math.PI, 2.2, 0.55, 'sign7', { sub: 3, frame: 0x222222, e: 1.2 }); c.box(-0.02, 4.4, 5, 0.02, G, 5.04, st)
  // stairs along the back wall
  c.at(-5.9, 27.8, Math.PI / 2, () => c.flight(2.2, 8.5, U, { steps: 29, side: m('tile', 0xf4e8dc), tread: m('terrazzo', 0xe8b8b8, { gloss: 0.5 }), riser: m('tile', 0xffffff) }))
  c.wall(-C - 0.1, L, -C - 0.1, 26, G, pl, pl, { side: 'A', skirt: sk })
  // roof: white, with a long skylight over the atrium
  c.ceil(-C, 0, C, L, T, wh); for (let i = 0; i < 6; i++) { const z = 2.4 + i * 4.4; c.box(-3.6, T - 0.16, z, 3.6, T, z + 3.6, { side: sk, bot: null, top: null }); c.quad([-3.5, T - 0.02, z + 0.1], [7, 0, 0], [0, 0, 3.4], m('white', 0xcfeaff, { e: 1.6, eg: 'day', gloss: 0 }), { dens: 0.2 }); c.light(0, T - 0.25, z + 1.8, { size: [6.6, 3], color: 0xffffff, power: 17, group: 'day', range: 16 }); for (const s of [-1, 1]) c.light(s * 3.9, T - 0.3, z + 1.8, { size: [0.3, 3.2], color: 0xffe6d0, power: 7, range: 13 }); for (const s of [-1, 1]) c.quad([s * 3.9 - 0.12, T - 0.02, z + 0.2], [0.24, 0, 0], [0, 0, 3.2], glow(0xffe6d0, 2.4), { dens: 0.2 }) }
  for (const s of [-1, 1]) for (const z of [2.6, 7.4, 12.2, 17, 21.8, 27]) if (!(s < 0 && z > 26)) c.panel(s * 6, z, G, { w: 1.2, d: 1.2, power: 5.5, color: 0xfff2e4 }); for (const x of [-2, 2]) { c.panel(x, 2.6, G, { w: 1.2, d: 1.2, power: 5 }); c.panel(x, 17.9, G, { w: 1.2, d: 0.6, power: 4 }) }
  for (const s of [-1, 1]) for (const z of [5, 16.4, 26]) F.column(c, s * 4.35, z, G, { r: 0.3, mat: m('plaster', 0xffb8cc), cap: wh })

  // ---- shops. left side looks to +x, right side to -x ----
  const left = (z, y, o, fn) => c.at(-C - 0.1, z, -Math.PI / 2, () => unit(c, { w: 9.8, d: W - C - 0.2, h: y ? T - U : G, ...o }, fn), y), right = (z, y, o, fn) => c.at(C + 0.1, z, Math.PI / 2, () => unit(c, { w: 9.8, d: W - C - 0.2, h: y ? T - U : G, ...o }, fn), y)
  left(5, 0, { sign: ['sign6', 0], band: 0xffc0d4, wall: m('plaster', 0xf8d6e0) }, S.clothes); left(15, 0, { sign: ['sign5', 0], band: 0x2a2c48, wall: m('plaster', 0x6a6090), floor: m('carpet', 0x4a4a6a), neon: 0xff5ab0 }, S.gadgets); left(23, 0, { w: 5.8, sign: ['sign6', 1], band: 0x3a6a5a, open: 3.8, wall: m('panel', 0xc8a070), floor: m('planks', 0xb08050), neon: null }, S.kiosk)
  right(5, 0, { sign: ['sign5', 1], band: 0xff8a70, wall: m('plaster', 0xfff0d8), floor: m('checker', 0xffe8d8) }, S.gifts); right(15, 0, { sign: ['sign5', 3], band: 0x4a3080, wall: m('stripes', 0xe8dcf4), floor: m('carpet', 0x8a70b0), neon: 0xff8ac8 }, S.shoes); right(25, 0, { sign: ['sign6', 2], band: 0x2a2834, open: 0, neon: 0xf0d080 }, S.shut('deco'))
  left(5, U, { sign: ['sign6', 3], band: 0x38a8bc, open: 0 }, S.shut('memphis')); right(5, U, { sign: ['sign4', 2], band: 0xff4a88, wall: m('plaster', 0xffe0ea), floor: m('tile', 0xffffff), neon: 0xffe060 }, S.clothes); right(15, U, { sign: ['sign5', 0], band: 0x2a2c48, open: 0, neon: 0x58e8e0 }, S.shut('sunset')); right(25, U, { sign: ['sign5', 1], band: 0xff8a70, wall: m('plaster', 0xd8f0ec), floor: m('checker', 0xe0f4f0) }, S.gifts)
  // food court: one open side of the upper floor
  const f0 = 10.2, x0 = -W, x1 = -C; c.at(0, 0, 0, () => {
    c.floor(x0, f0, x1, L, m('checker', 0xfff0e0, { gloss: 0.6 })); c.ceil(x0, f0, x1, L, T - U, wh)
    const w = m('stripes', 0xffd8b0); c.wall(x0 - 0.1, L, x0 - 0.1, f0, T - U, w, w, { side: 'A', skirt: sk }); c.wall(x0, f0 - 0.1, x1, f0 - 0.1, T - U, w, w, { side: 'A', skirt: sk }); c.box(x1 - 0.22, 0, f0 - 0.22, x1 + 0.02, T - U, f0 + 0.02, st); c.wall(x1, L + 0.1, x0, L + 0.1, T - U, w, w, { side: 'A', skirt: sk })
    for (const z of [13, 17.5, 22, 26.5]) for (const x of [-14, -10]) c.panel(x, z, T - U, { w: 1.2, d: 1.2, power: 6, color: 0xfff0dc })
    for (const [z, o] of [[15, { shop: 'food', sign: ['sign5', 2], col: 0xf0b840 }], [21.2, { shop: 'drink', sign: ['sign4', 3], col: 0x8a5a3a, look: 'barman' }]]) c.at(-13.3, z, -Math.PI / 2, () => snack(c, o))
    c.neonSign(-12, 3.7, L, Math.PI, 3, 'neon2', 1, 0xff6aa8, { power: 6 })
    for (const [x, z] of [[-10.4, 12.2], [-10.4, 16.2], [-10.4, 20], [-10.4, 23.8], [-13.6, 26.4], [-10.2, 27.2]]) cafeTable(c, x, z, Math.PI / 2)
    c.item('shp_planter', -15.6, 29.4, 0); F.vending(c, -15.55, 25, Math.PI / 2); c.item('shp_toyride', -15.0, 19.0, Math.PI / 2); c.item('u_l_claw', -15.4, 17.2, Math.PI / 2)
    c.npc('patron', -10, 14, 0, { does: 'eat', seats: 7 })
  }, U)

  // ---- in the hall ----
  fountain(c, 0, 22.6); for (const s of [-1, 1]) { bench(c, s * 3.0, 22.6, s * Math.PI / 2, 0xff8ab4); bench(c, s * 5.9, 8.2, -s * Math.PI / 2); bench(c, s * 5.9, 12.4, -s * Math.PI / 2); F.plant(c, s * 5.6, 10.3, { h: 2.2, pot: 0xffffff }); F.plant(c, s * 3.2, 1.0, { h: 2.4, pot: 0xff9ec0 }); F.plant(c, s * 3.3, 20.3, { h: 2.0, pot: 0x6cc4bc }); F.plant(c, s * 3.3, 24.9, { h: 2.0, pot: 0x6cc4bc }) }
  F.atm(c, 7.65, 10.0, -Math.PI / 2); F.vending(c, 7.55, 20.0, -Math.PI / 2); c.item('shp_toyride', -7.0, 19.6, Math.PI / 2); c.item('u_l_claw', 7.45, 1.4, -Math.PI / 2); c.item('u_l_claw_b', -7.45, 1.4, Math.PI / 2); for (const s of [-1, 1]) c.item('shp_planter', s * 2.35, 22.6, Math.PI / 2, { s: 0.9 }); c.at(0, 0, 0, () => { bench(c, 6.4, 20.0, -Math.PI / 2, 0xff8ab4); bench(c, 0, 17.9, 0); F.plant(c, 7.3, 10.0, { h: 1.9, pot: 0xffffff }); F.plant(c, 7.3, 20.0, { h: 1.9, pot: 0xffffff }); F.plant(c, -3.4, 0.7, { h: 1.9, pot: 0xffffff }) }, U)
  // people
  c.npc('guard', 2.6, 2.4, 0, { does: 'wander', look: 'security' }); c.npc('guard', -5.6, 18, 0, { does: 'wander', look: 'security' }); c.npc('patron', 0, 6, 0, { does: 'wander', n: 7 }); c.npc('patron', 0, 6, 0, { does: 'browse', n: 6 }); c.npc('patron', 3, 22, 0, { does: 'sit', n: 3 })
  for (const [x, z] of [[0, 3.4], [-5.8, 4], [5.8, 4], [-5.8, 15], [5.8, 15], [0, 19.6], [5.6, 23], [-5.6, 23], [2.6, 25.6]]) c.spot('walk', x, z); for (const [x, z, y] of [[0, 2.6, 0], [-5, 7.4, 1.57], [5, 7.4, -1.57], [5, 13, -1.57], [-5, 14, 1.57], [2.6, 17.9, 0], [5.6, 24, -1.57]]) c.spot('walk', x, z, y, { y: U })
  return c
}
