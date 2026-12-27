// A newspaper office: small front counter for small ads, the newsroom full of typewriters, the editor's corner and
// bundles of the morning's edition.
import { Cell } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, desk, officeDesk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('newspaper', { env: 'hall', ambient: [0.055, 0.055, 0.052], paints: PASTEL, density: 9 })
  const H = 3.6, sk = wood(0x5a3a22)
  shell(c, 11, 13, H, { floor: m('checker', 0xc8c0b0), walls: wall(0xd8d0bc), skirt: sk, blinds: 0.4, win: 0x6a4426 })
  board(c, 'town_sign1', 1, 0, 3.0, 13, Math.PI, 3.6, { e: 0.6 })
  desk(c, -5.5, -1.8, 3.2, { front: m('panel', 0x6a4426) }); F.till(c, -3.0, 1.05, 3.2, Math.PI)
  for (let i = 0; i < 3; i++) c.item('t_papers', -4.6 + i * 0.7, 3.2, i * 2, { y: 1.05, s: 0.75 })
  c.anchor('counter', -3.0, 2.3, 0); c.use('service', -4.2, 2.3, 0, { id: 'advert', price: 10, emote: 'point', time: 2 })
  c.npc('clerk', -3.6, 4.0, Math.PI, { does: 'serve', route: [[-3.6, 4.0], [-4.6, 4.0], [-2.4, 4.0]] })
  G.row(c, 'pol_bench', 5.0, 1.6, -Math.PI / 2, { n: 2, pitch: 0.58 }); F.vending(c, 5.0, 3.3, -Math.PI / 2)
  // newsroom: two rows of desks with typewriters, reporters facing the editor
  for (const z of [6.0, 8.6]) for (const x of [-3.4, -0.6, 2.2]) {
    c.item('t_desk', x, z, 0)
    c.item(x > 0 && z > 7 ? 't_typewriter_b' : 't_typewriter', x - 0.15, z + 0.05, Math.PI, { y: 0.8 })
    c.item('t_papers', x + 0.5, z - 0.05, x + z, { y: 0.8, s: 0.75 })
    seat(c, 't_deskchair', x, z - 0.78, 0, { back: true })
  }
  c.npc('worker', -3.4, 5.2, 0, { does: 'desk', near: [-3.4, 5.2], look: 'office' }); c.npc('worker', 2.2, 5.2, 0, { does: 'desk', near: [2.2, 5.2], look: 'office' })
  c.npc('worker', -0.6, 7.8, 0, { does: 'desk', near: [-0.6, 7.8], look: 'office' }); c.npc('worker', 0, 7, 0, { does: 'wander', look: 'office' })
  // editor at the back right behind a low partition, archive and phone
  c.box(2.4, 0, 9.9, 5.5, 1.15, 10.0, m('panel', 0x6a4426), { col: true }); c.box(2.4, 1.15, 9.9, 5.5, 1.2, 10.0, sk)
  officeDesk(c, 4.0, 11.0, 0, { desk: 'pol_desk_c', chair: 't_execchair', use: 'office', gap: 0.2 })
  c.npc('manager', 4.0, 12.2, Math.PI, { does: 'desk', near: [4.0, 12.0], look: 'office' })
  c.item('t_phone', 3.3, 11.0, 0, { y: 0.93 })
  // the archive wall and bundles ready to go out
  for (const x of [-5.1, -4.4, -3.7]) c.item('t_filecab', x, 12.6, Math.PI)
  F.shelf(c, -2.3, 12.75, Math.PI, { w: 1.6, h: 2.2, tile: 'mags' })
  for (const [x, z, k] of [[0.3, 12.5, 4], [1.0, 12.45, 3], [1.7, 12.55, 2], [-1.0, 12.4, 1]]) for (let i = 0; i < k; i++) c.box(x - 0.3, i * 0.17, z - 0.22, x + 0.3, i * 0.17 + 0.15, z + 0.22, m('mags', 0xd8d4c8, { fit: [0, 0.75, 0.3, 1] }), { col: i === 0 })
  c.item('t_cooler', -5.0, 8.2, Math.PI / 2); c.item('t_coffee', -5.0, 9.6, Math.PI / 2, { y: 0.8 }); F.table(c, -5.0, 9.6, 0, { w: 0.7, d: 0.9 })
  poster(c, 'town_post3', 3, 5.5, 2.0, 7.2, -Math.PI / 2, 1.5, 1.5); c.picture(-5.5, 2.1, 6.4, Math.PI / 2, 2.0, 1.3, 'notices', { frame: 0x8a5a34 }); c.item('t_clock60', 0, 0.02, 0, { y: 2.75 })
  lights(c, H, [-3.6, 0, 3.6], [2.4, 5.6, 8.6, 11.4], { power: 4.3 })
  for (const [x, z] of [[-1.8, 4.6], [0.8, 4.6], [-4.4, 7.2], [1.0, 9.8], [0, 11.4], [4.6, 8.0]]) c.spot('walk', x, z)
  return c
}
