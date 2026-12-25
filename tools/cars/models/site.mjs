// Building machinery and city maintenance vehicles. Everything that moves is a node: drum, boom, tele, stick, bucket,
// blade, brush_l, brush_r, basket. Resting poses are repeated in lodExtra for the far levels, which show no nodes.
import * as K from './kit.mjs'
import { toMesh } from '../process.mjs'
import { site as R } from './road.mjs'
const { G, CH, detail, painted, box, rbox, both, pane, body, tube, cyl, lathe, prism, lampMat, sideText, text, move, rotX } = K
const r3 = (x) => +x.toFixed(3), D = Math.PI / 180
const amber = (c, s) => box(c, s, lampMat(CH.red, 'amber'))
const hazard = (c, s, n, ax = 0) => Array.from({ length: n }, (_, i) => { const q = [...c], z = [...s]; z[ax] = s[ax] / n; q[ax] = c[ax] - s[ax] / 2 + (i + 0.5) * z[ax]; return box(q, z, detail(i % 2 ? 'plastic' : 'yellow', { mark: 1 })) }).flat()
const groups = (tris, budget = 900) => { const by = {}; for (const t of tris) (by[t.group === 'paint' ? 'paint' : 'trim'] ??= []).push({ ...t, group: t.group === 'paint' ? 'paint' : 'trim' }); return Object.entries(by).map(([group, l]) => ({ group, mesh: toMesh(l, null, budget) })) }
const node = (name, pos, tris, o = {}) => ({ name, pos, items: groups(tris, o.budget), ...o })
// where a chain of nodes puts its triangles at rest
const rest = (tris, ...at) => at.reduce((t, p) => move(t, p), tris)
const W = (cfg, spec, F, B = F) => R.wheels(cfg, spec, [K.roadWheel(F), K.roadWheel(B)])
const finish = (tris, nodes, wheels, spec, r, extra, def) => {
  const b = G.bounds([...tris, ...extra])
  return { tris, lodExtra: extra, nodes: [...wheels.nodes, ...nodes], def: { ...R.lists(b), ...R.base(spec, r), wheels: wheels.pos, ...def } }
}
// square cab with glass all round, open to the back frame: diggers, dozers, rollers
function cab([x, y, z], [w, h, d], { roof = 'white', lean = 0.08 } = {}) {
  const X = w / 2, Z = d / 2, y1 = y + h, P = (s, t, k) => [x + s * X * (1 - lean * k), y + (y1 - y) * k, z + t * Z * (1 - lean * k)]
  const posts = [[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([s, t]) => tube([P(s, t, 0), P(s, t, 1)], 0.045, 5, painted()))
  const glass = [[[-1, 1], [1, 1], 0], [[1, -1], [-1, -1], 1], [[1, 1], [1, -1], 2], [[-1, -1], [-1, 1], 3]].flatMap(([a, b, zone]) => {
    const q = [P(a[0], a[1], 0.34), P(b[0], b[1], 0.34), P(b[0], b[1], 0.96), P(a[0], a[1], 0.96)], n = zone < 2 ? [0, 0, zone ? -1 : 1] : [zone === 2 ? 1 : -1, 0, 0]
    return K.quad(...q, n, K.glassMat(zone))
  })
  const low = [[0, 1], [0, -1], [1, 0], [-1, 0]].flatMap(([s, t]) => (s ? box([x + s * X * 0.985, y + h * 0.17, z], [0.04, h * 0.34, d * 0.94], painted()) : box([x, y + h * 0.17, z + t * Z * 0.985], [w * 0.94, h * 0.34, 0.04], painted())))
  return [...posts, ...glass, ...low, ...rbox([x, y1 + 0.03, z], [w * 1.06, 0.09, d * 1.06], 0.03, detail(roof)), ...box([x, y + 0.03, z], [w * 0.96, 0.05, d * 0.96], detail('cabin')), ...K.seat(x, y + 0.42, z - d * 0.1, 0.46), ...rbox([x, y + 0.5, z + Z * 0.72], [w * 0.6, 0.3, 0.16], 0.03, detail('plastic')), ...both(tube([[x + 0.16, y + 0.4, z + Z * 0.6], [x + 0.18, y + 0.78, z + Z * 0.45]], 0.014, 4, detail('plastic')))]
}
const ram = (a, b, r = 0.055) => { const m = a.map((v, i) => (v + b[i]) / 2); return [...cyl(a, m, r, r, 7, detail('dark')), ...cyl(m, b, r * 0.6, r * 0.6, 7, detail('chrome'))] }
const rail = (pts, r = 0.02, tone = 'yellow') => tube(pts, r, 5, detail(tone))
const stack = (x, y, z, h = 0.7) => [...cyl([x, y, z], [x, y + h, z], 0.05, 0.05, 8, detail('grey')), ...cyl([x, y + h, z], [x, y + h + 0.09, z - 0.05], 0.05, 0.05, 8, detail('dark'))]

// ---------------------------------------------------------------- cement mixer
export function mixer(cfg) {
  const c = R.lorryCab(), spec = { f: 2.5, r: -1.75, x: 0.88, xr: 0.87, y: 0.46 }, tilt = -13 * D, at = [0, 2.02, -0.95]
  const L = 1.95, prof = [[-L, 0], [-L, 0.48, 'grey'], [-L + 0.12, 0.62, 'white'], [-0.75, 1.02, 'red'], [-0.35, 1.08, 'white'], [0.55, 1.08, 'white'], [0.95, 0.98, 'red'], [1.25, 0.84, 'white'], [L - 0.12, 0.5, 'white'], [L, 0.44, 'grey'], [L, 0]]
  const drum = lathe(prof, 18, detail('white'), { axis: 'z' })
  // fins show that it turns
  for (let i = 0; i < 6; i++) for (const s of [0, 1]) { const a = i / 6 * Math.PI * 2 + s * 0.35, z = s ? 0.55 : -0.2; drum.push(...K.comp(box([0, 0, 0], [0.1, 0.05, 0.85], detail('grey')).map((t) => ({ ...t, v: t.v.map((v) => { const p = [v.p[0], v.p[1] + 1.09], n = v.n, C = Math.cos(a), S = Math.sin(a); return G.vert([p[0] * C - p[1] * S, p[0] * S + p[1] * C, v.p[2] + z], [n[0] * C - n[1] * S, n[0] * S + n[1] * C, n[2]]) }) })))) }
  const tris = [...c.tris, ...R.chassis(-3.2, 2.9), ...R.axle(-1.75, 0.46, 0.8), ...R.axle(2.5, 0.46, 0.8), ...R.flaps(0.87, -1.75, 0.46),
    ...both(prism('side', [[0.95, 0.82], [1.25, 0.82], [1.12, 1.75], [0.92, 1.75]], 0.62, 0.74, painted())), ...box([0, 1.6, 1.02], [1.36, 0.2, 0.14], painted()),
    ...both(prism('side', [[-3.05, 0.82], [-2.5, 0.82], [-2.62, 2.2], [-2.85, 2.2]], 0.66, 0.78, painted())), ...box([0, 2.14, -2.74], [1.44, 0.12, 0.16], painted()),
    ...cyl([0, 1.62, 1.08], [0, 1.6, 0.98], 0.36, 0.36, 12, detail('grey')), ...cyl([-0.62, 1.32, 1.42], [0.62, 1.32, 1.42], 0.27, 0.27, 12, detail('silver')),
    ...prism('side', [[-2.72, 2.95], [-3.2, 3.18], [-3.2, 3.24], [-2.62, 3.24]], -0.4, 0.4, detail('silver')), ...prism('side', [[-2.92, 2.08], [-3.22, 1.86], [-3.52, 1.18], [-3.42, 1.14], [-3.1, 1.7], [-2.88, 1.92]], -0.2, 0.2, detail('silver')),
    ...both(rail([[0.74, 0.9, -3.12], [0.74, 2.6, -3.08], [0.42, 3.2, -2.95]], 0.022)), ...[1.1, 1.45, 1.8, 2.15].flatMap((y) => box([-0.92, y, -2.98], [0.34, 0.03, 0.03], detail('yellow'))),
    ...both(box([1.0, 0.68, 0.35], [0.05, 0.42, 1.7], detail('dark'))), ...both(hazard([1.03, 0.52, 0.35], [0.01, 0.1, 1.7], 8, 2)), ...stack(-0.95, 1.0, 1.52, 1.55),
    ...R.rear(0.88, 0.72, -3.28), ...rbox([0, 0.52, -3.26], [2.1, 0.13, 0.12], 0.03, detail('dark')), ...R.plate(0.7, -3.31), ...amber([0.7, 2.42, 2.35], [0.2, 0.12, 0.2]), ...text('TUMBLER', [0, 1.33, 3.44], [1, 0, 0], [0, 1, 0], [0, 0.05, 1], 0.12, 'white')]
  const w = W(cfg, spec, { r: 0.46, w: 0.27, tone: 'white', hub: 'silver', dish: 0.02 }, { r: 0.46, w: 0.5, tone: 'white', hub: 'silver', dish: 0.14 })
  return { ...finish(tris, [{ name: 'cradle', pos: at, rotX: tilt, items: [] }, node('drum', [0, 0, 0], drum, { parent: 'cradle', budget: 900 })], w, spec, 0.46, rest(rotX(drum, tilt), at), { bodyWidth: 2.24, seats: [[0.45, 1.36, 2.3], [-0.45, 1.36, 2.3]], doorSide: [1.5, 2.4], engine: [0, 1.0, 3.0], nodes: { drum: 1 } }), parts: c.info }
}

// ---------------------------------------------------------------- lift truck for lamps and lines
export function lift(cfg) {
  const c = R.lorryCab(), spec = { f: 2.5, r: -1.6, x: 0.88, xr: 0.86, y: 0.43 }, z0 = -3.05
  const boom = [...rbox([0, 0, 2.35], [0.34, 0.36, 5.0], 0.03, painted()), ...cyl([-0.24, 0, 0], [0.24, 0, 0], 0.2, 0.2, 10, detail('dark')), ...hazard([0, 0, 4.5], [0.35, 0.3, 0.5], 4, 2)]
  const tele = [...rbox([0, 0, 0.1], [0.24, 0.25, 4.6], 0.02, detail('silver')), ...cyl([-0.2, 0, 2.42], [0.2, 0, 2.42], 0.13, 0.13, 8, detail('dark'))]
  const B = 0.56, basket = [...box([0, -0.62, 0.62], [1.12, 0.06, 0.92], detail('grey')), ...rbox([0, -0.3, 0.62], [1.14, 0.6, 0.94], 0.03, detail('white')).filter((t) => Math.abs(t.v[0].n[1]) < 0.7), ...rail([[-B, 0.42, 0.16], [B, 0.42, 0.16], [B, 0.42, 1.08], [-B, 0.42, 1.08], [-B, 0.42, 0.16]]), ...[[-B, 0.16], [B, 0.16], [B, 1.08], [-B, 1.08]].flatMap(([x, z]) => rail([[x, -0.05, z], [x, 0.42, z]])), ...box([0, -0.3, 0.1], [0.3, 0.5, 0.12], detail('dark'))]
  const at = [0, 2.42, -2.1], on = [0, 0, 2.75], end = [0, 0.46, 2.45]
  const locker = (z, d) => both([...rbox([0.82, 1.32, z], [0.5, 0.74, d], 0.03, painted()), ...box([1.075, 1.36, z], [0.01, 0.6, d - 0.12], detail('white', { mark: 1 })), ...box([1.085, 1.18, z], [0.02, 0.03, 0.2], detail('chrome'))])
  const tris = [...c.tris, ...R.chassis(-2.95, 2.9), ...R.axle(-1.6, 0.43, 0.8), ...R.axle(2.5, 0.43, 0.8), ...R.flaps(0.86, -1.6, 0.43),
    ...box([0, 0.92, (z0 + 1.55) / 2], [2.16, 0.1, 1.55 - z0], detail('grey')), ...locker(0.95, 1.1), ...locker(-0.25, 1.1), ...both(hazard([1.086, 0.92, -0.75], [0.012, 0.1, 4.55], 18, 2)),
    ...cyl([0, 0.96, -2.1], [0, 1.25, -2.1], 0.52, 0.52, 16, detail('dark')), ...prism('side', [[-2.55, 1.25], [-1.6, 1.25], [-1.82, 2.6], [-2.36, 2.6]], -0.32, -0.2, painted()), ...prism('side', [[-2.55, 1.25], [-1.6, 1.25], [-1.82, 2.6], [-2.36, 2.6]], 0.2, 0.32, painted()),
    ...both(rbox([1.0, 0.62, -2.75], [0.22, 0.24, 0.24], 0.02, detail('yellow'))), ...both(rbox([1.0, 0.62, 1.28], [0.22, 0.24, 0.24], 0.02, detail('yellow'))), ...rail([[-0.3, 2.35, 1.62], [-0.3, 2.5, 1.62], [0.3, 2.5, 1.62], [0.3, 2.35, 1.62]], 0.03, 'dark'),
    ...[0, 1, 2].flatMap((i) => K.lathe([[0, 0.17], [0.04, 0.16], [0.3, 0.05], [0.42, 0.03], [0.42, 0]], 8, detail('amber'), { c: [0.7, 0.97 + i * 0.1, -2.7], axis: 'y' })),
    ...R.rear(0.88, 0.72, z0 - 0.02), ...rbox([0, 0.55, z0], [2.1, 0.13, 0.12], 0.03, detail('dark')), ...R.plate(0.74, z0 - 0.06), ...amber([0.6, 2.42, 2.4], [0.34, 0.13, 0.22]), ...amber([-0.6, 2.42, 2.4], [0.34, 0.13, 0.22]), ...sideText('CITY LIGHT', 1.082, 1.5, 0.35, 0.17, 'navy')]
  const w = W(cfg, spec, { r: 0.43, w: 0.25, tone: 'white', hub: 'silver', dish: 0.02 }, { r: 0.43, w: 0.46, tone: 'white', hub: 'silver', dish: 0.14 })
  const nodes = [node('boom', at, boom, { budget: 300 }), node('tele', on, tele, { parent: 'boom', budget: 200 }), node('basket', end, basket, { parent: 'tele', budget: 500 })]
  return { ...finish(tris, nodes, w, spec, 0.43, [...rest(boom, at), ...rest(tele, at, on), ...rest(basket, at, on, end)], { bodyWidth: 2.22, seats: [[0.45, 1.36, 2.3], [-0.45, 1.36, 2.3]], doorSide: [1.5, 2.4], engine: [0, 1.0, 3.0], boomAt: at, teleAt: on, basketAt: end }), parts: c.info }
}

// ---------------------------------------------------------------- street sweeper
export function sweeper(cfg) {
  const spec = { f: 0.95, r: -1.35, x: 0.72, xr: 0.7, y: 0.36 }
  let t = body([{ z: 2.32, y0: 0.5, y1: 1.1, w0: 0.74, wb: 0.8, w1: 0.78, yb: 0.85, r: 0.05 }, { z: 2.26, y0: 0.44, y1: 1.22, w0: 0.8, wb: 0.86, w1: 0.82 }, { z: 2.02, y1: 2.02, w1: 0.76, r: 0.12, yb: 1.12 }, { z: 1.9, y1: 2.1, r: 0.15 }, { z: 0.72, y1: 2.12 }, { z: 0.68, y1: 2.08 }])
  t = pane(t, 'front', [[-0.72, 1.22], [0.72, 1.22], [0.66, 1.94], [-0.66, 1.94]], { test: K.frontOut, z: [1.9, 2.3], zone: 0 })
  t = pane(t, 'side', [[0.84, 1.16], [2.06, 1.16], [1.9, 1.92], [0.84, 1.92]], { test: K.sideOut })
  t = K.arch(t, { z: 0.95, y: 0.36, r: 0.44, x: 0.86, y0: 0.44 })
  const [cut, info] = R.seal(t, { door_f: R.door([[0.82, 0.86], [1.7, 0.86], [2.1, 1.12], [1.94, 2.0], [0.82, 2.0]]) })
  const disc = (s) => [...cyl([0, 0.1, 0], [0, 0.17, 0], 0.1, 0.07, 8, detail('dark')), ...cyl([0, 0.06, 0], [0, 0.12, 0], 0.3, 0.26, 14, detail('grey')), ...Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return tube([[0.26 * Math.cos(a), 0.08, 0.26 * Math.sin(a)], [0.42 * Math.cos(a + 0.2 * s), -0.1, 0.42 * Math.sin(a + 0.2 * s)]], [0.035, 0.05], 4, detail(i % 2 ? 'amber' : 'wood')) }).flat()]
  const L = disc(1), RR = disc(-1), pl = [0.72, 0.16, 1.98], pr = [-0.72, 0.16, 1.98]
  const tris = [...cut, ...K.lining(cut, () => true), ...R.cockpit(1.12, 0.62, 1.4, { x: 0.36 }), ...box([0, 0.62, 1.4], [1.5, 0.05, 1.3], detail('cabin')), ...R.chassis(-1.9, 2.1, 0.52),
    ...rbox([0, 1.35, -0.78], [1.62, 1.35, 2.5], 0.1, painted()), ...prism('side', [[-2.02, 0.85], [-2.3, 1.05], [-2.3, 1.6], [-2.02, 2.0]], -0.76, 0.76, detail('silver')), ...both(box([0.82, 1.5, -0.78], [0.012, 0.16, 2.3], detail('green', { mark: 1 }))), ...sideText('KEEP IT CLEAN', 0.822, 1.2, -0.8, 0.15, 'green'),
    ...both(tube(K.curve([[0.72, 0.42, 1.95], [0.86, 0.62, 1.5], [0.78, 0.6, 1.1]], 3), 0.035, 5, detail('dark'))), ...tube(K.curve([[0.35, 0.22, 0.1], [0.5, 0.6, 0.2], [0.55, 1.2, 0.56], [0.4, 1.9, 0.5]], 3), 0.13, 8, detail('plastic')), ...box([0, 0.2, 0.1], [1.3, 0.16, 0.3], detail('dark')),
    ...R.front(0.6, 0.78, 2.32, 0.08), ...rbox([0, 0.5, 2.34], [1.6, 0.16, 0.1], 0.03, detail('dark')), ...R.plate(0.62, 2.38), ...R.rear(0.66, 0.78, -2.06), ...R.plate(0.62, -2.1), ...hazard([0, 0.98, 2.34], [1.0, 0.1, 0.02], 8), ...amber([0.42, 2.2, 1.5], [0.26, 0.14, 0.2]), ...amber([-0.42, 2.2, 1.5], [0.26, 0.14, 0.2]), ...amber([0, 2.12, -1.9], [0.3, 0.12, 0.14])]
  const w = W(cfg, spec, { r: 0.36, w: 0.22, tone: 'white', hub: 'grey', dish: 0.02 })
  return { ...finish(tris, [node('brush_l', pl, L, { budget: 260 }), node('brush_r', pr, RR, { budget: 260 })], w, spec, 0.36, [...rest(L, pl), ...rest(RR, pr)], { bodyWidth: 1.72, seats: [[0.36, 0.98, 1.08], [-0.36, 0.98, 1.08]], doorSide: [1.3, 1.3], engine: [0, 1.0, -1.7] }), parts: info }
}

// ---------------------------------------------------------------- wheeled digger
export function digger(cfg) {
  const spec = { f: 1.3, r: -1.3, x: 0.92, y: 0.5 }
  const boom = [...prism('side', [[-0.12, -0.16], [0.1, 0.2], [1.5, 1.52], [1.85, 1.55], [3.0, 0.92], [2.94, 0.72], [1.7, 1.18], [0.3, -0.12]], -0.16, 0.16, painted()), ...ram([0, -0.35, 0.5], [0, 0.95, 1.25], 0.07), ...ram([0, 1.68, 1.35], [0, 1.2, 2.75], 0.06)]
  const stick = [...prism('side', [[-0.42, 0.26], [0.02, 0.24], [0.16, -0.1], [-0.16, -1.92], [-0.32, -1.92], [-0.2, -0.1]], -0.12, 0.12, painted()), ...ram([0, 0.1, 0.2], [0, -1.35, 0.1], 0.05)]
  const bucket = [...prism('side', [[0.16, 0.08], [0.12, -0.22], [-0.1, -0.72], [-0.55, -0.88], [-0.95, -0.62], [-1.0, -0.5], [-0.56, -0.62], [-0.2, -0.45], [-0.06, 0.02]], -0.44, 0.44, detail('dark')), ...both(prism('side', [[0.12, -0.02], [-0.1, -0.7], [-0.55, -0.86], [-0.96, -0.6], [-0.5, -0.1]], 0.42, 0.47, detail('grey'))), ...[-0.34, -0.11, 0.11, 0.34].flatMap((x) => box([x, -0.5, -1.04], [0.09, 0.05, 0.2], detail('silver')))]
  const at = [-0.28, 1.62, 0.85], on = [0, 0.78, 2.98], end = [0, -1.88, -0.24]
  const c = cab([0.44, 1.32, 0.42], [0.86, 1.5, 1.3])
  const tris = [...R.chassis(-1.9, 1.9, 0.72), ...rbox([0, 0.82, 0], [1.3, 0.34, 3.6], 0.06, detail('dark')), ...R.axle(1.3, 0.5, 0.8), ...R.axle(-1.3, 0.5, 0.8), ...both(box([0.92, 1.05, 1.3], [0.5, 0.05, 1.05], detail('dark'))), ...both(box([0.92, 1.05, -1.3], [0.5, 0.05, 1.05], detail('dark'))),
    ...cyl([0, 0.98, -0.1], [0, 1.18, -0.1], 0.7, 0.7, 18, detail('grey')), ...rbox([0, 1.26, -0.35], [2.05, 0.16, 2.9], 0.04, detail('dark')), ...rbox([0, 1.78, -1.12], [2.02, 0.9, 1.35], 0.12, painted()), ...rbox([-0.72, 1.62, 0.2], [0.55, 0.58, 1.2], 0.05, painted()), ...rbox([0, 1.72, -1.88], [2.0, 0.84, 0.28], 0.12, detail('grey')), ...hazard([0, 1.72, -2.025], [1.8, 0.16, 0.012], 12), ...both(box([1.013, 1.9, -1.1], [0.01, 0.36, 0.9], detail('dark', { mark: 1 }))),
    ...c, ...stack(-0.62, 2.2, -1.1, 0.5), ...prism('side', [[2.0, 0.42], [2.12, 0.42], [2.16, 1.02], [2.04, 1.02]], -1.1, 1.1, painted()), ...both(ram([0.4, 0.8, 1.7], [0.4, 0.72, 2.06], 0.05)), ...sideText('BURROW', 1.022, 1.52, -1.1, 0.16, 'plastic'),
    ...both(cyl([0.3, 1.24, 1.12], [0.3, 1.24, 1.16], 0.07, 0.07, 10, lampMat(CH.hl, 'headlamp'))), ...both(box([0.9, 0.84, -1.92], [0.16, 0.12, 0.04], lampMat(CH.tl, 'taillamp'))), ...both(box([0.74, 0.84, -1.92], [0.1, 0.12, 0.04], lampMat(CH.irl, 'amber'))), ...both(box([0.95, 0.84, 1.92], [0.12, 0.12, 0.04], lampMat(CH.ifl, 'amber'))), ...amber([0.44, 2.96, 0.0], [0.17, 0.15, 0.17])]
  const w = W(cfg, spec, { r: 0.5, w: 0.34, tone: 'yellow', hub: 'grey', dish: 0.06 })
  const nodes = [node('boom', at, boom, { budget: 260 }), node('stick', on, stick, { parent: 'boom', budget: 160 }), node('bucket', end, bucket, { parent: 'stick', budget: 260 })]
  return finish(tris, nodes, w, spec, 0.5, [...rest(boom, at), ...rest(stick, at, on), ...rest(bucket, at, on, end)], { length: 4.3, bodyWidth: 2.2, seats: [[0.44, 1.76, 0.34]], doorSide: [1.6, 0.5], engine: [0, 1.7, -1.4] })
}

// ---------------------------------------------------------------- bulldozer
export function dozer(cfg) {
  const spec = { f: 1.25, r: -1.25, x: 0.98, y: 0.5 }
  const loop = [[-1.72, 0.42], [-1.6, 0.14], [-1.3, 0.02], [1.3, 0.02], [1.62, 0.16], [1.74, 0.48], [1.58, 0.86], [1.25, 1.0], [-1.25, 1.0], [-1.6, 0.84]]
  const shoes = Array.from({ length: 15 }, (_, i) => box([0.98, 1.0, -1.4 + i * 0.2], [0.56, 0.05, 0.07], detail('grey'))).flat()
  const track = both([...prism('side', loop, 0.72, 0.74, detail('dark')), ...prism('side', loop, 0.74, 1.24, detail('rubber')).filter((t) => Math.abs(t.v[0].n[0]) < 0.7 || true), ...shoes, ...prism('side', loop.map(([z, y]) => [z * 0.8, 0.5 + (y - 0.5) * 0.62]), 1.235, 1.262, detail('grey')), ...[-0.8, -0.4, 0, 0.4, 0.8].flatMap((z) => cyl([1.255, 0.3, z], [1.29, 0.3, z], 0.12, 0.12, 10, painted())), ...[-1.22, 1.22].flatMap((z) => cyl([1.255, 0.5, z], [1.3, 0.5, z], 0.32, 0.32, 14, painted()))])
  const blade = [...prism('side', [[0.62, -0.42], [0.72, -0.44], [0.5, -0.12], [0.44, 0.22], [0.52, 0.6], [0.7, 0.86], [0.6, 0.86], [0.36, 0.6], [0.28, 0.22], [0.34, -0.14]], -1.5, 1.5, painted()), ...box([0, -0.4, 0.68], [3.02, 0.12, 0.05], detail('silver')), ...both(prism('side', [[0.3, -0.42], [0.74, -0.44], [0.74, 0.86], [0.42, 0.7], [0.26, 0.2]], 1.48, 1.53, detail('dark'))), ...both(prism('side', [[0.4, -0.2], [0.4, 0.06], [-1.5, 0.08], [-1.5, -0.1]], 1.36, 1.46, painted()))]
  const at = [0, 0.5, 1.62]
  const tris = [...track, ...rbox([0, 0.72, 0], [1.3, 0.62, 3.2], 0.06, detail('dark')), ...rbox([0, 1.42, 0.88], [1.02, 0.94, 1.7], 0.08, painted()), ...Array.from({ length: 6 }, (_, i) => box([0, 1.12 + i * 0.12, 1.74], [0.8, 0.05, 0.03], detail('dark'))).flat(), ...rbox([0, 1.12, -0.9], [2.1, 0.34, 1.5], 0.05, painted()), ...both(box([0.98, 1.08, 0.1], [0.62, 0.05, 2.9], painted())),
    ...cab([0, 1.28, -0.55], [1.26, 1.42, 1.3]), ...rbox([0, 1.35, -1.55], [1.5, 0.75, 0.6], 0.08, detail('grey')), ...prism('side', [[-1.85, 1.1], [-2.35, 0.9], [-2.3, 0.35], [-2.15, 0.35], [-2.15, 0.75], [-1.85, 0.8]], -0.09, 0.09, detail('dark')), ...both(prism('side', [[-1.85, 1.1], [-2.35, 0.9], [-2.3, 0.35], [-2.15, 0.35], [-2.15, 0.75], [-1.85, 0.8]], 0.5, 0.62, detail('dark'))), ...stack(0.3, 1.88, 1.05, 0.75),
    ...both(ram([0.62, 1.5, 1.3], [0.72, 0.85, 2.02], 0.06)), ...sideText('RAMHORN', 0.516, 1.42, 0.85, 0.17, 'plastic'), ...both(cyl([0.38, 1.72, 1.72], [0.38, 1.72, 1.77], 0.08, 0.08, 10, lampMat(CH.hl, 'headlamp'))), ...both(box([0.6, 1.6, -1.86], [0.14, 0.12, 0.04], lampMat(CH.tl, 'taillamp'))), ...amber([0.3, 2.85, -0.8], [0.17, 0.15, 0.17])]
  // the sprockets inside the tracks are its wheels
  const w = W(cfg, spec, { r: 0.48, w: 0.4, seg: 12, tone: 'grey', hub: 'dark', dish: 0.05, holes: 0 })
  return finish(tris, [node('blade', at, blade, { budget: 420 })], w, spec, 0.48, rest(blade, at), { length: 4.6, bodyWidth: 2.56, seats: [[0, 1.72, -0.62]], doorSide: [1.75, -0.5], engine: [0, 1.4, 1.1], tracked: 1 })
}

// ---------------------------------------------------------------- road roller
export function roller(cfg) {
  const spec = { f: 1.18, r: -1.18, x: 0.41, y: 0.6 }
  const tris = [...both(prism('side', [[-1.2, 0.52], [1.2, 0.52], [1.2, 0.72], [0.62, 1.3], [-0.62, 1.3], [-1.2, 0.72]], 0.84, 0.92, painted())), ...rbox([0, 1.0, 0], [1.66, 0.5, 1.05], 0.05, detail('dark')), ...rbox([0, 1.42, 1.02], [1.5, 0.44, 1.15], 0.1, painted()), ...rbox([0, 1.42, -1.0], [1.5, 0.44, 1.15], 0.1, painted()), ...hazard([0, 1.42, 1.605], [1.3, 0.14, 0.012], 10), ...hazard([0, 1.42, -1.585], [1.3, 0.14, 0.012], 10),
    ...both(box([0.84, 0.62, 1.18], [0.1, 0.16, 0.5], painted())), ...both(box([0.84, 0.62, -1.18], [0.1, 0.16, 0.5], painted())), ...box([0, 1.28, 0], [1.5, 0.05, 0.95], detail('grey')), ...K.seat(0, 1.55, -0.12, 0.5), ...K.helm(0, 1.92, 0.36, 0.19, 0.5), ...cyl([0, 1.3, 0.42], [0, 1.9, 0.36], 0.05, 0.03, 6, detail('dark')),
    ...both(tube([[0.72, 1.3, 0.48], [0.72, 2.7, 0.46]], 0.035, 5, detail('dark'))), ...both(tube([[0.72, 1.3, -0.48], [0.72, 2.7, -0.46]], 0.035, 5, detail('dark'))), ...rbox([0, 2.74, 0], [1.72, 0.08, 1.35], 0.03, painted()), ...stack(-0.5, 1.6, 1.25, 0.35), ...sideText('FLATFOOT', 0.925, 0.92, 0, 0.13, 'plastic'),
    ...both(cyl([0.55, 1.5, 1.6], [0.55, 1.5, 1.64], 0.08, 0.08, 10, lampMat(CH.hl, 'headlamp'))), ...both(box([0.58, 1.5, -1.6], [0.14, 0.12, 0.04], lampMat(CH.tl, 'taillamp'))), ...amber([0, 2.86, 0], [0.18, 0.16, 0.18])]
  const drum = lathe([[-0.4, 0, 'grey'], [-0.4, 0.56, 'grey'], [-0.4, 0.6, 'silver'], [0.4, 0.6, 'silver'], [0.4, 0.56, 'grey'], [0.36, 0.5, 'dark'], [0.36, 0.16, 'grey'], [0.4, 0.14, 'grey'], [0.4, 0, 'grey']], 20, detail('silver', { group: 'tyre' }))
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; drum.push(...cyl([0.35, 0.34 * Math.cos(a), 0.34 * Math.sin(a)], [0.375, 0.34 * Math.cos(a), 0.34 * Math.sin(a)], 0.07, 0.07, 6, detail('plastic', { group: 'tyre' }))) }
  const w = R.wheels(cfg, spec, [drum, drum])
  return finish(tris, [], w, spec, 0.6, [], { bodyWidth: 1.86, seats: [[0, 1.66, -0.1]], doorSide: [1.4, 0], engine: [0, 1.4, 1.1] })
}

// ---------------------------------------------------------------- mobile crane
export function crane(cfg) {
  const spec = { f: 3.0, r: -2.6, x: 0.98, y: 0.52 }
  let t = body([{ z: 4.42, y0: 0.6, y1: 1.2, w0: 1.1, wb: 1.14, w1: 1.08, yb: 0.95, r: 0.06 }, { z: 4.34, y0: 0.52, y1: 1.4, w0: 1.16, wb: 1.2, w1: 1.14 }, { z: 4.08, y1: 2.06, w1: 1.08, r: 0.1, yb: 1.35 }, { z: 3.95, y1: 2.14, r: 0.14 }, { z: 2.75, y1: 2.16 }, { z: 2.7, y1: 2.12 }])
  t = pane(t, 'front', [[-1.0, 1.42], [1.0, 1.42], [0.94, 1.98], [-0.94, 1.98]], { test: K.frontOut, z: [3.9, 4.4], zone: 0 })
  t = pane(t, 'side', [[2.9, 1.38], [4.12, 1.38], [3.98, 1.96], [2.9, 1.96]], { test: K.sideOut })
  t = K.arch(t, { z: 3.0, y: 0.52, r: 0.62, x: 1.2, y0: 0.52 })
  const [cut, info] = R.seal(t, { door_f: R.door([[3.05, 1.12], [4.1, 1.12], [4.16, 1.36], [4.0, 2.04], [2.84, 2.04], [2.84, 1.36]]) })
  const boom = [...prism('side', [[-0.3, -0.3], [0.2, -0.34], [6.6, -0.26], [6.6, 0.26], [0.2, 0.34], [-0.3, 0.3]], -0.3, 0.3, painted()), ...hazard([0, 0, 6.4], [0.62, 0.54, 0.4], 4, 2), ...cyl([-0.4, 0, 0], [0.4, 0, 0], 0.22, 0.22, 10, detail('dark')), ...cyl([-0.32, 0.5, 0.7], [0.32, 0.5, 0.7], 0.22, 0.22, 10, detail('grey'))]
  const tele = [...rbox([0, 0, 0], [0.46, 0.4, 6.3], 0.03, detail('silver')), ...cyl([-0.22, -0.12, 3.25], [0.22, -0.12, 3.25], 0.2, 0.2, 10, detail('dark')), ...rbox([0, 0, 3.12], [0.4, 0.42, 0.3], 0.03, painted())]
  const at = [0, 2.42, -2.35], on = [0, 0, 3.45]
  const loose = both(lathe([[-0.17, 0], [-0.17, 0.44, 'dark'], [-0.15, 0.52, 'rubber'], [0.15, 0.52, 'rubber'], [0.17, 0.48, 'rubber'], [0.15, 0.32, 'silver'], [0.08, 0.2, 'grey'], [0.12, 0.1, 'grey'], [0.12, 0]], 14, detail('rubber'), { c: [0.98, 0.52, -1.25] }))
  const tris = [...cut, ...K.lining(cut, () => true), ...R.cockpit(3.35, 0.78, 1.9, { x: 0.52 }), ...box([0, 0.8, 3.5], [2.1, 0.05, 1.4], detail('cabin')), ...R.chassis(-4.2, 3.6, 0.8), ...R.axle(3.0, 0.52, 0.85), ...R.axle(-2.6, 0.52, 0.85), ...R.axle(-1.25, 0.52, 0.85), ...loose, ...both(box([0.98, 1.12, -1.95], [0.5, 0.05, 2.7], detail('dark'))),
    ...box([0, 1.2, -0.8], [2.36, 0.14, 6.9], painted()), ...both(rbox([0.9, 0.84, 1.1], [0.6, 0.62, 1.8], 0.05, detail('grey'))), ...both(rbox([1.0, 0.66, 2.05], [0.36, 0.3, 0.3], 0.03, detail('yellow'))), ...both(rbox([1.0, 0.66, -3.75], [0.36, 0.3, 0.3], 0.03, detail('yellow'))), ...both(hazard([1.186, 1.2, -0.8], [0.012, 0.12, 6.7], 26, 2)),
    ...cyl([0, 1.26, -1.7], [0, 1.44, -1.7], 0.85, 0.85, 20, detail('dark')), ...rbox([0, 1.52, -2.1], [1.7, 0.18, 2.8], 0.04, detail('grey')), ...both(prism('side', [[-2.9, 1.6], [-1.7, 1.6], [-2.05, 2.72], [-2.62, 2.72]], 0.36, 0.48, painted())), ...rbox([0, 1.92, -3.55], [2.2, 0.8, 0.8], 0.1, painted()), ...hazard([0, 1.92, -3.957], [1.9, 0.2, 0.012], 12), ...cab([0.82, 1.58, -1.1], [0.72, 1.12, 1.1]), ...both(ram([0.2, 1.62, -0.9], [0.2, 2.1, 0.3], 0.09)),
    ...R.front(0.86, 0.92, 4.42, 0.1), ...rbox([0, 0.56, 4.44], [2.3, 0.26, 0.14], 0.04, detail('dark')), ...hazard([0, 0.56, 4.515], [2.0, 0.14, 0.012], 14), ...R.plate(0.78, 4.44), ...R.rear(0.95, 0.86, -4.26), ...R.plate(0.8, -4.3), ...R.markers([-0.8, 0.8], 2.16, 4.0), ...amber([0.8, 2.26, 3.2], [0.2, 0.14, 0.2]), ...amber([-0.8, 2.26, 3.2], [0.2, 0.14, 0.2]), ...sideText('HERON 40', 1.2, 1.24, 3.4, 0.0001, 'white').slice(0, 0), ...sideText('HERON', 1.106, 1.92, -3.55, 0.24, 'plastic')]
  const w = W(cfg, spec, { r: 0.52, w: 0.34, tone: 'silver', hub: 'grey', dish: 0.05 })
  return { ...finish(tris, [node('boom', at, boom, { budget: 260 }), node('tele', on, tele, { parent: 'boom', budget: 260 })], w, spec, 0.52, [...rest(boom, at), ...rest(tele, at, on)], { length: 8.9, bodyWidth: 2.42, seats: [[0.52, 1.18, 3.32], [-0.52, 1.18, 3.32]], doorSide: [1.65, 3.5], engine: [0, 1.0, -3.6], boomAt: at, teleAt: on }), parts: info }
}

// ---------------------------------------------------------------- refuse truck: loads at the back, steps for the crew
export function refuse(cfg) {
  const c = R.lorryCab(), spec = { f: 2.5, r: -1.7, x: 0.88, xr: 0.87, y: 0.45 }, zb = -3.0
  const shell = prism('side', [[1.42, 0.98], [1.42, 2.72], [1.2, 2.86], [-2.0, 2.86], [-2.3, 2.7], [-2.3, 0.98]], -1.12, 1.12, painted())
  const tail = [...prism('side', [[-2.3, 0.72], [-2.3, 2.74], [-2.72, 2.66], [-3.2, 1.98], [-3.2, 1.42], [-2.78, 1.36], [-2.7, 0.98], [-3.16, 0.86], [-3.16, 0.7]], 0.98, 1.13, painted()), ...prism('side', [[-2.3, 0.72], [-2.3, 2.74], [-2.72, 2.66], [-3.2, 1.98], [-3.2, 1.42], [-2.78, 1.36], [-2.7, 0.98], [-3.16, 0.86], [-3.16, 0.7]], -1.13, -0.98, painted()),
    ...prism('side', [[-2.36, 2.72], [-2.72, 2.64], [-3.18, 1.98], [-3.18, 1.8], [-2.66, 2.4], [-2.36, 2.5]], -0.99, 0.99, painted()), ...prism('side', [[-2.32, 0.72], [-3.14, 0.72], [-3.14, 0.88], [-2.7, 0.94], [-2.4, 1.3], [-2.32, 1.9]], -0.99, 0.99, detail('dark')), ...box([0, 1.7, -2.44], [1.94, 1.2, 0.05], detail('plastic'))]
  const tris = [...c.tris, ...R.chassis(-2.6, 2.9), ...R.axle(-1.7, 0.45, 0.8), ...R.axle(2.5, 0.45, 0.8), ...R.flaps(0.87, -1.7, 0.45), ...shell, ...tail,
    ...[0.95, 0.35, -0.25, -0.85, -1.45, -2.0].flatMap((z) => both(box([1.135, 1.86, z], [0.05, 1.7, 0.09], painted()))), ...both(box([1.13, 1.3, -0.45], [0.012, 0.2, 3.5], detail('green', { mark: 1 }))),
    ...both(box([0.86, 0.42, -3.28], [0.5, 0.05, 0.34], detail('grey'))), ...both(rail([[0.72, 0.42, -3.14], [0.72, 0.7, -3.12]], 0.025)), ...both(rail([[1.18, 1.2, -3.0], [1.24, 1.2, -3.12], [1.24, 2.0, -3.12], [1.18, 2.0, -3.0]], 0.022)),
    ...both(ram([1.17, 1.4, -2.2], [1.17, 2.35, -2.75], 0.045)), ...stack(-0.95, 1.0, 1.52, 1.6), ...R.rear(0.88, 0.62, -3.18), ...R.plate(0.66, -3.2), ...both(hazard([0.86, 0.8, -3.17], [0.44, 0.09, 0.01], 4)), ...amber([0.7, 2.94, -2.0], [0.2, 0.13, 0.2]), ...amber([-0.7, 2.94, -2.0], [0.2, 0.13, 0.2]), ...amber([0, 2.42, 2.4], [0.5, 0.13, 0.22]),
    ...sideText('CITY CLEAN', 1.165, 2.16, -0.5, 0.3, 'white')]
  const w = W(cfg, spec, { r: 0.45, w: 0.26, tone: 'white', hub: 'silver', dish: 0.02 }, { r: 0.45, w: 0.5, tone: 'white', hub: 'silver', dish: 0.14 })
  return { ...finish(tris, [], w, spec, 0.45, [], { bodyWidth: 2.26, seats: [[0.45, 1.36, 2.3], [-0.45, 1.36, 2.3]], doorSide: [1.5, 2.4], engine: [0, 1.0, 3.0] }), parts: c.info }
}
