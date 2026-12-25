// Position-based rigid bodies in world space (metres). Body frames equal the bone frames
// of the character rig, so the result can be written straight back to the skeleton.
export const RB = { pelvis: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, thighL: 7, shinL: 8, thighR: 9, shinR: 10 }
const N = 11
const MASS = [14, 26, 6, 2.6, 2.2, 2.6, 2.2, 9, 5.5, 9, 5.5]
const GYR = [0.12, 0.16, 0.11, 0.11, 0.13, 0.11, 0.13, 0.17, 0.19, 0.17, 0.19]
// Centre of mass in the bone frame, for a 1.8 m character
export const COM = [[0, 0, 0], [0, 0.12, 0], [0, 0.12, 0], [0, -0.13, 0], [0, -0.16, 0], [0, -0.13, 0], [0, -0.16, 0], [0, -0.19, 0], [0, -0.24, 0.01], [0, -0.19, 0], [0, -0.24, 0.01]]
const G = 9.81
const STEP = 1 / 420
const MU = 0.75

const eulerX = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
const mulQ = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const rotZ = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

let ox = 0, oy = 0, oz = 0
function rot(Q, i, x, y, z) {
  const k = i * 4, qx = Q[k], qy = Q[k + 1], qz = Q[k + 2], qw = Q[k + 3]
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
  ox = x + qw * tx + qy * tz - qz * ty
  oy = y + qw * ty + qz * tx - qx * tz
  oz = z + qw * tz + qx * ty - qy * tx
}

export class Ragdoll {
  // dims: { shX, hipX }, scale; L: limb lengths
  constructor(dims, scale, L) {
    const s = (this.s = scale)
    this.X = new Float64Array(N * 3); this.V = new Float64Array(N * 3); this.W = new Float64Array(N * 3); this.PX = new Float64Array(N * 3)
    this.Q = new Float64Array(N * 4); this.PQ = new Float64Array(N * 4)
    this.im = MASS.map((m) => 1 / m)
    this.ii = MASS.map((m, i) => 1 / (m * GYR[i] * GYR[i] * s * s))
    this.floor = new Float64Array(N)
    this.joints = []
    // Anchors in bone frames; cone centre qc, cone half angle, twist limit
    const J = (a, b, la, lb, o) => this.joints.push({ a, b, la: la.map((v, k) => (v - COM[a][k]) * s), lb: lb.map((v, k) => (v - COM[b][k]) * s), ...o, sh: this.ii[a] / (this.ii[a] + this.ii[b]) })
    J(0, 1, [0, 0.15, 0], [0, -0.1, 0], { qc: eulerX(0.16), cone: 0.42, twist: 0.4 })
    J(1, 2, [0, 0.295, -0.012], [0, -0.045, 0], { qc: eulerX(0.05), cone: 0.6, twist: 0.8 })
    for (const [k, sd] of [[3, 1], [5, -1]]) {
      J(1, k, [sd * dims.shX, 0.195, -0.01], [0, 0, 0], { qc: mulQ(eulerX(-0.55), rotZ(sd * 0.85)), cone: 1.35, twist: 1.1 })
      J(k, k + 1, [0, -L.up, 0], [0, 0, 0], { hinge: [-2.45, -0.04] })
    }
    for (const [k, sd] of [[7, 1], [9, -1]]) {
      J(0, k, [sd * dims.hipX, -0.035, 0], [0, 0, 0], { qc: mulQ(eulerX(-0.72), rotZ(sd * 0.2)), cone: 1.0, twist: 0.45 })
      J(k, k + 1, [0, -L.thigh, 0], [0, 0, 0], { hinge: [0.04, 2.35] })
    }
    // Contact spheres: body, point in the bone frame, radius
    const C = (i, x, y, z, r) => ({ i, x: (x - COM[i][0]) * s, y: (y - COM[i][1]) * s, z: (z - COM[i][2]) * s, r: r * s })
    const b = dims.b * 0.03
    this.contacts = [
      C(0, 0.07, -0.01, 0, 0.115 + b), C(0, -0.07, -0.01, 0, 0.115 + b),
      C(1, 0.1, 0.13, 0.005, 0.115 + b), C(1, -0.1, 0.13, 0.005, 0.115 + b), C(1, 0, -0.03, 0, 0.11 + b),
      C(2, 0, 0.13, 0.012, 0.122), C(2, 0, 0.12, -0.03, 0.115),
      C(3, 0, -L.up, 0, 0.05), C(5, 0, -L.up, 0, 0.05),
      C(4, 0, -L.fore - 0.08, 0.005, 0.034), C(6, 0, -L.fore - 0.08, 0.005, 0.034),
      C(7, 0, -L.thigh, 0.01, 0.062), C(9, 0, -L.thigh, 0.01, 0.062),
      C(8, 0, -L.shin, -0.02, 0.05), C(10, 0, -L.shin, -0.02, 0.05),
      C(8, 0, -L.shin - 0.09, 0.1, 0.035), C(10, 0, -L.shin - 0.09, 0.1, 0.035),
    ]
    // Limbs kept out of the torso and apart from each other
    const P = (a, b, d) => ({ a, b, d: d * s })
    this.pairs = [
      P(C(4, 0, -L.fore, 0, 0), C(1, 0, 0.06, 0, 0), 0.2), P(C(6, 0, -L.fore, 0, 0), C(1, 0, 0.06, 0, 0), 0.2),
      P(C(4, 0, -L.fore - 0.06, 0, 0), C(0, 0, 0, 0, 0), 0.2), P(C(6, 0, -L.fore - 0.06, 0, 0), C(0, 0, 0, 0, 0), 0.2),
      P(C(4, 0, -L.fore - 0.05, 0, 0), C(2, 0, 0.12, 0, 0), 0.17), P(C(6, 0, -L.fore - 0.05, 0, 0), C(2, 0, 0.12, 0, 0), 0.17),
      P(C(3, 0, -L.up, 0, 0), C(1, 0, -0.02, 0, 0), 0.2), P(C(5, 0, -L.up, 0, 0), C(1, 0, -0.02, 0, 0), 0.2),
      P(C(8, 0, 0, 0, 0), C(10, 0, 0, 0, 0), 0.13), P(C(8, 0, -L.shin, 0, 0), C(10, 0, -L.shin, 0, 0), 0.11),
    ]
    this.active = false
    this.settled = false
  }

  // X and Q must hold the starting pose; V the starting velocities.
  start(ground, floorY) {
    this.ground = ground
    this.floor.fill(floorY)
    this.W.fill(0)
    this.t = 0
    this.calm = 0
    this.active = true
    this.settled = false
    this.tick = 0
    this._floors(true)
    // Whatever already touches or crosses the floor starts there without being fired out
  }

  _floors(all) {
    const { X, floor, ground } = this
    if (!ground) return
    for (let i = 0; i < N; i++) {
      if (!all && ((i + this.tick) & 1)) continue
      const y = X[i * 3 + 1]
      const f = ground(X[i * 3], X[i * 3 + 2], y + 0.35)
      // A step up of more than knee height is a wall or roof edge, not floor
      if (f != null && isFinite(f) && f < floor[i] + 0.6 * this.s && f < y + 0.5) floor[i] = f
    }
    this.tick++
  }

  _turn(i, x, y, z) {
    const Q = this.Q, k = i * 4, a = Q[k], b = Q[k + 1], c = Q[k + 2], d = Q[k + 3]
    x *= 0.5; y *= 0.5; z *= 0.5
    const na = a + x * d + y * c - z * b, nb = b + y * d + z * a - x * c, nc = c + z * d + x * b - y * a, nd = d - x * a - y * b - z * c
    const l = 1 / Math.sqrt(na * na + nb * nb + nc * nc + nd * nd)
    Q[k] = na * l; Q[k + 1] = nb * l; Q[k + 2] = nc * l; Q[k + 3] = nd * l
  }

  // Positional correction of c along n at offsets ra, rb. b < 0 is the world.
  _push(a, b, rax, ray, raz, rbx, rby, rbz, nx, ny, nz, c) {
    const { X, im, ii } = this
    const ax = ray * nz - raz * ny, ay = raz * nx - rax * nz, az = rax * ny - ray * nx
    let w = im[a] + ii[a] * (ax * ax + ay * ay + az * az), bx = 0, by = 0, bz = 0
    if (b >= 0) {
      bx = rby * nz - rbz * ny; by = rbz * nx - rbx * nz; bz = rbx * ny - rby * nx
      w += im[b] + ii[b] * (bx * bx + by * by + bz * bz)
    }
    const l = c / w, A = a * 3, ma = im[a] * l, ia = ii[a] * l
    X[A] += nx * ma; X[A + 1] += ny * ma; X[A + 2] += nz * ma
    this._turn(a, ax * ia, ay * ia, az * ia)
    if (b >= 0) {
      const Bk = b * 3, mb = -im[b] * l, ib = -ii[b] * l
      X[Bk] += nx * mb; X[Bk + 1] += ny * mb; X[Bk + 2] += nz * mb
      this._turn(b, bx * ib, by * ib, bz * ib)
    }
  }

  _joint(j) {
    const { X, Q } = this, a = j.a, b = j.b, A = a * 3, Bk = b * 3
    rot(Q, a, j.la[0], j.la[1], j.la[2]); const ax = ox, ay = oy, az = oz
    rot(Q, b, j.lb[0], j.lb[1], j.lb[2])
    const dx = X[Bk] + ox - X[A] - ax, dy = X[Bk + 1] + oy - X[A + 1] - ay, dz = X[Bk + 2] + oz - X[A + 2] - az
    const c = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (c > 1e-7) this._push(a, b, ax, ay, az, ox, oy, oz, dx / c, dy / c, dz / c, c)

    const ka = a * 4, kb = b * 4
    if (j.hinge) {
      rot(Q, a, 1, 0, 0); const hx = ox, hy = oy, hz = oz
      rot(Q, b, 1, 0, 0)
      let cx = oy * hz - oz * hy, cy = oz * hx - ox * hz, cz = ox * hy - oy * hx
      // Relative turn about the hinge
      const px = Q[ka], py = Q[ka + 1], pz = Q[ka + 2], pw = Q[ka + 3], qx = Q[kb], qy = Q[kb + 1], qz = Q[kb + 2], qw = Q[kb + 3]
      const rx = pw * qx - px * qw - py * qz + pz * qy, rw = pw * qw + px * qx + py * qy + pz * qz
      let f = 2 * Math.atan2(rx, rw)
      if (f > Math.PI) f -= 2 * Math.PI; else if (f < -Math.PI) f += 2 * Math.PI
      const [lo, hi] = j.hinge
      // Past the middle of the forbidden arc it is shorter to go the other way round
      const e = f < lo ? (lo - f > 1.9 ? 0 : lo - f) : f > hi ? (f - hi > 1.9 ? 0 : hi - f) : 0
      cx += hx * e; cy += hy * e; cz += hz * e
      this._turn(b, cx * (1 - j.sh), cy * (1 - j.sh), cz * (1 - j.sh))
      this._turn(a, -cx * j.sh, -cy * j.sh, -cz * j.sh)
      return
    }
    // r = conj(qc) * conj(qa) * qb
    const px = Q[ka], py = Q[ka + 1], pz = Q[ka + 2], pw = Q[ka + 3], c0 = j.qc
    const mx = pw * c0[0] + px * c0[3] + py * c0[2] - pz * c0[1], my = pw * c0[1] - px * c0[2] + py * c0[3] + pz * c0[0]
    const mz = pw * c0[2] + px * c0[1] - py * c0[0] + pz * c0[3], mw = pw * c0[3] - px * c0[0] - py * c0[1] - pz * c0[2]
    const qx = Q[kb], qy = Q[kb + 1], qz = Q[kb + 2], qw = Q[kb + 3]
    const rx = mw * qx - mx * qw - my * qz + mz * qy, ry = mw * qy + mx * qz - my * qw - mz * qx
    const rz = mw * qz - mx * qy + my * qx - mz * qw, rw = mw * qw + mx * qx + my * qy + mz * qz
    const vx = 2 * (rx * ry - rz * rw), vy = 1 - 2 * (rx * rx + rz * rz), vz = 2 * (ry * rz + rx * rw)
    const ang = Math.acos(vy > 1 ? 1 : vy < -1 ? -1 : vy)
    let ex = 0, ey = 0, ez = 0
    if (ang > j.cone) {
      const l = Math.hypot(vx, vz) || 1, k = -(ang - j.cone) / l
      // Swing axis Y x Y' in the cone frame, taken to world space
      const x = vz * k, z = -vx * k
      const tx = 2 * (my * z), ty = 2 * (mz * x - mx * z), tz = 2 * (-my * x)
      ex = x + mw * tx + my * tz - mz * ty; ey = mw * ty + mz * tx - mx * tz; ez = z + mw * tz + mx * ty - my * tx
    }
    let tw = 2 * Math.atan2(ry, rw)
    if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI
    if (Math.abs(tw) > j.twist) {
      const k = -(tw - Math.sign(tw) * j.twist)
      rot(Q, b, 0, 1, 0)
      ex += ox * k; ey += oy * k; ez += oz * k
    }
    if (ex || ey || ez) {
      this._turn(b, ex * (1 - j.sh), ey * (1 - j.sh), ez * (1 - j.sh))
      this._turn(a, -ex * j.sh, -ey * j.sh, -ez * j.sh)
    }
  }

  _sub(h) {
    const { X, V, W, Q, PX, PQ, floor } = this
    PX.set(X); PQ.set(Q)
    for (let i = 0; i < N; i++) {
      const k = i * 3
      V[k + 1] -= G * h
      X[k] += V[k] * h; X[k + 1] += V[k + 1] * h; X[k + 2] += V[k + 2] * h
      this._turn(i, W[k] * h, W[k + 1] * h, W[k + 2] * h)
    }
    for (const j of this.joints) this._joint(j)

    for (const { a, b, d } of this.pairs) {
      const A = a.i * 3, Bk = b.i * 3
      rot(Q, a.i, a.x, a.y, a.z); const ax = ox, ay = oy, az = oz
      rot(Q, b.i, b.x, b.y, b.z)
      const dx = X[A] + ax - X[Bk] - ox, dy = X[A + 1] + ay - X[Bk + 1] - oy, dz = X[A + 2] + az - X[Bk + 2] - oz
      const l2 = dx * dx + dy * dy + dz * dz
      if (l2 >= d * d || l2 < 1e-8) continue
      const l = Math.sqrt(l2)
      this._push(a.i, b.i, ax, ay, az, ox, oy, oz, dx / l, dy / l, dz / l, Math.min(d - l, 1.2 * h))
    }

    for (const c of this.contacts) {
      const i = c.i, k = i * 3
      rot(Q, i, c.x, c.y, c.z)
      const rx = ox, ry = oy, rz = oz
      const depth = floor[i] + c.r - (X[k + 1] + ry)
      if (depth <= 0) continue
      rot(PQ, i, c.x, c.y, c.z)
      const px = PX[k] + ox, py = PX[k + 1] + oy, pz = PX[k + 2] + oz
      const drop = Math.max(0, py - X[k + 1] - ry)
      const n = Math.min(depth, drop + 1.2 * h)
      this._push(i, -1, rx, ry - c.r, rz, 0, 0, 0, 0, 1, 0, n)
      const tx = X[k] + rx - px, tz = X[k + 2] + rz - pz, tl = Math.hypot(tx, tz)
      if (tl > 1e-9) this._push(i, -1, rx, ry - c.r, rz, 0, 0, 0, -tx / tl, 0, -tz / tl, Math.min(tl, MU * n + 2e-6))
    }

    const ih = 1 / h
    const lin = Math.exp(-h * (0.15 + Math.max(0, this.t - 1.1) * 1.1)), turn = Math.exp(-h * (1.2 + Math.max(0, this.t - 1.1) * 2))
    for (let i = 0; i < N; i++) {
      const k = i * 3, m = i * 4
      for (let e = 0; e < 3; e++) V[k + e] = (X[k + e] - PX[k + e]) * ih * lin
      const ax = Q[m], ay = Q[m + 1], az = Q[m + 2], aw = Q[m + 3], bx = PQ[m], by = PQ[m + 1], bz = PQ[m + 2], bw = PQ[m + 3]
      let x = -aw * bx + ax * bw - ay * bz + az * by, y = -aw * by + ax * bz + ay * bw - az * bx, z = -aw * bz - ax * by + ay * bx + az * bw
      const w = aw * bw + ax * bx + ay * by + az * bz, f = (w < 0 ? -2 : 2) * ih * turn
      x *= f; y *= f; z *= f
      const l = Math.sqrt(x * x + y * y + z * z), cap = l > 22 ? 22 / l : 1
      W[k] = x * cap; W[k + 1] = y * cap; W[k + 2] = z * cap
    }
    // Muscle drag: neighbouring parts resist turning against each other
    const drag = 1 - Math.exp(-h * (this.t < 0.3 ? 16 : 9))
    for (const j of this.joints) {
      const A = j.a * 3, Bk = j.b * 3
      for (let e = 0; e < 3; e++) {
        const d = (W[Bk + e] - W[A + e]) * drag
        W[Bk + e] -= d * (1 - j.sh); W[A + e] += d * j.sh
      }
    }
  }

  step(dt) {
    if (!this.active || this.settled) return
    dt = Math.min(dt, 0.05)
    this._floors(false)
    const n = Math.max(1, Math.round(dt / STEP)), h = dt / n
    for (let i = 0; i < n; i++) { this._sub(h); this.t += h }
    let e = 0
    const { V, W } = this
    for (let i = 0; i < N * 3; i++) e = Math.max(e, Math.abs(V[i]), Math.abs(W[i]) * 0.12)
    this.calm = e < 0.09 ? this.calm + dt : 0
    if (this.calm > 0.3 || this.t > 8) this.settled = true
  }
}
