// nose.mjs ids...: loose pieces on the centre line at both ends, for emblems
import * as G from './geo.mjs'
import { RAW } from './rr.cars.mjs'
process.env.NOSE = '1'
const { processCar } = await import('./process.mjs')
for (const id of process.argv.slice(2)) {
  const r = await processCar(RAW.find(c => c.id === id)), L = r.cfg.length, seen = new Set()
  console.log(id, 'H', r.H.toFixed(2))
  for (const t of r.raw) { const b = t.comp; if (!b || seen.has(b)) continue; seen.add(b); if (Math.abs(b.c[2]) > L * 0.36 && Math.abs(b.c[0]) < 0.12 && Math.max(b.s[0], b.s[1]) > 0.05 && b.s[0] < 0.7 && b.s[1] < 0.5) console.log('  ', t.role, t.compTris, 'c', b.c.map(x => x.toFixed(2)).join(), 's', b.s.map(x => x.toFixed(2)).join()) }
}
