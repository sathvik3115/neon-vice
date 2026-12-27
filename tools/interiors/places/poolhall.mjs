// A pool hall: three tables under their green lamps, cues on the wall, darts, a short bar and the jukebox.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, m, F, wood, desk, poolTable, darts } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('poolhall', { env: 'interior', ambient: [0.075, 0.067, 0.06], sheet: 1024, density: 8 })
  const H = 3.3, dk = wood(0x3a2416), br = m('metal', 0xc9a24e, { gloss: 0.8 })
  shell(c, 11, 11, H, { floor: m('planks', 0x6a4a32), ceil: m('plaster', 0x4a3a30), walls: m('brick', 0xb89080, { paint: true }), skirt: dk, dado: dk, win: 0x3a2416, blinds: 0.6 })
  c.paints = [0xffffff, 0xc8b0a0, 0xa8c0b0]
  poolTable(c, -2.6, 3.4, 0, H); poolTable(c, -2.6, 6.6, 0, H, { felt: 0x2a4a8a }); poolTable(c, 2.2, 7.6, Math.PI / 2, H, { felt: 0x8a2a30 })
  // cues in their rack
  c.box(-5.48, 0.8, 4.2, -5.42, 0.86, 5.8, dk); c.box(-5.48, 1.9, 4.2, -5.42, 1.96, 5.8, dk)
  for (let i = 0; i < 9; i++) c.bar([-5.4, 0.55, 4.35 + i * 0.17], [-5.4, 2.0, 4.35 + i * 0.17], 0.014, wood(i % 3 ? 0xc89a5a : 0x7a4a2a), 4)
  darts(c, 5.49, 1.7, 9.2, -Math.PI / 2); darts(c, 5.49, 1.7, 10.2, -Math.PI / 2)
  // bar along the right side
  F.counter(c, 3.9, 1.8, 3.9, 5.2, { h: 1.1, d: 0.6, top: wood(0x6a3a20), front: m('panel', 0x3a5a3a) }); F.shelf(c, 5.3, 3.5, -Math.PI / 2, { w: 3.0, h: 2.2, tile: 'bottles', mat: dk }); F.till(c, 3.9, 1.1, 4.7, -Math.PI / 2)
  for (let i = 0; i < 4; i++) F.stool(c, 3.1, 2.2 + i * 0.85, Math.PI / 2, { seat: 0x7a2a30 })
  c.neonSign(5.47, 2.7, 3.5, -Math.PI / 2, 2.0, 'neon2', 2, 0x60ff90, { power: 3 })
  c.anchor('counter', 2.5, 3.6, 0); c.anchor('till', 2.5, 4.6, 0); c.use('shop', 2.4, 4.4, -Math.PI / 2, { shop: 'drink' })
  c.npc('barman', 4.6, 3.5, -Math.PI / 2, { does: 'serve', route: [[4.55, 3.5], [4.55, 2.4], [4.55, 4.6]] })
  F.jukebox(c, -0.6, 10.6, Math.PI); c.use('jukebox', -0.6, 9.8, 0)
  board(c, 'town_sign3', 3, -3.0, 2.4, 11, Math.PI, 2.6, { e: 0.5 })
  poster(c, 'town_post1', 2, 1.6, 1.8, 11, Math.PI, 0.9, 1.2); poster(c, 'town_post2', 3, 3.0, 1.8, 11, Math.PI, 0.9, 0.9)
  for (const z of [8.6, 10.0]) { F.roundTable(c, 4.3, z, { r: 0.35, h: 0.75, top: dk }); seat(c, 't_chair', 3.45, z, Math.PI / 2, { back: true }) }
  F.plant(c, -5.1, 10.5, { h: 1.6, pot: 0x3a2416 }); F.vending(c, -5.0, 9.2, Math.PI / 2)
  c.down(0, 1.4, H, { power: 3.5 }); c.down(0.4, 5, H, { power: 3 }); c.down(4.6, 1.2, H, { power: 2.5 }); c.down(-3, 9.6, H, { power: 3 }); c.down(4.4, 9.4, H, { power: 2.5 })
  c.npc('patron', -2.6, 2.2, 0, { does: 'browse', n: 3 }); c.npc('patron', 0, 0, 0, { does: 'drink', n: 3 })
  for (const [x, z] of [[-2.6, 2.2], [-4.6, 3.4], [-0.6, 3.4], [-2.6, 5.0], [-0.7, 6.6], [-2.6, 8.0], [0.7, 8.0], [2.2, 5.8], [3.4, 8.0]]) c.spot('walk', x, z)
  return c
}
