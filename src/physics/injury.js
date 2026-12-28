// What a blow, a bullet or a fall does to a vehicle, worked out on plain numbers: no scene, no game, so tests can run it.
// `dv` is the change of speed of the body in m/s, along the way it was pushed. The rest follows from where it was hit.
// State is kept per part, 0 = whole, 1 = gone. `drive` is what the wheels, the engine and the steering read (src/physics/car.js).

export const PARTS = ['engine', 'radiator', 'tank', 'gearbox', 'steering', 'brakes']
export const ZONES = ['front', 'rear', 'left', 'right', 'roof', 'fl', 'fr', 'rl', 'rr']
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const ramp = (a, b, x) => clamp((x - a) / (b - a))

// Tough and fun to crash: up to KNOCK (a wall at some 35 km/h) a blow leaves scratches and nothing else, however many. Above
// it the condition (hp of 1000) goes down bit by bit: a wall at 60 km/h takes 13 %, at 100 km/h 27 %. Nothing that matters for
// driving breaks before the condition is under LIGHT (light smoke); under DARK (dark smoke) the engine loses strength;
// at 0 it burns. There is no other way to catch fire by crashing.
export const KNOCK = 10, LIGHT = 500, DARK = 250, SCRATCHED = 700
// condition a healthy saloon loses at once
export const loss = (dv) => (dv <= 3 ? 0 : dv <= KNOCK ? (dv - 3) / (KNOCK - 3) * 12 : 12 + Math.min(dv - KNOCK, 10) * 16 + Math.max(0, dv - KNOCK - 10) * 10)
// what a car rammed by a player loses on top, for chases: also slow pushes tell
export const rammed = (dv) => ramp(1.5, 8, dv) * 140
// steps for whoever shows it: scratch, knock, dents, hard, violent
export const stage = (dv) => (dv < 1.5 ? 0 : dv < 5 ? 1 : dv < KNOCK ? 2 : dv < 24 ? 3 : 4)

// Blows of one car in time: all that lands within one crash (contact points, frames, the bounce after it) is one blow, only
// what goes beyond the part already counted hurts. add() gives the size of the blow so far, or 0; `from` is what was counted.
const ONE = 0.8, FADE = 0.12
export class Crash {
  constructor() { this.reset() }
  reset() { this.sum = this.done = this.from = 0; this.t = this.t0 = -9 }
  add(now, dv) {
    this.sum = this.sum * Math.exp(-Math.max(0, now - this.t) / FADE) + dv; this.t = now
    if (now - this.t0 > ONE || now < this.t0) this.done = 0
    if (this.sum < 1.5 || this.sum < this.done * 1.06 + 0.2) return 0
    if (!this.done) this.t0 = now
    this.from = this.done
    return this.done = this.sum
  }
}

const four = (v) => [v, v, v, v]
export const newDrive = () => ({ power: 1, gearLoss: 0, topGear: 99, pull: 0, play: 0, lock: 1, drag: 0, grip: four(1), brake: four(1), spring: four(1), damp: four(1), sag: four(0), toe: four(0), wobble: four(0), flat: four(0), off: four(0) })

// numbers of a vehicle out of cars.json (or the game's own definition of it)
export function specFor(d) {
  const w = d.wheels || {}, kind = d.kind || 'car', at = d.engine?.[2] ?? d.length * 0.35, m = d.mass
  const feet = d.feet || (w.fl ? [w.fl, w.fr, w.rl, w.rr] : w.f ? [[0.15, 0, w.f[2]], [-0.15, 0, w.f[2]], [0.15, 0, w.r[2]], [-0.15, 0, w.r[2]]] : [[1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1]])
  // heavy vehicles stand on frames, small ones fold; a hull or a cabin of a helicopter is thin
  const stiff = kind === 'bike' ? 0.85 : kind === 'heli' ? 0.7 : m > 9000 ? 2.3 : m > 6000 ? 1.9 : m > 3000 ? 1.5 : m > 1950 ? 1.15 : m < 1150 ? 0.92 : 1
  return { kind, length: d.length, width: d.bodyWidth || d.width, height: d.height, feet, wheels: !!(w.fl || w.f), engineZ: at, rear: at < 0, stiff }
}

const NONE = {}

export class Injury {
  // spec: { kind, length, width, height, feet: [[x, y, z] x4], engineZ, rear: engine behind the middle, stiff: how well it stands a blow (1 = saloon) }
  constructor(spec, rng = Math.random) {
    this.spec = spec; this.rng = rng
    this.drive = newDrive()
    this.reset()
  }

  reset() {
    this.zone = new Float32Array(9)
    for (const p of PARTS) this[p] = 0
    this.susp = four(0); this.tyre = four(0); this.bent = four(0)   // bent: wheel out of line, + turns the car left
    this.off = four(0)
    this.glass = four(0); this.lamps = 0; this.mirrors = 0
    this.act()
  }

  // one part, or a group of them, made good: engine, radiator, tank, gearbox, steering, brakes, wheels, body
  mend(what) {
    if (what === 'wheels') { this.susp.fill(0); this.tyre.fill(0); this.bent.fill(0); this.off.fill(0) } else if (what === 'body') { this.zone.fill(0); this.glass.fill(0); this.lamps = this.mirrors = 0 } else this[what] = 0
    this.act()
  }

  get dead() { return this.engine >= 1 }
  get any() { return PARTS.some(p => this[p] > 0) || this.susp.some(Boolean) || this.tyre.some(Boolean) || this.off.some(Boolean) || this.bent.some(Boolean) || this.zone.some(Boolean) || this.glass.some(Boolean) || this.lamps > 0 || this.mirrors > 0 }

  // which side was struck, from the point and the push (both in the car's own axes: +x left, +y up, +z forward)
  where(x, y, z, nx, ny, nz) {
    const s = this.spec, h = s.height, side = Math.abs(nx), up = Math.abs(ny), end = Math.abs(nz)
    if (up > side && up > end) return ny > 0 && y < h * 0.45 ? 'floor' : 'roof'
    if (end >= side) return z >= 0 ? 'front' : 'rear'
    return x >= 0 ? 'left' : 'right'
  }

  // one blow of `dv`, of which `from` was counted before. tough: condition, 1 = whole (more for armoured ones). how: { share: takes so
  // many times the loss, ram: a player drove into it, frail: aircraft, no blow is small }
  // out: { stage, zone, hp, small, burst: wheel, wheel: wheel, hard } for whoever shows and tells it
  blow(x, y, z, nx, ny, nz, dv, tough = 1, out = {}, from = 0, how = NONE) {
    const s = this.spec, R = this.rng, at = this.where(x, y, z, nx, ny, nz)
    // from below: the springs and the floor each tell their blow; together that is more than the landing
    const f = (at === 'floor' ? 0.55 : 1) / (s.stiff || 1) / Math.sqrt(Math.max(1, tough)), all = dv * f, was = from * f
    const k = was ? Math.sqrt(Math.max(0, all * all - was * was)) : all, small = all < KNOCK && !how.frail
    out.stage = at === 'floor' && small ? 0 : stage(all); out.zone = at; out.hp = 0; out.small = small; out.burst = -1; out.wheel = -1; out.hard = k
    if (!out.stage) return out
    out.hp = (loss(all) - loss(was)) * (how.share || 1) * (how.frail ? 2.5 : 1)
    if (small) out.hp = Math.min(out.hp, Math.max(0, tough * 1000 - SCRATCHED))
    if (how.ram) out.hp += rammed(all) - rammed(was)
    const left = tough - out.hp / 1000, sick = clamp((LIGHT / 1000 - left) / 0.4), corner = (x >= 0 ? 0 : 1) + (z >= 0 ? 0 : 2)
    const lateral = ramp(0.45, 0.95, Math.abs(x) / (s.width / 2)), longway = ramp(0.5, 0.95, Math.abs(z) / (s.length / 2))
    const dent = Math.pow(ramp(2, 38, k), 0.85), q = small ? 0 : ramp(KNOCK, 32, k)
    // the same light knock over and over does not push the metal in for ever
    const push = (i, v) => { const most = small ? Math.min(0.2, v * 1.2) : 1, b = this.zone[i]; if (b < most) this.zone[i] = Math.min(most, b + v * (1 - b) * 0.85) }
    // wear is mild while it does not smoke
    const hurt = (p, v) => { const most = 0.25 + 0.6 * sick; if (v > 0 && this[p] < most) this[p] = Math.min(most, this[p] + v * (0.75 + R() * 0.5)) }
    const wheel = (i, v) => {      // v: how hard the blow reached this wheel
      if (v <= 0 || this.off[i] || !s.wheels) return
      const most = 0.2 + 0.55 * sick
      if (this.susp[i] < most) this.susp[i] = Math.min(most, this.susp[i] + v * (0.3 + R() * 0.3))
      if (!sick) return
      if (R() < v) this.bent[i] = clamp(this.bent[i] + (i % 2 ? -1 : 1) * v * (0.2 + R() * 0.3) * (R() < 0.75 ? 1 : -1), -0.5, 0.5)
      if (v > 0.4 && !this.tyre[i] && R() < v * 0.4) { this.tyre[i] = 1; out.burst = i }
      if (v > 0.6 && all > 24 && R() < 0.35) { this.off[i] = 1; this.tyre[i] = 0; out.burst = -1; out.wheel = i }
    }
    if (at === 'front' || at === 'rear') {
      const fr = at === 'front'
      push(fr ? 0 : 1, dent * (1 - 0.55 * lateral))
      if (lateral > 0) push(5 + corner, dent * lateral)
      if (fr !== !!s.rear) hurt('radiator', q * 0.45); else hurt('gearbox', q * 0.25)
      if (fr) { hurt('steering', q * (0.2 + lateral * 0.25)); hurt('brakes', q * 0.15) } else hurt('tank', q * 0.3)
      wheel(corner, q * (0.35 + 0.65 * lateral))
      wheel(corner ^ 1, q * 0.3 * (1 - lateral))
    } else if (at === 'left' || at === 'right') {
      push(at === 'left' ? 2 : 3, dent * (1 - 0.55 * longway))
      if (longway > 0) push(5 + corner, dent * longway)
      // a wheel that takes the bumper itself
      let near = -1, bd = 0.75
      if (s.wheels) for (let i = 0; i < 4; i++) { const d = Math.abs(s.feet[i][2] - z); if (i % 2 === (x >= 0 ? 0 : 1) && d < bd) { bd = d; near = i } }
      if (near >= 0) { wheel(near, q * (1.2 - bd)); if (near < 2) hurt('steering', q * 0.35) }
      if (z < -s.length * 0.18) hurt('tank', q * 0.25)
      hurt('gearbox', q * 0.12)
    } else if (at === 'floor') {
      for (let i = 0; i < 4; i++) wheel(i, q * 0.6)
      hurt('gearbox', q * 0.25)
    } else {
      push(4, dent)
      for (let i = 0; i < 4; i++) this.glass[i] = Math.max(this.glass[i], q > 0.2 ? 2 : small ? 0 : 1)
    }
    this.tire(left)
    this.act()
    return out
  }

  // the engine follows the condition: whole until the dark smoke, then weaker and weaker
  tire(left) { const w = clamp(1 - left * 1000 / DARK) * 0.7; if (w > this.engine) this.engine = w }

  // a bullet at a point; power 1 = pistol. Returns the part it found, or ''
  shot(x, y, z, power = 1) {
    const s = this.spec, R = this.rng, low = y < s.height * 0.62
    let hit = ''
    if (low && Math.abs(z - s.engineZ) < 0.75 && R() < 0.5) { hit = 'radiator'; this.radiator = clamp(this.radiator + 0.08 * power * R()) } else if (y < s.height * 0.5 && z < -s.length * 0.2 && z > -s.length * 0.42 && R() < 0.35) { hit = 'tank'; this.tank = clamp(this.tank + 0.14 * power) }
    if (hit) this.act()
    return hit
  }

  flat(i) { if (this.tyre[i] || this.off[i]) return false; this.tyre[i] = 1; this.act(); return true }

  // what it all means for driving
  act() {
    const D = this.drive, s = this.spec, n = s.wheels ? 4 : 0, two = s.kind === 'bike'
    D.power = this.engine >= 1 ? 0 : 1 - 0.72 * Math.pow(this.engine, 1.3)
    D.gearLoss = clamp((this.gearbox - 0.3) * 0.6)
    D.topGear = 99
    let pull = 0, drag = 0
    for (let i = 0; i < n; i++) {
      const front = i < 2, side = i % 2 ? -1 : 1, off = this.off[i], flat = off ? 0 : this.tyre[i], u = this.susp[i]
      D.off[i] = off; D.flat[i] = flat
      D.toe[i] = two ? 0 : this.bent[i] * (front ? 0.07 : 0.04)
      D.wobble[i] = clamp(Math.abs(this.bent[i]) * 0.6 + Math.max(0, u - 0.4) * 0.5) * 0.04
      D.grip[i] = off ? 0.25 : (flat ? 0.55 : 1) * (1 - 0.12 * u)
      D.spring[i] = 1 - 0.35 * u; D.damp[i] = 1 - 0.5 * u; D.sag[i] = 0.06 * u
      D.brake[i] = off ? 0 : clamp(1 - Math.max(0, this.brakes - 0.25) * 0.5)
      if (!two) pull += (front ? 1 : 0.35) * (side * (flat * 0.45 + off * 0.8) + this.bent[i] * 0.4)
      drag += flat * 0.25 + off * 1.1
    }
    D.pull = clamp(pull, -1, 1)
    D.play = clamp((this.steering - 0.25) * 0.45)
    D.lock = 1 - 0.2 * Math.max(0, this.steering - 0.3)
    D.drag = drag
    return D
  }

  // ---- on the wire: 6 parts, 9 zones, wheels, glass, lamps
  pack() {
    const h = (v) => Math.round(v * 50), out = []
    for (let i = 0; i < 9; i++) out.push(h(this.zone[i]))
    for (const p of PARTS) out.push(h(this[p]))
    let w = 0
    for (let i = 0; i < 4; i++) { out.push(h(this.susp[i]), h(this.bent[i])); w |= this.tyre[i] << i | this.off[i] << (i + 4) }
    out.push(w, this.glass[0] | this.glass[1] << 2 | this.glass[2] << 4 | this.glass[3] << 6, this.lamps, this.mirrors)
    return out
  }
  unpack(a) {
    let i = 0
    for (let k = 0; k < 9; k++) this.zone[k] = a[i++] / 50
    for (const p of PARTS) this[p] = a[i++] / 50
    for (let k = 0; k < 4; k++) { this.susp[k] = a[i++] / 50; this.bent[k] = a[i++] / 50 }
    const w = a[i++], g = a[i++]
    for (let k = 0; k < 4; k++) { this.tyre[k] = w >> k & 1; this.off[k] = w >> (k + 4) & 1; this.glass[k] = g >> (k * 2) & 3 }
    this.lamps = a[i++]; this.mirrors = a[i++]
    this.act()
    return i
  }
}
