// An underground car park: low concrete, pillars with warning stripes, painted bays (cars placed by the game at
// showCar), a pay machine, the attendant's booth and the closed ramp.
import { Cell, glow } from '../kit.mjs'
import { board, lights, seat, m, F, wood } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('carpark', { env: 'hall', ambient: [0.065, 0.07, 0.072], sheet: 1024, density: 6, paints: [0xffffff, 0xd8e8f0, 0xf0e8d8] })
  const H = 3.0, yl = m('white', 0xe8b030), blk = m('white', 0x202022), wh = m('white', 0xe8e8e0), st = m('metal', 0x7a828a)
  c.level(0, -10, 0, 10, 24)
  c.room(-10, 0, 10, 24, H, { floor: c.pm('srf_concrete', 0x9a9a96, { size: 3.4 }), ceil: c.pm('srf_concrete', 0x8a8a88, { size: 3.4 }), wall: c.pm('srf_concrete', 0xb8b8b0, { size: 3, paint: true }), holes: { s: [{ at: 10, w: 1.4, h: 2.3, frame: null }] } })
  F.entrance(c, { w: 1.4, h: 2.3, frame: 0x5a626a }); c.anchor('entry', 0, 1.2)
  // pillars
  for (const x of [-3.4, 3.4]) for (const z of [5.4, 11.0, 16.6]) {
    c.box(x - 0.28, 0, z - 0.28, x + 0.28, H, z + 0.28, m('concrete', 0xb0b0aa), { col: true })
    for (let i = 0; i < 6; i++) c.box(x - 0.285, 0.1 + i * 0.16, z - 0.285, x + 0.285, 0.18 + i * 0.16, z + 0.285, i % 2 ? yl : blk, { dens: 0.3 })
  }
  for (const z of [5.4, 11.0, 16.6]) c.box(-10, H - 0.25, z - 0.2, 10, H, z + 0.2, m('concrete', 0x9a9a94), { bot: true })
  // bays along both walls, 2.6 wide
  for (const s of [-1, 1]) for (let i = 0; i <= 7; i++) {
    const z = 3.0 + i * 2.65
    c.box(Math.min(s * 10, s * 5.0), 0.002, z - 0.05, Math.max(s * 10, s * 5.0), 0.005, z + 0.05, wh, { dens: 0.3 })
    if (i < 7) { c.box(s * 9.6 - 0.1, 0, z + 0.6, s * 9.6 + 0.1, 0.12, z + 2.0, yl); c.col(s * 9.6 - 0.1, 0, z + 0.6, s * 9.6 + 0.1, 0.12, z + 2.0); if ((i + (s > 0 ? 1 : 0)) % 3 !== 2) c.anchor('showCar', s * 7.4, z + 1.32, -s * Math.PI / 2) }
  }
  for (let z = 3; z < 22; z += 2) c.box(-0.06, 0.002, z, 0.06, 0.005, z + 1.1, wh, { dens: 0.3 })
  for (const [x, z, f] of [[0, 7.5, 1], [0, 13.5, 1], [0, 19.5, 1]]) for (const k of [-1, 1]) c.box(x + k * 0.5 - 0.06, 0.002, z, x + k * 0.5 + 0.06, 0.005, z + 0.9, wh, { dens: 0.3 })
  // the ramp out, shut
  c.box(-2.6, 0, 23.9, 2.6, 2.7, 23.99, m('shutter', 0xb0b4b8)); for (const s of [-1, 1]) c.box(s * 2.7 - 0.1, 0, 23.7, s * 2.7 + 0.1, 2.75, 23.99, yl); c.box(-2.7, 2.7, 23.85, 2.7, 2.95, 23.99, blk)
  for (let i = 0; i < 9; i++) c.box(-2.6 + i * 0.6, 2.72, 23.83, -2.3 + i * 0.6, 2.93, 23.85, yl, { dens: 0.2 })
  board(c, 'town_sign6', 0, -10, 1.9, 8.3, Math.PI / 2, 2.4, { e: 0.3 }); board(c, 'town_sign6', 1, 10, 2.0, 13.6, -Math.PI / 2, 1.8, { e: 0.9 }); board(c, 'town_sign6', 0, 0, 2.55, 0.02, 0, 1.8, { e: 0.4 })
  // pay machine and attendant's booth
  F.atm(c, -2.4, 0.35, 0); c.use('service', -2.4, 1.3, Math.PI, { id: 'parking', price: 2, emote: 'point', time: 2, sound: 'atm' })
  c.box(1.8, 0, 2.2, 3.8, 1.0, 3.8, m('panel', 0xc8a030), { col: true }); for (const [a, b] of [[1.8, 2.2], [3.8, 2.2], [1.8, 3.8], [3.8, 3.8]]) c.bar([a, 1.0, b], [a, 2.3, b], 0.035, st); c.box(1.7, 2.3, 2.1, 3.9, 2.4, 3.9, yl, { bot: true }); c.panel(2.8, 3.0, 2.3, { w: 0.8, d: 0.4, power: 2 })
  c.anchor('counter', 1.2, 3.0, Math.PI / 2); c.npc('guard', 2.8, 3.0, -Math.PI / 2, { does: 'stand', look: 'security' })
  // cones, a fire hose box, drums
  for (const [x, z] of [[-4.4, 22.6], [-3.8, 22.9], [4.2, 22.4]]) { c.box(x - 0.2, 0, z - 0.2, x + 0.2, 0.04, z + 0.2, blk); c.lathe(x, 0.04, z, [[0.14, 0], [0.03, 0.55]], m('white', 0xf06a20), { seg: 8 }); c.lathe(x, 0.22, z, [[0.105, 0], [0.085, 0.1]], wh, { seg: 8 }); c.col(x - 0.2, 0, z - 0.2, x + 0.2, 0.6, z + 0.2) }
  for (const [x, z] of [[9.4, 0.8], [8.7, 0.7]]) { c.cyl(x, 0, z, 0.3, 0.9, m('metal', 0x2a6a9a)); c.col(x - 0.3, 0, z - 0.3, x + 0.3, 0.9, z + 0.3) }
  c.box(-10, 0.9, 1.0, -9.9, 1.7, 1.8, m('metal', 0xc02a28)); c.disc(-9.89, 1.3, 1.4, 0.001, m('white', 0xffffff))
  // tube lamps, some dim
  for (const x of [-6.6, 0, 6.6]) for (const z of [2.4, 8.2, 13.8, 19.4]) c.panel(x, z, H - 0.02, { w: 0.2, d: 1.5, power: x === 6.6 && z === 13.8 ? 3 : 9, color: 0xe8fff0 })
  c.use('switch', -1.0, 0.8, Math.PI, { group: 'main' })
  for (const [x, z] of [[0, 3], [0, 8], [0, 13.6], [0, 19.4], [-4.6, 8.2], [4.6, 16], [-4.6, 19]]) c.spot('walk', x, z)
  return c
}
