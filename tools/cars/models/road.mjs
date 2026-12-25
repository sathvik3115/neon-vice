import * as K from './kit.mjs'
import { cutParts } from '../parts.mjs'
import { toMesh } from '../process.mjs'
const { G, CH, detail, painted, skin, box, rbox, both, quad, slab, pane, arch, body, tube, cyl, text, sideText, beacon, lampMat, glassMat, roundLamp } = K
const D = Math.PI / 180, r3 = x => +x.toFixed(3)
const door = (poly, o = {}) => ({ kind: 'door', view: 'side', poly, open: 66, ...o })
const at = (part, tris) => tris.map(t => ({ ...t, part }))
const wheels = (cfg, spec, W) => { const s = K.four(spec.f, spec.r, spec.x, spec.xr ?? spec.x, spec.y, spec.yr ?? spec.y); const m = W.map(w => toMesh(w, null, 1200)); return { pos: s.pos, nodes: s.nodes(m) } }

// open box: outer walls, inner walls and the rim round the opening at the back (or the top)
function hollow([x, y0, y1, z0, z1], t, outer, inner, { top = true, ends = true } = {}) {
  const out = [], X = x - t, Y0 = y0 + t, Y1 = top ? y1 - t : y1, Z1 = z1 - t, Z0 = ends ? z0 : z0 + t
  const o = (a, b, c, d, n) => out.push(...quad(a, b, c, d, n, outer)), i = (a, b, c, d, n) => out.push(...quad(a, b, c, d, n, inner))
  for (const s of [1, -1]) {
    o([s * x, y0, z0], [s * x, y0, z1], [s * x, y1, z1], [s * x, y1, z0], [s, 0, 0]); i([s * X, Y0, z0], [s * X, Y0, Z1], [s * X, Y1, Z1], [s * X, Y1, z0], [-s, 0, 0])
    o([s * x, y0, z0], [s * X, y0, z0], [s * X, y1, z0], [s * x, y1, z0], [0, 0, -1])
    if (!top) o([s * x, y1, z0], [s * X, y1, z0], [s * X, y1, z1], [s * x, y1, z1], [0, 1, 0])
  }
  o([-x, y0, z1], [x, y0, z1], [x, y1, z1], [-x, y1, z1], [0, 0, 1]); i([-X, Y0, Z1], [X, Y0, Z1], [X, Y1, Z1], [-X, Y1, Z1], [0, 0, -1])
  o([-x, y0, z0], [x, y0, z0], [x, y0, z1], [-x, y0, z1], [0, -1, 0]); i([-X, Y0, z0], [X, Y0, z0], [X, Y0, Z1], [-X, Y0, Z1], [0, 1, 0])
  o([-X, y0, z0], [X, y0, z0], [X, Y0, z0], [-X, Y0, z0], [0, 0, -1])
  if (top) { o([-x, y1, z0], [x, y1, z0], [x, y1, z1], [-x, y1, z1], [0, 1, 0]); i([-X, Y1, z0], [X, Y1, z0], [X, Y1, Z1], [-X, Y1, Z1], [0, -1, 0]); o([-X, Y1, z0], [X, Y1, z0], [X, y1, z0], [-X, y1, z0], [0, 0, -1]) } else o([-X, y1, z1], [X, y1, z1], [X, y1, Z1], [-X, y1, Z1], [0, 1, 0])
  return out
}

// pair of rear doors hung on the outer edges
function barn({ x, y0, y1, z, t = 0.05, mat = painted(), window: w }) {
  const l = [...rbox([x / 2 + 0.004, (y0 + y1) / 2, z], [x - 0.012, y1 - y0 - 0.02, t], 0.02, mat, 0.012), ...box([x / 2, (y0 + y1) / 2, z + t / 2 + 0.006], [x - 0.08, y1 - y0 - 0.1, 0.008], detail('grey'))]
  if (w) l.push(...box([x / 2, (w[0] + w[1]) / 2, z - t / 2 - 0.003], [x * 0.62, w[1] - w[0] + 0.05, 0.008], detail('plastic')), ...box([x / 2, (w[0] + w[1]) / 2, z - t / 2 - 0.009], [x * 0.56, w[1] - w[0], 0.006], glassMat(1)))
  l.push(...box([0.07, (y0 + y1) / 2 - 0.12, z - t / 2 - 0.025], [0.035, 0.22, 0.03], detail('chrome')))
  for (const y of [y0 + 0.2, y1 - 0.2]) l.push(...cyl([x, y - 0.06, z - t / 2], [x, y + 0.06, z - t / 2], 0.018, 0.018, 6, detail('grey')))
  const tris = both(at('door_rl', l))
  return { tris, parts: { door_rl: { pivot: [x, y0, z - t / 2], axis: [0, 1, 0], angle: -112 * D }, door_rr: { pivot: [-x, y0, z - t / 2], axis: [0, 1, 0], angle: 112 * D } } }
}

const mirrors = (x, y, z, tone = 'plastic', h = 0.34) => both([...tube([[x - 0.04, y - h * 0.4, z], [x + 0.17, y - h * 0.35, z + 0.03], [x + 0.17, y + h * 0.35, z + 0.03], [x - 0.04, y + h * 0.4, z]], 0.012, 4, detail('grey')), ...rbox([x + 0.17, y, z + 0.02], [0.18, h, 0.06], 0.02, detail(tone)), ...box([x + 0.17, y, z - 0.013], [0.15, h - 0.04, 0.006], detail('chrome'))]).map(t => ({ ...t, part: t.v[0].p[0] > 0 ? 'door_fl' : 'door_fr' }))
const handles = (x, y, z, part = 'door_f') => both(at(part + 'l', box([x + 0.012, y, z], [0.03, 0.035, 0.15], detail('chrome'))))
const front = (x, y, z, r, { amber = true, twin = 0 } = {}) => both([...roundLamp([x, y, z], r, 1, CH.hl, 'headlamp'), ...(twin ? roundLamp([x - twin, y, z], r, 1, CH.hl, 'headlamp') : []), ...(amber ? box([x + r + 0.09, y, z], [0.09, r * 1.7, 0.04], lampMat(CH.ifl, 'amber')) : [])])
const rear = (x, y, z, { w = 0.13, h = 0.34 } = {}) => both([...box([x, y, z], [w + 0.03, h + 0.03, 0.03], detail('plastic')), ...box([x, y - h * 0.32, z - 0.015], [w, h * 0.3, 0.03], lampMat(CH.rvl, 'reverse')), ...box([x, y, z - 0.015], [w, h * 0.3, 0.03], lampMat(CH.irl, 'amber')), ...box([x, y + h * 0.32, z - 0.015], [w, h * 0.3, 0.03], lampMat(CH.tl, 'taillamp'))])
const plate = (y, z, dir) => box([0, y, z], [0.32, 0.16, 0.012], detail('plate'))
const markers = (xs, y, z) => xs.flatMap(x => box([x, y, z], [0.12, 0.045, 0.05], lampMat(CH.sign, 'amber')))
const cockpit = (z, y, w, { x = 0.45, dash = 0.32, roof } = {}) => [...rbox([0, y + 0.62, z + 0.72], [w, dash, 0.34], 0.05, detail('cabin')), ...K.helm(x, y + 0.72, z + 0.42, 0.21, 0.6), ...K.seat(x, y + 0.36, z), ...K.seat(-x, y + 0.36, z)]
const slats = (x, y0, y1, z, n, tone) => Array.from({ length: n }, (_, i) => box([0, y0 + (i + 0.5) * (y1 - y0) / n, z], [x * 2, (y1 - y0) / n * 0.45, 0.03], detail(tone))).flat()
const seal = (tris, defs) => { const { tris: t, info } = cutParts(tris, defs); return [t, info] }
const lists = b => ({ length: r3(b.s[2]), width: r3(b.s[0]), height: r3(b.mx[1]) })
const base = (spec, r, W) => ({ wheelRadius: r, wheelBase: r3(spec.f - spec.r), track: r3(spec.x * 2) })
const lampHidden = { plainRear: true }
export const roadDefaults = { lamps: lampHidden, far: 'simplify', budget: { trim: 9500, lights: 1400 } }

// ---------------------------------------------------------------- cab-over lorries
function lorryCab(z = 0) {
  const Z = v => v + z
  let t = body([
    { z: Z(3.46), y0: 0.56, y1: 1.24, w0: 0.92, wb: 0.96, w1: 0.92, yb: 0.92, r: 0.06 }, { z: Z(3.4), y0: 0.5, y1: 1.37, w0: 1.0, wb: 1.04, w1: 1.0 },
    { z: Z(3.04), y1: 2.2, w1: 0.94, r: 0.1, yb: 1.32 }, { z: Z(2.9), y1: 2.3, w1: 0.92, r: 0.15 }, { z: Z(2.4), y1: 2.34 }, { z: Z(1.76), y1: 2.32 }, { z: Z(1.72), y1: 2.28, w0: 0.97, wb: 1.01, w1: 0.89 },
  ])
  t = pane(t, 'front', [[-0.86, 1.45], [0.86, 1.45], [0.79, 2.13], [-0.79, 2.13]], { test: K.frontOut, z: [Z(2.9), Z(3.45)], zone: 0 })
  t = pane(t, 'side', [[Z(1.98), 1.43], [Z(3.2), 1.43], [Z(2.95), 2.08], [Z(1.98), 2.08]], { test: K.sideOut })
  t = pane(t, 'front', [[-0.6, 1.5], [0.6, 1.5], [0.6, 2.05], [-0.6, 2.05]], { test: K.rearOut, z: [Z(1.6), Z(1.8)], zone: 1 })
  t = K.stripe(t, 'front', slab(-0.66, 0.66, 0.74, 1.16), 'plastic', K.frontOut, [Z(3.3), Z(3.6)])
  t = arch(t, { z: Z(2.5), y: 0.43, r: 0.53, x: 1.03, y0: 0.5 })
  const doors = { door_f: door([[Z(1.88), 1.0], [Z(3.2), 1.0], [Z(3.25), 1.4], [Z(2.98), 2.16], [Z(1.88), 2.16]]) }
  const [cut, info] = seal(t, doors)
  const extra = [
    ...K.lining(cut, () => true), ...cockpit(Z(2.35), 0.92, 1.8), ...box([0, 0.95, Z(2.55)], [1.9, 0.05, 1.5], detail('cabin')),
    ...slats(0.62, 0.78, 1.12, Z(3.475), 4, 'chrome'), ...front(0.8, 0.95, Z(3.46), 0.1), ...rbox([0, 0.52, Z(3.5)], [2.08, 0.24, 0.16], 0.04, detail('chrome')), ...plate(0.52, Z(3.59)),
    ...mirrors(1.02, 1.62, Z(3.12)), ...handles(1.04, 1.22, Z(1.99)), ...markers([-0.6, -0.2, 0.2, 0.6], 2.33, Z(2.92)),
    ...both(box([1.0, 0.62, Z(1.85)], [0.12, 0.05, 0.3], detail('silver'))), ...both(tube([[0.05, 1.42, Z(3.4)], [0.5, 1.75, Z(3.26)]], 0.01, 3, detail('plastic'))),
  ]
  return { tris: [...cut, ...extra], info }
}
const chassis = (z0, z1, y = 0.72) => [...both(box([0.42, y, (z0 + z1) / 2], [0.1, 0.2, z1 - z0], detail('dark'))), ...[0.2, 0.5, 0.8].flatMap(k => box([0, y, z0 + (z1 - z0) * k], [0.84, 0.12, 0.1], detail('dark')))]
const axle = (z, y, x) => [...cyl([-x, y, z], [x, y, z], 0.06, 0.06, 8, detail('dark')), ...K.blob([0, y, z], [0.36, 0.34, 0.36], detail('dark'), 8, 5)]
const flaps = (x, z, r, w = 0.44) => both([...box([x, r + 0.02, z - r - 0.12], [w, r * 1.2, 0.015], detail('plastic')), ...box([x, r * 2 + 0.06, z], [w, 0.03, r * 2 + 0.2], detail('plastic'))])

export function boxTruck(cfg) {
  const cab = lorryCab(), spec = { f: 2.5, r: -1.7, x: 0.88, xr: 0.86, y: 0.43 }, Zb = -3.42, w = 1.16
  const tris = [...cab.tris, ...chassis(-3.35, 2.9), ...axle(-1.7, 0.43, 0.8), ...axle(2.5, 0.43, 0.8), ...flaps(0.88, -1.7, 0.43),
    ...hollow([w, 0.98, 3.12, Zb, 1.56], 0.05, detail('white'), detail('grey')),
    ...both([...box([w + 0.004, 1.0, (Zb + 1.56) / 2], [0.03, 0.08, 1.56 - Zb], detail('silver')), ...box([w + 0.004, 3.09, (Zb + 1.56) / 2], [0.03, 0.08, 1.56 - Zb], detail('silver')), ...box([w + 0.004, 2.05, 1.54], [0.035, 2.14, 0.07], detail('silver')), ...box([w + 0.004, 2.05, Zb + 0.03], [0.035, 2.14, 0.07], detail('silver'))]),
    ...K.move(K.prism('side', [[1.5, 2.36], [2.7, 2.36], [1.5, 3.05]], -0.85, 0.85, painted()), [0, 0, 0]),
    ...both([...box([1.04, 0.62, 0.2], [0.04, 0.1, 2.3], detail('silver')), ...box([1.04, 0.8, 0.2], [0.04, 0.08, 2.3], detail('silver'))]),
    ...cyl([0.75, 0.62, 0.3], [0.75, 0.62, 1.3], 0.22, 0.22, 12, detail('silver')), ...box([-0.72, 0.62, 0.8], [0.4, 0.36, 0.6], detail('dark')),
    ...sideText('PACKHORSE', w + 0.006, 2.35, -0.9, 0.46, 'red'), ...sideText('REMOVALS', w + 0.006, 1.72, -0.9, 0.28, 'navy'), ...both(box([w + 0.005, 1.4, -0.9], [0.004, 0.08, 3.6], detail('amber', { mark: 1 }))),
    ...rear(0.92, 0.72, -3.42), ...rbox([0, 0.52, -3.4], [2.2, 0.14, 0.12], 0.03, detail('dark')), ...plate(0.74, -3.44), ...markers([-0.95, 0.95], 3.16, 1.52), ...markers([-0.95, 0.95], 3.15, Zb + 0.04).map(t => ({ ...t, tone: 'red', ch: CH.sign })),
    ...at('boot', [...rbox([0, 2.05, Zb + 0.01], [2.16, 2.0, 0.05], 0.02, detail('silver'), 0.01), ...Array.from({ length: 6 }, (_, i) => box([0, 1.22 + i * 0.33, Zb - 0.02], [2.12, 0.02, 0.015], detail('grey'))).flat(), ...box([0, 1.16, Zb - 0.03], [0.3, 0.05, 0.03], detail('chrome'))])]
  const W = wheels(cfg, spec, [K.roadWheel({ r: 0.43, w: 0.25, tone: 'white', hub: 'silver', dish: 0.02 }), K.roadWheel({ r: 0.43, w: 0.46, tone: 'white', hub: 'silver', dish: 0.14 })])
  return { tris, parts: { ...cab.info, boot: { pivot: [0, 3.05, Zb], axis: [1, 0, 0], angle: 98 * D } }, nodes: W.nodes, def: { bodyWidth: 2.38, ...lists(G.bounds(tris)), ...base(spec, 0.43), wheels: W.pos, seats: [[0.45, 1.36, 2.3], [-0.45, 1.36, 2.3]], doorSide: [1.55, 2.4], engine: [0, 1.05, 2.9], bed: [[-1.1, 1.03, -3.35], [1.1, 3.07, 1.5]] } }
}

export function tipper(cfg) {
  const cab = lorryCab(-0.35), spec = { f: 2.15, r: -1.55, x: 0.9, xr: 0.9, y: 0.48 }, w = 1.16, z0 = -2.75, z1 = 1.18
  const ribs = [-2.45, -1.7, -0.95, -0.2, 0.55].flatMap(z => both(box([w + 0.03, 1.5, z], [0.07, 0.8, 0.09], painted())))
  const tris = [...K.move(cab.tris, [0, 0.05, 0]), ...chassis(-2.7, 2.5, 0.8), ...axle(-1.55, 0.48, 0.8), ...axle(2.15, 0.48, 0.8), ...flaps(0.9, -1.55, 0.48),
    ...hollow([w, 1.1, 1.92, z0, z1], 0.06, painted(), detail('grey'), { top: false }), ...ribs,
    ...both([...box([w + 0.02, 1.92, (z0 + z1) / 2], [0.1, 0.07, z1 - z0], painted()), ...box([w + 0.02, 1.12, (z0 + z1) / 2], [0.08, 0.08, z1 - z0], detail('dark'))]),
    ...K.prism('side', [[z1 - 0.06, 1.9], [z1 + 0.02, 1.9], [z1 + 0.35, 2.52], [2.3, 2.6], [2.3, 2.66], [z1 + 0.28, 2.6]], -1.08, 1.08, painted()),
    ...K.blob([0, 1.2, -0.9], [2.0, 1.0, 3.1], detail('wood'), 14, 8, 2.4), ...cyl([0, 0.85, 0.9], [0, 1.15, 0.2], 0.09, 0.09, 8, detail('silver')),
    ...cyl([0.78, 0.66, 0.2], [0.78, 0.66, 1.0], 0.2, 0.2, 12, detail('dark')), ...tube(K.curve([[-0.95, 0.75, 1.5], [-0.98, 1.1, 1.32], [-0.98, 2.7, 1.32], [-0.98, 2.85, 1.24]], 2), 0.05, 7, detail('chrome')),
    ...rear(0.86, 0.72, -2.76), ...rbox([0, 0.55, -2.72], [2.1, 0.13, 0.12], 0.03, detail('amber')), ...plate(0.74, -2.78),
    ...at('boot', [...rbox([0, 1.52, z0 - 0.03], [2.3, 0.78, 0.06], 0.02, painted(), 0.012), ...[-0.75, 0, 0.75].flatMap(x => box([x, 1.52, z0 - 0.08], [0.09, 0.74, 0.05], painted()))])]
  const W = wheels(cfg, spec, [K.roadWheel({ r: 0.48, w: 0.28, tone: 'amber', hub: 'grey', dish: 0.02 }), K.roadWheel({ r: 0.48, w: 0.5, tone: 'amber', hub: 'grey', dish: 0.15 })])
  const parts = Object.fromEntries(Object.entries(cab.info).map(([k, p]) => [k, { ...p, pivot: [p.pivot[0], p.pivot[1] + 0.05, p.pivot[2]] }]))
  return { tris, parts: { ...parts, boot: { pivot: [0, 1.93, z0], axis: [1, 0, 0], angle: 62 * D } }, nodes: W.nodes, def: { bodyWidth: 2.44, ...lists(G.bounds(tris)), ...base(spec, 0.48), wheels: W.pos, seats: [[0.45, 1.41, 1.95], [-0.45, 1.41, 1.95]], doorSide: [1.55, 2.05], engine: [0, 1.1, 2.55], bed: [[-1.1, 1.16, -2.7], [1.1, 1.92, 1.1]] } }
}

// ---------------------------------------------------------------- bus
export function bus(cfg) {
  const w = 1.25, spec = { f: 3.35, r: -2.75, x: 1.04, xr: 1.0, y: 0.48 }
  let t = body([{ z: 5.52, y0: 0.55, y1: 2.72, w0: 1.1, wb: 1.14, w1: 1.06, yb: 1.2, r: 0.16 }, { z: 5.46, y0: 0.45, y1: 2.9, w0: 1.2, wb: 1.24, w1: 1.16, r: 0.2 }, { z: 5.3, y0: 0.4, y1: 3.0, w0: 1.23, wb: w, w1: 1.19, r: 0.24 }, { z: 2 }, { z: -2 }, { z: -5.3 }, { z: -5.44, y0: 0.45, y1: 2.94, w1: 1.16 }, { z: -5.5, y0: 0.55, y1: 2.8, w0: 1.14, wb: 1.18, w1: 1.1 }])
  t = pane(t, 'front', [[-1.04, 1.32], [1.04, 1.32], [1.0, 2.4], [-1.0, 2.4]], { test: K.frontOut, z: [5.3, 6], zone: 0 })
  t = pane(t, 'front', [[-0.85, 1.55], [0.85, 1.55], [0.82, 2.4], [-0.82, 2.4]], { test: K.rearOut, z: [-6, -5.3], zone: 1 })
  const doorsR = [[4.0, 4.95], [-0.6, 0.55]], left = [4.1, 5.02]
  const bays = [[2.75, 3.85], [1.55, 2.65], [0.35, 1.45], [-0.85, 0.25], [-2.05, -0.95], [-3.25, -2.15], [-4.45, -3.35]]
  for (const [a, b] of bays) for (const s of [1, -1]) { if (s < 0 && doorsR.some(d => a < d[1] + 0.05 && b > d[0] - 0.05)) continue; t = pane(t, 'side', slab(a, b, 1.42, 2.36), { frame: 0.035, test: (n, c) => K.sideOut(n, c) && c[0] * s > 0 }) }
  t = pane(t, 'side', slab(0.62, 1.45, 1.42, 2.36), { frame: 0.035, test: (n, c) => K.sideOut(n, c) && c[0] < 0 })
  t = pane(t, 'side', slab(-2.05, -0.72, 1.42, 2.36), { frame: 0.035, test: (n, c) => K.sideOut(n, c) && c[0] < 0 })
  t = pane(t, 'side', slab(left[0], left[1], 1.42, 2.36), { frame: 0.035, test: (n, c) => K.sideOut(n, c) && c[0] > 0 })
  for (const [a, b] of doorsR) for (const [p, q] of [[a + 0.07, (a + b) / 2 - 0.03], [(a + b) / 2 + 0.03, b - 0.07]]) t = pane(t, 'side', slab(p, q, 0.72, 2.36), { frame: 0.02, test: (n, c) => K.sideOut(n, c) && c[0] < 0 })
  t = K.stripe(t, 'side', slab(-5.6, 5.6, 1.12, 1.26), 'sign', K.sideOut)
  t = K.stripe(t, 'side', slab(-5.6, 5.6, 1.02, 1.09), 'amber', K.sideOut)
  t = arch(t, { z: 3.35, y: 0.48, r: 0.6, x: w - 0.005, y0: 0.42 }); t = arch(t, { z: -2.75, y: 0.48, r: 0.6, x: w - 0.005, y0: 0.42, depth: 0.6 })
  const [cut, parts] = seal(t, { door_f: door(slab(doorsR[0][0], doorsR[0][1], 0.5, 2.44), { sides: [-1], open: 80 }), door_r: door(slab(doorsR[1][0], doorsR[1][1], 0.5, 2.44), { sides: [-1], open: 80 }) })
  const seats = []
  for (const z of [2.2, 1.35, -1.1, -1.95, -3.6, -4.45]) for (const s of [1, -1]) if (s > 0 || z !== -0.2) seats.push(...rbox([s * 0.74, 1.02, z], [0.86, 0.12, 0.42], 0.03, detail('navy')), ...rbox([s * 0.74, 1.4, z - 0.2], [0.86, 0.66, 0.09], 0.03, detail('navy')), ...box([s * 0.74, 0.86, z], [0.3, 0.25, 0.3], detail('dark')))
  const tris = [...cut, ...K.lining(cut, () => true, 0.035, 'grey'), ...box([0, 0.74, 0], [2.36, 0.04, 10.6], detail('dark')), ...seats, ...K.seat(0.72, 1.18, 4.25, 0.5), ...box([0.72, 0.95, 4.25], [0.34, 0.4, 0.34], detail('dark')), ...rbox([0.55, 1.22, 5.08], [1.3, 0.3, 0.36], 0.05, detail('cabin')), ...K.helm(0.72, 1.45, 4.86, 0.25, 0.35),
    ...[2.55, 0.62, -0.7, -2.5].flatMap(z => both(cyl([0.3, 0.76, z], [0.3, 2.85, z], 0.018, 0.018, 5, detail('chrome'), [0, 0]))), ...both(cyl([0.3, 2.45, -4.8], [0.3, 2.45, 3.9], 0.016, 0.016, 5, detail('chrome'), [0, 0])),
    ...rbox([0, 2.66, 5.47], [1.72, 0.3, 0.1], 0.03, detail('plastic')), ...text('72 OCEAN DRIVE', [0, 2.66, 5.523], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.15, 'sign', { group: 'lights_x', ch: CH.sign }),
    ...front(0.86, 0.86, 5.5, 0.1, { twin: 0.25 }), ...rbox([0, 0.52, 5.52], [2.36, 0.24, 0.14], 0.05, detail('chrome')), ...plate(0.52, 5.6), ...rbox([0, 0.55, -5.5], [2.36, 0.24, 0.12], 0.04, detail('dark')), ...rear(1.0, 1.05, -5.49, { h: 0.5 }), ...plate(0.86, -5.52), ...slats(0.62, 0.86, 1.36, -5.505, 6, 'plastic').filter(t => G.centroid(t)[1] > 0.98),
    ...markers([-0.8, -0.3, 0, 0.3, 0.8], 2.99, 5.24), ...rbox([0, 3.06, -2.6], [1.5, 0.16, 2.2], 0.06, detail('white')), ...rbox([0, 3.04, 1.6], [0.9, 0.09, 0.9], 0.04, detail('white')),
    ...both([...tube([[1.12, 2.45, 5.4], [1.36, 2.4, 5.62], [1.38, 2.2, 5.62]], 0.018, 4, detail('grey')), ...rbox([1.38, 2.02, 5.62], [0.2, 0.36, 0.07], 0.03, detail('plastic')), ...box([1.38, 2.02, 5.58], [0.17, 0.31, 0.006], detail('chrome'))]),
    ...sideText('BAYLINE TRANSIT', 1.254, 0.86, 0.8, 0.17, 'sign'), ...both(tube([[0.05, 1.3, 5.55], [0.62, 1.95, 5.53]], 0.012, 3, detail('plastic')))]
  const W = wheels(cfg, spec, [K.roadWheel({ r: 0.48, w: 0.27, tone: 'silver', hub: 'grey', dish: 0.02 }), K.roadWheel({ r: 0.48, w: 0.5, tone: 'silver', hub: 'grey', dish: 0.14 })])
  return { tris, parts, nodes: W.nodes, def: { ...lists(G.bounds(tris)), ...base(spec, 0.48), wheels: W.pos, seats: [[0.72, 1.24, 4.25], [-0.74, 1.1, 2.2], [0.74, 1.1, 1.35], [-0.74, 1.1, -1.1]], doorSide: [-1.7, 4.45], engine: [0, 1.0, -4.9] } }
}

// ---------------------------------------------------------------- vans with a short bonnet
function vanNose({ roof = 2.06, back = 0.6, x = 0.98, keep = [] }) {
  let t = body([{ z: 2.98, y0: 0.46, y1: 0.9, w0: 0.86, wb: 0.9, w1: 0.86, yb: 0.7, r: 0.06 }, { z: 2.9, y0: 0.42, y1: 1.02, w0: x - 0.05, wb: x - 0.01, w1: x - 0.07, r: 0.09 }, { z: 2.5, y1: 1.12, w0: x - 0.03, wb: x }, { z: 2.02, y1: 1.24 }, { z: 1.36, y1: roof - 0.1, w1: 0.87, yb: 1.18, r: 0.12 }, { z: 1.2, y1: roof - 0.02, r: 0.16 }, { z: 0.95, y1: roof }, { z: back }, ...keep], skin(), { caps: [1, 0] })
  t = pane(t, 'front', [[-0.84, 1.33], [0.84, 1.33], [0.74, roof - 0.17], [-0.74, roof - 0.17]], { test: K.frontOut, z: [1.2, 2.02], zone: 0 })
  t = pane(t, 'side', [[0.78, 1.25], [1.78, 1.25], [1.32, roof - 0.2], [0.78, roof - 0.2]], { test: K.sideOut })
  t = K.stripe(t, 'front', slab(-0.56, 0.56, 0.62, 0.86), 'plastic', K.frontOut, [2.8, 3.1])
  return arch(t, { z: 2.1, y: 0.38, r: 0.46, x: x - 0.005, y0: 0.42 })
}
const noseParts = () => ({ door_f: door([[0.68, 0.5], [1.5, 0.5], [1.68, 0.8], [1.84, 1.2], [1.38, 1.9], [0.68, 1.9]]), bonnet: { kind: 'bonnet', view: 'top', poly: [[-0.72, 2.02], [0.72, 2.02], [0.72, 2.84], [-0.72, 2.84]], open: 50 } })
const nose = () => [...cockpit(0.98, 0.42, 1.76), ...box([0, 0.46, 1.2], [1.86, 0.05, 1.5], detail('cabin')), ...slats(0.54, 0.64, 0.85, 2.99, 3, 'chrome'), ...front(0.72, 0.76, 2.96, 0.085), ...rbox([0, 0.46, 3.03], [1.96, 0.2, 0.14], 0.04, detail('chrome')), ...plate(0.46, 3.11), ...mirrors(0.95, 1.42, 1.72, 'plastic', 0.26), ...handles(0.98, 1.05, 0.82), ...both(tube([[0.05, 1.29, 1.99], [0.55, 1.5, 1.8]], 0.01, 3, detail('plastic')))]
const vanWheels = (cfg, spec, tone = 'silver') => wheels(cfg, spec, [K.roadWheel({ r: 0.38, w: 0.23, tone, hub: 'grey', dish: 0.03 }), K.roadWheel({ r: 0.38, w: 0.42, tone, hub: 'grey', dish: 0.12 })])
const bar = (y, z, w, tones = ['red', 'blue']) => [...rbox([0, y, z], [w + 0.06, 0.05, 0.28], 0.02, detail('plastic')), ...beacon([w * 0.27, y + 0.09, z], [w * 0.44, 0.13, 0.25], CH.red), ...beacon([-w * 0.27, y + 0.09, z], [w * 0.44, 0.13, 0.25], CH.blue).map(t => ({ ...t, tone: tones[1] })), ...box([0, y + 0.09, z], [w * 0.09, 0.12, 0.24], detail('silver'))]

export function ambulance(cfg) {
  const spec = { f: 2.1, r: -1.55, x: 0.82, xr: 0.84, y: 0.38 }, w = 1.08, z0 = -3.0
  const [cut, info] = seal(vanNose({ back: 0.56 }), noseParts())
  let m = hollow([w, 0.56, 2.72, z0, 0.62], 0.05, skin({ sillless: 1 }), detail('white', { lining: 0 }))
  m = pane(m, 'side', slab(-0.6, 0.2, 1.72, 2.2), { test: K.sideOut })
  m = K.stripe(m, 'side', slab(-3.1, 0.7, 1.3, 1.52), 'red', K.sideOut); m = K.stripe(m, 'front', slab(-2, 2, 1.3, 1.52), 'red', (n, c) => n[2] > 0.5 && c[2] > 0.5)
  m = arch(m, { z: -1.55, y: 0.38, r: 0.47, x: w - 0.005, y0: 0.56, depth: 0.55 })
  const B = barn({ x: w - 0.05, y0: 0.61, y1: 2.67, z: z0 + 0.02, window: [1.75, 2.2] })
  const cross = (x, y, z, s) => [0, 1, 2].flatMap(k => K.rotX(box([x, y, z], [0.006, s, s * 0.24], detail('blue', { mark: 1 })), k * Math.PI / 3, [x, y, z]))
  const tris = [...cut, ...K.lining(cut, () => true), ...m, ...B.tris, ...nose(), ...chassis(-2.9, 2.6, 0.48), ...axle(-1.55, 0.38, 0.7),
    ...both(at('door_rl', box([0.52, 1.41, z0 - 0.008], [0.98, 0.22, 0.004], detail('red', { mark: 1 })))),
    ...sideText('AMBULANCE', w + 0.004, 2.42, -1.2, 0.3, 'red'), ...cross(w + 0.004, 1.96, -1.35, 0.5), ...cross(-w - 0.004, 1.96, -1.35, 0.5), ...text('AMBULANCE', [0, 2.42, 0.626], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.2, 'red'),
    ...bar(2.09, 1.02, 1.3, ['red', 'red']), ...[0.86, -0.86].flatMap(x => [...beacon([x, 2.62, 0.64], [0.24, 0.12, 0.05], x > 0 ? CH.red : CH.blue).map(t => ({ ...t, tone: 'red' })), ...beacon([x, 2.76, z0 + 0.12], [0.3, 0.1, 0.12], x > 0 ? CH.red : CH.blue).map(t => ({ ...t, tone: 'red' }))]),
    ...rear(0.95, 0.74, z0 - 0.01, { w: 0.11, h: 0.24 }).map(t => ({ ...t, part: t.v[0].p[0] > 0 ? 'door_rl' : 'door_rr' })), ...rbox([0, 0.45, z0 - 0.1], [2.1, 0.12, 0.26], 0.03, detail('silver')), ...plate(0.45, z0 - 0.235),
    ...rbox([0.1, 1.0, -1.2], [0.6, 0.12, 1.9], 0.04, detail('white')), ...rbox([0.1, 1.09, -0.45], [0.48, 0.1, 0.34], 0.04, detail('sign')), ...both(tube([[0.32, 0.64, -2.0], [0.32, 0.94, -1.2], [0.32, 0.64, -0.4]], 0.015, 4, detail('chrome'))), ...rbox([-0.78, 1.0, -1.2], [0.42, 0.5, 2.2], 0.03, detail('navy')), ...rbox([0.86, 2.05, -1.9], [0.3, 0.7, 1.7], 0.02, detail('silver')), ...box([0, 0.63, -1.2], [2.0, 0.02, 3.4], detail('grey'))]
  const W = vanWheels(cfg, spec)
  return { tris, parts: { ...info, ...B.parts }, nodes: W.nodes, def: { ...lists(G.bounds(tris)), ...base(spec, 0.38), wheels: W.pos, seats: [[0.45, 0.86, 0.96], [-0.45, 0.86, 0.96], [-0.78, 1.32, -0.8], [-0.78, 1.32, -1.6]], doorSide: [1.5, 1.15], engine: info.bonnet.bay || [0, 0.9, 2.45] } }
}

export function swat(cfg) {
  const spec = { f: 2.1, r: -1.6, x: 0.84, xr: 0.82, y: 0.38 }, z0 = -2.9
  let t = vanNose({ roof: 2.3, back: 0.5, keep: [{ z: 0.3, w1: 0.95, wb: 1.02, w0: 0.98, y1: 2.42, yb: 1.3 }, { z: z0 }] })
  for (const [a, b] of [[-0.75, -0.2], [-1.75, -1.2]]) t = pane(t, 'side', slab(a, b, 1.72, 1.92), { frame: 0.05, test: K.sideOut })
  t = K.stripe(t, 'side', slab(z0 - 0.1, 0.55, 1.36, 1.44), 'white', K.sideOut)
  t = arch(t, { z: -1.6, y: 0.38, r: 0.47, x: 1.005, y0: 0.42, depth: 0.5 })
  const [cut, info] = seal(t, noseParts())
  const B = barn({ x: 0.82, y0: 0.62, y1: 2.12, z: z0 + 0.02, window: [1.6, 1.85] })
  const tris = [...cut, ...K.lining(cut, () => true), ...B.tris, ...nose(), ...chassis(-2.8, 2.6, 0.48), ...axle(-1.6, 0.38, 0.7),
    ...both(box([0.905, 1.37, z0 + 0.03], [0.17, 1.52, 0.07], painted())), ...box([0, 0.52, z0 + 0.03], [1.98, 0.2, 0.07], painted()), ...box([0, 2.245, z0 + 0.03], [1.9, 0.27, 0.07], painted()),
    ...sideText('SWAT', 1.022, 1.12, -0.42, 0.34, 'white'), ...sideText('METRO POLICE', 1.012, 0.8, -0.42, 0.12, 'white'),
    ...at('door_rl', text('SW', [0.42, 1.3, z0 - 0.012], [-1, 0, 0], [0, 1, 0], [0, 0, -1], 0.26, 'white')), ...at('door_rr', text('AT', [-0.42, 1.3, z0 - 0.012], [-1, 0, 0], [0, 1, 0], [0, 0, -1], 0.26, 'white')),
    ...bar(2.32, 1.0, 1.4), ...beacon([0.7, 2.47, z0 + 0.15], [0.2, 0.1, 0.14], CH.red), ...beacon([-0.7, 2.47, z0 + 0.15], [0.2, 0.1, 0.14], CH.blue),
    ...K.lathe([[0, 0.36], [0.1, 0.36], [0.14, 0.3], [0.16, 0]], 16, detail('dark'), { c: [0, 2.4, -1.1], axis: 'y' }), ...both(tube([[0.72, 2.46, -2.6], [0.72, 2.56, -2.4], [0.72, 2.56, -0.2], [0.72, 2.46, 0]], 0.02, 5, detail('plastic'))),
    ...tube(K.curve([[-0.7, 0.45, 3.1], [-0.68, 0.95, 3.17], [0, 1.0, 3.2], [0.68, 0.95, 3.17], [0.7, 0.45, 3.1]], 4), 0.035, 7, detail('dark')), ...both(tube([[0.3, 0.45, 3.12], [0.3, 0.99, 3.19]], 0.028, 6, detail('dark'))),
    ...rear(0.91, 0.95, z0 - 0.01, { w: 0.1, h: 0.3 }), ...rbox([0, 0.42, z0 - 0.08], [2.0, 0.14, 0.26], 0.03, detail('dark')), ...plate(0.52, z0 - 0.012),
    ...both(rbox([0.7, 0.92, -1.15], [0.36, 0.12, 2.9], 0.03, detail('leather'))), ...both(rbox([0.86, 1.36, -1.15], [0.07, 0.5, 2.9], 0.03, detail('leather'))), ...box([0, 0.6, -1.1], [1.86, 0.03, 3.5], detail('dark')), ...both(box([0.98, 0.52, 0.0], [0.16, 0.05, 1.7], detail('dark')))]
  const W = vanWheels(cfg, spec, 'dark')
  return { tris, parts: { ...info, ...B.parts }, nodes: W.nodes, def: { ...lists(G.bounds(tris)), ...base(spec, 0.38), wheels: W.pos, seats: [[0.45, 0.86, 0.96], [-0.45, 0.86, 0.96], [0.7, 1.06, -0.6], [-0.7, 1.06, -0.6], [0.7, 1.06, -1.6], [-0.7, 1.06, -1.6]], doorSide: [1.5, 1.15], engine: info.bonnet.bay || [0, 0.9, 2.45] } }
}

// ---------------------------------------------------------------- fire engine
export function firetruck(cfg) {
  const w = 1.2, spec = { f: 2.95, r: -2.1, x: 1.0, xr: 0.96, y: 0.5 }, z0 = -4.1
  let t = body([{ z: 4.12, y0: 0.6, y1: 1.4, w0: 1.06, wb: 1.1, w1: 1.06, yb: 1.0, r: 0.07 }, { z: 4.05, y0: 0.52, y1: 1.52, w0: 1.15, wb: w, w1: 1.15 }, { z: 3.8, y1: 2.42, w1: 1.1, r: 0.12, yb: 1.45 }, { z: 3.62, y1: 2.52, r: 0.16 }, { z: 1.5, y1: 2.54 }, { z: 1.44, y1: 2.5, w0: 1.12, wb: 1.17, w1: 1.07 }])
  t = pane(t, 'front', [[-1.02, 1.58], [1.02, 1.58], [0.97, 2.32], [-0.97, 2.32]], { test: K.frontOut, z: [3.7, 4.1], zone: 0 })
  t = pane(t, 'side', [[2.62, 1.55], [3.84, 1.55], [3.66, 2.28], [2.62, 2.28]], { test: K.sideOut }); t = pane(t, 'side', slab(1.7, 2.4, 1.55, 2.28), { test: K.sideOut })
  t = K.stripe(t, 'front', slab(-0.8, 0.8, 0.86, 1.3), 'plastic', K.frontOut, [4, 4.3]); t = K.stripe(t, 'side', slab(1.3, 4.2, 1.28, 1.38), 'white', K.sideOut)
  t = arch(t, { z: 2.95, y: 0.5, r: 0.6, x: w - 0.01, y0: 0.54, lip: 'chrome' })
  const [cut, info] = seal(t, { door_f: door([[2.52, 1.14], [3.88, 1.14], [3.9, 1.5], [3.7, 2.36], [2.52, 2.36]]), door_r: door([[1.6, 0.62], [2.24, 0.62], [2.34, 0.95], [2.48, 1.14], [2.48, 2.36], [1.6, 2.36]]) })
  let b = K.loft([K.section({ z: 1.36, y0: 0.62, y1: 2.42, w0: w, yb: 1.4, r: 0.05, crown: 0.005 }), K.section({ z: z0, y0: 0.62, y1: 2.42, w0: w, yb: 1.4, r: 0.05, crown: 0.005 })], skin())
  b = K.stripe(b, 'side', slab(z0 - 0.1, 1.4, 1.28, 1.38), 'white', K.sideOut)
  b = arch(b, { z: -2.1, y: 0.5, r: 0.6, x: w - 0.01, y0: 0.64, lip: 'chrome', depth: 0.6 })
  const locker = (a, c, y0, y1) => both([...box([w + 0.006, (y0 + y1) / 2, (a + c) / 2], [0.02, y1 - y0, c - a], detail('silver')), ...Array.from({ length: 6 }, (_, i) => box([w + 0.018, y0 + (i + 0.5) * (y1 - y0) / 6, (a + c) / 2], [0.008, 0.012, c - a - 0.03], detail('grey'))).flat(), ...box([w + 0.022, y0 + 0.05, (a + c) / 2], [0.014, 0.03, 0.2], detail('chrome'))])
  const rail = s => cyl([s * 0.3, 2.86, -4.0], [s * 0.3, 2.86, 2.9], 0.032, 0.032, 6, detail('silver')), rungs = Array.from({ length: 20 }, (_, i) => cyl([-0.3, 2.86, -3.8 + i * 0.34], [0.3, 2.86, -3.8 + i * 0.34], 0.018, 0.018, 5, detail('silver'), [0, 0])).flat()
  const tris = [...cut, ...K.lining(cut, () => true), ...b, ...cockpit(3.05, 1.0, 2.1, { x: 0.55 }), ...K.seat(0.6, 1.36, 1.85), ...K.seat(-0.6, 1.36, 1.85), ...box([0, 1.0, 2.7], [2.2, 0.05, 2.3], detail('cabin')), ...chassis(-4.0, 3.9, 0.66), ...axle(-2.1, 0.5, 0.8), ...axle(2.95, 0.5, 0.8),
    ...slats(0.76, 0.9, 1.27, 4.13, 5, 'chrome'), ...front(0.95, 1.05, 4.11, 0.1, { amber: false }), ...both(box([0.95, 1.24, 4.12], [0.2, 0.06, 0.04], lampMat(CH.ifl, 'amber'))), ...rbox([0, 0.6, 4.24], [2.4, 0.28, 0.32], 0.05, detail('chrome')), ...plate(0.6, 4.41), ...mirrors(1.16, 1.86, 3.8), ...handles(w, 1.42, 2.64).map(t => t), ...handles(w, 1.42, 1.72, 'door_r'),
    ...locker(-3.95, -2.85, 0.75, 2.25), ...locker(-1.35, -0.1, 0.75, 2.25), ...locker(0.02, 0.62, 0.75, 2.25), ...both([...box([w + 0.01, 1.5, 1.0], [0.03, 1.5, 0.62], detail('grey')), ...[1.0, 1.35, 1.7].flatMap(y => K.lathe([[0, 0.09], [0.06, 0.08], [0.09, 0.05], [0.09, 0]], 10, detail('chrome'), { c: [w + 0.02, y, 1.0] })), ...[2.0].flatMap(y => [0.85, 1.0, 1.15].flatMap(z => K.lathe([[0, 0.05], [0.02, 0.05], [0.02, 0]], 8, detail('white'), { c: [w + 0.025, y, z] })))]),
    ...rail(1), ...rail(-1), ...rungs, ...both([-3.6, -0.6, 1.0].flatMap(z => box([0.3, 2.62, z], [0.05, 0.44, 0.08], detail('dark')))), ...tube(K.curve([[0.8, 2.5, 0.9], [0.8, 2.62, -0.5], [0.8, 2.6, -3.5]], 3), 0.09, 7, detail('sign')), ...tube(K.curve([[0.62, 2.5, 0.9], [0.62, 2.56, -0.5], [0.62, 2.54, -3.5]], 3), 0.08, 7, detail('sign')),
    ...K.lathe([[-0.28, 0], [-0.28, 0.3], [-0.24, 0.3], [-0.24, 0.23, 'red'], [0.24, 0.23], [0.24, 0.3], [0.28, 0.3], [0.28, 0]], 14, detail('silver'), { c: [-0.72, 2.68, 0.7] }), ...box([-0.72, 2.45, 0.7], [0.5, 0.1, 0.4], detail('dark')),
    ...bar(2.55, 3.3, 1.8, ['red', 'blue']), ...[1, -1].flatMap(s => beacon([s * 0.95, 2.5, z0 + 0.12], [0.22, 0.16, 0.2], s > 0 ? CH.red : CH.blue)), ...both(beacon([0.82, 1.45, 4.08], [0.18, 0.09, 0.08], CH.red)).map(t => (t.v[0].p[0] < 0 ? { ...t, ch: CH.blue } : t)),
    ...sideText('METRO FIRE', w + 0.004, 1.2, 3.25, 0.13, 'gold').map(t => ({ ...t, part: t.v[0].p[0] > 0 ? 'door_fl' : 'door_fr' })), ...sideText('ENGINE 7', w + 0.004, 2.33, -0.6, 0.11, 'gold'), ...text('METRO FIRE', [0, 1.95, z0 - 0.02], [-1, 0, 0], [0, 1, 0], [0, 0, -1], 0.24, 'gold'),
    ...rear(1.02, 1.0, z0 - 0.02, { h: 0.42 }), ...rbox([0, 0.56, z0 - 0.18], [2.4, 0.1, 0.4], 0.03, detail('silver')), ...plate(0.8, z0 - 0.02), ...both(cyl([0.72, 0.9, z0 - 0.06], [0.72, 2.3, z0 - 0.06], 0.02, 0.02, 6, detail('chrome'))), ...box([0, 1.28, z0 - 0.015], [1.4, 0.62, 0.03], detail('silver'))]
  const W = wheels(cfg, spec, [K.roadWheel({ r: 0.5, w: 0.3, tone: 'chrome', hub: 'silver', dish: 0.02 }), K.roadWheel({ r: 0.5, w: 0.54, tone: 'chrome', hub: 'silver', dish: 0.15 })])
  return { tris, parts: info, nodes: W.nodes, def: { ...lists(G.bounds(tris)), ...base(spec, 0.5), wheels: W.pos, seats: [[0.55, 1.44, 3.0], [-0.55, 1.44, 3.0], [0.6, 1.44, 1.8], [-0.6, 1.44, 1.8]], doorSide: [1.7, 3.15], engine: [0, 1.1, 3.4], ladder: [[0, 2.86, -4.0], [0, 2.86, 2.9]] } }
}
// what the building machines in site.mjs share with the lorries
export const site = { lorryCab, chassis, axle, flaps, wheels, rear, front, markers, plate, cockpit, base, lists, seal, door }
