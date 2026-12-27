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

// What lies around a falling body besides the floor height it is given: world.ground() for the slope, world.raycast() for walls,
// cars(x, z, out) for the vehicles close by, each as { pos, vel, quat, w, len, low, high, cab } (see src/physics/people.js).
let WORLD = null, CARS = null
export const ragdollWorld = (world, cars = null) => { WORLD = world; CARS = cars }
const HIT = {}, O = { x: 0, y: 0, z: 0 }, D = { x: 0, y: 0, z: 0 }
const BULK = [0.13, 0.14, 0.12, 0.06, 0.05, 0.06, 0.05, 0.08, 0.06, 0.08, 0.06]
const WALL = [0, 1, 2, 4, 6, 8, 10]     // the parts that feel for walls
const ON_CAR = 16, GRIP = 0.9            // a bonnet gives way: it takes the spin out of a body and holds the trunk better than the legs
const NEAR = 3.2                         // a car further than this from the hips is left out

export class Ragdoll {
  // dims: { shX, hipX }, scale; L: limb lengths
  constructor(dims, scale, L) {
    const s = (this.s = scale)
    this.X = new Float64Array(N * 3); this.V = new Float64Array(N * 3); this.W = new Float64Array(N * 3); this.PX = new Float64Array(N * 3)
    this.Q = new Float64Array(N * 4); this.PQ = new Float64Array(N * 4)
    this.im = MASS.map((m) => 1 / m)
    this.ii = MASS.map((m, i) => 1 / (m * GYR[i] * GYR[i] * s * s))
    this.wn = new Float64Array(N * 3); this.wp = new Float64Array(N * 3); this.wt = new Float64Array(N) // wall beside it
    this.cars = []; this.hitCar = 0
    this.thud = 0                          // hardest meeting of trunk or head with the ground since somebody last asked, m/s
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
    const F = this.contacts.length; this.floor = new Float64Array(F)
    this.fn = new Float64Array(F * 3); this.fp = new Float64Array(F * 2)       // slope under each point and where it was felt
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
    for (let i = 0; i < this.contacts.length; i++) { const k = this.contacts[i].i * 3; this.fn[i * 3] = this.fn[i * 3 + 2] = 0; this.fn[i * 3 + 1] = 1; this.fp[i * 2] = this.X[k]; this.fp[i * 2 + 1] = this.X[k + 2] }
    this.wt.fill(0); this.hitCar = this.thud = this.tries = this.rest = 0; this.on = null; this.onT = 0; this.skip = null; this._vehicles()
    // whoever falls inside a vehicle, or off the saddle of one, is not thrown out by its hull
    for (const b of this.cars) { const m = b.m, x = this.X[0] - b.x, y = this.X[1] - b.y, z = this.X[2] - b.z, r = b.cab ? 0.3 : 0.02; if (Math.abs(m[0] * x + m[1] * y + m[2] * z) < b.w - r && Math.abs(m[6] * x + m[7] * y + m[8] * z) < b.len - r && m[3] * x + m[4] * y + m[5] * z < b.top) this.skip = b.v }
    this.W.fill(0)
    this.t = 0
    this.calm = 0
    this.active = true
    this.settled = false
    this.tick = 0
    this._floors(true)
    // Whatever already touches or crosses the floor starts there without being fired out
  }

  // the ground under every point that can touch it, half of them each frame
  _floors(all) {
    const { X, Q, floor, ground, contacts, fn, fp } = this
    if (!ground) return
    for (let n = 0; n < contacts.length; n++) {
      if (!all && ((n + this.tick) & 1)) continue
      const c = contacts[n], i = c.i
      rot(Q, i, c.x, c.y, c.z)
      const x = X[i * 3] + ox, y = X[i * 3 + 1] + oy, z = X[i * 3 + 2] + oz, f = ground(x, z, y + 0.35)
      // A step up of more than knee height is a wall or roof edge, not floor
      if (f == null || !isFinite(f) || f >= floor[n] + 0.6 * this.s || f >= y + 0.5) continue
      floor[n] = f; fp[n * 2] = x; fp[n * 2 + 1] = z
      const g = WORLD?.ground(x, z, f + 0.3, 1, HIT), k = n * 3, up = g && Math.abs(g.y - f) < 0.06 && g.normal.y > 0.35
      fn[k] = up ? g.normal.x : 0; fn[k + 1] = up ? g.normal.y : 1; fn[k + 2] = up ? g.normal.z : 0
    }
    this.tick++
  }

  // walls: each part looks where it is going; what it finds holds for a quarter of a second
  _walls(dt) {
    if (!WORLD?.raycast) return
    const { X, V, wn, wp, wt } = this
    for (const i of WALL) {
      const k = i * 3, vx = V[k], vz = V[k + 2], v = Math.hypot(vx, vz)
      wt[i] -= dt
      if (v < 0.35) continue
      O.x = X[k]; O.y = X[k + 1]; O.z = X[k + 2]; D.x = vx / v; D.y = 0; D.z = vz / v
      const h = WORLD.raycast(O, D, BULK[i] * this.s + v * dt * 1.6 + 0.06, HIT)
      if (!h || Math.abs(h.normal.y) > 0.6) continue
      const l = Math.hypot(h.normal.x, h.normal.z)
      wn[k] = h.normal.x / l; wn[k + 2] = h.normal.z / l; wp[k] = h.point.x; wp[k + 2] = h.point.z; wt[i] = 0.25
    }
  }

  // the vehicles close by, as two boxes: the body up to the bonnet and the cabin above it
  _vehicles() {
    this.cars.length = 0
    if (CARS) CARS(this.X[0], this.X[1], this.X[2], NEAR, this.cars)
    if (this.skip) for (let i = this.cars.length - 1; i >= 0; i--) if (this.cars[i].v === this.skip) this.cars.splice(i, 1)
  }

  // Whoever comes to rest on top of a vehicle rolls off it over the nearer side. True while that is going on.
  offCar() {
    const b = this.on
    if (!b || this.X[1] - this.floor[0] < 0.5) return false
    if (!this.settled) return true
    const m = b.m, side = m[0] * (this.X[0] - b.x) + m[2] * (this.X[2] - b.z) < 0 ? -1 : 1, v = 1.9 + 0.8 * this.tries++
    for (let i = 0; i < N; i++) { this.V[i * 3] += m[0] * side * v; this.V[i * 3 + 2] += m[2] * side * v; this.V[i * 3 + 1] += 0.5 * v; this.W[i * 3] -= m[6] * side * 3; this.W[i * 3 + 2] -= m[8] * side * 3 }
    this.settled = false; this.calm = 0; this.t = 0.5
    return true
  }

  // lying still: does a vehicle drive off under it or into it?
  _stirred() {
    if (!CARS) return false
    this._vehicles()
    for (const b of this.cars) if (b.vx * b.vx + b.vz * b.vz > 0.12) return true
    return false
  }

  // one part against the vehicles: pushed out of the nearest side and carried along by it
  _car(c, h) {
    const { X, Q, PX, PQ } = this, i = c.i, k = i * 3
    for (const b of this.cars) {
      rot(Q, i, c.x, c.y, c.z)
      const rx = ox, ry = oy, rz = oz, m = b.m, dx = X[k] + rx - b.x, dy = X[k + 1] + ry - b.y, dz = X[k + 2] + rz - b.z
      const lx = m[0] * dx + m[1] * dy + m[2] * dz, ly = m[3] * dx + m[4] * dy + m[5] * dz, lz = m[6] * dx + m[7] * dy + m[8] * dz
      let best = 0, nx = 0, ny = 0, nz = 0
      for (let e = b.cab ? 0 : 1; e < 2; e++) {
        // half width, bottom, top, back, front
        const w = e ? b.w : b.w * 0.86, y0 = e ? b.low : b.high - 0.05, y1 = e ? (b.nose && lz > 0 ? b.nose + (b.high - b.nose) * Math.min(1, (b.len - lz) / (b.len * 0.62)) : b.high) : b.top, z0 = e ? -b.len : b.cab[0], z1 = e ? b.len : b.cab[1]
        const qx = lx < -w ? -w : lx > w ? w : lx, qy = ly < y0 ? y0 : ly > y1 ? y1 : ly, qz = lz < z0 ? z0 : lz > z1 ? z1 : lz
        let ax = lx - qx, ay = ly - qy, az = lz - qz
        const d2 = ax * ax + ay * ay + az * az
        if (d2 > c.r * c.r) continue
        let d
        if (d2 > 1e-9) { const l = Math.sqrt(d2); d = c.r - l; ax /= l; ay /= l; az /= l } else {
          // inside: out by the shortest way, never down through the wheels
          const px = w - Math.abs(lx), py = y1 - ly, pf = z1 - lz, pb = lz - z0, s = Math.min(px, py, pf, pb)
          ax = s === px ? (lx < 0 ? -1 : 1) : 0; ay = s === py && !ax ? 1 : 0; az = !ax && !ay ? (s === pf ? 1 : -1) : 0; d = s + c.r
        }
        if (d > best) { best = d; nx = ax; ny = ay; nz = az }
      }
      if (best <= 0) continue
      const wx = m[0] * nx + m[3] * ny + m[6] * nz, wy = m[1] * nx + m[4] * ny + m[7] * nz, wz = m[2] * nx + m[5] * ny + m[8] * nz
      rot(PQ, i, c.x, c.y, c.z)
      // how the two moved against each other in this step
      const tx = X[k] + rx - PX[k] - ox - b.vx * h, ty = X[k + 1] + ry - PX[k + 1] - oy - b.vy * h, tz = X[k + 2] + rz - PX[k + 2] - oz - b.vz * h, vn = tx * wx + ty * wy + tz * wz
      const n = Math.min(best, Math.max(0, -vn) + 1.5 * h)
      this.on = b; this.onT = 0.2
      if (-vn / h > this.hitCar) this.hitCar = -vn / h
      this._push(i, -1, rx - wx * c.r, ry - wy * c.r, rz - wz * c.r, 0, 0, 0, wx, wy, wz, n)
      const sx = tx - wx * vn, sy = ty - wy * vn, sz = tz - wz * vn, sl = Math.hypot(sx, sy, sz)
      if (sl > 1e-9) this._push(i, -1, rx - wx * c.r, ry - wy * c.r, rz - wz * c.r, 0, 0, 0, -sx / sl, -sy / sl, -sz / sl, Math.min(sl, (i < 3 ? GRIP : 0.45) * n))
    }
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

    const { fn, fp, wn, wp, wt } = this
    for (const b of this.cars) { b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h }
    const all = this.contacts
    for (let e = 0; e < all.length; e++) {
      const c = all[e], i = c.i, k = i * 3, u = e * 3
      if (this.cars.length) this._car(c, h)
      rot(Q, i, c.x, c.y, c.z)
      let rx = ox, ry = oy, rz = oz
      const nx = fn[u], ny = fn[u + 1], nz = fn[u + 2]
      const depth = c.r - ((X[k] + rx - fp[e * 2]) * nx + (X[k + 1] + ry - floor[e]) * ny + (X[k + 2] + rz - fp[e * 2 + 1]) * nz)
      if (depth > 0) {
        rot(PQ, i, c.x, c.y, c.z)
        const mx = X[k] + rx - PX[k] - ox, my = X[k + 1] + ry - PX[k + 1] - oy, mz = X[k + 2] + rz - PX[k + 2] - oz, vn = mx * nx + my * ny + mz * nz
        const n = Math.min(depth, Math.max(0, -vn) + 1.2 * h)
        if (i < 3 && -vn / h > this.thud) this.thud = -vn / h
        const ax = rx - nx * c.r, ay = ry - ny * c.r, az = rz - nz * c.r
        this._push(i, -1, ax, ay, az, 0, 0, 0, nx, ny, nz, n)
        const tx = mx - nx * vn, ty = my - ny * vn, tz = mz - nz * vn, tl = Math.sqrt(tx * tx + ty * ty + tz * tz)
        if (tl > 1e-9) this._push(i, -1, ax, ay, az, 0, 0, 0, -tx / tl, -ty / tl, -tz / tl, Math.min(tl, MU * n + 2e-6))
      }
      if (wt[i] <= 0) continue
      rot(Q, i, c.x, c.y, c.z); rx = ox; ry = oy; rz = oz
      const wx = wn[k], wz = wn[k + 2], deep = c.r - ((X[k] + rx - wp[k]) * wx + (X[k + 2] + rz - wp[k + 2]) * wz)
      if (deep <= 0 || deep > 0.6) continue
      rot(PQ, i, c.x, c.y, c.z)
      const mx = X[k] + rx - PX[k] - ox, my = X[k + 1] + ry - PX[k + 1] - oy, mz = X[k + 2] + rz - PX[k + 2] - oz, vn = mx * wx + mz * wz, n = Math.min(deep, Math.max(0, -vn) + 1.2 * h)
      this._push(i, -1, rx - wx * c.r, ry, rz - wz * c.r, 0, 0, 0, wx, 0, wz, n)
      const tx = mx - wx * vn, tz = mz - wz * vn, tl = Math.sqrt(tx * tx + my * my + tz * tz)
      if (tl > 1e-9) this._push(i, -1, rx - wx * c.r, ry, rz - wz * c.r, 0, 0, 0, -tx / tl, -my / tl, -tz / tl, Math.min(tl, 0.4 * n))
    }

    const ih = 1 / h, b0 = this.on, lift = b0 ? 0.2 + 0.28 * Math.hypot(b0.vx, b0.vz) : 0
    const lin = Math.exp(-h * (0.15 + Math.max(0, this.t - 1.1) * 1.1)), turn = Math.exp(-h * ((this.on ? ON_CAR : 1.6) + Math.max(0, this.t - 1.1) * 2))
    for (let i = 0; i < N; i++) {
      const k = i * 3, m = i * 4
      for (let e = 0; e < 3; e++) V[k + e] = (X[k + e] - PX[k + e]) * ih * lin
      if (b0 && V[k + 1] > lift) V[k + 1] = lift // sheet metal gives way, it is no springboard
      const ax = Q[m], ay = Q[m + 1], az = Q[m + 2], aw = Q[m + 3], bx = PQ[m], by = PQ[m + 1], bz = PQ[m + 2], bw = PQ[m + 3]
      let x = -aw * bx + ax * bw - ay * bz + az * by, y = -aw * by + ax * bz + ay * bw - az * bx, z = -aw * bz - ax * by + ay * bx + az * bw
      const w = aw * bw + ax * bx + ay * by + az * bz, f = (w < 0 ? -2 : 2) * ih * turn
      x *= f; y *= f; z *= f
      const l = Math.sqrt(x * x + y * y + z * z), most = b0 ? 9 : 22, cap = l > most ? most / l : 1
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
    if (!this.active) return
    if (this.settled) { if ((this.tick = (this.tick + 1) & 1023) & 3 || !this._stirred()) return; this.settled = false; this.calm = 0; this.t = Math.min(this.t, 1.1) }
    dt = Math.min(dt, 0.05)
    if ((this.onT -= dt) < 0) this.on = null
    this._floors(false); this._walls(dt); this._vehicles()
    // always the same step: corrections are divided by it, so a tiny one (slow motion, a very fast screen) would push the body further
    const n = Math.floor((this.rest += dt) / STEP), h = STEP
    this.rest -= n * STEP
    for (let i = 0; i < n; i++) { this._sub(h); this.t += h }
    let e = 0
    const { V, W } = this
    for (let i = 0; i < N * 3; i++) e = Math.max(e, Math.abs(V[i]), Math.abs(W[i]) * 0.12)
    this.calm = e < 0.09 ? this.calm + dt : 0
    if (this.calm > 0.3 || this.t > 8) this.settled = true
  }
}
