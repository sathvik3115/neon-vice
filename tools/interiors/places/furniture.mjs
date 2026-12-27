// A furniture showroom: living rooms, a bedroom and a dining set laid out to try, price tags and the sales desk.
import { Cell, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'
import * as G from '../packs/groups_food.mjs'
export const variants = 2
const tag = (c, x, y, z, col = 0xf8d850) => { c.cb(x, y, z, 0.16, 0.1, 0.02, m('white', col, { e: 0.15 })) }
export default (v = 0) => {
  const c = new Cell('furniture', { env: 'hall', ambient: [0.062, 0.058, 0.052], sheet: 1024, density: 8 })
  c.paints = [0xffffff, 0xf4dcc0, 0xd8e8e0, 0xe4e0f4]
  const H = 3.8, D = 11.5, W = 6, s = v ? -1 : 1, dk = wood(0x5a3420)
  G.shell(c, { x0: -W, x1: W, d: D, h: H, floor: c.pm('srf_concrete', 0xf0ece0, { size: 2.6 }), wall: m('plaster', 0xe8dcc0, { paint: true }), skirt: dk, windows: [[-3.4, 3.6], [3.4, 3.6]], wh: 2.2, wy: 0.55, door: 2 })
  // living room one
  F.rug(c, -3.2 * s, 3.4, 0, 3.6, 3.0, 'rug')
  c.item('hos_sofa', -3.2 * s, 4.6, 0, { s: 0.95 }); for (const dx of [-0.6, 0.6]) c.seat(-3.2 * s + dx, 4.55, Math.PI, 'bench', { exit: [-3.2 * s + dx, 3.9] })
  c.item('hos_armchair', -5.0 * s, 3.0, s * Math.PI / 2 + Math.PI); c.seat(-5.0 * s, 3.0, s * Math.PI / 2, 'chair', { exit: [-4.2 * s, 3.0] }); c.item('hos_coffee', -3.2 * s, 3.2, 0)
  c.floorLamp(-5.4 * s, 4.8, { power: 3.2 }); tag(c, -3.2 * s, 0.85, 4.95); tag(c, -5.0 * s, 0.85, 2.5, 0xf08060)
  // living room two, teal
  F.rug(c, 3.2 * s, 3.6, 0, 3.4, 2.8, 'carpetdeco', 0x70b8b0); F.sofa(c, 3.2 * s, 4.9, Math.PI, { col: 0x2f8f8a, n: 3 }); F.armchair(c, 5.1 * s, 3.2, -s * Math.PI / 2, { col: 0xd86a4a }); F.coffeeTable(c, 3.2 * s, 3.5, 0); c.tableLamp(3.2 * s + 0.3, 0.4, 3.5, { power: 2 }); tag(c, 3.2 * s + 1.2, 0.95, 4.65)
  // the bedroom
  F.bed(c, -4.0 * s, 8.4, s * Math.PI / 2, { w: 1.7, lie: false }); c.item('f_shoes', -4.0 * s, D - 0.25, Math.PI, { s: 0.9 }); F.drawers(c, -5.6 * s, 9.9, s * Math.PI / 2, { w: 0.6, d: 0.45, h: 0.6, n: 2, move: 1 }); c.tableLamp(-5.6 * s, 0.6, 9.9, { power: 2.4 }); F.drawers(c, -5.6 * s, 6.9, s * Math.PI / 2, { w: 0.6, d: 0.45, h: 0.6, n: 2, move: 1 }); c.tableLamp(-5.6 * s, 0.6, 6.9, { power: 2.4, base: 0xe0708a }); tag(c, -2.85 * s, 0.62, 8.4)
  F.cupboard(c, -1.6 * s, D - 0.36, Math.PI, { w: 1.4, h: 2.1, inside: 'clothes' })
  // the dining set
  F.table(c, 3.4 * s, 8.0, 0, { w: 1.9, d: 1.0, h: 0.77, top: wood(0x7a4a28) }); for (const dx of [-0.55, 0.55]) { F.chair(c, 3.4 * s + dx, 7.3, 0, { seat: 0x8a2a3a }); F.chair(c, 3.4 * s + dx, 8.7, Math.PI, { seat: 0x8a2a3a }) }
  c.lathe(3.4 * s, 0.77, 8.0, [[0.07, 0], [0.16, 0.05], [0.17, 0.1]], m('tile', 0x3a8a9a, { fit: true, gloss: 0.8 }), { two: true, seg: 10 }); c.pendant(3.4 * s, 8.0, H, 1.7, { shade: 0xd8a040, power: 4.4 }); tag(c, 4.5 * s, 0.82, 8.0)
  F.shelf(c, (W - 0.2) * s, 7.0, -s * Math.PI / 2, { w: 1.2, h: 2.0, tile: 'books', mat: wood(0xc89a62) }); F.cupboard(c, (W - 0.34) * s, 8.4, -s * Math.PI / 2, { w: 1.2, h: 2.0, mat: wood(0xa06a3a), inside: 'cans' }); F.drawers(c, (W - 0.3) * s, 9.75, -s * Math.PI / 2, { w: 1.1, d: 0.5, h: 0.95, n: 3, mat: wood(0x7a4a28), move: 1 }); c.tableLamp((W - 0.3) * s, 0.95, 9.75, { power: 2.2 }); F.plant(c, (W - 0.5) * s, 0.8, { h: 1.7, pot: 0xc87850 })
  F.shelf(c, 1.4 * s, D - 0.2, Math.PI, { w: 1.8, h: 2.3, tile: 'books', mat: dk }); F.sofa(c, 3.9 * s, D - 0.65, Math.PI, { col: 0xc8a040, n: 2, cush: 0x3a5a8a }); tag(c, 3.9 * s + 0.9, 0.95, D - 0.7)
  // the sales desk in the middle
  F.desk(c, 0.4 * s, 7.4, Math.PI, { w: 1.6, mat: wood(0x8a5a34), chair: null }); c.anchor('counter', 0.4 * s, 6.2, 0); c.anchor('till', 1.0 * s, 6.2, 0); c.use('shop', 0.4 * s, 6.35, 0, { shop: 'furniture' })
  c.npc('clerk', 0.4 * s, 8.2, Math.PI, { does: 'serve', look: 'office', route: [[0.4 * s, 8.2], [1.6 * s, 6.6], [0.4 * s, 8.2], [-1.4 * s, 5.6]] })
  for (const x of [-1.9, 1.9]) F.column(c, x * s, 6.0, H, { r: 0.18 })
  G.board(c, 'food_furniture', 0, 3.05, D, Math.PI, 2.8, 'sign', { e: 0.6 }); G.board(c, 'food_furniture', -W * s, 2.6, 5.6, s * Math.PI / 2, 3.0, 'board'); G.board(c, 'food_furniture', W * s, 2.9, 4.0, -s * Math.PI / 2, 3.4, 'strip')
  c.picture(-W * s, 1.9, 8.4, s * Math.PI / 2, 1.3, 0.9, 'sunset'); c.picture(3.4 * s, 2.3, D, Math.PI, 1.2, 0.85, 'deco'); c.picture(-3.9 * s, 2.3, D, Math.PI, 0.7, 1.0, 'flamingo')
  G.lights(c, [-3.6, 0, 3.6], [2.2, 5.6, 9.2], H, { power: 4.6, color: 0xfff0dc })
  c.npc('patron', 0, 0, 0, { does: 'browse', n: 3 }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 1 })
  for (const [x, z, y] of [[-3.2, 2.2, 0], [3.2, 2.2, 0], [-2.2, 8.4, -1.57], [3.4, 6.4, 0], [-0.4, 4.0, 0], [4.4, 9.6, 1.57]]) c.spot('browse', x * s, z, y * s)
  return c
}
