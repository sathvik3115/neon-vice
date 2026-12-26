import * as K from './kit.mjs'
import { toMesh } from '../process.mjs'
const { G, CH, detail, painted, box, rbox, both, tube, cyl, curve, lampMat, glassMat, blob, loft, ellipse, body } = K
const r3 = x => +x.toFixed(3)
const byGroup = (tris, cap = 4000) => { const m = new Map(); for (const t of tris) { const g = t.group === 'lights_x' ? 'lights' : t.group; if (!m.has(g)) m.set(g, []); m.get(g).push({ ...t, group: g }) } return [...m].map(([group, l]) => ({ group, mesh: toMesh(l, null, Math.max(60, Math.round(cap * l.length / tris.length)), { maxError: 0.06, flags: ['Prune'] }) })).filter(i => i.mesh.idx.length) }

// the fork turns about the raked steering axis: steer (tilted) > fork > wheel_f
function steering(forkTris, head, rake, wf, cap) {
  const local = p => { const d = G.sub(p, head), c = Math.cos(rake), s = Math.sin(rake); return [d[0], d[1] * c - d[2] * s, d[1] * s + d[2] * c] }
  const L = forkTris.map(t => ({ ...t, v: t.v.map(v => { const n = local(G.sub(v.n, head.map(x => -x))); return G.vert(local(v.p), n, v.uv) }) }))
  return { nodes: [{ name: 'steer', pos: head, rotX: -rake, items: [] }, { name: 'fork', parent: 'steer', pos: [0, 0, 0], items: byGroup(L, cap) }], at: local(wf) }
}
const wheelOf = (tris) => {
  const tyre = tris.filter(t => t.tone === 'rubber'), rest = tris.filter(t => t.tone !== 'rubber')
  if (tyre.length > 700 || !rest.length) return toMesh(tris, null, 1800, { maxError: 0.06, flags: ['Prune'] })
  const a = toMesh(tyre, null, 9999), b = toMesh(rest, null, 1000, { maxError: 0.06, flags: ['Prune'] }), n = a.pos.length / 3
  return { pos: [...a.pos, ...b.pos], nor: [...a.nor, ...b.nor], uv: [...a.uv, ...b.uv], col: [...a.col, ...b.col], idx: [...a.idx, ...b.idx.map(i => i + n)] }
}
export function finish(tris, fork, { f, r, head, rake, WF, WR, def, cap }) {
  const S = steering(fork, head, rake, f, cap), wf = wheelOf(WF), wr = wheelOf(WR)
  const nodes = [...S.nodes, { name: 'wheel_f', parent: 'fork', pos: S.at, items: [{ group: 'tyre', mesh: wf }] }, { name: 'wheel_r', pos: r, items: [{ group: 'tyre', mesh: wr }] }]
  const hl = fork.filter(t => t.ch === CH.hl)
  const b = G.bounds([...tris, ...fork, ...K.move(WF, f), ...K.move(WR, r)])
  return { tris, nodes, lodExtra: fork, def: { length: r3(b.s[2]), width: r3(b.s[0]), height: r3(b.mx[1]), wheels: { f, r }, wheelRadius: f[1], wheelRadiusRear: r[1], wheelBase: r3(f[2] - r[2]), rake: r3(rake), ...(hl.length ? { headlight: G.bounds(hl).c.map(r3) } : {}), ...def } }
}
const mirror = (x, y, z, c) => both([...tube([[c[0], c[1], c[2]], [x * 0.8, y - 0.03, z], [x, y, z]], 0.007, 4, detail('plastic')), ...blob([x, y + 0.02, z], [0.13, 0.085, 0.05], detail('plastic'), 8, 4), ...box([x, y + 0.02, z - 0.026], [0.1, 0.06, 0.004], detail('chrome'))])
const blinker = (x, y, z, ch) => both([...cyl([x * 0.55, y, z], [x, y, z], 0.008, 0.008, 5, detail('plastic')), ...blob([x, y, z], [0.05, 0.045, 0.07], lampMat(ch, 'amber'), 8, 4)])
const ribbed = (c, d, r, h, n, tone, extra) => Array.from({ length: n }, (_, i) => { const k = (i + 0.5) / n * h, p = c.map((x, j) => x + d[j] * (k - h / n * 0.28)), q = c.map((x, j) => x + d[j] * (k + h / n * 0.28)); return cyl(p, q, r, r, 10, detail(tone), [1, 1]) }).flat()

export function sports() {
  const f = [0, 0.3, 0.72], r = [0, 0.31, -0.71], rake = 0.42, head = [0, 0.92, 0.44]
  const ring = (z, y, a, b, p = 2.6, n = 16) => ellipse([0, y, z], a, b, n, 'z', p)
  const P = painted()
  // half fairing, tank, tail
  let fair = loft([ring(0.83, 0.79, 0.05, 0.05), ring(0.8, 0.79, 0.12, 0.1), ring(0.72, 0.79, 0.19, 0.17), ring(0.58, 0.77, 0.235, 0.23), ring(0.42, 0.72, 0.25, 0.27), ring(0.26, 0.66, 0.235, 0.25)], P, { caps: [1, 0], crease: 0.5 })
  let low = loft([ring(0.42, 0.44, 0.16, 0.13), ring(0.36, 0.44, 0.2, 0.2), ring(0.18, 0.42, 0.22, 0.22), ring(-0.05, 0.36, 0.2, 0.16), ring(-0.26, 0.29, 0.13, 0.08), ring(-0.36, 0.27, 0.06, 0.04)], P, { crease: 0.5 })
  const white = (t, poly) => G.carve(t, { view: 'side', poly, from: ['paint'], set: { group: 'trim', tone: 'white', mark: 1 } })
  fair = G.carve(fair, { view: 'front', poly: Array.from({ length: 12 }, (_, i) => [0.125 * Math.cos(i * Math.PI / 6), 0.8 + 0.06 * Math.sin(i * Math.PI / 6)]), z: [0.68, 1], from: ['paint'], set: { group: 'lights_x', ch: CH.hl, tone: 'headlamp' } })
  fair = white(fair, [[0.2, 0.62], [0.9, 0.72], [0.9, 0.765], [0.2, 0.69]]); low = white(low, [[-0.45, 0.3], [0.5, 0.47], [0.5, 0.53], [-0.45, 0.35]])
  const tank = loft([ring(0.3, 0.86, 0.06, 0.05), ring(0.27, 0.88, 0.13, 0.09), ring(0.14, 0.9, 0.175, 0.125), ring(-0.02, 0.89, 0.165, 0.12), ring(-0.16, 0.85, 0.11, 0.085), ring(-0.22, 0.82, 0.08, 0.05)], P, { crease: 0.4 })
  let tail = loft([ring(-0.2, 0.75, 0.09, 0.07), ring(-0.36, 0.765, 0.135, 0.075), ring(-0.6, 0.83, 0.13, 0.07), ring(-0.82, 0.9, 0.095, 0.05), ring(-0.93, 0.925, 0.05, 0.025)], P, { crease: 0.4 })
  tail = white(tail, [[-0.95, 0.88], [-0.2, 0.71], [-0.2, 0.74], [-0.95, 0.91]])
  const screen = loft([ring(0.7, 0.93, 0.13, 0.03, 2, 12), ring(0.62, 0.99, 0.155, 0.06, 2, 12), ring(0.5, 1.06, 0.14, 0.05, 2, 12), ring(0.43, 1.1, 0.1, 0.03, 2, 12)], glassMat(0), { caps: [0, 0], crease: 0.2 }).filter(t => G.centroid(t)[1] > 0.9 && G.areaVec(t)[1] > 0)
  const tris = [...K.comp(fair), ...K.comp(low), ...K.comp(tank), ...K.comp(tail), ...K.comp(screen),
    ...rbox([0, 0.845, -0.3], [0.24, 0.07, 0.3], 0.03, detail('leather')), ...K.rotX(rbox([0, 0.9, -0.62], [0.19, 0.05, 0.32], 0.02, detail('leather')), 0.24, [0, 0.9, -0.62]),
    ...rbox([0, 0.52, 0.02], [0.3, 0.3, 0.34], 0.04, detail('dark')), ...rbox([0, 0.42, -0.14], [0.36, 0.2, 0.24], 0.05, detail('grey')), ...both(K.lathe([[0, 0.085], [0.025, 0.08], [0.03, 0]], 12, detail('silver'), { c: [0.18, 0.42, -0.12] })),
    ...both(tube([[0.06, 0.88, 0.4], [0.14, 0.78, 0.2], [0.15, 0.6, -0.14], [0.1, 0.42, -0.26]], 0.028, 6, detail('silver'))), ...both(tube([[0.1, 0.42, -0.25], [0.11, 0.36, -0.5], [0.105, 0.31, -0.74]], 0.026, 6, detail('silver'))), ...both(tube([[0.1, 0.68, -0.2], [0.09, 0.76, -0.5], [0.05, 0.86, -0.82]], 0.014, 5, detail('dark'))),
    ...cyl([0, 0.4, -0.42], [0, 0.68, -0.3], 0.035, 0.035, 8, detail('red')), ...cyl([-0.14, 0.31, -0.71], [0.14, 0.31, -0.71], 0.022, 0.022, 8, detail('dark')),
    ...tube(curve([[0.0, 0.3, 0.3], [-0.12, 0.25, 0.1], [-0.17, 0.26, -0.25], [-0.19, 0.4, -0.55]], 3), 0.025, 7, detail('silver')), ...cyl([-0.19, 0.39, -0.52], [-0.2, 0.56, -0.92], 0.05, 0.056, 12, detail('silver')), ...cyl([-0.2, 0.555, -0.915], [-0.2, 0.562, -0.935], 0.036, 0.036, 10, detail('plastic')),
    ...box([0, 0.71, -0.82], [0.13, 0.16, 0.02], detail('plastic')), ...box([0, 0.69, -0.835], [0.16, 0.1, 0.008], detail('plate')), ...rbox([0, 0.885, -0.915], [0.13, 0.045, 0.05], 0.01, lampMat(CH.tl, 'taillamp')),
    ...blinker(0.27, 0.78, 0.62, CH.ifl), ...blinker(0.17, 0.79, -0.8, CH.irl), ...mirror(0.33, 1.05, 0.54, [0.17, 0.95, 0.6]),
    ...both(cyl([0.14, 0.33, -0.24], [0.25, 0.33, -0.25], 0.014, 0.014, 6, detail('silver'))), ...both(cyl([0.1, 0.45, -0.55], [0.22, 0.45, -0.56], 0.012, 0.012, 6, detail('silver'))), ...tube([[0.08, 0.27, -0.2], [0.18, 0.12, -0.26]], 0.012, 5, detail('dark')),
    ...tube(curve([[0.075, 0.42, -0.2], [0.075, 0.39, -0.45], [0.075, 0.37, -0.71]], 2), 0.012, 4, detail('dark')), ...tube(curve([[0.075, 0.36, -0.2], [0.075, 0.28, -0.45], [0.075, 0.25, -0.71]], 2), 0.012, 4, detail('dark')), ...K.prism('side', [[-0.4, 0.62], [-0.55, 0.66], [-0.85, 0.63], [-0.98, 0.52], [-0.95, 0.51], [-0.83, 0.6], [-0.56, 0.625]], -0.08, 0.08, detail('plastic'))]
  const guard = Array.from({ length: 8 }, (_, i) => { const a = 0.8 + i * 0.22; return [0, f[1] + 0.335 * Math.sin(a), f[2] + 0.335 * Math.cos(a)] })
  const fork = [...both(cyl([0.095, 0.3, 0.72], [0.095, 0.99, 0.41], 0.024, 0.024, 8, detail('silver'))), ...both(cyl([0.095, 0.28, 0.73], [0.095, 0.52, 0.622], 0.034, 0.032, 8, detail('dark'))), ...cyl([-0.11, 0.3, 0.72], [0.11, 0.3, 0.72], 0.02, 0.02, 6, detail('dark')), ...box([0, 0.94, 0.43], [0.26, 0.035, 0.09], detail('dark')),
    ...both(cyl([0.1, 0.95, 0.44], [0.33, 0.93, 0.36], 0.014, 0.014, 6, detail('plastic'))), ...both(cyl([0.23, 0.938, 0.395], [0.36, 0.928, 0.35], 0.021, 0.021, 7, detail('dark'))), ...both(tube([[0.2, 0.955, 0.46], [0.34, 0.94, 0.42]], 0.006, 4, detail('silver'))),
    ...K.comp(loft(guard.map(p => { const n = G.norm(G.sub(p, f)); return [[-0.075, -0.035], [-0.075, 0], [-0.04, 0.014], [0.04, 0.014], [0.075, 0], [0.075, -0.035]].map(([x, h]) => [x, p[1] + n[1] * h, p[2] + n[2] * h]) }), painted(), { crease: 0.5 }))]
  return finish(tris, fork, { f, r, head, rake, WF: K.bikeWheel({ r: 0.3, w: 0.12, blades: 3, tone: 'white', seg: 22 }), WR: K.bikeWheel({ r: 0.31, w: 0.17, blades: 3, tone: 'white', seg: 22 }), def: { seats: [[0, 0.88, -0.27], [0, 0.95, -0.6]], doorSide: [0.65, -0.2], engine: [0, 0.5, 0.1], handlebar: [[0.3, 0.935, 0.375], [-0.3, 0.935, 0.375]], pegs: [[0.2, 0.34, -0.25], [-0.2, 0.34, -0.25]] } })
}

export function chopper() {
  const f = [0, 0.35, 1.16], r = [0, 0.33, -0.7], rake = 0.66, head = [0, 0.86, 0.72]
  const ring = (z, y, a, b, p = 2, n = 16) => ellipse([0, y, z], a, b, n, 'z', p)
  const tank = loft([ring(0.58, 0.87, 0.035, 0.03), ring(0.52, 0.875, 0.09, 0.065), ring(0.36, 0.87, 0.145, 0.095), ring(0.2, 0.84, 0.14, 0.09), ring(0.02, 0.785, 0.085, 0.055), ring(-0.1, 0.74, 0.03, 0.025)], painted(), { crease: 0.3 })
  const flame = (s, pts) => G.carve(tank, { view: 'side', poly: pts, from: ['paint'], set: { group: 'trim', tone: 'amber', mark: 1 } })
  let tk = flame(1, [[0.6, 0.83], [0.6, 0.93], [0.42, 0.9], [0.24, 0.855], [0.42, 0.85]])
  const arcs = (c, R, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [a, [0, c[1] + R * Math.sin(a), c[2] + R * Math.cos(a)]] })
  const mud = (c, R, a0, a1, n, w) => K.comp(loft(arcs(c, R, a0, a1, n).map(([a, p]) => [[-w, -0.07], [-w, 0], [-w * 0.6, 0.022], [w * 0.6, 0.022], [w, 0], [w, -0.07], [w * 0.92, -0.07], [w * 0.92, -0.01], [-w * 0.92, -0.01], [-w * 0.92, -0.07]].map(([x, h]) => [x, p[1] + Math.sin(a) * h, p[2] + Math.cos(a) * h])), painted(), { crease: 0.5 }))
  const cylHead = s => { const d = [0, Math.cos(0.39), s * Math.sin(0.39)], b = [0, 0.47, 0.13 + s * 0.05]; return [...cyl(b, b.map((x, j) => x + d[j] * 0.3), 0.055, 0.055, 10, detail('dark')), ...ribbed(b.map((x, j) => x + d[j] * 0.05), d, 0.083, 0.19, 7, 'silver'), ...cyl(b.map((x, j) => x + d[j] * 0.25), b.map((x, j) => x + d[j] * 0.31), 0.085, 0.07, 10, detail('chrome'))] }
  const tris = [...K.comp(tk), ...mud(r, 0.385, 0.7, 3.0, 11, 0.125),
    ...K.comp(loft([ring(0.02, 0.685, 0.06, 0.03), ring(-0.1, 0.67, 0.13, 0.045), ring(-0.27, 0.675, 0.165, 0.05), ring(-0.4, 0.73, 0.14, 0.055), ring(-0.46, 0.78, 0.09, 0.04)], detail('leather'), { crease: 0.3 })), ...K.rotX(rbox([0, 0.82, -0.6], [0.19, 0.06, 0.28], 0.03, detail('leather')), 0.12, [0, 0.82, -0.6]),
    ...tube(curve([[0.1, 0.55, -0.78], [0.1, 0.9, -0.84], [0.085, 1.28, -0.94], [0, 1.36, -0.96], [-0.085, 1.28, -0.94], [-0.1, 0.9, -0.84], [-0.1, 0.55, -0.78]], 4), 0.012, 6, detail('chrome')), ...K.rotX(rbox([0, 1.08, -0.86], [0.17, 0.3, 0.05], 0.02, detail('leather')), 0.24, [0, 1.08, -0.86]),
    ...tube(curve([[0, 0.9, 0.7], [0, 0.8, 0.1], [0, 0.66, -0.3], [0, 0.6, -0.36]], 3), 0.024, 7, detail('dark')), ...tube(curve([[0, 0.8, 0.72], [0, 0.55, 0.6], [0, 0.29, 0.46], [0, 0.27, 0.3]], 3), 0.024, 7, detail('dark')), ...both(tube(curve([[0.02, 0.28, 0.42], [0.11, 0.25, 0.3], [0.13, 0.25, -0.2], [0.13, 0.33, -0.7]], 3), 0.02, 6, detail('dark'))), ...both(tube(curve([[0, 0.68, -0.28], [0.12, 0.55, -0.45], [0.13, 0.33, -0.7]], 3), 0.018, 6, detail('dark'))),
    ...K.blob([0, 0.38, 0.12], [0.26, 0.26, 0.42], detail('silver'), 14, 7, 2.6), ...both(K.lathe([[0, 0.12], [0.03, 0.115], [0.045, 0.08], [0.05, 0]], 14, detail('chrome'), { c: [0.11, 0.37, 0.12] })), ...rbox([0, 0.42, -0.2], [0.2, 0.22, 0.2], 0.03, detail('dark')), ...cylHead(1), ...cylHead(-1), ...K.lathe([[0, 0.085], [0.03, 0.09], [0.05, 0.06], [0.055, 0]], 14, detail('chrome'), { c: [-0.1, 0.66, 0.13], dir: -1 }),
    ...tube(curve([[-0.06, 0.66, 0.34], [-0.13, 0.55, 0.42], [-0.17, 0.28, 0.3], [-0.18, 0.24, 0], [-0.18, 0.27, -0.5]], 4), 0.024, 8, detail('chrome')), ...tube(curve([[-0.06, 0.66, 0.0], [-0.14, 0.5, -0.02], [-0.18, 0.33, -0.1], [-0.18, 0.35, -0.4]], 4), 0.024, 8, detail('chrome')), ...cyl([-0.18, 0.26, -0.42], [-0.18, 0.31, -1.1], 0.034, 0.042, 12, detail('chrome')), ...cyl([-0.18, 0.345, -0.36], [-0.18, 0.4, -1.04], 0.034, 0.042, 12, detail('chrome')),
    ...cyl([-0.18, 0.309, -1.098], [-0.18, 0.311, -1.106], 0.032, 0.032, 10, detail('plastic')), ...cyl([-0.18, 0.399, -1.038], [-0.18, 0.401, -1.046], 0.032, 0.032, 10, detail('plastic')), ...cyl([-0.15, 0.33, -0.7], [0.15, 0.33, -0.7], 0.022, 0.022, 8, detail('chrome')),
    ...both(cyl([0.1, 0.33, 0.44], [0.27, 0.34, 0.46], 0.014, 0.014, 6, detail('chrome'))), ...both(cyl([0.13, 0.4, -0.42], [0.24, 0.4, -0.42], 0.012, 0.012, 6, detail('chrome'))), ...tube([[0.1, 0.25, 0.05], [0.2, 0.09, -0.1]], 0.012, 5, detail('dark')),
    ...box([0.13, 0.5, -0.99], [0.02, 0.14, 0.18], detail('plate')).map(t => t), ...K.lathe([[0, 0.05], [0.05, 0.045], [0.06, 0]], 10, lampMat(CH.tl, 'taillamp'), { c: [0, 0.7, -0.93], axis: 'z', dir: -1 }).map(t => ({ ...t, tone: 'taillamp' })), ...cyl([0, 0.7, -0.93], [0, 0.66, -0.86], 0.05, 0.03, 10, detail('chrome')), ...blinker(0.17, 0.62, -0.92, CH.irl)]
  const lamp = [0, 0.86, 1.0]
  const fork = [...both(cyl([0.085, 0.35, 1.16], [0.085, 0.98, 0.665], 0.021, 0.021, 8, detail('chrome'))), ...both(cyl([0.085, 0.33, 1.175], [0.085, 0.55, 1.002], 0.031, 0.029, 8, detail('silver'))), ...cyl([-0.1, 0.35, 1.16], [0.1, 0.35, 1.16], 0.018, 0.018, 6, detail('chrome')), ...box([0, 0.93, 0.7], [0.23, 0.035, 0.08], detail('chrome')), ...box([0, 0.77, 0.82], [0.23, 0.035, 0.08], detail('chrome')),
    ...K.lathe([[-0.13, 0.03], [-0.11, 0.07], [-0.03, 0.092], [0, 0.095], [0.005, 0.085]], 14, detail('chrome'), { c: lamp, axis: 'z' }), ...K.lathe([[0.002, 0.086], [0.018, 0.06], [0.024, 0]], 14, lampMat(CH.hl, 'headlamp'), { c: lamp, axis: 'z' }), ...cyl([0, 0.82, 0.83], [0, 0.85, 0.94], 0.018, 0.018, 6, detail('chrome')),
    ...both(tube(curve([[0.05, 0.95, 0.69], [0.16, 1.1, 0.67], [0.27, 1.27, 0.6], [0.36, 1.29, 0.5], [0.4, 1.26, 0.38]], 4), 0.013, 6, detail('chrome'))), ...both(cyl([0.372, 1.283, 0.47], [0.402, 1.255, 0.35], 0.021, 0.021, 7, detail('plastic'))), ...both(tube([[0.36, 1.27, 0.55], [0.42, 1.24, 0.42]], 0.006, 4, detail('chrome'))), ...mirror(0.42, 1.43, 0.52, [0.36, 1.29, 0.5]), ...blinker(0.2, 0.78, 0.86, CH.ifl)]
  return finish(tris, fork, { f, r, head, rake, WF: K.bikeWheel({ r: 0.35, w: 0.09, blades: 0, spokes: 28, tone: 'chrome', seg: 24 }), WR: K.bikeWheel({ r: 0.33, w: 0.2, blades: 0, spokes: 28, tone: 'chrome', seg: 24 }), def: { seats: [[0, 0.72, -0.25], [0, 0.85, -0.6]], doorSide: [0.7, -0.2], engine: [0, 0.6, 0.13], handlebar: [[0.39, 1.27, 0.41], [-0.39, 1.27, 0.41]], pegs: [[0.22, 0.34, 0.45], [-0.22, 0.34, 0.45]] } })
}
