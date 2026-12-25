import * as K from './kit.mjs'
import { toMesh } from '../process.mjs'
const { G, CH, detail, painted, skin, box, rbox, both, quad, slab, pane, body, tube, cyl, curve, lampMat, glassMat, sideText, lathe } = K
const r3 = x => +x.toFixed(3)
const table = t => z => { const a = [...t].sort((p, q) => q[0] - p[0]); if (z >= a[0][0]) return a[0][1]; for (let i = 0; i + 1 < a.length; i++) if (z >= a[i + 1][0]) { const k = (a[i][0] - z) / (a[i][0] - a[i + 1][0]), s = k * k * (3 - 2 * k) * 0.35 + k * 0.65; return a[i][1] + (a[i + 1][1] - a[i][1]) * s } return a[a.length - 1][1] }
const doubled = t => [...t, ...t.map(q => ({ ...q, v: [q.v[0], q.v[2], q.v[1]].map(v => G.vert(v.p, v.n.map(x => -x))) }))]
const upward = t => (t.reduce((s, q) => s + G.areaVec(q)[1], 0) < 0 ? t.map(q => ({ ...q, v: [q.v[0], q.v[2], q.v[1]].map(v => G.vert(v.p, v.n.map(x => -x))) })) : t)

function hullOf({ zs, half, sheer, keel, chine, chineY, crown = 0.05, wall = 0.05 }) {
  const deckY = (x, z) => sheer(z) + 0.02 + crown * (1 - Math.min(1, Math.abs(x) / half(z)) ** 2)
  const side = z => [[0, keel(z)], [chine(z) * 0.55, keel(z) + (chineY(z) - keel(z)) * 0.5], [chine(z), chineY(z)], [chine(z) + 0.035, chineY(z) + 0.03], [(half(z) * 1.6 + chine(z)) / 2.6, chineY(z) + (sheer(z) - chineY(z)) * 0.55], [half(z), sheer(z)]]
  const ring = z => { const h = side(z); return [...h.slice().reverse().map(([x, y]) => [-x, y, z]), ...h.slice(1).map(([x, y]) => [x, y, z])] }
  const hull = K.loft(zs.map(ring), skin(), { closed: false, caps: [0, 0], crease: 0.8 })
  const zt = zs[zs.length - 1], tr = ring(zt), c = [0, (keel(zt) + sheer(zt)) / 2, zt]
  tr.forEach((p, i) => { const q = tr[(i + 1) % tr.length]; hull.push(...quad(p, q, c, c, [0, 0, -1], skin())) })
  const xs = [-1, -0.75, -0.4, 0, 0.4, 0.75, 1]
  const deck = upward(K.loft(zs.map(z => xs.map(k => [k * half(z), k * k === 1 ? sheer(z) : deckY(k * half(z), z), z])), detail('white'), { closed: false, caps: [0, 0], crease: 0.6 }))
  const rub = both(tube(zs.map(z => [half(z) + 0.01, sheer(z), z]), wall * 0.6, 6, detail('plastic')))
  return { hull, deck, rub, deckY }
}
// opening in the deck with walls and a floor
function well(deck, poly, y, deckY, wall, floor) {
  const out = G.carve(deck, { view: 'top', poly, set: { gone: 1 } }).filter(t => !t.gone), c = [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length]
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], n = 4; for (let k = 0; k < n; k++) { const a = [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], b = [p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n]; out.push(...quad([a[0], deckY(...a), a[1]], [b[0], deckY(...b), b[1]], [b[0], y, b[1]], [a[0], y, a[1]], [c[0] - a[0], 0, c[1] - a[1]], detail(wall)), ...quad([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [c[0], y, c[1]], [0, 1, 0], detail(floor))) } })
  return out
}
const screw = (r, n, tone) => { const out = [...lathe([[-0.14, 0], [-0.1, 0.045], [0.08, 0.055], [0.12, 0.03], [0.13, 0]].reverse(), 10, detail(tone), { axis: 'z' })]; for (let k = 0; k < n; k++) { const b = K.rotX([...box([0, 0, 0], [0.02, r * 0.86, r * 0.5], detail(tone))], 0); out.push(...spin(b.map(t => ({ ...t, v: t.v.map(v => { const a = 0.9, c = Math.cos(a), s = Math.sin(a), T = p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; const p = T(v.p); return G.vert([p[0], p[1] + r * 0.55, p[2]], T(v.n)) }) })), k / n * Math.PI * 2)) } return out }
const spin = (tris, a) => { const c = Math.cos(a), s = Math.sin(a), R = p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; return tris.map(t => ({ ...t, v: t.v.map(v => G.vert(R(v.p), R(v.n))) })) }
const navLights = (x, y, z) => [...box([x, y, z], [0.09, 0.07, 0.14], lampMat(CH.sign, 'red')), ...box([-x, y, z], [0.09, 0.07, 0.14], lampMat(CH.sign, 'green'))]
const wrap = (tris, prop, at, def) => { const b = G.bounds([...tris, ...K.move(prop, at)]); return { tris, nodes: [{ name: 'propeller', pos: at, items: [{ group: 'trim', mesh: toMesh(prop, null, 900) }] }], def: { length: r3(b.s[2]), width: r3(b.s[0]), height: r3(b.mx[1]), propeller: at, ...def } } }

export function speedboat() {
  const half = table([[4.15, 0.02], [3.8, 0.36], [3.1, 0.75], [2, 1.05], [0.8, 1.2], [-1, 1.23], [-4, 1.14]]), sheer = table([[4.15, 1.4], [3, 1.33], [1, 1.2], [-1, 1.1], [-4, 1.02]])
  const { hull, deck, rub, deckY } = hullOf({ zs: [4.15, 4.02, 3.8, 3.45, 3, 2.4, 1.7, 0.9, 0, -1, -2, -3, -4], half, sheer, keel: table([[4.15, 1.24], [3.8, 0.8], [3.1, 0.42], [2, 0.15], [0.8, 0.03], [-1, 0], [-4, 0.02]]), chine: table([[4.15, 0.01], [3.8, 0.19], [3.1, 0.47], [2, 0.8], [0.8, 0.98], [-1, 1.03], [-4, 0.99]]), chineY: table([[4.15, 1.3], [3.8, 1.0], [3.1, 0.74], [2, 0.53], [0.8, 0.4], [-1, 0.34], [-4, 0.32]]), crown: 0.09 })
  let h = K.stripe(hull, 'side', slab(-5, 5, -1, 0.41), 'navy'); h = K.stripe(h, 'side', [[-5, 0.72], [3.3, 0.98], [3.3, 1.08], [-5, 0.8]], 'white', K.sideOut); h = K.stripe(h, 'side', [[-5, 0.64], [3.3, 0.9], [3.3, 0.95], [-5, 0.69]], 'amber', K.sideOut)
  const pit = [[-0.86, -2.2], [0.86, -2.2], [0.9, 0.2], [0.72, 1.0], [-0.72, 1.0], [-0.9, 0.2]], floor = 0.46
  const d = well(deck, pit, floor, deckY, 'white', 'wood'), lip = [...pit, pit[0]].map(([x, z]) => [x, deckY(x, z) + 0.02, z])
  const sx = [-1, -0.88, -0.62, -0.32, 0, 0.32, 0.62, 0.88, 1], ws = [0, 1].map(k => sx.map(u => { const z = 1.36 - 1.15 * Math.abs(u) ** 3 - k * 0.42, x = u * (0.98 - k * 0.08); return [x, deckY(x, z) + (k ? 0.42 - 0.1 * u * u : 0), z] }))
  const tris = [...h, ...d, ...rub, ...tube(lip, 0.035, 6, detail('navy')), ...doubled(K.loft(ws, glassMat(0), { closed: false, caps: [0, 0], crease: 0.4 })), ...tube(ws[1], 0.017, 6, detail('chrome')), ...tube(ws[0], 0.017, 6, detail('chrome')), ...[2, 6].flatMap(i => tube([ws[0][i], ws[1][i]], 0.014, 5, detail('chrome'))),
    ...K.seat(0.42, 0.86, -0.15, 0.56, 'white'), ...K.seat(-0.42, 0.86, -0.15, 0.56, 'white'), ...both(box([0.42, 0.63, -0.15], [0.34, 0.34, 0.34], detail('grey'))), ...rbox([0, 0.74, -1.85], [1.64, 0.3, 0.52], 0.05, detail('white')), ...rbox([0, 1.02, -2.12], [1.64, 0.42, 0.13], 0.04, detail('white')), ...rbox([0, 0.93, -1.85], [1.6, 0.06, 0.5], 0.02, detail('amber')),
    ...rbox([0, 0.98, 0.78], [1.4, 0.36, 0.4], 0.05, detail('cabin')), ...K.helm(0.42, 1.12, 0.48, 0.18, 0.75), ...both([0.3, 0.45].flatMap(x => lathe([[0, 0.045], [0.012, 0.045], [0.014, 0]], 10, detail('sign'), { c: [x, 1.08, 0.572], axis: 'z', dir: -1 }))),
    ...rbox([0, deckY(0, -3.1) + 0.05, -3.12], [1.75, 0.16, 1.5], 0.06, detail('white')), ...[-0.55, 0, 0.55].flatMap(x => rbox([x, deckY(0, -3.1) + 0.14, -3.12], [0.5, 0.06, 1.4], 0.025, detail('amber'))), ...both(tube(curve([[0.35, deckY(0.3, 3.55), 3.55], [0.52, 1.72, 3.2], [0.85, 1.6, 2.3], [0.98, deckY(0.98, 1.7), 1.7]], 4), 0.015, 5, detail('chrome'))), ...both(cyl([0.72, 1.3, 2.75], [0.72, 1.67, 2.75], 0.012, 0.012, 5, detail('chrome'))),
    ...rbox([0, deckY(0, 2.3) + 0.02, 2.3], [0.62, 0.05, 0.62], 0.02, detail('glass')), ...both(rbox([0.9, 1.1, -3.7], [0.07, 0.07, 0.2], 0.02, detail('chrome'))), ...navLights(0.22, 1.46, 3.6), ...both(box([0.12, 1.3, 4.0], [0.1, 0.06, 0.06], lampMat(CH.hl, 'headlamp'))), ...cyl([0, 1.1, -3.92], [0, 1.95, -3.98], 0.014, 0.014, 5, detail('chrome')), ...K.blob([0, 1.98, -3.98], [0.08, 0.09, 0.08], lampMat(CH.sign, 'sign'), 8, 5), ...both(box([0.95, 0.82, -4.03], [0.18, 0.08, 0.03], lampMat(CH.tl, 'taillamp'))),
    ...rbox([0, 0.32, -4.18], [0.34, 0.42, 0.36], 0.05, detail('dark')), ...K.prism('side', [[-4.12, 0.3], [-4.5, 0.32], [-4.55, 0.05], [-4.42, -0.28], [-4.26, -0.26], [-4.2, 0]], -0.05, 0.05, detail('dark')), ...K.blob([0, 0.0, -4.34], [0.15, 0.15, 0.5], detail('dark'), 10, 5), ...box([0, 0.2, -4.4], [0.4, 0.015, 0.36], detail('dark')), ...rbox([0, 0.42, -4.22], [1.7, 0.05, 0.4], 0.02, detail('wood'))]
  return wrap(tris, screw(0.2, 4, 'chrome'), [0, 0, -4.66], { waterline: 0.42, draught: 0.42, deck: floor, seats: [[0.42, 0.95, -0.12], [-0.42, 0.95, -0.12], [0.45, 0.96, -1.8], [-0.45, 0.96, -1.8]], doorSide: [1.7, -0.4], engine: [0, 1.05, -3.2], wheelRadius: 0 })
}

export function fishingBoat() {
  const half = table([[4.8, 0.04], [4.4, 0.55], [3.5, 1.05], [2.2, 1.42], [0.5, 1.55], [-2, 1.52], [-4.5, 1.3]]), sheer = table([[4.8, 2.35], [3.5, 2.05], [2, 1.78], [0, 1.6], [-2, 1.54], [-4.5, 1.6]])
  const { hull, deck, rub, deckY } = hullOf({ zs: [4.8, 4.65, 4.4, 4.0, 3.5, 2.8, 2, 1, 0, -1.2, -2.4, -3.6, -4.5], half, sheer, keel: table([[4.8, 1.7], [4.4, 0.85], [3.5, 0.25], [2.2, 0.04], [0.5, 0], [-2, 0], [-3.6, 0.12], [-4.5, 0.42]]), chine: table([[4.8, 0.02], [4.4, 0.24], [3.5, 0.62], [2.2, 1.06], [0.5, 1.28], [-2, 1.26], [-4.5, 0.98]]), chineY: table([[4.8, 2.0], [4.4, 1.35], [3.5, 0.86], [2.2, 0.55], [0.5, 0.42], [-2, 0.42], [-4.5, 0.72]]), crown: 0.05, wall: 0.09 })
  let h = K.stripe(hull, 'side', slab(-6, 6, -1, 0.78), 'hull'); h = K.stripe(h, 'side', slab(-6, 6, 0.78, 0.86), 'white')
  const floor = 1.0, d1 = well(deck, [[-1.12, -4.15], [1.12, -4.15], [1.32, -2], [1.36, -0.2], [-1.36, -0.2], [-1.32, -2]], floor, deckY, 'white', 'wood')
  let c = body([{ z: 2.35, y0: 1.7, y1: 2.6, w0: 0.88, wb: 0.9, w1: 0.86, yb: 2.4, r: 0.05 }, { z: 2.22, y1: 3.42, w1: 0.84, yb: 2.5, r: 0.09 }, { z: 0.1, y0: 1.55, w0: 0.92, wb: 0.93, w1: 0.86 }], skin(), { crease: 0.8 })
  c = pane(c, 'front', slab(-0.74, -0.04, 2.68, 3.22), { test: K.frontOut, zone: 0 }); c = pane(c, 'front', slab(0.04, 0.74, 2.68, 3.22), { test: K.frontOut, zone: 0 })
  c = pane(c, 'side', slab(1.3, 2.05, 2.65, 3.2), { test: K.sideOut }); c = pane(c, 'side', slab(0.35, 1.15, 2.65, 3.2), { test: K.sideOut }); c = pane(c, 'front', slab(0.05, 0.62, 2.5, 3.2), { test: K.rearOut, zone: 1 })
  const cl = K.lining(c, () => true, 0.035, 'wood')
  c = c.map(t => (t.group === 'paint' ? { ...t, group: 'trim', tone: 'white' } : t))
  const rope = (x, y, z, r) => lathe([[0, r], [0.05, r + 0.05], [0.1, r], [0.05, r - 0.05], [0, r]], 14, detail('sign'), { c: [x, y, z] })
  const crate = (x, y, z, tone) => [...box([x, y, z], [0.62, 0.3, 0.42], detail(tone)), ...box([x, y + 0.16, z], [0.54, 0.02, 0.34], detail('silver'))]
  const tris = [...h, ...d1, ...rub, ...c, ...cl, ...box([0, 1.72, 1.2], [1.7, 0.04, 2.1], detail('wood')), ...rbox([0, 2.35, 1.98], [1.6, 0.32, 0.4], 0.04, detail('wood')), ...K.rotX(K.helm(0.35, 2.52, 1.66, 0.24, 0), 1.35, [0.35, 2.52, 1.66]), ...K.seat(0.35, 2.28, 1.15, 0.5), ...box([0.35, 1.98, 1.15], [0.12, 0.5, 0.12], detail('grey')), ...rbox([0, 3.46, 1.15], [2.04, 0.08, 2.6], 0.03, detail('navy')),
    ...cyl([0, 3.48, 0.35], [0, 6.0, 0.2], 0.055, 0.035, 8, detail('wood')), ...cyl([0, 3.75, 0.3], [0, 4.7, -3.2], 0.045, 0.035, 8, detail('wood')), ...both(tube([[0, 5.9, 0.2], [1.3, deckY(1.3, -0.4), -0.5]], 0.008, 3, detail('dark'))), ...tube([[0, 5.9, 0.2], [0, 4.7, -3.2]], 0.008, 3, detail('dark')), ...tube([[0, 5.9, 0.2], [0, 2.35, 4.6]], 0.008, 3, detail('dark')), ...tube([[0, 4.7, -3.2], [0, 3.4, -3.2]], 0.01, 3, detail('dark')), ...K.blob([0, 3.32, -3.2], [0.1, 0.16, 0.1], detail('grey'), 8, 4),
    ...lathe([[-0.62, 0], [-0.62, 0.36], [-0.57, 0.36], [-0.56, 0.24, 'olive'], [0.56, 0.24], [0.57, 0.36], [0.62, 0.36], [0.62, 0]], 16, detail('grey'), { c: [0, 1.5, -3.5] }), ...both(box([0.66, 1.25, -3.5], [0.08, 0.55, 0.2], detail('dark'))), ...crate(-0.85, 1.17, -0.75, 'blue'), ...crate(-0.85, 1.48, -0.78, 'amber'), ...crate(-0.85, 1.17, -1.3, 'blue'), ...K.blob([0.72, 1.1, -1.2], [0.9, 0.34, 1.0], detail('olive'), 12, 5), ...K.blob([0.5, 1.3, -1.0], [0.2, 0.2, 0.2], detail('amber'), 8, 5), ...K.blob([0.85, 1.28, -1.35], [0.2, 0.2, 0.2], detail('amber'), 8, 5),
    ...both(rope(0.95, 2.15, 0.75, 0.24)).map(t => ({ ...t, tone: 'amber' })), ...[2.2, 0.4, -1.4, -3.0].flatMap(z => both(lathe([[0, 0.1], [0, 0.23], [0.13, 0.23], [0.13, 0.1], [0, 0.1]], 12, detail('rubber'), { c: [half(z) - 0.04, sheer(z) - 0.42, z] }))), ...both(tube(curve([[0.1, 2.95, 4.62], [0.75, 2.75, 3.75], [1.22, 2.45, 2.5], [1.3, 1.85, 2.2]], 4), 0.02, 5, detail('silver'))), ...both(tube([[0.72, 2.0, 3.8], [0.75, 2.75, 3.75]], 0.016, 5, detail('silver'))), ...both(tube([[1.18, 1.85, 2.7], [1.18, 2.52, 2.7]], 0.016, 5, detail('silver'))),
    ...cyl([-0.6, 3.48, 0.35], [-0.6, 4.1, 0.3], 0.06, 0.06, 8, detail('dark')), ...cyl([0.5, 3.5, 1.1], [0.5, 3.72, 1.1], 0.05, 0.05, 8, detail('white')), ...rbox([0.5, 3.77, 1.1], [0.9, 0.09, 0.14], 0.03, detail('white')), ...rbox([0, deckY(0, 3.3) + 0.1, 3.3], [0.5, 0.2, 0.4], 0.05, detail('grey')), ...box([0, 0.35, -4.45], [0.06, 0.95, 0.5], detail('hull')),
    ...navLights(0.96, 3.3, 2.0), ...both(box([0.5, 3.56, 2.38], [0.2, 0.13, 0.08], lampMat(CH.hl, 'headlamp'))), ...K.blob([0, 6.04, 0.2], [0.11, 0.12, 0.11], lampMat(CH.sign, 'sign'), 8, 5), ...both(box([0.9, 1.35, -4.53], [0.16, 0.1, 0.05], lampMat(CH.tl, 'taillamp'))), ...K.text('OLD SKIPPER', [0, 1.22, -4.53], [-1, 0, 0], [0, 1, 0], [0, 0, -1], 0.13, 'white')]
  return wrap(tris, screw(0.27, 4, 'gold'), [0, 0.3, -4.15], { waterline: 0.8, draught: 0.8, deck: floor, seats: [[0.35, 2.38, 1.18], [0.9, 1.25, -2.2], [-0.9, 1.25, -2.2]], doorSide: [2.0, -1.5], engine: [0, 1.4, -0.4], wheelRadius: 0 })
}
