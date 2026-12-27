// Weapons of 'Weapons Pack Lowpoly Pro.zip' into public/weapons/{core,more}.glb and src/chars/weaponIcons.js. Run cut.py first.
import fs from 'node:fs'
import { Document, NodeIO, Logger, Verbosity } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'
import * as G from '../cars/geo.mjs'
import { smooth } from '../cars/models/kit.mjs'
import { inside } from '../cars/models/service.mjs'
import { MATERIALS, WEAPONS, CORE, ICONS } from './config.mjs'
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const here = new URL('.', import.meta.url).pathname, OUT = here + '../../public/weapons/', W = here + '../cars/.cache/w/', c = new THREE.Color()

function load(n) {
  const b = fs.readFileSync(`${W}pieces/${n}.bin`), N = b.readInt32LE(0), out = []
  for (let i = 0; i < N; i++) { const v = [0, 1, 2].map(k => G.vert([0, 1, 2].map(j => b.readFloatLE(4 + (i * 9 + k * 3 + j) * 4)), [0, 0, 0])); if (G.len(G.areaVec({ v })) > 1e-10) out.push({ v, piece: b.readInt32LE(4 + N * 36 + i * 4) }) }
  return out
}
function make(id) {
  const w = WEAPONS[id], k = w.k || 1, raw = load(w.n), all = G.bounds(raw), tall = all.s[1] > all.s[2] * 1.4 && !['pistol', 'smg', 'revolver', 'heavy', 'service'].includes(id)
  inside(raw, { loose: true, eps: 0.0006, trust: () => false })
  const at = tall ? [0, w.at[0] / 100, w.at[1] / 100] : [0, w.at[1] / 100, w.at[0] / 100]
  const ax = q => (q === 'y') === tall ? 2 : 1
  let tris = raw.filter(t => t.near !== 0)
  for (const [q, h] of w.cut || []) tris = tris.flatMap(t => {
    const a = ax(q), d = t.v.map(v => v.p[a] - h / 100), i = d.findIndex((x, i) => x > 0 !== d[(i + 1) % 3] > 0 && x > 0 !== d[(i + 2) % 3] > 0)
    if (i < 0 || Math.abs(d[i]) < 1e-5) return [t]
    const [A, B, C] = [0, 1, 2].map(j => t.v[(i + j) % 3]), at = (V, W, x, y) => G.vert(V.p.map((c, k) => c + (W.p[k] - c) * x / (x - y)), V.n), p = at(A, B, d[i], d[(i + 1) % 3]), r = at(A, C, d[i], d[(i + 2) % 3])
    return [[A, p, r], [p, B, C], [p, C, r]].map(v => ({ v, piece: t.piece })).filter(t => G.len(G.areaVec(t)) > 1e-10)
  })
  tris = tris.map(t => {
    const m = G.centroid(t), z = (tall ? m[1] : m[2]) * 100, y = (tall ? m[2] : m[1]) * 100, mat = (typeof w.paint === 'function' ? w.paint(t.piece, z, y) : w.paint[t.piece]) || w.base
    return { mat, v: t.v.map(v => { let p = G.sub(v.p, at).map(x => x * k); if (w.turn === 1) p = [p[2], p[1], -p[0]]; if (w.turn === 2) p = [-p[0], p[2], p[1]]; return G.vert(p, v.n) }) }
  })
  tris = smooth(tris, 0.6)
  // welded by place, direction and colour; thinned as a whole
  const map = new Map(), P = [], A = [], M = [], idx = [], mats = Object.keys(MATERIALS)
  for (const t of tris) for (const v of t.v) { const key = v.p.map(x => x.toFixed(5)).join() + v.n.map(x => Math.round(x * 12)).join() + t.mat; let i = map.get(key); if (i === undefined) { i = map.size; map.set(key, i); P.push(...v.p); A.push(...v.n, mats.indexOf(t.mat)); M.push(t.mat) } idx.push(i) }
  const pos = new Float32Array(P), att = new Float32Array(A)
  let I = new Uint32Array(idx), e = 0.002
  while (I.length > w.tris * 3 && e < 0.06) { I = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), pos, 3, att, 4, [0.25, 0.25, 0.25, 4], null, w.tris * 3, e, ['Prune'])[0]; e *= 1.5 }
  const re = new Map(), o = { pos: [], nor: [], col: [], idx: [] }
  for (const i of I) { if (!re.has(i)) { re.set(i, re.size); o.pos.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); o.nor.push(A[4 * i], A[4 * i + 1], A[4 * i + 2]); const [hex, rough] = MATERIALS[M[i]]; c.set(hex); o.col.push(c.r, c.g, c.b, rough) } o.idx.push(re.get(i)) }
  const top = Math.max(...o.pos.filter((_, i) => i % 3 === (w.bore || w.turn === 2 ? 2 : 1))), r3 = x => +x.toFixed(3), pt = p => p && [0, r3((p[1] - w.at[1]) / 100 * k), r3((p[0] - w.at[0]) / 100 * k)]
  o.grip = w.bore ? { muzzle: [0, r3((w.bore - w.at[1]) / 100 * k), r3(top)], ...(w.hold && { support: pt(w.hold) }), mag: pt(w.mag) } : { muzzle: w.turn === 2 ? [0, 0, r3(top)] : [0, r3(top), 0] }
  return { ...o, was: raw.length }
}
async function write(name, ids, made) {
  const doc = new Document().setLogger(new Logger(Verbosity.ERROR)), buf = doc.createBuffer(), scene = doc.createScene(name)
  for (const id of ids) {
    const m = made[id], acc = (a, t, C = Float32Array) => doc.createAccessor().setBuffer(buf).setType(t).setArray(new C(a))
    const col = doc.createAccessor().setBuffer(buf).setType('VEC4').setNormalized(true).setArray(new Uint8Array(m.col.map(x => Math.round(x * 255))))
    scene.addChild(doc.createNode(id).setExtras(m.grip).setMesh(doc.createMesh(id).addPrimitive(doc.createPrimitive().setIndices(acc(m.idx, 'SCALAR', Uint16Array)).setAttribute('POSITION', acc(m.pos, 'VEC3')).setAttribute('NORMAL', acc(m.nor, 'VEC3')).setAttribute('COLOR_0', col))))
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }))
  const bin = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).writeBinary(doc)
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(OUT + name + '.glb', bin); return bin.byteLength
}
// Outline from the side in a box of 120 by 48, as the other pictures of the interface: filled on a fine raster, then followed round
function outline(id) {
  const m = make(id), melee = !['pistol', 'smg', 'shotgun', 'rifle', 'revolver', 'heavy', 'sawnoff', 'sniper'].includes(id), a = melee && id !== 'baton' ? 1 : 2, b = id === 'spade' ? 0 : a === 1 ? 2 : 1, q = id === 'pan' ? 0 : b
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9
  for (let i = 0; i < m.pos.length; i += 3) { x0 = Math.min(x0, m.pos[i + a]); x1 = Math.max(x1, m.pos[i + a]); y0 = Math.min(y0, m.pos[i + q]); y1 = Math.max(y1, m.pos[i + q]) }
  const S = 4, W = 120 * S, H = 48 * S, k = Math.min((W - 4 * S) / (x1 - x0), (H - 4 * S) / (y1 - y0)), ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2, g = new Uint8Array(W * H)
  const px = i => ox + (m.pos[3 * i + a] - x0) * k, py = i => H - oy - (m.pos[3 * i + q] - y0) * k
  for (let t = 0; t < m.idx.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map(j => [px(m.idx[t + j]), py(m.idx[t + j])]), d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
    if (Math.abs(d) < 1e-6) continue
    for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))); y <= Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))); x <= Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0]))); x++) { const u = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / d, v = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / d; if (u > -0.02 && v > -0.02 && u + v < 1.02) g[y * W + x] = 1 }
  }
  // borders of the filled cells, joined to loops, then straightened
  const next = new Map(), at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y * W + x], add = (p, r) => (next.get(p) || next.set(p, []).get(p)).push(r), K = (x, y) => y * 1000 + x
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y)) { if (!at(x, y - 1)) add(K(x, y), K(x + 1, y)); if (!at(x + 1, y)) add(K(x + 1, y), K(x + 1, y + 1)); if (!at(x, y + 1)) add(K(x + 1, y + 1), K(x, y + 1)); if (!at(x - 1, y)) add(K(x, y + 1), K(x, y)) }
  const loops = []
  while (next.size) { const s = next.keys().next().value, l = []; let p = s; do { l.push([p % 1000, Math.floor(p / 1000)]); const n = next.get(p), r = n.pop(); if (!n.length) next.delete(p); p = r } while (p !== s && next.has(p)); if (l.length > 40) loops.push(l) }
  const far = (l, i, j) => { let w = 0, n = -1; const [ax, ay] = l[i], [bx, by] = l[j], L = Math.hypot(bx - ax, by - ay) || 1; for (let c = i + 1; c < j; c++) { const d = Math.abs((bx - ax) * (l[c][1] - ay) - (by - ay) * (l[c][0] - ax)) / L; if (d > w) { w = d; n = c } } return [w, n] }
  const thin = (l, i, j, out) => { const [w, n] = far(l, i, j); if (w > 1.5) { thin(l, i, n, out); thin(l, n, j, out) } else out.push(l[j]) }
  return loops.map(l => { const h = l.length >> 1, r = [l[0]], q = [...l, l[0]]; thin(q, 0, h, r); thin(q, h, q.length - 1, r); r.pop(); return 'M' + r.map(([x, y]) => `${+(x / S).toFixed(1)} ${+(y / S).toFixed(1)}`).join('L') + 'z' }).join('')
}
const made = Object.fromEntries(Object.keys(WEAPONS).map(id => [id, make(id)]))
for (const id in made) { const m = made[id], b = [0, 1, 2].map(k => { const l = m.pos.filter((_, i) => i % 3 === k); return [Math.min(...l), Math.max(...l)].map(x => +x.toFixed(3)).join('..') }); console.log(id.padEnd(9), String(m.idx.length / 3).padStart(5), 'of', m.was, ' x', b[0], ' y', b[1], ' z', b[2], JSON.stringify(m.grip)) }
fs.writeFileSync(W + 'weapons.json', JSON.stringify(made)) // for look.py
console.log('core', await write('core', CORE, made), 'more', await write('more', Object.keys(WEAPONS).filter(id => !CORE.includes(id)), made))
fs.writeFileSync(here + '../../src/chars/weaponIcons.js', '// Made by tools/weapons/build.mjs from the models themselves: outlines in a box of 120 by 48.\nexport const WEAPON_ICONS = {\n' + ICONS.map(id => `  ${id}: '<path fill="currentColor" fill-rule="evenodd" d="${outline(id)}"/>',`).join('\n') + '\n}\n')
