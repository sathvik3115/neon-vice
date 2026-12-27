// Street furniture in metres, origin on the ground, front along +Z. Vertex colours; white parts take the item's tint.
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Build } from './build.js'
import { packed, plain } from '../props/pack.js'

const WOOD = 0x9a6a3e, IRON = 0x2f4a48, STEEL = 0x9aa3ab, DARK = 0x23262d, CREAM = 0xf2e8d2, WHITE = 0xffffff

// box: [w, h, d, x, y (centre), z] pieces that stop bodies and bullets
// pane: [w, h, d, x, y (centre), z] sheets of glass, looked after by the props system
// slot: [use, x, z, yaw offset, sit, height the user is raised by]
export const TYPES = {
  bench: {
    max: 90, range: 1,
    make: () => {
      const b = new Build()
      for (let i = 0; i < 4; i++) b.box(1.9, 0.045, 0.1, WOOD, 0, 0.48, -0.17 + i * 0.125)
      for (let i = 0; i < 3; i++) b.box(1.9, 0.09, 0.04, WOOD, 0, 0.64 + i * 0.14, -0.27 - i * 0.03, -0.2)
      for (const x of [-0.8, 0.8]) b.box(0.07, 0.46, 0.07, IRON, x, 0.23, 0.2).box(0.07, 1, 0.07, IRON, x, 0.5, -0.29, -0.12).box(0.07, 0.06, 0.5, IRON, x, 0.43, -0.02).box(0.06, 0.05, 0.48, IRON, x, 0.7, -0.02).box(0.05, 0.24, 0.05, IRON, x, 0.57, 0.2)
      return b.done()
    },
    boxes: [[1.9, 0.5, 0.5, 0, 0.25, 0], [1.9, 0.55, 0.12, 0, 0.75, -0.3]],
    slots: [['sit', -0.55, 0.02, 0, 'bench'], ['sit', 0.05, 0.02, 0, 'bench'], ['sit', 0.6, 0.02, 0, 'bench']],
  },
  busstop: {
    max: 26, range: 1.3,
    make: () => {
      const b = new Build()
      for (const x of [-1.75, 1.75]) for (const z of [-0.62, 0.5]) b.box(0.08, 2.55, 0.08, STEEL, x, 1.27, z)
      b.box(3.9, 0.12, 1.7, 0xf2f2ee, 0, 2.6, 0).box(3.9, 0.2, 0.05, 0x18b7ae, 0, 2.58, 0.86).box(3.9, 0.05, 0.06, 0xff4f9a, 0, 2.44, 0.86)
      b.box(3.5, 0.05, 0.06, STEEL, 0, 0.17, -0.62).box(3.5, 0.05, 0.06, STEEL, 0, 1.1, -0.62).box(3.5, 0.05, 0.06, STEEL, 0, 2.1, -0.62)
      b.box(1.05, 1.5, 0.05, 0x23262d, 1.1, 1.45, -0.6).box(0.95, 1.38, 0.06, (t) => (t < 4 ? 0xff7a59 : t < 8 ? 0xffd166 : 0x2ec4b6), 1.1, 1.45, -0.585)
      b.box(2.1, 0.06, 0.4, WOOD, -0.65, 0.5, -0.32).box(0.07, 0.48, 0.3, IRON, -1.5, 0.24, -0.32).box(0.07, 0.48, 0.3, IRON, 0.2, 0.24, -0.32)
      b.cyl(0.035, 0.035, 2.9, STEEL, 2.35, 1.45, 0.6, 6).box(0.5, 0.5, 0.04, 0x1f5fd0, 2.35, 2.65, 0.6).box(0.3, 0.16, 0.05, WHITE, 2.35, 2.67, 0.6).box(0.42, 0.6, 0.03, 0xf4f4ee, 2.35, 1.6, 0.6)
      return b.done()
    },
    panes: [[3.4, 0.86, 0.03, 0, 0.635, -0.62], [2.24, 0.94, 0.03, -0.58, 1.6, -0.62], [0.03, 1.8, 1, -1.75, 1.25, -0.06]],
    boxes: [[1.1, 1.5, 0.1, 1.1, 1.45, -0.62], [2.1, 0.5, 0.4, -0.65, 0.25, -0.32], [3.9, 0.14, 1.7, 0, 2.6, 0], [0.1, 2.5, 0.1, -1.75, 1.25, 0.5], [0.1, 2.5, 0.1, 1.75, 1.25, 0.5], [0.09, 2.9, 0.09, 2.35, 1.45, 0.6]],
    slots: [['bus', -1.2, -0.28, 0, 'bench'], ['bus', -0.4, -0.28, 0, 'bench'], ['bus', 0.75, 0.15, 0.2], ['bus', 1.35, 0.35, -0.5], ['bus', -2.4, 0.4, 0.3]],
  },
  bin: {
    max: 80, range: 0.8,
    make: () => new Build().cyl(0.27, 0.23, 0.82, 0x2f6e63, 0, 0.45, 0, 10).cyl(0.3, 0.3, 0.07, 0x3f8a7c, 0, 0.88, 0, 10).cyl(0.2, 0.2, 0.04, DARK, 0, 0.91, 0, 8).box(0.34, 0.16, 0.02, 0xf2c14e, 0, 0.6, 0.255).done(),
    boxes: [[0.46, 0.92, 0.46, 0, 0.46, 0]],
    slots: [],
  },
  phone: {
    max: 32, range: 1,
    make: () => {
      const b = new Build()
      b.box(0.95, 0.06, 0.8, 0x8c9299, 0, 0.03, -0.05).box(0.95, 2.25, 0.06, 0xc6d1d7, 0, 1.13, -0.42)
      for (const x of [-0.45, 0.45]) b.box(0.08, 0.85, 0.7, 0xdfe6ea, x, 0.45, -0.1).box(0.08, 1.4, 0.07, 0xdfe6ea, x, 1.55, 0.215).box(0.08, 1.4, 0.07, 0xdfe6ea, x, 1.55, -0.4).box(0.08, 0.08, 0.7, 0xdfe6ea, x, 2.2, -0.1)
      b.box(1.05, 0.32, 0.9, 0x1b66c9, 0, 2.38, -0.05).box(0.7, 0.14, 0.02, WHITE, 0, 2.38, 0.41)
      b.box(0.4, 0.62, 0.16, 0x33383f, 0, 1.45, -0.32).box(0.24, 0.2, 0.02, STEEL, 0.05, 1.42, -0.23).box(0.07, 0.3, 0.09, 0x111216, -0.13, 1.5, -0.21).box(0.6, 0.04, 0.3, STEEL, 0, 1.05, -0.28)
      return b.done()
    },
    panes: [[0.03, 1.28, 0.56, -0.45, 1.52, -0.09], [0.03, 1.28, 0.56, 0.45, 1.52, -0.09]],
    boxes: [[0.1, 0.9, 0.7, -0.45, 0.45, -0.1], [0.1, 0.9, 0.7, 0.45, 0.45, -0.1], [0.95, 2.3, 0.3, 0, 1.15, -0.33], [1.05, 0.3, 0.9, 0, 2.38, -0.05]],
    slots: [['phonebox', 0, 0.22, Math.PI]],
  },
  newsbox: {
    max: 48, range: 0.8,
    make: () => new Build().box(0.5, 0.72, 0.42, WHITE, 0, 0.72, 0).box(0.42, 0.34, 0.02, 0xd9e4ea, 0, 0.84, 0.215).box(0.34, 0.24, 0.025, 0xfaf7ee, 0, 0.83, 0.217).box(0.3, 0.05, 0.03, DARK, 0, 0.92, 0.218).box(0.12, 0.4, 0.3, DARK, 0, 0.2, 0).box(0.46, 0.05, 0.38, DARK, 0, 0.03, 0).done(),
    panes: [[0.37, 0.375, 0.012, 0, 0.657, 0.209]],
    boxes: [[0.5, 1.08, 0.42, 0, 0.54, 0]],
    slots: [['newsbox', 0, 0.75, Math.PI]],
  },
  kiosk: {
    max: 22, range: 1.2,
    make: () => {
      const b = new Build()
      b.box(2.3, 1, 1.2, WHITE, 0, 0.5, -0.1).box(2.3, 0.06, 1.35, CREAM, 0, 1.03, -0.04).box(2.3, 1.3, 0.08, CREAM, 0, 1.7, -0.66)
      for (const x of [-1.1, 1.1]) b.box(0.08, 1.4, 1.1, CREAM, x, 1.7, -0.12)
      b.box(2.5, 0.1, 1.5, WHITE, 0, 2.44, -0.05)
      for (let i = 0; i < 8; i++) b.box(0.31, 0.03, 0.75, i % 2 ? WHITE : 0xfdfdf8, -1.09 + i * 0.31, 2.22, 0.95, 0.42)
      const mags = [0xff5e7e, 0xffd23f, 0x3bceac, 0x2a6fdb, 0xf4f4ee, 0xff8c42, 0x9b5de5]
      for (let i = 0; i < 14; i++) b.box(0.24, 0.32, 0.02, mags[i * 3 % 7], -0.95 + (i % 7) * 0.31, 0.75 - Math.floor(i / 7) * 0.38, 0.52, -0.12)
      for (let i = 0; i < 6; i++) b.box(0.26, 0.05, 0.34, mags[(i * 2 + 1) % 7], -0.9 + i * 0.35, 1.08, 0.3)
      return b.done()
    },
    panes: [[0.94, 0.52, 0.025, 0.64, 1.33, 0.46]],
    boxes: [[2.3, 1.05, 1.25, 0, 0.52, -0.08], [2.3, 1.4, 0.1, 0, 1.75, -0.66], [2.5, 0.12, 1.5, 0, 2.44, -0.05], [0.08, 1.4, 1.1, -1.1, 1.75, -0.12], [0.08, 1.4, 1.1, 1.1, 1.75, -0.12]],
    slots: [['vendor', 0, -0.28, 0], ['shop', -0.55, 1.05, Math.PI], ['shop', 0.45, 1.1, Math.PI], ['read', 1.75, 0.6, 0.5]],
  },
  cafe: {
    max: 40, range: 1,
    make: () => {
      const b = new Build()
      b.cyl(0.46, 0.46, 0.04, 0xf7f5ef, 0, 0.8, 0, 14).cyl(0.04, 0.04, 2.3, 0xe8e2d2, 0, 1.2, 0, 6).cyl(0.26, 0.28, 0.05, DARK, 0, 0.03, 0, 10)
      canopy(b, 1.35, 2.35, 0.42)
      b.cyl(0.05, 0.04, 0.12, 0xff9f43, 0.22, 0.88, 0.1, 6).cyl(0.045, 0.035, 0.1, 0xf6f6f6, -0.2, 0.87, -0.12, 6)
      for (const s of [1, -1]) chair(b, s * 0.86, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2)
      return b.done()
    },
    boxes: [[0.75, 0.82, 0.75, 0, 0.41, 0], [0.45, 0.95, 0.45, 0.92, 0.47, 0], [0.45, 0.95, 0.45, -0.92, 0.47, 0]],
    slots: [['cafe', 0.84, 0, -Math.PI / 2, 'chair'], ['cafe', -0.84, 0, Math.PI / 2, 'chair']],
  },
  busk: {
    max: 10, range: 1,
    make: () => {
      const b = new Build()
      b.box(0.72, 0.36, 0.2, 0x2a2d35, 1.05, 0.2, 0.05, 0, -0.35).cyl(0.13, 0.13, 0.03, 0x8d96a0, 0.84, 0.2, 0.2, 10, Math.PI / 2, 0, 0.35).cyl(0.13, 0.13, 0.03, 0x8d96a0, 1.28, 0.2, 0.05, 10, Math.PI / 2, 0, 0.35).box(0.26, 0.12, 0.02, 0xff4f9a, 1.08, 0.3, 0.16, 0, -0.35).box(0.6, 0.03, 0.03, STEEL, 1.05, 0.46, 0.05, 0, -0.35)
      b.box(2.1, 0.02, 1.7, 0xb98d5b, 0, 0.012, 0).box(0.04, 0.022, 1.7, 0x8d683f, 0, 0.013, 0)
      b.cyl(0.17, 0.12, 0.1, 0x43353f, -0.75, 0.06, 1.25, 9).cyl(0.13, 0.13, 0.02, 0xe6c34a, -0.75, 0.1, 1.25, 8)
      return b.done()
    },
    boxes: [[0.7, 0.4, 0.22, 1.05, 0.2, 0.05]],
    slots: [['busk', 0, 0, 0]],
  },
  lounger: {
    max: 90, range: 0.9,
    make: () => {
      const b = new Build()
      b.box(0.68, 0.05, 1.45, WHITE, 0, 0.33, 0.28).box(0.68, 0.05, 0.62, WHITE, 0, 0.42, -0.72, 0.3)
      for (const x of [-0.36, 0.36]) b.box(0.05, 0.05, 2, 0xf7f7f2, x, 0.32, 0.02)
      for (const x of [-0.3, 0.3]) for (const z of [-0.6, 0.85]) b.box(0.05, 0.32, 0.05, 0xf7f7f2, x, 0.16, z)
      return b.done()
    },
    boxes: [[0.7, 0.36, 2, 0, 0.18, 0]],
    slots: [['sun', 0, 0.98, 0, 'lie', 0.36]],
  },
  towel: {
    max: 90, range: 0.8, flat: true,
    make: () => new Build().box(0.95, 0.016, 2.05, WHITE, 0, 0.02, 0).box(0.95, 0.018, 0.16, 0xfdf6e0, 0, 0.021, 0.8).box(0.95, 0.018, 0.16, 0xfdf6e0, 0, 0.021, -0.8).box(0.95, 0.018, 0.07, 0xfdf6e0, 0, 0.021, 0.55).box(0.95, 0.018, 0.07, 0xfdf6e0, 0, 0.021, -0.55).done(),
    boxes: [],
    slots: [['sun', 0, 1, 0, 'lie', 0.03], ['sand', 0, 0.1, 0, 'ground', 0.03]],
  },
  parasol: {
    max: 70, range: 1,
    make: () => { const b = new Build().cyl(0.03, 0.03, 2.3, 0xf4efe2, 0, 1.15, 0, 6); canopy(b, 1.3, 2.05, 0.5); return b.done() },
    boxes: [[0.08, 2.2, 0.08, 0, 1.1, 0]],
    slots: [['sand', 0.5, 0.2, 0, 'ground', 0]],
  },
  // the lifeguard's high chair, seaward of the huts that are part of the map
  guard: {
    max: 4, range: 1.6,
    make: () => {
      const b = new Build().box(0.9, 0.06, 0.6, 0xf4f2ea, 0, 1.3, 0.05).box(0.9, 0.7, 0.05, 0xf4f2ea, 0, 1.85, -0.3, -0.12)
      for (const x of [-0.42, 0.42]) for (const z of [-0.45, 0.45]) b.box(0.07, 1.35, 0.07, 0xf4f2ea, x, 0.65, z)
      for (let i = 0; i < 3; i++) b.box(0.9, 0.07, 0.04, 0xf4f2ea, 0, 0.3 + i * 0.32, 0.47)
      return b.done()
    },
    boxes: [[1, 1.3, 1.1, 0, 0.65, 0], [1, 1.1, 0.14, 0, 1.85, -0.36]],
    slots: [],
  },
  // new with the prop packs; they stand fast. Placed by more() in place.js
  postbox: {
    max: 14, range: 0.9,
    make: () => { const b = new Build().box(0.6, 0.75, 0.6, 0x243a78, 0, 0.62, 0).cyl(0.3, 0.3, 0.6, 0x243a78, 0, 0.98, 0, 12, 0, 0, Math.PI / 2); for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) b.box(0.05, 0.26, 0.05, 0x243a78, x, 0.13, z); return b.done() },
    boxes: [[0.6, 1.2, 0.6, 0, 0.6, 0]],
    slots: [],
  },
  planter: {
    max: 26, range: 1.1,
    make: () => new Build().box(1.05, 0.72, 1.05, 0xa9a8a2, 0, 0.36, 0).box(0.9, 0.02, 0.9, 0x6b5140, 0, 0.72, 0).done(),
    more: (b) => blades(b, 0.6, 17, 0.95),
    boxes: [[1.05, 0.72, 1.05, 0, 0.36, 0]],
    slots: [],
  },
  bowl: {
    max: 26, range: 1.2,
    make: () => new Build().cyl(0.62, 0.42, 0.5, 0xb0aea6, 0, 0.36, 0, 14).cyl(0.4, 0.42, 0.12, 0xb0aea6, 0, 0.06, 0, 14).done(),
    more: (b) => { blades(b, 0.5, 11, 0.5); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.13 + (i % 4) * 0.1; b.ball(0.06, [0xff5c93, 0xffd23f, 0xfff4ee][i % 3], Math.sin(a) * r, 0.74 + (i % 3) * 0.06, Math.cos(a) * r, 1, 0.7, 1, 5) } },
    boxes: [[1, 0.62, 1, 0, 0.31, 0]],
    slots: [],
  },
  bollard: {
    max: 60, range: 0.6,
    make: () => new Build().cyl(0.12, 0.12, 0.95, 0xb9b8b2, 0, 0.475, 0, 10).done(),
    boxes: [[0.22, 0.95, 0.22, 0, 0.47, 0]],
    slots: [],
  },
}
// what is not in the pack's bus stop: the pole with the sign, and the frame that adverts.js hangs its posters in
TYPES.busstop.more = (b) => b.box(1.05, 1.5, 0.05, 0x23262d, 1.1, 1.45, -0.6).box(0.95, 1.38, 0.06, (t) => (t < 4 ? 0xff7a59 : t < 8 ? 0xffd166 : 0x2ec4b6), 1.1, 1.45, -0.585)
  .cyl(0.035, 0.035, 2.9, STEEL, 2.35, 1.45, 0.6, 6).box(0.5, 0.5, 0.04, 0x1f5fd0, 2.35, 2.65, 0.6).box(0.3, 0.16, 0.05, WHITE, 2.35, 2.67, 0.6).box(0.42, 0.6, 0.03, 0xf4f4ee, 2.35, 1.6, 0.6)
TYPES.busstop.boxes.push([0.1, 1.9, 1.2, -1.76, 1.25, 0])

// the pack's model where there is one, else the one made here
for (const id in TYPES) {
  const T = TYPES[id], own = T.make
  T.make = () => {
    const g = plain(packed(id) || own())
    if (!T.more || (!packed(id) && id === 'busstop')) return g
    const b = new Build(); T.more(b)
    const all = mergeGeometries([g, plain(b.done())]); all.computeBoundingSphere()
    return all
  }
}

// stiff leaves that rise and lean out of a pot whose rim is at y
function blades(b, y, n, h) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, c = Math.cos(a), s = Math.sin(a), out = 0.12 + (i % 5) * 0.09, w = 0.055, t = h * (0.75 + (i * 7 % 5) * 0.09), k = [0x3f7a35, 0x4f8f3c, 0x5f9c46][i % 3], P = (r, u, q) => [s * r + c * q, y + u, c * r - s * q]
    const p0 = P(0.05, 0, -w), p1 = P(0.05, 0, w), p2 = P(0.05 + out * 0.45, t * 0.62, -w), p3 = P(0.05 + out * 0.45, t * 0.62, w), tip = P(0.05 + out * 1.5, t, 0)
    b.tri(p0, p1, p3, k).tri(p0, p3, p2, k).tri(p2, p3, tip, 0x6fab50)
  }
}

function canopy(b, r, y, h) {
  const seg = 8
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, c = i % 2 ? 0xfffdf4 : WHITE
    b.tri([0, y + h, 0], [Math.sin(a0) * r, y, Math.cos(a0) * r], [Math.sin(a1) * r, y, Math.cos(a1) * r], c)
    b.tri([Math.sin(a0) * r, y, Math.cos(a0) * r], [Math.sin(a0) * r, y - 0.14, Math.cos(a0) * r], [Math.sin(a1) * r, y - 0.14, Math.cos(a1) * r], i % 2 ? 0xfff6dc : 0xf0f0f0)
    b.tri([Math.sin(a0) * r, y, Math.cos(a0) * r], [Math.sin(a1) * r, y - 0.14, Math.cos(a1) * r], [Math.sin(a1) * r, y, Math.cos(a1) * r], i % 2 ? 0xfff6dc : 0xf0f0f0)
  }
}

function chair(b, x, z, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]
  const [bx, bz] = at(0, -0.22)
  b.box(0.46, 0.04, 0.46, 0xf7f5ef, x, 0.48, z, 0, yaw).box(0.44, 0.42, 0.04, 0xf7f5ef, bx, 0.78, bz, 0, yaw)
  for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) { const [px, pz] = at(lx, lz); b.box(0.035, 0.48, 0.035, 0xcfcabb, px, 0.24, pz) }
}
