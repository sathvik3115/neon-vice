// Every kind of loose object: size, weight, material, how it is carried and what breaks it. Metres and kilograms;
// models are built standing on the ground, front along +Z, and are shifted to their centre when they are used.
import { Build } from '../streetlife/build.js'
import { TYPES } from '../streetlife/models.js'
import { BALL, BOX, CYL } from '../../physics/solver.js'
import { CARTS } from '../vendors/models.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { packed, plain } from './pack.js'

const WOOD = 0xa9793f, DARKWOOD = 0x7d5730, STEEL = 0x9aa3ab, DARK = 0x23262d, WHITE = 0xffffff, CARD = 0xc79a63, CARD2 = 0xb58752

// hold: 'box' carried in both arms, 'hand' in one hand, 'drag' pushed and pulled
// mat: a name of physics/materials.js. Strength in newton seconds: root, what tears it off its foot; ns, what breaks it
// (missing: it does not break; sheet metal keeps a dent instead). For scale: a crate let go 1.5 m up lands with
// 70 Ns; a saloon at 45 km/h, which hits it low and off its middle, gives it as much, and carries 22,000.
export const KINDS = {
  crate: { h: [0.33, 0.33, 0.33], mass: 12, mat: 'wood', ns: 75, hold: 'box', max: 70, make: (b) => crate(b, 0.66, WOOD, DARKWOOD) },
  fruit: { h: [0.3, 0.13, 0.22], mass: 6, mat: 'wood', ns: 38, hold: 'box', max: 40, make: (b) => {
    for (const z of [-0.2, 0.2]) b.box(0.6, 0.2, 0.025, WOOD, 0, 0.1, z)
    for (const x of [-0.29, 0.29]) b.box(0.025, 0.2, 0.42, DARKWOOD, x, 0.1, 0)
    b.box(0.58, 0.02, 0.4, DARKWOOD, 0, 0.02, 0)
    for (let i = 0; i < 15; i++) b.ball(0.056, WHITE, -0.22 + (i % 5) * 0.11, 0.19 + (i % 3 === 1 ? 0.015 : 0), -0.12 + Math.floor(i / 5) * 0.12, 1, 1, 1, 5)
  } },
  box: { h: [0.29, 0.21, 0.23], mass: 2.5, mat: 'card', ns: 16, hold: 'box', max: 70, make: (b) => carton(b, 0.58, 0.42, 0.46) },
  carton: { h: [0.18, 0.14, 0.15], mass: 1, mat: 'card', ns: 6.5, hold: 'box', max: 60, make: (b) => carton(b, 0.36, 0.28, 0.3) },
  flat: { h: [0.33, 0.025, 0.3], mass: 1, mat: 'card', max: 30, solid: false, make: (b) => b.box(0.62, 0.035, 0.5, CARD, 0, 0.025, 0, 0, 0, 0.03).box(0.3, 0.012, 0.58, CARD2, 0.06, 0.04, 0, 0.02, 0.2, 0).box(0.05, 0.014, 0.52, 0xe2cf9e, -0.05, 0.047, 0) },
  barrel: { shape: CYL, h: [0.29, 0.44, 0.29], mass: 26, mat: 'sheet', hold: 'drag', max: 40, make: (b) => drum(b, 0x3b6ea8, 0x2f5a8c) },
  fuel: { shape: CYL, h: [0.29, 0.44, 0.29], mass: 34, mat: 'sheet', ns: 380, hold: 'drag', hp: 30, max: 24, make: (b) => { drum(b, 0xc62f26, 0x9c231c); b.box(0.24, 0.24, 0.012, 0xffc928, 0, 0.45, 0.292, 0, 0, Math.PI / 4).box(0.05, 0.12, 0.014, DARK, 0, 0.47, 0.294).box(0.05, 0.035, 0.014, DARK, 0, 0.37, 0.294) } },
  cone: { h: [0.2, 0.36, 0.2], mass: 2.2, mat: 'plastic', hold: 'box', max: 40, pts: [-0.2, -0.36, -0.2, 0.2, -0.36, -0.2, -0.2, -0.36, 0.2, 0.2, -0.36, 0.2, 0.05, 0.36, 0, -0.05, 0.36, 0, 0, 0.36, 0.05, 0, 0.36, -0.05], solid: false, make: (b) => b.box(0.4, 0.04, 0.4, 0x24262a, 0, 0.02, 0).cyl(0.13, 0.17, 0.2, 0xff5a1f, 0, 0.14, 0, 9).cyl(0.1, 0.13, 0.14, 0xf6f6f0, 0, 0.31, 0, 9).cyl(0.07, 0.1, 0.13, 0xff5a1f, 0, 0.445, 0, 9).cyl(0.05, 0.07, 0.09, 0xf6f6f0, 0, 0.555, 0, 9).cyl(0.03, 0.05, 0.12, 0xff5a1f, 0, 0.66, 0, 9) },
  pallet: { h: [0.58, 0.07, 0.48], mass: 13, mat: 'wood', ns: 82, hold: 'drag', max: 30, make: (b) => { for (let i = 0; i < 6; i++) b.box(1.16, 0.022, 0.125, i % 2 ? WOOD : 0xb98a4e, 0, 0.128, -0.415 + i * 0.166); for (const z of [-0.42, 0, 0.42]) b.box(1.16, 0.022, 0.1, DARKWOOD, 0, 0.012, z); for (const x of [-0.52, 0, 0.52]) b.box(0.1, 0.095, 0.94, DARKWOOD, x, 0.07, 0) } },
  sack: { h: [0.27, 0.27, 0.25], mass: 5, mat: 'cloth', ns: 40, hold: 'box', max: 60, pts: [-0.24, -0.27, -0.2, 0.24, -0.27, -0.2, -0.24, -0.27, 0.2, 0.24, -0.27, 0.2, -0.27, 0, 0, 0.27, 0, 0, 0, 0, 0.25, 0, 0, -0.25, 0, 0.3, 0], make: (b) => b.ball(0.28, 0x2d3038, 0, 0.22, 0, 1, 0.8, 0.92, 9).ball(0.2, 0x353944, 0.05, 0.34, 0.02, 1, 0.8, 1, 8).cyl(0.07, 0.03, 0.09, 0x2d3038, 0.05, 0.51, 0.02, 7).cyl(0.035, 0.035, 0.03, 0xe8c33c, 0.05, 0.475, 0.02, 7) },
  bottle: { shape: CYL, h: [0.045, 0.15, 0.045], mass: 0.6, mat: 'glass', ns: 2.6, hold: 'hand', hurt: 26, max: 50, solid: false, small: true, make: (b) => b.cyl(0.042, 0.042, 0.17, 0x2f7a3d, 0, 0.085, 0, 8).cyl(0.016, 0.042, 0.05, 0x2f7a3d, 0, 0.195, 0, 8).cyl(0.015, 0.016, 0.08, 0x37894a, 0, 0.255, 0, 7).cyl(0.017, 0.017, 0.016, 0xe8c33c, 0, 0.295, 0, 7).cyl(0.0435, 0.0435, 0.07, WHITE, 0, 0.09, 0, 8) },
  can: { shape: CYL, h: [0.034, 0.06, 0.034], mass: 0.25, mat: 'sheet', hold: 'hand', hurt: 6, max: 50, solid: false, small: true, make: (b) => b.cyl(0.033, 0.033, 0.108, WHITE, 0, 0.06, 0, 8).cyl(0.026, 0.033, 0.008, 0xd4d8dc, 0, 0.118, 0, 8).cyl(0.033, 0.026, 0.008, 0xd4d8dc, 0, 0.004, 0, 8) },
  plank: { h: [0.05, 0.5, 0.018], mass: 1.8, mat: 'wood', ns: 18, hold: 'hand', hurt: 34, uses: 6, max: 30, solid: false, small: true, make: (b) => b.box(0.1, 1, 0.034, WOOD, 0, 0.5, 0).box(0.02, 0.02, 0.05, STEEL, 0.02, 0.9, 0.02) },
  trolley: { h: [0.27, 0.49, 0.42], mass: 17, mat: 'metal', hold: 'drag', roll: true, max: 16, make: trolley },
  board: { h: [0.3, 0.44, 0.24], mass: 6, mat: 'wood', ns: 38, hold: 'drag', max: 26, make: (b) => { for (const s of [1, -1]) b.box(0.6, 0.88, 0.03, DARKWOOD, 0, 0.44, s * 0.13, -s * 0.24).box(0.5, 0.68, 0.034, 0x20242b, 0, 0.47, s * 0.135, -s * 0.24).box(0.34, 0.07, 0.038, WHITE, 0, 0.67, s * 0.09, -s * 0.24).box(0.38, 0.035, 0.038, 0xf4efe2, 0, 0.54, s * 0.122, -s * 0.24).box(0.28, 0.035, 0.038, 0xf4efe2, 0, 0.46, s * 0.141, -s * 0.24).box(0.32, 0.035, 0.038, 0xf4efe2, 0, 0.38, s * 0.16, -s * 0.24) } },
  barrier: { h: [0.75, 0.5, 0.24], mass: 11, mat: 'wood', ns: 69, hold: 'drag', max: 20, make: (b) => { for (const x of [-0.6, 0.6]) for (const s of [1, -1]) b.box(0.06, 1.02, 0.05, 0xe9e4d6, x, 0.5, s * 0.13, -s * 0.24); for (const y of [0.42, 0.78]) for (let i = 0; i < 6; i++) b.box(0.25, 0.2, 0.05, i % 2 ? 0xf6f6f0 : 0xff5a1f, -0.625 + i * 0.25, y, 0.08); b.cyl(0.06, 0.06, 0.1, 0xffb52e, 0.6, 1.02, 0, 8) } },
  meter: { h: [0.09, 0.67, 0.08], mass: 16, mat: 'metal', root: 300, max: 50, make: (b) => b.cyl(0.035, 0.04, 1.02, 0x6f777e, 0, 0.51, 0, 7).box(0.16, 0.2, 0.12, 0x39424c, 0, 1.1, 0).cyl(0.08, 0.08, 0.12, 0x39424c, 0, 1.22, 0, 9, Math.PI / 2).box(0.1, 0.06, 0.014, 0xd7e6df, 0, 1.225, 0.062).box(0.05, 0.02, 0.014, 0xe8483a, 0, 1.12, 0.062) },
  hydrant: { shape: CYL, h: [0.15, 0.39, 0.15], mass: 70, mat: 'metal', root: 1100, max: 26, make: (b) => b.cyl(0.16, 0.17, 0.06, 0xd9382c, 0, 0.03, 0, 9).cyl(0.11, 0.12, 0.5, 0xe2442f, 0, 0.3, 0, 9).cyl(0.14, 0.14, 0.05, 0xd9382c, 0, 0.56, 0, 9).ball(0.12, 0xe2442f, 0, 0.6, 0, 1, 1, 1, 8).cyl(0.035, 0.035, 0.07, 0xf2f2ee, 0, 0.74, 0, 6).cyl(0.055, 0.055, 0.36, 0xf2f2ee, 0, 0.42, 0, 8, 0, 0, Math.PI / 2).cyl(0.07, 0.07, 0.12, 0xf2f2ee, 0, 0.38, 0.13, 8, Math.PI / 2) },
  sign: { h: [0.05, 1.25, 0.05], mass: 13, mat: 'metal', root: 280, max: 34, pts: [-0.04, -1.25, -0.04, 0.04, -1.25, -0.04, -0.04, -1.25, 0.04, 0.04, -1.25, 0.04, -0.25, 1, 0, 0.25, 1, 0, 0, 1.25, 0.03, 0, 1.25, -0.03, 0, 0.6, 0.03, 0, 0.6, -0.03], make: (b) => b.cyl(0.03, 0.03, 2.5, STEEL, 0, 1.25, 0, 6).cyl(0.25, 0.25, 0.022, 0xd93030, 0, 2.2, 0.035, 14, Math.PI / 2).cyl(0.19, 0.19, 0.026, 0x2457b8, 0, 2.2, 0.035, 14, Math.PI / 2).box(0.42, 0.055, 0.03, 0xd93030, 0, 2.2, 0.036, 0, 0, 0.785).box(0.34, 0.2, 0.02, 0xf4f4ee, 0, 1.82, 0.035) },
  ball: { shape: BALL, h: [0.17, 0.17, 0.17], mass: 0.5, mat: 'rubber', hold: 'box', bounce: 0.68, max: 12, solid: false, floats: true, make: (b) => b.add(beachball(), (t) => [0xff4f5e, 0xfffdf4, 0x2fa8e0, 0xfffdf4, 0xffc928, 0xfffdf4][Math.floor((t % 24) / 4)], 0, 0.17, 0) },
  // street furniture once it has come loose; the models are the ones that were standing there
  bench: { h: [0.95, 0.49, 0.3], mass: 42, mat: 'wood', root: 260, ns: 450, max: 14, from: 'bench', at: [0, 0.49, -0.04], bits: 7 },
  bin: { shape: CYL, h: [0.27, 0.46, 0.27], mass: 13, mat: 'sheet', hold: 'drag', max: 16, from: 'bin', at: [0, 0.46, 0], spill: true },
  newsbox: { h: [0.25, 0.54, 0.21], mass: 30, mat: 'sheet', root: 150, hold: 'drag', max: 12, from: 'newsbox', at: [0, 0.54, 0] },
  lounger: { h: [0.36, 0.24, 1], mass: 8, mat: 'wood', ns: 51, max: 16, from: 'lounger', at: [0, 0.24, 0], bits: 5 },
  parasol: { h: [0.1, 1.24, 0.1], mass: 5, mat: 'cloth', max: 14, from: 'parasol', at: [0, 1.24, 0], pts: shade(1.24, 0.8, 1.25) },
  phone: { h: [0.52, 1.27, 0.42], mass: 130, mat: 'metal', root: 1600, struct: true, max: 6, from: 'phone', at: [0, 1.27, -0.05] },
  busstop: { h: [1.95, 1.33, 0.8], mass: 320, mat: 'metal', root: 3200, struct: true, max: 5, from: 'busstop', at: [0, 1.33, 0.05] },
  kiosk: { h: [1.2, 1.24, 0.75], mass: 220, mat: 'wood', root: 1800, ns: 2000, struct: true, max: 4, from: 'kiosk', at: [0, 1.24, -0.05], bits: 18, loot: ['fruit', 'carton', 'bottle', 'bottle', 'can'] },
  cafe: { h: [1.05, 0.47, 0.42], mass: 14, mat: 'wood', from: 'cafe', at: [0, 0.47, 0], max: 0, parts: [['table', 0, 0, 0], ['chair', 0.86, 0, -Math.PI / 2], ['chair', -0.86, 0, Math.PI / 2], ['shade', 0, 0, 0]] },
  table: { shape: CYL, h: [0.45, 0.41, 0.45], mass: 9, mat: 'wood', ns: 55, hold: 'drag', max: 18, bits: 5, make: (b) => b.cyl(0.46, 0.46, 0.04, 0xf7f5ef, 0, 0.8, 0, 14).cyl(0.045, 0.045, 0.78, 0xe8e2d2, 0, 0.4, 0, 6).cyl(0.26, 0.28, 0.05, DARK, 0, 0.03, 0, 10) },
  chair: { h: [0.23, 0.49, 0.23], mass: 4, mat: 'wood', ns: 26, hold: 'box', max: 34, bits: 4, make: (b) => { b.box(0.46, 0.04, 0.46, 0xf7f5ef, 0, 0.48, 0).box(0.44, 0.42, 0.04, 0xf7f5ef, 0, 0.78, -0.22); for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) b.box(0.035, 0.48, 0.035, 0xcfcabb, x, 0.24, z) } },
  shade: { h: [0.06, 1.1, 0.06], mass: 5, mat: 'cloth', max: 14, at: [0, 1.65, 0], pts: shade(1.1, 0.7, 1.3), make: (b) => { b.cyl(0.04, 0.04, 2.3, 0xe8e2d2, 0, 1.7, 0, 6); canopy(b, 1.35, 2.35, 0.42) } },
  // sheets of glass set in the furniture
  pane: { h: [1, 1, 0.02], mass: 14, mat: 'glass', root: 30, ns: 30, max: 60, glass: true, solid: true, make: null },
}
// carts of street vendors: vendors/models.js. New kinds go at the end, the number travels over the network
Object.assign(KINDS, CARTS)
// wall: put with its back to the wall behind it (props.js)
KINDS.dumpster = { h: [1, 0.66, 0.57], mass: 260, mat: 'sheet', floats: false, wall: true, max: 14, make: (b) => {
  b.box(1.9, 0.95, 1.08, 0x2c6b3f, 0, 0.62, 0).box(2, 0.08, 1.14, 0x25292d, 0, 1.2, 0, 0.16).box(0.5, 0.3, 0.01, 0xf2f2ea, -0.45, 0.72, 0.545)
  for (const x of [-0.8, 0.8]) for (const z of [-0.42, 0.42]) b.cyl(0.08, 0.08, 0.05, DARK, x, 0.08, z, 8, 0, 0, Math.PI / 2)
} }
// what stands loose in the baked city (props/fixtures.js): size, weight and strength come with each piece, the model is the
// piece itself
Object.assign(KINDS, {
  fix_lamp: { shape: CYL, h: [0.1, 3, 0.1], mass: 130, mat: 'metal', root: 5200, city: true }, fix_signal: { shape: CYL, h: [0.12, 3, 0.12], mass: 170, mat: 'metal', root: 6500, city: true },
  fix_sign: { shape: CYL, h: [0.06, 1.2, 0.06], mass: 16, mat: 'metal', root: 320, city: true }, fix_pole: { shape: CYL, h: [0.12, 4, 0.12], mass: 260, mat: 'wood', root: 11000, city: true },
  fix_stub: { h: [0.12, 0.5, 0.12], mass: 45, mat: 'metal', root: 900, city: true }, fix_fence: { h: [1.2, 0.7, 0.05], mass: 34, mat: 'metal', root: 620, city: true }, fix_rail: { h: [1.2, 0.35, 0.05], mass: 24, mat: 'metal', root: 420, city: true },
  fix_tree: { shape: CYL, h: [0.12, 2.5, 0.12], mass: 70, mat: 'wood', root: 2300, city: true }, // props/trees.js
})
export const NAMES = Object.keys(KINDS)
NAMES.forEach((k, i) => {
  const K = KINDS[k]
  K.id = k; K.n = i; K.shape ??= BOX
  // what is lighter than water for its size swims
  K.floats ??= K.mat !== 'metal' && K.mat !== 'glass' && K.mass / (8 * K.h[0] * K.h[1] * K.h[2] * (K.shape === CYL ? 0.785 : 1)) < 900
})

// the model with the centre of its body at the origin
export function geometryOf(k) {
  const K = KINDS[k]
  // carts are built behind the loading screen (vendors.warm)
  if (K.ready) { const r = K.ready; K.ready = null; return r }
  const at = K.at || [0, K.h[1], 0]
  let g
  if (K.from) g = TYPES[K.from].make()
  else if (!(g = packed(k))) { const b = new Build(); K.make(b); g = b.done() }
  else if (K.more) { const b = new Build(); K.more(b); g = mergeGeometries([g, plain(b.done())]) }
  plain(g)
  g.translate(-at[0], -at[1], -at[2])
  g.computeBoundingSphere()
  return g
}

function crate(b, s, c, d) {
  const h = s / 2, t = 0.03
  b.box(s - t * 2, s - t * 2, s - t * 2, d, 0, h, 0)
  for (let i = 0; i < 3; i++) for (const q of [1, -1]) { const y = 0.12 + i * (s - 0.24) / 2, w = (s - 0.04) / 3 - 0.012; b.box(s - 0.1, w, t, i % 2 ? c : 0xb5854a, 0, y, q * (h - t * 0.9)).box(t, w, s - 0.1, i % 2 ? c : 0xb5854a, q * (h - t * 0.9), y, 0).box(w, t, s - 0.1, i % 2 ? c : 0xb5854a, -h + y, h + q * (h - t * 0.9), 0) }
  for (const x of [1, -1]) for (const z of [1, -1]) b.box(0.08, s, 0.08, d, x * (h - 0.04), h, z * (h - 0.04))
  for (const y of [0.04, s - 0.04]) for (const q of [1, -1]) b.box(s, 0.075, 0.03, d, 0, y, q * (h - 0.013)).box(0.03, 0.075, s, d, q * (h - 0.013), y, 0)
}
function carton(b, w, h, d) {
  b.box(w, h, d, CARD, 0, h / 2, 0).box(0.05, 0.006, d + 0.004, 0xe2cf9e, 0, h, 0).box(0.05, h * 0.3, 0.005, 0xe2cf9e, 0, h * 0.85, d / 2).box(0.05, h * 0.3, 0.005, 0xe2cf9e, 0, h * 0.85, -d / 2)
  b.box(w * 0.3, h * 0.28, 0.005, WHITE, w * 0.24, h * 0.35, d / 2).box(w + 0.002, 0.008, d + 0.002, CARD2, 0, h * 0.985, 0)
}
function drum(b, c, d) {
  b.cyl(0.28, 0.28, 0.84, c, 0, 0.44, 0, 14)
  for (const y of [0.03, 0.31, 0.59, 0.86]) b.cyl(0.292, 0.292, 0.035, d, 0, y, 0, 14)
  b.cyl(0.255, 0.255, 0.01, d, 0, 0.866, 0, 12).cyl(0.035, 0.035, 0.03, STEEL, 0.15, 0.876, 0, 7)
}
function trolley(b) {
  const y0 = 0.42, y1 = 0.86
  for (const x of [-0.24, 0.24]) {
    for (let i = 0; i < 5; i++) b.box(0.014, 0.014, 0.78, STEEL, x, y0 + i * 0.105, 0.02)
    for (let i = 0; i < 7; i++) b.box(0.012, y1 - y0, 0.012, STEEL, x, (y0 + y1) / 2, -0.35 + i * 0.124)
    b.box(0.03, 0.03, 0.72, 0x6c757c, x * 0.85, 0.16, 0).box(0.03, 0.34, 0.03, 0x6c757c, x * 0.9, 0.29, -0.32, 0.2)
    for (const z of [-0.32, 0.32]) b.cyl(0.055, 0.055, 0.03, DARK, x * 0.85, 0.055, z, 8, 0, 0, Math.PI / 2).box(0.03, 0.08, 0.03, 0x6c757c, x * 0.85, 0.12, z)
  }
  for (const z of [-0.37, 0.41]) { for (let i = 0; i < 5; i++) b.box(0.48, 0.014, 0.014, STEEL, 0, y0 + i * 0.105, z); for (let i = 0; i < 5; i++) b.box(0.012, y1 - y0, 0.012, STEEL, -0.18 + i * 0.09, (y0 + y1) / 2, z) }
  for (let i = 0; i < 7; i++) b.box(0.48, 0.012, 0.012, STEEL, 0, y0, -0.35 + i * 0.124)
  b.cyl(0.022, 0.022, 0.52, 0xe2442f, 0, 0.96, -0.42, 7, 0, 0, Math.PI / 2)
  for (const x of [-0.24, 0.24]) b.box(0.02, 0.14, 0.02, 0x6c757c, x, 0.91, -0.4, 0.4)
}
function beachball() { const b = new Build(); b.ball(0.17, WHITE, 0, 0, 0, 1, 1, 1, 12); const g = b.done(); g.deleteAttribute('color'); return g }
function canopy(b, r, y, h) {
  for (let i = 0; i < 8; i++) {
    const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2, p = [Math.sin(a0) * r, y, Math.cos(a0) * r], q = [Math.sin(a1) * r, y, Math.cos(a1) * r]
    b.tri([0, y + h, 0], p, q, i % 2 ? 0xfffdf4 : WHITE).tri(p, [p[0], y - 0.14, p[2]], [q[0], y - 0.14, q[2]], i % 2 ? 0xfff6dc : 0xf0f0f0).tri(p, [q[0], y - 0.14, q[2]], q, i % 2 ? 0xfff6dc : 0xf0f0f0)
  }
}
// contact points of a parasol: the foot of the pole and the rim of the canopy
function shade(h, rim, r) {
  const p = [0.03, -h, 0.03, -0.03, -h, 0.03, 0.03, -h, -0.03, -0.03, -h, -0.03, 0, h, 0]
  for (let i = 0; i < 8; i++) p.push(Math.sin(i * 0.7854) * r, rim, Math.cos(i * 0.7854) * r)
  return p
}
