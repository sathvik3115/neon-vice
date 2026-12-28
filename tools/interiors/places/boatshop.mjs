// A boat dealer and chandlery: two boats on the floor (placed by the game at showBoat), outboard motors on their
// stands, rods, rope, life vests and the counter.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, desk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('boatshop', { env: 'hall', ambient: [0.065, 0.068, 0.07], sheet: 1024, density: 7, paints: PASTEL })
  const H = 4.6, st = m('metal', 0xd8dee2, { gloss: 0.85 }), dk = wood(0x5a3a22), rope = m('fabric', 0xd8c090)
  shell(c, 14, 14, H, { floor: m('planks', 0xa8845a), walls: wall(0xc0dce8), skirt: m('white', 0x2a4a6a), win: 0xffffff, door: { w: 2.2 } })
  board(c, 'town_sign5', 2, 0, 3.6, 14, Math.PI, 4.0, { e: 0.7, frame: 0x1c3a5a })
  // the boats' places, roped off, with a price stand
  for (const x of [-3.4, 3.4]) {
    c.anchor('showBoat', x, 7.0, x < 0 ? 0.35 : -0.35); c.box(x - 1.6, 0.003, 3.9, x + 1.6, 0.012, 10.1, m('carpet', 0x1a3a5a))
    for (const z of [6.2, 7.8]) { c.box(x - 0.9, 0, z - 0.12, x + 0.9, 0.22, z + 0.12, dk); c.col(x - 0.9, 0, z - 0.12, x + 0.9, 0.22, z + 0.12) }
    const px = x + (x < 0 ? 1.9 : -1.9); c.bar([px, 0, 4.0], [px, 1.0, 4.0], 0.02, st); c.box(px - 0.22, 1.0, 3.98, px + 0.22, 1.3, 4.0, m('white', 0xf8f8f0)); for (const [y, w, col] of [[1.22, 0.4, 0xb01e32], [1.22 - 0.08, 0.3, 0x2a2a30], [1.22 - 0.13, 0.34, 0x2a2a30], [1.22 - 0.18, 0.22, 0x2a2a30]]) c.box(px - w / 2, y, 3.975, px + w / 2, y + (y === 1.22 ? 0.06 : 0.02), 3.98, m('white', col)); c.lathe(px, 0, 4.0, [[0.2, 0], [0.2, 0.02], [0.02, 0.05]], st)
  }
  // outboard motors on a rail
  c.box(-6.9, 0.85, 2.0, -6.2, 0.92, 6.4, dk); for (const z of [2.1, 4.2, 6.3]) c.bar([-6.55, 0, z], [-6.55, 0.86, z], 0.04, st); c.col(-6.9, 0, 2.0, -6.2, 0.92, 6.4)
  for (const [i, z] of [2.6, 3.6, 4.7, 5.8].entries()) {
    const k = [0x1a1a1e, 0xd02030, 0xf0f0f0, 0x1a3a7a][i]
    c.soft(-6.75, 0.95, z - 0.2, -6.15, 1.38, z + 0.2, m('white', k, { gloss: 0.7 }), { k: 3 }); c.box(-6.52, 0.42, z - 0.05, -6.38, 0.95, z + 0.05, m('metal', 0x3a3c42)); for (let b = 0; b < 3; b++) c.at(-6.45, z, b * 2.09, () => c.box(0.0, 0.42, -0.015, 0.16, 0.46, 0.015, st, { bot: true }))
  }
  // rods in racks, life vests, coils of rope, anchors of chain
  c.box(6.9, 1.0, 2.0, 6.98, 1.08, 4.4, dk); for (let i = 0; i < 12; i++) c.bar([6.86, 0.1, 2.1 + i * 0.2], [6.8, 2.5 + (i % 3) * 0.2, 2.1 + i * 0.2], 0.008, m('white', [0x222222, 0xb03030, 0x306090][i % 3], { gloss: 0.8 }), 4)
  for (let i = 0; i < 6; i++) { const z = 5.2 + i * 0.55; c.soft(6.72, 1.35, z - 0.2, 6.92, 1.95, z + 0.2, m('fabric', i % 2 ? 0xf06a20 : 0xe8c020), { k: 4 }); c.box(6.7, 1.6, z - 0.2, 6.72, 1.66, z + 0.2, m('white', 0xe8e8e8)) } c.bar([6.9, 2.05, 4.9], [6.9, 2.05, 8.4], 0.02, st)
  for (const [x, z] of [[6.3, 9.4], [6.3, 10.2], [-6.4, 7.6]]) { for (let i = 0; i < 4; i++) c.lathe(x, i * 0.07, z, [[0.18, 0], [0.32, 0.03], [0.32, 0.06], [0.18, 0.07]], rope, { seg: 14 }); c.col(x - 0.32, 0, z - 0.32, x + 0.32, 0.3, z + 0.32) }
  for (const z of [10.6, 12.0]) F.shelf(c, 6.8, z, -Math.PI / 2, { w: 1.3, h: 2.1, tile: 'boxes' })
  F.shelf(c, -6.8, 9.6, Math.PI / 2, { w: 1.6, h: 2.1, tile: 'cans' }); F.shelf(c, -6.8, 11.4, Math.PI / 2, { w: 1.6, h: 2.1, tile: 'bottles' })
  // a life ring on the wall
  for (const [z, y] of [[11.4, 2.9], [3.0, 2.9]]) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283; c.bar([-6.92, y + Math.cos(a) * 0.36, z + Math.sin(a) * 0.36], [-6.92, y + Math.cos(b) * 0.36, z + Math.sin(b) * 0.36], 0.07, m('white', i % 4 < 2 ? 0xf0f0f0 : 0xd02030), 7) }
  // counter at the back
  desk(c, -1.8, 1.8, 11.8, { front: m('panel', 0x1c3a5a), top: dk }); F.till(c, 1.2, 1.05, 11.8, Math.PI); c.item('t_phone', -1.2, 11.8, Math.PI, { y: 1.05 })
  c.anchor('counter', 0, 10.9, 0); c.use('shop', 0.6, 10.9, 0, { shop: 'marine' })
  c.npc('clerk', 0, 12.7, Math.PI, { does: 'serve', route: [[0, 12.7], [1.2, 12.7], [-1.2, 12.7]] }); c.npc('patron', 0, 0, 0, { does: 'browse', n: 2 })
  poster(c, 'town_post2', 3, -3.6, 2.2, 14, Math.PI, 1.3, 1.3); poster(c, 'town_post2', 0, 3.6, 2.2, 14, Math.PI, 1.3, 1.3)
  F.plant(c, -6.4, 13.4, { h: 2.0 }); F.plant(c, 6.4, 13.4, { h: 2.0 })
  for (const x of [-4.4, 0, 4.4]) for (const z of [2.6, 7.0, 11.2]) c.panel(x, z, H, { w: 1.2, d: 0.6, power: 8, color: 0xf6faff })
  for (const [x, z] of [[0, 2.6], [0, 7], [-5.2, 3], [5.4, 5], [-5.4, 9.6], [5.2, 11], [-3.4, 11], [3.4, 11]]) c.spot('walk', x, z)
  return c
}
