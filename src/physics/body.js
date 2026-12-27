// One rigid body: a box, a cylinder or a ball with weight, or a car with a rounded hull. Position and rotation are those of
// the centre of mass at the last step; `show` gives what to draw between two steps.
import { MATERIALS } from './materials.js'

export const BOX = 0, CYL = 1, BALL = 2
let ids = 1

export class Body {
  // h: half sizes; mat: name in materials.js, which gives friction and bounce unless they are told; off: where the middle of
  // the box lies, seen from the centre of mass; hull: rounded shape against the world (cars), see Solver._hull
  constructor({ shape = BOX, h = [0.25, 0.25, 0.25], mass = 5, mat = 'wood', friction, bounce, pts = null, floats = false, off = null, hull = null } = {}) {
    const M = MATERIALS[mat] || MATERIALS.wood
    this.id = ids++
    this.shape = shape
    this.hx = h[0]; this.hy = h[1]; this.hz = h[2]
    this.min = Math.min(h[0], h[1], h[2]); this.rad = Math.hypot(h[0], h[1], h[2])
    this.mat = mat; this.friction = friction ?? M.friction; this.bounce = bounce ?? M.bounce; this.floats = floats
    this.off = off; this.hull = hull; this.gx = this.gy = this.gz = 0      // middle of the box in the world
    this.car = this.prop = this.actor = null
    this.x = this.y = this.z = 0
    this.qx = this.qy = this.qz = 0; this.qw = 1
    this.V = new Float64Array(6)      // vx..wz live here: the inner loop works on plain numbers
    this.R = new Float64Array(9); this.I = new Float64Array(6)
    this.ox = this.oy = this.oz = 0; this.oqx = this.oqy = this.oqz = 0; this.oqw = 1     // one step ago, for drawing
    this.asleep = true; this.still = 0; this.awakeT = 0; this.touch = 0
    this.fixed = false         // moved by the caller, gives way to nothing
    this.wet = false
    this.ax = this.ay = this.az = 0
    this.tri = null; this.ts = null; this.nt = 0; this.cx0 = 1; this.cx1 = 0; this.cy0 = this.cy1 = this.cz0 = this.cz1 = 0
    if (pts) { this.pts = pts; for (let i = 0; i < pts.length; i += 3) this.rad = Math.max(this.rad, Math.hypot(pts[i], pts[i + 1], pts[i + 2])) } else if (shape === BOX) {
      this.pts = []
      for (let i = 0; i < 8; i++) this.pts.push(i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2])
    } else this.pts = null
    if (off) this.rad += Math.hypot(off[0], off[1], off[2])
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
    const o = this.off
    if (o) { this.gx = this.x + R[0] * o[0] + R[1] * o[1] + R[2] * o[2]; this.gy = this.y + R[3] * o[0] + R[4] * o[1] + R[5] * o[2]; this.gz = this.z + R[6] * o[0] + R[7] * o[1] + R[8] * o[2] } else { this.gx = this.x; this.gy = this.y; this.gz = this.z }
  }
  // what was is what is: after being put somewhere, nothing may be drawn between there and here
  keep() { this.ox = this.x; this.oy = this.y; this.oz = this.z; this.oqx = this.qx; this.oqy = this.qy; this.oqz = this.qz; this.oqw = this.qw; return this }
  // the state to draw, `alpha` of a step after the last but one
  show(alpha, out) {
    if (this.asleep) { out.x = this.x; out.y = this.y; out.z = this.z; out.qx = this.qx; out.qy = this.qy; out.qz = this.qz; out.qw = this.qw; return out }
    const b = 1 - alpha, s = this.qx * this.oqx + this.qy * this.oqy + this.qz * this.oqz + this.qw * this.oqw < 0 ? -b : b
    out.x = this.ox * b + this.x * alpha; out.y = this.oy * b + this.y * alpha; out.z = this.oz * b + this.z * alpha
    const x = this.oqx * s + this.qx * alpha, y = this.oqy * s + this.qy * alpha, z = this.oqz * s + this.qz * alpha, w = this.oqw * s + this.qw * alpha, l = 1 / (Math.hypot(x, y, z, w) || 1)
    out.qx = x * l; out.qy = y * l; out.qz = z * l; out.qw = w * l
    return out
  }
  // speed of a point of the body, into out[0..2]
  at(px, py, pz, out) { const V = this.V, x = px - this.x, y = py - this.y, z = pz - this.z; out[0] = V[0] + V[4] * z - V[5] * y; out[1] = V[1] + V[5] * x - V[3] * z; out[2] = V[2] + V[3] * y - V[4] * x; return out }
  place(x, y, z, yaw = 0) { this.x = x; this.y = y; this.z = z; this.qx = this.qz = 0; this.qy = Math.sin(yaw / 2); this.qw = Math.cos(yaw / 2); this.turn(); return this.keep() }
  // push at a world point, in newton seconds
  push(px, py, pz, ix, iy, iz) {
    const { im, I } = this, rx = px - this.x, ry = py - this.y, rz = pz - this.z
    this.vx += ix * im; this.vy += iy * im; this.vz += iz * im
    const tx = ry * iz - rz * iy, ty = rz * ix - rx * iz, tz = rx * iy - ry * ix
    this.wx += I[0] * tx + I[1] * ty + I[2] * tz; this.wy += I[1] * tx + I[3] * ty + I[4] * tz; this.wz += I[2] * tx + I[4] * ty + I[5] * tz
  }
}
