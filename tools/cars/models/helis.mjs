import * as K from './kit.mjs'
import { cutParts } from '../parts.mjs'
import { toMesh } from '../process.mjs'
const { G, CH, detail, painted, skin, box, rbox, both, slab, pane, tube, cyl, curve, lampMat, sideText, lathe, blob, ellipse } = K
const r3 = x => +x.toFixed(3)

function rotor(n, R, chord, tone) {
  const out = [...cyl([0, -0.12, 0], [0, 0.1, 0], 0.13, 0.1, 10, detail('grey')), ...cyl([0, 0.1, 0], [0, 0.18, 0], 0.1, 0.03, 10, detail('dark'))]
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), T = p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c], y = u => 0.02 - 0.05 * u * u
    const blade = [0.45, R * 0.5, R - 0.35, R - 0.35, R], rings = blade.map(x => { const u = x / R, w = chord / 2; return [[x, y(u), -w], [x, y(u) + 0.02, -w * 0.4], [x, y(u) + 0.012, w * 0.6], [x, y(u) - 0.004, w], [x, y(u) - 0.01, -w * 0.4]] })
    const l = [...K.loft(rings.slice(0, 3), detail(tone), { crease: 0.6 }), ...K.loft(rings.slice(3), detail('amber'), { crease: 0.6 }), ...box([0.28, 0, 0], [0.42, 0.06, 0.12], detail('grey'))]
    out.push(...l.map(t => ({ ...t, v: t.v.map(v => G.vert(T(v.p), T(v.n))) })))
  }
  return out
}
const tailRotor = R => [...cyl([-0.04, 0, 0], [0.06, 0, 0], 0.06, 0.05, 8, detail('grey')), ...[1, -1].flatMap(s => [...box([0, s * R * 0.46, 0], [0.02, R * 0.72, 0.13], detail('dark')), ...box([0, s * R * 0.91, 0], [0.02, R * 0.18, 0.13], detail('amber'))])]

function build({ police }) {
  const st = [[2.62, 1.22, 0.06, 0.06], [2.55, 1.22, 0.24, 0.22], [2.36, 1.23, 0.45, 0.4], [2.0, 1.29, 0.66, 0.6], [1.5, 1.39, 0.8, 0.77], [0.9, 1.48, 0.87, 0.88], [0.1, 1.52, 0.88, 0.92], [-0.65, 1.55, 0.8, 0.87], [-1.25, 1.66, 0.58, 0.66], [-1.75, 1.78, 0.36, 0.42], [-2.3, 1.86, 0.23, 0.27], [-3.6, 1.94, 0.17, 0.2], [-5.5, 2.05, 0.11, 0.13], [-5.75, 2.06, 0.06, 0.07]]
  let t = K.loft(st.map(([z, y, a, b]) => ellipse([0, y, z], a, b, 24, 'z', 2.5)), skin(), { crease: 0.55 })
  for (const s of [1, -1]) t = pane(t, 'front', [[s * 0.03, 1.02], [s * 0.62, 1.12], [s * 0.86, 1.6], [s * 0.66, 2.12], [s * 0.03, 2.2]], { frame: 0.028, test: (n, c) => c[0] * s > -0.04, z: [1.26, 3], zone: 0 })
  t = pane(t, 'side', [[0.22, 1.42], [1.1, 1.42], [0.98, 2.02], [0.22, 2.08]], { test: K.sideOut })
  t = pane(t, 'side', [[-0.72, 1.45], [0.0, 1.42], [0.0, 2.08], [-0.6, 2.02]], { test: K.sideOut })
  if (police) { t = K.stripe(t, 'side', [[-6, 1.96], [-1.7, 1.5], [1.7, 0.95], [1.7, 1.2], [-1.7, 2.1], [-6, 2.12]], 'white', K.sideOut) } else { t = K.stripe(t, 'side', [[-6, 1.9], [1.9, 0.92], [1.9, 1.06], [-6, 1.96]], 'white', K.sideOut); t = K.stripe(t, 'side', [[-6, 1.98], [1.9, 1.09], [1.9, 1.17], [-6, 2.02]], 'amber', K.sideOut) }
  const { tris: cut, info } = cutParts(t, { door_f: { kind: 'door', view: 'side', open: 74, depth: 0.3, poly: [[0.1, 0.92], [1.08, 0.92], [1.2, 1.38], [1.06, 2.12], [0.1, 2.18]] } })
  const skid = both([...tube(curve([[1.02, 0.05, -1.35], [1.02, 0.05, 0], [1.02, 0.05, 1.5], [1.02, 0.12, 1.85], [1.02, 0.3, 2.02]], 3), 0.05, 7, detail('dark')), ...[1.05, -0.65].flatMap(z => tube(curve([[0.2, 0.68, z], [0.6, 0.6, z], [0.92, 0.3, z], [1.02, 0.06, z]], 3), 0.036, 6, detail('dark')))])
  const mast = [0, 3.02, -0.05], tail = [0.17, 2.32, -5.62]
  const tris = [...cut, ...K.lining(cut, c => c[2] > -1.3), ...skid, ...box([0, 0.92, 0.35], [1.4, 0.05, 2.0], detail('cabin')),
    ...K.seat(0.4, 1.12, 0.62, 0.5, 'leather'), ...K.seat(-0.4, 1.12, 0.62, 0.5, 'leather'), ...rbox([0, 1.12, -0.35], [1.3, 0.16, 0.5], 0.04, detail('leather')), ...rbox([0, 1.5, -0.62], [1.3, 0.62, 0.12], 0.04, detail('leather')), ...rbox([0, 1.18, 1.55], [0.95, 0.42, 0.3], 0.05, detail('cabin')), ...both(tube([[0.4, 0.95, 1.05], [0.4, 1.4, 1.0]], 0.014, 5, detail('plastic'))),
    ...blob([0, 2.46, -0.35], [0.92, 0.62, 2.1], painted(), 16, 9, 2.6), ...both(rbox([0.4, 2.46, 0.12], [0.16, 0.24, 0.5], 0.04, detail('plastic'))), ...cyl([0.18, 2.42, -1.25], [0.24, 2.46, -1.72], 0.1, 0.11, 10, detail('silver')), ...cyl([0, 2.6, -0.05], [0, 2.95, -0.05], 0.07, 0.06, 10, detail('silver')), ...lathe([[0, 0.2], [0.05, 0.19], [0.05, 0]], 12, detail('grey'), { c: [0, 2.76, -0.05], axis: 'y' }),
    ...K.prism('side', [[-5.1, 2.12], [-5.72, 3.0], [-6.02, 3.0], [-5.8, 2.05], [-5.95, 1.35], [-5.72, 1.35], [-5.3, 2.0]], -0.035, 0.035, painted()), ...both(K.prism('top', [[0.05, -4.3], [0.95, -4.42], [0.95, -4.72], [0.05, -4.78]], 1.985, 2.02, painted())), ...both(box([0.96, 2.05, -4.58], [0.03, 0.42, 0.4], painted())), ...tube([[0, 1.4, -5.85], [0, 1.18, -6.0]], 0.015, 5, detail('dark')), ...cyl([0.03, 2.32, -5.62], [0.15, 2.32, -5.62], 0.06, 0.05, 8, detail('grey')),
    ...both(tube([[0.05, 1.12, 2.55], [0.34, 1.75, 2.12]], 0.01, 3, detail('plastic'))), ...both(box([0.885, 1.25, 0.24], [0.03, 0.035, 0.13], detail('chrome')).map(q => ({ ...q, part: 'door_fl' }))),
    ...both(cyl([0.16, 0.76, 2.0], [0.16, 0.7, 2.08], 0.075, 0.075, 10, lampMat(CH.hl, 'headlamp'))), ...box([0.94, 1.9, -4.36], [0.05, 0.06, 0.06], lampMat(CH.sign, 'red')), ...box([-0.94, 1.9, -4.36], [0.05, 0.06, 0.06], lampMat(CH.sign, 'green')), ...blob([0, 3.03, -5.86], [0.09, 0.1, 0.12], lampMat(CH.red, 'red'), 8, 5), ...blob([0, 0.6, -0.1], [0.14, 0.1, 0.14], lampMat(police ? CH.blue : CH.red, police ? 'blue' : 'red'), 8, 5), ...blob([0, 2.05, -5.96], [0.07, 0.07, 0.08], lampMat(CH.tl, 'taillamp'), 8, 4),
    ...(police ? [...sideText('POLICE', 0.212, 1.93, -3.2, 0.2, 'navy'), ...tube([[0.5, 0.75, 1.2], [0.5, 0.55, 1.3]], 0.025, 6, detail('dark')), ...cyl([0.5, 0.46, 1.2], [0.5, 0.44, 1.48], 0.13, 0.15, 12, detail('dark')), ...cyl([0.5, 0.44, 1.48], [0.5, 0.439, 1.5], 0.135, 0.13, 12, lampMat(CH.hl, 'headlamp')), ...blob([-0.45, 0.62, 1.5], [0.24, 0.24, 0.24], detail('plastic'), 10, 6)] : [])]
  const b = G.bounds(tris), R = 4.9
  const nodes = [{ name: 'rotor_main', pos: mast, items: [{ group: 'trim', mesh: toMesh(rotor(police ? 4 : 2, R, police ? 0.26 : 0.34, 'dark'), null, 900) }] }, { name: 'rotor_tail', pos: tail, items: [{ group: 'trim', mesh: toMesh(tailRotor(0.78), null, 400) }] }]
  return { tris, parts: info, nodes, def: { length: r3(b.s[2]), width: r3(b.s[0]), height: r3(Math.max(b.mx[1], mast[1] + 0.2)), rotorRadius: R, mainRotor: mast, tailRotor: tail, tailRotorRadius: 0.78, skidHeight: 0.62, wheelRadius: 0, seats: [[0.4, 1.2, 0.66], [-0.4, 1.2, 0.66], [0.4, 1.22, -0.3], [-0.4, 1.22, -0.3]], doorSide: [1.6, 0.6], engine: [0, 2.5, -0.6], ...(police ? { spotlight: [0.5, 0.44, 1.5] } : {}) } }
}
export const civilian = () => build({ police: false })
export const policeHeli = () => build({ police: true })
