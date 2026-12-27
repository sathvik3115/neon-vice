// The smaller noises of the car the player sits in: tyres by surface and slip, springs and bump stops, gears, brakes,
// loose bodywork, stones, a turbo that lets go. Reads what physics/car.js tells about each wheel; without it, `slip` has to do.
import { clamp } from './dsp.js'

const R = Math.random
export const BIKES = new Set(['bike', 'vtwin', 'twin', 'single', 'scooter'])
export const HEAVY = new Set(['diesel', 'bus', 'bigrig'])
const SQUEAKY = new Set(['cruiser', 'van', 'diesel', 'bus', 'bigrig'])

// 0 whole to 1 gone, whoever keeps the books: parts of physics/injury.js, or the old condition
export function sickOf(car) {
  const e = car?.dmg?.inj?.engine
  if (Number.isFinite(e)) return clamp(e, 0, 1)
  return Number.isFinite(car?.hp) ? clamp((420 - car.hp) / 400, 0, 0.9) : 0
}
export function looseOf(car) {
  const i = car?.dmg?.inj
  if (i?.zone) { let s = car.dmg.loose ? 0.8 : 0; for (const z of i.zone) s += z; return clamp(s / 2.2, 0, 1) }
  return car?.dmg?.loose ? 0.8 : Number.isFinite(car?.hp) ? clamp((800 - car.hp) / 800, 0, 0.7) : 0
}

// the revs of the physics on the scale of the engine heard: its own idle and red line
export function revsOf(car, p) {
  if (!(car.rpm > 0) || !car.wheels?.length) return 0
  const s = car.motion?.car?.spec
  return s ? p.idle + clamp((car.rpm - s.idle) / (s.red - s.idle), -0.3, 1.06) * (p.red - p.idle) : Math.min(car.rpm, p.red * 1.06)
}

// how the tyres do: bite 0..1 (rubber letting go), rub in m/s, low when locked or spinning rather than sliding sideways,
// soft: share of the weight on loose ground, surf: what most of them stand on, on: wheels that touch
const T = { bite: 0, rub: 0, low: 0, soft: 0, surf: 1, on: 0, load: 0 }
export function tyresOf(car, speed) {
  const W = car.wheels
  if (!W?.length || W[0].slipLat === undefined) {
    const slip = Number.isFinite(car.slip) ? Math.abs(car.slip) : 0, on = car.grounded !== false
    T.bite = on ? clamp((slip - 3.6) / 7, 0, 1) : 0; T.rub = slip; T.low = 0; T.surf = car.surf ?? 1; T.soft = T.surf > 2 && T.surf < 6 ? 1 : 0; T.on = on ? 4 : 0; T.load = 0
    return T
  }
  const ref = Math.max(3, Math.abs(speed))
  let sum = 0, bite = 0, rub = 0, low = 0, soft = 0, on = 0, best = -1, surf = car.surf ?? 1, most = 0
  for (const w of W) {
    if (!w.contact || !(w.load > 0)) continue
    on++; sum += w.load; if (w.load > most) most = w.load
    const a = Math.abs(w.slipLat || 0) / ref / 0.13, q = Math.abs(w.slipLong || 0) / 0.1, rho = Math.hypot(a, q), v = Math.hypot(w.slipLat || 0, (w.slipLong || 0) * ref), loose = w.surf > 2 && w.surf < 6
    if (loose) soft += w.load
    // past its best grip a tyre starts to talk; it needs some speed over the ground to be heard
    const b = clamp((rho - 1.05) / 2.6, 0, 1) * clamp((v - 0.7) / 3.5, 0, 1)
    if (!loose) { bite += b * w.load; low += b * w.load * (q > a ? 1 : 0) }
    rub += v * w.load
    if (w.load > best) { best = w.load; surf = w.surf }
  }
  T.on = on; T.load = most; T.surf = surf; T.soft = sum ? soft / sum : 0; T.bite = sum ? Math.min(1, (bite / sum) * 1.6) : 0; T.low = bite ? low / bite : 0; T.rub = sum ? rub / sum : 0
  return T
}

export class CarLife {
  constructor(play) { this.play = play; this.reset() }
  reset() { this.car = null; this.last = []; this.t = { spring: 0, stop: 0, rattle: 0, stone: 0, chirp: 0, squeak: 0, gear: 0 }; this.air = 0; this.ends = null; this.gear = null; this.load = 0; this.hand = false; this.brake = 0; this.bite = 0; this.was = 0 }

  // pedal -1..1, load 0..1, x: revs as a share of the red line; tyre: from tyresOf
  update(dt, car, { cls, p, speed, pedal, load, x, tyre, handbrake, shifted, wet }) {
    if (car !== this.car) { this.reset(); this.car = car; this.gear = car.gear; for (const w of car.wheels || []) this.last.push(w.travel || 0) }
    const t = this.t, v = Math.abs(speed), W = car.wheels, bike = BIKES.has(cls), heavy = HEAVY.has(cls), say = this.play
    for (const k in t) if (t[k] > 0) t[k] -= dt
    // springs, dampers and what they stop against
    if (W?.length && W[0].travel !== undefined) {
      let up = 0
      const mean = ((car.def?.mass || 1500) * 9.81) / W.length
      for (let i = 0; i < W.length; i++) { const w = W[i], u = ((w.travel || 0) - (this.last[i] || 0)) / dt; this.last[i] = w.travel || 0; if (w.contact && Math.abs(u) > Math.abs(up)) up = u }
      const hit = Math.abs(up)
      // the physics counts how often a spring reached its end; without that a jump in load has to do
      let ends = null
      if (W[0].stop !== undefined) { ends = 0; for (const w of W) ends += w.stop }
      const end = ends === null ? tyre.load > mean * 3.4 : this.ends !== null && ends > this.ends
      this.ends = ends
      if (end && t.stop <= 0) { t.stop = 0.28; t.spring = 0.15; say('car/stop', { volume: clamp((tyre.load / mean - 2.4) / 5, 0.25, 1), pitch: heavy ? 0.75 : bike ? 1.3 : 1 }) }
      else if (hit > 0.55 && t.spring <= 0) { t.spring = 0.13; say('car/spring', { volume: clamp((hit - 0.35) / 2.2, 0.12, 1), pitch: heavy ? 0.78 : bike ? 1.35 : 1 }) }
      const loose = looseOf(car)
      if (loose > 0.15 && hit > 0.3 && t.rattle <= 0) { t.rattle = 0.1 + R() * 0.25; say('car/rattle', { volume: clamp(loose * hit * 0.8, 0.1, 1) }) }
      // in the air, and down again: rubber that has to catch up
      if (!tyre.on) this.air += dt; else { if (this.air > 0.22 && v > 6 && tyre.soft < 0.5) say('car/chirp', { volume: clamp(this.air * 0.9, 0.2, 0.8) }); this.air = 0 }
    }
    if (bike && v < 0.5) this.air = 0
    // a tyre that lets go all at once
    if (tyre.bite > 0.45 && this.bite < 0.12 && t.chirp <= 0 && tyre.soft < 0.5) { t.chirp = 0.6; say('car/chirp', { volume: clamp(tyre.bite, 0.3, 1) * (1 - wet * 0.5), pitch: heavy ? 0.72 : bike ? 1.2 : 1 }) }
    this.bite += (tyre.bite - this.bite) * Math.min(1, dt * 5)
    // stones against the floor
    if ((tyre.surf === 5 || tyre.surf === 4) && v > 5 && tyre.on && t.stone <= 0) { t.stone = (0.25 + R() * 0.8) / clamp((v + tyre.rub * 2) / 14, 0.4, 3); say('car/stones', { volume: clamp((v + tyre.rub) / 40, 0.12, 0.8) * (tyre.surf === 4 ? 0.4 : 1), pitch: 0.85 + R() * 0.3 }) }
    // gears: a lorry is heard to change, a small car hardly
    const g = car.gear, change = Number.isFinite(g) && Number.isFinite(this.gear) ? g !== this.gear : !!shifted
    if (change && t.gear <= 0) { t.gear = 0.2; say('car/clunk', { volume: heavy ? 0.9 : bike ? 0.5 : 0.32, pitch: heavy ? 0.75 : bike ? 1.5 : 1.1 }) }
    this.gear = g
    // the foot off a blown engine
    if (p?.turbo && this.load > 0.65 && load < 0.2 && x > 0.35) say('car/valve', { volume: clamp(p.turbo * (0.4 + x * 0.6), 0.2, 1), pitch: heavy ? 0.8 : 1 })
    this.load += (load - this.load) * Math.min(1, dt * 9)
    // brakes that sing as an old or heavy one comes to a stand
    this.brake = pedal < -0.15 && speed > 0.4 ? this.brake + dt : 0
    if (this.brake > 0.25 && v < 3.2 && this.was >= 3.2 && t.squeak <= 0 && (SQUEAKY.has(cls) ? R() < 0.6 : R() < 0.12 + looseOf(car) * 0.4)) { t.squeak = 4; say('car/squeak', { volume: 0.4 + R() * 0.6, pitch: heavy ? 0.72 : 0.95 + R() * 0.2 }) }
    this.was = v
    if (handbrake && !this.hand && v < 1.2 && !bike) say('car/lever', { volume: 0.9 })
    this.hand = handbrake
  }
}
