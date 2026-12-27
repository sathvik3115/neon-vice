// A quiet chapel: rows of pews, a red runner to the table with its candles, coloured glass with a sun, a lectern.
// No emblem of any one faith or service.
import { Cell, glow } from '../kit.mjs'
import { board, poster, lights, seat, m, F, wood } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('church', { env: 'hall', ambient: [0.065, 0.058, 0.055], sheet: 1024, density: 8, paints: [0xffffff, 0xf0e8d8, 0xe0e8f0] })
  const H = 6.2, st = m('plaster', 0xece4d4, { paint: true }), dk = wood(0x4a2c1c), pew = wood(0x6a4426), br = m('metal', 0xd8b050, { gloss: 0.9 })
  c.level(0, -5.6, 0, 5.6, 16)
  c.room(-5.6, 0, 5.6, 16, H, { floor: m('tile', 0xc8b898, { size: 1.4 }), ceil: wood(0x8a6040), wall: st, skirt: dk, holes: { s: [{ at: 5.6, w: 2.0, h: 2.8, frame: null }] } })
  F.entrance(c, { w: 2.0, h: 2.8, mat: wood(0x4a2c1c) }); c.anchor('entry', 0, 1.6)
  // roof beams
  for (const z of [3, 6.5, 10, 13.5]) { c.box(-5.6, H - 0.55, z - 0.12, 5.6, H - 0.3, z + 0.12, dk, { bot: true }); for (const s of [-1, 1]) c.bar([s * 5.55, H - 1.8, z], [s * 3.6, H - 0.4, z], 0.07, dk, 6) }
  // runner and pews
  c.box(-0.75, 0.003, 1.8, 0.75, 0.01, 13.2, m('carpet', 0x9a2030))
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const z = 3.4 + i * 1.35, x = s * 2.75
    c.box(x - 1.65, 0.42, z - 0.2, x + 1.65, 0.48, z + 0.22, pew, { bot: true }); c.box(x - 1.65, 0.48, z - 0.28, x + 1.65, 1.02, z - 0.2, pew)
    for (const e of [-1.66, 1.6]) c.box(x + e, 0, z - 0.3, x + e + 0.06, 1.06, z + 0.26, dk)
    c.box(x - 1.6, 0.12, z - 0.02, x + 1.6, 0.18, z + 0.04, pew, { bot: true }); c.col(x - 1.66, 0, z - 0.3, x + 1.66, 0.6, z + 0.24)
    for (const q of [-1.0, 0, 1.0]) c.seat(x + q, z + 0.02, 0, 'bench', { exit: [x + q, z + 0.62] })
  }
  // the raised end with the table, cloth and candles
  c.box(-3.2, 0, 13.4, 3.2, 0.18, 16, m('marble', 0xd8d0c4), { col: true }); c.box(-1.3, 0.18, 14.4, 1.3, 1.1, 15.2, dk, { col: true }); c.box(-1.42, 1.1, 14.34, 1.42, 1.14, 15.26, m('fabric', 0xf4f0e6), { bot: true }); c.box(-0.45, 0.6, 14.33, 0.45, 1.14, 14.35, m('fabric', 0x8a2a3a))
  for (const x of [-1.0, -0.6, 0.6, 1.0]) { c.lathe(x, 1.14, 14.8, [[0.08, 0], [0.02, 0.05], [0.015, 0.3], [0.05, 0.33]], br, { seg: 8 }); c.cyl(x, 1.47, 14.8, 0.018, 0.16, m('white', 0xf8f0dc)); c.lathe(x, 1.63, 14.8, [[0.004, 0], [0.018, 0.02], [0.003, 0.06]], glow(0xffb040, 5), { seg: 6, dens: 0.3 }) } c.light(0, 1.8, 14.5, { size: [2.0, 0.3], color: 0xffb060, power: 3, dir: null, range: 6 })
  c.lathe(0, 1.14, 14.8, [[0.12, 0], [0.06, 0.08], [0.16, 0.2], [0.02, 0.3]], br, { seg: 12 })
  // coloured glass
  c.box(-1.75, 1.9, 15.95, 1.75, 5.5, 15.99, dk); c.quad([1.65, 2.0, 15.93], [-3.3, 0, 0], [0, 3.4, 0], c.pm('town_glass', 0xffffff, { fit: true, e: 1.1, eg: 'day' }), { dens: 0.5 }); c.light(0, 3.8, 15.5, { size: [3, 3], color: 0xffd8a0, power: 9, group: 'day', dir: [0, -0.4, -0.9], range: 14 })
  for (const s of [-1, 1]) for (const z of [4.5, 9]) { c.box(s * 5.55 - 0.05, 1.6, z - 0.7, s * 5.55 + 0.05, 4.4, z + 0.7, dk); c.quad(s > 0 ? [5.49, 1.7, z - 0.6] : [-5.49, 1.7, z + 0.6], s > 0 ? [0, 0, 1.2] : [0, 0, -1.2], [0, 2.6, 0], c.pm('town_glass', 0xffffff, { fit: [0, 0, 0.4, 1], e: 0.9, eg: 'day' }), { dens: 0.4 }); c.light(s * 5.1, 3.2, z, { size: [1.2, 2.2], color: 0xffe0b0, power: 3, group: 'day', dir: [-s, -0.3, 0], range: 10 }) }
  // lectern and candle stand
  c.at(-2.2, 13.9, 0.4, () => { c.cb(0, 0.18, 0, 0.45, 1.0, 0.35, dk, { col: true }); c.box(-0.3, 1.18, -0.24, 0.3, 1.24, 0.2, pew, { bot: true }) })
  c.box(3.9, 0, 1.0, 4.9, 0.9, 1.5, dk, { col: true }); for (let i = 0; i < 18; i++) { const x = 4.0 + (i % 6) * 0.16, z = 1.1 + Math.floor(i / 6) * 0.16; c.cyl(x, 0.9, z, 0.022, 0.05 + (i % 3) * 0.02, m('white', 0xf4ecd8)); if (i % 4) c.lathe(x, 0.95 + (i % 3) * 0.02, z, [[0.003, 0], [0.012, 0.015], [0.002, 0.04]], glow(0xffa030, 4), { seg: 5, dens: 0.3 }) } c.light(4.4, 1.3, 1.25, { size: [0.8, 0.4], color: 0xffa040, power: 2, dir: null, range: 4 })
  c.use('service', 4.4, 2.1, Math.PI, { id: 'candle', price: 1, emote: 'point', time: 2, sound: 'click' }); c.anchor('counter', 4.4, 2.1, Math.PI)
  // organ pipes on the side
  for (let i = 0; i < 9; i++) c.cyl(-5.3, 1.4, 13.6 + i * 0.22, 0.09, 1.6 + Math.sin(i / 8 * Math.PI) * 1.6, br, { seg: 10 }); c.box(-5.6, 0, 13.4, -5.1, 1.4, 15.6, dk, { col: true })
  for (const x of [-3, 3]) for (const z of [4, 8.2, 12]) c.pendant(x, z, H, 2.4, { shade: 0xc9a24e, power: 9, r: 0.3, color: 0xffd8a0 })
  F.plant(c, -2.9, 15.4, { h: 1.6, pot: 0xc9a24e }); F.plant(c, 2.9, 15.4, { h: 1.6, pot: 0xc9a24e })
  c.npc('worker', 1.9, 13.8, Math.PI, { does: 'stand', look: 'office' }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 4 })
  for (const [x, z] of [[0, 2.4], [0, 7], [0, 12.6], [-4.9, 3], [4.9, 11]]) c.spot('walk', x, z)
  return c
}
