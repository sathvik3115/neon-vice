// Shapes of everything that hangs, all in one material: rope and chain by the piece, hooks, a girder, trade signs, a
// bollard and the crane on the back of the tow truck. White parts take the colour of the piece.
import * as THREE from 'three'
import { Build } from '../streetlife/build.js'

const CREAM = 0xf6ead0, IRON = 0x33363c, RED = 0xb5392c, YEL = 0xf0a92a, DARK = 0x2a2c31, STEEL = 0x8d949c

// one metre long from the origin along +Y; stretched to the length of the piece
const cable = () => new Build().add(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0), 0xffffff).done()
const chain = () => { const b = new Build(); for (let i = 0; i < 4; i++) { const y = (i + 0.5) / 4, e = i % 2; for (const s of [-1, 1]) b.box(e ? 0.6 : 1.1, 0.25, e ? 1.1 : 0.6, 0xffffff, e ? 0 : s * 1.3, y, e ? s * 1.3 : 0) } return b.done() }

const block = () => new Build().box(0.42, 0.62, 0.24, YEL, 0, 0, 0).box(0.44, 0.12, 0.26, DARK, 0, 0.06, 0).cyl(0.06, 0.06, 0.2, DARK, 0, -0.4, 0, 6).box(0.09, 0.09, 0.26, STEEL, 0, -0.5, 0.07).box(0.09, 0.22, 0.09, STEEL, 0, -0.42, 0.18).done()
const girder = () => new Build().box(0.7, 0.07, 5, RED, 0, 0.2, 0).box(0.7, 0.07, 5, RED, 0, -0.2, 0).box(0.09, 0.4, 5, RED, 0, 0, 0).done()
const hook = () => new Build().cyl(0.05, 0.05, 0.14, STEEL, 0, 0.07, 0, 6).box(0.06, 0.06, 0.18, STEEL, 0, -0.03, 0.05).box(0.06, 0.14, 0.05, STEEL, 0, 0.03, 0.13).done()
const bollard = () => new Build().cyl(0.15, 0.19, 0.5, IRON, 0, 0.25, 0, 8).cyl(0.23, 0.23, 0.1, IRON, 0, 0.54, 0, 8).cyl(0.21, 0.21, 0.13, 0xcdb58a, 0, 0.36, 0, 8).done()

// ---- trade signs: a board of 1 by 0.76 m with a thing on it that needs no words, the same from both sides
const board = (back, rim) => new Build().box(1, 0.76, 0.05, rim, 0, 0, 0).box(0.9, 0.66, 0.062, back, 0, 0, 0)
const T = 0.078
const SIGNS = {
  bar: () => board(0x23324a, 0xe8b04a).add(new THREE.CylinderGeometry(0.2, 0.012, 0.2, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.27), 0xf3a0b8, 0, 0.1, 0).box(0.03, 0.2, T, CREAM, 0, -0.09, 0).box(0.2, 0.03, T, CREAM, 0, -0.2, 0).ball(0.035, 0x7fb04a, 0.05, 0.16, 0, 1, 1, 1.5),
  cafe: () => board(0x6b3f27, CREAM).box(0.3, 0.2, T, CREAM, -0.03, -0.04, 0).box(0.09, 0.03, T, CREAM, 0.16, 0.02, 0).box(0.09, 0.03, T, CREAM, 0.16, -0.08, 0).box(0.03, 0.13, T, CREAM, 0.2, -0.03, 0).box(0.44, 0.03, T, CREAM, -0.03, -0.18, 0).box(0.025, 0.1, T, CREAM, -0.1, 0.17, 0, 0, 0, 0.3).box(0.025, 0.1, T, CREAM, 0.02, 0.17, 0, 0, 0, 0.3),
  diner: () => board(0x1f8f8a, CREAM).box(0.4, 0.05, T, 0xd9963f, 0, -0.17, 0).box(0.44, 0.06, T, 0x5b2f1c, 0, -0.1, 0).box(0.47, 0.035, T, 0xf2c230, 0, -0.05, 0).box(0.46, 0.035, T, 0x6fae3c, 0, -0.01, 0).box(0.42, 0.08, T, 0xd9963f, 0, 0.06, 0).box(0.32, 0.06, T, 0xd9963f, 0, 0.13, 0),
  garage: () => board(YEL, DARK).box(0.09, 0.4, T, DARK, 0, 0, 0, 0, 0, -0.75).box(0.22, 0.07, T, DARK, 0.15, 0.12, 0, 0, 0, -0.75).box(0.07, 0.13, T, DARK, 0.13, 0.22, 0, 0, 0, -0.75).box(0.07, 0.13, T, DARK, 0.24, 0.12, 0, 0, 0, -0.75).box(0.2, 0.1, T, DARK, -0.15, -0.13, 0, 0, 0, -0.75),
  clothes: () => board(0xf0a3b7, CREAM).box(0.18, 0.2, T, 0x7a2c56, 0, 0.09, 0).tri([-0.09, 0, 0.04], [0.09, 0, 0.04], [0, 0.2, 0.04], 0x7a2c56).box(0.24, 0.1, T, 0x7a2c56, 0, -0.05, 0).box(0.34, 0.13, T, 0x7a2c56, 0, -0.16, 0).box(0.08, 0.05, T + 0.01, CREAM, 0, 0.19, 0),
  gym: () => board(0x2b2f3a, RED).box(0.44, 0.045, T, STEEL, 0, 0, 0).box(0.07, 0.32, T, CREAM, -0.17, 0, 0).box(0.07, 0.32, T, CREAM, 0.17, 0, 0).box(0.06, 0.2, T, CREAM, -0.25, 0, 0).box(0.06, 0.2, T, CREAM, 0.25, 0, 0),
}
const sign = (kind) => SIGNS[kind]().box(0.05, 0.05, 0.05, IRON, -0.4, 0.4, 0).box(0.05, 0.05, 0.05, IRON, 0.4, 0.4, 0).done()
// the arm it hangs from: out of the wall along +X
const arm = () => new Build().box(1.35, 0.05, 0.05, IRON, 0.675, 0, 0).box(0.04, 0.42, 0.14, IRON, 0.02, -0.12, 0).box(0.55, 0.035, 0.035, IRON, 0.25, -0.17, 0, 0, 0, 0.65).done()

export const KINDS = { cable: [cable, 220], chain: [chain, 48], block: [block, 6], girder: [girder, 6], hook: [hook, 6], bollard: [bollard, 24], arm: [arm, 12], ...Object.fromEntries(Object.keys(SIGNS).map((k) => ['sign-' + k, [() => sign(k), 6]])) }
export const SIGNED = Object.keys(SIGNS)

// the back of a Hauler made into a tow truck; the cable leaves it at TIP
export const TIP = [0, 1.98, -2.72]
export function wrecker() {
  const b = new Build(), z0 = -1.35
  b.box(1.5, 0.16, 1.5, DARK, 0, 0.95, -1.65)
  for (const s of [-1, 1]) {
    b.box(0.1, 1.05, 0.12, YEL, s * 0.5, 1.45, z0)
    const y = [1.2, 1.92], z = [z0, TIP[2] + 0.05], x = [0.5, 0.1], dy = y[1] - y[0], dz = z[1] - z[0], dx = x[1] - x[0], l = Math.hypot(dx, dy, dz)
    b.add(new THREE.BoxGeometry(0.1, 0.13, l).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s * dx, dy, dz).normalize())), YEL, s * (x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  }
  b.box(1.1, 0.1, 0.12, YEL, 0, 1.95, z0).box(0.5, 0.3, 0.36, STEEL, 0, 1.16, z0 - 0.05).cyl(0.13, 0.13, 0.42, DARK, 0, 1.36, z0 - 0.05, 8, 0, 0, Math.PI / 2)
  b.cyl(0.1, 0.1, 0.12, DARK, 0, 1.95, TIP[2], 8, 0, 0, Math.PI / 2)
  b.box(1.5, 0.14, 0.12, YEL, 0, 0.62, -2.72)
  for (let i = 0; i < 5; i++) b.box(0.14, 0.145, 0.125, DARK, -0.56 + i * 0.28, 0.62, -2.72)
  // amber lights over the cab
  b.box(1, 0.09, 0.22, DARK, 0, 2.21, -0.2).box(0.34, 0.12, 0.2, 0xffa21f, -0.3, 2.3, -0.2).box(0.34, 0.12, 0.2, 0xffa21f, 0.3, 2.3, -0.2)
  return b.done()
}

