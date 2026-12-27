// The motorbikes of Bikes Pack.zip, cut out by ../bikes.py: wheels, fork, lamps and paint are told apart by place and colour.
import fs from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as K from './kit.mjs'
import { toMesh } from '../process.mjs'
import { inside } from './service.mjs'
import { TONES } from '../palette.mjs'
const { G, CH, detail, lampMat, box, both } = K
const DIR = new URL('../.cache/w/', import.meta.url).pathname
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const near = (c, names) => names.reduce((b, n) => { const d = Math.hypot(...rgb(TONES[n][0]).map((x, i) => x - c[i])); return d < b[1] ? [n, d] : b }, [null, 1e9])[0]
const GREYS = ['coal', 'dark', 'iron', 'grey', 'steel', 'silver'], lum = c => (c[0] + c[1] + c[2]) / 3

export function read(id) {
  const b = fs.readFileSync(DIR + `bike_${id}.bin`), n = b.readInt32LE(0), f = (at, i) => b.readFloatLE(at + i * 4), O = 4 + n * 72, C = O + n * 4, out = []
  for (let i = 0; i < n; i++) {
    const v = [0, 1, 2].map(k => G.vert([0, 1, 2].map(j => f(4, i * 9 + k * 3 + j)), [0, 0, 0]))
    if (G.len(G.areaVec({ v })) > 1e-9) out.push({ v, obj: b.readInt32LE(O + i * 4), c: [b[C + i * 3], b[C + i * 3 + 1], b[C + i * 3 + 2]] })
  }
  return out
}
const within = (poly, z, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if (b > y !== e > y && z < (d - a) * (y - b) / (e - b) + a) c = !c } return c }
const rect = (z0, z1, y0, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]

const r3 = x => +x.toFixed(3)
export const byGroup = (tris, cap) => { const m = new Map(); for (const t of tris) { const g = t.group === 'lights_x' ? 'lights' : t.group; if (!m.has(g)) m.set(g, []); m.get(g).push({ ...t, group: g }) } return [...m].map(([group, l]) => ({ group, mesh: toMesh(l, null, Math.max(60, Math.round(cap * l.length / tris.length)), { maxError: 0.05, flags: ['Prune'] }) })).filter(i => i.mesh.idx.length) }
// Thinning by position and tone alone: the many hard edges of the sources would otherwise hold every triangle in place.
// Normals are made again afterwards. Works piece by piece in millimetres, never further than `most` from the source.
await MeshoptSimplifier.ready
export function thin(tris, target, most = 0.012) {
  if (tris.length <= target) return tris
  const map = new Map(), pos = [], att = [], kinds = new Map(), like = [], idx = new Uint32Array(tris.length * 3)
  tris.forEach((t, i) => {
    const k = [t.group, t.tone, t.ch, t.zone, t.in].join()
    if (!kinds.has(k)) { kinds.set(k, kinds.size); like.push(t) }
    const q = kinds.get(k)
    t.v.forEach((v, j) => { const w = v.p.map(x => Math.round(x * 4000)).join() + '|' + q; let n = map.get(w); if (n === undefined) { n = map.size; map.set(w, n); pos.push(...v.p); att.push(q) } idx[i * 3 + j] = n })
  })
  const P = new Float32Array(pos), A = new Float32Array(att)
  let I = idx.filter((_, i) => { const a = i - i % 3; return idx[a] !== idx[a + 1] && idx[a + 1] !== idx[a + 2] && idx[a] !== idx[a + 2] }), out = I
  for (let e = 0.0008; out.length > target * 3 && e < most; e *= 1.6) out = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 1, [2], null, target * 3, e, ['ErrorAbsolute', 'Prune'])[0]
  const res = []
  for (let i = 0; i < out.length; i += 3) { const v = [0, 1, 2].map(j => { const n = out[i + j]; return G.vert([P[n * 3], P[n * 3 + 1], P[n * 3 + 2]], [0, 0, 0]) }), t = { ...like[A[out[i]]], v }; if (G.len(G.areaVec(t)) > 1e-10) res.push(t) }
  return res
}
// Lettering, badges and specks of the pictures: a small island of one colour inside another takes the colour around it.
export function absorb(tris, size = 0.13) {
  const key = t => (t.group === 'trim' || t.group === 'paint' ? t.group + '|' + (t.tone || '') : null)
  for (let round = 0; round < 3; round++) {
    const edges = new Map(), K3 = v => v.p.map(x => Math.round(x * 5000)).join()
    tris.forEach((t, i) => { const k = t.v.map(K3); for (let j = 0; j < 3; j++) { const a = k[j], b = k[(j + 1) % 3], e = a < b ? a + '/' + b : b + '/' + a; (edges.get(e) || edges.set(e, []).get(e)).push(i) } })
    const up = tris.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, ks = tris.map(key)
    for (const l of edges.values()) for (let j = 1; j < l.length; j++) if (ks[l[0]] && ks[l[0]] === ks[l[j]]) up[find(l[j])] = find(l[0])
    const box = new Map(), next = new Map()
    tris.forEach((t, i) => { const r = find(i); let b = box.get(r); if (!b) box.set(r, b = [9, 9, 9, -9, -9, -9]); for (const v of t.v) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], v.p[k]); b[k + 3] = Math.max(b[k + 3], v.p[k]) } })
    for (const l of edges.values()) for (const i of l) for (const j of l) { const a = find(i), b = find(j); if (a !== b && ks[i]) { const m = next.get(a) || next.set(a, new Map()).get(a); m.set(b, (m.get(b) || 0) + 1) } }
    const to = new Map(); let n = 0
    for (const [r, m] of next) {
      const b = box.get(r), big = q => { const c = box.get(q); return Math.max(c[3] - c[0], c[4] - c[1], c[5] - c[2]) }, own = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2])
      if (own > size) continue
      let best = null, w = 0, all = 0
      for (const [q, c] of m) { all += c; if (ks[q] && big(q) > own && c > w) { w = c; best = q } }
      if (best !== null && w > all * 0.4) { to.set(r, tris[best]); n++ }
    }
    if (!n) break
    tris = tris.map((t, i) => { const q = to.get(find(i)); return q ? { ...t, group: q.group, tone: q.tone, role: q.role } : t })
  }
  return tris
}
const wheelItems = tris => {
  const out = [], lit = tris.filter(t => t.group === 'lights_x').map(t => ({ ...t, group: 'lights' })), rest = tris.filter(t => t.group !== 'lights_x'), tyre = rest.filter(t => t.tone === 'rubber'), rim = K.smooth(thin(rest.filter(t => t.tone !== 'rubber'), 1500, 0.02), 0.6)
  const a = toMesh(tyre, null, 2400, { maxError: 0.012, flags: ['Prune'] }), o = { pos: [...a.pos], nor: [...a.nor], uv: [...a.uv], col: [...a.col], idx: [...a.idx] }
  if (rim.length) { const b = toMesh(rim, null, 1500, { maxError: 0.05, flags: ['Prune'] }), n = o.pos.length / 3; for (const k of ['pos', 'nor', 'uv', 'col']) for (const x of b[k]) o[k].push(x); for (const i of b.idx) o.idx.push(i + n) }
  out.push({ group: 'tyre', mesh: o })
  if (lit.length) out.push({ group: 'lights', mesh: toMesh(lit, null, 400, { maxError: 0.05 }) })
  return out
}

// nodes: steer (tilted by the rake) > fork (turns) > slider (front springs) > wheel_f; swing (rear springs) > wheel_r; stand (folds back)
function assemble({ body, fork, slide, swing, f, r, head, rake, pivot, WF, WR, stand, cap, def }) {
  const c = Math.cos(rake), s = Math.sin(rake), at = p => { const d = G.sub(p, head); return [d[0], d[1] * c - d[2] * s, d[1] * s + d[2] * c] }
  const turn = l => l.map(t => ({ ...t, v: t.v.map(v => G.vert(at(v.p), [v.n[0], v.n[1] * c - v.n[2] * s, v.n[1] * s + v.n[2] * c], v.uv)) }))
  const n = fork.length + slide.length || 1
  const nodes = [
    { name: 'steer', pos: head, rotX: -rake, items: [] }, { name: 'fork', parent: 'steer', pos: [0, 0, 0], items: byGroup(turn(fork), cap * fork.length / n) },
    { name: 'slider', parent: 'fork', pos: [0, 0, 0], items: slide.length ? byGroup(turn(slide), cap * slide.length / n) : [] }, { name: 'wheel_f', parent: 'slider', pos: at(f), items: wheelItems(WF) },
    { name: 'swing', pos: pivot, items: swing.length ? byGroup(K.move(swing, pivot.map(x => -x)), 1700) : [] }, { name: 'wheel_r', parent: 'swing', pos: G.sub(r, pivot), items: wheelItems(WR) },
  ]
  if (stand) nodes.push({ name: 'stand', pos: stand.at, items: byGroup(K.move(stand.tris, stand.at.map(x => -x)), 400) })
  const b = G.bounds([...body, ...fork, ...slide, ...swing, ...K.move(WF, f), ...K.move(WR, r)]), hl = [...fork, ...slide].filter(t => t.ch === CH.hl)
  return { tris: body, nodes, lodExtra: [...fork, ...slide, ...swing], def: { length: r3(b.s[2]), width: r3(b.s[0]), height: r3(b.mx[1]), wheels: { f, r }, wheelRadius: f[1], wheelRadiusRear: r[1], wheelBase: r3(f[2] - r[2]), rake: r3(rake), travel: def.travel, ...(hl.length ? { headlight: G.bounds(hl).c.map(r3) } : {}), ...def } }
}

// what cannot be seen from anywhere takes most of the time to find: kept between builds
export function hidden(id, l) {
  let h = l.length
  for (let i = 0; i < l.length; i += 7) h = (h * 31 + Math.round(l[i].v[0].p[0] * 1e4) * 7 + Math.round(l[i].v[1].p[1] * 1e4) * 3 + Math.round(l[i].v[2].p[2] * 1e4)) >>> 0
  const file = DIR + `seen_${id}_${l.length}_${h}.bin`
  if (fs.existsSync(file)) { const b = fs.readFileSync(file); l.forEach((t, i) => { if (b[i] & 1) t.near = 0; if (b[i] & 2) t.v = [t.v[0], t.v[2], t.v[1]] }); return }
  const was = l.map(t => t.v[1])
  // big sources: a bigger mesh hides just as well from fewer sides
  inside(l, { loose: true, eps: 0.0015, views: l.length > 60000 ? 18 : 40 })
  fs.writeFileSync(file, Buffer.from(l.map((t, i) => (t.near === 0 ? 1 : 0) | (t.v[1] !== was[i] ? 2 : 0))))
}

export function packBike(cfg) {
  const S = cfg.src, { f, r, head } = S, rake = S.rake ?? Math.atan2(f[2] - head[2], head[1] - f[1]), wide = S.wide || [0.09, 0.14], pivot = S.pivot || [0, r3(r[1] + 0.08), r3(r[2] + 0.44)]
  // pieces hang together by touching; tiny ones (bolts, cables' ends) are never seen
  let parts = G.split(read(cfg.id)).map(tris => ({ tris, b: G.bounds(tris) })).filter(p => Math.max(...p.b.s) > 0.018 && !S.cut?.(p.b, p.tris))
  const wheel = (c, R, w, x0 = 0) => p => p.tris.every(t => t.v.every(v => Math.abs(v.p[0] - x0) < w && Math.hypot(v.p[1] - c[1], v.p[2] - c[2]) < R * 1.05))
  const axis = p => { const dz = p[2] - head[2], dy = p[1] - head[1]; return Math.abs(dz * Math.cos(rake) + dy * Math.sin(rake)) }
  const share = (p, is) => { let n = 0, k = 0; for (const t of p.tris) for (const v of t.v) { k++; if (is(v.p)) n++ } return n / k }
  const mud = f[1] + 0.13, around = S.guard === false ? () => false : p => p[1] < f[1] * 2 + 0.16 && p[2] > f[2] - (S.guard || 0.36) && Math.hypot(p[1] - f[1], p[2] - f[2]) < f[1] + 0.13
  const steers = p => share(p, v => (axis(v) < (S.strip || 0.06) && v[1] > f[1] - 0.06 && v[1] < head[1] + 0.1 && Math.abs(v[0]) < 0.2) || S.fork.some(q => within(q, v[2], v[1])) || (S.auto && around(v))) > 0.97
  // the arm of the rear wheel with chain and brake: a band from the axle to its pivot
  const arm = G.norm([0, pivot[1] - r[1], pivot[2] - r[2]]), swings = p => S.swing !== false && share(p, v => { const y = v[1] - r[1], z = v[2] - r[2], u = y * arm[1] + z * arm[2], h = Math.abs(z * arm[1] - y * arm[2]); return u > -0.16 && u < (S.reach || 0.48) && h < (S.arm || 0.11) && Math.abs(v[0]) < (S.armX || 0.19) }) > 0.98
  const skin = (t, where) => {
    const c = G.centroid(t), m = S.look(t, c, where)
    return { v: t.v, ...(typeof m === 'string' ? detail(m) : m === 0 ? { ...detail(null, { group: 'paint' }), role: 'body' } : m) }
  }
  const wheels = S.quad ? [[f, S.x, 'f'], [r, S.x, 'r']] : [[f, 0, 'f'], [r, 0, 'r']], round = {}
  for (const [c, x, k] of wheels) {
    const R = c[1] + (k === 'r' ? S.lift || 0 : S.liftF || 0), at = [x, R, c[2]], is = wheel(at, (k === 'f' ? S.rf : S.rr) || c[1], wide[k === 'f' ? 0 : 1], x), mine = parts.filter(is)
    if (!mine.length) throw new Error(`${cfg.id}: no wheel ${k}`)
    parts = parts.filter(p => !is(p) && !(x && wheel([-x, R, c[2]], (k === 'f' ? S.rf : S.rr) * 1.04, wide[0] * 1.2, -x)(p)))
    const l = mine.flatMap(p => p.tris)
    hidden(cfg.id, l)
    const rims = K.smooth(l.filter(t => t.near !== 0).map(t => { const q = G.centroid(t), d = Math.hypot(q[1] - at[1], q[2] - at[2]) / c[1], m = S.hoop?.(t, d, q[0], k) || (d > (S.tyre || 0.74) ? 'rubber' : S.rim?.(t, d, q[0], k) || 'rim'); return { v: t.v.map(v => G.vert(G.sub(v.p, at), v.n)), ...(typeof m === 'string' ? detail(m, { group: 'tyre' }) : m) } }), 0.6)
    for (let i = rims.length; i--;) if (rims[i].v.some(v => Math.hypot(v.p[1], v.p[2]) > c[1] * (S.quad ? 1.06 : 1.02) && rims[i].tone !== 'rubber')) rims.splice(i, 1)
    // knobbly ones stay, round a plain core that reaches the ground when the knobs are thinned
    if (S.quad) { const w = wide[0] * 0.72, m = detail('rubber', { group: 'tyre' }); round[k] = [...rims, ...K.lathe([[-w * 0.8, c[1] * 0.62], [-w, c[1] * 0.85], [-w * 0.8, c[1] * 0.985], [w * 0.8, c[1] * 0.985], [w, c[1] * 0.85], [w * 0.8, c[1] * 0.62]], 24, m, { crease: 0.4 })]; continue }
    // thinned tyres turn into polygons: a clean one in the same size takes their place
    const rub = rims.filter(t => t.tone === 'rubber')
    if (!rub.length) throw new Error(`${cfg.id}: no tyre ${k}`)
    const B = G.bounds(rub), w = Math.min(wide[k === 'f' ? 0 : 1], B.s[0] / 2), q = c[1] * (S.tyre || 0.74), R1 = c[1]
    const m = detail('rubber', { group: 'tyre' }), seam = R1 - (R1 - q) * 0.05
    round[k] = [...rims.filter(t => t.tone !== 'rubber'), ...K.lathe([[-w * 0.6, q], [-w * 0.95, q + (R1 - q) * 0.25], [-w, q + (R1 - q) * 0.5], [-w * 0.86, R1 - (R1 - q) * 0.3], [-w * 0.55, R1 - (R1 - q) * 0.1], [0, R1], [w * 0.55, R1 - (R1 - q) * 0.1], [w * 0.86, R1 - (R1 - q) * 0.3], [w, q + (R1 - q) * 0.5], [w * 0.95, q + (R1 - q) * 0.25], [w * 0.6, q]], 36, m, { crease: 0.4 }), ...treads(w, q, R1, seam, m)]
  }
  const all = parts.flatMap(p => { const w = S.crank?.pick(p.b) ? 'crank' : steers(p) ? (p.b.mx[1] < (S.split || f[1] * 2 + 0.05) && !S.quad ? 'slide' : 'fork') : !S.quad && swings(p) ? 'swing' : 'body'; for (const t of p.tris) t.in = w; return p.tris })
  hidden(cfg.id, all)
  const cut = l => (S.slice || []).reduce((a, [k, at, box]) => a.flatMap(t => { const c = G.centroid(t); if (box && !(c[2] > box[0] && c[2] < box[1])) return [t]; const [p, q] = G.clip(t, v => v[k] - at); return [...p, ...q] }), l)
  const seen = cut(all.filter(t => t.near !== 0 && !(S.drop?.(t, G.centroid(t))))).map(t => { const o = skin(t, t.in); return { ...o, in: t.in } })
  const B = cfg.budget, most = { body: t => (t === 'paint' ? B.paint : t === 'trim' ? B.trim : 700), fork: () => 3600, slide: () => 1400, swing: () => 1700, crank: () => 900 }
  const keep = w => { const l = absorb(seen.filter(t => t.in === w), S.speck), out = K.smooth(['paint', 'trim', 'glass', 'lights_x'].flatMap(g => { const q = l.filter(t => t.group === g); return thin(q, Math.round(most[w](g) * (w === 'body' ? 1 : q.length / (l.length || 1)))) }), 0.6); for (const p of G.split(out)) K.comp(p); return out }
  const body = keep('body'), fork = keep('fork'), slide = keep('slide'), swing = keep('swing')
  body.push(...(S.add?.() || [])); fork.push(...(S.addFork?.() || []))
  if (S.dash) fork.push(...dash(S.dash))
  const has = ch => [body, fork, slide, swing].some(l => l.some(t => t.ch === ch)), miss = ['hl', 'tl', 'ifl', 'ifr', 'irl', 'irr'].filter(k => !has(CH[k]) && !(k === 'hl' && has(CH.hr)))
  // half the width between the rider's knees
  const knee = Math.max(...body.filter(t => { const c = G.centroid(t); return c[1] > S.peg[1] + 0.14 && c[1] < S.seats[0][1] + 0.06 && c[2] > S.seats[0][2] + 0.18 && c[2] < S.seats[0][2] + 0.5 }).map(t => Math.abs(G.centroid(t)[0])), 0.12)
  if (miss.length) console.log(cfg.id, 'has no lamps', miss.join())
  const grip = S.grip || gripOf(fork, S), stand = S.quad || S.stand === null ? null : kick(S.stand || [0.1, 0.27, 0.0])
  const out = assemble({ body, fork, slide, swing, stand, f: S.quad ? [S.x, f[1], f[2]] : f, r: S.quad ? [S.x, r[1], r[2]] : r, head, rake, pivot: S.quad ? [0, r[1], r[2] + 0.4] : pivot, WF: round.f, WR: round.r, cap: S.cap || 4600,
    def: { seats: S.seats, doorSide: [S.quad ? 1.0 : 0.65, S.seats[0][2]], engine: S.engine || [0, 0.45, 0.05], handlebar: [grip, [-grip[0], grip[1], grip[2]]], pegs: [S.peg, [-S.peg[0], S.peg[1], S.peg[2]]], ...(S.pipe ? { exhaust: S.pipe } : {}), ...(cfg.price || S.price ? { price: cfg.price || S.price } : {}), ...(S.crank ? { pedal: 1 } : {}), travel: S.travel || 0.07, knee: r3(knee) } })
  if (S.crank) out.nodes.push({ name: 'crank', pos: S.crank.at, items: byGroup(K.move(keep('crank'), S.crank.at.map(x => -x)), 900) })
  if (process.env.BIKES) console.log(cfg.id, 'tris', { body: body.length, fork: fork.length, slide: slide.length, swing: swing.length, f: round.f.length, r: round.r.length }, 'grip', grip)
  if (S.quad) {
    const F = out.nodes.find(n => n.name === 'wheel_f'), R = out.nodes.find(n => n.name === 'wheel_r')
    F.parent = R.parent = undefined; F.pos = [S.x, f[1], f[2]]; R.pos = [S.x, r[1], r[2]]
    out.nodes = out.nodes.filter(n => n.name !== 'swing' && n.name !== 'slider')
    for (const [n, w] of [['wheel_xf', F], ['wheel_xr', R]]) out.nodes.push({ name: n, pos: [-S.x, w.pos[1], w.pos[2]], rotY: true, items: w.items })
    Object.assign(out.def, { wheels: { f: [0, f[1], f[2]], r: [0, r[1], r[2]] }, follow: { xf: 'f', xr: 'r' }, quad: true })
  }
  return out
}
// grooves across the tread, a little proud so that they show
function treads(w, q, R, top, m) {
  const out = [], n = 26, dark = { ...m, tone: 'coal' }
  for (let i = 0; i < n; i++) for (const s of [1, -1]) {
    const a = (i + (s > 0 ? 0 : 0.5)) / n * Math.PI * 2, P = (x, e) => { const k = Math.abs(x) / w, h = (k < 0.55 ? R - (R - q) * 0.1 * k / 0.55 : R - (R - q) * (0.1 + 0.2 * (k - 0.55) / 0.31)) + 0.0012; return [x, h * Math.cos(a + e), h * Math.sin(a + e)] }
    for (const [x0, x1, e0, e1] of [[0.12, 0.5, 0, 0.05], [0.5, 0.84, 0.05, 0.075]]) out.push(...K.quad(P(s * w * x0, e0), P(s * w * x1, e1), P(s * w * x1, e1 + 0.022), P(s * w * x0, e0 + 0.022), [0, Math.cos(a), Math.sin(a)], dark))
  }
  return out
}
// a small lit dial in front of the rider: [y, z, tilt, half width]
function dash([y, z, tilt = 0.6, w = 0.045]) {
  const c = Math.cos(tilt), s = Math.sin(tilt), P = (x, u) => [x, y + u * c, z + u * s], n = [0, s, -c], back = P(0, 0).map((v, i) => v - n[i] * 0.012), h = w * 0.62
  return [...K.quad(P(-w, -h), P(w, -h), P(w, h), P(-w, h), n, lampMat(CH.sign, 'sign')), ...K.rotX(box(back, [w * 2.5, h * 2.7, 0.02], detail('plastic')), tilt, back)]
}
// side stand, drawn when it is down; the bike leans on it by 0.2 rad
function kick([x, y, z]) {
  const foot = [x + 0.13, 0.05, z + 0.03]
  return { at: [x, y, z], tris: [...K.tube([[x, y, z], [x + 0.05, y * 0.6, z + 0.01], foot], 0.011, 6, detail('iron')), ...box([foot[0] + 0.012, foot[1] - 0.004, foot[2]], [0.06, 0.012, 0.045], detail('iron'))] }
}
// the rider's hand: the middle of the outer end of the handlebar
function gripOf(fork, S) {
  const [z0, z1, y0, y1] = S.bars, p = []
  let m = 0
  for (const t of fork) for (const v of t.v) if (v.p[2] > z0 && v.p[2] < z1 && v.p[1] > y0 && v.p[1] < y1) { p.push(v.p); m = Math.max(m, v.p[0]) }
  const e = p.filter(q => q[0] > m - 0.11 && q[0] < m - 0.01), mean = k => e.reduce((s, q) => s + q[k], 0) / e.length
  return [r3(m - 0.06), r3(mean(1)), r3(mean(2))]
}

export const L = (ch, tone) => lampMat(ch, tone), side = (c, l) => (c[0] > 0 ? l : l + 1)
export { near, lum, rect, GREYS }
export const LOOKS = {
  razor: {
    price: 9600, dash: [0.97, 0.5, 0.6], pipe: [-0.17, 0.42, -0.62],
    f: [0, 0.3, 0.75], r: [0, 0.31, -0.62], head: [0, 0.93, 0.52], fork: [rect(0.38, 0.64, 0.83, 1.0), [[0.6, 0.4], [0.95, 0.5], [0.95, 0.67], [0.6, 0.67]]],
    seats: [[0, 0.8, -0.22], [0, 0.94, -0.62]], grip: [0.31, 0.9, 0.46], peg: [0.22, 0.31, -0.22],
    rim: (t, d) => (lum(t.c) > 120 ? 'steel' : 'rim'),
    look(t, [x, y, z]) {
      if (t.obj === 91) return 0
      if (t.obj === 7) return z > 0.7 && y < 0.85 ? L(side([x], CH.hl), 'headlamp') : z < -0.5 ? L(side([x], CH.tl), 'taillamp') : { ...K.glassMat(0) }
      if (t.c[0] > 110 && t.c[2] < 90 && t.c[0] - t.c[1] > 40) return z > 0 ? L(side([x], CH.ifl), 'amber') : y < 0.75 ? L(side([x], CH.irl), 'amber') : L(side([x], CH.tl), 'taillamp')
      if (y > 0.7 && z < -0.02 && z > -0.86 && Math.abs(x) < 0.13 && lum(t.c) < 90) return 'leather'
      return lum(t.c) < 70 ? (y < 0.36 && z > 0 ? 'dark' : 'iron') : near(t.c, GREYS)
    },
  },
  marrow: {
    price: 12500, dash: [0.99, 0.13, 0.9, 0.03], pipe: [-0.2, 0.2, -0.75], stand: [0.13, 0.2, -0.25],
    f: [0, 0.32, 1.05], r: [0, 0.33, -1.04], head: [0, 0.9, 0.22], strip: 0.075, plate: 1, wide: [0.08, 0.16], rf: 0.33, rr: 0.34, fork: [[[-0.32, 1.04], [-0.2, 1.26], [0.02, 1.2], [0.3, 0.98], [0.12, 0.88]], rect(0.16, 0.44, 0.76, 1.0)],
    seats: [[0, 0.58, -0.62], [0, 0.72, -1.0]], grip: [0.42, 1.13, -0.24], peg: [0.34, 0.33, 0.1], engine: [0, 0.35, -0.3],
    rim: (t) => (lum(t.c) < 60 ? 'iron' : 'chrome'),
    look(t, [x, y, z]) {
      const l = lum(t.c), gold = t.c[0] - t.c[2]
      if (z < -0.35 && z > -0.95 && y > 0.5 && y < 0.72 && Math.abs(x) < 0.16 && G.areaVec(t)[1] > 0) return 'leather'
      if (l < 45) return 'coal'
      if (gold > 25 && l < 128 && y > 0.35) return 0
      return l > 128 ? 'cream' : gold > 20 ? 'brass' : 'steel'
    },
    addFork: () => [...both(K.cyl([0.045, 0.875, 0.385], [0.045, 0.87, 0.41], 0.026, 0.024, 10, lampMat(CH.hl, 'headlamp'))), ...both(box([0.17, 0.78, 0.42], [0.05, 0.05, 0.06], lampMat(CH.ifl, 'amber')))],
    add: () => [...box([0, 0.66, -1.25], [0.1, 0.05, 0.04], lampMat(CH.tl, 'taillamp')), ...both(box([0.12, 0.6, -1.26], [0.05, 0.05, 0.05], lampMat(CH.irl, 'amber')))],
  },
  scooter: {
    price: 1700, dash: [1.06, 0.31, 0.7], pipe: [-0.15, 0.27, -0.72], stand: [0.1, 0.24, -0.15],
    f: [0, 0.213, 0.675], r: [0, 0.22, -0.64], head: [0, 1.0, 0.34], tyre: 0.72, rf: 0.222, rr: 0.226, fork: [rect(0.14, 0.5, 0.975, 1.3), [[0.44, 0.1], [0.95, 0.1], [0.9, 0.62], [0.52, 0.62]]],
    seats: [[0, 0.81, -0.18], [0, 0.83, -0.55]], grip: [0.26, 1.03, 0.25], peg: [0.13, 0.3, 0.17], engine: [0, 0.35, -0.5],
    look(t, [x, y, z]) {
      if (t.obj === 13) return 0
      const bright = lum(t.c) > 95
      if (bright && z > 0.33 && y > 0.98) return L(side([x], CH.hl), 'headlamp')
      if ((bright || z > 0.42 && y < 0.93 && y > 0.7 && t.obj === 38 && Math.abs(x) > 0.05 && G.areaVec(t)[2] > 0.3 * G.len(G.areaVec(t))) && z > 0.35 && y > 0.68) return L(side([x], CH.ifl), 'amber')
      if (z < -0.5 && y > 0.58 && y < 0.78 && (bright || t.c[0] - t.c[2] > 40)) return L(side([x], CH.tl), 'taillamp')
      if (y > 0.76 && z < 0.02) return 'leather'
      return near(t.c, GREYS)
    },
    add: () => both(box([0.115, 0.7, -0.79], [0.04, 0.035, 0.05], lampMat(CH.irl, 'amber'))),
  },
  classic: {
    price: 5400, dash: [1.07, 0.36, 0.7], pipe: [-0.1, 0.235, -0.98],
    f: [0, 0.305, 0.75], r: [0, 0.315, -0.62], head: [0, 1.0, 0.43], strip: 0.09, tyre: 0.8, rf: 0.325, rr: 0.32, wide: [0.08, 0.1], fork: [rect(0.12, 0.6, 0.83, 1.32), [[0.36, 0.1], [0.44, 0.1], [0.75, 0.3], [1.0, 0.55], [0.98, 0.7], [0.55, 0.72], [0.4, 0.5]]],
    seats: [[0, 0.8, -0.26], [0, 0.8, -0.46]], grip: [0.36, 1.065, 0.23], peg: [0.2, 0.28, -0.04], engine: [0, 0.45, 0.1],
    rim: () => 'chrome',
    look(t, [x, y, z]) {
      if (t.obj === 7) return 0
      if (t.obj === 2) return 'chrome'
      if (t.obj === 64) return L(x > 0 ? CH.hl : CH.hr, 'headlamp')
      if (t.obj === 35) return L(side([x], z > 0 ? CH.ifl : CH.irl), 'amber')
      if (t.obj === 65) return z > 0 ? L(side([x], CH.ifl), 'amber') : L(side([x], CH.tl), 'taillamp')
      if (y > 0.69 && z < -0.08) return 'leather'
      if (z < -0.86 && y > 0.4) return y > 0.5 ? L(side([x], CH.tl), 'taillamp') : 'plate'
      if (z > 0.4 && y > 0.8 || y > 1.0) return 'chrome'
      return z > -0.12 && z < 0.28 && y < 0.72 ? 'silver' : 'coal'
    },
    // the silencer is missing from the pack
    add: () => K.cyl([-0.1, 0.235, -0.18], [-0.1, 0.235, -0.98], 0.03, 0.04, 12, detail('chrome')),
  },
  naked: {
    price: 7200, dash: [1.08, 0.5, 0.7], pipe: [-0.12, 0.25, -0.35],
    f: [0, 0.28, 0.73], r: [0, 0.305, -0.71], lift: 0.04, head: [0, 0.95, 0.51], strip: 0.085, tyre: 0.77, fork: [rect(0.3, 0.64, 0.98, 1.28), rect(0.54, 0.76, 0.68, 1.08), [[0.42, 0.36], [0.95, 0.36], [0.92, 0.66], [0.5, 0.66]]],
    seats: [[0, 0.86, -0.14], [0, 0.97, -0.5]], grip: [0.32, 1.035, 0.43], peg: [0.23, 0.37, -0.2],
    rim: (t, d) => (d < 0.5 ? 'steel' : 'rimdark'),
    look(t, [x, y, z]) {
      if ([8, 24, 25].includes(t.obj)) return 'rubber'
      if (t.obj === 18) return 'grey'
      if (t.obj === 22) return 'orange'
      if (t.obj === 20) return 'steel'
      if (z > 0.6 && y > 0.7 && y < 0.94 && Math.abs(x) < 0.09 && lum(t.c) > 80 && t.c[0] - t.c[2] < 60) return L(side([x], CH.hl), 'headlamp')
      if (t.c[0] - t.c[2] > 45) return 0
      if (y > 0.82 && z < 0.02 && z > -0.62 && Math.abs(x) < 0.14) return 'leather'
      return near(t.c, GREYS)
    },
    add: () => [...box([0, 0.965, -0.665], [0.11, 0.035, 0.03], lampMat(CH.tl, 'taillamp')), ...both(box([0.12, 0.84, -0.84], [0.05, 0.03, 0.05], lampMat(CH.irl, 'amber')))],
    addFork: () => both(box([0.17, 0.92, 0.6], [0.06, 0.03, 0.05], lampMat(CH.ifl, 'amber'))),
  },
  quad: {
    price: 3900, pipe: [0.1, 0.62, -0.75],
    quad: 1, x: 0.5, rf: 0.28, rr: 0.245, wide: [0.16, 0.16], f: [0, 0.265, 0.665], r: [0, 0.235, -0.66], head: [0, 0.95, 0.27], strip: 0.045, tyre: 0.6, fork: [rect(0.05, 0.36, 0.97, 1.24)],
    seats: [[0, 0.86, -0.28], [0, 0.89, -0.6]], grip: [0.34, 1.165, 0.12], peg: [0.27, 0.4, 0.02], engine: [0, 0.5, 0.05],
    rim: () => 'rim',
    look(t, [x, y, z]) {
      if (t.obj === 3) return Math.abs(x) < 0.15 && z < 0.06 && z > -0.72 && y > 0.8 ? 'leather' : 0
      if (t.obj === 2) return 'steel'
      if (t.obj === 5) return 'rubber'
      return near(t.c, GREYS)
    },
    add: () => [...both(K.cyl([0.2, 0.74, 0.62], [0.2, 0.735, 0.68], 0.055, 0.05, 12, lampMat(CH.hl, 'headlamp'))), ...box([0, 0.8, -0.86], [0.16, 0.04, 0.03], lampMat(CH.tl, 'taillamp')), ...both(box([0.12, 0.8, -0.86], [0.05, 0.035, 0.03], lampMat(CH.irl, 'amber'))), ...both(box([0.29, 0.76, 0.6], [0.05, 0.03, 0.04], lampMat(CH.ifl, 'amber')))],
  },
}
