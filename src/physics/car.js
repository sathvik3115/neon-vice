// A car, lorry, bus or motorcycle as a real body: wheels on springs, tyres that hold until they slide, an engine with gears.
// It knows nothing about the game. Local axes: +Z forward, +X left, +Y up; the body's place is its centre of mass.
//   const car = new Car(specOf(def)); car.put(x, y, z, yaw); solver.cars.push(car.body); solver.region is given by the solver
// Controls: car.ctl = { throttle -1..1, steer -1..1 (left), handbrake }. Condition: car.act (what the damage means for
// driving: Injury.drive in injury.js), car.wet, car.power.
import { Body } from './body.js'
import { GRAVITY } from './clock.js'
import { ofSurface, tyreGrip, tyreRoll } from './materials.js'
import { LEANS, SHIFTING, specOf, torqueAt } from './specs.js'

const UPPER = 0.45               // the ray of a wheel starts this far above its resting place
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const FREE = { throttle: 0, steer: 0, handbrake: false }
const ONE = [1, 1, 1, 1], NONE = [0, 0, 0, 0]
const WHOLE = { power: 1, topGear: 99, gearLoss: 0, pull: 0, play: 0, lock: 1, drag: 0, grip: ONE, brake: ONE, spring: ONE, damp: ONE, sag: NONE, toe: NONE, wobble: NONE, off: NONE }

// steering angle at the front wheels, radians: at speed no more than the tyres can use
export function lockOf(s, v) { const q = Math.max(4, Math.abs(v)); return Math.min(s.bike ? 0.55 : 0.61, s.wheelBase * s.mu * GRAVITY * 0.92 / (q * q) + s.peak * 0.62) }

// the same for whoever only has the definition of a vehicle: a full turn of the wheel at this speed
export const steerLock = (def, v) => lockOf(specOf(def), v)
// how far to steer (-1 to 1) for a bend of 1 / k metres at speed v; a motorcycle leans for it instead of turning its wheel
const LEAN = 0.8
export function steerFor(def, v, k) {
  const s = specOf(def)
  if (!s.bike || Math.abs(v) < 5) return clamp(Math.atan(s.wheelBase * k) / lockOf(s, v), -1, 1)
  return clamp(k * v * v / Math.min(s.mu * GRAVITY * LEAN, v * v * Math.tan(lockOf(s, v)) / s.wheelBase), -1, 1)
}

class Wheel {
  constructor(at, i, spec) {
    this.x = at[0]; this.z = at[2]; this.i = i; this.d = spec.n === 2 ? i * 2 : i; this.front = i < spec.n / 2; this.driven = spec.driven[i]
    this.load = 0; this.travel = 0; this.contact = false; this.slipLong = 0; this.slipLat = 0; this.surf = 1; this.spin = 0; this.turn = 0
    this.c = spec.sag; this.nx = 0; this.ny = 1; this.nz = 0; this.px = this.py = this.pz = 0; this.angle = 0; this.rub = 0
    this.fx = this.fy = 0
    this.stop = 0; this.hard = false        // how often the spring has reached its end; is it there now
    // slipLong is a ratio (tread speed minus road speed, over road speed of at least 3 m/s), slipLat is m/s sideways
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
    this.ctl = FREE; this.act = WHOLE; this.wet = 0; this.power = 1; this.dead = false
    this.inner = 4
    this.steer = 0; this.gear = 1; this.rpm = spec.idle; this.shift = 0; this.hold = 0
    this.speed = 0; this.side = 0; this.beta = 0; this.on = 0; this.burn = 0; this.air = 0; this.brake = false; this.throttle = 0; this.load = 0; this.sink = 0
    this.ax = this.ay = 0; this.still = 0; this.drift = 0; this.grip = 1; this.dazed = 0; this.was = [0, 0, 0]
    this.push = 0; this.pushWay = 0; this.hill = 0
    this.lean = this.leanTo = 0; this.ridden = false; this.fallen = false; this.nose = this.tail = 1; this.ask = 0       // motorcycles
    this.floor = -3; this.sea = 0
  }

  // stand with the wheels' ground at y
  put(x, y, z, yaw) {
    const b = this.body, s = this.spec, sn = Math.sin(yaw), c = Math.cos(yaw)
    b.V.fill(0)
    b.place(x + sn * s.comZ, y + s.com, z + c * s.comZ, yaw)
    b.cx0 = 1; b.cx1 = 0
    for (const w of this.wheels) { w.spin = 0; w.c = s.sag; w.contact = true }
    this.dazed = 0; this.was.fill(0); this.steer = this.drift = 0; this.gear = 1; this.shift = 0; this.speed = this.side = 0; this.still = 0; this.lean = 0
    return this
  }

  // comes off its rails at this speed: the wheels already turn, the right gear is in
  join(v) {
    const s = this.spec
    const V = this.body.V; this.was[0] = V[0]; this.was[1] = V[2]; this.was[2] = V[4]; this.dazed = 0
    this.speed = v; this.gear = v < -0.5 ? -1 : 1; this.shift = 0; this.still = 0; this.hold = 0
    while (this.gear > 0 && this.gear < s.gears && v > s.top[this.gear - 1] * 0.7) this.gear++
    for (const w of this.wheels) { w.spin = v / s.r; if (!w.c) w.c = s.sag }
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
      const off = this.act.off[w.d], rr = off ? r * 0.55 : r        // a hub without its wheel hangs lower
      const lx = w.x, ly = r + UPPER - s.com, lz = w.z - s.comZ
      const ox = b.x + R[0] * lx + R[1] * ly + R[2] * lz, oy = b.y + R[3] * lx + R[4] * ly + R[5] * lz, oz = b.z + R[6] * lx + R[7] * ly + R[8] * lz
      const sa = Math.sin(w.angle), ca = Math.cos(w.angle), fx = R[0] * sa + R[2] * ca, fy = R[3] * sa + R[5] * ca, fz = R[6] * sa + R[8] * ca
      let best = UPPER + s.droop, hit = -1, bn = 0, along = 0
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
          const c = t - (k ? rr * 0.785 : rr)
          if (c >= best || !within(T, i, px - ux * t, py - uy * t, pz - uz * t)) continue
          best = c; hit = i; bn = dn; along = d
        }
      }
      w.contact = hit >= 0
      if (hit < 0) { w.load = 0; w.c += (-w.c) * Math.min(1, h * 12); w.slipLat = 0; continue }
      this.on++
      const g = bn < 0 ? -1 : 1
      w.nx = T[hit + 9] * g; w.ny = T[hit + 10] * g; w.nz = T[hit + 11] * g
      w.c = s.sag + UPPER - best - this.act.sag[w.d]
      w.surf = b.ts ? b.ts[hit / 12] : 1
      // where the tyre meets the ground, from the centre of mass
      const l = best + rr * 0.98
      w.px = ox - ux * l + fx * along * 0.5 - b.x; w.py = oy - uy * l + fy * along * 0.5 - b.y; w.pz = oz - uz * l + fz * along * 0.5 - b.z
    }
  }

  // ---- one step of the clock: forces of engine, tyres, springs, air and weight become speed ----
  step(H) {
    const b = this.body, s = this.spec, V = b.V, R = b.R, I = b.I, c = this.dead ? FREE : this.ctl, n = this.inner, h = H / n, m = s.mass
    const vx0 = V[0], vz0 = V[2], act = this.act
    // what changed since our last step came from outside: after a hard knock the help lets go for a moment, so a crash still spins a car
    const Z = this.was, blow = Math.abs(V[0] - Z[0]) + Math.abs(V[2] - Z[1]) + Math.abs(V[4] - Z[2]) * 1.5
    if (blow > 2.2 && blow < 60) this.dazed = Math.max(this.dazed, Math.min(0.9, blow * 0.09)); else if (this.dazed > 0) this.dazed -= H
    this._probe(this.solver, H)
    const ux = R[1], uy = R[4], uz = R[7], fx = R[2], fy = R[5], fz = R[8]
    const vf = V[0] * fx + V[1] * fy + V[2] * fz, vs = V[0] * R[0] + V[1] * R[3] + V[2] * R[6]
    this.speed = vf; this.side = vs
    const up = uy > 0.3, fast = Math.hypot(vf, vs)
    this.beta = fast > 3 ? Math.atan2(vs, Math.abs(vf)) : 0

    // steering: heavy cars answer more slowly; a sliding tail is caught a little
    let ask0 = c.steer || 0
    if (act.play) { const q = act.play * 0.22; ask0 = Math.abs(ask0) < q ? 0 : ask0 - Math.sign(ask0) * q }      // worn steering answers late
    // the wheel goes over at an even pace, a little slower at speed where a short tap should give a small correction, and back faster
    const want = clamp(ask0, -1, 1), back0 = Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0, pace = (back0 ? s.rack * 1.6 : s.rack * (1.35 - 0.6 * clamp((fast - 9) / 35, 0, 1))) * H
    this.steer += clamp(want - this.steer, -pace, pace)
    let angle = this.steer * lockOf(s, vf) * act.lock
    // the front wheels point where the car goes when the tail is out
    if (!s.bike && vf > 4) angle = clamp(angle + this.beta * (0.35 + 0.5 * this.drift) * Math.min(1, (vf - 4) / 6), -0.61, 0.61)
    if (s.bike) angle = this._ride(H, vf, want); else angle += act.pull * 0.1 * Math.min(1, fast / 9)      // bent steering, flat tyre
    this.angle = angle

    // engine and gears
    let gas = clamp(c.throttle || 0, -1, 1), brake = 0, back = false
    const hand = !!c.handbrake
    if (gas > 0) { if (vf < -0.6) { brake = gas; gas = 0 } } else if (gas < 0) { if (vf > 0.6) { brake = -gas; gas = 0 } else { back = true; gas = -gas } }
    if (this.parked && !gas && !brake) brake = 0.35
    this.brake = brake > 0 || hand
    this.throttle = gas * this.power
    this._gears(H, vf, gas, back)
    this.load = this.shift > 0 ? 0.05 : this.throttle      // of the engine, for the sound
    const g = this.gear, G = g < 0 ? s.back : g > 0 ? s.ratio[g - 1] : 0, dir = g < 0 ? -1 : 1, redW = s.red * Math.PI / 30
    let spin = 0
    for (const w of this.wheels) if (w.driven) spin += w.spin / s.nd
    let rev = Math.abs(spin) * G, slipClutch = 0
    // pulling away the clutch slips: the engine keeps its revs
    const low = redW * (0.2 + 0.3 * gas)
    if (gas > 0 && rev < low && !s.electric) { slipClutch = 1; rev = low }
    let torque = 0
    if (G) {
      const x = rev / redW, lim = g < 0 ? s.vmax * 0.3 : s.vmax
      const cut = clamp((lim * 1.02 - Math.abs(vf)) / (lim * 0.03), 0, 1)
      torque = s.torque * (1 - act.gearLoss * 0.6) * torqueAt(x, s.electric) * this.throttle * G * dir * cut * (this.shift > 0 ? SHIFTING : 1)
      if (!slipClutch && Math.abs(spin) > 0.5) torque -= Math.sign(spin) * s.torque * 0.16 * x * G * (1 - gas) * (this.power > 0 || this.dead ? 1 : 0.6)
    }
    const revs = Math.max(s.idle, rev * 30 / Math.PI)
    this.rpm += ((this.shift > 0 ? Math.max(s.idle, this.rpm * 0.8) : this.on ? revs : Math.max(revs, s.idle + gas * (s.red - s.idle))) * (this.power > 0 ? 1 : 0) - this.rpm) * Math.min(1, H * 14)

    // brakes: all four about as strong as the tyres, harder in front; the handbrake holds the rear wheels
    const stop = brake * s.brakes * m * GRAVITY * s.r
    const ix = I[0], ixy = I[1], ixz = I[2], iy = I[3], iyz = I[4], iz = I[5]
    // wide rear tyres help to pull away; in a bend they are worth no more than the others
    // the tail lets go with the handbrake, and comes back slowly while the throttle holds the slide
    if (!s.bike) { if (hand && fast > 4) this.drift = Math.min(1, this.drift + H * 7); else this.drift = Math.max(0, this.drift - H * (gas > 0.3 && Math.abs(this.steer) > 0.2 && Math.abs(this.beta) > 0.12 ? 0.75 : 4.5)) }
    const rearGrip = (1 + 0.06 * s.help + (s.rear - 1 - 0.06 * s.help) * (1 - Math.min(1, Math.abs(this.steer) * 1.6 + Math.abs(this.beta) * 6))) * (1 - (hand ? 0.68 : 0.56) * this.drift) * (1 - s.loose * this.throttle * Math.abs(this.steer) * Math.min(1, fast / 8))
    let burn = 0, weight = 0
    // a tyre that leans pushes to that side by itself: this is how a motorcycle turns
    const camber = s.bike && !this.fallen && fast > 4 ? clamp(this.ask / GRAVITY / s.mu / 1.32, -1, 1) * Math.min(1, (fast - 4) / 3) : 0
    const wheels = this.wheels, nw = wheels.length
    for (const w of wheels) { w.angle = (w.front ? angle : 0) + act.toe[w.d]; if (act.wobble[w.d]) { w.turn += w.spin * H; w.angle += act.wobble[w.d] * Math.sin(w.turn) } w.sl = 0; w.st = 0 }

    for (let k = 0; k < n; k++) {
      V[1] -= GRAVITY * h
      // springs: the load of every wheel first, anti-roll bars between left and right
      for (const w of wheels) {
        if (!w.contact) { w.load = 0; continue }
        const un = ux * w.nx + uy * w.ny + uz * w.nz
        const vx = V[0] + V[4] * w.pz - V[5] * w.py, vy = V[1] + V[5] * w.px - V[3] * w.pz, vz = V[2] + V[3] * w.py - V[4] * w.px
        const dc = -(vx * w.nx + vy * w.ny + vz * w.nz) / Math.max(0.35, un)
        w.c += dc * h
        const K = s.k[w.i] * act.spring[w.d], dm = s.c[w.i] * act.damp[w.d], over = w.c - s.sag - s.bump
        let N = K * w.c + dm * dc * (dc > 0 ? 0.85 : 1.15)
        // the spring is at its end: told once, with what this corner still had to stop (the spring took the rest)
        if (over > 0) { if (!w.hard) { w.hard = true; w.stop++; if (dc > 3) this.solver?.contacts?.add(b, null, 'rubber', ofSurface(w.surf), b.x + w.px, b.y + w.py, b.z + w.pz, w.nx, w.ny, w.nz, dc, 0, s.load[w.i] / GRAVITY * dc * 0.6) } } else if (over < -0.03) w.hard = false
        if (over > 0) N += K * 4 * over + (dc > 0 ? s.c[w.i] * dc * 1.5 : 0)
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
        const r = s.r, wd = w.d
        const T = w.driven ? torque / s.nd + (s.nd > 1 ? (turn - w.spin) * s.torque * (s.help < 0.4 ? 0.5 : 0.25) : 0) : 0
        let B = brake ? stop * (s.load[w.i] / (m * GRAVITY)) * (w.front ? 1.15 : 0.85) * act.brake[wd] * (w.front ? this.nose : 1) : 0
        const inertia = s.wheelI + (w.driven && G ? s.flyI * G * G / s.nd : 0)
        const N = w.contact ? clamp(w.N, 0, s.load[w.i] * 4.5) : 0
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
        const mu = s.mu * tyreGrip(w.surf, this.wet) * act.grip[wd] * (1.06 - 0.06 * Math.min(3, N / s.load[w.i])) * (w.front ? (1 - 0.02 * s.help) * (hand ? 1 - 0.28 * this.drift : 1) : rearGrip) * (this.parked && !gas ? 0.36 : 1), most = mu * N
        const mw = m * N / Math.max(N, weight)
        // the handbrake locks the rear wheels; standing still it holds like a car left in gear
        const hb = hand && (!w.front || Math.abs(along) < 0.8 && Math.abs(side) < 0.8)
        let Fx = 0, Fy = 0
        const calm = Math.abs(along) < 1.2 && Math.abs(side) < 0.8 && Math.abs(w.spin * r) < 2.5
        if (calm && !T) {
          // standing or nearly so: rubber holds like a hand, up to what it can
          const hold = hb ? 1e9 : (B + (tyreRoll(w.surf) + act.drag * 0.102) * N * r) / r, need = -(along + -GRAVITY * ty * h) * mw * 0.7 / h
          Fx = clamp(need, -hold, hold)
          Fy = -(side - GRAVITY * ly * h) * mw * 0.7 / h
          const q = Math.hypot(Fx, Fy); if (q > most) { Fx *= most / q; Fy *= most / q }
          w.spin = hb || B > most * r * 0.3 ? 0 : along / r
          w.sl = 0; w.st = side
        } else {
          const ref = Math.max(Math.abs(along), 3), a = side / ref / s.peak - camber, slope = most * 1.5 / 0.1 * r / ref
          const kap = (w.spin * r - along) / ref, q0 = kap / 0.1, rho = Math.hypot(a, q0)
          const gain = rho < 1 ? 1.5 - 0.5 * rho * rho : (1 - s.fall * (1 - Math.exp((1 - rho) * 0.9))) / rho
          Fx = most * gain * q0; Fy = -most * gain * a
          // traction control and anti-lock brakes leave the tyre what it can use
          const room = Math.sqrt(Math.max(0.05, 1 - Math.min(1, Math.abs(a)) ** 2 * (0.7 + 0.28 * s.help)))
          let D = T
          if (w.driven && T * (along + 0.01) >= 0 && !hand) { const lim = most * r * room * (s.help < 0.4 ? 1.14 : 1.32 - 0.36 * s.help); if (Math.abs(D) > lim) D = Math.sign(D) * lim }
          if (s.bike) D *= this.tail
          if (B && s.abs && !hb) B = Math.min(B, most * r * room * 0.97)
          if (hb) B = 1e9
          const stiff = rho < 1.6 ? slope : slope * 0.15, eff = inertia + h * stiff * r
          let sp = w.spin + h * (D - Fx * r) / eff
          const bl = Math.min(1e6, B) * h / eff
          // brakes stop a wheel, they do not turn it round
          sp = Math.abs(sp) <= bl ? 0 : sp - Math.sign(sp) * bl
          Fx += stiff * (sp - w.spin)
          w.spin = sp
          Fx -= Math.sign(along) * Math.min(Math.abs(along) * mw / h, (tyreRoll(w.surf) + act.drag * 0.102) * N)
          // never more sideways than it takes to stop the slide in this instant
          const cap = camber ? 1e9 : Math.abs(side) * mw * 0.8 / h
          Fy = clamp(Fy, -cap, cap)
          const q = Math.hypot(Fx, Fy); if (q > most) { Fx *= most / q; Fy *= most / q }
          w.sl = (w.spin * r - along) / ref; w.st = side
        }
        // onto the body: springs along the ground's normal, the side force a little higher than the road (roll centre)
        const jx = w.nx * N * h, jy = w.ny * N * h, jz = w.nz * N * h, ix1 = tx * Fx * h, iy1 = ty * Fx * h, iz1 = tz * Fx * h, dv = s.dive
        const kx = lx * Fy * h, ky = ly * Fy * h, kz = lz * Fy * h, rl = s.roll
        const qx = px + ux * rl, qy = py + uy * rl, qz = pz + uz * rl
        const ox = px + ux * dv, oy = py + uy * dv, oz = pz + uz * dv
        a0 += jx + kx + ix1; a1 += jy + ky + iy1; a2 += jz + kz + iz1
        const mx = py * jz - pz * jy + qy * kz - qz * ky + oy * iz1 - oz * iy1, my = pz * jx - px * jz + qz * kx - qx * kz + oz * ix1 - ox * iz1, mz = px * jy - py * jx + qx * ky - qy * kx + ox * iy1 - oy * ix1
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
    if (!s.bike && this.on >= 3 && up && fast > 0.5 && !this.parked) this._nose(H, vf, fast, hand, act)
    // two wheels in line follow each other: the nose comes round with the bend and swings back into the way it goes
    else if (s.bike && !this.fallen && this.on && fast > 1) V[4] += (this.roundTo - V[4]) * 0.6 * this.round
    this.air = this.on ? 0 : this.air + H
    if (!this.on) { const k = 1 - 0.25 * H; V[3] *= k; V[4] *= k; V[5] *= k }
    const kk = Math.min(1, H * 12)
    this.ax += (((V[0] - vx0) * fx + (V[2] - vz0) * fz) / H - this.ax) * kk; this.ay += (((V[0] - vx0) * R[0] + (V[2] - vz0) * R[6]) / H - this.ay) * kk
    if (this.push > 0) this.upright(H)
    // speed is kept for whoever stays on the throttle: a bend costs little of it, and a slide that is caught goes on the new way
    if (this.on > 1 && up && gas > 0.2 && this.throttle > 0.1 && !hand && vf > 3 && !(this.dazed > 0)) {
      const s1 = Math.abs(V[0] * R[0] + V[1] * R[3] + V[2] * R[6]), bend = Math.min(25, Math.abs(V[4] * vf)) * Math.sin(Math.min(0.6, Math.abs(angle) + Math.abs(this.beta) * 0.5)) * 0.5
      const give = (Math.min(bend * H, s.vmax * 1.02 - vf) + Math.max(0, Math.abs(vs) - s1) * 0.55 * Math.min(1, this.drift * 6)) * this.throttle
      if (give > 0) { V[0] += fx * give; V[1] += fy * give; V[2] += fz * give }
    }
    this._water(H)
    this.was[0] = V[0]; this.was[1] = V[2]; this.was[2] = V[4]
  }

  // The help that makes it quick and calm: the nose is taken to the turn rate the steering asks for, as far as the ground allows.
  // Sliding with the handbrake the steering asks for an angle to the road instead, so that a drift is held and not lost.
  _nose(h, vf, fast, hand, act) {
    const s = this.spec, V = this.body.V, R = this.body.R, ux = R[1], uy = R[4], uz = R[7], yr = V[3] * ux + V[4] * uy + V[5] * uz
    let hold = 0, n = 0
    for (const w of this.wheels) if (w.contact) { hold += tyreGrip(w.surf, this.wet) * act.grip[w.d]; n++ }
    this.grip = hold / Math.max(1, n)
    const st = this.steer * act.lock + act.pull * 0.08, most = Math.min(s.spin, s.mu * GRAVITY * 0.9 * this.grip / Math.max(3, fast)), d = this.drift
    let to = clamp(vf / s.wheelBase * Math.tan(clamp(st, -1, 1) * lockOf(s, vf)), -most, most)
    if (d > 0.02 && vf > 3) to = to * (1 - d * (hand ? 0.2 : 0.75)) + d * clamp((this.beta + this.steer * (hand ? 1.15 : 0.68)) * 6, -3.6, 3.6)
    // a tail that came out by itself, or by a knock, is brought back
    else if (Math.abs(this.beta) > 0.16 && vf > 4) to += clamp((this.beta - Math.sign(this.beta) * 0.16) * 3.2, -1.6, 1.6)
    const k = 1 - Math.exp(-h * s.firm * (1.9 - 0.9 * clamp((fast - 8) / 12, 0, 1)) * (n / this.wheels.length) * Math.min(1, fast / 2.5) * (0.4 + 0.6 * this.grip) * (this.dazed > 0 ? 0.12 : 1)), f = (to - yr) * k
    V[3] += ux * f; V[4] += uy * f; V[5] += uz * f
  }

  // automatic gearbox
  _gears(h, vf, gas, back) {
    const s = this.spec, v = Math.abs(vf), cut = s.shift * (1 + this.act.gearLoss * 1.6)
    if (this.shift > 0) { this.shift -= h; return }
    if (this.hold > 0) this.hold -= h
    if (back) { if (this.gear >= 0) { this.gear = -1; this.shift = cut * 0.5 } return }
    if (this.gear < 0) { if (gas > 0 || vf > 0.5) { this.gear = 1; this.shift = cut * 0.5 } return }
    if (!this.gear) this.gear = 1
    const g = this.gear, x = v / s.top[g - 1]
    if (g > (Math.min(this.act.topGear, s.gears) - 1)) { if (g > s.gears) this.gear = s.gears } else if (x > 0.52 + 0.42 * gas && this.hold <= 0 && this.on && this.burn < 0.5) { this.gear++; this.shift = cut; this.hold = 0.5; return }
    if (g > 1 && this.hold <= 0 && v < s.top[g - 2] * (0.36 + 0.42 * gas)) { this.gear--; this.shift = cut * 0.7; this.hold = 0.35 }
  }

  // A motorcycle is held up by its rider (or its stand): the body leans into the bend and the front wheel follows the lean.
  // `lean` is positive to the right, as the game has it. Returns the angle of the front wheel.
  _ride(h, vf, steer) {
    const s = this.spec, b = this.body, V = b.V, R = b.R, fx = R[2], fy = R[5], fz = R[8]
    this.lean = Math.asin(clamp(R[3], -1, 1))
    this.nose = this.tail = 1
    this.ask = 0
    if (this.fallen) return 0
    const q = Math.max(3, Math.abs(vf)), low = clamp((Math.abs(vf) - 2.5) / 4, 0, 1), most = s.mu * GRAVITY * (LEAN - 0.25 * this.wet)
    // the machine turns as the bars ask at once, and the lean follows as fast as a body can: the other way round it feels late
    const ay = this.ask = this.steer * Math.min(most, s.spin * q, q * q * Math.tan(lockOf(s, vf)) / s.wheelBase) * low
    const to = this.ridden || Math.abs(vf) > 1.5 ? -Math.atan(ay / GRAVITY / LEANS) : -0.2
    const wf = V[3] * fx + V[4] * fy + V[5] * fz, grip = this.on ? 1 : 0.35
    const quick = (Math.abs(to) < Math.abs(this.leanTo) || to * this.leanTo < 0 ? 9 : 7.5) * h
    this.leanTo += clamp(to - this.leanTo, -quick, quick)
    const f = ((this.leanTo - this.lean) * 210 - wf * 25 - (Math.abs(this.lean) > 0.92 ? (this.lean - Math.sign(this.lean) * 0.92) * 260 : 0)) * h * grip
    V[3] += fx * f; V[4] += fy * f; V[5] += fz * f
    const tl = ay / q * (vf < 0 ? -1 : 1)
    this.round = low; this.roundTo = tl + (this.beta - clamp(this.beta, -0.1, 0.1)) * 3 * low
    // front wheel up or rear wheel up: the rider closes the throttle, lets the brake go, and leans against it
    const pitch = Math.asin(clamp(fy, -1, 1)) - this._hill()
    if (this.on) {
      this.tail = clamp(1 - (pitch - 0.2) / 0.22, 0, 1); this.nose = clamp(1 + (pitch + 0.03) / 0.09, 0, 1)
      // deep in a bend there is little left for the throttle and the brake
      const k = 1 - 0.75 * Math.min(1, (this.lean / 0.85) ** 2); this.tail *= k; this.nose *= 0.35 + 0.65 * k
      const wp = V[3] * R[0] + V[4] * R[3] + V[5] * R[6], g = (Math.max(0, pitch - 0.3) * 40 + Math.min(0, pitch + 0.1) * 40 - wp * 2.5) * h
      V[3] += R[0] * g; V[4] += R[3] * g; V[5] += R[6] * g
    }
    return this.steer * lockOf(s, vf) * (1 - low) + clamp(Math.atan(s.wheelBase * ay / (q * q)), -0.5, 0.5) * (vf < 0 ? -1 : 1)
  }
  // slope of the road under the wheels, along the way we point
  _hill() {
    let n = 0, a = 0
    const R = this.body.R
    for (const w of this.wheels) if (w.contact) { const fx = R[2], fz = R[8], l = Math.hypot(fx, fz) || 1; a -= Math.atan((w.nx * fx + w.nz * fz) / l / Math.max(0.2, w.ny)); n++ }
    return n ? a / n : this.hill * 0.98 || 0
  }

  // pushed back onto its wheels by somebody: a heave, and the weight does the rest
  upright(h) {
    const V = this.body.V, R = this.body.R, up = R[4]
    if ((this.push -= h) <= 0 || up > 0.97 && this.on >= 3 && Math.abs(V[3] * R[2] + V[4] * R[5] + V[5] * R[8]) < 0.3) { this.push = 0; return }
    // roll about its own length, the short way
    const side = R[1] * R[8] - R[7] * R[2], way = Math.abs(side) < 0.05 ? this.pushWay ||= 1 : (this.pushWay = side > 0 ? 1 : -1)
    const fl = Math.hypot(R[2], R[8]) || 1, ax = R[2] / fl, az = R[8] / fl, w = V[3] * ax + V[5] * az, want = way * (up > 0.75 ? Math.min(1.1, Math.acos(Math.min(1, up)) * 2) : up > 0.4 ? 1.3 : 2.6), k = Math.min(1, h * (up > 0.75 ? 16 : 9))
    V[3] += ax * (want - w) * k; V[5] += az * (want - w) * k; V[4] *= 1 - k * 0.3
    if (up < 0.35) V[1] += (0.9 - V[1]) * k
  }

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
    this.still = e < 0.012 && !(this.push > 0) && (this.on >= 2 || this.body.touch > 0) ? this.still + h : 0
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
