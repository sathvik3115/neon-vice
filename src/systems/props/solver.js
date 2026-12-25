// A small rigid-body solver for loose objects: boxes, cylinders and spheres that rest, slide, tumble and stack a
// little. Contacts are found as points and solved with sequential impulses; overlap is taken out by moving bodies
// apart, never by adding speed, so a pile cannot wind itself up. It knows nothing about the game: triangles,
// and sleeping neighbours come in through `env`.
export const BOX = 0, CYL = 1, BALL = 2
const SLOP = 0.006, SKIN = 0.02, ITER = 10
let ids = 1

export class Body {
  constructor({ shape = BOX, h = [0.25, 0.25, 0.25], mass = 5, friction = 0.6, bounce = 0.1, pts = null, floats = false } = {}) {
    this.id = ids++
    this.shape = shape
    this.hx = h[0]; this.hy = h[1]; this.hz = h[2]
    this.min = Math.min(h[0], h[1], h[2]); this.rad = Math.hypot(h[0], h[1], h[2])
    this.friction = friction; this.bounce = bounce; this.floats = floats
    this.x = this.y = this.z = 0
    this.qx = this.qy = this.qz = 0; this.qw = 1
    this.V = new Float64Array(6)      // vx..wz live here: the inner loop works on plain numbers
    this.R = new Float64Array(9); this.I = new Float64Array(6)
    this.asleep = true; this.still = 0; this.awakeT = 0; this.touch = 0
    this.fixed = false         // moved by the caller: cars, hands
    this.ax = this.ay = this.az = 0
    this.tri = null; this.nt = 0; this.cx0 = 1; this.cx1 = 0; this.cy0 = this.cy1 = this.cz0 = this.cz1 = 0
    if (pts) { this.pts = pts; for (let i = 0; i < pts.length; i += 3) this.rad = Math.max(this.rad, Math.hypot(pts[i], pts[i + 1], pts[i + 2])) } else if (shape === BOX) {
      this.pts = []
      for (let i = 0; i < 8; i++) this.pts.push(i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2])
    } else this.pts = null
    this.setMass(mass)
    this.turn()
  }
  get vx() { return this.V[0] } set vx(v) { this.V[0] = v }
  get vy() { return this.V[1] } set vy(v) { this.V[1] = v }
  get vz() { return this.V[2] } set vz(v) { this.V[2] = v }
  get wx() { return this.V[3] } set wx(v) { this.V[3] = v }
  get wy() { return this.V[4] } set wy(v) { this.V[4] = v }
  get wz() { return this.V[5] } set wz(v) { this.V[5] = v }
  setMass(m) {
    this.mass = m; this.im = 1 / m
    const { hx, hy, hz } = this
    if (this.shape === CYL) { this.jx = this.jz = m * (3 * hx * hx + 4 * hy * hy) / 12; this.jy = m * hx * hx / 2 } else if (this.shape === BALL) this.jx = this.jy = this.jz = 0.4 * m * hx * hx
    else { this.jx = m * (hy * hy + hz * hz) / 3; this.jy = m * (hx * hx + hz * hz) / 3; this.jz = m * (hx * hx + hy * hy) / 3 }
    // needles spin wildly on a coarse time step: keep the three axes within reach of each other
    const most = Math.max(this.jx, this.jy, this.jz) * 0.12
    this.jx = 1 / Math.max(this.jx, most); this.jy = 1 / Math.max(this.jy, most); this.jz = 1 / Math.max(this.jz, most)
  }
  // rotation matrix, world inertia and bounds from the quaternion
  turn() {
    const { qx: x, qy: y, qz: z, qw: w, R, I, jx, jy, jz, hx, hy, hz } = this
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y)
    R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x)
    R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y)
    if (this.fixed) I.fill(0)
    else {
      I[0] = R[0] * R[0] * jx + R[1] * R[1] * jy + R[2] * R[2] * jz
      I[1] = R[0] * R[3] * jx + R[1] * R[4] * jy + R[2] * R[5] * jz
      I[2] = R[0] * R[6] * jx + R[1] * R[7] * jy + R[2] * R[8] * jz
      I[3] = R[3] * R[3] * jx + R[4] * R[4] * jy + R[5] * R[5] * jz
      I[4] = R[3] * R[6] * jx + R[4] * R[7] * jy + R[5] * R[8] * jz
      I[5] = R[6] * R[6] * jx + R[7] * R[7] * jy + R[8] * R[8] * jz
    }
    this.ax = Math.abs(R[0]) * hx + Math.abs(R[1]) * hy + Math.abs(R[2]) * hz
    this.ay = Math.abs(R[3]) * hx + Math.abs(R[4]) * hy + Math.abs(R[5]) * hz
    this.az = Math.abs(R[6]) * hx + Math.abs(R[7]) * hy + Math.abs(R[8]) * hz
  }
  place(x, y, z, yaw = 0) { this.x = x; this.y = y; this.z = z; this.qx = this.qz = 0; this.qy = Math.sin(yaw / 2); this.qw = Math.cos(yaw / 2); this.turn(); return this }
  // push at a world point, in newton seconds
  push(px, py, pz, ix, iy, iz) {
    const { im, I } = this, rx = px - this.x, ry = py - this.y, rz = pz - this.z
    this.vx += ix * im; this.vy += iy * im; this.vz += iz * im
    const tx = ry * iz - rz * iy, ty = rz * ix - rx * iz, tz = rx * iy - ry * ix
    this.wx += I[0] * tx + I[1] * ty + I[2] * tz; this.wy += I[1] * tx + I[3] * ty + I[4] * tz; this.wz += I[2] * tx + I[4] * ty + I[5] * tz
  }
}

const STILL = new Float64Array(6)

class Contact {
  constructor() { this.rax = this.ray = this.raz = this.rbx = this.rby = this.rbz = 0; this.f = new Float64Array(57); this.A = this.B = STILL }
}

export class Solver {
  // env: { fetch(body, x0, y0, z0, x1, y1, z1) fills body.tri and body.nt; near(body, out) pushes sleeping neighbours; extra(body, solver) adds contacts of its own; wake(body, other); hit(body, other, speed, contact) }
  constructor(env, { gravity = 16 } = {}) {
    this.env = env; this.gravity = gravity
    this.awake = []
    this.pool = []; this.n = 0
    this.list = []
    this.water = 0
  }

  add(b) { if (b.asleep || !this.awake.includes(b)) { b.asleep = false; b.still = 0; b.awakeT = 0; if (!this.awake.includes(b)) this.awake.push(b) } return b }
  drop(b) { const i = this.awake.indexOf(b); if (i >= 0) { this.awake[i] = this.awake[this.awake.length - 1]; this.awake.pop() } }

  // b may be null: something that does not give way, moving with (sx, sy, sz). n points from b to a.
  contact(a, b, px, py, pz, nx, ny, nz, pen, friction, bounce, sx = 0, sy = 0, sz = 0, cap = Infinity) {
    const c = this.pool[this.n] || (this.pool[this.n] = new Contact())
    this.n++
    c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.nz = nz; c.pen = pen; c.mu = friction; c.sx = sx; c.sy = sy; c.sz = sz; c.cap = cap; c.px = px; c.py = py; c.pz = pz
    c.rax = px - a.x; c.ray = py - a.y; c.raz = pz - a.z
    if (b) { c.rbx = px - b.x; c.rby = py - b.y; c.rbz = pz - b.z }
    c.jn = c.j1 = c.j2 = 0
    let ux, uy, uz
    if (Math.abs(ny) > 0.7) { const l = 1 / Math.hypot(ny, nz); ux = 0; uy = nz * l; uz = -ny * l } else { const l = 1 / Math.hypot(nx, nz); ux = nz * l; uy = 0; uz = -nx * l }
    c.ux = ux; c.uy = uy; c.uz = uz
    c.wx = ny * uz - nz * uy; c.wy = nz * ux - nx * uz; c.wz = nx * uy - ny * ux
    c.A = a.V; c.B = b ? b.V : STILL
    row(c, 0, nx, ny, nz); row(c, 19, ux, uy, uz); row(c, 38, c.wx, c.wy, c.wz)
    const v = speed(c.f, 0, c.A, c.B)
    c.v0 = v
    c.goal = v < -1.2 ? -v * bounce : pen < 0 ? pen / this.h : 0
    return c
  }

  step(h) {
    const { awake, env } = this
    this.h = h
    this.n = 0
    const g = this.gravity * h
    for (const a of awake) {
      if (!a.fixed) {
        a.vy -= g
        if (a.y - a.ay < this.water && a.y < this.water + a.ay) this._swim(a, h)
        const calm = a.vx * a.vx + a.vy * a.vy + a.vz * a.vz < 0.03 && a.touch > 0
        const kl = 1 - Math.min(0.5, (calm ? 3 : 0.05) * h), ka = 1 - Math.min(0.5, (calm ? 5 : a.shape && a.touch ? 0.9 : 0.35) * h)
        a.vx *= kl; a.vz *= kl; a.wx *= ka; a.wy *= ka; a.wz *= ka
      }
      a.turn()
      a.touch = 0
    }
    for (let i = 0; i < awake.length; i++) {
      const a = awake[i]
      if (!a.fixed) this._world(a, h)
      if (a.ghost) continue
      for (let j = i + 1; j < awake.length; j++) { const b = awake[j]; if (!(a.fixed && b.fixed) && !b.ghost && boxesMeet(a, b, 0.02)) this._pair(a, b) }
      this.list.length = 0
      env.near?.(a, this.list)
      for (const b of this.list) if (b.asleep && boxesMeet(a, b, 0.02)) this._pair(a, b)
      if (!a.fixed) env.extra?.(a, this)
    }
    const { pool } = this
    // a contact the other side did not survive (hit returns true) holds nothing back
    for (let i = 0; i < this.n; i++) { const c = pool[i]; if (c.v0 < -0.6 && env.hit?.(c.a, c.b, -c.v0, c)) { pool[i--] = pool[--this.n]; pool[this.n] = c } }
    const n = this.n
    // friction in every other pass; a big heap gets fewer passes, nobody can tell there
    for (let k = 0, e = n > 90 ? ITER - 2 : ITER; k < e; k++) for (let i = 0; i < n; i++) solve(pool[i], k & 1)
    // knocked hard enough, a sleeper joins in from the next step on
    for (let i = 0; i < n; i++) {
      const c = pool[i], b = c.b
      c.a.touch++
      if (!b) continue
      b.touch++
      if (b.asleep && !b.fixed && (c.jn * b.im > 0.35 || c.v0 < -0.5 && c.jn > 0)) { c.woke = true; env.wake?.(b, c) } else c.woke = false
    }
    for (let i = 0; i < n; i++) { const c = pool[i]; if (c.woke && c.b && !c.b.asleep) { c.b.push(c.px, c.py, c.pz, -c.nx * c.jn, -c.ny * c.jn, -c.nz * c.jn) } c.woke = false }
    this._apart()
    for (let i = awake.length - 1; i >= 0; i--) { const a = awake[i]; if (!a.fixed) this._move(a, h) }
  }

  _swim(a, h) {
    const deep = Math.min(1, (this.water - (a.y - a.ay)) / (2 * a.ay))
    if (a.floats) a.vy += this.gravity * h * deep * 2
    else a.vy += this.gravity * h * deep * 0.6
    const k = 1 - Math.min(0.6, 2.4 * h * deep)
    a.vx *= k; a.vy *= k; a.vz *= k; a.wx *= k; a.wy *= k; a.wz *= k
  }

  // corners, rims and a small core against the triangles around the body
  _world(a, h) {
    const m = 0.05, ex = a.pts ? Math.max(a.rad, 0) : a.ax, ey = a.pts ? a.rad : a.ay, ez = a.pts ? a.rad : a.az
    const x0 = a.x - ex - m, x1 = a.x + ex + m, y0 = a.y - ey - m, y1 = a.y + ey + m, z0 = a.z - ez - m, z1 = a.z + ez + m
    if (x0 < a.cx0 || x1 > a.cx1 || y0 < a.cy0 || y1 > a.cy1 || z0 < a.cz0 || z1 > a.cz1) {
      const s = 0.35, t = 0.14
      a.cx0 = x0 - s + Math.min(0, a.vx * t); a.cx1 = x1 + s + Math.max(0, a.vx * t)
      a.cy0 = y0 - s + Math.min(0, a.vy * t); a.cy1 = y1 + s + Math.max(0, a.vy * t)
      a.cz0 = z0 - s + Math.min(0, a.vz * t); a.cz1 = z1 + s + Math.max(0, a.vz * t)
      this.env.fetch(a, a.cx0, a.cy0, a.cz0, a.cx1, a.cy1, a.cz1)
    }
    const T = a.tri, R = a.R, P = a.pts, deep = (P && P.length > 24 ? 0.5 : Math.min(0.3, a.min + 0.05)) + Math.hypot(a.vx, a.vy, a.vz) * h
    for (let i = 0, e = a.nt * 12; i < e; i += 12) {
      // the triangle's normal is turned to the side the body's centre is on
      let nx = T[i + 9], ny = T[i + 10], nz = T[i + 11]
      const sc = (a.x - T[i]) * nx + (a.y - T[i + 1]) * ny + (a.z - T[i + 2]) * nz
      if (sc < 0) { nx = -nx; ny = -ny; nz = -nz }
      const d0 = Math.abs(sc)
      if (d0 > a.rad + SKIN) continue
      if (a.shape === BALL) {
        near(T, i, a.x, a.y, a.z)
        const dx = a.x - _n[0], dy = a.y - _n[1], dz = a.z - _n[2], d = Math.hypot(dx, dy, dz)
        if (d < a.hx + SKIN && d > 1e-5) this.contact(a, null, _n[0], _n[1], _n[2], dx / d, dy / d, dz / d, a.hx - d, a.friction, a.bounce)
        continue
      }
      if (P) {
        for (let k = 0; k < P.length; k += 3) {
          const px = P[k], py = P[k + 1], pz = P[k + 2]
          this._point(a, T, i, a.x + R[0] * px + R[1] * py + R[2] * pz, a.y + R[3] * px + R[4] * py + R[5] * pz, a.z + R[6] * px + R[7] * py + R[8] * pz, nx, ny, nz, deep)
        }
      } else {
        const ax = R[1], ay = R[4], az = R[7], f = nx * ax + ny * ay + nz * az
        let ux = -(nx - f * ax), uy = -(ny - f * ay), uz = -(nz - f * az)
        const l = Math.hypot(ux, uy, uz)
        for (let s = -1; s <= 1; s += 2) {
          if (l < 0.99 && s * f > 0) continue      // the far end cannot touch
          const cx = a.x + ax * a.hy * s, cy = a.y + ay * a.hy * s, cz = a.z + az * a.hy * s
          if (l > 0.02) { const q = a.hx / l; this._point(a, T, i, cx + ux * q, cy + uy * q, cz + uz * q, nx, ny, nz, deep) }
          if (l < 0.3) for (let k = 0; k < 4; k++) { const u = k & 1 ? 0 : a.hx * (k < 2 ? 1 : -1), v = k & 1 ? a.hx * (k < 2 ? 1 : -1) : 0; this._point(a, T, i, cx + R[0] * u + R[2] * v, cy + R[3] * u + R[5] * v, cz + R[6] * u + R[8] * v, nx, ny, nz, deep) }
        }
      }
      this._core(a, T, i)
    }
  }

  _point(a, T, i, x, y, z, nx, ny, nz, deep) {
    const d = (x - T[i]) * nx + (y - T[i + 1]) * ny + (z - T[i + 2]) * nz
    if (d > SKIN || d < -deep || !inside(T, i, x, y, z)) return
    this.contact(a, null, x - nx * d * 0.5, y - ny * d * 0.5, z - nz * d * 0.5, nx, ny, nz, -d, a.friction, a.bounce)
  }

  // edges and corners of the world poking into a face: a row of small spheres down the longest axis
  _core(a, T, i) {
    const r = a.min * 0.92, long = a.hx > a.hy && a.hx > a.hz ? 0 : a.hy > a.hz ? 1 : 2, len = long === 0 ? a.hx : long === 1 ? a.hy : a.hz
    const n = a.pts && a.pts.length !== 24 ? 1 : Math.min(3, Math.round(len / a.min)), R = a.R
    for (let k = 0; k < n; k++) {
      const o = n === 1 ? 0 : (k / (n - 1) * 2 - 1) * (len - a.min), x = a.x + R[long] * o, y = a.y + R[3 + long] * o, z = a.z + R[6 + long] * o
      if (!near(T, i, x, y, z)) continue
      const dx = x - _n[0], dy = y - _n[1], dz = z - _n[2], d = Math.hypot(dx, dy, dz)
      if (d < r && d > 1e-4) this.contact(a, null, _n[0], _n[1], _n[2], dx / d, dy / d, dz / d, r - d, a.friction, a.bounce)
    }
  }

  _pair(a, b) {
    if (a.skip === b || b.skip === a) return
    const mu = Math.sqrt(a.friction * b.friction), e = Math.max(a.bounce, b.bounce) * 0.7
    if (a.shape === BALL || b.shape === BALL) return this._ball(a, b, mu, e)
    collide(a, b, this, mu, e)
  }

  _ball(a, b, mu, e) {
    if (a.shape !== BALL) { const t = a; a = b; b = t }
    const R = b.R, dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z
    if (b.shape === BALL) { const d = Math.hypot(dx, dy, dz) || 1, r = a.hx + b.hx; if (d < r) this.contact(a, b, b.x + dx / d * b.hx, b.y + dy / d * b.hx, b.z + dz / d * b.hx, dx / d, dy / d, dz / d, r - d, mu, e); return }
    const lx = R[0] * dx + R[3] * dy + R[6] * dz, ly = R[1] * dx + R[4] * dy + R[7] * dz, lz = R[2] * dx + R[5] * dy + R[8] * dz
    const cx = clamp(lx, b.hx), cy = clamp(ly, b.hy), cz = clamp(lz, b.hz)
    let x = lx - cx, y = ly - cy, z = lz - cz
    const d = Math.hypot(x, y, z)
    if (d > a.hx || d < 1e-5) return
    x /= d; y /= d; z /= d
    this.contact(a, b, b.x + R[0] * cx + R[1] * cy + R[2] * cz, b.y + R[3] * cx + R[4] * cy + R[5] * cz, b.z + R[6] * cx + R[7] * cy + R[8] * cz, R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z, a.hx - d, mu, e)
  }

  // take overlap out by shifting bodies, each contact counting what earlier ones already did
  _apart() {
    const { pool, n } = this
    for (const a of this.awake) a.sx = a.sy = a.sz = 0
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
      const c = pool[i], a = c.a, b = c.b, mb = b && !b.asleep && !b.fixed ? b.im : 0, ma = a.fixed ? 0 : a.im
      if (!(ma + mb)) continue
      let d = c.pen - SLOP - (a.sx * c.nx + a.sy * c.ny + a.sz * c.nz)
      if (mb) d += b.sx * c.nx + b.sy * c.ny + b.sz * c.nz
      if (d <= 0) continue
      d = Math.min(d * 0.35, 0.12) / (ma + mb)
      if (ma) { a.sx += c.nx * d * ma; a.sy += c.ny * d * ma; a.sz += c.nz * d * ma }
      if (mb) { b.sx -= c.nx * d * mb; b.sy -= c.ny * d * mb; b.sz -= c.nz * d * mb }
    }
  }

  _move(a, h) {
    const v = Math.hypot(a.vx, a.vy, a.vz), w = Math.hypot(a.wx, a.wy, a.wz)
    if (!(v < 60) || !(w < 200)) { const k = v < 1e4 ? 50 / v : 0; a.vx *= k; a.vy *= k; a.vz *= k; if (!Number.isFinite(a.vx + a.vy + a.vz)) a.vx = a.vy = a.vz = 0; if (!Number.isFinite(w)) a.wx = a.wy = a.wz = 0 }
    if (w > 22) { const k = 22 / w; a.wx *= k; a.wy *= k; a.wz *= k }
    let dx = a.vx * h + (a.sx || 0), dy = a.vy * h + (a.sy || 0), dz = a.vz * h + (a.sz || 0)
    // the centre never crosses a surface, however hard it is pushed: past that point up and down would trade places
    const T = a.tri
    let t = 1
    for (let i = 0, e = T ? a.nt * 12 : 0; i < e; i += 12) {
      const nx = T[i + 9], ny = T[i + 10], nz = T[i + 11], s0 = (a.x - T[i]) * nx + (a.y - T[i + 1]) * ny + (a.z - T[i + 2]) * nz, dn = dx * nx + dy * ny + dz * nz, keep = a.min * 0.45
      const d = Math.abs(s0), into = s0 > 0 ? -dn : dn
      if (into <= 0 || into < d - keep) continue
      const u = Math.max(0, (d - keep) / into)
      if (u < t && inside(T, i, a.x + dx * u, a.y + dy * u, a.z + dz * u)) t = u
    }
    a.x += dx * t; a.y += dy * t; a.z += dz * t
    const { qx, qy, qz, qw } = a, k = h * 0.5
    a.qx += k * (a.wx * qw + a.wy * qz - a.wz * qy); a.qy += k * (a.wy * qw + a.wz * qx - a.wx * qz); a.qz += k * (a.wz * qw + a.wx * qy - a.wy * qx); a.qw -= k * (a.wx * qx + a.wy * qy + a.wz * qz)
    const l = 1 / Math.hypot(a.qx, a.qy, a.qz, a.qw)
    a.qx *= l; a.qy *= l; a.qz *= l; a.qw *= l
    // rest
    a.awakeT += h
    const e = v * v + w * w * a.min * a.min
    if ((a.touch > 0 || a.floats && a.y < 0.4) && e < Math.min(0.12, 0.02 + Math.max(0, a.awakeT - 1.2) * 0.03)) a.still += h; else a.still = Math.max(0, a.still - h * 2)
  }
}

const clamp = (v, m) => (v < -m ? -m : v > m ? m : v)
const boxesMeet = (a, b, m) => Math.abs(a.x - b.x) < a.ax + b.ax + m && Math.abs(a.y - b.y) < a.ay + b.ay + m && Math.abs(a.z - b.z) < a.az + b.az + m

// ---- one row of the constraint, 19 numbers: direction, lever arms of a and b, the change of velocity of each per
// unit of push (linear with the mass in it), the effective mass, and the speed of the surface itself
function row(c, o, nx, ny, nz) {
  const f = c.f, a = c.a, b = c.b, I = a.I, ma = a.im
  let x = c.ray * nz - c.raz * ny, y = c.raz * nx - c.rax * nz, z = c.rax * ny - c.ray * nx
  f[o] = nx; f[o + 1] = ny; f[o + 2] = nz
  f[o + 3] = x; f[o + 4] = y; f[o + 5] = z
  let ex = I[0] * x + I[1] * y + I[2] * z, ey = I[1] * x + I[3] * y + I[4] * z, ez = I[2] * x + I[4] * y + I[5] * z
  let k = ma + x * ex + y * ey + z * ez
  f[o + 9] = ex; f[o + 10] = ey; f[o + 11] = ez; f[o + 15] = ma
  if (b) {
    x = c.rby * nz - c.rbz * ny; y = c.rbz * nx - c.rbx * nz; z = c.rbx * ny - c.rby * nx
    f[o + 6] = x; f[o + 7] = y; f[o + 8] = z
  } else f[o + 6] = f[o + 7] = f[o + 8] = 0
  if (b && !(b.asleep && !b.fixed)) {
    const J = b.I
    ex = J[0] * x + J[1] * y + J[2] * z; ey = J[1] * x + J[3] * y + J[4] * z; ez = J[2] * x + J[4] * y + J[5] * z
    f[o + 12] = ex; f[o + 13] = ey; f[o + 14] = ez; f[o + 16] = b.im
    k += b.im + x * ex + y * ey + z * ez
  } else f[o + 12] = f[o + 13] = f[o + 14] = f[o + 16] = 0
  f[o + 17] = k > 1e-9 ? 1 / k : 0
  f[o + 18] = c.sx * nx + c.sy * ny + c.sz * nz
}
function speed(f, o, A, B) {
  return f[o] * (A[0] - B[0]) + f[o + 1] * (A[1] - B[1]) + f[o + 2] * (A[2] - B[2]) + f[o + 3] * A[3] + f[o + 4] * A[4] + f[o + 5] * A[5] - f[o + 6] * B[3] - f[o + 7] * B[4] - f[o + 8] * B[5] - f[o + 18]
}
function kick(f, o, A, B, j) {
  const p = j * f[o + 15], q = j * f[o + 16], x = f[o], y = f[o + 1], z = f[o + 2]
  A[0] += x * p; A[1] += y * p; A[2] += z * p; A[3] += f[o + 9] * j; A[4] += f[o + 10] * j; A[5] += f[o + 11] * j
  if (q === 0) return
  B[0] -= x * q; B[1] -= y * q; B[2] -= z * q; B[3] -= f[o + 12] * j; B[4] -= f[o + 13] * j; B[5] -= f[o + 14] * j
}
function solve(c, rub) {
  const f = c.f, A = c.A, B = c.B
  let old = c.jn, now = old + (c.goal - speed(f, 0, A, B)) * f[17]
  now = now < 0 ? 0 : now > c.cap ? c.cap : now
  if (now !== old) { c.jn = now; kick(f, 0, A, B, now - old) }
  if (!rub) return
  const m = c.mu * now
  old = c.j1; now = clamp(old - speed(f, 19, A, B) * f[36], m)
  if (now !== old) { c.j1 = now; kick(f, 19, A, B, now - old) }
  old = c.j2; now = clamp(old - speed(f, 38, A, B) * f[55], m)
  if (now !== old) { c.j2 = now; kick(f, 38, A, B, now - old) }
}

// ---- triangles -------------------------------------------------------------------------------------------------
function inside(T, i, x, y, z) {
  const nx = T[i + 9], ny = T[i + 10], nz = T[i + 11]
  for (let k = 0; k < 3; k++) {
    const p = i + k * 3, q = i + (k === 2 ? 0 : k + 1) * 3
    const ex = T[q] - T[p], ey = T[q + 1] - T[p + 1], ez = T[q + 2] - T[p + 2], dx = x - T[p], dy = y - T[p + 1], dz = z - T[p + 2]
    if ((ey * dz - ez * dy) * nx + (ez * dx - ex * dz) * ny + (ex * dy - ey * dx) * nz < -1e-3 * (Math.abs(ex) + Math.abs(ey) + Math.abs(ez))) return false
  }
  return true
}
// closest point of a triangle into _n; false when that lies inside the face (faces are handled by the corners)
const _n = [0, 0, 0]
function near(T, i, x, y, z) {
  const ax = T[i], ay = T[i + 1], az = T[i + 2], bx = T[i + 3] - ax, by = T[i + 4] - ay, bz = T[i + 5] - az, cx = T[i + 6] - ax, cy = T[i + 7] - ay, cz = T[i + 8] - az
  const px = x - ax, py = y - ay, pz = z - az
  const d1 = bx * px + by * py + bz * pz, d2 = cx * px + cy * py + cz * pz, bb = bx * bx + by * by + bz * bz, bc = bx * cx + by * cy + bz * cz, cc = cx * cx + cy * cy + cz * cz
  const den = bb * cc - bc * bc
  let u = 0, v = 0, face = false
  if (den > 1e-12) { u = (cc * d1 - bc * d2) / den; v = (bb * d2 - bc * d1) / den; face = u >= 0 && v >= 0 && u + v <= 1 }
  if (!face) {
    // best of the three edges
    let best = Infinity, bu = 0, bv = 0
    const at = (s, t) => { const ex = px - bx * s - cx * t, ey = py - by * s - cy * t, ez = pz - bz * s - cz * t, d = ex * ex + ey * ey + ez * ez; if (d < best) { best = d; bu = s; bv = t } }
    at(bb > 1e-12 ? unit(d1 / bb) : 0, 0)
    at(0, cc > 1e-12 ? unit(d2 / cc) : 0)
    const gg = bb - 2 * bc + cc, t = gg > 1e-12 ? unit((d2 - d1 - bc + bb) / gg) : 0
    at(1 - t, t)
    u = bu; v = bv
  }
  _n[0] = ax + bx * u + cx * v; _n[1] = ay + by * u + cy * v; _n[2] = az + bz * u + cz * v
  return !face
}
const unit = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

// ---- box against box: separating axes, then clip the touching faces ------------------------------------------------
const C = new Float64Array(9), D = new Float64Array(9), H = [0, 0, 0], K = [0, 0, 0], TT = [0, 0, 0], TB = [0, 0, 0]
let V = new Float64Array(48), W = new Float64Array(48)
function collide(a, b, out, mu, e) {
  const Ra = a.R, Rb = b.R, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  H[0] = a.hx; H[1] = a.hy; H[2] = a.hz; K[0] = b.hx; K[1] = b.hy; K[2] = b.hz
  let par = false
  for (let i = 0; i < 3; i++) {
    TT[i] = Ra[i] * dx + Ra[3 + i] * dy + Ra[6 + i] * dz
    TB[i] = Rb[i] * dx + Rb[3 + i] * dy + Rb[6 + i] * dz
    for (let j = 0; j < 3; j++) { const v = Ra[i] * Rb[j] + Ra[3 + i] * Rb[3 + j] + Ra[6 + i] * Rb[6 + j]; C[i * 3 + j] = v; D[i * 3 + j] = Math.abs(v) + 1e-6; if (Math.abs(v) > 0.998) par = true }
  }
  let best = -Infinity, axis = -1
  for (let i = 0; i < 3; i++) { const s = Math.abs(TT[i]) - H[i] - K[0] * D[i * 3] - K[1] * D[i * 3 + 1] - K[2] * D[i * 3 + 2]; if (s > 0) return; if (s > best) { best = s; axis = i } }
  for (let i = 0; i < 3; i++) { const s = Math.abs(TB[i]) - K[i] - H[0] * D[i] - H[1] * D[3 + i] - H[2] * D[6 + i]; if (s > 0) return; if (s > best + 0.002) { best = s; axis = 3 + i } }
  let eb = -Infinity, ei = -1
  if (!par) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3
    const l = Math.sqrt(Math.max(0, 1 - C[i * 3 + j] ** 2))
    if (l < 0.05) continue
    const s = (Math.abs(TT[i2] * C[i1 * 3 + j] - TT[i1] * C[i2 * 3 + j]) - H[i1] * D[i2 * 3 + j] - H[i2] * D[i1 * 3 + j] - K[j1] * D[i * 3 + j2] - K[j2] * D[i * 3 + j1]) / l
    if (s > 0) return
    if (s > eb) { eb = s; ei = i * 3 + j }
  }
  if (ei >= 0 && eb > best * 0.9 + 0.006) return edges(a, b, ei, -eb, out, mu, e)
  // reference face
  const flip = axis > 2, A = flip ? b : a, B = flip ? a : b, R = A.R, S = B.R, ax = axis % 3
  const h = [A.hx, A.hy, A.hz], k = [B.hx, B.hy, B.hz]
  const ex = B.x - A.x, ey = B.y - A.y, ez = B.z - A.z
  const sg = R[ax] * ex + R[3 + ax] * ey + R[6 + ax] * ez < 0 ? -1 : 1
  const nx = R[ax] * sg, ny = R[3 + ax] * sg, nz = R[6 + ax] * sg
  // the face of the other box that looks at it
  let f = 0, fm = 0
  for (let i = 0; i < 3; i++) { const v = S[i] * nx + S[3 + i] * ny + S[6 + i] * nz; if (Math.abs(v) > Math.abs(fm)) { fm = v; f = i } }
  const f1 = (f + 1) % 3, f2 = (f + 2) % 3, fs = fm > 0 ? -1 : 1
  let n = 0
  for (const [p, q] of QUAD) {
    const u = p * k[f1], v = q * k[f2], w = fs * k[f]
    V[n++] = B.x + S[f] * w + S[f1] * u + S[f2] * v - A.x; V[n++] = B.y + S[3 + f] * w + S[3 + f1] * u + S[3 + f2] * v - A.y; V[n++] = B.z + S[6 + f] * w + S[6 + f1] * u + S[6 + f2] * v - A.z
  }
  n = 4
  for (let s = 1; s < 3; s++) for (let q = -1; q <= 1; q += 2) {
    const t = (ax + s) % 3, px = R[t] * q, py = R[3 + t] * q, pz = R[6 + t] * q, lim = h[t]
    let m = 0
    for (let i = 0; i < n; i++) {
      const p = i * 3, r = (i + 1) % n * 3
      const d0 = V[p] * px + V[p + 1] * py + V[p + 2] * pz - lim, d1 = V[r] * px + V[r + 1] * py + V[r + 2] * pz - lim
      if (d0 <= 0) { W[m++] = V[p]; W[m++] = V[p + 1]; W[m++] = V[p + 2] }
      if (d0 * d1 < 0) { const u = d0 / (d0 - d1); W[m++] = V[p] + (V[r] - V[p]) * u; W[m++] = V[p + 1] + (V[r + 1] - V[p + 1]) * u; W[m++] = V[p + 2] + (V[r + 2] - V[p + 2]) * u }
    }
    const x = V; V = W; W = x
    n = m / 3
    if (!n) return
  }
  const g = flip ? 1 : -1      // contact normals point from b to a
  for (let i = 0; i < n; i++) {
    const p = i * 3, d = V[p] * nx + V[p + 1] * ny + V[p + 2] * nz - h[ax]
    if (d < 0) out.contact(a, b, A.x + V[p] - nx * d * 0.5, A.y + V[p + 1] - ny * d * 0.5, A.z + V[p + 2] - nz * d * 0.5, nx * g, ny * g, nz * g, -d, mu, e)
  }
}
const QUAD = [[1, 1], [-1, 1], [-1, -1], [1, -1]]

function edges(a, b, code, pen, out, mu, e) {
  const i = Math.floor(code / 3), j = code % 3, R = a.R, S = b.R
  const ux = R[i], uy = R[3 + i], uz = R[6 + i], vx = S[j], vy = S[3 + j], vz = S[6 + j]
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const l = 1 / Math.hypot(nx, ny, nz)
  nx *= l; ny *= l; nz *= l
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  if (nx * dx + ny * dy + nz * dz < 0) { nx = -nx; ny = -ny; nz = -nz }
  let px = 0, py = 0, pz = 0, qx = dx, qy = dy, qz = dz
  const h = [a.hx, a.hy, a.hz], k = [b.hx, b.hy, b.hz]
  for (let t = 0; t < 3; t++) {
    if (t !== i) { const s = (R[t] * nx + R[3 + t] * ny + R[6 + t] * nz > 0 ? 1 : -1) * h[t]; px += R[t] * s; py += R[3 + t] * s; pz += R[6 + t] * s }
    if (t !== j) { const s = (S[t] * nx + S[3 + t] * ny + S[6 + t] * nz > 0 ? -1 : 1) * k[t]; qx += S[t] * s; qy += S[3 + t] * s; qz += S[6 + t] * s }
  }
  const rx = qx - px, ry = qy - py, rz = qz - pz, uv = ux * vx + uy * vy + uz * vz, ur = ux * rx + uy * ry + uz * rz, vr = vx * rx + vy * ry + vz * rz, den = 1 - uv * uv
  const s = clamp((ur - uv * vr) / den, h[i]), t = clamp((uv * ur - vr) / den, k[j])
  const cx = a.x + (px + ux * s + qx + vx * t) / 2, cy = a.y + (py + uy * s + qy + vy * t) / 2, cz = a.z + (pz + uz * s + qz + vz * t) / 2
  out.contact(a, b, cx, cy, cz, -nx, -ny, -nz, pen, mu, e)
}
