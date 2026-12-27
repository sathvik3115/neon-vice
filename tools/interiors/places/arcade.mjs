// An amusement arcade: dark, neon round the ceiling, cabinets in rows, claw machines, air hockey, pinball and a
// change counter.
import { Cell, glow } from '../kit.mjs'
import { shell, board, lights, seat, m, F, wood, desk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('arcade', { env: 'interior', ambient: [0.09, 0.075, 0.12], sheet: 1024, density: 8 })
  const H = 3.4
  shell(c, 11, 12, H, { floor: m('carpetdeco', 0x4a3a78), ceil: m('plaster', 0x1c1c28), walls: m('plaster', 0x2a2246, { paint: true }), skirt: m('rubber', 0x101018), win: 0x181820, windows: [-1, 1], door: { w: 1.8 } })
  c.paints = [0xffffff, 0xc0f0ff, 0xffc8e8]
  for (const y of [H - 0.12]) { c.neon([[-5.48, y, 0.03], [-5.48, y, 11.97], [5.48, y, 11.97], [5.48, y, 0.03]], 0x40e8ff, { out: [0, -1, 0], power: 0.9 }); c.neon([[-5.45, y - 0.12, 0.05], [-5.45, y - 0.12, 11.94], [5.45, y - 0.12, 11.94], [5.45, y - 0.12, 0.05]], 0xff40b0, { out: [0, -1, 0], power: 0.6 }) }
  board(c, 'town_sign3', 1, 0, 2.55, 12, Math.PI, 3.2, { e: 1.6, frame: 0x101018 })
  const cab = ['shp_arcade_b', 'shp_arcade_c', 'shp_arcade_d', 'shp_arcade_e', 'shp_arcade_f', 'shp_arcade_g']
  // along both walls, faces to the aisle
  for (let i = 0; i < 6; i++) { c.item(cab[i], -4.95, 3.0 + i * 0.9, Math.PI / 2); c.item(cab[(i + 3) % 6], 4.95, 3.0 + i * 0.9, -Math.PI / 2) }
  for (let i = 0; i < 3; i++) { c.item(cab[(i * 2 + 1) % 6], -1.75, 6.4 + i * 0.75, -Math.PI / 2); c.item(cab[(i * 2) % 6], -1.0, 6.4 + i * 0.75, Math.PI / 2) }
  for (const z of [3.0, 4.6, 6.2, 8.0]) for (const s of [-1, 1]) c.light(s * 4.3, 1.5, z, { size: [0.4, 0.3], color: s < 0 ? 0x80b0ff : 0xff80c0, power: 1.2, dir: [s * -1, 0, 0], range: 4 })
  c.item('shp_claw', -4.7, 1.0, Math.PI / 2); c.item('shp_claw_b', 4.7, 1.0, -Math.PI / 2)
  c.item('shp_airhockey', 2.0, 6.0, Math.PI / 2); c.item('shp_pinball', -0.7, 11.3, Math.PI); c.item('shp_pinball', 0.35, 11.3, Math.PI)
  c.item('shp_moto_a', -3.6, 10.5, 0, { s: 0.95 }); c.item('shp_moto_b', -2.0, 10.5, 0, { s: 0.95 })
  // change counter and drinks
  desk(c, 1.5, 3.7, 10.4, { front: m('panel', 0x4a2a6a), top: m('metal', 0xc8ccd0) }); F.till(c, 2.4, 1.05, 10.4, 0); c.item('shp_display', 2.5, 11.45, Math.PI)
  F.vending(c, 5.0, 10.7, -Math.PI / 2); F.vending(c, 5.0, 9.6, -Math.PI / 2)
  c.neonSign(3.1, 2.6, 11.97, Math.PI, 1.8, 'neon1', 2, 0xfff070, { power: 3 })
  for (const x of [-3, 0, 3]) for (const z of [2, 6, 10]) c.down(x, z, H, { power: 2.6, color: x ? 0xa0b0ff : 0xffa0d0, cone: 2 })
  c.anchor('counter', 2.9, 9.6, 0); c.use('shop', 2.4, 9.6, 0, { shop: 'tokens' })
  for (const [x, z, f] of [[-4.2, 3.9, -Math.PI / 2], [4.2, 5.7, Math.PI / 2], [-2.5, 7.15, Math.PI / 2], [-0.2, 10.5, 0]]) c.use('service', x, z, f, { id: 'arcade', price: 1, emote: 'point', time: 4, sound: 'uiPick' })
  c.npc('clerk', 3.0, 11.1, Math.PI, { does: 'serve', route: [[3.0, 11.0], [2.2, 11.0]] }); c.npc('patron', 0, 0, 0, { does: 'browse', n: 6 })
  for (const [x, z] of [[-3.9, 3.0], [-3.9, 5.8], [3.9, 3.9], [3.9, 7.5], [0.2, 4.4], [-1.4, 5.3], [2.0, 7.8], [1.4, 2.4], [-3, 9.2]]) c.spot('walk', x, z)
  return c
}
