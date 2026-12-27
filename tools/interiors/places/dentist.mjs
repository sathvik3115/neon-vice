// A dentist: a bright little waiting room with a chart about teeth, and the surgery with the chair, lamp and sink.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, wall, PASTEL, m, F, wood, desk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('dentist', { env: 'interior', ambient: [0.05, 0.055, 0.06], paints: PASTEL })
  const H = 3.2, W = wall(0xa8d0dc), sk = m('white', 0xffffff, { gloss: 0.4 }), st = m('metal', 0xdce2e6, { gloss: 0.85 }), wh = m('white', 0xf2f4f4, { gloss: 0.5 })
  c.level(0, -4, 0, 4, 9.8)
  c.suite(H, [[-4, 0, 4, 4.8, { floor: m('tile', 0xa8bcc4), ceil: m('ceiltile'), wall: W, skirt: sk }], [-4, 5, 4, 9.8, { floor: m('mosaic', 0xb8d8e0), ceil: m('ceiltile'), wall: W, skirt: sk }]],
    [[0, -0.05, 1.5, { h: 2.4, frame: null }], [-2.4, 4.9, 1.1, { frame: sk }]])
  F.entrance(c, { w: 1.5, h: 2.4, frame: 0xffffff }); c.anchor('entry', 0, 1.3)
  for (const x of [-2.55, 2.55]) c.window(x, 0, 0, 1.9, 1.4, 1.05, { frame: 0xffffff, power: 6 })
  desk(c, 1.5, 4.0, 3.3, { front: m('panel', 0x7ab8d0), top: wh }); F.computer(c, 3.2, 1.05, 3.3, 0); c.item('t_phone', 2.0, 3.3, 0, { y: 1.05 })
  c.anchor('counter', 2.2, 2.4, 0); c.use('bell', 3.1, 2.4, 0); c.npc('receptionist', 2.8, 4.3, Math.PI, { does: 'serve', look: 'receptionist', route: [[2.8, 4.3], [2.0, 4.3], [3.5, 4.3]] })
  G.row(c, 't_sofa', -3.45, 2.6, Math.PI / 2, { n: 3, pitch: 0.55, kind: 'sofa', tint: 0x60a8c0 }); c.item('pol_lowtable', -2.2, 2.6, Math.PI / 2, { s: 0.7 })
  board(c, 'town_sign2', 1, 2.0, 2.6, 4.8, Math.PI, 1.7, { e: 0.8, frame: null }); poster(c, 'town_post3', 2, -4, 1.75, 1.2, Math.PI / 2, 0.8, 0.8); poster(c, 'town_post3', 1, 4, 1.75, 1.4, -Math.PI / 2, 0.55, 0.55)
  F.plant(c, 3.5, 0.5, { h: 1.5, pot: 0xffffff }); F.plant(c, -3.5, 4.3, { h: 1.3, pot: 0x58b8c8 }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 2 })
  lights(c, H, [-2, 2], [1.6, 3.6], { power: 2.9, color: 0xfaf8ff })
  // surgery: the chair leans back under its lamp
  F.door(c, -2.4, 4.9, 0, { w: 1.1, tint: 0x9ad0e0, glass: true })
  c.at(0.6, 7.6, 0, () => {
    c.lathe(0, 0, 0, [[0.34, 0], [0.34, 0.05], [0.12, 0.1], [0.11, 0.42]], st); const v = m('white', 0x3a8aa6, { gloss: 0.5 })
    c.soft(-0.3, 0.42, -0.45, 0.3, 0.58, 0.35, v); c.soft(-0.28, 0.5, -0.85, 0.28, 0.72, -0.42, v); c.soft(-0.26, 0.62, -1.1, 0.26, 0.84, -0.8, v); c.soft(-0.14, 0.8, -1.28, 0.14, 0.95, -1.08, v)
    c.soft(-0.27, 0.36, 0.32, 0.27, 0.5, 0.9, v); c.soft(-0.24, 0.32, 0.86, 0.24, 0.46, 1.25, v); c.col(-0.32, 0, -1.3, 0.32, 0.8, 1.25)
    // instrument tray on its arm, spit bowl
    c.bar([0.55, 0, -0.3], [0.55, 0.92, -0.3], 0.03, st); c.box(0.38, 0.92, -0.5, 0.82, 0.95, -0.08, st, { bot: true }); for (let i = 0; i < 5; i++) c.bar([0.46 + i * 0.07, 0.958, -0.42], [0.46 + i * 0.07, 0.958, -0.2], 0.006, st, 4)
    c.lathe(-0.55, 0, -0.2, [[0.06, 0], [0.05, 0.7], [0.14, 0.74], [0.16, 0.82]], wh, { two: true })
  })
  c.item('hos_oplight', 0.6, 7.2, 0, { s: 0.55, y: H - 0.8 }); c.disc(0.6, H - 0.95, 7.1, 0.14, glow(0xffffff, 2.4), { down: true }); c.light(0.6, H - 1.0, 7.0, { size: [0.3, 0.3], color: 0xffffff, power: 5, cone: 1 })
  c.use('heal', -0.9, 7.4, Math.PI / 2); c.item('hos_stool', -0.75, 6.6, 0)
  c.item('hos_cabinet', 3.0, 9.45, Math.PI); c.item('hos_medcab', 1.6, 9.45, Math.PI); c.item('hos_sink', -0.3, 9.5, Math.PI); c.item('hos_cupboard', -1.6, 9.45, Math.PI); c.item('hos_bin', 3.6, 5.4, 0)
  c.item('hos_monitor', -3.6, 7.6, Math.PI / 2)
  F.counter(c, 3.7, 5.6, 3.7, 8.4, { h: 0.92, d: 0.5, top: st, front: wh }); for (let i = 0; i < 4; i++) c.lathe(3.65, 0.92, 6.0 + i * 0.3, [[0.05, 0], [0.05, 0.11], [0.055, 0.12]], m('white', [0xffffff, 0x88c8e0, 0xf0f0f0, 0xbfe0c8][i], { gloss: 0.8 }), { seg: 8 })
  c.window(-4, 7.4, Math.PI / 2, 1.6, 1.3, 1.1, { frame: 0xffffff, blinds: 0.6, power: 5 }); poster(c, 'town_post3', 2, 4, 1.9, 7.2, -Math.PI / 2, 0.75, 0.75)
  lights(c, H, [-2, 2], [6.2, 8.6], { power: 3.4, color: 0xf6faff })
  c.npc('patient', 0.6, 7.6, Math.PI, { does: 'lie', bedY: 0.75 }); c.npc('doctor', -0.75, 7.6, Math.PI / 2, { does: 'work', look: 'medic' }); c.npc('nurse', 2.6, 8.4, Math.PI / 2, { does: 'work', look: 'medic' })
  for (const [x, z] of [[0, 2.0], [-1.0, 3.6], [-2.4, 6.0], [2.4, 6.4]]) c.spot('walk', x, z)
  return c
}
