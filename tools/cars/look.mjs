// look.mjs <folder> [ids]: outlines only, a picture for each car
import * as G from './geo.mjs'
import { RAW } from './rr.cars.mjs'
process.env.CARS_LOOK = process.argv[2] + '/'; process.env.CARS_LOOK_ONLY = '1'
const { processCar } = await import('./process.mjs'), { loadObj } = await import('./source.mjs'), ids = process.argv.slice(3)
for (const c of RAW) if (!ids.length || ids.includes(c.id)) try {
  let length = c.length
  if (!length) { const v = loadObj(c.pack, c.body).v; let a = [1e9, 1e9], b = [-1e9, -1e9]; for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 2; k++) { a[k] = Math.min(a[k], v[i + k]); b[k] = Math.max(b[k], v[i + k]) } length = +(0.3 * Math.max(b[0] - a[0], b[1] - a[1])).toFixed(2) }
  const r = await processCar({ ...c, length }), w = r.wheels
  console.log(c.id.padEnd(10), 'L', length, 'H', r.H.toFixed(2), 'base', (w.fl.c[2] - w.rl.c[2]).toFixed(2), 'r', w.fl.r.toFixed(2), w.rl.r.toFixed(2), Object.entries(r.found.info).map(([k, b]) => `${k} ${b.mn[2].toFixed(2)}..${b.mx[2].toFixed(2)}`).join('  '))
} catch (e) { console.log(c.id, 'FAILED', e.message) }
