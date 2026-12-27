// A walk-in clinic: reception, a waiting row, and an examination room with the couch, the doctor's desk and a screen.
import { Cell } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, desk, officeDesk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('clinic', { env: 'hall', ambient: [0.075, 0.08, 0.08], paints: PASTEL, density: 9 })
  const H = 3.3, W = wall(0xdcebe4), sk = m('rubber', 0x5aa098), fl = m('terrazzo', 0xc8e0d8, { gloss: 0.6 })
  c.level(0, -4.8, 0, 4.8, 11.6)
  c.suite(H, [[-4.8, 0, 4.8, 6.4, { floor: fl, ceil: m('ceiltile'), wall: W, skirt: sk, dado: sk }], [-4.8, 6.6, 4.8, 11.6, { floor: m('mosaic', 0xc0dcd8), ceil: m('ceiltile'), wall: W, skirt: sk }]],
    [[0, -0.05, 1.6, { h: 2.45, frame: null }], [2.6, 6.5, 1.15, { frame: m('metal', 0xd8dee2) }]])
  F.entrance(c, { w: 1.6, h: 2.45, frame: 0xffffff }); c.anchor('entry', 0, 1.4)
  for (const x of [-2.9, 2.9]) c.window(x, 0, 0, 2.2, 1.5, 1.0, { frame: 0xffffff, blinds: 0.3, power: 7 })
  desk(c, -4.8, -2.2, 4.2, { front: m('panel', 0x5ab0a8), top: m('white', 0xf4f6f4, { gloss: 0.4 }) }); F.computer(c, -3.2, 1.05, 4.2, 0); c.item('t_phone', -4.1, 4.2, 0, { y: 1.05 })
  c.anchor('counter', -3.2, 3.2, 0); c.use('bell', -3.9, 3.3, 0); c.npc('receptionist', -3.4, 5.2, Math.PI, { does: 'serve', look: 'receptionist', route: [[-3.4, 5.2], [-2.6, 5.2], [-4.2, 5.2]] })
  board(c, 'town_sign2', 0, -3.4, 2.55, 6.4, Math.PI, 1.8, { e: 0.8, frame: null })
  G.row(c, 'hos_seats', 4.3, 2.0, -Math.PI / 2, { n: 3, pitch: 0.68 }); G.row(c, 'hos_seats', 4.3, 4.6, -Math.PI / 2, { n: 3, pitch: 0.68 })
  F.table(c, 2.4, 3.3, 0, { w: 0.5, d: 0.9, h: 0.45 }); c.cb(2.4, 0.45, 3.2, 0.22, 0.02, 0.3, m('mags', 0xffffff, { fit: [0, 0.75, 0.2, 1] })); F.vending(c, -1.0, 6.0, Math.PI); c.item('t_cooler', 0.3, 6.1, Math.PI)
  poster(c, 'town_post3', 2, 4.8, 1.8, 3.3, -Math.PI / 2, 0.9, 0.9); poster(c, 'town_post3', 1, -4.8, 1.75, 2.2, Math.PI / 2, 0.6, 0.6); F.plant(c, 4.3, 0.6, { h: 1.7, pot: 0xffffff }); F.plant(c, -4.3, 0.6, { h: 1.4, pot: 0xffffff })
  c.npc('patron', 0, 0, 0, { does: 'sit', n: 3 })
  lights(c, H, [-2.5, 2.5], [1.8, 4.8], { power: 5 })
  // the examination room
  F.door(c, 2.6, 6.5, 0, { w: 1.15, tint: 0x9ad0c8 })
  c.item('hos_examchair', -2.6, 9.6, Math.PI / 2); c.use('heal', -2.6, 8.3, 0); c.curtain(-0.9, 0.3, 10.5, 1.4, 2.1, 0x8accc4, Math.PI / 2); c.bar([-0.9, 2.45, 9.7], [-0.9, 2.45, 11.3], 0.012, m('metal', 0xe0e0e0))
  officeDesk(c, 2.8, 8.9, 0, { desk: 'pol_desk_c', chair: 'hos_chair', use: 'office', gap: 0.1 }); seat(c, 't_chair', 1.3, 8.9, Math.PI / 2, { back: true })
  c.item('hos_medcab', -4.4, 11.25, Math.PI); c.item('hos_cabinet', -3.0, 11.25, Math.PI); c.item('hos_sink', -1.7, 11.3, Math.PI); c.item('hos_cupboard', 4.4, 11.25, Math.PI); c.item('hos_bin', -4.5, 8.0, 0)
  c.item('hos_cart', -4.3, 9.6, Math.PI / 2, { s: 0.85 }); c.item('hos_stool', -1.7, 8.9, 0); c.item('hos_monitor', -4.4, 8.6, Math.PI / 2)
  c.window(4.8, 9.4, -Math.PI / 2, 1.6, 1.3, 1.1, { frame: 0xffffff, blinds: 0.5, power: 5 })
  lights(c, H, [-2.6, 2.4], [9.2], { power: 6 })
  c.npc('doctor', -1.7, 10.3, -Math.PI / 2 - 0.3, { does: 'work', look: 'medic' }); c.npc('nurse', 1.2, 10.4, Math.PI, { does: 'wander', look: 'medic' }); c.npc('patient', -2.6, 9.6, Math.PI / 2, { does: 'lie', bedY: 0.92 })
  for (const [x, z] of [[0, 2.0], [0.8, 4.6], [1.0, 7.8], [1.2, 10.4], [3.6, 10.6]]) c.spot('walk', x, z)
  return c
}
