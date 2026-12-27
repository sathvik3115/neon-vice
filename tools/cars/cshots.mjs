// cshots.mjs <out.jpg> ids...: each car from the front, from behind with everything open, and the middle and far version. TRIAL=1: the trial folder
import sharp from 'sharp'
import { withPage } from './shot.mjs'
const [out, ...ids] = process.argv.slice(2), w = 460, h = 300, V = (process.env.VIEWS || 'front,open').split(',')
await withPage(`http://localhost:3111/tools/preview/cars.html?bare=1&only=${ids.join()}${process.env.TRIAL ? '&base=/tools/cars/.cache/out/' : ''}`, async p => {
  await p.evaluate(() => preview.freeze(true))
  const tiles = []
  for (const id of ids) for (const v of V) {
    await p.evaluate(([id, v]) => {
      const P = preview, c = P.find(id), L = P.lib, d = c.userData.def
      P.repairCar(c); L.setCarLod(c, 0); P.setCarLights(c, {}); P.day()
      const S = { front: [38, 0.24, 1.05], open: [212, 0.38, 1.1], side: [90, 0.05, 1.02], rear: [215, 0.2, 1.05], top: [40, 1.3, 1.1], openfront: [40, 0.4, 1.1], mid: [38, 0.24, 1.05], far: [38, 0.24, 1.05], nose: [0, 0.1, 0.72], flank: [65, 0.12, 0.62], rearwheel: [122, 0.05, 0.62], tail: [180, 0.12, 0.72], dent: [38, 0.24, 1.05], night: [38, 0.2, 1.05], nightrear: [212, 0.2, 1.05] }[v]
      if (v.startsWith('open')) for (const n of L.carParts(c)) L.setCarPart(c, n, 1); else for (const n of L.carParts(c)) L.setCarPart(c, n, 0)
      if (v === 'mid') L.setCarLod(c, 1); if (v === 'far') L.setCarLod(c, 2)
      if (v === 'dent') L.setCarDamage(c, { front: 0.7, left: 0.5, glass: { windscreen: 1 } })
      if (v.startsWith('night')) { P.night(); P.setCarLights(c, { head: true, brake: true, left: true, reverse: true }) }
      P.focus(id, ...S); P.renderer.render(P.scene, P.camera)
    }, [id, v])
    tiles.push(await p.screenshot())
  }
  const cols = +(process.env.COLS || 4)
  await sharp({ create: { width: cols * w, height: Math.ceil(tiles.length / cols) * h, channels: 3, background: '#000' } }).composite(tiles.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h }))).jpeg({ quality: 88 }).toFile(out)
}, { width: w, height: h })
