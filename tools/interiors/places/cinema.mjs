// The foyer of a picture house: the ticket booth, the popcorn counter, lit posters, rope posts and the two padded
// doors into the screens.
import { Cell, glow } from '../kit.mjs'
import { G } from '../packs/groups.mjs'
import { shell, board, poster, lights, seat, m, F, wood, desk } from '../packs/groups_town.mjs'
export default () => {
  const c = new Cell('cinema', { env: 'interior', ambient: [0.055, 0.04, 0.035], sheet: 1024, density: 8 })
  const H = 4.0, gold = m('metal', 0xd8b050, { gloss: 0.9 }), red = m('fabric', 0x9a1a24), maroon = m('panel', 0x6a2028), cream = m('plaster', 0xf0dcb8, { paint: true })
  shell(c, 12, 11, H, { floor: m('carpetdeco', 0x8a2430), ceil: m('plaster', 0x5a3a30), walls: cream, skirt: maroon, dado: maroon, door: { w: 2.2 }, win: 0x6a2028 })
  c.paints = [0xffffff, 0xf0c8b0, 0xd8d8f0]
  board(c, 'town_sign3', 2, 0, 3.35, 11, Math.PI, 3.8, { e: 1.2, frame: 0xc9a24e })
  // posters in gold frames with bulbs
  for (const [i, z] of [[0, 2.2], [1, 4.4], [2, 6.6], [3, 8.8]]) for (const s of [-1, 1]) {
    const k = s < 0 ? i : (i + 2) % 4
    poster(c, 'town_post1', k, s * 6, 2.0, z, -s * Math.PI / 2, 1.2, 1.6, { frame: 0xc9a24e, e: 0.45 })
    for (let b = -0.55; b <= 0.55; b += 0.22) c.lathe(s * 5.95, 2.92, z + b, [[0.005, 0], [0.028, 0.028], [0.005, 0.056]], glow(0xffe0a0, 3), { seg: 6, dens: 0.3 })
  }
  // doors into the screens
  for (const [x, n] of [[-3.4, '1'], [3.4, '2']]) {
    c.box(x - 1.05, 0, 10.93, x + 1.05, 2.75, 10.99, gold)
    for (const s of [-1, 1]) { c.box(x + s * 0.48 - 0.46, 0.02, 10.9, x + s * 0.48 + 0.46, 2.66, 10.94, red); c.disc(x + s * 0.48, 1.9, 10.89, 0.01, gold); c.lathe(x + s * 0.12, 1.1, 10.86, [[0.012, 0], [0.04, 0.012], [0.012, 0.04]], gold, { seg: 8 }); c.cb(x + s * 0.48, 1.65, 10.885, 0.3, 0.3, 0.01, m('white', 0x101014)) }
    c.picture(x, 3.05, 10.95, Math.PI, 0.7, 0.175, 'sign2', { sub: 1, frame: null, e: 1.2 })
  }
  // ticket booth in the middle
  c.box(-1.0, 0, 7.0, 1.0, 1.05, 8.4, maroon, { col: true }); c.box(-1.06, 1.05, 6.94, 1.06, 1.1, 7.2, gold, { bot: true })
  for (const [a, b] of [[-1, 7.0], [1, 7.0], [-1, 8.4], [1, 8.4]]) c.bar([a, 1.05, b], [a, 2.4, b], 0.03, gold)
  c.box(-1.1, 2.4, 6.9, 1.1, 2.75, 8.5, gold, { bot: true }); c.quad([-0.8, 2.46, 6.89], [1.6, 0, 0], [0, 0.22, 0], glow(0xffd070, 1.4)); c.light(0, 2.35, 7.7, { size: [0.9, 0.7], color: 0xffe0a0, power: 3 })
  F.till(c, -0.35, 1.1, 7.15, Math.PI); c.anchor('counter', 0, 6.2, 0); c.use('service', -0.45, 6.25, 0, { id: 'film', price: 8, hp: 10, emote: 'shrug', time: 2.5 })
  c.npc('clerk', 0, 7.7, Math.PI, { does: 'serve', route: [[0, 7.7], [0.3, 7.7]] })
  // popcorn counter with its glass machine
  desk(c, 2.6, 5.6, 5.0, { front: m('panel', 0x8a1a24), top: m('marble', 0xf4e8d8) }); c.box(2.8, 1.05, 4.75, 3.6, 1.12, 5.25, gold)
  for (const [a, b] of [[2.82, 4.77], [3.58, 4.77], [2.82, 5.23], [3.58, 5.23]]) c.bar([a, 1.12, b], [a, 1.75, b], 0.018, gold)
  c.box(2.8, 1.75, 4.75, 3.6, 1.95, 5.25, m('metal', 0xc02030, { gloss: 0.7 }), { bot: true }); c.soft(2.9, 1.1, 4.82, 3.5, 1.38, 5.18, m('white', 0xf8e8b0), { k: 2.5 }); c.light(3.2, 1.7, 5.0, { size: [0.6, 0.3], color: 0xffd060, power: 1.6, range: 3 })
  for (let i = 0; i < 4; i++) c.lathe(4.2 + i * 0.28, 1.05, 4.9, [[0.06, 0], [0.09, 0.22]], m('white', i % 2 ? 0xd02030 : 0xf4f4f0), { seg: 8, two: true })
  F.cooler(c, 5.3, 6.6, -Math.PI / 2, { open: false })
  c.use('shop', 4.6, 4.2, 0, { shop: 'snacks' }); c.npc('waitress', 4.4, 5.9, Math.PI, { does: 'serve', route: [[4.4, 5.9], [3.4, 5.9], [5.0, 5.9]] })
  // ropes marking the queue
  const post = (x, z) => { c.lathe(x, 0, z, [[0.16, 0], [0.16, 0.03], [0.025, 0.06], [0.025, 0.96], [0.05, 0.99], [0.02, 1.04]], gold); c.col(x - 0.1, 0, z - 0.1, x + 0.1, 1, z + 0.1) }
  for (const x of [-1.2, 1.2]) for (const z of [3.2, 4.6, 6.0]) post(x, z)
  for (const x of [-1.2, 1.2]) for (const z of [3.2, 4.6]) for (let i = 0; i < 4; i++) c.bar([x, 0.92 - Math.sin((i) / 4 * Math.PI) * 0.12, z + i * 0.35], [x, 0.92 - Math.sin((i + 1) / 4 * Math.PI) * 0.12, z + (i + 1) * 0.35], 0.03, red, 5)
  G.row(c, 'shp_bench', -4.6, 4.2, Math.PI / 2, { n: 3, pitch: 0.6 }); G.row(c, 'shp_bench', -4.6, 6.8, Math.PI / 2, { n: 3, pitch: 0.6 })
  F.plant(c, -5.4, 10.4, { h: 2, pot: 0xc9a24e }); F.plant(c, 5.4, 10.4, { h: 2, pot: 0xc9a24e }); F.plant(c, -5.4, 0.6, { h: 1.8, pot: 0xc9a24e })
  for (const x of [-3.2, 3.2]) for (const z of [2.6, 8.4]) c.pendant(x, z, H, 0.5, { shade: 0xd8b050, power: 6, r: 0.34, color: 0xffdca0 }); for (const x of [-3.2, 0, 3.2]) c.down(x, 5.4, H, { power: 4 })
  c.npc('patron', 0, 2.6, 0, { does: 'queue', n: 2 }); c.npc('patron', 0, 0, 0, { does: 'sit', n: 3 })
  for (const [x, z] of [[-3, 2.5], [3, 2.5], [-2.6, 5.5], [-3.4, 9], [3.4, 9], [0, 9.6]]) c.spot('walk', x, z)
  return c
}
