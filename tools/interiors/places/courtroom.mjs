// A county courtroom: the judge's high bench under the county seal, the witness box, the jury on two rows, two tables
// for the sides and benches for the public behind the rail.
import { Cell, glow } from '../kit.mjs'
import { board, poster, lights, seat, m, F, wood } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('courtroom', { env: 'hall', ambient: [0.06, 0.055, 0.048], sheet: 1024, density: 8, paints: [0xffffff, 0xe8e0d0, 0xd8e0e8] })
  const H = 4.4, dk = wood(0x3a2012), md = wood(0x6a3c20), br = m('metal', 0xc9a24e, { gloss: 0.8 }), st = m('plaster', 0xe8e0cc, { paint: true }), panel = m('panel', 0x5a3018)
  c.level(0, -6, 0, 6, 14)
  c.room(-6, 0, 6, 14, H, { floor: m('planks', 0x8a5a34), ceil: m('ceiltile'), wall: st, skirt: dk, cornice: dk, holes: { s: [{ at: 6, w: 1.8, h: 2.7, frame: null }] } })
  for (const [x0, x1] of [[-6, -5.95], [5.95, 6]]) c.box(x0, 0.13, 0, x1, 1.6, 14, { [x0 < 0 ? 'X' : 'x']: panel }); c.box(-6, 0.13, 13.95, 6, 2.6, 14, { z: panel })
  F.entrance(c, { w: 1.8, h: 2.7, mat: wood(0x4a2814) }); c.anchor('entry', 0, 1.4)
  // judge's bench, high and wide, with the seal above
  c.box(-2.4, 0, 11.6, 2.4, 1.45, 12.2, dk, { col: true }); c.box(-2.55, 1.45, 11.5, 2.55, 1.52, 12.3, md, { bot: true }); for (const x of [-1.6, 0, 1.6]) c.box(x - 0.6, 0.25, 11.58, x + 0.6, 1.25, 11.6, { z: panel })
  // the judge's side of the bench: drawer fronts and a reading light, or it is one black wall from behind
  for (const x of [-1.6, 0, 1.6]) c.quad([x - 0.72, 0.12, 12.21], [1.44, 0, 0], [0, 1.22, 0], m('drawer', 0xd8b088, { fit: true }), { dens: 0.6 })
  c.light(-0.9, 2.0, 13.85, { size: [0.4, 0.4], color: 0xffd8a8, power: 1.6, dir: [0.55, -0.35, -0.75], range: 3 })
  c.light(0, 1.6, 13.0, { size: [3.6, 0.2], color: 0xffd8a8, power: 2.5, dir: [0, -0.3, -1], range: 4 })
  c.quad([0.75, 2.4, 13.92], [-1.5, 0, 0], [0, 1.5, 0], c.pm('town_seal', 0xffffff, { fit: true }), { dens: 1 })
  c.box(-0.35, 0, 12.7, 0.35, 0.95, 13.3, m('vinyl', 0x6a3420)); c.box(-0.3, 0.95, 13.2, 0.3, 1.72, 13.3, m('vinyl', 0x8a4a2c)); c.col(-0.4, 0, 12.7, 0.4, 1.0, 13.35); c.col(-0.34, 1.0, 13.18, 0.34, 1.75, 13.32); c.seat(0, 12.95, Math.PI, 'chair', { exit: [1.2, 13.2] })
  c.npc('boss', 0, 12.95, Math.PI, { does: 'desk', near: [0, 12.95], look: 'office' })
  c.box(-0.12, 1.52, 11.75, 0.12, 1.6, 11.95, dk); c.bar([0.3, 1.55, 11.8], [0.55, 1.57, 11.9], 0.02, md, 6); c.cyl(0.3, 1.52, 11.8, 0.045, 0.07, md)
  // witness box and clerk
  c.box(2.8, 0, 11.2, 4.0, 0.95, 11.3, dk, { col: true }); c.box(2.8, 0, 11.3, 2.9, 0.95, 12.4, dk, { col: true }); c.box(2.75, 0.95, 11.15, 4.05, 1.0, 11.35, br, { bot: true }); F.chair(c, 3.45, 12.0, Math.PI, { seat: 0x4a2a1a })
  F.table(c, -3.4, 11.6, 0, { w: 1.4, d: 0.7, top: md }); c.item('t_typewriter', -3.4, 11.55, 0, { y: 0.8 }); seat(c, 't_chair', -3.4, 12.35, Math.PI, { back: true }); c.npc('worker', -3.4, 12.35, Math.PI, { does: 'desk', near: [-3.4, 12.35], look: 'office' })
  // jury box, two rows, on the left
  c.box(-4.0, 0, 6.6, -3.9, 0.95, 10.0, dk, { col: true }); c.box(-4.05, 0.95, 6.55, -3.85, 1.0, 10.05, br, { bot: true })
  for (let i = 0; i < 4; i++) { seat(c, 'pol_visitor', -4.6, 7.0 + i * 0.85, Math.PI / 2); c.item('pol_visitor', -5.55, 7.0 + i * 0.85, Math.PI / 2) }
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 5 })
  // the two sides
  for (const s of [-1, 1]) {
    const x = s * 1.8
    F.table(c, x, 8.2, 0, { w: 1.9, d: 0.8, top: md }); c.item('t_papers', x - 0.4, 8.2, 0.2, { y: 0.8 }); c.cb(x + 0.5, 0.8, 8.15, 0.3, 0.06, 0.4, m('mags', 0xffffff, { fit: [0, 0.75, 0.2, 1] }))
    for (const dx of [-0.45, 0.45]) seat(c, 'pol_armchair', x + dx, 7.3, 0, { back: true, o: { s: 0.9 } })
    c.npc(s < 0 ? 'manager' : 'worker', x - 0.45, 7.3, 0, { does: 'desk', near: [x - 0.45, 7.3], look: 'office' })
  }
  c.npc('prisoner', 2.25, 7.3, 0, { does: 'desk', near: [2.25, 7.3] })
  c.npc('guard', 4.9, 9.4, -Math.PI / 2, { does: 'stand', look: 'security' })
  // the rail and the public benches
  for (const [x0, x1] of [[-6, -0.75], [0.75, 6]]) { c.box(x0, 0.85, 5.9, x1, 0.95, 6.02, md, { bot: true }); for (let x = x0 + 0.2; x < x1; x += 0.35) c.bar([x, 0, 5.96], [x, 0.87, 5.96], 0.028, dk, 6); c.col(x0, 0, 5.88, x1, 1.0, 6.04) }
  for (const z of [2.4, 3.7, 5.0]) for (const s of [-1, 1]) {
    const x = s * 3.3
    c.box(x - 2.0, 0.42, z - 0.2, x + 2.0, 0.48, z + 0.2, md, { bot: true }); c.box(x - 2.0, 0.48, z - 0.27, x + 2.0, 0.98, z - 0.2, md); for (const e of [-2.0, 1.94]) c.box(x + e, 0, z - 0.3, x + e + 0.06, 1.0, z + 0.24, dk); c.col(x - 2.0, 0, z - 0.3, x + 2.0, 0.6, z + 0.22)
    for (const q of [-1.3, -0.4, 0.5, 1.4]) c.seat(x + q, z + 0.02, 0, 'bench', { exit: [x + q, z + 0.6] })
  }
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 5 })
  board(c, 'town_sign4', 3, -6, 2.6, 2.6, Math.PI / 2, 1.9, { e: 0.3 }); c.item('t_clock60', 5.95, 3.4, -Math.PI / 2, { y: 2.6 })
  for (const z of [3.6, 8.8, 12]) c.window(6, z, -Math.PI / 2, 1.6, 2.2, 1.6, { frame: 0x4a2814, blinds: 0.3, power: 6 })
  for (const x of [-3, 3]) for (const z of [3, 7.6, 11]) c.pendant(x, z, H, 0.9, { shade: 0xf0e0c0, power: 7, r: 0.34 })
  c.down(0, 12.6, H, { power: 5 }); for (const x of [-1.2, 1.2]) c.down(x, 13.8, H, { power: 4 }); c.down(0, 1.0, H, { power: 3 })
  c.anchor('counter', 0, 9.6, 0); c.use('service', 0.9, 6.6, 0, { id: 'case_list', price: 0, emote: 'point', time: 2 })
  for (const [x, z] of [[0, 3], [0, 5.4], [0, 9.6], [4.4, 7.4], [-2.6, 9.8]]) c.spot('walk', x, z)
  return c
}
