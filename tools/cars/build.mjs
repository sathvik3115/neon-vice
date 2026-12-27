// build.mjs [ids]: every vehicle into public/cars. CARS_OUT=<folder> for a trial; JOBS=3 at once.
// Two people may build different ids at once: each vehicle has its own file in .cache/defs and only the ids named are touched in
// cars.json, under a lock. Without ids everything is made and files of nobody are removed: only for whoever owns the folder.
// The packs of the assets wave must be unpacked first (OBJ and PNG, into .cache/w): 'Bikes Pack.zip' to bikes, 'FREE 1950s Car Variety Pack.zip'
// to fifties; then in this folder: python3 pack.py load bikes fifties; python3 bikes.py; python3 fifties.py. SERVICE_DIR: the seven service vehicles.
import fs from 'node:fs'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { CARS } from './cars.config.mjs'
import { MODELS, EARLIER } from './models/index.mjs'
import { RR } from './rr.cars.mjs'
import { TRAFFIC } from './traffic.cars.mjs'
import { TCARS } from './tcars.cars.mjs'
import { PARTS } from './parts.config.mjs'
import { processCar, wheelMesh, toMesh } from './process.mjs'
import { ensureExtracted } from './source.mjs'
import { assignLamps, glassZones } from './lamps.mjs'
import * as G from './geo.mjs'
import * as extras from './extras.mjs'
import { writeLists } from './first.mjs'
import { lathe } from './models/kit.mjs'

const OUT = process.env.CARS_OUT || new URL('../../public/cars/', import.meta.url).pathname
const DEFS = new URL('./.cache/defs/', import.meta.url).pathname
const ALL = [...CARS, ...RR, ...TRAFFIC, ...TCARS, ...MODELS, ...EARLIER]
const worker = process.argv[2] === '--worker'
const only = process.argv.slice(worker ? 3 : 2)
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DEFS, { recursive: true })
if (!worker) { await buildParallel(); process.exit(0) }

async function buildParallel() {
  for (const c of [...CARS, ...RR, ...TRAFFIC, ...TCARS]) if (!only.length || only.includes(c.id)) for (const i of [c.body, c.detail, ...(c.extra || []), ...c.shared]) if (i != null) ensureExtracted(c.pack, [`model_${i}.obj`])
  const ids = ALL.map(c => c.id).filter(id => !only.length || only.includes(id)), queue = [...ids]
  const run = id => new Promise((ok, no) => spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', id], { stdio: 'inherit', env: { ...process.env, PALETTE: ((c) => (c.auto || c.src?.paint || c.src?.look || c.fresh ? '' : '30'))(ALL.find(c => c.id === id)) } }).on('exit', c => c ? no(new Error(`${id} failed`)) : ok()))
  await Promise.all(Array.from({ length: Math.max(1, Math.min(+process.env.JOBS || 3, os.cpus().length - 2)) }, async () => { while (queue.length) await run(queue.shift()) }))
  const all = ids.map(id => JSON.parse(fs.readFileSync(DEFS + id + '.json'))), isOld = a => a.def.file.startsWith('old-')
  if (!only.length) for (const f of fs.readdirSync(OUT)) if (f.endsWith('.glb') && !ALL.some(c => c.id + '.glb' === f)) fs.rmSync(OUT + f)
  const lock = OUT + '.cars.lock'
  for (let i = 0; ; i++) try { fs.mkdirSync(lock); break } catch { if (i > 100) fs.rmSync(lock, { recursive: true, force: true }); await new Promise(r => setTimeout(r, 100)) }
  try {
    for (const [name, mine] of [['cars.json', all.filter(a => !isOld(a))], ['old.json', all.filter(isOld)]]) {
      const was = fs.existsSync(OUT + name) ? JSON.parse(fs.readFileSync(OUT + name)) : [], by = new Map([...(only.length ? was : []), ...mine.map(a => a.def)].map(d => [d.file, d]))
      // in the order of the tables; what this copy of them does not know stays at the end
      const order = d => { const i = ALL.findIndex(c => c.id + '.glb' === d.file); return i < 0 ? 1e9 : i }
      const list = [...by.values()].sort((a, b) => order(a) - order(b))
      if (name === 'cars.json') writeLists(OUT, list); else { fs.writeFileSync(OUT + '.' + name + '.tmp', JSON.stringify(list, null, 1)); fs.renameSync(OUT + '.' + name + '.tmp', OUT + name) }
    }
  } finally { fs.rmSync(lock, { recursive: true, force: true }) }
  console.table(all.map(a => a.stats))
}

const { bodyMeshes, decalMeshes, writeModel, BUDGET } = await import('./export.mjs')
const { lodMeshes } = await import('./lod.mjs')
const r3 = x => +x.toFixed(3)
const R3 = a => a.map(r3)
const T = m => m.idx.length / 3

async function save(cfg, tris, parts, nodes, def, stats, livery) {
  tris = assignLamps(tris, cfg.lamps)
  glassZones(tris)
  const lods = lodMeshes(cfg, tris, nodes, def)
  const list = [...bodyMeshes(tris.filter(t => t.group !== 'decal'), cfg.budget, cfg.prune, !!(cfg.auto || cfg.neat)), ...decalMeshes(tris), ...lods.list], color = tris.some(t => t.color)
  for (let i = list.length; i--;) if (!list[i].mesh.idx.length) list.splice(i, 1)
  // measured on what is really drawn: thinning can take a tail pipe or an aerial away
  if ((cfg.class === 'classic' || cfg.auto)) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const { group, mesh } of list) if (!group.startsWith('lod')) for (let i = 0; i < mesh.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], mesh.pos[i]); hi[i % 3] = Math.max(hi[i % 3], mesh.pos[i]) } Object.assign(def, { length: r3(hi[2] - lo[2]), width: r3(hi[0] - lo[0]), height: r3(hi[1]) }) }
  const file = OUT + cfg.id + '.glb', bytes = await writeModel(cfg.id, { list, color, livery }, parts, nodes, file + '.tmp')
  fs.renameSync(file + '.tmp', file)
  const by = {}; let n = 0
  for (const { group, part, mesh } of list) { if (group.startsWith('lod')) { by[group] = (by[group] || 0) + T(mesh); continue } n += T(mesh); by[group] = (by[group] || 0) + T(mesh); if (part) by.parts = (by.parts || 0) + T(mesh) }
  for (const nd of nodes) for (const it of nd.items) n += T(it.mesh)
  if (Object.keys(parts).length) def.parts = Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, { pivot: R3(p.pivot), axis: p.axis, angle: r3(p.angle), ...(p.scale ? { scale: p.scale } : {}), ...(p.pair ? { pair: p.pair } : {}) }]))
  const xs = tris.filter(t => t.group === 'paint' || t.role === 'body').flatMap(t => t.v.map(v => Math.abs(v.p[0]))).sort((a, b) => a - b)
  if (cfg.width) def.width = cfg.width // the tyres stand out
  def.bodyWidth ??= cfg.kind === 'bike' ? def.width : r3(Math.min(def.width, 2 * (cfg.make && cfg.kind !== 'heli' ? Math.max(...tris.filter(t => t.role === 'body').map(t => Math.abs(G.centroid(t)[0]))) : xs[Math.floor(xs.length * 0.97)])))
  fs.writeFileSync(DEFS + cfg.id + '.json', JSON.stringify({ def, stats: { id: cfg.id, kB: Math.round(bytes / 1024), tris: n, ...by, ...stats } }))
}

const common = cfg => ({
  id: cfg.as || cfg.id, name: cfg.name, kind: cfg.kind || 'car', class: cfg.class, file: cfg.id + '.glb',
  ...(cfg.variant && !cfg.service ? { variant: cfg.variant } : {}), ...(cfg.service ? { service: cfg.service } : {}), ...(cfg.group ? { group: cfg.group } : {}),
})
const handling = cfg => ({ mass: cfg.mass, topSpeed: cfg.topSpeed, accel: cfg.accel, grip: cfg.grip, colors: cfg.colors, ...(cfg.price ? { price: cfg.price } : {}), ...(cfg.mix !== undefined ? { mix: cfg.mix } : {}) })

async function buildCar(cfg) {
  const res = await processCar({ ...cfg, parts: cfg.parts || PARTS[cfg.id] }, extras)
  let F = wheelMesh(res, 'fl', cfg.rim), R = cfg.sameWheels ? F : wheelMesh(res, 'rl', cfg.rim)
  if (cfg.frontWheel) { const k = res.wheels.fl.r / res.wheels.rl.r; F = wheelMesh(res, cfg.frontWheel, cfg.rim).map(t => ({ ...t, v: t.v.map(v => G.vert(v.p.map(x => x * k), v.n, v.uv)) })) }
  if (cfg.bodyWheels === true && !cfg.wheelsFrom) { // the discs of the file say nothing: a tyre with a dished steel wheel
    const make = w => { const r = w.r, h = Math.min(w.w, r * 0.62) / 2, q = r * 0.58; return lathe([[-h * 0.8, q, 'rubber'], [-h, q + (r - q) * 0.4, 'rubber'], [-h * 0.8, r * 0.985, 'rubber'], [0, r, 'rubber'], [h * 0.8, r * 0.985, 'rubber'], [h, q + (r - q) * 0.5, 'rubber'], [h * 0.86, q, 'steel'], [h * 0.35, q * 0.86, 'steel'], [h * 0.2, q * 0.5, 'iron'], [h * 0.55, q * 0.34, 'steel'], [h * 0.6, 0.001]], 22, { group: 'tyre', tone: 'rubber' }, { crease: 0.5 }).map(t => ({ ...t, group: 'tyre' })) }
    F = make(res.wheels.fl); R = make(res.wheels.rl)
  }
  if (cfg.wheelsFrom) {
    const donor = await processCar(CARS.find(c => c.id === cfg.wheelsFrom), extras), k = res.wheels.fl.r / donor.wheels.fl.r
    const rs = l => l.map(t => ({ ...t, v: t.v.map(v => G.vert(v.p.map(x => x * k), v.n, v.uv)) }))
    F = rs(wheelMesh(donor, 'fl')); R = rs(wheelMesh(donor, 'rl'))
  }
  res.roofY = z => { let y = 0; for (const t of res.tris) if (!t.part && (t.group === 'paint' || t.group === 'glass')) for (const v of t.v) if (Math.abs(v.p[2] - z) < 0.2 && Math.abs(v.p[0]) < 0.35) y = Math.max(y, v.p[1]); return y }
  const b = G.bounds(res.tris), H = b.mx[1]
  if (cfg.variant) extras[cfg.variant](res)
  const wf = toMesh(F, null, BUDGET.tyre, { maxError: 0.05 }), wr = toMesh(R, null, BUDGET.tyre, { maxError: 0.05 })
  const pos = Object.fromEntries(Object.entries(res.wheels).map(([k, w]) => [k, R3(cfg.auto && w.c[1] - w.r > 0.02 ? [w.c[0], w.r, w.c[2]] : w.c)])) // some hang above the road in the file
  for (const [a, q] of [['fl', 'fr'], ['rl', 'rr']]) { const x = r3((pos[a][0] - pos[q][0]) / 2), y = r3((pos[a][1] + pos[q][1]) / 2), z = r3((pos[a][2] + pos[q][2]) / 2); pos[a] = [x, y, z]; pos[q] = [-x, y, z] }
  const nodes = ['fl', 'fr', 'rl', 'rr'].map(k => ({ name: 'wheel_' + k, pos: pos[k], rotY: k[1] === 'r', items: [{ group: 'tyre', mesh: k[0] === 'f' ? wf : wr }] }))
  if (!cfg.hip) { // from the doors: people sit at the rear edge of theirs
    const d = res.found?.info.door_f, four = cfg.auto?.doors === 4, y = Math.max(0.24, 0.56 * res.H - 0.28)
    cfg.hip = [y, d ? d.mn[2] + (four ? 0.1 : 0.34) : -0.3]
    if (four) cfg.rearHip = [y + 0.02, Math.max(cfg.hip[1] - 0.88, pos.rl[2] + 0.25)]
  }
  const follow = {}
  for (const w of res.more || []) { const l = w.c[0] > 0, k = 'x' + nodes.length + (l ? 'l' : 'r'); follow[k] = l ? 'rl' : 'rr'; nodes.push({ name: 'wheel_' + k, pos: R3([w.c[0], pos.rl[1], w.c[2]]), rotY: !l, items: [{ group: 'tyre', mesh: wr }] }) }
  const hip = cfg.hip, sx = cfg.seatX || Math.min(0.38, b.s[0] * 0.19), seats = [[sx, r3(hip[0]), hip[1]], [-sx, r3(hip[0]), hip[1]]]
  if (cfg.rearHip) for (const x of [sx, -sx]) seats.push([x, r3(cfg.rearHip[0]), cfg.rearHip[1]])
  const bays = Object.values(res.parts).map(p => p.bay).filter(Boolean)
  const def = {
    ...common(cfg), length: r3(b.s[2]), width: r3(b.s[0]), height: r3(H), wheelRadius: r3(res.wheels.fl.r), wheelBase: r3(pos.fl[2] - pos.rl[2]), track: r3(pos.fl[0] * 2),
    wheels: pos, seats, doorSide: [r3(b.s[0] / 2 + 0.45), r3(hip[1] + 0.15)], engine: R3(bays[0] || [0, H * 0.5, b.mx[2] * 0.75]), ...handling(cfg), ...(Object.keys(follow).length ? { follow } : {}),
  }
  await save(cfg, res.tris, res.parts, nodes, def, { w: T(wf) + T(wr), src: res.before })
}

const cfg = ALL.find(c => c.id === only[0])
if (cfg.make) {
  const m = await cfg.make(cfg)
  if (m.lodExtra) cfg.lodExtra = m.lodExtra
  await save(cfg, m.tris, m.parts || {}, m.nodes, { ...common(cfg), ...m.def, ...handling(cfg) }, {}, m.livery)
} else await buildCar(cfg)
