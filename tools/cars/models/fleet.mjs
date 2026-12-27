// The other vehicles of the packs (fire truck, helicopters, boats, plane, building machines), cut out by ../fleet.py. What each one
// becomes is described in fleetset.mjs: pieces are told apart by place and by the colour of the picture, in metres, front to +Z, left +X.
import fs from 'node:fs'
import * as K from './kit.mjs'
import { toMesh } from '../process.mjs'
import { cutPoly } from '../parts.mjs'
import { read, thin, absorb, hidden, byGroup, near, GREYS } from './bikepack.mjs'
const { G, CH, detail, lampMat } = K
const r3 = x => +x.toFixed(3)

// a tyre with grooves (or lugs) round the rim of the source; twin: two side by side
function tyre({ x0, x1, R, q, lugs, twin, tone = 'rubber' }) {
  const m = detail(tone, { group: 'tyre' }), out = [], halves = twin ? [[x0, x0 + (x1 - x0) * 0.46], [x1 - (x1 - x0) * 0.46, x1]] : [[x0, x1]]
  for (const [a, b] of halves) {
    const c = (a + b) / 2, w = (b - a) / 2, r = lugs ? R - Math.min(0.09, R * 0.1) : R, s = w * 0.94, T = (R - q) * 0.25
    out.push(...K.lathe([[-w * 0.8, q * 0.97], [-w, q + T], [-w, r - T], [-s * 0.86, r - 0.01], [-s * 0.5, r], [s * 0.5, r], [s * 0.86, r - 0.01], [w, r - T], [w, q + T], [w * 0.8, q * 0.97]], R > 0.6 ? 34 : 28, m, { c: [c, 0, 0], crease: 0.5 }))
    const n = lugs || 24, dark = { ...m, tone: 'coal' }
    for (let i = 0; i < n; i++) for (const e of [1, -1]) {
      const t = (i + (e > 0 ? 0 : 0.5)) / n * Math.PI * 2, P = (x, d, h) => [c + x, h * Math.cos(t + d), h * Math.sin(t + d)]
      if (!lugs) { out.push(...K.quad(P(e * w * 0.14, 0, r + 0.001), P(e * w * 0.72, 0.03, r - 0.004), P(e * w * 0.72, 0.05, r - 0.004), P(e * w * 0.14, 0.02, r + 0.001), [0, Math.cos(t), Math.sin(t)], dark)); continue }
      const k = Math.PI / n * 0.62, a0 = [P(e * w * 0.04, k * 0.9, R), P(e * w * 0.98, -k * 0.6, R - 0.012), P(e * w * 0.98, k * 0.35, R - 0.012), P(e * w * 0.04, k * 1.7, R)], b0 = [P(e * w * 0.04, k * 0.9, r - 0.01), P(e * w * 1.01, -k * 0.6, r - T), P(e * w * 1.01, k * 0.35, r - T), P(e * w * 0.04, k * 1.7, r - 0.01)]
      out.push(...K.quad(...a0, [0, Math.cos(t), Math.sin(t)], m))
      for (let j = 0; j < 4; j++) { const u = (j + 1) % 4, mid = [0, 1, 2].map(z => (a0[j][z] + a0[u][z]) / 2 - (a0[0][z] + a0[2][z]) / 2); out.push(...K.quad(a0[j], a0[u], b0[u], b0[j], mid, m)) }
    }
  }
  return out
}

export function fleet(cfg) {
  const S = cfg.src, id = S.file || cfg.id, k = S.scale || 1, at = S.at || [0, 0, 0], B = cfg.budget
  let src = read(id)
  if (S.objs) src = src.filter(t => S.objs.includes(t.obj))
  for (const t of src) t.v = t.v.map(v => G.vert(v.p.map((x, i) => (S.flip && i !== 1 ? -x : x) * k + at[i]), v.n))
  if (S.slice) src = S.slice.reduce((a, [ax, d, box]) => a.flatMap(t => { const c = G.centroid(t); if (box && !box(c, t)) return [t]; const [p, q] = G.clip(t, v => v[ax] - d); return [...p, ...q] }), src)
  let parts = G.split(src).map(tris => ({ tris, b: G.bounds(tris) })).filter(p => Math.max(...p.b.s) > (S.speck || 0.02) && !S.cut?.(p.b, p.tris))
  if (S.fill) parts.push(...G.split(S.fill().map(t => ({ ...t, obj: 99, c: [20, 24, 30] }))).map(tris => ({ tris, b: G.bounds(tris) })))
  if (process.env.BIKES) console.log(cfg.id, 'pieces', parts.length)
  const nodes = [], wheels = {}, follow = {}, skin = (t, where) => { const c = G.centroid(t), m = S.look(t, c, where); return { v: t.v, ...(typeof m === 'string' ? detail(m) : m === 0 ? { ...detail(null, { group: 'paint' }), role: 'body' } : m) } }
  // ---- wheels, given for the left side: { k, z, y, r, x: [from, to], rim: share of the radius, one: in the middle }
  for (const w of S.wheels || []) {
    const [, y, z] = [0, w.y ?? w.r, w.z], inR = (p, e) => p.tris.every(t => t.v.every(v => Math.hypot(v.p[1] - y, v.p[2] - z) < w.r * e)), [a, b] = w.x
    const mine = parts.filter(p => p.b.mn[0] > a - 0.03 && p.b.mx[0] < b + 0.05 && inR(p, 1.06)), other = parts.filter(p => p.b.mx[0] < -a + 0.03 && p.b.mn[0] > -b - 0.05 && inR(p, 1.06))
    if (!mine.length) { console.log(cfg.id, 'has no wheel', w.k); continue }
    parts = parts.filter(p => !mine.includes(p) && !other.includes(p))
    const l = mine.flatMap(p => p.tris), x = w.one || r3((a + b) / 2), X0 = w.one ? 0 : x, W = w.w || (b - a) / 2, q = w.r * (w.rim || 0.6)
    hidden(cfg.id + '_' + w.k, l)
    const rims = l.filter(t => t.near !== 0 && t.v.every(v => Math.hypot(v.p[1] - y, v.p[2] - z) < q * 1.06)).map(t => ({ v: t.v.map(v => G.vert(G.sub(v.p, [w.one && !w.bare ? 0 : x, y, z]), v.n)), ...detail(S.rim?.(t, Math.hypot(G.centroid(t)[1] - y, G.centroid(t)[2] - z) / w.r, G.centroid(t)[0], w) || 'rim', { group: 'tyre' }) }))
    const T = w.bare ? l.filter(t => t.near !== 0).map(t => ({ v: t.v.map(v => G.vert(G.sub(v.p, [x, y, z]), v.n)), ...detail(S.rim(t, Math.hypot(G.centroid(t)[1] - y, G.centroid(t)[2] - z) / w.r, G.centroid(t)[0], w), { group: 'tyre' }) })) : [...tyre({ x0: -W, x1: W, R: w.r, q, lugs: w.lugs, twin: w.twin }), ...K.smooth(thin(rims, w.cap || 1100, 0.03), 0.6)]
    const mesh = toMesh(w.bare ? K.smooth(thin(T, w.cap || 1500, 0.03), 0.7) : T, null, 4200, { maxError: 0.02, flags: ['Prune'] })
    if (w.one) { // one wheel in the middle: the left node carries it, the right one a hub nobody sees
      const m = w.bare ? mesh : { ...mesh, pos: mesh.pos.map((v, i) => (i % 3 ? v : v - x)) }, hub = toMesh(K.box([0, 0, 0], [0.02, 0.05, 0.05], detail('dark', { group: 'tyre' })), null, 60)
      for (const [s, X, q] of [['l', x, m], ['r', -x, hub]]) { nodes.push({ name: 'wheel_' + w.k + s, pos: [X, y, z], items: [{ group: 'tyre', mesh: q }] }); wheels[w.k + s] = [X, y, z] }
      continue
    }
    for (const [s, X] of [['l', x], ['r', -x]]) { const n = w.k + s; nodes.push({ name: 'wheel_' + n, pos: [X, y, z], rotY: s === 'r', items: [{ group: 'tyre', mesh }] }); wheels[n] = [X, y, z]; if (w.k[0] === 'x') follow[n] = (w.with || 'r') + s; if (w.on) nodes.at(-1).on = w.on }
  }
  for (const [k, z] of S.tracks || []) for (const [s, m] of [['l', 1], ['r', -1]]) { nodes.push({ name: 'wheel_' + k + s, pos: [m * S.track[0], S.track[1], z], rotY: s === 'r', items: [{ group: 'tyre', mesh: toMesh(K.lathe([[-0.02, 0], [-0.02, S.track[2]], [0.02, S.track[2]], [0.02, 0]], 10, detail('iron', { group: 'tyre' })), null, 200) }] }); wheels[k + s] = [m * S.track[0], S.track[1], z] }
  // ---- pieces that move, first come first served; `pos` is where they turn, in the measures of the vehicle
  const N = S.nodes || [], where = new Map()
  for (const p of parts) { const n = N.find(n => n.pick && n.pick(p.b, p.tris)); for (const t of p.tris) t.in = n ? n.name : 'body'; if (n) where.set(n.name, (where.get(n.name) || 0) + p.tris.length) }
  for (const n of N) if (n.pick && !where.get(n.name)) console.log(cfg.id, 'has nothing for', n.name)
  // machines: one colour for a whole piece, by what covers most of it
  if (S.orange) for (const p of parts) { let a = 0, o = 0; const m = [0, 0, 0]; for (const t of p.tris) { const w = G.len(G.areaVec(t)); a += w; if (S.orange(t)) o += w; else t.c.forEach((x, i) => { m[i] += x * w }) } const q = { o: o / a, b: p.b, c: m.map(x => x / Math.max(1e-9, a - o)) }; for (const t of p.tris) t.piece = q }
  const all = parts.flatMap(p => p.tris)
  if (S.keepAll) for (const t of all) t.near = 1; else hidden(cfg.id, all)
  // colours that change along a line are cut there first: [distance to the line, where]
  const lined = (S.cuts || []).reduce((l, [d, box]) => l.flatMap(t => { if (box && !box(G.centroid(t), t)) return [t]; const s = t.v.map(v => d(v.p)); if (s.every(x => x >= 0) || s.every(x => x <= 0)) return [t]; const [p, q] = G.clip(t, d); return [...p, ...q] }), all.filter(t => t.near !== 0 && !S.drop?.(t, G.centroid(t))))
  const seen = lined.map(t => ({ ...skin(t, t.in), in: t.in }))
  const keep = (l, budget) => {
    const q = S.speckle === 0 ? l : absorb(l, S.speckle || 0.13), n = {}
    for (const t of q) n[t.group] = (n[t.group] || 0) + 1
    const out = K.smooth(Object.keys(n).flatMap(g => thin(q.filter(t => t.group === g), Math.round(budget(g, n)), S.most || 0.03)), S.crease || 0.6)
    for (const p of G.split(out)) K.comp(p)
    return out
  }
  let body = keep(seen.filter(t => t.in === 'body'), g => (g === 'lights_x' ? B.lights : B[g]) || 600)
  if (S.sheet) body.push(...body.filter(t => S.sheet(G.centroid(t), t)).map(t => ({ ...t, v: [t.v[0], t.v[2], t.v[1]].map(v => G.vert(v.p, v.n.map(x => -x))) })))
  body.push(...(S.add?.() || []))
  // lettering and plates lie on the side, wherever that is: [text or width, y, z, height, tone]
  for (const [what, y, z, h, tone] of S.sides || []) {
    const wide = typeof what === 'string' ? what.length * h * 0.43 : what / 2, X = Math.max(...body.flatMap(t => (t.v.every(v => Math.abs(v.p[0]) < (S.beam || 99)) && t.v.some(v => Math.abs(v.p[1] - y) < h * 0.6 + 0.3) && Math.min(...t.v.map(v => v.p[2])) < z + wide && Math.max(...t.v.map(v => v.p[2])) > z - wide && Math.min(...t.v.map(v => v.p[1])) < y + h / 2 && Math.max(...t.v.map(v => v.p[1])) > y - h / 2 ? t.v.map(v => Math.abs(v.p[0])) : [])), 0.1)
    body.push(...(typeof what === 'string' ? K.sideText(what, X + 0.004, y, z, h, tone) : K.both(K.box([X, y, z], [0.02, h, what], detail(tone, { mark: 1 })))))
  }
  // ---- doors: cut out of the side, hinged at their front edge
  const info = {}
  for (const [name, d] of Object.entries(S.doors || {})) for (const s of [1, -1]) {
    const part = name + (s > 0 ? 'l' : 'r'), zs = d.poly.map(p => p[0]), ys = d.poly.map(p => p[1])
    body = cutPoly(body, 'side', d.poly, t => !t.part && t.ch === undefined && G.centroid(t)[0] * s > d.x, t => ({ ...t, part }))
    const mine = body.filter(t => t.part === part)
    if (!mine.length) { console.log(cfg.id, 'nothing in', part); continue }
    const X = Math.max(...mine.map(t => G.centroid(t)[0] * s))
    body.push(...mine.filter(t => t.group !== 'glass' && Math.abs(G.norm(G.areaVec(t))[0]) > 0.4).map(t => ({ ...detail('cabin', { lining: 1, part }), v: [t.v[0], t.v[2], t.v[1]].map(v => G.vert(G.sub(v.p, [s * 0.05, 0, 0]), v.n.map(x => -x))) })))
    info[part] = { pivot: [r3(s * (X - 0.04)), r3((Math.min(...ys) + Math.max(...ys)) / 2), Math.max(...zs)], axis: [0, 1, 0], angle: -s * (d.open || 1.15) }
  }
  // ---- nodes
  const rest = [], own = {}, deep = n => (n.parent ? 1 + deep(N.find(q => q.name === n.parent)) : 0)
  for (const n of [...N].sort((a, b) => deep(a) - deep(b))) {
    const l = [...(n.pick ? keep(seen.filter(t => t.in === n.name), g => (n.cap || 1500) * (g === 'trim' ? 0.7 : 0.45)) : []), ...(n.add?.() || [])], up = n.parent ? own[n.parent] : [0, 0, 0]
    own[n.name] = n.pos
    let local = K.move(l, n.pos.map(x => -x))
    const tilt = (n.rotX || 0) + (N.find(q => q.name === n.parent)?.rotX || 0)
    if (tilt) local = K.rotX(local, -tilt)
    nodes.push({ name: n.name, parent: n.parent, pos: G.sub(n.pos, up), ...(n.rotX ? { rotX: n.rotX } : {}), items: l.length ? byGroup(local, n.cap || 1500) : [] })
    if (!n.spins) rest.push(...l)
  }
  // wheels that hang on a moving piece
  for (const w of nodes.filter(n => n.on)) { w.pos = G.sub(w.pos, own[w.on]); w.parent = w.on; delete w.on; nodes.splice(nodes.indexOf(w), 1); nodes.push(w) }
  // what people walk on: triangles in centimetres beside the model
  if (S.solid) {
    const l = thin(src.filter(t => S.solid.objs.includes(t.obj) && !S.solid.not?.(G.centroid(t))).map(t => ({ v: t.v, group: 'solid' })), S.solid.tris, 0.06), a = new Int16Array([...l, ...(S.solid.add?.() || [])].flatMap(t => t.v.flatMap(v => v.p.map(x => Math.round(x * 100)))))
    fs.writeFileSync((process.env.CARS_OUT || new URL('../../../public/cars/', import.meta.url).pathname) + cfg.id + '-solid.bin', Buffer.from(a.buffer))
  }
  const b = G.bounds([...body, ...rest]), f = wheels.fl || wheels.f, r = wheels.rl || wheels.r
  const has = new Set(body.filter(t => t.ch).map(t => t.ch))
  if (process.env.BIKES) { console.log(cfg.id, 'tris {', body.length, Object.fromEntries(where), '} lamps', [...has].join()); for (const l of S.want || []) if (!has.has(CH[l])) console.log(cfg.id, 'has no lamp', l) }
  return { tris: body, nodes, parts: info, lodExtra: rest, def: { length: r3(b.s[2]), width: r3(b.s[0]), height: r3(b.mx[1]), ...(f ? { wheelRadius: f[1], ...(r[1] !== f[1] ? { wheelRadiusRear: r[1] } : {}), wheelBase: r3(f[2] - r[2]), track: r3(Math.max(0.6, f[0] * 2)), wheels } : { wheelRadius: 0 }), ...(Object.keys(follow).length ? { follow } : {}), ...S.def } }
}
export const orange = t => t.c[0] - t.c[2] > 60 && t.c[0] > 95
export { near, GREYS }
export const L = (ch, tone) => lampMat(ch, tone), side = (x, l) => (x > 0 ? l : l + 1)
