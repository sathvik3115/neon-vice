// What reading the shape of a vehicle costs (game/move/cars.js), per model, and how it compares with rays. tools/perf/run.sh 80 tools/perf/carshape.mjs
import { open } from './lib.mjs'
const o = await open({ quality: 'medium', hour: 13 })
console.log(JSON.stringify(await o.ev(async () => { const g = __nv.game, C = await import('/src/vehicles/CarModels.js'), M = await import('/src/game/move/cars.js'), out = {}; for (const id of ['regent', 'navaja', 'packhorse', 'bayline', 'firetruck', 'cascabel']) { await C.ensureVehicle(id); const p = g.player.pos, v = g.vehicles.spawn(id, p.x + 6, p.y + 0.2, p.z, 0); v.mission = true; await new Promise(r => setTimeout(r, 700)); M.forget?.(id); const t = performance.now(); M.topOf(v, 0); const ms = performance.now() - t; out[id] = [+ms.toFixed(1), ...[-0.9, -0.5, -0.1, 0.3, 0.6, 0.9].map(q => +M.topOf(v, q * v.halfLen).toFixed(2))]; g.vehicles.remove(v) } return out })))
await o.browser.close()
