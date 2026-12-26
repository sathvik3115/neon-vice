// The 54 joints every person shares, and arithmetic on them. In the T-pose every joint stands square to the world, so a joint's
// rotation in the space of the character is simply how far it has turned since the T-pose.
export const NAMES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  ...['Left', 'Right'].flatMap((s) => [...['Shoulder', 'Arm', 'ForeArm', 'ForeArmTwist', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => s + n), ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [1, 2, 3].map((k) => s + 'Hand' + f + k))])]
export const J = Object.fromEntries(NAMES.map((n, i) => [n, i]))
export const COUNT = NAMES.length
export const FINGERS = [15, 39] // first thumb joint of either hand

// quaternions in flat arrays: a * b into out[o]
export function mul(out, o, a, i, b, j) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]
  out[o] = ax * bw + aw * bx + ay * bz - az * by
  out[o + 1] = ay * bw + aw * by + az * bx - ax * bz
  out[o + 2] = az * bw + aw * bz + ax * by - ay * bx
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
// conjugate(a) * b
export function mulInv(out, o, a, i, b, j) {
  const ax = -a[i], ay = -a[i + 1], az = -a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]
  out[o] = ax * bw + aw * bx + ay * bz - az * by
  out[o + 1] = ay * bw + aw * by + az * bx - ax * bz
  out[o + 2] = az * bw + aw * bz + ax * by - ay * bx
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
// out goes towards b by t
export function toward(out, o, b, j, t) {
  if (t <= 0) return
  const d = out[o] * b[j] + out[o + 1] * b[j + 1] + out[o + 2] * b[j + 2] + out[o + 3] * b[j + 3] < 0 ? -t : t, u = 1 - t
  const x = out[o] * u + b[j] * d, y = out[o + 1] * u + b[j + 1] * d, z = out[o + 2] * u + b[j + 2] * d, w = out[o + 3] * u + b[j + 3] * d, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
  out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; out[o + 3] = w * l
}
// q[i] turned vector v (three numbers) into r[k], plus p[m]
export function place(r, k, q, i, x, y, z, p, m) {
  const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x)
  r[k] = p[m] + x + w * tx + b * tz - c * ty
  r[k + 1] = p[m + 1] + y + w * ty + c * tx - a * tz
  r[k + 2] = p[m + 2] + z + w * tz + a * ty - b * tx
}
