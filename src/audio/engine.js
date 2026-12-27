// Continuous vehicle sound: engine loops built from individual cylinder firings, tyres, wind, sirens.
import { RATE, rng, clamp, lerp, makeBuffer, gain, filter, shaper, panner, noises, Glide, keep } from './dsp.js'

const REF = 3000, CYCLE = 120 / REF, CYCLES = 20

// bank: strength of every second firing, so the two exhaust banks are heard apart.
// fire: when each cylinder fires within the 720 degree cycle (0..1). ring: exhaust note at REF rpm.
export const PROFILES = {
  compact: { idle: 880, red: 6200, gears: [0.24, 0.43, 0.68, 1.04], fire: [0, 0.25, 0.5, 0.75], bias: 0.1, ring: 210, bank: 0.85, damp: 340, rasp: 0.5, lp: [900, 4200], body: [[180, 4], [720, 5]], drive: 1.6, level: 0.105 },
  sedan: { idle: 720, red: 5200, gears: [0.26, 0.47, 0.72, 1.05], fire: [0, 0.165, 0.334, 0.5, 0.668, 0.832], bias: 0.12, ring: 165, bank: 0.72, damp: 300, rasp: 0.32, lp: [620, 2900], body: [[120, 5], [430, 3]], drive: 1.5, level: 0.105 },
  suv: { idle: 680, red: 4700, gears: [0.27, 0.48, 0.73, 1.05], fire: [0, 0.12, 0.25, 0.385, 0.5, 0.62, 0.75, 0.885], bias: 0.2, ring: 118, bank: 0.7, damp: 230, rasp: 0.4, lp: [560, 2500], body: [[92, 6], [330, 4]], drive: 1.9, level: 0.115 },
  van: { idle: 640, red: 4100, gears: [0.24, 0.44, 0.7, 1.05], fire: [0, 0.25, 0.5, 0.75], bias: 0.16, ring: 142, bank: 0.9, damp: 300, rasp: 0.9, lp: [760, 2700], body: [[105, 5], [980, 4]], drive: 2, level: 0.115 },
  muscle: { idle: 700, red: 5700, gears: [0.29, 0.5, 0.75, 1.05], fire: [0, 0.095, 0.25, 0.4, 0.5, 0.595, 0.75, 0.9], bias: 0.34, ring: 96, bank: 0.8, damp: 190, rasp: 0.5, lp: [800, 4400], body: [[82, 7], [285, 5]], drive: 2.8, level: 0.1 },
  sport: { idle: 920, red: 7400, gears: [0.22, 0.38, 0.56, 0.78, 1.04], fire: [0, 0.167, 0.333, 0.5, 0.667, 0.833], bias: 0.1, ring: 255, bank: 0.6, damp: 430, rasp: 0.6, lp: [1050, 6600], body: [[210, 4], [1250, 5]], drive: 2.4, level: 0.115 },
  hyper: { idle: 1020, red: 8300, gears: [0.2, 0.35, 0.53, 0.76, 1.04], fire: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => i / 12), bias: 0.07, ring: 330, bank: 0.5, damp: 520, rasp: 0.5, lp: [1300, 8600], body: [[250, 4], [1750, 6]], drive: 2.6, level: 0.115 },
  bike: { idle: 1150, red: 9800, gears: [0.2, 0.34, 0.5, 0.68, 0.85, 1.04], fire: [0, 0.27, 0.5, 0.77], bias: 0.2, ring: 300, bank: 0.72, damp: 420, rasp: 0.8, lp: [1300, 7200], body: [[230, 5], [1450, 6]], drive: 2.8, level: 0.1 },
  diesel: { idle: 560, red: 2500, gears: [0.12, 0.22, 0.36, 0.55, 0.78, 1.05], fire: [0, 0.166, 0.335, 0.5, 0.664, 0.835], bias: 0.16, ring: 112, bank: 0.82, damp: 240, rasp: 1.7, lp: [900, 2700], body: [[78, 6], [1050, 6]], drive: 2.3, level: 0.12 },
  plane: { idle: 700, red: 2700, gears: [1.1], direct: 1, fire: [0, 0.25, 0.5, 0.75], bias: 0.2, ring: 126, bank: 0.8, damp: 210, rasp: 0.9, lp: [700, 3000], body: [[110, 5], [480, 4]], drive: 2, level: 0.12 },
  pedal: { idle: 700, red: 5000, gears: [1.1], direct: 1, fire: [0, 0.5], bias: 0.1, ring: 200, bank: 0.8, damp: 300, rasp: 0.1, lp: [600, 900], body: [[140, 5], [640, 5]], drive: 1, level: 0 },
  outboard: { idle: 760, red: 5600, gears: [1.1], direct: 1, fire: [0, 0.167, 0.333, 0.5, 0.667, 0.833], bias: 0.18, ring: 190, bank: 0.7, damp: 300, rasp: 0.7, lp: [800, 3600], body: [[140, 5], [640, 5]], drive: 2, level: 0.11 },
}

// a vehicle's `kind` wins over its class; helicopters have a voice of their own below
const KINDS = { race: 'hyper', bike: 'bike', motorcycle: 'bike', scooter: 'bike', truck: 'diesel', bus: 'diesel', lorry: 'diesel', boat: 'outboard', plane: 'plane', jetski: 'outboard' }
export const engineOf = (car) => car?.def?.pedal ? 'pedal' : KINDS[car?.def?.kind] || KINDS[car?.def?.class] || (PROFILES[car?.def?.class] ? car.def.class : 'sedan')
export const isHeli = (car) => car?.def?.kind === 'heli' || car?.def?.class === 'heli'

const loops = new Map()
function engineLoop(cls, load) {
  const key = cls + load
  if (loops.has(key)) return loops.get(key)
  const p = PROFILES[cls], r = rng(cls.length * 97 + cls.charCodeAt(0) + (load ? 5 : 0))
  const cyc = Math.round(CYCLE * RATE), n = cyc * CYCLES, d = new Float32Array(n)
  const strength = p.fire.map((_, i) => (1 - p.bias + r() * p.bias * 2) * (i & 1 ? p.bank : 1)), detune = p.fire.map(() => 1 + (r() - 0.5) * p.bias * 0.5)
  const len = Math.floor(RATE * 0.05), grit = Math.floor(RATE * 0.02), w = 2 * Math.PI / RATE, damp = p.damp * (load ? 1 : 1.5)
  // pressure pulse ringing in the pipe plus its overtones, one shape per cylinder
  const pulses = detune.map((k) => {
    const f = p.ring * k, a = new Float32Array(len)
    for (let i = 0; i < len; i++) {
      const t = i / RATE, e = Math.exp(-t * damp)
      a[i] = (Math.sin(w * f * i) + 0.42 * Math.sin(w * f * 2.03 * i + 0.6) * Math.exp(-t * damp * 0.8) + (load ? 0.3 : 0.12) * Math.sin(w * f * 4.1 * i) * Math.exp(-t * damp * 1.6)) * (1 - Math.exp(-t * (load ? 11000 : 3200))) * e
    }
    return a
  })
  const ge = new Float32Array(grit).map((_, i) => p.rasp * (load ? 0.75 : 0.4) * Math.exp((-i / RATE) * damp * 2.6) * (1 - i / grit)), soft = load ? 0.5 : 0.25
  for (let c = 0; c < CYCLES; c++) for (let k = 0; k < p.fire.length; k++) {
    const at = Math.round((c + p.fire[k] + (r() - 0.5) * 0.006) * cyc) + n, miss = !load && r() < 0.12 ? 0.45 : 1
    const g = strength[k] * miss * (1 + (r() - 0.5) * (load ? 0.1 : 0.28)), a = pulses[k]
    let q = at % n
    for (let i = 0; i < len; i++) { d[q] += a[i] * g; if (++q === n) q = 0 }
    q = at % n
    let y = 0
    // combustion grit, different on every firing
    for (let i = 0; i < grit; i++) { y += ((r() * 2 - 1) - y) * soft; d[q] += y * ge[i] * g; if (++q === n) q = 0 }
  }
  let mean = 0, sq = 0
  for (let i = 0; i < n; i++) mean += d[i]
  mean /= n
  for (let i = 0; i < n; i++) { d[i] -= mean; sq += d[i] * d[i] }
  const s = 0.26 / Math.sqrt(sq / n)
  for (let i = 0; i < n; i++) d[i] *= s
  const b = keep(makeBuffer(d))
  loops.set(key, b)
  return b
}

const source = (ctx, buf, to, off = 0) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; if (to) s.connect(to); s.start(ctx.currentTime, off); return s }

// speed and throttle to rpm through a simulated automatic box
export class Gearbox {
  constructor(p) { this.set(p) }
  set(p) { this.p = p; this.gear = 0; this.rpm = p.idle; this.shift = 0; this.hold = 0; this.shifted = 0 }
  update(dt, speed, top, throttle, grounded, clutch) {
    const p = this.p, v = Math.abs(speed), drive = Math.max(0, speed < -0.5 ? -throttle : throttle)
    const at = (g) => (v / (top * p.gears[g])) * p.red
    this.shift = Math.max(0, this.shift - dt); this.hold = Math.max(0, this.hold - dt); this.shifted = 0
    if (speed < -0.5) this.gear = 0
    else if (!this.hold && grounded) {
      const up = p.red * lerp(0.52, 0.95, drive), down = p.red * lerp(0.24, 0.5, drive)
      if (this.gear < p.gears.length - 1 && at(this.gear) > up) { this.gear++; this.shift = 0.16; this.hold = 0.42; this.shifted = 1 }
      else if (this.gear > 0 && at(this.gear) < down && at(this.gear - 1) < p.red * 0.86) { this.gear--; this.shift = 0.1; this.hold = 0.3; this.shifted = -1 }
    }
    // a propeller has no gears: revs follow the lever first and the speed second
    if (p.direct) {
      const want = p.idle + (p.red - p.idle) * clamp(drive * 0.6 + (v / top) * 0.42 + (grounded ? 0 : drive * 0.2), 0, 1)
      this.rpm += (want - this.rpm) * Math.min(1, dt * 3.2); this.load = drive; this.gear = 0
      return this.rpm
    }
    let want = Math.max(p.idle, at(this.gear))
    if (!grounded || clutch) want = Math.max(want, lerp(p.idle, p.red * 0.97, drive))
    // slipping clutch or converter off the line
    else if (this.gear === 0) want = Math.max(want, p.idle + drive * (p.red * 0.42 - p.idle) * clamp(1.6 - v / (top * 0.12), 0, 1))
    want = Math.min(want, p.red * 1.02)
    const rate = want > this.rpm ? 9 : this.shift > 0 ? 16 : 6.5
    this.rpm += (want - this.rpm) * Math.min(1, dt * rate)
    this.load = this.shift > 0 ? 0.08 : drive
    return this.rpm
  }
}

// one engine: two phase-locked loops (under load, trailing throttle) crossfaded into the exhaust filters
export class EngineVoice {
  constructor(ctx, out, { full = true } = {}) {
    this.ctx = ctx; this.full = full; this.cls = null
    this.out = gain(ctx, 0, out); this.level = new Glide(this.out.gain, 0)
    this.b2 = filter(ctx, 'peaking', 400, 1.4, filter(ctx, 'highpass', 32, 0.7, this.out)); this.b1 = filter(ctx, 'peaking', 120, 1.2, this.b2)
    this.lp = filter(ctx, 'lowpass', 1200, 0.8, this.b1)
    this.load = gain(ctx, 0); this.coast = gain(ctx, 1)
    this.gl = new Glide(this.load.gain, 0); this.gc = new Glide(this.coast.gain, 1); this.cut = new Glide(this.lp.frequency, 1200)
  }
  set(cls) {
    if (!PROFILES[cls]) cls = 'sedan'
    if (cls === this.cls) return
    this.cls = cls
    const p = this.p = PROFILES[cls], c = this.ctx
    this.kill()
    if (this.full) this.drive?.disconnect(); this.load.disconnect(); this.coast.disconnect()
    this.drive = this.full ? shaper(c, p.drive, this.lp) : this.lp
    this.load.connect(this.drive); this.coast.connect(this.drive)
    this.b1.frequency.value = p.body[0][0]; this.b1.gain.value = p.body[0][1]; this.b2.frequency.value = p.body[1][0]; this.b2.gain.value = p.body[1][1]
    this.src = [source(c, engineLoop(cls, true), this.load)]
    if (this.full) this.src.push(source(c, engineLoop(cls, false), this.coast))
    this.rate = this.src.map((s) => new Glide(s.playbackRate, p.idle / REF))
  }
  update(rpm, load, vol, now, doppler = 1) {
    if (!this.p) return
    const p = this.p, x = clamp((rpm - p.idle) / (p.red - p.idle), 0, 1)
    for (const r of this.rate) r.to((rpm / REF) * doppler, now, 0.03)
    this.gl.to(this.full ? 0.18 + load * 0.82 : 1, now, 0.05); this.gc.to(1 - load * 0.75, now, 0.05)
    this.cut.to(lerp(p.lp[0], p.lp[1], Math.min(1, x * 0.62 + load * 0.38)), now, 0.05)
    this.level.to(vol * p.level * (0.55 + x * 0.3 + load * 0.35), now, 0.06)
  }
  kill() { for (const s of this.src || []) { try { s.stop() } catch (e) { /* not started */ } s.disconnect() } this.src = null }
  dispose() { this.kill(); this.out.disconnect() }
}

// tables without anything above 12 kHz
const SLOW = 32000
let _squeal = null
function squeal() {
  if (_squeal) return _squeal
  const n = SLOW * 3, d = new Float32Array(n), r = rng(404)
  // three rubber modes whose pitch wanders; loop points hidden by a crossfade
  const len = n + 3200, raw = new Float32Array(len)
  for (const [f, g] of [[880, 1], [1075, 0.7], [1630, 0.34]]) {
    let ph = 0, wob = 0, amp = 0.6, a2 = 0.6, tgt = 0
    for (let i = 0; i < len; i++) {
      if (i % 467 === 0) { tgt = (r() * 2 - 1); a2 = 0.35 + r() * 0.65 }
      wob += (tgt - wob) * 0.00165; amp += (a2 - amp) * 0.0021
      ph += (f * (1 + wob * 0.055)) / SLOW
      const s = ph % 1
      raw[i] += (Math.sin(6.2832 * s) + 0.45 * Math.sin(12.566 * s) + 0.2 * Math.sin(18.85 * s)) * amp * g
    }
  }
  for (let i = 0; i < n; i++) d[i] = i < 3200 ? raw[i] * (i / 3200) + raw[n + i] * (1 - i / 3200) : raw[i]
  for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * 0.7) * 0.6
  return (_squeal = keep(makeBuffer(d, SLOW)))
}

// tyre squeal on hard ground, gravel hiss off it, plus wind and road rumble with speed
export class RoadNoise {
  constructor(ctx, out) {
    const N = noises()
    this.ctx = ctx
    this.screech = gain(ctx, 0, out); this.gScreech = new Glide(this.screech.gain, 0)
    const band = filter(ctx, 'bandpass', 1300, 0.45, this.screech)
    this.sq = source(ctx, squeal(), gain(ctx, 0.8, band)); this.rate = new Glide(this.sq.playbackRate, 1)
    const nb = filter(ctx, 'bandpass', 1900, 0.8, gain(ctx, 0.55, this.screech)); this.n1 = source(ctx, N.white, nb, 0.3)
    const gr = this.grav = gain(ctx, 0, out); this.gGravel = new Glide(gr.gain, 0)
    this.n2 = source(ctx, N.pink, filter(ctx, 'bandpass', 820, 0.5, gr), 1.1)
    this.wind = gain(ctx, 0, out); this.gWind = new Glide(this.wind.gain, 0)
    this.wf = filter(ctx, 'bandpass', 500, 0.45, this.wind); this.fWind = new Glide(this.wf.frequency, 500)
    this.n3 = source(ctx, N.pink, this.wf, 2)
    this.rumble = gain(ctx, 0, out); this.gRumble = new Glide(this.rumble.gain, 0)
    this.n4 = source(ctx, N.brown, filter(ctx, 'lowpass', 170, 0.8, this.rumble), 0.7)
    // water thrown up by tyres on a wet road, or by a hull
    this.wash = gain(ctx, 0, out); this.gWash = new Glide(this.wash.gain, 0)
    this.sf = filter(ctx, 'bandpass', 3600, 0.5, this.wash); this.fWash = new Glide(this.sf.frequency, 3600)
    this.n5 = source(ctx, N.white, this.sf, 2.6)
  }
  update(speed, slip, grounded, handbrake, soft, now, { wet = 0, hull = false, open = false, air = false } = {}) {
    const v = Math.abs(speed), s = clamp(v / 58, 0, 1.1)
    const run = Math.min(1, v / 26)
    this.gWash.to(air ? 0 : hull ? Math.pow(run, 1.3) * 0.26 : grounded && !soft ? wet * Math.pow(run, 1.2) * 0.12 : 0, now, 0.12); this.fWash.to(hull ? 700 + run * 900 : 2600 + run * 1700, now, 0.2)
    if (hull || air) { grounded = false; slip = 0 }
    // rubber lets go more quietly on a wet surface
    slip *= 1 - wet * 0.35
    let bite = grounded ? clamp((slip - 3.6) / 7, 0, 1) : 0
    if (grounded && handbrake && v > 5) bite = Math.max(bite, clamp((v - 5) / 14, 0.15, 0.6))
    this.gScreech.to(soft ? 0 : Math.pow(bite, 0.8) * 0.17, now, bite ? 0.035 : 0.09)
    this.rate.to(lerp(0.86, 1.14, clamp(slip / 16 + v / 120, 0, 1)), now, 0.08)
    this.gGravel.to(grounded && soft ? clamp(v / 18, 0, 1) * 0.13 + bite * 0.24 : 0, now, 0.07)
    this.gWind.to(s * s * (open ? 0.34 : 0.2), now, 0.12); this.fWind.to(lerp(340, 1250, Math.min(1, s)), now, 0.15)
    this.gRumble.to(grounded ? Math.min(1, v / 30) * 0.2 : 0, now, 0.06)
  }
  silence(now) { for (const g of [this.gScreech, this.gGravel, this.gWind, this.gRumble, this.gWash]) g.to(0, now, 0.08) }
  dispose() { for (const s of [this.sq, this.n1, this.n2, this.n3, this.n4, this.n5]) { try { s.stop() } catch (e) { /* already stopped */ } } }
}

// pitch over one cycle of each service's siren, u from 0 to 1: a wail, a fast yelp, two tones, and a motor that winds up and down
const swing = (u) => 0.5 - 0.5 * Math.cos(6.283185 * u)
const SIREN = {
  wail: [4.4, 0.0016, (u) => 620 + 830 * Math.pow(swing(u), 0.8)], yelp: [0.4, 0.004, (u) => 640 + 780 * Math.pow(1 - u, 1.4)],
  hilo: [1.24, 0.0016, (u) => (u < 0.5 ? 960 : 720)], motor: [7, 0.0009, (u) => 250 + 330 * Math.pow(swing(u), 0.6)],
}
const sirens = new Map()
export function sirenLoop(kind = 'hilo') {
  if (sirens.has(kind)) return sirens.get(kind)
  const [secs, slide, pitch] = SIREN[kind], glide = slide * 1.5, n = Math.round(SLOW * secs), d = new Float32Array(n), f = new Float32Array(n), growl = kind === 'motor'
  let cycles = 0, y = pitch(0)
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { y += (pitch(i / n) - y) * glide; f[i] = y }
  for (let i = 0; i < n; i++) cycles += f[i] / SLOW
  // whole number of cycles, so the loop point is silent
  const k = Math.round(cycles) / cycles
  let ph = 0
  for (let i = 0; i < n; i++) {
    ph += (f[i] * k) / SLOW
    const a = 6.283185 * (ph % 1)
    d[i] = growl ? Math.tanh((Math.sin(a) + 0.7 * Math.sin(2 * a) + 0.55 * Math.sin(3 * a + 0.6) + 0.3 * Math.sin(4 * a)) * 1.5) * 0.66 : Math.tanh((Math.sin(a) + 0.5 * Math.sin(2 * a + 0.4) + 0.42 * Math.sin(3 * a) + 0.2 * Math.sin(5 * a)) * 1.3) * 0.62
  }
  const b = keep(makeBuffer(d, SLOW))
  sirens.set(kind, b)
  return b
}
// which channel and which siren belong to a vehicle; null for everybody else
export const serviceOf = (v) => {
  const id = v?.carId || v?.def?.id || ''
  if (id === 'ambulance') return 'ambulance'
  if (id === 'firetruck') return 'fire'
  return v?.beacon || v?.def?.police || id === 'police' || id === 'swat' ? 'police' : null
}

// heavy tables to build ahead of time, one per step
export const WARM = [squeal, ...Object.keys(SIREN).map((k) => () => sirenLoop(k)), ...Object.keys(PROFILES).map((k) => () => { engineLoop(k, true); engineLoop(k, false) })]

// moving loop with its own filter and pan; `place` is fed by the listener maths in Audio.js
export class Emitter {
  constructor(ctx, out) {
    this.ctx = ctx
    this.pan = panner(ctx, 0, out); this.gp = this.pan.pan ? new Glide(this.pan.pan, 0) : null
    this.vol = gain(ctx, 0, this.pan); this.gv = new Glide(this.vol.gain, 0)
    this.lp = filter(ctx, 'lowpass', 8000, 0.5, this.vol); this.gf = new Glide(this.lp.frequency, 8000)
    this.input = this.lp; this.car = null; this.last = null
  }
  place(s, vol, now) { this.gv.to(vol * s.gain, now, 0.07); this.gp?.to(s.pan, now, 0.06); this.gf.to(s.lp, now, 0.08) }
  mute(now) { this.gv.to(0, now, 0.06) }
  dispose() { this.pan.disconnect() }
}

// tyres of a passing vehicle: most of what is heard from the kerb
export class TyreWash {
  constructor(ctx, out, i) {
    this.g = gain(ctx, 0, out); this.v = new Glide(this.g.gain, 0)
    this.f = filter(ctx, 'bandpass', 900, 0.45, this.g); this.c = new Glide(this.f.frequency, 900); this.src = source(ctx, noises().pink, this.f, i * 0.7)
  }
  update(speed, wet, hull, now) { const u = Math.min(1, speed / 28); this.v.to(Math.pow(u, 1.3) * (hull ? 0.2 : 0.26 + wet * 0.16), now, 0.1); this.c.to(hull ? 620 : 800 + u * 350 + wet * 1300, now, 0.2) }
}

export class SirenVoice extends Emitter {
  constructor(ctx, out, i) { super(ctx, out); this.n = i; this.tune = 1 + i * 0.017; this.kind = null; this.set('wail') }
  set(kind) {
    if (kind === this.kind) return
    this.kind = kind
    if (this.src) { try { this.src.stop() } catch (e) { /* already stopped */ } this.src.disconnect() }
    this.src = source(this.ctx, sirenLoop(kind), this.input, (this.n * 0.31) % SIREN[kind][0]); this.rate = new Glide(this.src.playbackRate, 1)
  }
  dispose() { try { this.src.stop() } catch (e) { /* already stopped */ } super.dispose() }
}

// rotor and turbine loops whose speed follows the spool; `src` buffers arrive from the bank
export class HeliVoice extends Emitter {
  constructor(ctx, out) {
    super(ctx, out)
    this.rotor = gain(ctx, 1, this.input); this.turbine = gain(ctx, 0, this.input); this.gt = new Glide(this.turbine.gain, 0); this.gr = new Glide(this.rotor.gain, 1); this.spool = 0
  }
  load(rotor, turbine) { if (this.r1) return; this.a = source(this.ctx, rotor, this.rotor); this.b = source(this.ctx, turbine, this.turbine); this.r1 = new Glide(this.a.playbackRate, 0.3); this.r2 = new Glide(this.b.playbackRate, 0.5) }
  // power 0..1, spool 0 (stopped) to 1 (flying speed)
  drive(power, now, doppler = 1) {
    if (!this.r1) return
    const s = this.spool
    this.r1.to(Math.max(0.12, s * (0.86 + power * 0.2)) * doppler, now, 0.15); this.r2.to((0.35 + s * (0.55 + power * 0.22)) * doppler, now, 0.2)
    this.gr.to(s * (0.62 + power * 0.38), now, 0.12); this.gt.to(0.09 + s * (0.1 + power * 0.1), now, 0.2)
  }
}
