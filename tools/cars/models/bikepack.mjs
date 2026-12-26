// The motorbikes of Bikes Pack.zip, cut out by ../bikes.py: wheels, fork, lamps and paint are told apart by place and colour.
import fs from 'node:fs'
import * as K from './kit.mjs'
import { finish } from './bikes.mjs'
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

export function packBike(cfg) {
  const S = cfg.src, { f, r, head } = S, rake = Math.atan2(f[2] - head[2], head[1] - f[1]), wide = S.wide || [0.09, 0.14]
  // pieces hang together by touching; tiny ones (bolts, cables' ends) are never seen
  let parts = G.split(read(cfg.id)).map(tris => ({ tris, b: G.bounds(tris) })).filter(p => Math.max(...p.b.s) > 0.025)
  const wheel = (c, R, w, x0 = 0) => p => p.tris.every(t => t.v.every(v => Math.abs(v.p[0] - x0) < w && Math.hypot(v.p[1] - c[1], v.p[2] - c[2]) < R * 1.05))
  const axis = p => { const dz = p[2] - head[2], dy = p[1] - head[1]; return Math.abs(dz * Math.cos(rake) + dy * Math.sin(rake)) }
  const steers = p => { let n = 0, k = 0; for (const t of p.tris) for (const v of t.v) { k++; const [, y, z] = v.p; if ((axis(v.p) < (S.strip || 0.06) && y > f[1] - 0.06 && y < head[1] + 0.1) || S.fork.some(q => within(q, z, y))) n++ } return n > k * 0.97 }
  const skin = (t, where) => {
    const c = G.centroid(t), m = S.look(t, c, where)
    return { v: t.v, ...(typeof m === 'string' ? detail(m) : m === 0 ? { ...detail(null, { group: 'paint' }), role: 'body' } : m) }
  }
  const wheels = S.quad ? [[f, S.x, 'f'], [r, S.x, 'r']] : [[f, 0, 'f'], [r, 0, 'r']], round = {}
  for (const [c, x, k] of wheels) {
    const R = c[1] + (k === 'r' ? S.lift || 0 : 0), at = [x, R, c[2]], is = wheel(at, k === 'f' ? S.rf || c[1] : S.rr || c[1], wide[k === 'f' ? 0 : 1], x), mine = parts.filter(is)
    if (!mine.length) throw new Error(`${cfg.id}: no wheel ${k}`)
    parts = parts.filter(p => !is(p) && !(x && wheel([-x, R, c[2]], (k === 'f' ? S.rf : S.rr) * 1.04, wide[0] * 1.2, -x)(p)))
    const l = mine.flatMap(p => p.tris)
    inside(l, { loose: true, eps: 0.0015 })
    const rims = K.smooth(l.filter(t => t.near !== 0).map(t => { const q = G.centroid(t), d = Math.hypot(q[1] - at[1], q[2] - at[2]) / c[1], m = d > (S.tyre || 0.74) ? 'rubber' : S.rim?.(t, d) || 'rim'; return { v: t.v.map(v => G.vert(G.sub(v.p, at), v.n)), ...detail(m, { group: 'tyre' }) } }), 0.6)
    for (let i = rims.length; i--;) if (rims[i].v.some(v => Math.hypot(v.p[1], v.p[2]) > c[1] * (S.quad ? 1.06 : 1.02) && rims[i].tone !== 'rubber')) rims.splice(i, 1)
    // knobbly ones stay, round a plain core that reaches the ground when the knobs are thinned
    if (S.quad) { const w = wide[0] * 0.72, m = detail('rubber', { group: 'tyre' }); round[k] = [...rims, ...K.lathe([[-w * 0.8, c[1] * 0.62], [-w, c[1] * 0.85], [-w * 0.8, c[1] * 0.985], [w * 0.8, c[1] * 0.985], [w, c[1] * 0.85], [w * 0.8, c[1] * 0.62]], 24, m, { crease: 0.4 })]; continue }
    // thinned tyres turn into polygons: a clean one in the same size takes their place
    const rub = rims.filter(t => t.tone === 'rubber')
    if (!rub.length) throw new Error(`${cfg.id}: no tyre ${k}`)
    const B = G.bounds(rub), w = Math.min(wide[k === 'f' ? 0 : 1], B.s[0] / 2), q = c[1] * (S.tyre || 0.74), R1 = Math.min(c[1] * 1.01, Math.max(B.mx[1], -B.mn[1]))
    const m = detail('rubber', { group: 'tyre' })
    round[k] = [...rims.filter(t => t.tone !== 'rubber'), ...K.lathe([[-w * 0.6, q], [-w * 0.95, q + (R1 - q) * 0.25], [-w, q + (R1 - q) * 0.5], [-w * 0.72, R1 - (R1 - q) * 0.16], [0, R1], [w * 0.72, R1 - (R1 - q) * 0.16], [w, q + (R1 - q) * 0.5], [w * 0.95, q + (R1 - q) * 0.25], [w * 0.6, q]], 30, m, { crease: 0.4 })]
  }
  const all = parts.flatMap(p => { const s = steers(p); for (const t of p.tris) t.fork = s; return p.tris })
  inside(all, { loose: true, eps: 0.0015 })
  const seen = all.filter(t => t.near !== 0 && !(S.drop?.(t))).map(t => { const o = skin(t, t.fork); return { ...o, isFork: t.fork } })
  const keep = l => { const out = K.smooth(l, 0.6); for (const p of G.split(out)) K.comp(p); return out }
  const tris = keep(seen.filter(t => !t.isFork)), fork = keep(seen.filter(t => t.isFork))
  tris.push(...(S.add?.() || [])); fork.push(...(S.addFork?.() || []))
  const out = finish(tris, fork, { f: S.quad ? [S.x, f[1], f[2]] : f, r: S.quad ? [S.x, r[1], r[2]] : r, head, rake, WF: round.f, WR: round.r, cap: S.cap || 2600, def: { seats: S.seats, doorSide: [S.quad ? 1.0 : 0.65, S.seats[0][2]], engine: S.engine || [0, 0.45, 0.05], handlebar: [S.grip, [-S.grip[0], S.grip[1], S.grip[2]]], pegs: [S.peg, [-S.peg[0], S.peg[1], S.peg[2]]] } })
  if (S.quad) {
    const F = out.nodes.find(n => n.name === 'wheel_f'), R = out.nodes.find(n => n.name === 'wheel_r')
    F.parent = undefined; F.pos = [S.x, f[1], f[2]]
    for (const [n, w] of [['wheel_xf', F], ['wheel_xr', R]]) out.nodes.push({ name: n, pos: [-S.x, w.pos[1], w.pos[2]], rotY: true, items: w.items })
    Object.assign(out.def, { wheels: { f: [0, f[1], f[2]], r: [0, r[1], r[2]] }, follow: { xf: 'f', xr: 'r' }, quad: true })
  }
  return out
}

const L = (ch, tone) => lampMat(ch, tone), side = (c, l) => (c[0] > 0 ? l : l + 1)
export const LOOKS = {
  razor: {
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
    f: [0, 0.213, 0.675], r: [0, 0.22, -0.64], head: [0, 1.0, 0.34], tyre: 0.72, rf: 0.222, rr: 0.226, fork: [rect(0.14, 0.5, 0.975, 1.3), [[0.44, 0.1], [0.95, 0.1], [0.9, 0.62], [0.52, 0.62]]],
    seats: [[0, 0.81, -0.18], [0, 0.83, -0.55]], grip: [0.26, 1.03, 0.25], peg: [0.13, 0.3, 0.17], engine: [0, 0.35, -0.5],
    look(t, [x, y, z]) {
      if (t.obj === 13) return 0
      const bright = lum(t.c) > 95
      if (bright && z > 0.33 && y > 0.98) return L(side([x], CH.hl), 'headlamp')
      if (bright && z > 0.35 && y > 0.68) return L(side([x], CH.ifl), 'amber')
      if (z < -0.5 && y > 0.58 && y < 0.78 && (bright || t.c[0] - t.c[2] > 40)) return L(side([x], CH.tl), 'taillamp')
      if (y > 0.76 && z < 0.02) return 'leather'
      return near(t.c, GREYS)
    },
  },
  classic: {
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
    quad: 1, x: 0.5, rf: 0.28, rr: 0.245, wide: [0.16, 0.16], f: [0, 0.265, 0.665], r: [0, 0.235, -0.66], head: [0, 0.95, 0.27], strip: 0.045, tyre: 0.6, fork: [rect(0.05, 0.36, 0.97, 1.24)],
    seats: [[0, 0.86, -0.28], [0, 0.89, -0.6]], grip: [0.34, 1.165, 0.12], peg: [0.27, 0.4, 0.02], engine: [0, 0.5, 0.05],
    rim: () => 'rim',
    look(t, [x, y, z]) {
      if (t.obj === 3) return Math.abs(x) < 0.15 && z < 0.06 && z > -0.72 && y > 0.8 ? 'leather' : 0
      if (t.obj === 2) return 'steel'
      if (t.obj === 5) return 'rubber'
      return near(t.c, GREYS)
    },
    add: () => [...both(K.cyl([0.2, 0.74, 0.62], [0.2, 0.735, 0.68], 0.055, 0.05, 12, lampMat(CH.hl, 'headlamp'))), ...box([0, 0.8, -0.86], [0.16, 0.04, 0.03], lampMat(CH.tl, 'taillamp'))],
  },
}
