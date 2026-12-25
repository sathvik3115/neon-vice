// Needs `npx vite --port 3111 --strictPort`. CARS_DEV=1 uses the trial build in .cache.
// node shots.mjs sheet out.png "id:angle:js" ... (js runs with v = visual, s = state, L = loader)
import sharp from 'sharp'
import { withPage, PAGE } from './shot.mjs'

const [mode, out, ...jobs] = process.argv.slice(2)
export async function sheet(file, list, { w = 640, h = 400, cols = 3 } = {}) {
  await withPage(PAGE, async p => {
    const tiles = []
    await p.evaluate(() => preview.freeze(true))
    for (const j of list) {
      const [id, a0, h0, d0, js = ''] = j.split('|'), angle = a0 || 35, height = h0 || 0.21, dist = d0 || 1.42
      await p.evaluate(([id, a, h, d, js]) => {
        const v = preview.find(id), P = preview
        P.repairCar(v); P.day?.(); P.lib.setCarLod?.(v, 0); P.setCarLights(v, {}); P.states?.delete(v)
        for (const q of P.debris.splice(0)) P.lib.disposeCarPart(q)
        P.focus(id, +a, +h, +d)
        new Function('v', 'P', 'L', js)(v, P, P.lib)
        P.renderer.render(P.scene, P.camera)
      }, [id, angle, height, dist, js])
      tiles.push(await p.screenshot())
    }
    const c = Math.min(cols, tiles.length)
    await sharp({ create: { width: c * w, height: Math.ceil(tiles.length / c) * h, channels: 3, background: '#000' } }).composite(tiles.map((input, i) => ({ input, left: (i % c) * w, top: Math.floor(i / c) * h }))).png().toFile(file)
  }, { width: w, height: h })
}
if (mode === 'sheet') await sheet(out, jobs, { cols: +(process.env.COLS || 3), w: +(process.env.W || 640), h: +(process.env.H || 400) })

if (mode === 'final') {
  const dir = new URL('../preview/out/', import.meta.url).pathname, open = 'for(const n of L.carParts(v)) L.setCarPart(v,n,1)', half = open.replace('n,1', 'n,.5')
  const D = o => `L.setCarDamage(v,${o})`, N = 'P.night();L.setCarLights(v,{head:true,brake:true,reverse:true,left:true,beacon:3})'
  const size = { w: 480, h: 320, cols: 4 }
  await withPage(PAGE, async p => { await p.evaluate(() => { preview.freeze(true); preview.overview(); preview.renderer.render(preview.scene, preview.camera) }); await p.screenshot({ path: dir + 'cars-overview.png' }) })
  await sheet(dir + 'cars-parts.png', ['pico', 'regent', 'palmetto', 'hauler', 'stallion', 'riptide', 'kestrel', 'belmonte', 'navaja', 'phantasma', 'police', 'taxi'].flatMap(i => [`${i}|40|.35|1.15|${open}`, `${i}|215|.35|1.15|${i === 'pico' ? half : open}`]), size)
  await sheet(dir + 'cars-newkinds.png', ['razor', 'marrow', 'packhorse', 'gravelback', 'bayline', 'squall', 'skipper', 'dragonfly', 'airone', 'ambulance', 'firetruck', 'swat', 'limo'].flatMap(i => [`${i}|40|.3|1.15|`, `${i}|212|.35|1.15|${open}`]), size)
  await sheet(dir + 'cars-damage.png', ['front', 'rear', 'left', 'right', 'roof'].flatMap(z => [0, 0.35, 0.7, 1].map(a => `regent|${{ front: 40, rear: 215, left: 70, right: -70, roof: 50 }[z]}|${z === 'roof' ? 0.6 : 0.3}|1.05|L.setCarPaint(v,'#3a6fd8');${D(`{${z}:${a}}`)}`)).concat([D('{glass:{windscreen:1,left:1}}'), D('{glass:{windscreen:2,left:2,right:2,rear:2}}'), D('{tyres:[true,false,true,false],dirt:.6}'), D('{front:.7,left:.5,roof:.4,burnt:true}')].map(j => `regent|42|.25|1.05|${j}`)), size)
  await sheet(dir + 'cars-lights.png', ['regent', 'police', 'taxi', 'razor', 'bayline', 'firetruck', 'swat', 'airone'].flatMap(i => [`${i}|35|.2|1.15|${N}`, `${i}|212|.2|1.15|${N}`]), size)
  await sheet(dir + 'cars-levels.png', ['regent', 'police', 'packhorse', 'marrow', 'squall', 'airone'].flatMap(i => [`${i}|40|.3|1.15|`, `${i}|40|.3|1.15|L.setCarLod(v,1)`, `${i}|40|.3|1.15|L.setCarLod(v,2)`, `${i}|40|.3|1.15|${D('{front:.8,left:.6}')};if(L.carParts(v)[0])L.setCarPart(v,L.carParts(v)[0],1);L.setCarLod(v,1)`]), size)
}
