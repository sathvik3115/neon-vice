import fs from 'node:fs'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO, Logger, Verbosity } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { CARS } from './cars.config.mjs'
import { processCar, wheelMesh, toMesh } from './process.mjs'
import { ensureExtracted } from './source.mjs'
import { palettePngs } from './palette.mjs'
import * as G from './geo.mjs'
import * as extras from './extras.mjs'

const OUT = new URL('../../public/cars/', import.meta.url).pathname
const DEFS = new URL('./.cache/defs/', import.meta.url).pathname
const worker = process.argv[2] === '--worker'
const only = process.argv.slice(worker ? 3 : 2)
if (!worker && !only.length) { fs.rmSync(OUT, { recursive: true, force: true }); fs.rmSync(DEFS, { recursive: true, force: true }) }
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DEFS, { recursive: true })
if (!worker) { await buildParallel(); process.exit(0) }

async function buildParallel() {
  for (const c of CARS) for (const i of [c.body, c.detail, ...(c.extra || []), ...c.shared]) if (i != null) ensureExtracted(c.pack, [`model_${i}.obj`])
  const ids = CARS.map(c => c.id).filter(id => !only.length || only.includes(id)), queue = [...ids]
  const run = id => new Promise((ok, no) => spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', id], { stdio: 'inherit' }).on('exit', c => c ? no(new Error(`${id} failed`)) : ok()))
  await Promise.all(Array.from({ length: Math.max(2, Math.min(8, os.cpus().length - 2)) }, async () => { while (queue.length) await run(queue.shift()) }))
  const all = CARS.map(c => DEFS + c.id + '.json').filter(f => fs.existsSync(f)).map(f => JSON.parse(fs.readFileSync(f)))
  fs.writeFileSync(OUT + 'cars.json', JSON.stringify(all.map(a => a.def), null, 1))
  console.table(all.filter(a => ids.includes(a.def.id)).map(a => a.stats))
}
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const png = await palettePngs()
const r3 = x => +x.toFixed(3)
const BUDGET = { paint: 9500, trim: 5200, glass: 700, lights_front: 260, lights_rear: 260, tyre: 950 }

function material(doc, name, tex) {
  const m = doc.createMaterial(name)
  if (name === 'paint') return m.setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0.6).setRoughnessFactor(0.35)
  if (name === 'glass') return m.setBaseColorFactor([0.02, 0.028, 0.035, 0.55]).setAlphaMode('BLEND').setMetallicFactor(0.1).setRoughnessFactor(0.06)
  m.setBaseColorTexture(tex.color).setMetallicRoughnessTexture(tex.orm).setMetallicFactor(1).setRoughnessFactor(1)
  for (const i of [m.getBaseColorTextureInfo(), m.getMetallicRoughnessTextureInfo()]) i.setMinFilter(9728).setMagFilter(9728).setWrapS(33071).setWrapT(33071)
  return m
}

async function exportCar(res, meshes, wheelNodes) {
  const doc = new Document().setLogger(new Logger(Verbosity.ERROR)), buf = doc.createBuffer(), scene = doc.createScene(res.cfg.id), root = doc.createNode(res.cfg.id)
  scene.addChild(root)
  const tex = { color: doc.createTexture('palette').setImage(png.color).setMimeType('image/png'), orm: doc.createTexture('palette_orm').setImage(png.orm).setMimeType('image/png') }
  const mats = {}, mat = n => mats[n] ??= material(doc, n, tex)
  const mesh = (name, m, matName) => {
    const acc = (a, type, C = Float32Array) => doc.createAccessor().setBuffer(buf).setType(type).setArray(new C(a))
    const p = doc.createPrimitive().setIndices(acc(m.idx, 'SCALAR', m.pos.length / 3 > 65535 ? Uint32Array : Uint16Array)).setAttribute('POSITION', acc(m.pos, 'VEC3')).setAttribute('NORMAL', acc(m.nor, 'VEC3')).setMaterial(mat(matName))
    if (matName !== 'paint' && matName !== 'glass') p.setAttribute('TEXCOORD_0', acc(m.uv, 'VEC2'))
    if (m.hasColor) p.setAttribute('COLOR_0', acc(m.col, 'VEC3'))
    return doc.createMesh(name).addPrimitive(p)
  }
  for (const [name, m] of Object.entries(meshes)) root.addChild(doc.createNode(name).setMesh(mesh(name, m, name.startsWith('lights') || name.startsWith('beacon') ? 'lights' : name)))
  const shared = { f: mesh('wheel_front', wheelNodes.front, 'tyre'), r: mesh('wheel_rear', wheelNodes.rear, 'tyre') }
  for (const k of ['fl', 'fr', 'rl', 'rr']) {
    const geo = doc.createNode(`wheel_${k}_mesh`).setMesh(shared[k[0]])
    if (k[1] === 'r') geo.setRotation([0, 1, 0, 0])
    root.addChild(doc.createNode(`wheel_${k}`).setTranslation(wheelNodes.pos[k]).addChild(geo))
  }
  await doc.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const bin = await io.writeBinary(doc)
  fs.writeFileSync(OUT + res.cfg.id + '.glb', bin)
  return bin.byteLength
}

const needed = CARS.filter(c => !only.length || only.includes(c.id))
const donorIds = new Set(needed.map(c => c.wheelsFrom).filter(Boolean))
const order = CARS.filter(c => needed.includes(c) || donorIds.has(c.id)).sort((a, b) => !!a.wheelsFrom - !!b.wheelsFrom)
const wheelSets = {}

for (const cfg of order) {
  const res = await processCar(cfg, extras)
  const front = wheelMesh(res, 'fl', cfg.rim), rear = wheelMesh(res, 'rl', cfg.rim)
  wheelSets[cfg.id] = { front, rear, r: res.wheels.fl.r }
  if (!needed.includes(cfg)) continue
  let F = front, R = rear
  if (cfg.wheelsFrom) {
    const d = wheelSets[cfg.wheelsFrom], k = res.wheels.fl.r / d.r
    const rs = l => l.map(t => ({ ...t, v: t.v.map(v => G.vert(v.p.map(x => x * k), v.n, v.uv)) }))
    F = rs(d.front); R = rs(d.rear)
  }
  res.roofY = z => { let y = 0; for (const t of res.tris) if (t.group === 'paint' || t.group === 'glass') for (const v of t.v) if (Math.abs(v.p[2] - z) < 0.2 && Math.abs(v.p[0]) < 0.35) y = Math.max(y, v.p[1]); return y }
  const bodyTris = res.tris
  if (cfg.variant) extras[cfg.variant](res)

  const groups = {}
  for (const t of res.tris) (groups[t.group] ??= []).push(t)
  const owner = new Map(), locked = new Set()
  for (const g in groups) for (const t of groups[g]) for (const v of t.v) { const k = G.posKey(v.p), o = owner.get(k); if (o === undefined) owner.set(k, g); else if (o !== g) locked.add(k) }
  const meshes = {}
  for (const g of ['paint', 'trim', 'glass', 'lights_front', 'lights_rear', 'beacon_red', 'beacon_blue', 'beacon_taxi']) if (groups[g]) meshes[g] = toMesh(groups[g], locked, (cfg.budget || {})[g] || BUDGET[g] || 200, { maxError: g === 'trim' ? 0.05 : 0.02, flags: g === 'paint' ? ['LockBorder'] : [] })
  const wf = toMesh(F, null, BUDGET.tyre, { maxError: 0.05 }), wr = toMesh(R, null, BUDGET.tyre, { maxError: 0.05 })
  const pos = Object.fromEntries(Object.entries(res.wheels).map(([k, w]) => [k, w.c.map(r3)]))
  for (const [a, b] of [['fl', 'fr'], ['rl', 'rr']]) { const x = r3((pos[a][0] - pos[b][0]) / 2), y = r3((pos[a][1] + pos[b][1]) / 2), z = r3((pos[a][2] + pos[b][2]) / 2); pos[a] = [x, y, z]; pos[b] = [-x, y, z] }
  const bytes = await exportCar(res, meshes, { front: wf, rear: wr, pos })
  const T = m => m.idx.length / 3
  const tri = Object.values(meshes).reduce((s, m) => s + T(m), 0) + 2 * T(wf) + 2 * T(wr)

  const b = G.bounds(bodyTris), H = b.mx[1], hip = cfg.hip || [H * 0.36, -0.1], sx = cfg.seatX || 0.36
  const seats = [[sx, r3(hip[0]), hip[1]], [-sx, r3(hip[0]), hip[1]]]
  if (cfg.rearHip) for (const x of [sx, -sx]) seats.push([x, r3(cfg.rearHip[0]), cfg.rearHip[1]])
  const def = {
    id: cfg.id, name: cfg.name, class: cfg.class, file: cfg.id + '.glb', ...(cfg.variant ? { variant: cfg.variant } : {}),
    length: r3(b.s[2]), width: r3(b.s[0]), height: r3(H), wheelRadius: r3(res.wheels.fl.r), wheelBase: r3(pos.fl[2] - pos.rl[2]), track: r3(pos.fl[0] * 2),
    wheels: pos, seats, doorSide: [r3(b.s[0] / 2 + 0.45), r3(hip[1] + 0.15)],
    mass: cfg.mass, topSpeed: cfg.topSpeed, accel: cfg.accel, grip: cfg.grip, colors: cfg.colors,
  }
  const stats = { id: cfg.id, kB: Math.round(bytes / 1024), tris: tri, ...Object.fromEntries(Object.entries(meshes).map(([k, m]) => [k.replace('lights', 'L').replace('beacon', 'B'), T(m)])), wF: T(wf), wR: T(wr), src: res.before, flips: res.flips }
  fs.writeFileSync(DEFS + cfg.id + '.json', JSON.stringify({ def, stats }))
}
