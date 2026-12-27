// A travel agent: sunny posters, a rack of brochures, a globe, two counters with the booking computers.
import { Cell } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, officeDesk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('travelagent', { env: 'interior', ambient: [0.065, 0.06, 0.055], paints: PASTEL })
  const H = 3.2
  shell(c, 8, 9.4, H, { floor: m('tile', 0xc8a888), walls: wall(0xbfe0e8), skirt: m('white', 0xffffff), win: 0xffffff })
  board(c, 'town_sign1', 3, 0, 2.65, 9.4, Math.PI, 2.8, { e: 0.8, frame: null })
  for (const [i, z] of [[0, 2.4], [1, 4.2], [2, 6.0], [3, 7.8]]) { poster(c, 'town_post2', i, -4, 1.8, z, Math.PI / 2, 1.25, 1.25, { e: 0.25 }) }
  for (const [i, z] of [[2, 6.8], [1, 8.4]]) poster(c, 'town_post2', i, 4, 1.8, z, -Math.PI / 2, 1.1, 1.1, { e: 0.2 })
  for (const z of [3.0, 4.6]) F.shelf(c, 3.82, z, -Math.PI / 2, { w: 1.4, h: 1.7, tile: 'mags', mat: m('white', 0xffffff) })
  // the globe on its stand
  const br = m('metal', 0xc9a24e, { gloss: 0.8 }); c.lathe(-2.6, 0, 1.2, [[0.24, 0], [0.04, 0.05], [0.03, 0.82]], br)
  c.lathe(-2.6, 0.82, 1.2, [[0.02, 0], [0.19, 0.07], [0.27, 0.27], [0.19, 0.47], [0.02, 0.54]], m('mosaic', 0x3a9ac0, { gloss: 0.6 }), { seg: 16 }); c.col(-2.85, 0, 0.95, -2.35, 1.3, 1.45)
  for (const x of [-1.7, 1.5]) {
    officeDesk(c, x, 6.8, 0, { desk: 'pol_desk_c', chair: 't_deskchair', use: 'office', gap: 0.2 })
    seat(c, 't_chair', x, 5.75, 0, { back: true })
    c.npc('worker', x, 7.8, Math.PI, { does: 'desk', near: [x, 7.6], look: 'receptionist' })
  }
  G.row(c, 't_sofa', -3.4, 3.4, Math.PI / 2, { n: 3, pitch: 0.55, kind: 'sofa', s: 0.82, tint: 0x70c8c0 }); c.item('pol_lowtable', -2.1, 3.4, Math.PI / 2, { s: 0.7 })
  F.plant(c, 3.5, 0.6, { h: 1.7, kind: 'frond', pot: 0xe0506a }); F.plant(c, -3.5, 8.8, { h: 1.9, pot: 0x3ab0a8 }); F.plant(c, 3.5, 8.9, { h: 1.6, pot: 0x3ab0a8 })
  lights(c, H, [-2, 2], [2.2, 5, 7.8], { power: 3.1, color: 0xfff6ea })
  c.anchor('counter', 1.5, 4.9, 0); c.use('service', 0, 6.0, 0, { id: 'trip', price: 60, hp: 30, emote: 'handsup', time: 2 })
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 2 }); c.npc('patron', 2.6, 3.8, Math.PI / 2, { does: 'browse' })
  for (const [x, z] of [[0, 2.6], [2.6, 3.8], [0, 5], [-1.6, 4.6], [0, 8.6]]) c.spot('walk', x, z)
  return c
}
