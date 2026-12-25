// Dogs and cats from a handful of primitives: one mesh for the trunk, one for a leg. White takes the coat colour.
import { ConeGeometry } from 'three'
import { Build } from '../streetlife/build.js'

const W = 0xffffff, DARK = 0x1c1a1e, NOSE = 0x141216, PINK = 0xe89aa0

// origin on the ground under the middle of the body, facing +Z; about 0.62 m tall
export const dog = () => new Build()
  .ball(0.17, W, 0, 0.43, -0.03, 0.82, 0.9, 1.75, 8).ball(0.175, W, 0, 0.45, 0.2, 0.88, 1.02, 0.95, 8)
  .cyl(0.075, 0.11, 0.26, W, 0, 0.6, 0.31, 7, 0.75)
  .ball(0.115, W, 0, 0.72, 0.42, 0.92, 0.95, 1.05, 8).box(0.09, 0.075, 0.15, W, 0, 0.685, 0.55).box(0.05, 0.035, 0.03, NOSE, 0, 0.715, 0.63)
  .box(0.07, 0.012, 0.12, DARK, 0, 0.65, 0.55)
  .box(0.022, 0.026, 0.02, DARK, 0.055, 0.75, 0.515).box(0.022, 0.026, 0.02, DARK, -0.055, 0.75, 0.515)
  .box(0.035, 0.14, 0.075, W, 0.105, 0.73, 0.395, 0.1, 0, 0.25).box(0.035, 0.14, 0.075, W, -0.105, 0.73, 0.395, 0.1, 0, -0.25)
  .cyl(0.108, 0.112, 0.04, 0xd8323f, 0, 0.61, 0.315, 8, 0.75)
  .cyl(0.014, 0.035, 0.3, W, 0, 0.6, -0.4, 6, -0.75).done()
export const dogLeg = () => new Build().cyl(0.045, 0.032, 0.36, W, 0, -0.17, 0, 6).box(0.065, 0.045, 0.1, W, 0, -0.345, 0.02).done()
export const DOG = { hip: 0.37, legs: [[0.09, 0.2], [-0.09, 0.2], [0.085, -0.24], [-0.085, -0.24]], collar: [0.63, 0.3] }

export const cat = () => new Build()
  .ball(0.095, W, 0, 0.225, -0.02, 0.8, 0.92, 1.9, 8)
  .cyl(0.042, 0.062, 0.14, W, 0, 0.285, 0.155, 7, 0.65)
  .ball(0.075, W, 0, 0.33, 0.2, 1.02, 0.92, 0.95, 8).box(0.045, 0.03, 0.03, W, 0, 0.312, 0.265).box(0.016, 0.012, 0.012, PINK, 0, 0.325, 0.282)
  .box(0.016, 0.022, 0.012, 0x9fd05a, 0.03, 0.345, 0.262).box(0.016, 0.022, 0.012, 0x9fd05a, -0.03, 0.345, 0.262)
  .add(cone(), W, 0.043, 0.408, 0.19).add(cone(), W, -0.043, 0.408, 0.19)
  .cyl(0.012, 0.02, 0.24, W, 0, 0.33, -0.21, 6, -0.3).cyl(0.01, 0.012, 0.09, W, 0, 0.47, -0.225, 5, 0.35).done()
export const catLeg = () => new Build().cyl(0.023, 0.018, 0.19, W, 0, -0.085, 0, 5).box(0.032, 0.022, 0.05, W, 0, -0.175, 0.01).done()
export const CAT = { hip: 0.19, legs: [[0.045, 0.11], [-0.045, 0.11], [0.045, -0.13], [-0.045, -0.13]] }

function cone() { return new ConeGeometry(0.03, 0.06, 4) }

export const COATS = { dog: [0xb98a56, 0x6a4a32, 0xe9e2d2, 0x3a3436, 0xd8b88a, 0x8f8a86], cat: [0xd98a3c, 0x3a3a40, 0xe8e4da, 0x8a8078, 0x6a5544] }
