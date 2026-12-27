// The solver for everything loose and everything on wheels: boxes, cylinders, balls and cars that rest, slide, tumble, stack
// and crash. Contacts are found as points, up to one step ahead so that nothing fast passes through, and solved with
// sequential impulses; overlap is taken out by moving bodies apart, never by adding speed, so a pile cannot wind itself
// up. It knows nothing about the game: triangles and sleeping neighbours come in through `env`, touching goes out
// through contacts.js.
import { BALL, CYL } from './body.js'
import { GRAVITY } from './clock.js'
import { MATERIALS, ofSurface } from './materials.js'

export { Body, BOX, CYL, BALL } from './body.js'
const SLOP = 0.006, SKIN = 0.02, ITER = 10

const STILL = new Float64Array(6)

class Contact {
  constructor() { this.surf = 0; this.matB = null; this.who = null; this.slide = 0; this.rax = this.ray = this.raz = this.rbx = this.rby = this.rbz = 0; this.f = new Float64Array(57); this.A = this.B = STILL }
}

export class Solver {
  // env: { fetch(body, x0, y0, z0, x1, y1, z1) fills body.tri, body.ts (surface of each) and body.nt; near(body, out) pushes
  // sleeping neighbours; extra(body, solver) adds contacts of its own; wake(body, contact); hit(body, other, speed, contact),
  // true when the other side did not survive it; stir(car, sleeping car) } ; contacts: contacts.js
  constructor(env, { gravity = GRAVITY, contacts = null } = {}) {
    this.env = env; this.gravity = gravity; this.contacts = contacts
    this.awake = []            // loose things in motion
    this.cars = []             // cars in motion, or moved by somebody else (fixed)
    this.all = []
    this.pool = []; this.n = 0
    this.list = []
    this.water = 0
    this.ground = 0
  }

  add(b) { if (b.asleep || !this.awake.includes(b)) { b.asleep = false; b.still = 0; b.awakeT = 0; b.keep(); if (!this.awake.includes(b)) this.awake.push(b) } return b }
  drop(b) { const l = b.car ? this.cars : this.awake, i = l.indexOf(b); if (i >= 0) { l[i] = l[l.length - 1]; l.pop() } }

  // b may be null: something that does not give way, moving with (sx, sy, sz). n points from b to a.
  contact(a, b, px, py, pz, nx, ny, nz, pen, friction, bounce, sx = 0, sy = 0, sz = 0, cap = Infinity, surf = 0) {
    const c = this.pool[this.n] || (this.pool[this.n] = new Contact())
    this.n++
    c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.nz = nz; c.pen = pen; c.mu = friction; c.sx = sx; c.sy = sy; c.sz = sz; c.cap = cap; c.px = px; c.py = py; c.pz = pz
    c.rax = px - a.x; c.ray = py - a.y; c.raz = pz - a.z
    if (b) { c.rbx = px - b.x; c.rby = py - b.y; c.rbz = pz - b.z }
    c.jn = c.j1 = c.j2 = 0; c.surf = surf; c.matB = c.who = null
    let ux, uy, uz
    if (Math.abs(ny) > 0.7) { const l = 1 / Math.hypot(ny, nz); ux = 0; uy = nz * l; uz = -ny * l } else { const l = 1 / Math.hypot(nx, nz); ux = nz * l; uy = 0; uz = -nx * l }
    c.ux = ux; c.uy = uy; c.uz = uz
    c.wx = ny * uz - nz * uy; c.wy = nz * ux - nx * uz; c.wz = nx * uy - ny * ux
    c.A = a.V; c.B = b ? b.V : STILL
    row(c, 0, nx, ny, nz); row(c, 19, ux, uy, uz); row(c, 38, c.wx, c.wy, c.wz)
    const v = speed(c.f, 0, c.A, c.B)
    c.v0 = v
    // still apart: it may come as close as it is, unless it arrives within this step
    c.goal = pen < 0 && -v * this.h <= -pen ? pen / this.h : v < -1.2 ? -v * bounce : 0
    c.slide = Math.hypot(speed(c.f, 19, c.A, c.B), speed(c.f, 38, c.A, c.B))
    return c
  }

  step(h) {
    const { awake, cars, env, all } = this
    this.h = h
    this.n = 0
    const g = this.gravity * h
    all.length = 0
    for (const c of cars) all.push(c)
    for (const a of awake) all.push(a)
    for (const a of all) a.keep()
    for (const c of cars) if (c.drive) c.drive(h)       // wheels, engine and its own weight (car.js)
    for (const a of awake) {
      if (!a.fixed) {
        a.vy -= g
        if (a.y - a.ay < this.water && a.y < this.water + a.ay) this._swim(a, h); else a.wet = false
        const calm = a.vx * a.vx + a.vy * a.vy + a.vz * a.vz < 0.03 && a.touch > 0
        const kl = 1 - Math.min(0.5, (calm ? 3 : 0.05) * h), ka = 1 - Math.min(0.5, (calm ? 5 : a.shape && a.touch ? 0.9 : 0.35) * h)
        a.vx *= kl; a.vz *= kl; a.wx *= ka; a.wy *= ka; a.wz *= ka
      }
    }
    for (const a of all) { a.turn(); a.touch = 0 }
    for (let i = 0; i < all.length; i++) {
      const a = all[i]
      if (!a.fixed && !a.echo) { if (a.hull) this._hull(a, h); else this._world(a, h) }
      if (a.ghost) continue
      const va = Math.abs(a.V[0]) + Math.abs(a.V[1]) + Math.abs(a.V[2])
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j]
        if (a.fixed && b.fixed || b.ghost) continue
        if (!boxesMeet(a, b, 0.02 + (va + Math.abs(b.V[0]) + Math.abs(b.V[1]) + Math.abs(b.V[2])) * h)) continue
        // a car on rails becomes a real one before anything heavy reaches it
        if (a.car && b.car) { if (b.fixed) env.stir?.(b, a); else if (a.fixed) env.stir?.(a, b) }
        this._pair(a, b)
      }
      this.list.length = 0
      env.near?.(a, this.list)
      for (const b of this.list) if (b.asleep && boxesMeet(a, b, 0.02 + va * h)) { if (a.car && b.car) env.stir?.(b, a); this._pair(a, b) }
      if (!a.fixed && !a.car) env.extra?.(a, this)
    }
    const { pool } = this
    // a contact the other side did not survive (hit returns true) holds nothing back
    for (let i = 0; i < this.n; i++) { const c = pool[i]; if (c.v0 < -0.6 && !c.a.car && -c.v0 * h > -c.pen && env.hit?.(c.a, c.b, -c.v0, c)) { pool[i--] = pool[--this.n]; pool[this.n] = c } }
    const n = this.n
    // friction in every other pass; a big heap gets fewer passes, nobody can tell there
    for (let k = 0, e = n > 90 ? ITER - 2 : ITER; k < e; k++) for (let i = 0; i < n; i++) solve(pool[i], k & 1)
    // knocked hard enough, a sleeper joins in from the next step on
    for (let i = 0; i < n; i++) {
      const c = pool[i], b = c.b
      if (c.jn > 0 || c.pen > -SKIN) { c.a.touch++; if (b) b.touch++ }
      c.woke = false
      // (nv-peds) every point of a blow counts, not only the one that woke it: `fresh` = was asleep when this loop began
      if (b && !b.fixed && (b.asleep || b.fresh) && c.jn > 0 && (b.fresh || c.jn * b.im > 0.35 || c.v0 < -0.5)) { c.woke = true; if (b.asleep) env.wake?.(b, c); if (!b.asleep) b.fresh = true }
    }
    for (let i = 0; i < n; i++) { const c = pool[i]; if (c.woke && c.b && !c.b.asleep) c.b.push(c.px, c.py, c.pz, -c.nx * c.jn, -c.ny * c.jn, -c.nz * c.jn); c.woke = false }
    for (let i = 0; i < n; i++) if (pool[i].b) pool[i].b.fresh = false
    if (this.contacts) this._report(n)
    this._apart()
    for (const a of all) if (!a.fixed && !a.asleep) { if (a.echo) this._echo(a, h); else this._move(a, h) }
  }

  // tell what touched: blows, rubbing and rolling; lying still is not news
  _report(n) {
    for (let i = 0; i < n; i++) {
      const c = this.pool[i], a = c.a, b = c.b
      if (!(c.jn > 0)) continue
      const v = Math.max(0, -c.v0), roll = v < 0.9 && a.shape && c.slide < 0.6 && Math.hypot(a.V[3], a.V[4], a.V[5]) * a.hx > 0.8
      if (v < 0.5 && c.slide < 0.7 && !roll) continue
      this.contacts.add(a, c.who || b, a.mat, c.matB || (b ? b.mat : ofSurface(c.surf)), c.px, c.py, c.pz, c.nx, c.ny, c.nz, v, roll ? Math.hypot(a.V[0], a.V[1], a.V[2]) : c.slide, c.jn, roll)
    }
  }

  _swim(a, h) {
    if (!a.wet) { a.wet = true; if (a.V[1] < -1) this.contacts?.emit({ kind: 'splash', a, matB: 'water', pos: { x: a.x, y: this.water, z: a.z }, speed: -a.V[1], impulse: -a.V[1] * a.mass * 0.5 }) }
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
    const fast = Math.abs(a.vx) + Math.abs(a.vy) + Math.abs(a.vz)
    this.lead = fast * h
    const T = a.tri, R = a.R, P = a.pts, deep = (P && P.length > 24 ? 0.5 : Math.min(0.3, a.min + 0.05)) + Math.hypot(a.vx, a.vy, a.vz) * h
    for (let i = 0, e = a.nt * 12; i < e; i += 12) {
      // the triangle's normal is turned to the side the body's centre is on
      let nx = T[i + 9], ny = T[i + 10], nz = T[i + 11]
      const sc = (a.x - T[i]) * nx + (a.y - T[i + 1]) * ny + (a.z - T[i + 2]) * nz
      if (sc < 0) { nx = -nx; ny = -ny; nz = -nz }
      const d0 = Math.abs(sc)
      if (d0 > a.rad + SKIN + this.lead) continue
      this.ground = a.ts ? a.ts[i / 12] : 0
      const mu = a.friction * rough(this.ground)
      if (a.shape === BALL) {
        near(T, i, a.x, a.y, a.z)
        const dx = a.x - _n[0], dy = a.y - _n[1], dz = a.z - _n[2], d = Math.hypot(dx, dy, dz)
        if (d > 1e-5 && d < a.hx + SKIN + Math.max(0, -(a.vx * dx + a.vy * dy + a.vz * dz) / d * h)) this.contact(a, null, _n[0], _n[1], _n[2], dx / d, dy / d, dz / d, a.hx - d, mu, a.bounce, 0, 0, 0, Infinity, this.ground)
        continue
      }
      if (P) {
        for (let k = 0; k < P.length; k += 3) {
          const px = P[k], py = P[k + 1], pz = P[k + 2]
          this._point(a, T, i, a.x + R[0] * px + R[1] * py + R[2] * pz, a.y + R[3] * px + R[4] * py + R[5] * pz, a.z + R[6] * px + R[7] * py + R[8] * pz, nx, ny, nz, deep, mu)
        }
      } else {
        const ax = R[1], ay = R[4], az = R[7], f = nx * ax + ny * ay + nz * az
        let ux = -(nx - f * ax), uy = -(ny - f * ay), uz = -(nz - f * az)
        const l = Math.hypot(ux, uy, uz)
        for (let s = -1; s <= 1; s += 2) {
          if (l < 0.99 && s * f > 0) continue      // the far end cannot touch
          const cx = a.x + ax * a.hy * s, cy = a.y + ay * a.hy * s, cz = a.z + az * a.hy * s
          if (l > 0.02) { const q = a.hx / l; this._point(a, T, i, cx + ux * q, cy + uy * q, cz + uz * q, nx, ny, nz, deep, mu) }
          if (l < 0.3) for (let k = 0; k < 4; k++) { const u = k & 1 ? 0 : a.hx * (k < 2 ? 1 : -1), v = k & 1 ? a.hx * (k < 2 ? 1 : -1) : 0; this._point(a, T, i, cx + R[0] * u + R[2] * v, cy + R[3] * u + R[5] * v, cz + R[6] * u + R[8] * v, nx, ny, nz, deep, mu) }
        }
      }
      this._core(a, T, i, mu)
    }
  }

  _point(a, T, i, x, y, z, nx, ny, nz, deep, mu) {
    const d = (x - T[i]) * nx + (y - T[i + 1]) * ny + (z - T[i + 2]) * nz
    if (d < -deep || d > SKIN + this.lead) return
    if (d > SKIN) { a.at(x, y, z, _p); if (d > -(_p[0] * nx + _p[1] * ny + _p[2] * nz) * this.h) return }
    if (!inside(T, i, x, y, z)) return
    this.contact(a, null, x - nx * d * 0.5, y - ny * d * 0.5, z - nz * d * 0.5, nx, ny, nz, -d, mu, a.bounce, 0, 0, 0, Infinity, this.ground)
  }

  // edges and corners of the world poking into a face: a row of small spheres down the longest axis
  _core(a, T, i, mu) {
    const r = a.min * 0.92, long = a.hx > a.hy && a.hx > a.hz ? 0 : a.hy > a.hz ? 1 : 2, len = long === 0 ? a.hx : long === 1 ? a.hy : a.hz
    const n = a.pts && a.pts.length !== 24 ? 1 : Math.min(3, Math.round(len / a.min)), R = a.R
    for (let k = 0; k < n; k++) {
      const o = n === 1 ? 0 : (k / (n - 1) * 2 - 1) * (len - a.min), x = a.x + R[long] * o, y = a.y + R[3 + long] * o, z = a.z + R[6 + long] * o
      if (!near(T, i, x, y, z)) continue
      const dx = x - _n[0], dy = y - _n[1], dz = z - _n[2], d = Math.hypot(dx, dy, dz)
      if (d < r && d > 1e-4) this.contact(a, null, _n[0], _n[1], _n[2], dx / d, dy / d, dz / d, r - d, mu, a.bounce, 0, 0, 0, Infinity, this.ground)
    }
  }

  // A car against the world: balls in its corners and rounded bars between them, so that walls, posts, kerbs and the
  // ground above it all find something to touch. hull: { balls: [x, y, z, r, ...], bars: [i, j, ...] } from the centre of mass.
  _hull(a, h) {
    const H = a.hull, R = a.R, B = H.balls, nb = B.length / 4, V = a.V, lead = SKIN + (Math.abs(V[0]) + Math.abs(V[1]) + Math.abs(V[2]) + (Math.abs(V[3]) + Math.abs(V[4]) + Math.abs(V[5])) * a.rad * 0.6) * h
    const m = lead + 0.05, x0 = a.gx - a.ax - m, x1 = a.gx + a.ax + m, y0 = a.gy - a.ay - m, y1 = a.gy + a.ay + m, z0 = a.gz - a.az - m, z1 = a.gz + a.az + m
    this.region(a, x0, y0, z0, x1, y1, z1, h)
    for (let k = 0; k < nb; k++) { const x = B[k * 4], y = B[k * 4 + 1], z = B[k * 4 + 2]; P[k * 3] = a.x + R[0] * x + R[1] * y + R[2] * z; P[k * 3 + 1] = a.y + R[3] * x + R[4] * y + R[5] * z; P[k * 3 + 2] = a.z + R[6] * x + R[7] * y + R[8] * z }
    const T = a.tri
    let n = 0, near0 = 0
    for (let i = 0, e = a.nt * 12; i < e; i += 12) {
      if (T[i] < x0 && T[i + 3] < x0 && T[i + 6] < x0 || T[i] > x1 && T[i + 3] > x1 && T[i + 6] > x1 || T[i + 2] < z0 && T[i + 5] < z0 && T[i + 8] < z0 || T[i + 2] > z1 && T[i + 5] > z1 && T[i + 8] > z1 || T[i + 1] < y0 && T[i + 4] < y0 && T[i + 7] < y0 || T[i + 1] > y1 && T[i + 4] > y1 && T[i + 7] > y1) continue
      if (Math.abs((a.gx - T[i]) * T[i + 9] + (a.gy - T[i + 1]) * T[i + 10] + (a.gz - T[i + 2]) * T[i + 11]) > Math.abs(T[i + 9]) * a.ax + Math.abs(T[i + 10]) * a.ay + Math.abs(T[i + 11]) * a.az + lead) continue
      if (near0 < NEAR.length) NEAR[near0++] = i
    }
    // faces first: an edge that only joins two parts of the same flat wall is no edge
    for (let q = 0; q < near0; q++) {
      const i = NEAR[q], nx0 = T[i + 9], ny0 = T[i + 10], nz0 = T[i + 11], side = (a.gx - T[i]) * nx0 + (a.gy - T[i + 1]) * ny0 + (a.gz - T[i + 2]) * nz0 < 0 ? -1 : 1, nx = nx0 * side, ny = ny0 * side, nz = nz0 * side
      for (let k = 0; k < nb; k++) {
        const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], r = B[k * 4 + 3], d = (x - T[i]) * nx + (y - T[i + 1]) * ny + (z - T[i + 2]) * nz
        if (d > r + lead || d < -0.5 || !inside(T, i, x, y, z)) continue
        n = touch(n, k, nx, ny, nz, x - nx * d, y - ny * d, z - nz * d, r - d, a.ts ? a.ts[i / 12] : 0, 1)
      }
    }
    const faces = n
    for (let q = 0; q < near0; q++) {
      const i = NEAR[q], s = a.ts ? a.ts[i / 12] : 0
      for (let k = 0; k < nb; k++) {
        const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], r = B[k * 4 + 3]
        if (Math.abs((x - T[i]) * T[i + 9] + (y - T[i + 1]) * T[i + 10] + (z - T[i + 2]) * T[i + 11]) > r + lead) continue
        if (!near(T, i, x, y, z)) continue
        const dx = x - _n[0], dy = y - _n[1], dz = z - _n[2], d = Math.hypot(dx, dy, dz)
        if (d > r + lead || d < 1e-4 || flush(faces, _n[0], _n[1], _n[2], dx / d, dy / d, dz / d)) continue
        n = below(n, k, a, dx, dy, dz, d, r, s)
      }
      for (let u = 0; u < H.bars.length; u += 2) {
        const p = H.bars[u] * 3, w = H.bars[u + 1] * 3, r = B[H.bars[u] * 4 + 3]
        // both ends well on one side of the triangle's plane: too far away
        const e0 = (P[p] - T[i]) * T[i + 9] + (P[p + 1] - T[i + 1]) * T[i + 10] + (P[p + 2] - T[i + 2]) * T[i + 11], e1 = (P[w] - T[i]) * T[i + 9] + (P[w + 1] - T[i + 1]) * T[i + 10] + (P[w + 2] - T[i + 2]) * T[i + 11]
        if (e0 > r + lead && e1 > r + lead || e0 < -r - lead && e1 < -r - lead) continue
        for (let v = 0; v < 3; v++) {
          const g = i + v * 3, o = i + (v === 2 ? 0 : v + 1) * 3
          if (!between(P, p, w, T, g, o)) continue
          const dx = _s[0] - _n[0], dy = _s[1] - _n[1], dz = _s[2] - _n[2], d = Math.hypot(dx, dy, dz)
          if (d > r + lead || d < 1e-4 || flush(faces, _n[0], _n[1], _n[2], dx / d, dy / d, dz / d)) continue
          n = below(n, 100 + u, a, dx, dy, dz, d, r, s)
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const c = HIT[i]
      if (c.pen < -SKIN) { a.at(c.x, c.y, c.z, _p); if (-c.pen > -(_p[0] * c.nx + _p[1] * c.ny + _p[2] * c.nz) * h) continue }
      // the underside digs in, paint slides
      const under = c.nx * R[1] + c.ny * R[4] + c.nz * R[7] > 0.7 ? 1.7 : 1
      this.contact(a, null, c.x, c.y, c.z, c.nx, c.ny, c.nz, c.pen, a.friction * under * rough(c.s), a.bounce, 0, 0, 0, Infinity, c.s)
    }
  }

  // see to it that the triangles in this box are at hand
  region(a, x0, y0, z0, x1, y1, z1, h) {
    if (x0 >= a.cx0 && x1 <= a.cx1 && y0 >= a.cy0 && y1 <= a.cy1 && z0 >= a.cz0 && z1 <= a.cz1) return
    const s = 0.5, t = 0.2, V = a.V
    a.cx0 = x0 - s + Math.min(0, V[0] * t); a.cx1 = x1 + s + Math.max(0, V[0] * t)
    a.cy0 = y0 - s + Math.min(0, V[1] * t); a.cy1 = y1 + s + Math.max(0, V[1] * t)
    a.cz0 = z0 - s + Math.min(0, V[2] * t); a.cz1 = z1 + s + Math.max(0, V[2] * t)
    this.env.fetch(a, a.cx0, a.cy0, a.cz0, a.cx1, a.cy1, a.cz1)
  }

  _pair(a, b) {
    if (a.skip === b || b.skip === a) return
    if (a.car && !b.car) return this._carThing(b, a)
    if (b.car && !a.car) return this._carThing(a, b)
    if (a.car) return collide(a, b, this, 0.32, 0.14)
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

  // A loose thing against a car. A car crosses a chair in one step, so the side it came in by is told from the speeds, not
  // from the depth; what is hit low by the nose goes up over the bonnet.
  _carThing(b, c) {
    const dx = b.x - c.gx, dy = b.y - c.gy, dz = b.z - c.gz, Q = c.R, S = b.R, e = c.edge || 0
    const lx = Q[0] * dx + Q[3] * dy + Q[6] * dz, ly = Q[1] * dx + Q[4] * dy + Q[7] * dz, lz = Q[2] * dx + Q[5] * dy + Q[8] * dz
    const ext = (k) => Math.abs(Q[k] * S[0] + Q[3 + k] * S[3] + Q[6 + k] * S[6]) * b.hx + Math.abs(Q[k] * S[1] + Q[3 + k] * S[4] + Q[6 + k] * S[7]) * b.hy + Math.abs(Q[k] * S[2] + Q[3 + k] * S[5] + Q[6 + k] * S[8]) * b.hz
    const ex = ext(0), ey = ext(1), ez = ext(2)
    // the cabin is shorter than the car: bonnet and boot are lower
    const top = Math.abs(lz) > c.hz * 0.55 ? c.hy * (1 - e) : c.hy, my = (top - c.hy) / 2, hy = (top + c.hy) / 2
    const vx = b.vx - c.vx, vy = b.vy - c.vy, vz = b.vz - c.vz
    const rx = (Q[0] * vx + Q[3] * vy + Q[6] * vz) * (lx < 0 ? -1 : 1), ry = (Q[1] * vx + Q[4] * vy + Q[7] * vz) * (ly < my ? -1 : 1), rz = (Q[2] * vx + Q[5] * vy + Q[8] * vz) * (lz < 0 ? -1 : 1)
    const ox = c.hx + ex - Math.abs(lx), oy = hy + ey - Math.abs(ly - my), oz = c.hz + ez - Math.abs(lz), h = this.h
    // not there yet: only what arrives within this step counts
    if (ox <= Math.min(0, rx * h) || oy <= Math.min(0, ry * h) || oz <= Math.min(0, rz * h)) return
    const t = (o, r) => (r < -0.3 ? o / -r : 9 + o)
    const tx = t(ox, rx), ty = ly > my ? t(oy, ry) : 99, tz = t(oz, rz)
    let nx = 0, ny = 0, nz = 0, pen
    if (tz <= tx && tz <= ty) { nz = lz < 0 ? -1 : 1; pen = oz; if (rz < -5) ny = clamp(0.25 + Math.max(0, 0.1 - ly) * 0.5, 0.75) } else if (tx <= ty) { nx = lx < 0 ? -1 : 1; pen = ox } else { ny = 1; pen = oy }
    const l = 1 / Math.hypot(nx, ny, nz)
    nx *= l; ny *= l; nz *= l
    const px = nx ? lx - (lx < 0 ? -1 : 1) * ex : clamp(lx, c.hx), pz = nz ? lz - (lz < 0 ? -1 : 1) * ez : clamp(lz, c.hz), py = ny === 1 ? ly - ey : Math.max(ly - ey * 0.7, Math.min(ly + ey * 0.4, top * 0.2))
    this.contact(b, c, c.gx + Q[0] * px + Q[1] * py + Q[2] * pz, c.gy + Q[3] * px + Q[4] * py + Q[5] * pz, c.gz + Q[6] * px + Q[7] * py + Q[8] * pz, Q[0] * nx + Q[1] * ny + Q[2] * nz, Q[3] * nx + Q[4] * ny + Q[5] * nz, Q[6] * nx + Q[7] * ny + Q[8] * nz, Math.min(pen, 0.35), 0.3, 0.12)
  }

  // take overlap out by shifting bodies, each contact counting what earlier ones already did
  _apart() {
    const { pool, n } = this
    for (const a of this.all) a.sx = a.sy = a.sz = 0
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
      const c = pool[i], a = c.a, b = c.b, mb = b && !b.asleep && !b.fixed && !b.echo ? b.im : 0, ma = a.fixed || a.echo ? 0 : a.im
      if (!(ma + mb)) continue
      let d = c.pen - SLOP - (a.sx * c.nx + a.sy * c.ny + a.sz * c.nz)
      if (mb) d += b.sx * c.nx + b.sy * c.ny + b.sz * c.nz
      if (d <= 0) continue
      d = Math.min(d * 0.35, 0.12) / (ma + mb)
      if (ma) { a.sx += c.nx * d * ma; a.sy += c.ny * d * ma; a.sz += c.nz * d * ma }
      if (mb) { b.sx -= c.nx * d * mb; b.sy -= c.ny * d * mb; b.sz -= c.nz * d * mb }
    }
  }

  // a body another machine works out: it weighs what it weighs, but only goes where that machine says
  _echo(a, h) { const E = a.echo; a.V.set(E); a.x += E[0] * h; a.y += E[1] * h; a.z += E[2] * h }

  _move(a, h) {
    const v = Math.hypot(a.vx, a.vy, a.vz), w = Math.hypot(a.wx, a.wy, a.wz)
    // a guard against numbers that run away, well above anything that drives or falls
    if (!(v < 130) || !(w < 200)) { const k = v < 1e4 ? 130 / Math.max(130, v) : 0; a.vx *= k; a.vy *= k; a.vz *= k; if (!Number.isFinite(a.vx + a.vy + a.vz)) a.vx = a.vy = a.vz = 0; if (!Number.isFinite(w)) a.wx = a.wy = a.wz = 0 }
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

// ---- what a car's hull touches, gathered before it becomes contacts
const P = new Float64Array(48), _p = [0, 0, 0], _s = [0, 0, 0], NEAR = new Int32Array(256)
const HIT = Array.from({ length: 32 }, () => ({ k: 0, nx: 0, ny: 0, nz: 0, x: 0, y: 0, z: 0, pen: 0, s: 0 }))
// An edge under the floor of the car, a kerb for instance, lifts it: the bottom of a car is flat, only its corners are round.
// Met by the front of the ball it would stop the car like a wall. (dx, dy, dz): from the edge point _n to the ball's middle
function below(n, k, a, dx, dy, dz, d, r, s) {
  const R = a.R, up = dx * R[1] + dy * R[4] + dz * R[7]
  if (up < d * 0.5) return touch(n, k, dx / d, dy / d, dz / d, _n[0], _n[1], _n[2], r - d, s)
  const out = Math.sqrt(Math.max(0, r * r - (d * d - up * up)))
  return touch(n, k, R[1], R[4], R[7], _n[0], _n[1], _n[2], out - up, s)
}
function touch(n, k, nx, ny, nz, x, y, z, pen, s) {
  for (let i = 0; i < n; i++) {
    const c = HIT[i]
    if (c.nx * nx + c.ny * ny + c.nz * nz < 0.97 || (c.k !== k && Math.abs(c.x - x) + Math.abs(c.y - y) + Math.abs(c.z - z) > 0.12)) continue
    if (pen > c.pen) { c.k = k; c.nx = nx; c.ny = ny; c.nz = nz; c.x = x; c.y = y; c.z = z; c.pen = pen; c.s = s }
    return n
  }
  if (n >= HIT.length) return n
  const c = HIT[n]
  c.k = k; c.nx = nx; c.ny = ny; c.nz = nz; c.x = x; c.y = y; c.z = z; c.pen = pen; c.s = s
  return n + 1
}
// Does this point of an edge lie in a face that is being touched already? Then only a push straight out of that face is
// real: the slanted one of an edge between two flat pieces would stop a car that slides along the wall.
function flush(n, x, y, z, nx, ny, nz) {
  for (let i = 0; i < n; i++) { const c = HIT[i], f = nx * c.nx + ny * c.ny + nz * c.nz; if (f > 0 && f < 0.97 && Math.abs((x - c.x) * c.nx + (y - c.y) * c.ny + (z - c.z) * c.nz) < 0.04) return true }
  return false
}
// closest points of a bar (into _s) and an edge (into _n); false when that is at an end of the bar, where its ball sits
function between(A, p, q, T, g, o) {
  const ux = A[q] - A[p], uy = A[q + 1] - A[p + 1], uz = A[q + 2] - A[p + 2], vx = T[o] - T[g], vy = T[o + 1] - T[g + 1], vz = T[o + 2] - T[g + 2], wx = A[p] - T[g], wy = A[p + 1] - T[g + 1], wz = A[p + 2] - T[g + 2]
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz, d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz, den = a * c - b * b
  if (c < 1e-9 || den < 1e-6 * a * c) return false
  let s = (b * e - c * d) / den, t = (a * e - b * d) / den
  if (t < 0) { t = 0; s = -d / a } else if (t > 1) { t = 1; s = (b - d) / a }
  if (s < 0.01 || s > 0.99) return false
  _s[0] = A[p] + ux * s; _s[1] = A[p + 1] + uy * s; _s[2] = A[p + 2] + uz * s
  _n[0] = T[g] + vx * t; _n[1] = T[g + 1] + vy * t; _n[2] = T[g + 2] + vz * t
  return true
}
// how much easier things slide on this ground than on asphalt
const ROUGH = Array.from({ length: 8 }, (_, i) => Math.min(1.1, MATERIALS[ofSurface(i)].friction / 0.72))
const rough = (s) => ROUGH[s] ?? 1

const clamp = (v, m) => (v < -m ? -m : v > m ? m : v)
const boxesMeet = (a, b, m) => Math.abs(a.gx - b.gx) < a.ax + b.ax + m && Math.abs(a.gy - b.gy) < a.ay + b.ay + m && Math.abs(a.gz - b.gz) < a.az + b.az + m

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
  const Ra = a.R, Rb = b.R, dx = b.gx - a.gx, dy = b.gy - a.gy, dz = b.gz - a.gz
  // boxes that will meet within this step count as well
  const m = Math.min(1.2, Math.hypot(a.V[0] - b.V[0], a.V[1] - b.V[1], a.V[2] - b.V[2]) * out.h)
  H[0] = a.hx; H[1] = a.hy; H[2] = a.hz; K[0] = b.hx; K[1] = b.hy; K[2] = b.hz
  let par = false
  for (let i = 0; i < 3; i++) {
    TT[i] = Ra[i] * dx + Ra[3 + i] * dy + Ra[6 + i] * dz
    TB[i] = Rb[i] * dx + Rb[3 + i] * dy + Rb[6 + i] * dz
    for (let j = 0; j < 3; j++) { const v = Ra[i] * Rb[j] + Ra[3 + i] * Rb[3 + j] + Ra[6 + i] * Rb[6 + j]; C[i * 3 + j] = v; D[i * 3 + j] = Math.abs(v) + 1e-6; if (Math.abs(v) > 0.998) par = true }
  }
  let best = -Infinity, axis = -1
  for (let i = 0; i < 3; i++) { const s = Math.abs(TT[i]) - H[i] - K[0] * D[i * 3] - K[1] * D[i * 3 + 1] - K[2] * D[i * 3 + 2]; if (s > m) return; if (s > best) { best = s; axis = i } }
  for (let i = 0; i < 3; i++) { const s = Math.abs(TB[i]) - K[i] - H[0] * D[i] - H[1] * D[3 + i] - H[2] * D[6 + i]; if (s > m) return; if (s > best + 0.002) { best = s; axis = 3 + i } }
  // cars have round corners: two that overlap by a hand's breadth brush past each other instead of meeting head on
  const cars = !!(a.car && b.car)
  if (cars && axis % 3 === 2) {
    const s0 = Math.abs(TT[0]) - H[0] - K[0] * D[0] - K[1] * D[1] - K[2] * D[2], s3 = Math.abs(TB[0]) - K[0] - H[0] * D[0] - H[1] * D[3] - H[2] * D[6]
    if (Math.max(s0, s3) > -0.24) { if (Math.max(s0, s3) > 0.01) return; if (s0 >= s3) { best = s0; axis = 0 } else { best = s3; axis = 3 } }
  }
  let eb = -Infinity, ei = -1
  if (!par) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3
    const l = Math.sqrt(Math.max(0, 1 - C[i * 3 + j] ** 2))
    if (l < 0.05) continue
    const s = (Math.abs(TT[i2] * C[i1 * 3 + j] - TT[i1] * C[i2 * 3 + j]) - H[i1] * D[i2 * 3 + j] - H[i2] * D[i1 * 3 + j] - K[j1] * D[i * 3 + j2] - K[j2] * D[i * 3 + j1]) / l
    if (s > m) return
    if (s > eb) { eb = s; ei = i * 3 + j }
  }
  if (ei >= 0 && eb > best * 0.9 + 0.006) return edges(a, b, ei, -eb, out, mu, e)
  // reference face
  const flip = axis > 2, A = flip ? b : a, B = flip ? a : b, R = A.R, S = B.R, ax = axis % 3
  const h = [A.hx, A.hy, A.hz], k = [B.hx, B.hy, B.hz]
  const ex = B.gx - A.gx, ey = B.gy - A.gy, ez = B.gz - A.gz
  const sg = R[ax] * ex + R[3 + ax] * ey + R[6 + ax] * ez < 0 ? -1 : 1
  const nx = R[ax] * sg, ny = R[3 + ax] * sg, nz = R[6 + ax] * sg
  // the face of the other box that looks at it
  let f = 0, fm = 0
  for (let i = 0; i < 3; i++) { const v = S[i] * nx + S[3 + i] * ny + S[6 + i] * nz; if (Math.abs(v) > Math.abs(fm)) { fm = v; f = i } }
  const f1 = (f + 1) % 3, f2 = (f + 2) % 3, fs = fm > 0 ? -1 : 1
  let n = 0
  for (const [p, q] of QUAD) {
    const u = p * k[f1], v = q * k[f2], w = fs * k[f]
    V[n++] = B.gx + S[f] * w + S[f1] * u + S[f2] * v - A.gx; V[n++] = B.gy + S[3 + f] * w + S[3 + f1] * u + S[3 + f2] * v - A.gy; V[n++] = B.gz + S[6 + f] * w + S[6 + f1] * u + S[6 + f2] * v - A.gz
  }
  n = 4
  for (let s = 1; s < 3; s++) for (let q = -1; q <= 1; q += 2) {
    const t = (ax + s) % 3, px = R[t] * q, py = R[3 + t] * q, pz = R[6 + t] * q, lim = h[t]
    let mm = 0
    for (let i = 0; i < n; i++) {
      const p = i * 3, r = (i + 1) % n * 3
      const d0 = V[p] * px + V[p + 1] * py + V[p + 2] * pz - lim, d1 = V[r] * px + V[r + 1] * py + V[r + 2] * pz - lim
      if (d0 <= 0) { W[mm++] = V[p]; W[mm++] = V[p + 1]; W[mm++] = V[p + 2] }
      if (d0 * d1 < 0) { const u = d0 / (d0 - d1); W[mm++] = V[p] + (V[r] - V[p]) * u; W[mm++] = V[p + 1] + (V[r + 1] - V[p + 1]) * u; W[mm++] = V[p + 2] + (V[r + 2] - V[p + 2]) * u }
    }
    const x = V; V = W; W = x
    n = mm / 3
    if (!n) return
  }
  const g = flip ? 1 : -1      // contact normals point from b to a
  for (let i = 0; i < n; i++) {
    const p = i * 3, d = V[p] * nx + V[p + 1] * ny + V[p + 2] * nz - h[ax]
    if (d < m) out.contact(a, b, A.gx + V[p] - nx * d * 0.5, A.gy + V[p + 1] - ny * d * 0.5, A.gz + V[p + 2] - nz * d * 0.5, nx * g, ny * g, nz * g, -d, mu, e)
  }
}
const QUAD = [[1, 1], [-1, 1], [-1, -1], [1, -1]]

function edges(a, b, code, pen, out, mu, e) {
  const i = Math.floor(code / 3), j = code % 3, R = a.R, S = b.R
  const ux = R[i], uy = R[3 + i], uz = R[6 + i], vx = S[j], vy = S[3 + j], vz = S[6 + j]
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const l = 1 / Math.hypot(nx, ny, nz)
  nx *= l; ny *= l; nz *= l
  const dx = b.gx - a.gx, dy = b.gy - a.gy, dz = b.gz - a.gz
  if (nx * dx + ny * dy + nz * dz < 0) { nx = -nx; ny = -ny; nz = -nz }
  let px = 0, py = 0, pz = 0, qx = dx, qy = dy, qz = dz
  const h = [a.hx, a.hy, a.hz], k = [b.hx, b.hy, b.hz]
  for (let t = 0; t < 3; t++) {
    if (t !== i) { const s = (R[t] * nx + R[3 + t] * ny + R[6 + t] * nz > 0 ? 1 : -1) * h[t]; px += R[t] * s; py += R[3 + t] * s; pz += R[6 + t] * s }
    if (t !== j) { const s = (S[t] * nx + S[3 + t] * ny + S[6 + t] * nz > 0 ? -1 : 1) * k[t]; qx += S[t] * s; qy += S[3 + t] * s; qz += S[6 + t] * s }
  }
  const rx = qx - px, ry = qy - py, rz = qz - pz, uv = ux * vx + uy * vy + uz * vz, ur = ux * rx + uy * ry + uz * rz, vr = vx * rx + vy * ry + vz * rz, den = 1 - uv * uv
  const s = clamp((ur - uv * vr) / den, h[i]), t = clamp((uv * ur - vr) / den, k[j])
  const cx = a.gx + (px + ux * s + qx + vx * t) / 2, cy = a.gy + (py + uy * s + qy + vy * t) / 2, cz = a.gz + (pz + uz * s + qz + vz * t) / 2
  out.contact(a, b, cx, cy, cz, -nx, -ny, -nz, pen, mu, e)
}
