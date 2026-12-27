// Bent and crumpled copies of models: sheet metal keeps the dent, a post the knee it got.
import * as THREE from 'three'

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const wave = (x, y, z) => Math.sin(x * 9.1 + y * 5.3) * Math.sin(y * 7.7 + z * 6.1 + 1.3) * Math.sin(z * 8.3 + x * 4.7 + 0.6)

// the model of a kind with a side pushed in: degree 1 a dent, 2 crushed. K gives the half sizes.
export function crumple(geo, K, degree) {
  const p = geo.attributes.position, a = degree > 1 ? 0.5 : 0.24, [hx, hy, hz] = K.h
  for (let i = 0; i < p.count; i++) {
    let X = p.getX(i), Y = p.getY(i), Z = p.getZ(i)
    const x = X / hx, y = Y / hy, z = Z / hz, n = wave(X, Y, Z)
    // one side goes in most, in the middle of its height; folds run round it
    const side = smooth(-0.1, 1, z * 0.8 + x * 0.6), mid = 1 - 0.6 * y * y
    Z = Z * (1 - a * side * mid * (0.75 + 0.5 * n)) - hz * 0.12 * a * side
    X = X * (1 - a * 0.35 * side * mid) + hx * 0.16 * a * n
    Y = Y * (1 - a * 0.14 * side) - hy * 0.06 * a * (1 + y) * side + hy * 0.05 * a * n
    p.setXYZ(i, X, Y, Z)
  }
  p.needsUpdate = true
  geo.computeVertexNormals(); geo.computeBoundingSphere()
  return geo
}

// A post, seen from the middle of its height (half height h), that leans as a whole by `angle` towards (dirx, dirz) in its own
// axes: turned back below the knee, so that the foot still stands straight. base: the positions before.
export function knee(geo, base, h, dirx, dirz, angle) {
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2]
    const t = -angle * (1 - smooth(-h, -h * 0.55, y)), s = Math.sin(t), c = Math.cos(t), u = x * dirx + z * dirz, w = y + h, du = u * c + w * s - u, dy = w * c - u * s - w
    p.setXYZ(i, x + dirx * du, y + dy, z + dirz * du)
  }
  p.needsUpdate = true
  geo.computeVertexNormals()
}
