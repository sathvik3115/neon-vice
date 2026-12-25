import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, tube, plate, finish, weaponMaterial } from './WeaponModels.js'

// Prop space matches weapon space: origin in the grip, +Z along the fingers, +Y towards the thumb.
// The box, newspaper, broom and camera have their origin at their own centre (broom: top of the handle).
export const PROP_TYPES = ['handset', 'camera', 'cup', 'newspaper', 'broom', 'cigarette', 'burger', 'box', 'bag']

const DARK = [0x23262f, 0.5], GREY = [0x8b93a1, 0.45], CREAM = [0xf6efdd, 0.85], INK = [0x4a4a52, 0.9]
const cyl = (r0, r1, h, y, col, seg = 10) => finish(new THREE.CylinderGeometry(r1, r0, h, seg, 1), col, (q) => q.translate(0, y, 0))

const BUILD = {
  handset: () => [
    box(0.034, 0.17, 0.05, 0, 0.01, 0, [0xe9e2d0, 0.5]),
    box(0.036, 0.03, 0.044, 0, 0.066, 0, DARK),
    box(0.038, 0.06, 0.036, 0, -0.02, 0, [0x3c414d, 0.5]),
    finish(new THREE.CylinderGeometry(0.004, 0.006, 0.09, 5), DARK, (q) => q.translate(0, 0.14, -0.016)),
  ],
  camera: () => [
    box(0.135, 0.078, 0.046, 0, 0, 0, DARK),
    box(0.137, 0.022, 0.048, 0, 0.03, 0, GREY),
    box(0.045, 0.026, 0.036, 0, 0.05, 0, DARK),
    tube(0.032, 0.035, 0.02, 0.075, -0.004, DARK, 10),
    tube(0.027, 0.027, 0.07, 0.078, -0.004, [0x3b6fb0, 0.08], 10),
    box(0.02, 0.012, 0.02, -0.045, 0.045, 0, [0xd43a3a, 0.4]),
  ],
  cup: () => [
    cyl(0.027, 0.037, 0.1, 0.005, [0xfff6ea, 0.7]), cyl(0.0325, 0.0365, 0.032, 0.012, [0xff5f8f, 0.6]),
    cyl(0.039, 0.039, 0.01, 0.058, [0xffffff, 0.5]), finish(new THREE.CylinderGeometry(0.0035, 0.0035, 0.08, 5), [0x18b8b4, 0.5], (q) => { q.rotateX(0.2); q.translate(0.01, 0.095, 0) }),
  ],
  newspaper: () => {
    const out = []
    for (const s of [-1, 1]) {
      const page = (w, h, x, y, z, col) => out.push(box(w, h, 0.003, 0, 0, 0, col, null))
      page(0.27, 0.36, 0, 0, 0, CREAM)
      const g = out[out.length - 1]
      g.translate(s * 0.135, 0, 0)
      g.rotateY(-s * 0.28)
      const rows = [[0.2, 0.035, 0.13], [0.2, 0.012, 0.09], [0.2, 0.012, 0.065], [0.09, 0.11, -0.02], [0.2, 0.012, -0.1], [0.2, 0.012, -0.13]]
      for (const [w, h, y] of rows) {
        const q = box(w, h, 0.005, 0, 0, 0, INK, null)
        q.translate(s * 0.135 + (w < 0.1 ? 0.05 : 0), y, 0.0)
        q.rotateY(-s * 0.28)
        out.push(q)
      }
    }
    return out
  },
  broom: () => [
    cyl(0.012, 0.012, 1.2, -0.6, [0xd9a05b, 0.6], 6), box(0.09, 0.05, 0.05, 0, -1.2, 0, [0xc23a3a, 0.6]),
    plate([[-0.03, -1.22], [0.03, -1.22], [0.05, -1.36], [-0.05, -1.36]], 0.26, [0xe8c878, 0.95], 0),
  ],
  cigarette: () => [
    tube(0.0042, 0.0042, -0.02, 0.045, 0, [0xffffff, 0.8], 5), tube(0.0044, 0.0044, -0.038, -0.02, 0, [0xd98a3a, 0.8], 5), tube(0.0044, 0.003, 0.045, 0.052, 0, [0xff5a2a, 0.5], 5),
  ],
  burger: () => [
    finish(new THREE.SphereGeometry(0.046, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), [0xd99343, 0.7], (q) => { q.scale(1, 0.75, 1); q.translate(0, 0.01, 0) }),
    cyl(0.049, 0.049, 0.008, 0.008, [0x63b544, 0.8], 9), cyl(0.046, 0.046, 0.014, -0.003, [0x6b3a20, 0.8], 9), cyl(0.04, 0.046, 0.018, -0.019, [0xd99343, 0.7], 9),
  ],
  box: () => [
    box(0.4, 0.28, 0.3, 0, 0, 0, [0xc0894f, 0.9]), box(0.404, 0.284, 0.05, 0, 0, 0, [0xe9d6ae, 0.7]), box(0.12, 0.06, 0.304, 0.1, 0.05, 0, [0xf6f1e4, 0.8]),
  ],
}
// Duffel bag hangs along the thumb axis below the fist
BUILD.bag = () => {
  const body = finish(new THREE.CylinderGeometry(0.12, 0.12, 0.48, 9, 1), [0x1f5f8a, 0.8], (q) => { q.scale(0.85, 1, 1); q.translate(0, 0, 0.27) })
  const out = [body]
  for (const s of [-1, 1]) {
    out.push(finish(new THREE.CylinderGeometry(0.122, 0.122, 0.03, 9, 1), [0xffc93c, 0.7], (q) => { q.scale(0.86, 1, 1); q.translate(0, s * 0.13, 0.27) }))
    out.push(box(0.016, 0.02, 0.18, 0, s * 0.085, 0.08, [0xffc93c, 0.7], [s * 0.5, 0, 0]))
  }
  out.push(box(0.02, 0.11, 0.02, 0, 0, 0, [0xffc93c, 0.7]))
  return out
}

const cache = new Map()
export function createPropModel(type) {
  if (!BUILD[type]) throw new Error(`Unknown prop: ${type}`)
  let g = cache.get(type)
  if (!g) { g = mergeGeometries(BUILD[type]()); g.computeBoundingSphere(); cache.set(type, g) }
  const m = new THREE.Mesh(g, weaponMaterial())
  m.name = `prop-${type}`
  m.castShadow = true
  return m
}
