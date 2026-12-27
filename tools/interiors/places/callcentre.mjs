// A call centre: rows of grey booths, telephones and screens, a supervisor's desk at the end, a kettle corner.
import { Cell } from '../kit.mjs'
import { shell, board, lights, seat, wall, PASTEL, m, F, wood, officeDesk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('callcentre', { env: 'hall', ambient: [0.065, 0.067, 0.07], paints: PASTEL, density: 9 })
  const H = 3.3, div = m('fabric', 0x8a96a8), top = m('white', 0xd8d4cc, { gloss: 0.3 }), leg = m('metal', 0x6a7280)
  shell(c, 10.4, 12, H, { floor: m('carpet', 0x55607a), walls: wall(0xd8dcd8), skirt: m('rubber', 0x3a4048), blinds: 0.55, win: 0xd8dce0 })
  board(c, 'town_sign6', 2, 0, 2.55, 12, Math.PI, 2.4, { e: 0.5 })
  let k = 0
  for (const z of [3.8, 6.4]) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (1.1 + i * 1.3)
    // booth: a shelf to work on, a back panel and side panels
    c.box(x - 0.62, 0.72, z - 0.05, x + 0.62, 0.76, z + 0.6, top, { bot: true })
    c.box(x - 0.65, 0, z + 0.6, x + 0.65, 1.3, z + 0.66, div, { col: true })
    c.box(x - 0.65, 0, z - 0.3, x - 0.62, 1.3, z + 0.6, div, { col: true }); if (i === 2) c.box(x + 0.62, 0, z - 0.3, x + 0.65, 1.3, z + 0.6, div, { col: true })
    c.col(x - 0.6, 0, z, x + 0.6, 0.76, z + 0.6)
    F.computer(c, x + 0.12, 0.76, z + 0.3, Math.PI); F.phone(c, x - 0.38, 0.76, z + 0.2, Math.PI, { col: k % 3 ? 0x2a2a2e : 0xd8d0b8 })
    seat(c, k % 2 ? 't_deskchair' : 't_officechair', x, z - 0.45, 0, { back: true, o: { s: k % 2 ? 0.66 : 0.62 } })
    if (k % 3 !== 2) c.npc('worker', x, z - 0.45, 0, { does: 'desk', near: [x, z - 0.45], look: 'office' })
    k++
  }
  c.use('phone', 3.7, 2.7, 0); c.anchor('terminal', 3.7, 5.3, 0)
  officeDesk(c, 0, 9.4, 0, { desk: 'pol_desk_c', chair: 't_execchair', use: 'office', gap: 0.2 })
  c.npc('manager', 0, 10.6, Math.PI, { does: 'desk', near: [0, 10.4], look: 'office' })
  F.shelf(c, -3.4, 11.8, Math.PI, { w: 2.4, h: 2.0, tile: 'boxes' }); c.item('t_cooler', 4.7, 11.2, -Math.PI / 2); F.vending(c, 4.7, 9.6, -Math.PI / 2)
  F.table(c, -4.6, 9.0, 0, { w: 0.8, d: 1.4 }); c.item('t_coffee', -4.6, 8.6, Math.PI / 2, { y: 0.8 }); F.plant(c, 4.6, 0.6, { h: 1.6 }); F.plant(c, -4.6, 0.6, { h: 1.6 })
  c.picture(-5.2, 2.0, 6, Math.PI / 2, 1.8, 1.1, 'notices', { frame: 0x3a3a3a }); c.item('t_clock60', 5.15, 6, -Math.PI / 2, { y: 2.1 })
  lights(c, H, [-3.2, 0, 3.2], [2.0, 5, 7.6, 10.4], { power: 4.2, color: 0xf2f6ff })
  c.anchor('counter', 0, 8.1, 0); c.use('service', 0.6, 8.2, 0, { id: 'survey', price: 0, emote: 'shrug', time: 2 })
  for (const [x, z] of [[0, 2.2], [0, 4.4], [0, 7.4], [-4.7, 5], [4.7, 5], [-2.5, 10.6], [2.6, 8.6]]) c.spot('walk', x, z)
  return c
}
