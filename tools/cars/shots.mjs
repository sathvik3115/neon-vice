// Needs `npx vite --port 3111`.
// node shots.mjs final
// node shots.mjs sheet out.png id,id angle,angle [height] [distance]
import sharp from 'sharp'
import { withPage } from './shot.mjs'

const OUT = new URL('../preview/out/', import.meta.url).pathname
const URL_ = 'http://localhost:3111/tools/preview/cars.html'
const [mode, out, ids, angles = '35', h = '1.35', d = '6.4'] = process.argv.slice(2)

if (mode === 'sheet') await withPage(URL_, async p => {
  const A = angles.split(',').map(Number), tiles = []
  for (const id of ids.split(',')) for (const a of A) {
    await p.evaluate(([id, a, h, d]) => { preview.freeze(true); preview.focus(id, a, h, d); preview.draw(0) }, [id, a, +h, +d])
    tiles.push(await p.screenshot())
  }
  const cols = Math.min(4, tiles.length)
  await sharp({ create: { width: cols * 640, height: Math.ceil(tiles.length / cols) * 400, channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * 640, top: Math.floor(i / cols) * 400 }))).png().toFile(out)
}, { width: 640, height: 400 })

if (mode === 'final') await withPage(URL_, async p => {
  await p.evaluate(() => { preview.freeze(true); preview.overview(); preview.draw(0) })
  await p.screenshot({ path: OUT + 'cars-overview.png' })
  for (const [id, a] of [['navaja', 32], ['palmetto', 32], ['stallion', 35], ['kestrel', 212], ['hauler', 35], ['taxi', 40]]) {
    await p.evaluate(([id, a]) => { preview.focus(id, a, 1.3, 6); preview.draw(0) }, [id, a])
    await p.screenshot({ path: `${OUT}cars-${id}.png` })
  }
  for (const [n, id, a] of [['front', 'police', 30], ['rear', 'regent', 212]]) {
    await p.evaluate(([id, a]) => {
      const { scene, cars, setCarLights } = preview
      scene.background.set(0x141a33); scene.environmentIntensity = 0.15
      scene.traverse(o => { if (o.isDirectionalLight) o.intensity = 0.25; if (o.isHemisphereLight) o.intensity = 0.2 })
      for (const c of cars) setCarLights(c, { head: true, brake: true, beacon: 3 })
      preview.focus(id, a, 1.3, 6); preview.draw(0)
    }, [id, a])
    await p.screenshot({ path: `${OUT}cars-night-${n}.png` })
  }
}, { width: 1600, height: 900 })
