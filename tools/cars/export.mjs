import fs from 'node:fs'
import { Document, NodeIO, Logger, Verbosity } from '@gltf-transform/core'
import sharp from 'sharp'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { meshopt, prune } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { palettePngs } from './palette.mjs'
import { toMesh } from './process.mjs'
import * as G from './geo.mjs'

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const png = await palettePngs()
export const BUDGET = { paint: 8000, trim: 5400, glass: 650, lights: 620, tyre: 900 }

function material(doc, name, tex) {
  const m = doc.createMaterial(name)
  if (name === 'paint') return m.setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0.6).setRoughnessFactor(0.35)
  if (name === 'decal') return m.setBaseColorTexture(tex.livery).setAlphaMode('BLEND').setMetallicFactor(0).setRoughnessFactor(0.4)
  if (name === 'glass') return m.setBaseColorFactor([0.02, 0.028, 0.035, 0.55]).setAlphaMode('BLEND').setMetallicFactor(0.1).setRoughnessFactor(0.06)
  m.setBaseColorTexture(tex.color).setMetallicRoughnessTexture(tex.orm).setMetallicFactor(1).setRoughnessFactor(1)
  for (const i of [m.getBaseColorTextureInfo(), m.getMetallicRoughnessTextureInfo()]) i.setMinFilter(9728).setMagFilter(9728).setWrapS(33071).setWrapT(33071)
  return m
}

// body triangles to simplified meshes, keyed by part ('' for the shell) and material
export function bodyMeshes(tris, budget = {}, prune = false, joined = false) {
  if (joined) return joinedMeshes(tris, budget)
  const sets = new Map(), total = {}
  for (const t of tris) { const k = (t.part || '') + '|' + t.group; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(t); total[t.group] = (total[t.group] || 0) + 1 }
  const owner = new Map(), locked = new Set()
  for (const [k, l] of sets) for (const t of l) for (const v of t.v) { const p = G.posKey(v.p), o = owner.get(p); if (o === undefined) owner.set(p, k); else if (o !== k) locked.add(p) }
  const out = []
  for (const [k, l] of [...sets].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
    const [part, group] = k.split('|'), cap = budget[group] ?? BUDGET[group], target = Math.max(24, Math.round(cap * l.length / total[group]))
    out.push({ part, group, mesh: toMesh(l, locked, target, { maxError: group === 'trim' ? 0.05 : 0.02, flags: prune ? (group === 'trim' ? ['Prune'] : []) : group === 'paint' ? ['LockBorder'] : [] }) })
  }
  return out
}

// Paint and the trim cut out of the same skin are thinned as one sheet, so their common border moves on both sides at once.
function joinedMeshes(tris, budget) {
  const skin = t => t.group === 'paint' || (t.group === 'trim' && t.role === 'body'), sets = new Map(), total = { paint: 0, trim: 0 }, owner = new Map(), locked = new Set(), out = []
  for (const t of tris) { const k = (t.part || '') + '|' + (skin(t) ? 'skin' : t.group); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(t); total[t.group] = (total[t.group] || 0) + 1 }
  for (const [k, l] of sets) for (const t of l) for (const v of t.v) { const p = G.posKey(v.p), o = owner.get(p); if (o === undefined) owner.set(p, k); else if (o !== k) locked.add(p) }
  const share = (g, n) => (budget[g] ?? BUDGET[g]) * n / (total[g] || 1)
  for (const [k, l] of [...sets].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
    const [part, group] = k.split('|'), n = l.filter(t => t.group === 'paint').length, target = Math.max(24, Math.round(group === 'skin' ? share('paint', n) + share('trim', l.length - n) : share(group, l.length)))
    if (group !== 'skin') { out.push({ part, group, mesh: toMesh(l, locked, target, { maxError: group === 'trim' ? 0.05 : 0.02 }) }); continue }
    const m = toMesh(l.map(t => (t.group === 'paint' ? { ...t, tone: undefined, zone: undefined } : t)), locked, target, { maxError: 0.012 })
    for (const [g, on] of [['paint', true], ['trim', false]]) {
      const re = new Map(), o = { pos: [], nor: [], uv: [], col: [], idx: [], hasColor: m.hasColor }
      for (let i = 0; i < m.idx.length; i += 3) if ((m.uv[2 * m.idx[i]] === 0) === on) for (let j = 0; j < 3; j++) { const x = m.idx[i + j]; if (!re.has(x)) { re.set(x, re.size); for (let c = 0; c < 3; c++) { o.pos.push(m.pos[3 * x + c]); o.nor.push(m.nor[3 * x + c]); o.col.push(m.col[3 * x + c]) } o.uv.push(m.uv[2 * x], m.uv[2 * x + 1]) } o.idx.push(re.get(x)) }
      if (!o.idx.length) continue
      const had = g === 'trim' && out.find(q => q.part === part && q.group === 'trim')
      if (had) append(had.mesh, o); else out.push({ part, group: g, mesh: o })
    }
  }
  // one mesh of trim a part
  const one = []
  for (const m of out) { const h = one.find(q => q.part === m.part && q.group === m.group); if (h) append(h.mesh, m.mesh); else one.push(m) }
  return one.sort((a, b) => (a.part + '|' + a.group < b.part + '|' + b.group ? -1 : 1))
}
function append(a, b) { const n = a.pos.length / 3; for (const k of ['pos', 'nor', 'uv', 'col']) for (const x of b[k]) a[k].push(x); for (const i of b.idx) a.idx.push(i + n) }

// lettering and badges: flat pieces with their own picture, never thinned
export function decalMeshes(tris) {
  const by = {}
  for (const t of tris) if (t.group === 'decal') (by[t.part || ''] ??= []).push(t)
  return Object.entries(by).map(([part, l]) => { const v = l.flatMap(t => t.v); return { part, group: 'decal', mesh: { pos: v.flatMap(q => q.p), nor: v.flatMap(q => q.n), uv: v.flatMap(q => q.uv), idx: v.map((_, i) => i) } } })
}

// nodes: [{ name, pos, rotY, shared, items: [{ group, mesh }], parent }]
export async function writeModel(id, body, parts, nodes, file) {
  const doc = new Document().setLogger(new Logger(Verbosity.ERROR)), buf = doc.createBuffer(), scene = doc.createScene(id), root = doc.createNode(id)
  scene.addChild(root)
  const tex = { color: doc.createTexture('palette').setImage(png.color).setMimeType('image/png'), orm: doc.createTexture('palette_orm').setImage(png.orm).setMimeType('image/png') }
  if (body.livery) tex.livery = doc.createTexture('livery').setImage(await sharp(body.livery).webp({ quality: 88, alphaQuality: 90 }).toBuffer()).setMimeType('image/webp')
  if (body.livery) doc.createExtension(EXTTextureWebP).setRequired(true)
  const mats = {}, mat = n => mats[n] ??= material(doc, n, tex)
  const mesh = (name, m, matName) => {
    const acc = (a, type, C = Float32Array) => doc.createAccessor().setBuffer(buf).setType(type).setArray(new C(a))
    const p = doc.createPrimitive().setIndices(acc(m.idx, 'SCALAR', m.pos.length / 3 > 65535 ? Uint32Array : Uint16Array)).setAttribute('POSITION', acc(m.pos, 'VEC3')).setAttribute('NORMAL', acc(m.nor, 'VEC3')).setMaterial(mat(matName))
    if (matName !== 'paint') p.setAttribute('TEXCOORD_0', acc(m.uv, 'VEC2'))
    if (matName === 'paint' && body.color && m.col) p.setAttribute('COLOR_0', acc(m.col, 'VEC3'))
    return doc.createMesh(name).addPrimitive(p)
  }
  const pivots = {}
  for (const [name, p] of Object.entries(parts)) root.addChild(pivots[name] = doc.createNode(name).setTranslation(p.pivot))
  for (const { part, group, mesh: m } of body.list) {
    const n = doc.createNode((part ? part + '_' : '') + group).setMesh(mesh((part ? part + '_' : '') + group, m, group))
    if (part) pivots[part].addChild(n.setTranslation(parts[part].pivot.map(x => -x)))
    else root.addChild(n)
  }
  const shared = new Map(), made = {}
  for (const nd of nodes) {
    const holder = made[nd.name] = doc.createNode(nd.name).setTranslation(nd.pos)
    if (nd.rotX) holder.setRotation([Math.sin(nd.rotX / 2), 0, 0, Math.cos(nd.rotX / 2)])
    ;(nd.parent ? made[nd.parent] : root).addChild(holder)
    nd.items.forEach((it, i) => {
      if (!shared.has(it.mesh)) shared.set(it.mesh, mesh(nd.name + '_' + it.group, it.mesh, it.group))
      const n = doc.createNode(nd.name + '_mesh' + (i || '')).setMesh(shared.get(it.mesh))
      if (nd.rotY) n.setRotation([0, 1, 0, 0])
      holder.addChild(n)
    })
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizationVolume: 'scene' }))
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const bin = await io.writeBinary(doc)
  fs.writeFileSync(file, bin)
  return bin.byteLength
}
