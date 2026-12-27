// What a blow, a bullet or a fall does to a vehicle, worked out on plain numbers: no scene, no game, so tests can run it.
// `dv` is the change of speed of the body in m/s, along the way it was pushed. The rest follows from where it was hit.
// State is kept per part, 0 = whole, 1 = gone. `drive` is what the wheels, the engine and the steering read (src/physics/car.js).

export const PARTS = ['engine', 'radiator', 'tank', 'gearbox', 'steering', 'brakes']
export const ZONES = ['front', 'rear', 'left', 'right', 'roof', 'fl', 'fr', 'rl', 'rr']
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const ramp = (a, b, x) => clamp((x - a) / (b - a))

// share of the car's condition (hp of 1000) a healthy saloon loses at once: 5 m/s 5 %, 10 a quarter, 17 two thirds
export const loss = (dv) => (dv <= 1.5 ? 0 : Math.pow((dv - 1.5) / 15.5, 1.7) * 650)
// the five steps of the contract, for a healthy saloon
export const stage = (dv) => (dv < 1.5 ? 0 : dv < 5 ? 1 : dv < 10 ? 2 : dv < 17 ? 3 : 4)

const four = (v) => [v, v, v, v]
export const newDrive = () => ({ power: 1, gearLoss: 0, topGear: 99, pull: 0, play: 0, lock: 1, drag: 0, grip: four(1), brake: four(1), spring: four(1), damp: four(1), sag: four(0), toe: four(0), wobble: four(0), flat: four(0), off: four(0) })

// numbers of a vehicle out of cars.json (or the game's own definition of it)
export function specFor(d) {
  const w = d.wheels || {}, kind = d.kind || 'car', at = d.engine?.[2] ?? d.length * 0.35, m = d.mass
  const feet = d.feet || (w.fl ? [w.fl, w.fr, w.rl, w.rr] : w.f ? [[0.15, 0, w.f[2]], [-0.15, 0, w.f[2]], [0.15, 0, w.r[2]], [-0.15, 0, w.r[2]]] : [[1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1]])
  // heavy vehicles stand on frames, small ones fold; a hull or a cabin of a helicopter is thin
  const stiff = kind === 'bike' ? 0.75 : kind === 'heli' ? 0.7 : m > 9000 ? 2.3 : m > 6000 ? 1.9 : m > 3000 ? 1.5 : m > 1950 ? 1.15 : m < 1150 ? 0.92 : 1
  return { kind, length: d.length, width: d.bodyWidth || d.width, height: d.height, feet, wheels: !!(w.fl || w.f), engineZ: at, rear: at < 0, stiff }
}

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

  // one blow. out: { stage, zone, hp, lost: [names], hung: [names], burst: [wheel], offs: [wheel], leak } for whoever shows and tells it
  blow(x, y, z, nx, ny, nz, dv, tough = 1, out = {}) {
    const s = this.spec, R = this.rng, at = this.where(x, y, z, nx, ny, nz)
    // from below: four stops, the springs behind them and the floor each tell their blow; together that is more than the landing
    const k = dv * (at === 'floor' ? 0.6 : 1) / (s.stiff || 1) / Math.sqrt(Math.max(1, tough)), st = stage(k)
    out.stage = st; out.zone = at; out.hp = 0; out.parts = st > 2; out.burst = -1; out.wheel = -1; out.hard = k
    if (!st) return out
    // several knocks in the same place find it already pushed in: the second does less
    out.hp = loss(k)
    const q = ramp(1.5, 17, k), more = ramp(17, 26, k), corner = (x >= 0 ? 0 : 1) + (z >= 0 ? 0 : 2), offside = Math.abs(x) / (s.width / 2), farEnd = Math.abs(z) / (s.length / 2)
    const lateral = ramp(0.45, 0.95, offside), longway = ramp(0.5, 0.95, farEnd)
    const dent = Math.pow(ramp(1.5, 22, k), 0.8)
    // the same light knock over and over does not push the metal in for ever
    const push = (i, v) => { const most = clamp(v * 2 + 0.04), was = this.zone[i]; if (was < most) this.zone[i] = Math.min(most, was + v * (1 - was * 0.5)) }
    const hurt = (p, v) => { if (v > 0) this[p] = clamp(this[p] + v * (0.75 + R() * 0.5)) }
    const wheel = (i, v) => {      // v: how hard the blow reached this wheel
      if (v <= 0 || this.off[i] || !s.wheels) return
      this.susp[i] = clamp(this.susp[i] + v * (0.6 + R() * 0.5))
      if (v > 0.18 && R() < v * 1.5) this.bent[i] = clamp(this.bent[i] + (i % 2 ? -1 : 1) * v * (0.4 + R() * 0.6) * (R() < 0.75 ? 1 : -1), -1, 1)
      if (v > 0.45 && !this.tyre[i] && R() < v * 0.7) { this.tyre[i] = 1; out.burst = i }
      if (this.susp[i] >= 1 && v > 0.75 && R() < 0.6) { this.off[i] = 1; this.tyre[i] = 0; out.wheel = i }
    }
    if (at === 'front' || at === 'rear') {
      const f = at === 'front', deep = Math.max(0, q - 0.22) / 0.78
      push(f ? 0 : 1, dent * (1 - 0.55 * lateral))
      if (lateral > 0) push(5 + corner, dent * lateral)
      if (f !== !!s.rear) {        // the engine is at this end
        hurt('radiator', Math.max(0, q - 0.3) * 1.35)
        hurt('engine', Math.pow(deep, 2) * 0.75 + more * 1.2)
      } else { hurt('gearbox', deep * deep * 0.35 + more * 0.4); if (f) hurt('radiator', Math.max(0, q - 0.45) * 0.5) }
      if (f) { hurt('steering', Math.max(0, q - 0.38) * (0.5 + lateral * 0.6)); hurt('brakes', Math.max(0, q - 0.6) * 0.6) } else hurt('tank', Math.max(0, q - 0.6) * 0.9 + more * 0.5)
      wheel(corner, Math.max(0, q - 0.28) * (0.35 + 0.95 * lateral))
      wheel(corner ^ 1, Math.max(0, q - 0.55) * (0.3 + 0.3 * (1 - lateral)))
    } else if (at === 'left' || at === 'right') {
      push(at === 'left' ? 2 : 3, dent * (1 - 0.55 * longway))
      if (longway > 0) push(5 + corner, dent * longway)
      // a wheel that takes the kerb or the bumper itself
      let near = -1, bd = 0.75
      if (s.wheels) for (let i = 0; i < 4; i++) { const d = Math.abs(s.feet[i][2] - z); if (i % 2 === (x >= 0 ? 0 : 1) && d < bd) { bd = d; near = i } }
      if (near >= 0) { wheel(near, Math.max(0, q - 0.16) * (1.35 - bd)); if (near < 2) hurt('steering', Math.max(0, q - 0.3) * 0.8) }
      if (z < -s.length * 0.18) hurt('tank', Math.max(0, q - 0.55) * 0.7)
      hurt('gearbox', Math.max(0, q - 0.65) * 0.4)
      if (more) hurt('engine', more * 0.9)
    } else if (at === 'floor') {
      // landing: the springs take most of it
      for (let i = 0; i < 4; i++) wheel(i, Math.max(0, q - 0.2) * (0.7 + 0.5 * (i === corner ? 1 : 0)))
      hurt('engine', Math.max(0, q - 0.55) * 0.8 + more); hurt('gearbox', Math.max(0, q - 0.45) * 0.7); hurt('tank', Math.max(0, q - 0.7) * 0.5)
    } else {
      push(4, dent)
      hurt('engine', more * 0.6)
      for (let i = 0; i < 4; i++) this.glass[i] = Math.max(this.glass[i], q > 0.35 ? 2 : q > 0.12 ? 1 : 0)
    }
    this.act()
    return out
  }

  // a bullet at a point; power 1 = pistol. Returns the part it found, or ''
  shot(x, y, z, power = 1) {
    const s = this.spec, R = this.rng, low = y < s.height * 0.62
    let hit = ''
    if (low && Math.abs(z - s.engineZ) < 0.75 && R() < 0.5) { hit = R() < 0.4 ? 'radiator' : 'engine'; this[hit] = clamp(this[hit] + (hit === 'engine' ? 0.035 : 0.12) * power * R() * 2) } else if (y < s.height * 0.5 && z < -s.length * 0.2 && z > -s.length * 0.42 && R() < 0.35) { hit = 'tank'; this.tank = clamp(this.tank + 0.14 * power) }
    if (hit) this.act()
    return hit
  }

  flat(i) { if (this.tyre[i] || this.off[i]) return false; this.tyre[i] = 1; this.act(); return true }

  // how likely this car catches fire now. Only a torn tank or an engine that is finished can burn
  risk(dv) { return this.tank > 0.55 && dv > 9 ? 0.1 + 0.25 * (this.tank - 0.55) / 0.45 : this.engine >= 1 && dv > 12 ? 0.12 : 0 }

  // what it all means for driving
  act() {
    const D = this.drive, s = this.spec, n = s.wheels ? 4 : 0, two = s.kind === 'bike'
    D.power = this.engine >= 1 ? 0 : 1 - 0.72 * Math.pow(this.engine, 1.3)
    D.gearLoss = this.gearbox < 0.15 ? 0 : clamp((this.gearbox - 0.15) * 0.8)
    D.topGear = this.gearbox > 0.85 ? 2 : this.gearbox > 0.6 ? 3 : 99
    let pull = 0, drag = 0
    for (let i = 0; i < n; i++) {
      const front = i < 2, side = i % 2 ? -1 : 1, off = this.off[i], flat = off ? 0 : this.tyre[i], u = this.susp[i]
      D.off[i] = off; D.flat[i] = flat
      D.toe[i] = two ? 0 : this.bent[i] * (front ? 0.07 : 0.04)
      D.wobble[i] = clamp(Math.abs(this.bent[i]) * 0.6 + Math.max(0, u - 0.4) * 0.5) * 0.05
      D.grip[i] = off ? 0.25 : (flat ? 0.55 : 1) * (1 - 0.2 * u)
      D.spring[i] = 1 - 0.6 * u; D.damp[i] = 1 - 0.85 * u; D.sag[i] = 0.07 * u
      D.brake[i] = off ? 0 : clamp(1 - this.brakes * 0.75 - Math.max(0, u - 0.6) * 0.8)
      if (!two) pull += (front ? 1 : 0.35) * (side * (flat * 0.45 + off * 1.1) + this.bent[i] * 0.55)
      drag += flat * 0.25 + off * 1.1
    }
    D.pull = clamp(pull, -1, 1)
    D.play = clamp((this.steering - 0.12) * 1.1)
    D.lock = 1 - 0.55 * Math.max(0, this.steering - 0.3) / 0.7
    D.drag = drag + Math.max(0, this.zone[0] - 0.65) * 0.8 + Math.max(this.zone[5], this.zone[6], this.zone[7], this.zone[8], 0.6) * 1 - 0.6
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
