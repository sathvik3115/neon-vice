// build.mjs [ids]: every vehicle into public/cars. CARS_OUT=<folder> for a trial; JOBS=3 at once.
// The packs of the assets wave must be unpacked first (OBJ and PNG, into .cache/w): 'Bikes Pack.zip' to bikes, 'FREE 1950s Car Variety Pack.zip'
// to fifties; then in this folder: python3 pack.py load bikes fifties; python3 bikes.py; python3 fifties.py. SERVICE_DIR: the seven service vehicles.
import fs from 'node:fs'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { CARS } from './cars.config.mjs'
import { MODELS, EARLIER } from './models/index.mjs'
import { PARTS } from './parts.config.mjs'
import { processCar, wheelMesh, toMesh } from './process.mjs'
import { ensureExtracted } from './source.mjs'
import { assignLamps, glassZones } from './lamps.mjs'
import * as G from './geo.mjs'
import * as extras from './extras.mjs'

const OUT = process.env.CARS_OUT || new URL('../../public/cars/', import.meta.url).pathname
const DEFS = new URL('./.cache/defs/', import.meta.url).pathname
const ALL = [...CARS, ...MODELS, ...EARLIER]
const worker = process.argv[2] === '--worker'
const only = process.argv.slice(worker ? 3 : 2)
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DEFS, { recursive: true })
if (!worker) { await buildParallel(); process.exit(0) }

async function buildParallel() {
  for (const c of CARS) for (const i of [c.body, c.detail, ...(c.extra || []), ...c.shared]) if (i != null) ensureExtracted(c.pack, [`model_${i}.obj`])
  const ids = ALL.map(c => c.id).filter(id => !only.length || only.includes(id)), queue = [...ids]
  const run = id => new Promise((ok, no) => spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', id], { stdio: 'inherit', env: { ...process.env, PALETTE: ALL.find(c => c.id === id).src?.paint || ALL.find(c => c.id === id).src?.look ? '' : '30' } }).on('exit', c => c ? no(new Error(`${id} failed`)) : ok()))
  await Promise.all(Array.from({ length: Math.max(1, Math.min(+process.env.JOBS || 3, os.cpus().length - 2)) }, async () => { while (queue.length) await run(queue.shift()) }))
  const all = ALL.map(c => DEFS + c.id + '.json').filter(f => fs.existsSync(f)).map(f => JSON.parse(fs.readFileSync(f)))
  if (!only.length) for (const f of fs.readdirSync(OUT)) if (f.endsWith('.glb') && !ALL.some(c => c.id + '.glb' === f)) fs.rmSync(OUT + f)
  const write = (name, list) => { fs.writeFileSync(OUT + '.cars.tmp', JSON.stringify(list, null, 1)); fs.renameSync(OUT + '.cars.tmp', OUT + name) }, isOld = a => a.def.file.startsWith('old-')
  write('cars.json', all.filter(a => !isOld(a)).map(a => a.def)); write('old.json', all.filter(isOld).map(a => a.def))
  console.table(all.filter(a => ids.includes(a.def.file.slice(0, -4))).map(a => a.stats))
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
  const list = [...bodyMeshes(tris.filter(t => t.group !== 'decal'), cfg.budget, cfg.prune), ...decalMeshes(tris), ...lods.list], color = tris.some(t => t.color)
  for (let i = list.length; i--;) if (!list[i].mesh.idx.length) list.splice(i, 1)
  // measured on what is really drawn: thinning can take a tail pipe or an aerial away
  if (cfg.class === 'classic') { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const { group, mesh } of list) if (!group.startsWith('lod')) for (let i = 0; i < mesh.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], mesh.pos[i]); hi[i % 3] = Math.max(hi[i % 3], mesh.pos[i]) } Object.assign(def, { length: r3(hi[2] - lo[2]), width: r3(hi[0] - lo[0]), height: r3(hi[1]) }) }
  const file = OUT + cfg.id + '.glb', bytes = await writeModel(cfg.id, { list, color, livery }, parts, nodes, file + '.tmp')
  fs.renameSync(file + '.tmp', file)
  const by = {}; let n = 0
  for (const { group, part, mesh } of list) { if (group.startsWith('lod')) { by[group] = (by[group] || 0) + T(mesh); continue } n += T(mesh); by[group] = (by[group] || 0) + T(mesh); if (part) by.parts = (by.parts || 0) + T(mesh) }
  for (const nd of nodes) for (const it of nd.items) n += T(it.mesh)
  if (Object.keys(parts).length) def.parts = Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, { pivot: R3(p.pivot), axis: p.axis, angle: r3(p.angle), ...(p.scale ? { scale: p.scale } : {}), ...(p.pair ? { pair: p.pair } : {}) }]))
  const xs = tris.filter(t => t.group === 'paint' || t.role === 'body').flatMap(t => t.v.map(v => Math.abs(v.p[0]))).sort((a, b) => a - b)
  def.bodyWidth ??= cfg.kind === 'bike' ? def.width : r3(Math.min(def.width, 2 * (cfg.make && cfg.kind !== 'heli' ? Math.max(...tris.filter(t => t.role === 'body').map(t => Math.abs(G.centroid(t)[0]))) : xs[Math.floor(xs.length * 0.97)])))
  fs.writeFileSync(DEFS + cfg.id + '.json', JSON.stringify({ def, stats: { id: cfg.id, kB: Math.round(bytes / 1024), tris: n, ...by, ...stats } }))
}

const common = cfg => ({
  id: cfg.as || cfg.id, name: cfg.name, kind: cfg.kind || 'car', class: cfg.class, file: cfg.id + '.glb',
  ...(cfg.variant && !cfg.service ? { variant: cfg.variant } : {}), ...(cfg.service ? { service: cfg.service } : {}), ...(cfg.group ? { group: cfg.group } : {}),
})
const handling = cfg => ({ mass: cfg.mass, topSpeed: cfg.topSpeed, accel: cfg.accel, grip: cfg.grip, colors: cfg.colors })

async function buildCar(cfg) {
  const res = await processCar({ ...cfg, parts: PARTS[cfg.id] }, extras)
  let F = wheelMesh(res, 'fl', cfg.rim), R = wheelMesh(res, 'rl', cfg.rim)
  if (cfg.wheelsFrom) {
    const donor = await processCar(CARS.find(c => c.id === cfg.wheelsFrom), extras), k = res.wheels.fl.r / donor.wheels.fl.r
    const rs = l => l.map(t => ({ ...t, v: t.v.map(v => G.vert(v.p.map(x => x * k), v.n, v.uv)) }))
    F = rs(wheelMesh(donor, 'fl')); R = rs(wheelMesh(donor, 'rl'))
  }
  res.roofY = z => { let y = 0; for (const t of res.tris) if (!t.part && (t.group === 'paint' || t.group === 'glass')) for (const v of t.v) if (Math.abs(v.p[2] - z) < 0.2 && Math.abs(v.p[0]) < 0.35) y = Math.max(y, v.p[1]); return y }
  const b = G.bounds(res.tris), H = b.mx[1]
  if (cfg.variant) extras[cfg.variant](res)
  const wf = toMesh(F, null, BUDGET.tyre, { maxError: 0.05 }), wr = toMesh(R, null, BUDGET.tyre, { maxError: 0.05 })
  const pos = Object.fromEntries(Object.entries(res.wheels).map(([k, w]) => [k, R3(w.c)]))
  for (const [a, q] of [['fl', 'fr'], ['rl', 'rr']]) { const x = r3((pos[a][0] - pos[q][0]) / 2), y = r3((pos[a][1] + pos[q][1]) / 2), z = r3((pos[a][2] + pos[q][2]) / 2); pos[a] = [x, y, z]; pos[q] = [-x, y, z] }
  const nodes = ['fl', 'fr', 'rl', 'rr'].map(k => ({ name: 'wheel_' + k, pos: pos[k], rotY: k[1] === 'r', items: [{ group: 'tyre', mesh: k[0] === 'f' ? wf : wr }] }))
  const hip = cfg.hip, sx = cfg.seatX || 0.36, seats = [[sx, r3(hip[0]), hip[1]], [-sx, r3(hip[0]), hip[1]]]
  if (cfg.rearHip) for (const x of [sx, -sx]) seats.push([x, r3(cfg.rearHip[0]), cfg.rearHip[1]])
  const bays = Object.values(res.parts).map(p => p.bay).filter(Boolean)
  const def = {
    ...common(cfg), length: r3(b.s[2]), width: r3(b.s[0]), height: r3(H), wheelRadius: r3(res.wheels.fl.r), wheelBase: r3(pos.fl[2] - pos.rl[2]), track: r3(pos.fl[0] * 2),
    wheels: pos, seats, doorSide: [r3(b.s[0] / 2 + 0.45), r3(hip[1] + 0.15)], engine: R3(bays[0] || [0, H * 0.5, b.mx[2] * 0.75]), ...handling(cfg),
  }
  await save(cfg, res.tris, res.parts, nodes, def, { w: T(wf) + T(wr), src: res.before })
}

const cfg = ALL.find(c => c.id === only[0])
if (cfg.make) {
  const m = await cfg.make(cfg)
  if (m.lodExtra) cfg.lodExtra = m.lodExtra
  await save(cfg, m.tris, m.parts || {}, m.nodes, { ...common(cfg), ...m.def, ...handling(cfg) }, {}, m.livery)
} else await buildCar(cfg)
