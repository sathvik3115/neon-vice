// A warehouse: tall pallet racks stacked with cartons, a forklift, the foreman's desk and the loading door.
import { Cell, glow } from '../kit.mjs'
import { shell, board, lights, seat, m, F, wood, desk, officeDesk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('warehouse', { env: 'hall', ambient: [0.05, 0.05, 0.048], sheet: 1024, density: 7, paints: [0xffffff, 0xd8e0e8, 0xf0e8d0] })
  const H = 5.8, blue = m('metal', 0x2a5aa0, { gloss: 0.6 }), orange = m('metal', 0xe07a20, { gloss: 0.6 }), pal = wood(0xb08a58), yl = m('white', 0xe8b030), st = m('metal', 0x7a828a)
  shell(c, 14, 16, H, { floor: c.pm('srf_concrete', 0xc8c8c0, { size: 3 }), ceil: m('metal', 0x6a7078, { size: 2 }), walls: c.pm('srf_brick', 0xd8d0c8, { size: 2.6, paint: true }), skirt: m('rubber', 0x303030), win: 0x4a525a, door: { w: 2.0 } })
  const box = (x, y, z, w, h, d, k) => { c.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, m('panel', [0xb89060, 0xc8a070, 0xa87848][k % 3], { size: 0.9 })); c.box(x - 0.05, y + h - 0.001, z - d / 2 - 0.002, x + 0.05, y + h + 0.002, z + d / 2 + 0.002, m('white', 0xd8c090), { dens: 0.3 }) }
  // racks: three rows of two bays
  for (const [rx, rz0] of [[-4.6, 5.0], [-4.6, 9.4], [1.0, 9.4], [1.0, 5.0]]) {
    for (const x of [rx - 1.6, rx, rx + 1.6]) for (const z of [rz0 - 0.55, rz0 + 0.55]) c.cb(x, 0, z, 0.08, 4.2, 0.08, blue)
    for (const y of [0.12, 1.55, 3.0]) { for (const z of [rz0 - 0.58, rz0 + 0.5]) c.box(rx - 1.6, y, z, rx + 1.6, y + 0.1, z + 0.08, orange, { bot: true }); c.box(rx - 1.55, y + 0.1, rz0 - 0.55, rx + 1.55, y + 0.13, rz0 + 0.55, pal, { bot: true }) }
    let k = Math.round(rx * 3 + rz0)
    for (const y of [0.25, 1.68, 3.13]) for (const x of [rx - 1.1, rx - 0.35, rx + 0.45, rx + 1.15]) { k = (k * 7 + 3) % 11; if (k < 8) box(x, y, rz0 + (k % 3 - 1) * 0.06, 0.55 + (k % 3) * 0.06, 0.45 + (k % 4) * 0.13, 0.75, k) }
    c.col(rx - 1.65, 0, rz0 - 0.6, rx + 1.65, 4.2, rz0 + 0.6)
  }
  // pallets waiting at the door
  for (const [x, z, n] of [[4.8, 4.2, 3], [5.2, 6.4, 2], [-5.4, 13.6, 4]]) { c.box(x - 0.6, 0, z - 0.5, x + 0.6, 0.14, z + 0.5, pal); for (let i = 0; i < n; i++) box(x + (i % 2) * 0.05, 0.14 + i * 0.42, z, 1.0, 0.4, 0.85, i + n); c.col(x - 0.6, 0, z - 0.5, x + 0.6, 0.14 + n * 0.42, z + 0.5) }
  // the forklift
  c.at(4.4, 11.0, -2.3, () => {
    c.box(-0.6, 0.18, -0.9, 0.6, 0.85, 0.5, yl, { bot: true }); c.box(-0.6, 0.85, -0.9, 0.6, 1.1, -0.4, yl)
    for (const x of [-0.55, 0.55]) for (const z of [-0.85, 0.45]) c.bar([x, 0.85, z], [x, 2.1, z], 0.03, m('metal', 0x2a2a2e), 6)
    c.box(-0.6, 2.1, -0.9, 0.6, 2.16, 0.5, yl, { bot: true }); c.box(-0.22, 0.85, -0.5, 0.22, 0.98, -0.1, m('vinyl', 0x222226)); c.box(-0.22, 0.98, -0.52, 0.22, 1.45, -0.4, m('vinyl', 0x222226)); c.bar([0, 1.0, 0.2], [0, 1.3, 0.05], 0.02, st); c.disc(0, 1.3, 0.04, 0.16, m('rubber', 0x222222))
    for (const x of [-0.62, 0.62]) for (const z of [-0.6, 0.3]) c.at(x, z, 0, () => c.lathe(0, 0.02, 0, [[0.001, 0], [0.24, 0], [0.24, 0.24], [0.001, 0.24]], m('rubber', 0x1c1c20, { size: 0.3 }), { seg: 12 }))
    for (const x of [-0.4, 0.4]) { c.box(x - 0.05, 0, 0.6, x + 0.05, 2.4, 0.68, m('metal', 0x2a2a2e)); c.box(x - 0.07, 0.12, 0.68, x + 0.07, 0.18, 1.8, st, { bot: true }) }
    c.col(-0.7, 0, -0.95, 0.7, 2.1, 1.8)
  })
  // loading door on the back wall, floor lines
  c.box(-1.9, 0, 15.9, 1.9, 3.6, 15.98, m('shutter', 0xc8ccd0)); for (const s of [-1, 1]) c.box(s * 1.96 - 0.07, 0, 15.85, s * 1.96 + 0.07, 3.7, 15.99, yl); board(c, 'town_sign5', 1, 0, 4.2, 16, Math.PI, 3.0, { e: 0.3 })
  for (const x of [-1.85, 3.6]) c.box(x - 0.05, 0.002, 2.6, x + 0.05, 0.004, 14.5, yl, { dens: 0.3 })
  // foreman
  officeDesk(c, -4.6, 2.3, 0, { desk: 'pol_desk_d', chair: 't_deskchair', use: 'office', gap: 0.2 }); c.item('t_filecab', -6.5, 1.4, Math.PI / 2); c.item('t_cooler', -6.5, 2.6, Math.PI / 2); c.item('t_phone', -4.3, 2.3, 0, { y: 0.99 })
  c.item('pol_board', -6.3, 4.0, Math.PI / 2, { s: 0.9 })
  c.anchor('counter', -4.6, 1.4, 0); c.use('service', -3.3, 2.2, -Math.PI / 2, { id: 'parcel', price: 0, emote: 'point', time: 2 })
  c.npc('manager', -4.6, 3.2, Math.PI, { does: 'desk', near: [-4.6, 3.1], look: 'mechanic' })
  c.npc('worker', -2.0, 7.2, 0, { does: 'work', look: 'mechanic', route: [[-2.0, 7.2], [3.9, 7.2], [3.9, 13.4], [-2.0, 13.4]] }); c.npc('worker', -1.6, 3.6, 0, { does: 'work', look: 'mechanic', route: [[-1.6, 3.6], [2.6, 3.2], [2.0, 7.2]] })
  for (const x of [-4.6, 0, 4.6]) for (const z of [3, 7.2, 11.6]) c.pendant(x, z, H, 0.8, { shade: 0x3a5a4a, power: 13, r: 0.42, color: 0xfff0d0 })
  c.down(0, 14.4, H, { power: 6 }); c.down(-4.6, 14.4, H, { power: 5 })
  for (const [x, z] of [[-1.9, 4], [-1.8, 7.2], [-4.6, 7.2], [3.9, 7.2], [-1.8, 11.6], [-4.6, 11.6], [1.0, 13.6], [4.0, 14]]) c.spot('walk', x, z)
  return c
}
