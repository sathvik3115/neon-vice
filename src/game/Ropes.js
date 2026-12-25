// A light solver for ropes, chains and what hangs on them: points joined by links that may go slack (ropes) or not
// (boards, beams). Positions are corrected directly, so nothing can wind itself up. It knows nothing about the game.
const G = 9.81

export class Strand {
  // n points; w: inverse weight of each (0 = held by the caller)
  constructor(n) {
    this.n = n
    this.p = new Float64Array(n * 3); this.o = new Float64Array(n * 3); this.v = new Float64Array(n * 3)
    this.w = new Float64Array(n).fill(1)
    this.a = []; this.b = []; this.len = []; this.stiff = []
    this.drag = 0.6            // how much the air holds it, per second
    this.floor = -1e9
    this.passes = 6
  }
  link(a, b, len, stiff = false) { this.a.push(a); this.b.push(b); this.len.push(len); this.stiff.push(stiff); return this }
  set(i, x, y, z) { const p = this.p; i *= 3; p[i] = x; p[i + 1] = y; p[i + 2] = z }
  still() { this.v.fill(0); this.o.set(this.p) }
  push(i, x, y, z) { if (!this.w[i]) return; const v = this.v; i *= 3; v[i] += x; v[i + 1] += y; v[i + 2] += z }

  // wind in m/s
  step(h, wx, wz) {
    const { n, p, o, v, w, a, b, len, stiff } = this, k = Math.min(1, this.drag * h)
    for (let i = 0, j = 0; i < n; i++, j += 3) {
      o[j] = p[j]; o[j + 1] = p[j + 1]; o[j + 2] = p[j + 2]
      if (!w[i]) continue
      v[j] += (wx - v[j]) * k; v[j + 1] -= G * h + v[j + 1] * k; v[j + 2] += (wz - v[j + 2]) * k
      p[j] += v[j] * h; p[j + 1] += v[j + 1] * h; p[j + 2] += v[j + 2] * h
      if (p[j + 1] < this.floor) p[j + 1] = this.floor
    }
    for (let s = 0; s < this.passes; s++) for (let l = 0; l < a.length; l++) {
      const i = a[l] * 3, j = b[l] * 3, wi = w[a[l]], wj = w[b[l]], sum = wi + wj
      if (!sum) continue
      const x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.sqrt(x * x + y * y + z * z)
      if (d < 1e-6 || (d < len[l] && !stiff[l])) continue
      const c = (d - len[l]) / d / sum, ci = c * wi, cj = c * wj
      p[i] += x * ci; p[i + 1] += y * ci; p[i + 2] += z * ci
      p[j] -= x * cj; p[j + 1] -= y * cj; p[j + 2] -= z * cj
    }
    for (let i = 0, j = 0; i < n; i++, j += 3) if (w[i]) { v[j] = (p[j] - o[j]) / h; v[j + 1] = (p[j + 1] - o[j + 1]) / h; v[j + 2] = (p[j + 2] - o[j + 2]) / h }
  }
}

// a rope of n points and a given length; both ends are held until `free` is called
export function rope(n, length) {
  const s = new Strand(n)
  for (let i = 1; i < n; i++) s.link(i - 1, i, length / (n - 1))
  s.w[0] = s.w[n - 1] = 0
  s.length = length
  return s
}
export function stretch(s, length) { s.length = length; s.len.fill(length / (s.n - 1)) }
// lay it between its two ends with the sag its length asks for
export function lay(s) {
  const { p, n } = s, e = (n - 1) * 3, d = Math.hypot(p[e] - p[0], p[e + 1] - p[1], p[e + 2] - p[2]), sag = Math.sqrt(Math.max(0, s.length * s.length - d * d)) * 0.6
  for (let i = 1; i < n - 1; i++) { const k = i / (n - 1); s.set(i, p[0] + (p[e] - p[0]) * k, Math.max(s.floor, p[1] + (p[e + 1] - p[1]) * k - sag * 4 * k * (1 - k) * 0.6), p[2] + (p[e + 2] - p[2]) * k) }
  s.still()
}

// Two bodies on the ground joined by a rope between two of their points, seen from above.
// A body: { pos, vel, yaw, yawRate, mass, length, mine }; r: how far the point lies ahead of its middle.
// Returns how much the rope is over its length before the pull (negative: slack).
export function pull(A, ra, B, rb, most, least, h) {
  const ax = Math.sin(A.yaw) * ra, az = Math.cos(A.yaw) * ra, bx = Math.sin(B.yaw) * rb, bz = Math.cos(B.yaw) * rb
  let nx = B.pos.x + bx - A.pos.x - ax, nz = B.pos.z + bz - A.pos.z - az
  const d = Math.hypot(nx, nz)
  if (d < 1e-4) return -most
  const over = d - most, under = least - d
  if (over < 0 && under < 0) return over
  nx /= d; nz /= d
  const ia = A.mine ? 1 / A.mass : 0, ib = B.mine ? 1 / B.mass : 0
  const ta = az * nx - ax * nz, tb = bz * nx - bx * nz, ja = ia * 9 / (A.length * A.length), jb = ib * 9 / (B.length * B.length)
  const K = ia + ib + ta * ta * ja + tb * tb * jb
  if (!K) return over
  const rel = (B.vel.x + B.yawRate * bz - A.vel.x - A.yawRate * az) * nx + (B.vel.z - B.yawRate * bx - A.vel.z + A.yawRate * ax) * nz
  // speed: only against stretching, or against running into each other
  if (over >= 0 ? rel > 0 : rel < 0) {
    const J = rel / K
    if (ia) { A.vel.x += nx * J * ia; A.vel.z += nz * J * ia; A.yawRate += ta * J * ja }
    if (ib) { B.vel.x -= nx * J * ib; B.vel.z -= nz * J * ib; B.yawRate -= tb * J * jb }
  }
  // place: most of the error at once
  const L = (over >= 0 ? over : -under) / K * Math.min(1, h * 18)
  if (ia) { A.pos.x += nx * L * ia; A.pos.z += nz * L * ia; A.yaw += ta * L * ja }
  if (ib) { B.pos.x -= nx * L * ib; B.pos.z -= nz * L * ib; B.yaw -= tb * L * jb }
  return over
}
