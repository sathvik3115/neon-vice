// The other eighteen bikes of the pack: where wheels, fork, lamps, seat and paint are. Metres, front +Z, left +X.
import * as K from './kit.mjs'
import { roadDefaults } from './road.mjs'
import { packBike, thin, L, side, near, lum, rect, GREYS } from './bikepack.mjs'
const { G, CH, box, both, detail, lampMat } = K
const inBox = (r, y, z) => z > r[0] && z < r[1] && y > r[2] && y < r[3]
const amber = c => c[0] - c[2] > 40 && c[1] > c[0] * 0.33 && c[1] < c[0] * 0.8 && c[0] > 70, red = c => c[0] - c[1] > 40 && c[0] - c[2] > 40 && c[1] < c[0] * 0.42

// o.lens(x, y, z): 'glass', 'head', 'tail', 'blink' or 0 for the shared lens object 7. o.paint(t, [x, y, z], brightness). o.own: tones by object
function bike(o) {
  return {
    auto: 1, ...o,
    look(t, p, where) {
      const [x, y, z] = p, l = lum(t.c), m = o.first?.(t, p, l, where)
      if (m !== undefined) return m
      if (t.obj === 7 && o.lens) {
        const k = o.lens(x, y, z)
        if (k === 'glass') return K.glassMat(0, { tone: 'glass' })
        if (k === 'head') return L(side([x], CH.hl), 'headlamp')
        if (k === 'tail') return L(side([x], CH.tl), 'taillamp')
        if (k === 'blink') return L(side([x], z > 0 ? CH.ifl : CH.irl), 'amber')
        if (k) return k
      }
      if (o.lamp && inBox(o.lamp, y, z) && Math.abs(x) < (o.lamp[4] || 1) && l > (o.lampLum || 70) && t.obj !== 0) return L(side([x], CH.hl), 'headlamp')
      if (o.tail && inBox(o.tail, y, z) && Math.abs(x) < (o.tail[4] || 1) && (red(t.c) || o.tail[5] === t.obj)) return L(side([x], CH.tl), 'taillamp')
      for (const b of o.blink || []) if (inBox(b, y, z) && Math.abs(x) > (b[4] || 0.08) && (b[5] || amber(t.c))) return L(side([x], z > 0 ? CH.ifl : CH.irl), 'amber')
      if (o.own && t.obj in o.own) { const q = o.own[t.obj]; return typeof q === 'function' ? q(t, p, l) : q }
      if (o.seat && inBox(o.seat, y, z) && Math.abs(x) < 0.17 && l < 85) return 'leather'
      if (where !== 'wheel' && o.paint?.(t, p, l)) return 0
      for (const [test, tone] of o.tint || []) if (test(t.c, p, l)) return tone
      return near(t.c, GREYS)
    },
  }
}
const lampF = (y, z, r = 0.055, x = 0) => () => (x ? both(K.cyl([x, y, z], [x, y - 0.004, z + 0.03], r, r * 0.9, 14, lampMat(CH.hl, 'headlamp'))) : [...K.cyl([0, y, z], [0, y - 0.004, z + 0.03], r, r * 0.9, 16, lampMat(CH.hl, 'headlamp'))])
const bar = (y, z, w = 0.12, h = 0.03) => both(box([w / 4, y, z], [w / 2, h, 0.025], lampMat(CH.tl, 'taillamp')))
const stalk = (x, y, z, ch) => both([...K.cyl([x * 0.45, y, z], [x, y, z], 0.007, 0.007, 5, detail('plastic')), ...K.blob([x, y, z], [0.045, 0.035, 0.075], lampMat(ch, 'amber'), 8, 5)])
const front = (x, y, z) => stalk(x, y, z, CH.ifl), back = (x, y, z) => stalk(x, y, z, CH.irl)
const orange = c => c[0] - c[2] > 55 && c[0] > 90, blue = c => c[2] - c[0] > 18
const rim = (l0 = 60) => (t, d) => (d < 0.3 ? (lum(t.c) > 90 ? 'steel' : 'iron') : lum(t.c) > l0 ? 'rim' : 'rimdark')

export const SET = {
  // from the pack of different vehicles (../fleet.py); the rider pedals: src/game/vehicles/bike.js
  bicycle: {
    f: [0, 0.275, 0.533], r: [0, 0.275, -0.533], head: [0, 0.82, 0.37], strip: 0.055, wide: [0.034, 0.034], rf: 0.28, rr: 0.28, tyre: 0.8, swing: false, split: 0, guard: false,
    fork: [rect(0.27, 0.47, 0.74, 1.1)], bars: [0.28, 0.4, 0.98, 1.06], seats: [[0, 0.86, -0.27]], peg: [0.15, 0.36, -0.1], stand: [0.05, 0.27, -0.42], engine: [0, 0.4, 0], rim: () => 'silver', speck: 0.02, grip: [0.24, 1.01, 0.335],
    crank: { at: [0, 0.36, -0.105], pick: b => b.c[2] > -0.17 && b.c[2] < -0.03 && b.mn[1] < 0.4 && b.mx[1] > 0.3 && Math.abs(b.c[0]) > 0.03 && b.s[2] < 0.2 || Math.abs(b.c[0]) > 0.07 && b.c[2] > -0.2 && b.c[2] < 0 && b.mx[1] < 0.58 },
    look: (t, [x, y, z]) => (t.obj === 5 ? 0 : y > 0.7 && z < -0.08 ? 'leather' : y > 0.97 && Math.abs(x) > 0.18 ? 'plastic' : y > 0.8 && z > 0.25 ? 'chrome' : 'iron'),
    addFork: () => K.cyl([0, 0.9, 0.4], [0, 0.9, 0.45], 0.03, 0.03, 10, L(CH.hl, 'headlamp')), add: () => K.box([0, 0.64, -0.3], [0.05, 0.03, 0.03], L(CH.tl, 'taillamp')),
  },
  bruiser: bike({
    f: [0, 0.317, 0.883], r: [0, 0.321, -0.823], head: [0, 0.95, 0.485], strip: 0.09, wide: [0.1, 0.16], fork: [rect(0.46, 0.8, 0.74, 1.12), rect(0.25, 0.64, 1.0, 1.4)], bars: [0.2, 0.6, 1.0, 1.2],
    seats: [[0, 0.81, -0.24], [0, 0.93, -0.64]], peg: [0.27, 0.31, 0.02], pipe: [0.17, 0.42, -0.68], dash: [1.09, 0.44, 0.9], engine: [0, 0.45, 0.15], rim: rim(), split: 0.72,
    lens: () => 'head', tail: [-1.1, -0.95, 0.6, 0.86], seat: [-0.85, -0.1, 0.74, 1], blink: [[0.4, 0.75, 0.7, 0.86, 0.1], [-1.25, -1.0, 0.5, 0.75, 0.05]],
    paint: (t, [x, y, z], l) => l > 75 && (y > 0.6 && z < 0.45 || z > 0.55 && y > 0.36 && y < 0.72 && Math.abs(x) < 0.12 || z > -0.5 && z < -0.12 && y > 0.45 && y < 0.7 && Math.abs(x) > 0.12),
  }),
  dusty: bike({
    f: [0, 0.294, 0.75], r: [0, 0.3, -0.741], head: [0, 0.95, 0.44], strip: 0.085, wide: [0.08, 0.11], fork: [rect(0.44, 0.62, 0.7, 1.05), rect(0.22, 0.6, 1.0, 1.3)], bars: [0.2, 0.6, 1.02, 1.2], tyre: 0.8,
    seats: [[0, 0.87, -0.18], [0, 0.94, -0.52]], peg: [0.24, 0.31, -0.12], pipe: [0.13, 0.64, -0.7], dash: [1.07, 0.42, 0.9, 0.03], rim: () => 'rimdark',
    own: { 27: 'dark', 28: 'steel', 29: 'white', 30: 'silver', 31: 'silver' }, seat: [-0.85, 0.0, 0.8, 1.02], tint: [[orange, 'silver']],
    paint: (t, p, l) => t.obj === 26 && l > 70 && p[1] > 0.45, addFork: () => [...lampF(0.87, 0.585, 0.062)(), ...front(0.17, 0.79, 0.56)], add: () => [...bar(0.955, -0.89, 0.1), ...back(0.12, 0.88, -0.82)],
  }),
  brisa: bike({
    cut: b => b.c[2] < -0.93 && b.mx[1] < 0.5,
    f: [0, 0.29, 0.732], r: [0, 0.29, -0.51], head: [0, 0.92, 0.48], strip: 0.07, wide: [0.08, 0.1], tyre: 0.78, fork: [rect(0.5, 0.85, 0.66, 1.15), rect(0.28, 0.6, 0.86, 1.2)], bars: [0.28, 0.55, 0.88, 1.0], reach: 0.42,
    seats: [[0, 0.8, -0.16], [0, 0.85, -0.5]], peg: [0.22, 0.33, -0.05], pipe: [-0.14, 0.45, -0.56], dash: [0.985, 0.5, 0.7], rim: rim(),
    lamp: [0.6, 0.8, 0.72, 0.95, 0.12], lampLum: 95, tail: [-0.85, -0.66, 0.75, 0.92], seat: [-0.8, 0.02, 0.76, 0.98], blink: [[0.4, 0.8, 0.6, 0.95, 0.12], [-0.9, -0.6, 0.55, 0.75, 0.06]],
    paint: (t, [x, y, z], l) => l > 95 && (y > 0.57 && z > -0.8 || z > 0.4 && y > 0.4 || z > 0.02 && z < 0.45 && y < 0.42 && y > 0.14), tint: [[red, 'red']],
  }),
  tempest: bike({
    f: [0, 0.3, 0.76], r: [0, 0.321, -0.672], head: [0, 0.96, 0.475], strip: 0.085, wide: [0.1, 0.13], fork: [rect(0.2, 0.52, 1.02, 1.4)], bars: [0.2, 0.55, 1.03, 1.15],
    seats: [[0, 0.86, -0.22], [0, 0.96, -0.58]], peg: [0.23, 0.37, -0.22], pipe: [-0.17, 0.52, -0.78], dash: [1.1, 0.52, 0.7], rim: (t, d) => (orange(t.c) || t.c[1] - t.c[2] > 50 ? 'yellow' : d < 0.35 ? 'steel' : 'iron'),
    lens: (x, y, z) => (z < -0.7 ? (y > 0.85 ? 'tail' : 'blink') : y > 0.98 ? 'glass' : Math.abs(x) > 0.2 ? 'blink' : 'head'), tail: [-1, -0.7, 0.85, 1], seat: [-0.85, -0.12, 0.8, 0.99], blink: [[-1.1, -0.85, 0.6, 0.8, 0.05]],
    paint: (t, [x, y, z], l) => (y > 0.72 && z > -0.3 && z < 0.44 && l > 62) || (z > 0.45 && y > 0.8 && y < 1.1 && l > 45 && Math.abs(x) > 0.05) || (z > 0.02 && z < 0.5 && y > 0.6 && y < 0.9 && Math.abs(x) > 0.16 && l > 40) || (z < -0.4 && y > 0.75 && l > 60 && Math.abs(x) > 0.05) || (z > 0.48 && y > 0.36 && y < 0.7 && Math.abs(x) < 0.12 && l > 60),
  }),
  cinder: bike({
    f: [0, 0.3, 0.772], r: [0, 0.31, -0.692], head: [0, 0.96, 0.49], strip: 0.08, wide: [0.09, 0.13], tyre: 0.76, fork: [rect(0.5, 0.85, 0.66, 1.05), rect(0.26, 0.6, 0.99, 1.35)], bars: [0.26, 0.6, 1.0, 1.14],
    seats: [[0, 0.84, -0.18], [0, 0.96, -0.55]], peg: [0.23, 0.36, -0.2], pipe: [-0.17, 0.52, -0.62], dash: [1.09, 0.5, 0.75], rim: (t, d) => (t.obj === 25 ? 'rubber' : t.obj === 8 ? 'orange' : d < 0.32 ? 'iron' : 'rimdark'), hoop: t => (t.obj === 25 ? 'rubber' : null),
    slice: [[1, 0.88, [0.4, 1]]], lens: (x, y, z) => (z > 0 ? (y > 0.88 ? 'glass' : 'head') : 'tail'), own: { 20: 'steel', 35: 'plate', 36: 'plate', 25: 'rubber', 8: 'iron' }, seat: [-0.8, -0.08, 0.78, 1.0], tail: [-0.85, -0.7, 0.85, 1],
    paint: (t, p, l) => orange(t.c) && p[1] > 0.38 && !(p[2] < 0 && p[1] < 0.72), tint: [[orange, 'orange']], add: () => back(0.13, 0.78, -0.93), addFork: () => front(0.19, 0.8, 0.56),
  }),
  shrike: bike({
    f: [0, 0.324, 0.734], r: [0, 0.324, -0.72], lift: 0.036, head: [0, 0.94, 0.47], strip: 0.075, wide: [0.1, 0.14], fork: [rect(0.3, 0.56, 0.86, 1.04)], bars: [0.28, 0.62, 0.86, 1.02], split: 0.72,
    seats: [[0, 0.87, -0.2], [0, 1.0, -0.6]], peg: [0.2, 0.41, -0.32], pipe: [-0.17, 0.57, -0.85], dash: [0.99, 0.53, 0.6], rim: rim(),
    lens: (x, y, z) => (z < 0 ? 'tail' : y > 0.94 && Math.abs(x) < 0.16 ? 'glass' : Math.abs(x) > 0.24 ? 'chrome' : 'head'), own: { 50: 0 }, lamp: [0.6, 0.85, 0.7, 0.86, 0.2], lampLum: 100, tail: [-0.9, -0.7, 0.85, 1.0], seat: [-0.8, -0.1, 0.8, 1.03], tint: [[red, 'red']],
    paint: () => false, add: () => [...back(0.12, 0.83, -0.9), ...front(0.23, 0.72, 0.56)],
  }),
  nightjar: bike({
    f: [0, 0.292, 0.753], r: [0, 0.339, -0.71], head: [0, 0.94, 0.45], strip: 0.075, wide: [0.1, 0.15], fork: [rect(0.28, 0.54, 0.84, 1.02)], bars: [0.28, 0.6, 0.84, 1.0], tyre: 0.76,
    seats: [[0, 0.83, -0.22], [0, 0.99, -0.62]], peg: [0.2, 0.38, -0.33], pipe: [-0.16, 0.48, -0.55], dash: [0.95, 0.5, 0.6], rim: rim(70), hoop: t => (t.obj === 8 ? 'rubber' : null),
    lens: (x, y, z) => (z < 0 ? 'tail' : y > 0.9 && Math.abs(x) < 0.17 ? 'glass' : 'head'), first: (t, [x, y, z]) => (t.obj === 45 && z > 0.7 && y > 0.755 && y < 0.8 && Math.abs(x) > 0.045 && Math.abs(x) < 0.2 && G.norm(G.areaVec(t))[2] > 0.25 ? L(side([x], CH.hl), 'headlamp') : undefined), slice: [[1, 0.755, [0.7, 1]], [1, 0.8, [0.7, 1]]], seat: [-0.78, -0.12, 0.76, 1.02], tail: [-0.9, -0.7, 0.8, 1],
    paint: (t, [x, y, z], l) => t.obj === 45 && l > 62, tint: [[c => c[1] - c[0] > 15 && c[1] > 40, 'green']], add: () => [...back(0.12, 0.86, -0.78), ...both(box([0.13, 0.7, 0.72], [0.05, 0.02, 0.05], lampMat(CH.ifl, 'amber')))],
  }),
  dartwing: bike({
    f: [0, 0.31, 0.71], r: [0, 0.31, -0.685], head: [0, 0.93, 0.42], strip: 0.075, wide: [0.09, 0.12], fork: [rect(0.26, 0.54, 0.84, 1.02)], bars: [0.28, 0.75, 0.84, 1.0],
    seats: [[0, 0.88, -0.24], [0, 1.0, -0.58]], peg: [0.2, 0.36, -0.28], pipe: [-0.15, 0.5, -0.63], dash: [0.97, 0.47, 0.6], rim: (t, d) => (t.obj === 44 ? 'orange' : lum(t.c) > 90 ? 'steel' : 'iron'),
    lens: (x, y, z) => (z < 0 ? 'tail' : y > 0.8 && Math.abs(x) < 0.22 ? 'glass' : 'head'), own: { 44: 'orange' }, seat: [-0.82, -0.2, 0.84, 1.04], tail: [-0.9, -0.7, 0.85, 1.02], lamp: [0.72, 0.92, 0.66, 0.8, 0.12],
    paint: (t, [x, y, z], l) => l > 100 && y > 0.3 && z > -0.2 || (t.obj === 42 && y > 0.84 && z > -0.24 && z < 0.34 && l < 60 && Math.abs(x) < 0.2) || (t.obj === 42 && z < -0.45 && y > 0.86 && Math.abs(x) > 0.06), add: () => [...back(0.12, 0.83, -0.86), ...front(0.24, 0.7, 0.6)],
  }),
  falchion: bike({
    speck: 0.2, first: (t, [x, y, z], l) => (t.obj === 41 && y > 0.36 && y < 0.8 && z > 0.3 && z < 0.85 && Math.abs(x) > 0.1 && l < 85 ? 'coal' : t.obj === 41 && z < -0.6 && y > 0.85 && orange(t.c) ? 0 : undefined),
    f: [0, 0.325, 0.718], r: [0, 0.325, -0.706], head: [0, 0.95, 0.46], strip: 0.075, wide: [0.1, 0.14], fork: [rect(0.3, 0.56, 0.86, 1.05)], bars: [0.3, 0.7, 0.86, 1.02],
    seats: [[0, 0.86, -0.26], [0, 1.04, -0.66]], peg: [0.2, 0.42, -0.28], pipe: [-0.12, 0.2, -0.36], dash: [0.99, 0.52, 0.6], rim: rim(),
    lens: (x, y, z) => (z < 0 ? 'tail' : y > 0.92 ? 'glass' : 'head'), seat: [-0.85, -0.12, 0.78, 1.06], tail: [-1.0, -0.8, 0.9, 1.1],
    paint: (t, [x, y, z], l) => l > 85 && !orange(t.c) && y > 0.55, tint: [[orange, 'orange']], add: () => [...bar(1.065, -0.915, 0.12, 0.025), ...back(0.13, 0.92, -0.9), ...front(0.24, 0.8, 0.62)],
  }),
  lumen: bike({
    f: [0, 0.335, 0.865], r: [0, 0.335, -0.891], liftF: 0.0, head: [0, 0.86, 0.36], strip: 0.085, wide: [0.16, 0.16], rf: 0.36, rr: 0.36, tyre: 0.92, auto: 0, fork: [rect(0.2, 0.66, 0.74, 0.96), [[0.36, 0.7], [0.55, 0.45], [0.7, 0.28], [0.98, 0.3], [0.74, 0.62], [0.46, 0.92]]], bars: [0.1, 0.55, 0.74, 0.95], swing: 0,
    seats: [[0, 0.7, -0.44], [0, 0.78, -0.8]], peg: [0.24, 0.24, -0.26], pipe: [0.12, 0.16, -0.5], dash: [0.93, 0.33, 0.9, 0.04], hoop: (t, d) => (t.obj === 87 ? (d > 0.7 ? 'rubber' : lampMat(CH.sign, 'sign', {})) : t.obj === 88 ? 'rubber' : null), rim: t => (t.obj === 10 ? 'coal' : 'iron'),
    own: { 7: 0, 9: 'steel', 10: 'leather', 20: 'iron', 35: 'plastic', 51: 'dark', 87: 'sign', 88: 'rubber', 89: 'iron' }, addFork: () => [], add: () => [...both(box([0.07, 0.8, 0.615], [0.1, 0.028, 0.03], lampMat(CH.hl, 'headlamp'))), ...bar(0.745, -1.0, 0.16, 0.02), ...both(box([0.12, 0.72, -0.95], [0.05, 0.02, 0.05], lampMat(CH.irl, 'amber'))), ...both(box([0.14, 0.76, 0.58], [0.04, 0.02, 0.05], lampMat(CH.ifl, 'amber')))],
  }),
  cavallo: bike({
    f: [0, 0.315, 0.717], r: [0, 0.322, -0.65], head: [0, 0.9, 0.49], strip: 0.07, wide: [0.08, 0.11], tyre: 0.78, fork: [rect(0.45, 0.85, 0.7, 1.08), rect(0.28, 0.6, 0.82, 1.3)], bars: [0.24, 0.6, 0.82, 1.0], rim: t => (t.obj === 20 ? 'rim' : 'iron'),
    seats: [[0, 0.77, -0.22], [0, 0.86, -0.56]], peg: [0.21, 0.32, -0.14], pipe: [-0.16, 0.52, -0.77], dash: [0.95, 0.52, 0.7], reach: 0.46,
    slice: [[1, 0.9, [0.4, 1]]], first: (t, [x, y, z]) => (t.obj === 2 || t.obj === 7 ? (y > 1.0 && z < 0.45 ? 'chrome' : z > 0.4 ? (Math.abs(x) > 0.19 ? L(side([x], CH.ifl), 'amber') : y > 0.9 ? K.glassMat(0, { tone: 'glass' }) : L(side([x], CH.hl), 'headlamp')) : z < -0.7 && Math.abs(x) < 0.09 ? L(side([x], CH.tl), 'taillamp') : z < -0.6 ? L(side([x], CH.irl), 'amber') : 'chrome') : undefined), seat: [-0.8, 0, 0.72, 0.95],
    own: { 53: 0, 51: (t, [x, y, z]) => (y > 0.72 && z < 0.02 && z > -0.72 && Math.abs(x) < 0.16 ? 'leather' : 'dark'), 9: 'steel', 20: 'rim', 59: 'rubber', 52: 'silver', 54: 'plastic', 56: 'chrome', 21: 'dark', 17: 'glass', 35: 'iron', 55: 'plate', 57: 'red', 2: 'chrome', 58: 'plate', 60: 'plate', 0: 'plastic' }, blink: [[-0.85, -0.6, 0.6, 0.9, 0.05]],
  }),
  skimmer: bike({
    f: [0, 0.3, 0.717], r: [0, 0.3, -0.632], head: [0, 0.94, 0.43], strip: 0.075, wide: [0.08, 0.11], tyre: 0.76, fork: [rect(0.26, 0.54, 0.94, 1.1)], bars: [0.26, 0.6, 0.94, 1.1],
    seats: [[0, 0.82, -0.2], [0, 0.93, -0.55]], peg: [0.21, 0.35, -0.24], pipe: [-0.18, 0.3, -0.62], dash: [1.0, 0.52, 0.6], rim: (t, d) => (red(t.c) ? 'red' : rim()(t, d)), own: { 53: 0 },
    lens: (x, y, z) => (z < 0 ? (Math.abs(x) < 0.07 ? 'tail' : 'blink') : y > 0.85 ? 'glass' : Math.abs(x) > 0.17 ? 'blink' : 'head'), seat: [-0.8, -0.1, 0.76, 0.97], tail: [-0.95, -0.72, 0.72, 0.9], paint: () => false, add: () => back(0.12, 0.78, -0.82),
  }),
  cormorant: bike({
    f: [0, 0.312, 0.8], r: [0, 0.314, -0.706], head: [0, 0.96, 0.52], strip: 0.075, wide: [0.1, 0.15], fork: [rect(0.38, 0.64, 0.86, 1.06)], bars: [0.38, 0.8, 0.84, 1.05], armX: 0.14,
    seats: [[0, 0.83, -0.3], [0, 0.99, -0.68]], peg: [0.21, 0.38, -0.3], pipe: [0.2, 0.55, -1.05], dash: [1.02, 0.58, 0.6], rim: (t, d) => (lum(t.c) > 70 ? 'steel' : 'iron'),
    lens: (x, y, z) => (y > 0.95 ? 'glass' : 'head'), slice: [[1, 0.95, [0.5, 1.2]]], tail: [-1.1, -0.9, 0.7, 0.88], seat: [-0.56, -0.12, 0.7, 0.9], blink: [[-0.9, -0.6, 0.58, 0.72, 0.05], [0.6, 1.1, 0.7, 0.95, 0.1]],
    paint: (t, p, l) => l > 80 && t.obj === 39, tint: [[(c, p, l) => p[1] < 0.66 && p[2] < -0.3 && l > 38, 'steel']], add: () => front(0.25, 0.8, 0.7),
  }),
  brigand: bike({
    f: [0, 0.31, 0.816], r: [0, 0.315, -0.763], head: [0, 0.97, 0.49], strip: 0.09, wide: [0.1, 0.17], fork: [rect(0.5, 0.85, 0.64, 1.0), rect(0.2, 0.64, 1.02, 1.5)], bars: [0.2, 0.6, 1.02, 1.16], split: 0.72,
    seats: [[0, 0.8, -0.32], [0, 0.94, -0.66]], peg: [0.24, 0.33, 0.0], pipe: [-0.18, 0.44, -0.62], dash: [1.09, 0.5, 0.9], rim: rim(), own: { 13: 0 }, lamp: [0.6, 0.85, 0.72, 0.87, 0.1], lampLum: 0, slice: [[1, 0.72, [0.6, 0.85]], [1, 0.87, [0.6, 0.85]], [0, 0.1, [0.6, 0.85]], [0, -0.1, [0.6, 0.85]]], seat: [-0.85, -0.16, 0.7, 0.97],
    paint: (t, [x, y, z], l) => (y > 0.8 && z > -0.18 && z < 0.46 && Math.abs(x) < 0.26 && l < 60) || (z < -0.5 && y > 0.74 && l < 60 && Math.abs(x) > 0.05), tail: [-0.9, -0.6, 0.68, 0.88], add: () => [...bar(0.87, -0.8, 0.12), ...back(0.14, 0.8, -0.72)], addFork: () => front(0.2, 0.86, 0.62), engine: [0, 0.45, 0.1],
  }),
  specter: bike({
    f: [0, 0.303, 0.85], r: [0, 0.299, -0.851], head: [0, 0.86, 0.37], rake: 0.3, strip: 0.001, wide: [0.15, 0.15], rf: 0.33, rr: 0.32, tyre: 0.86, auto: 0, fork: [rect(0.2, 0.42, 0.72, 0.96)], bars: [0.05, 0.5, 0.7, 0.96], swing: 0, travel: 0.03,
    seats: [[0, 0.72, -0.32], [0, 0.8, -0.62]], peg: [0.2, 0.3, -0.12], pipe: [0.1, 0.35, -0.55], dash: [0.93, 0.29, 0.9, 0.035], rim: t => (lum(t.c) > 80 ? 'steel' : 'iron'), own: { 9: 'iron', 10: 'leather' }, seat: [-0.6, -0.02, 0.64, 0.86],
    paint: (t, p, l) => orange(t.c) || red(t.c), tint: [[(c, p, l) => l > 62, 'silver'], [(c, p, l) => l > 32, 'iron']], addFork: () => [], add: () => [...both(box([0.06, 0.735, 0.79], [0.09, 0.02, 0.03], lampMat(CH.hl, 'headlamp'))), ...bar(0.83, -0.86, 0.12, 0.018), ...both(box([0.1, 0.8, -0.72], [0.05, 0.018, 0.06], lampMat(CH.irl, 'amber'))), ...both(box([0.15, 0.76, 0.7], [0.04, 0.02, 0.06], lampMat(CH.ifl, 'amber')))],
  }),
  courier: bike({
    f: [0, 0.3, 0.704], r: [0, 0.3, -0.578], head: [0, 0.9, 0.42], strip: 0.07, wide: [0.07, 0.09], tyre: 0.8, fork: [rect(0.42, 0.8, 0.7, 1.15), rect(0.18, 0.55, 1.0, 1.4), rect(0.36, 0.48, 0.86, 1.04)], bars: [0.18, 0.5, 1.0, 1.1], reach: 0.42,
    seats: [[0, 0.79, -0.18], [0, 0.84, -0.52]], peg: [0.23, 0.29, 0.04], pipe: [-0.15, 0.27, -0.75], dash: [1.03, 0.46, 0.7], rim: rim(50), lamp: [0.55, 0.75, 0.8, 0.93, 0.1], lampLum: 0, slice: [[1, 0.8, [0.5, 0.8]], [1, 0.93, [0.5, 0.8]], [0, 0.1, [0.5, 0.8]], [0, -0.1, [0.5, 0.8]]], tail: [-1, -0.86, 0.68, 0.85], seat: [-0.85, -0.02, 0.74, 0.9], blink: [[0.4, 0.75, 0.75, 0.9, 0.12], [-1, -0.7, 0.6, 0.8, 0.07]],
    paint: (t, [x, y, z], l) => (blue(t.c) && t.c[2] > 40 || l > 78) && (y > 0.5 && z < 0.4 || z > 0.36 && y > 0.4) && y < 1.05 && !(z > -0.5 && z < -0.38 && y < 0.62), tint: [[(c, p, l) => p[1] < 0.42 && p[2] > -0.8 && p[2] < 0.3 && l > 40, 'steel']], add: () => back(0.13, 0.66, -0.88),
  }),
  paseo: bike({
    f: [0, 0.299, 0.687], r: [0, 0.299, -0.563], head: [0, 0.87, 0.35], strip: 0.075, wide: [0.07, 0.08], tyre: 0.8, fork: [rect(0.35, 0.7, 0.66, 1.08), rect(0.2, 0.5, 0.84, 1.1)], bars: [0.2, 0.4, 0.88, 1.0], reach: 0.44,
    seats: [[0, 0.8, -0.24], [0, 0.84, -0.56]], peg: [0.2, 0.32, 0.05], pipe: [-0.14, 0.23, -0.74], dash: [0.95, 0.4, 0.7], rim: (t, d) => (d > 0.6 || d < 0.35 ? 'chrome' : 'steel'), seat: [-0.8, -0.05, 0.66, 0.9],
    own: { 66: 'chrome', 68: 'dark', 69: (t, [x, y, z]) => (z < 0 ? 'steel' : 'coal'), 70: () => L(CH.ifl, 'amber'), 71: 'dark', 72: 'chrome', 73: 'chrome', 74: 'dark', 75: 'leather', 76: 'dark', 77: 'dark', 78: 'red', 79: 'coal', 80: 'steel', 81: 'amber', 82: 'dark', 83: (t, [x, y, z]) => (y < 0.3 || z > 0.18 && y < 0.5 ? 'chrome' : 'steel') },
    first: (t, [x, y, z]) => (t.obj === 2 && z > 0.5 ? L(side([x], CH.hl), 'headlamp') : t.obj === 70 ? L(side([x], CH.ifl), 'amber') : t.obj === 81 ? L(side([x], CH.irl), 'amber') : t.obj === 78 ? L(side([x], CH.tl), 'taillamp') : undefined),
    paint: t => t.obj === 67,
  }),
  garza: bike({
    f: [0, 0.3, 0.726], r: [0, 0.314, -0.709], head: [0, 0.94, 0.445], strip: 0.08, wide: [0.09, 0.13], fork: [rect(0.48, 0.85, 0.66, 1.08), rect(0.24, 0.62, 0.96, 1.4)], bars: [0.24, 0.6, 0.96, 1.05],
    seats: [[0, 0.79, -0.22], [0, 0.92, -0.58]], peg: [0.22, 0.34, -0.18], pipe: [-0.1, 0.83, -0.9], dash: [1.03, 0.5, 0.7], rim: rim(70), lens: (x, y, z) => (y > 0.92 ? 'glass' : 'head'), seat: [-0.82, -0.14, 0.74, 0.97], tail: [-0.95, -0.7, 0.76, 0.95],
    paint: (t, [x, y, z], l) => l > 95 && (y > 0.66 && z > -0.2 || z > 0.42 && y > 0.4) && Math.abs(t.c[0] - t.c[2]) < 40, tint: [[red, 'red'], [(c, p) => c[0] - c[2] > 18 && p[1] < 0.6, 'steel']], add: () => back(0.12, 0.72, -0.9), addFork: () => front(0.19, 0.78, 0.6),
  }),
}
export const RIDE = { ...roadDefaults, pre: l => K.smooth(thin(l, 2800, 0.08), 0.45), kind: 'bike', class: 'bike', prune: true, farError: 0.12, budget: { paint: 4200, trim: 9500, lights: 700, glass: 240 }, lodTris: { lod1: { paint: 1000, trim: 1900, lamps: 180, glass: 70, mark: 60 }, lod2: { paint: 380, trim: 560, lamps: 50, glass: 24, mark: 12 } } }
// what each kind is like to ride: mass, top speed (m/s), pull, grip
// how often one is seen in the street, see src/systems/traffic/mix.js
const MIX = { bicycle: 0.4, brisa: 0.35, courier: 0.35, paseo: 0.35, cavallo: 0.25, skimmer: 0.25, garza: 0.2, dusty: 0.2, dartwing: 0.2, bruiser: 0.16, brigand: 0.12, tempest: 0.12, cormorant: 0.12, cinder: 0.1, shrike: 0.08, falchion: 0.08, nightjar: 0.03, specter: 0.02, lumen: 0.02 }
export const BIKES = [
  { id: 'bicycle', name: 'Saltwater BMX', price: 180, mass: 24, topSpeed: 11, accel: 3.4, grip: 0.86, colors: ['#d8232a', '#2b7fc3', '#f2b51c', '#3fae5a', '#ff5fa8', '#17181b'] },
  { id: 'bruiser', name: 'Bruiser 1700', price: 14500, mass: 310, topSpeed: 58, accel: 10.6, grip: 0.8, colors: ['#7a1f26', '#1c1d20', '#8d949c', '#2a3f63'] },
  { id: 'dusty', name: 'Dusty 690', price: 8200, mass: 148, topSpeed: 46, accel: 10.2, grip: 0.88, colors: ['#e9e6dc', '#d8232a', '#f2b51c', '#2b59c3'] },
  { id: 'brisa', name: 'Brisa 160', price: 3200, mass: 145, topSpeed: 36, accel: 6.2, grip: 0.82, colors: ['#e9e6dc', '#d8232a', '#1f55b5', '#17181b', '#23b5a6'] },
  { id: 'tempest', name: 'Tempest 1000', price: 12800, mass: 210, topSpeed: 63, accel: 11.8, grip: 0.92, colors: ['#4a4e55', '#1f55b5', '#17181b', '#a8231f'] },
  { id: 'cinder', name: 'Cinder 1290', price: 15500, mass: 200, topSpeed: 64, accel: 12.2, grip: 0.91, colors: ['#e8521c', '#17181b', '#e9e6dc', '#d8232a'] },
  { id: 'shrike', name: 'Shrike 1000', price: 16800, mass: 206, topSpeed: 70, accel: 12.6, grip: 0.95, colors: ['#2f9e44', '#17181b', '#d8232a', '#1f55b5', '#e9e6dc'] },
  { id: 'nightjar', name: 'Nightjar H', price: 42000, mass: 216, topSpeed: 76, accel: 13.6, grip: 0.95, colors: ['#8d949c', '#1c1d20', '#5a1420', '#e9e6dc'] },
  { id: 'dartwing', name: 'Dartwing 390', price: 6200, mass: 163, topSpeed: 50, accel: 9.0, grip: 0.92, colors: ['#e9e6dc', '#17181b', '#2b59c3', '#c9ced4'] },
  { id: 'falchion', name: 'Falchion 1190', price: 17500, mass: 184, topSpeed: 71, accel: 12.8, grip: 0.95, colors: ['#e9e6dc', '#1c1d20', '#c9ced4'] },
  { id: 'lumen', name: 'Lumen Zero', price: 65000, mass: 240, topSpeed: 68, accel: 14.0, grip: 0.93, colors: ['#b3101a', '#101114', '#e9e6dc', '#5b1a66'] },
  { id: 'cavallo', name: 'Cavallo 250', price: 3600, mass: 150, topSpeed: 41, accel: 7.2, grip: 0.84, colors: ['#f2b51c', '#d8232a', '#17181b', '#2b59c3', '#3fae5a'] },
  { id: 'skimmer', name: 'Skimmer 200', price: 4100, mass: 160, topSpeed: 43, accel: 7.8, grip: 0.88, colors: ['#f2d21c', '#d8232a', '#e9e6dc', '#1f55b5'] },
  { id: 'cormorant', name: 'Cormorant 1300', price: 15800, mass: 264, topSpeed: 74, accel: 12.0, grip: 0.92, colors: ['#e9e6dc', '#1c1d20', '#2a3f63', '#b3101a'] },
  { id: 'brigand', name: 'Brigand 1200', price: 18500, mass: 239, topSpeed: 62, accel: 11.6, grip: 0.86, colors: ['#1c1d20', '#a8231f', '#8d949c', '#e9e6dc'] },
  { id: 'specter', name: 'Specter X', price: 78000, mass: 225, topSpeed: 73, accel: 14.4, grip: 0.95, colors: ['#e8521c', '#23b5a6', '#d8232a', '#f2d21c'] },
  { id: 'courier', name: 'Courier 125', price: 1900, mass: 124, topSpeed: 28, accel: 5.0, grip: 0.8, colors: ['#1f4a9a', '#a8231f', '#17181b', '#2f5f49'] },
  { id: 'paseo', name: 'Paseo 100', price: 1500, mass: 109, topSpeed: 25, accel: 4.5, grip: 0.78, colors: ['#17181b', '#a8231f', '#24473a', '#1f4a9a'] },
  { id: 'garza', name: 'Garza 600', price: 9400, mass: 196, topSpeed: 56, accel: 10.4, grip: 0.9, colors: ['#e9e6dc', '#17181b', '#d8232a', '#2f9e44'] },
].map(b => ({ ...RIDE, make: packBike, src: SET[b.id], mix: MIX[b.id], ...b }))
