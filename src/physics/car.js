// A car, lorry, bus or motorcycle as a real body: wheels on springs, tyres that hold until they slide, an engine with gears.
// It knows nothing about the game. Local axes: +Z forward, +X left, +Y up; the body's place is its centre of mass.
//   const car = new Car(specOf(def)); car.put(x, y, z, yaw); solver.cars.push(car.body); solver.region is given by the solver
// Controls: car.ctl = { throttle -1..1, steer -1..1 (left), handbrake }. Condition: car.act (damage), car.wet, car.power.
import { Body } from './body.js'
import { GRAVITY } from './clock.js'
import { tyreGrip, tyreRoll } from './materials.js'
import { torqueAt } from './specs.js'

const UPPER = 0.45               // the ray of a wheel starts this far above its resting place
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const FREE = { throttle: 0, steer: 0, handbrake: false }
const HEAL = { grip: 1, spring: 1, drag: 0, toe: 0 }

// steering angle at the front wheels, radians: at speed no more than the tyres can use
export function lockOf(s, v) { const q = Math.max(4, Math.abs(v)); return Math.min(s.bike ? 0.55 : 0.61, s.wheelBase * s.mu * GRAVITY * 0.92 / (q * q) + s.peak * 0.62) }

class Wheel {
  constructor(at, i, spec) {
    this.x = at[0]; this.z = at[2]; this.i = i; this.front = i < spec.n / 2; this.driven = spec.driven[i]
    this.load = 0; this.travel = 0; this.contact = false; this.slipLong = 0; this.slipLat = 0; this.surf = 1; this.spin = 0; this.turn = 0
    this.c = spec.sag; this.nx = 0; this.ny = 1; this.nz = 0; this.px = this.py = this.pz = 0; this.angle = 0; this.rub = 0
    this.fx = this.fy = 0
  }
}

export class Car {
  constructor(spec, mat = 'sheet') {
    this.spec = spec
    const b = this.body = new Body({ h: spec.box, mass: spec.mass, mat, friction: 0.42, bounce: 0.14, off: spec.off, hull: spec.hull })
    b.edge = spec.edge
    b.jx = 1 / spec.inertia[0]; b.jy = 1 / spec.inertia[1]; b.jz = 1 / spec.inertia[2]
    b.asleep = false; b.wheels = this
    b.drive = (h) => this.step(h)
    this.wheels = spec.feet.map((f, i) => new Wheel(f, i, spec))
    this.ctl = FREE; this.act = null; this.wet = 0; this.power = 1; this.dead = false
    this.inner = 4
    this.steer = 0; this.gear = 1; this.rpm = spec.idle; this.shift = 0; this.hold = 0
    this.speed = 0; this.side = 0; this.beta = 0; this.on = 0; this.burn = 0; this.air = 0; this.brake = false; this.throttle = 0; this.sink = 0
    this.ax = this.ay = 0; this.still = 0; this.drift = 0
    this.lean = 0; this.leanTo = 0; this.balance = spec.bike; this.ridden = false       // motorcycles
    this.floor = -3; this.sea = 0
  }

  // stand with the wheels' ground at y
  put(x, y, z, yaw) {
    const b = this.body, s = this.spec, sn = Math.sin(yaw), c = Math.cos(yaw)
    b.V.fill(0)
    b.place(x + sn * s.comZ, y + s.com, z + c * s.comZ, yaw)
    b.cx0 = 1; b.cx1 = 0
    for (const w of this.wheels) { w.spin = 0; w.c = s.sag; w.contact = true }
    this.steer = 0; this.gear = 1; this.shift = 0; this.speed = this.side = 0; this.still = 0; this.lean = 0
    return this
  }

  // where the ground under the middle of the car would be, from a state of the body: what the game calls its position
  foot(q, out) {
    const s = this.spec, { qx: x, qy: y, qz: z, qw: w } = q
    out.x = q.x - (2 * (x * y - w * z) * s.com + 2 * (x * z + w * y) * s.comZ)
    out.y = q.y - ((1 - 2 * (x * x + z * z)) * s.com + 2 * (y * z - w * x) * s.comZ)
    out.z = q.z - (2 * (y * z + w * x) * s.com + (1 - 2 * (x * x + y * y)) * s.comZ)
    return out
  }

  // ---- once a step: what is under each wheel ----
  _probe(solver, h) {
    const b = this.body, s = this.spec, R = b.R, T0 = b.tri
    let T = T0
    if (solver) {
      const m = 0.3, ex = b.ax + m, ey = b.ay + 0.5, ez = b.az + m
      solver.region(b, b.gx - ex, b.gy - ey, b.gz - ez, b.gx + ex, b.gy + ey, b.gz + ez, h)
      T = b.tri
    }
    const ux = R[1], uy = R[4], uz = R[7], r = s.r, reach = UPPER + r + s.droop
    this.on = 0
    for (const w of this.wheels) {
      const lx = w.x, ly = r + UPPER - s.com, lz = w.z - s.comZ
      const ox = b.x + R[0] * lx + R[1] * ly + R[2] * lz, oy = b.y + R[3] * lx + R[4] * ly + R[5] * lz, oz = b.z + R[6] * lx + R[7] * ly + R[8] * lz
      const sa = Math.sin(w.angle), ca = Math.cos(w.angle), fx = R[0] * sa + R[2] * ca, fy = R[3] * sa + R[5] * ca, fz = R[6] * sa + R[8] * ca
      let best = UPPER + s.droop, hit = -1, bn = 0, off = 0
      if (T) for (let i = 0, e = b.nt * 12; i < e; i += 12) {
        // quick no: the wheel is not above or beside this triangle at all
        const x0 = T[i], x1 = T[i + 3], x2 = T[i + 6], z0 = T[i + 2], z1 = T[i + 5], z2 = T[i + 8], pad = r + Math.abs(ux) * reach, paz = r + Math.abs(uz) * reach
        if (x0 < ox - pad && x1 < ox - pad && x2 < ox - pad || x0 > ox + pad && x1 > ox + pad && x2 > ox + pad || z0 < oz - paz && z1 < oz - paz && z2 < oz - paz || z0 > oz + paz && z1 > oz + paz && z2 > oz + paz) continue
        const nx = T[i + 9], ny = T[i + 10], nz = T[i + 11], dn = ux * nx + uy * ny + uz * nz
        if (Math.abs(dn) < 0.3) continue
        // the round of the wheel: three places along its length
        for (let k = -1; k < 2; k++) {
          const d = k * r * 0.62, px = ox + fx * d, py = oy + fy * d, pz = oz + fz * d
          const t = ((px - x0) * nx + (py - T[i + 1]) * ny + (pz - z0) * nz) / dn
          if (t < 0 || t > reach + 0.05) continue
          const c = t - (k ? r * 0.785 : r)
          if (c >= best || !within(T, i, px - ux * t, py - uy * t, pz - uz * t)) continue
          best = c; hit = i; bn = dn; off = d
        }
      }
      w.contact = hit >= 0
      if (hit < 0) { w.load = 0; w.c += (-w.c) * Math.min(1, h * 12); w.slipLat = 0; continue }
      this.on++
      const g = bn < 0 ? -1 : 1
      w.nx = T[hit + 9] * g; w.ny = T[hit + 10] * g; w.nz = T[hit + 11] * g
      w.c = s.sag + UPPER - best
      w.surf = b.ts ? b.ts[hit / 12] : 1
      // where the tyre meets the ground, from the centre of mass
      const l = best + r * 0.98
      w.px = ox - ux * l + fx * off * 0.5 - b.x; w.py = oy - uy * l + fy * off * 0.5 - b.y; w.pz = oz - uz * l + fz * off * 0.5 - b.z
    }
  }

  // ---- one step of the clock: forces of engine, tyres, springs, air and weight become speed ----
  step(H) {
    const b = this.body, s = this.spec, V = b.V, R = b.R, I = b.I, c = this.dead ? FREE : this.ctl, n = this.inner, h = H / n, m = s.mass
    const vx0 = V[0], vz0 = V[2], act = this.act
    this._probe(this.solver, H)
    const ux = R[1], uy = R[4], uz = R[7], fx = R[2], fy = R[5], fz = R[8]
    const vf = V[0] * fx + V[1] * fy + V[2] * fz, vs = V[0] * R[0] + V[1] * R[3] + V[2] * R[6]
    this.speed = vf; this.side = vs
    const up = uy > 0.3, fast = Math.hypot(vf, vs)
    this.beta = fast > 3 ? Math.atan2(vs, Math.abs(vf)) : 0

    // steering: heavy cars answer more slowly; a sliding tail is caught a little
    const want = clamp((c.steer || 0) + (act?.pull || 0) * 0.35 * Math.min(1, fast / 9), -1, 1), light = clamp((2300 - m) / 1300, m > 3000 ? -0.5 : 0, 1)
    this.steer += (want - this.steer) * Math.min(1, H * (Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 9 : 5 + light * 2.5))
    let angle = this.steer * lockOf(s, vf) * (act?.lock ?? 1)
    if (!s.bike && vf > 5) angle = clamp(angle + this.beta * (c.handbrake ? 0.25 : 0.45) * Math.min(1, (vf - 5) / 6), -0.61, 0.61)
    this.angle = angle

    // engine and gears
    let gas = clamp(c.throttle || 0, -1, 1), brake = 0, back = false
    const hand = !!c.handbrake
    if (gas > 0) { if (vf < -0.6) { brake = gas; gas = 0 } } else if (gas < 0) { if (vf > 0.6) { brake = -gas; gas = 0 } else { back = true; gas = -gas } }
    if (this.parked && !gas && !brake) brake = 0.35
    this.brake = brake > 0 || hand
    this.throttle = gas * this.power
    this._gears(H, vf, gas, back)
    const g = this.gear, G = g < 0 ? s.back : g > 0 ? s.ratio[g - 1] : 0, dir = g < 0 ? -1 : 1, redW = s.red * Math.PI / 30
    let spin = 0
    for (const w of this.wheels) if (w.driven) spin += w.spin / s.nd
    let rev = Math.abs(spin) * G, slipClutch = 0
    // pulling away the clutch slips: the engine keeps its revs
    const low = redW * (0.2 + 0.3 * gas)
    if (gas > 0 && rev < low) { slipClutch = 1; rev = low }
    let torque = 0
    if (this.shift <= 0 && G) {
      const x = rev / redW, lim = g < 0 ? s.vmax * 0.3 : s.vmax
      const cut = clamp((lim * 1.02 - Math.abs(vf)) / (lim * 0.03), 0, 1)
      torque = s.torque * torqueAt(x) * this.throttle * G * dir * cut
      if (!slipClutch && Math.abs(spin) > 0.5) torque -= Math.sign(spin) * s.torque * 0.16 * x * G * (1 - gas) * (this.power > 0 || this.dead ? 1 : 0.6)
    }
    const revs = Math.max(s.idle, rev * 30 / Math.PI)
    this.rpm += ((this.shift > 0 ? Math.max(s.idle, this.rpm * 0.8) : this.on ? revs : Math.max(revs, s.idle + gas * (s.red - s.idle))) * (this.power > 0 ? 1 : 0) - this.rpm) * Math.min(1, H * 14)

    // brakes: all four about as strong as the tyres, harder in front; the handbrake holds the rear wheels
    const stop = brake * s.mu * 1.25 * m * GRAVITY * s.r * s.stop * (act?.brake ?? 1)
    const ix = I[0], ixy = I[1], ixz = I[2], iy = I[3], iyz = I[4], iz = I[5]
    let burn = 0, weight = 0
    const wheels = this.wheels, nw = wheels.length
    for (const w of wheels) { w.angle = (w.front ? angle : 0) + (act?.wheels?.[w.i]?.toe || 0); w.sl = 0; w.st = 0 }

    for (let k = 0; k < n; k++) {
      V[1] -= GRAVITY * h
      // springs: the load of every wheel first, anti-roll bars between left and right
      for (const w of wheels) {
        if (!w.contact) { w.load = 0; continue }
        const A = act?.wheels?.[w.i] || HEAL, un = ux * w.nx + uy * w.ny + uz * w.nz
        const vx = V[0] + V[4] * w.pz - V[5] * w.py, vy = V[1] + V[5] * w.px - V[3] * w.pz, vz = V[2] + V[3] * w.py - V[4] * w.px
        const dc = -(vx * w.nx + vy * w.ny + vz * w.nz) / Math.max(0.35, un)
        w.c += dc * h
        const K = s.k[w.i] * (A.spring ?? 1), over = w.c - s.sag - s.bump
        let N = K * w.c + s.c[w.i] * dc * (dc > 0 ? 0.85 : 1.15)
        if (over > 0) N += K * 7 * over + (dc > 0 ? s.c[w.i] * dc * 1.5 : 0)
        w.N = N
      }
      if (nw === 4) for (let q = 0; q < 4; q += 2) {
        const l = wheels[q], r = wheels[q + 1], f = clamp((l.c - r.c) * s.bar[q], -s.load[q] * 1.4, s.load[q] * 1.4)
        if (l.contact) l.N += f; if (r.contact) r.N -= f
      }
      let turn = 0
      if (s.nd > 1) for (const w of wheels) if (w.driven) turn += w.spin / s.nd
      // all wheels feel the same speed: worked out one after the other they would pull to one side
      weight = weightOf(wheels)
      const V0 = V[0], V1 = V[1], V2 = V[2], V3 = V[3], V4 = V[4], V5 = V[5]
      let a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0, a5 = 0
      for (const w of wheels) {
        const A = act?.wheels?.[w.i] || HEAL, r = s.r
        const T = w.driven ? torque / s.nd + (s.nd > 1 ? (turn - w.spin) * s.torque * (s.help < 0.4 ? 0.5 : 0.25) : 0) : 0
        let B = brake ? stop * (s.load[w.i] / (m * GRAVITY)) * (w.front ? 1.15 : 0.85) : 0
        const inertia = s.wheelI + (w.driven && G ? s.flyI * G * G / s.nd : 0)
        const N = w.contact ? clamp(w.N, 0, s.load[w.i] * 7) : 0
        w.load = N
        if (N <= 0) {
          w.spin += T * h / inertia
          const q = ((hand && !w.front ? 1e4 : 0) + B + 0.4) * h / inertia
          w.spin = Math.abs(w.spin) <= q ? 0 : w.spin - Math.sign(w.spin) * q
          if (Math.abs(w.spin) > redW / Math.max(1, G || 4)) w.spin *= 0.98
          continue
        }
        // the tyre's own directions on the ground
        const sa = Math.sin(w.angle), ca = Math.cos(w.angle)
        let tx = R[0] * sa + R[2] * ca, ty = R[3] * sa + R[5] * ca, tz = R[6] * sa + R[8] * ca
        const dn = tx * w.nx + ty * w.ny + tz * w.nz
        tx -= dn * w.nx; ty -= dn * w.ny; tz -= dn * w.nz
        const tl = 1 / (Math.hypot(tx, ty, tz) || 1); tx *= tl; ty *= tl; tz *= tl
        const lx = w.ny * tz - w.nz * ty, ly = w.nz * tx - w.nx * tz, lz = w.nx * ty - w.ny * tx
        const px = w.px, py = w.py, pz = w.pz
        const vx = V0 + V4 * pz - V5 * py, vy = V1 + V5 * px - V3 * pz, vz = V2 + V3 * py - V4 * px
        const along = vx * tx + vy * ty + vz * tz, side = vx * lx + vy * ly + vz * lz
        // grip falls a little under a heavy load
        const mu = s.mu * tyreGrip(w.surf, this.wet) * (A.grip ?? 1) * (1.06 - 0.06 * Math.min(3, N / s.load[w.i])) * (w.front ? 1 - 0.05 * s.help : 1 + 0.06 * s.help), most = mu * N
        const mw = m * N / Math.max(N, weight)
        const hb = hand && !w.front
        let Fx = 0, Fy = 0
        const calm = Math.abs(along) < 1.2 && Math.abs(side) < 0.8 && Math.abs(w.spin * r) < 2.5
        if (calm && !T) {
          // standing or nearly so: rubber holds like a hand, up to what it can
          const hold = hb ? 1e9 : (B + (tyreRoll(w.surf) + (A.drag || 0)) * N * r) / r, need = -(along + -GRAVITY * ty * h) * mw * 0.7 / h
          Fx = clamp(need, -hold, hold)
          Fy = -(side - GRAVITY * ly * h) * mw * 0.7 / h
          const q = Math.hypot(Fx, Fy); if (q > most) { Fx *= most / q; Fy *= most / q }
          w.spin = hb || B > most * r * 0.3 ? 0 : along / r
          w.sl = 0; w.st = side
        } else {
          const ref = Math.max(Math.abs(along), 3), a = side / ref / s.peak, slope = most * 1.5 / 0.1 * r / ref
          const kap = (w.spin * r - along) / ref, q0 = kap / 0.1, rho = Math.hypot(a, q0)
          const gain = rho < 1 ? 1.5 - 0.5 * rho * rho : (1 - s.fall * (1 - Math.exp((1 - rho) * 0.9))) / rho
          Fx = most * gain * q0; Fy = -most * gain * a
          // traction control and anti-lock brakes leave the tyre what it can use
          const room = Math.sqrt(Math.max(0.05, 1 - Math.min(1, Math.abs(a)) ** 2 * (0.7 + 0.28 * s.help)))
          let D = T
          if (w.driven && T * (along + 0.01) >= 0 && s.help >= 0.4 && !hand) { const lim = most * r * room * (1.32 - 0.36 * s.help); if (Math.abs(D) > lim) D = Math.sign(D) * lim }
          if (B && s.abs && !hb) B = Math.min(B, most * r * room * 0.97)
          if (hb) B = 1e9
          const stiff = rho < 1.6 ? slope : slope * 0.15, eff = inertia + h * stiff * r
          let sp = w.spin + h * (D - Fx * r) / eff
          const bl = Math.min(1e6, B) * h / eff
          // brakes stop a wheel, they do not turn it round
          sp = Math.abs(sp) <= bl ? 0 : sp - Math.sign(sp) * bl
          Fx += stiff * (sp - w.spin)
          w.spin = sp
          Fx -= Math.sign(along) * Math.min(Math.abs(along) * mw / h, (tyreRoll(w.surf) + (A.drag || 0)) * N)
          // never more sideways than it takes to stop the slide in this instant
          const cap = Math.abs(side) * mw * 0.8 / h
          Fy = clamp(Fy, -cap, cap)
          const q = Math.hypot(Fx, Fy); if (q > most) { Fx *= most / q; Fy *= most / q }
          w.sl = (w.spin * r - along) / ref; w.st = side
        }
        // onto the body: springs along the ground's normal, the side force a little higher than the road (roll centre)
        const jx = (w.nx * N + tx * Fx) * h, jy = (w.ny * N + ty * Fx) * h, jz = (w.nz * N + tz * Fx) * h
        const kx = lx * Fy * h, ky = ly * Fy * h, kz = lz * Fy * h, rl = s.roll
        const qx = px + ux * rl, qy = py + uy * rl, qz = pz + uz * rl
        a0 += jx + kx; a1 += jy + ky; a2 += jz + kz
        const mx = py * jz - pz * jy + qy * kz - qz * ky, my = pz * jx - px * jz + qz * kx - qx * kz, mz = px * jy - py * jx + qx * ky - qy * kx
        a3 += mx; a4 += my; a5 += mz
      }
      V[0] += a0 / m; V[1] += a1 / m; V[2] += a2 / m
      V[3] += ix * a3 + ixy * a4 + ixz * a5; V[4] += ixy * a3 + iy * a4 + iyz * a5; V[5] += ixz * a3 + iyz * a4 + iz * a5
      // air
      const v2 = V[0] * V[0] + V[1] * V[1] + V[2] * V[2], v = Math.sqrt(v2), d = s.drag * v * h / m
      V[0] -= V[0] * d; V[1] -= V[1] * d; V[2] -= V[2] * d
      if (s.down && this.on) { const f = Math.min(s.down * v2, m * 5) * h / m; V[0] -= ux * f; V[1] -= uy * f; V[2] -= uz * f }
    }
    // how much rubber is left on the road
    let slide = 0
    for (const w of wheels) {
      if (!w.contact || w.load <= 0) { w.slipLong = w.slipLat = 0; w.rub = 0; continue }
      w.slipLong = w.sl || 0; w.slipLat = w.st || 0; w.travel = w.c - s.sag
      if (w.driven && this.throttle > 0) burn = Math.max(burn, clamp((Math.abs(w.slipLong) - 0.2) * 1.4, 0, 1))
      slide = Math.max(slide, Math.abs(w.slipLat))
    }
    this.burn += (burn - this.burn) * Math.min(1, H * 10); this.slide = slide
    if (s.bike) this._ride(H, c)
    else if (this.on >= 3 && up && !hand && s.help) {
      // the helping hand: turning faster than the tyres can follow is slowed, never pushed. Weak in cars made for sliding
      const q = Math.max(4, Math.abs(vf)), can = s.mu * GRAVITY * 0.95 / q, ask = clamp(vf / s.wheelBase * Math.tan(this.steer * lockOf(s, vf)), -can, can), yr = V[3] * ux + V[4] * uy + V[5] * uz
      const slip = Math.abs(this.beta) - (0.05 + (1 - s.help) * 0.22)
      if (slip > 0 && fast > 5 && yr * this.beta < 0) { const f = -(yr - (yr * ask > 0 ? ask * Math.max(0, 1 - slip * 3) : 0)) * Math.min(1, H * (2 + 9 * s.help) * Math.min(1, slip * 9)); V[3] += ux * f; V[4] += uy * f; V[5] += uz * f }
    }
    this.air = this.on ? 0 : this.air + H
    if (!this.on) { const k = 1 - 0.25 * H; V[3] *= k; V[4] *= k; V[5] *= k }
    const kk = Math.min(1, H * 12)
    this.ax += (((V[0] - vx0) * fx + (V[2] - vz0) * fz) / H - this.ax) * kk; this.ay += (((V[0] - vx0) * R[0] + (V[2] - vz0) * R[6]) / H - this.ay) * kk
    this._water(H)
  }

  // automatic gearbox
  _gears(h, vf, gas, back) {
    const s = this.spec, v = Math.abs(vf)
    if (this.shift > 0) { this.shift -= h; return }
    if (this.hold > 0) this.hold -= h
    if (back) { if (this.gear >= 0) { this.gear = -1; this.shift = s.shift * 0.5 } return }
    if (this.gear < 0) { if (gas > 0 || vf > 0.5) { this.gear = 1; this.shift = s.shift * 0.5 } return }
    if (!this.gear) this.gear = 1
    const g = this.gear, x = v / s.top[g - 1]
    if (g > (this.act?.gears < 0.5 ? 2 : s.gears - 1)) { if (g > s.gears) this.gear = s.gears } else if (x > 0.52 + 0.42 * gas && this.hold <= 0 && this.on && this.burn < 0.5) { this.gear++; this.shift = s.shift; this.hold = 0.5; return }
    if (g > 1 && this.hold <= 0 && v < s.top[g - 2] * (0.36 + 0.42 * gas)) { this.gear--; this.shift = s.shift * 0.7; this.hold = 0.35 }
  }

  // a motorcycle is held up by its rider: lean follows the bend
  _ride(h, c) {}

  _water(h) {
    const b = this.body, V = b.V, deep = clamp((this.sea + 0.05 - (b.gy - b.ay)) / (2 * b.ay), 0, 1)
    if (deep <= 0) { this.sink = 0; return }
    this.sink += h
    // floats for a moment, then fills up
    V[1] += GRAVITY * h * deep * (1.25 - Math.min(0.62, this.sink * 0.12))
    const k = Math.exp(-2.4 * h * deep)
    V[0] *= k; V[1] *= k; V[2] *= k; V[3] *= k; V[4] *= k; V[5] *= k
    if (b.y < this.sea + this.floor && V[1] < 0) V[1] = 0
  }

  // may it rest? Nobody at the wheel, no speed left, held up by something
  rest(h) {
    const V = this.body.V, e = V[0] * V[0] + V[1] * V[1] + V[2] * V[2] + (V[3] * V[3] + V[4] * V[4] + V[5] * V[5]) * 0.6
    this.still = e < 0.012 && (this.on >= 2 || this.body.touch > 0) ? this.still + h : 0
    return this.still > 0.7
  }
}

const weightOf = (l) => { let n = 1; for (const w of l) if (w.contact) n += Math.max(0, w.N); return n }

function within(T, i, x, y, z) {
  const nx = T[i + 9], ny = T[i + 10], nz = T[i + 11]
  for (let k = 0; k < 3; k++) {
    const p = i + k * 3, q = i + (k === 2 ? 0 : k + 1) * 3
    const ex = T[q] - T[p], ey = T[q + 1] - T[p + 1], ez = T[q + 2] - T[p + 2], dx = x - T[p], dy = y - T[p + 1], dz = z - T[p + 2]
    if ((ey * dz - ez * dy) * nx + (ez * dx - ex * dz) * ny + (ex * dy - ey * dx) * nz < -1e-3 * (Math.abs(ex) + Math.abs(ey) + Math.abs(ez))) return false
  }
  return true
}
