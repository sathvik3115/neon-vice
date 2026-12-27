// The small arcade: two floors, eight fronts, one flight of stairs at the back and a little fountain in the middle.
import { Cell, m } from '../kit.mjs'
import { F } from '../furniture.mjs'
import { bench, fountain, railing, snack, unit } from '../shops.mjs'
import { P as S, cafeTable } from '../packs/shops_upg.mjs'
export default () => {
  const c = new Cell('mallSmall', { env: 'hall', ambient: [0.075, 0.072, 0.078], sheet: 1024, density: 9 })
  const U = 4.6, G = 4.3, T = 8.9, L = 20, W = 10.6, C = 5
  c.level(0, -W, 0, W, L); c.level(U, -W, 0, W, L)
  const flo = m('checker', 0xf8ece0, { gloss: 0.7 }), pl = m('plaster', 0xe8f4f0), wh = m('plaster', 0xffffff), sk = m('white', 0xf6f2ea, { gloss: 0.4 }), band = m('tile', 0xf0a060, { gloss: 0.6 })
  c.floor(-C, 0, C, L, flo); for (const s of [-1, 1]) c.quad([s * 4.6 - 0.2, 0.003, L], [0.4, 0, 0], [0, 0, -L], band)
  c.wall(-C, -0.1, C, -0.1, T, pl, pl, { side: 'A', skirt: sk, holes: [{ at: C, w: 2.4, h: 2.7, frame: null }] }); F.entrance(c, { w: 2.4, h: 2.7 }); c.anchor('entry', 0, 1.8)
  c.wall(C, L + 0.1, -C, L + 0.1, T, pl, pl, { side: 'A', skirt: sk }); c.picture(-0.8, 7.0, L, Math.PI, 5, 2.4, 'memphis', { frame: 0xffffff, e: 0.25 })
  for (const s of [-1, 1]) { c.window(s * 3.1, 0, 0, 2.8, 2.4, 0.6, { bars: 2, frame: 0xffffff, power: 7 }); c.wall(...(s < 0 ? [-C - 0.1, L, -C - 0.1, 16] : [C + 0.1, 16, C + 0.1, L]), T, pl, pl, { side: 'A', skirt: sk }) } c.window(0, 0, 0, 6.4, 2.6, 5.5, { bars: 4, frame: 0xffffff, power: 9 }); c.picture(0, 3.2, 0, 0, 2, 0.5, 'sign2', { sub: 1, frame: 0x222222, e: 1.4 })
  for (const [a, b, d, e] of [[-C, 0, -2.2, 16.7], [2.2, 0, C, 16.7], [-2.2, 0, 2.2, 4], [-2.2, 13, 2.2, 16.7], [3.4, 16.7, C, L]]) { c.floor(a, b, d, e, flo, U); c.ceil(a, b, d, e, G, wh) }
  const lip = m('white', 0x58c8c0, { gloss: 0.4 }), edge = (x0, z0, x1, z1, bar = true) => { c.quad([x0, G, z0], [x1 - x0, 0, z1 - z0], [0, U - G, 0], lip, { two: true, dens: 0.6 }); c.neon([[x0, G + 0.02, z0], [x1, G + 0.02, z1]], 0xffb060, { power: 0.45, r: 0.022 }); if (bar) railing(c, x0, z0, x1, z1, U) }
  edge(-2.2, 4, -2.2, 13); edge(2.2, 4, 2.2, 13); edge(-2.2, 4, 2.2, 4); edge(-2.2, 13, 2.2, 13); edge(-C, 16.7, 3.4, 16.7)
  c.at(-3.8, 18.2, Math.PI / 2, () => c.flight(2, 7.2, U, { side: m('tile', 0xf4e8dc), tread: m('terrazzo', 0xb8e0d8, { gloss: 0.5 }), riser: m('tile', 0xffffff) })); railing(c, 3.4, 19.4, 3.4, L, U)
  c.ceil(-C, 0, C, L, T, wh); for (let i = 0; i < 4; i++) { const z = 1.6 + i * 4.5; c.quad([-2, T - 0.02, z], [4, 0, 0], [0, 0, 3.4], m('white', 0xcfeaff, { e: 1.6, eg: 'day', gloss: 0 }), { dens: 0.2 }); c.box(-2.1, T - 0.16, z - 0.1, 2.1, T, z + 3.5, { side: sk, bot: null, top: null }); c.light(0, T - 0.25, z + 1.7, { size: [3.8, 3], color: 0xffffff, power: 11, group: 'day', range: 14 }); for (const s of [-1, 1]) c.panel(s * 3.5, z + 1.7, T, { w: 0.4, d: 1.8, power: 6, color: 0xffeedc }) }
  for (const s of [-1, 1]) for (const z of [2, 6.5, 11, 15.2]) c.panel(s * 3.6, z, G, { w: 0.6, d: 1.4, power: 4.6, color: 0xffeedc }); c.panel(0, 14.8, G, { w: 1.4, d: 0.6, power: 4 }); c.sconce(-4.9, 2.2, 18.4, Math.PI / 2, { power: 4 })
  for (const s of [-1, 1]) for (const z of [4, 13]) F.column(c, s * 2.5, z, G, { r: 0.22, mat: m('plaster', 0xffd0a0), cap: wh })
  const D = W - C - 0.2, left = (z, y, o, fn) => c.at(-C - 0.1, z, -Math.PI / 2, () => unit(c, { w: 7.8, d: D, h: y ? T - U : G, ...o }, fn), y), right = (z, y, o, fn) => c.at(C + 0.1, z, Math.PI / 2, () => unit(c, { w: 7.8, d: D, h: y ? T - U : G, ...o }, fn), y)
  left(4, 0, { sign: ['sign5', 1], band: 0xff8a70, wall: m('plaster', 0xfff0d8), floor: m('checker', 0xffe8d8) }, S.gifts); left(12, 0, { sign: ['sign5', 0], band: 0x2a2c48, wall: m('plaster', 0x6a6090), floor: m('carpet', 0x4a4a6a), neon: 0xff5ab0 }, S.gadgets)
  right(4, 0, { sign: ['sign6', 0], band: 0xffc0d4, wall: m('plaster', 0xf8d6e0) }, S.clothes); right(12, 0, { sign: ['sign6', 1], band: 0x3a6a5a, wall: m('panel', 0xc8a070), floor: m('planks', 0xb08050), neon: null }, S.kiosk)
  left(4, U, { sign: ['sign6', 3], band: 0x38a8bc, open: 0 }, S.shut('flamingo')); right(4, U, { sign: ['sign5', 3], band: 0x4a3080, wall: m('stripes', 0xe8dcf4), floor: m('carpet', 0x8a70b0), neon: 0xff8ac8 }, S.shoes); right(12, U, { sign: ['sign6', 2], band: 0x2a2834, open: 0, neon: 0xf0d080 }, S.shut('deco'))
  left(12, U, { sign: ['sign5', 2], band: 0xf0b840, wall: m('stripes', 0xffd8b0), floor: m('checker', 0xfff0e0) }, (c, w, d) => { c.at(-1.2, d - 2.7, 0, () => snack(c, { w: 3.8, shop: 'food', sign: ['sign4', 3], col: 0xd87848 })); for (const x of [2.4, -0.2]) cafeTable(c, x, x > 1 ? 3.6 : 1.1, 0) })
  c.item('shp_claw', 4.55, 17.6, -Math.PI / 2); c.item('shp_toyride', 4.2, 1.2, -0.3); fountain(c, 0, 8.6, 1.25); for (const s of [-1, 1]) { bench(c, s * 3.4, 8.0, -s * Math.PI / 2, 0xff9a60); F.plant(c, s * 2.4, 5.4, { h: 1.9, pot: 0xffffff }); F.plant(c, s * 2.4, 11.8, { h: 1.9, pot: 0x58c8c0 }) } F.atm(c, 0.6, 16.4 + 3.35, Math.PI)
  c.at(0, 0, 0, () => { bench(c, 0, 14.6, 0, 0xff9a60); F.plant(c, -1.7, 1.0, { h: 1.8, pot: 0xffffff }); F.plant(c, 1.7, 1.0, { h: 1.8, pot: 0xffffff }) }, U)
  c.npc('guard', 1.6, 2.4, 0, { does: 'wander', look: 'security' }); c.npc('patron', 0, 4, 0, { does: 'wander', n: 4 }); c.npc('patron', 0, 4, 0, { does: 'browse', n: 4 }); c.npc('patron', 0, 4, 0, { does: 'sit', n: 2 }); c.npc('patron', -8, 12, 0, { does: 'eat', seats: 3, y: U })
  for (const [x, z] of [[0, 2.6], [-3.4, 3.6], [3.4, 12], [0, 14.6]]) c.spot('walk', x, z); for (const [x, z, y] of [[0, 2.8, 0], [-3.4, 8, 1.57], [3.4, 8, -1.57], [2.6, 15, 0]]) c.spot('walk', x, z, y, { y: U })
  return c
}
