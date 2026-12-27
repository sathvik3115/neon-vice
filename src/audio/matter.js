// What things sound like when they are touched, struck, dragged, rolled and broken. One family per material of
// physics/materials.js, plus `pipe` (long and thin metal) and `car` (bodywork). Names are `family/action`.
// Drawn sample by sample, in a worker (matterWorker.js): a blow excites the resonances a body of that stuff has, noise
// carries its grain.
import { rng } from './dsp.js'

const TAU = 6.283185307
const BAR = [1, 2.756, 5.404, 8.933, 13.34], BLOCK = [1, 1.71, 2.54, 3.62, 5.1, 6.7], SOLID = [1, 1.58, 2.24, 2.92, 3.7, 5.2]

// a sheet to draw on
class Pad {
  constructor(sr, secs, r) { this.sr = sr; this.n = Math.ceil(secs * sr); this.x = new Float32Array(this.n); this.r = r; this.secs = secs }
  // resonances [Hz, gain, seconds to fall by e], struck at `at`; w: length of contact in seconds (short is bright), rough: noise in the blow
  ring(at, modes, { g = 1, w = 0.0008, rough = 0.25 } = {}) {
    const { sr, n, x, r } = this, s = Math.max(0, Math.floor(at * sr)), m = Math.max(2, Math.floor(w * sr)), e = new Float32Array(m)
    for (let i = 0; i < m; i++) e[i] = Math.sin((Math.PI * (i + 0.5)) / m) * (1 - rough + rough * (r() * 2 - 1)) * (2 / m)
    let sum = 0
    for (const q of modes) sum += q[1] * q[1]
    g *= 1.1 / Math.sqrt(sum || 1)
    for (const [f, k, d] of modes) {
      if (f > sr * 0.45) continue
      const q = Math.exp(-1 / (d * sr)), c = 2 * q * Math.cos((TAU * f) / sr), b = q * q, a = k * g * Math.sin((TAU * f) / sr), end = Math.min(n, s + m + Math.ceil(d * 7 * sr))
      let y1 = 0, y2 = 0
      for (let i = s; i < end; i++) { const y = c * y1 - b * y2 + (i - s < m ? e[i - s] * a : 0); y2 = y1; y1 = y; x[i] += y }
    }
    return this
  }
  // noise through a band that may move; hp or lp instead of bp for an open side
  noise(at, { g = 1, a = 0.001, h = 0, d = 0.05, bp = 0, lp = 0, hp = 0, to = 0, q = 0.8 } = {}) {
    const { sr, n, x, r } = this, s = Math.max(0, Math.floor(at * sr)), len = Math.ceil((a + h + d * 5) * sr), end = Math.min(n, s + len), f0 = bp || lp || hp, k = 1 / q
    let c1 = 0, c2 = 0, w = 0, a1 = 0, a2 = 0
    for (let i = s; i < end; i++) {
      const t = (i - s) / sr
      if (!(i - s & 15) && (to || i === s)) { const f = to ? f0 * Math.pow(to / f0, Math.min(1, t / (a + h + d * 2))) : f0; w = Math.tan(Math.PI * Math.min(0.46, f / sr)); a1 = 1 / (1 + w * (w + k)); a2 = w * a1 }
      const z = r() * 2 - 1, v3 = z - c2, ba = a1 * c1 + a2 * v3, lo = c2 + w * ba
      c1 = 2 * ba - c1; c2 = 2 * lo - c2
      const env = t < a ? t / a : t < a + h ? 1 : Math.exp(-(t - a - h) / d)
      x[i] += (bp ? ba * k : lp ? lo : z - k * ba - lo) * env * g
    }
    return this
  }
  // the weight behind a blow, with overtones so that small speakers have something of it
  thump(at, f, to, d, g = 1) {
    const { sr, n, x } = this, s = Math.max(0, Math.floor(at * sr)), end = Math.min(n, s + Math.ceil(d * 6 * sr))
    let ph = 0
    for (let i = s; i < end; i++) { const t = (i - s) / sr; ph += (to + (f - to) * Math.exp(-t / (d * 0.35))) / sr; const e = Math.min(1, t * 700) * Math.exp(-t / d) * g; x[i] += (0.5 * Math.sin(TAU * ph) + 0.2 * Math.sin(2 * TAU * ph) * Math.exp(-t / d) + 0.09 * Math.sin(3 * TAU * ph) * Math.exp(-t / d)) * e }
    return this
  }
  chirp(at, f, to, d, g) { const { sr, n, x } = this, s = Math.floor(at * sr), end = Math.min(n, s + Math.ceil(d * 4 * sr)); let ph = 0; for (let i = s; i < end; i++) { const t = (i - s) / sr; ph += (f + (to - f) * Math.min(1, t / d)) / sr; x[i] += Math.sin(TAU * ph) * Math.min(1, t * 900) * Math.exp(-t / (d * 0.6)) * g } return this }
  // n events over `span` seconds, crowded at the start (late > 1) or even (late 1); each gets its time and a size, few of them big
  many(n, span, fn, late = 2) { for (let i = 0; i < n; i++) { const t = Math.pow(this.r(), late) * span; fn(t, Math.pow(this.r(), 2.2) * 0.9 + 0.1, i) } return this }
  // bend the tops as an overloaded body does
  hot(k) { const x = this.x, m = Math.tanh(k); let p = 1e-6; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); for (let i = 0; i < x.length; i++) x[i] = Math.tanh((x[i] / p) * k) / m; return this }
}

// ---- resonances. j: how far two pieces of the same stuff differ
const vary = (r, j) => 1 + (r() - 0.5) * 2 * j
const set = (r, ratios, f, d, { fall = 0.9, tilt = 0.6, j = 0.03 } = {}) => { const k = vary(r, j * 1.6); return ratios.map((q) => [f * q * k * vary(r, j), Math.pow(q, -tilt) * (0.3 + r() * 0.7), d * Math.pow(q, -fall)]) }
// a thin plate: a crowd of modes, evenly spread
const plate = (r, n, lo, hi, d, tilt = 0.45) => { const out = []; for (let i = 0; i < n; i++) { const f = lo + (hi - lo) * Math.pow((i + r() * 0.7) / n, 1.35); out.push([f, Math.pow(f / lo, -tilt) * (0.25 + r() * 0.75), d * Math.min(1.25, Math.pow(f / 400, -0.45))]) } return out }
const wood = (r, f, d = 0.05) => set(r, BLOCK, f, d, { fall: 0.8, tilt: 0.55, j: 0.05 })
// a tube rings in pairs that beat against each other
const tube = (r, f, d) => set(r, BAR, f, d, { fall: 0.75, tilt: 0.5, j: 0.012 }).flatMap(([q, g, t]) => [[q, g, t], [q * 1.0045, g * 0.7, t * 0.9]])
const block = (r, f, d) => set(r, SOLID, f, d, { fall: 0.6, tilt: 0.5, j: 0.03 })
const shell = (r, f, d = 0.028) => set(r, [1, 1.88, 2.72, 4.1, 5.9], f, d, { fall: 0.55, tilt: 0.5, j: 0.06 })
const pane = (r, f, d) => set(r, [1, 1.62, 2.55, 3.41, 4.6], f, d, { fall: 0.4, tilt: 0.35, j: 0.04 })

// dragging: a rough noise, catching and letting go, that shakes the body. Loops, so everything is spread evenly.
function rub(P, { modes, g = 0.5, bp, q = 0.7, rough = 40, depth = 0.8, bite = 0, air = 1 }) {
  const { sr, n, x, r } = P, e = new Float32Array(n), k = 1 / q, w = Math.tan(Math.PI * Math.min(0.46, bp / sr)), a1 = 1 / (1 + w * (w + k)), a2 = w * a1, ease = 1 - Math.exp(-rough * 5 / sr)
  let amp = 0.5, want = 0.5, next = 0, c1 = 0, c2 = 0
  for (let i = 0; i < n; i++) {
    if (i >= next) { want = 1 - depth + depth * Math.pow(r(), 1.6) * 1.6; next = i + (sr / rough) * (0.4 + r() * 1.2) }
    amp += (want - amp) * ease
    const z = (r() * 2 - 1) * amp, v3 = z - c2, ba = a1 * c1 + a2 * v3, lo = c2 + w * ba
    c1 = 2 * ba - c1; c2 = 2 * lo - c2
    e[i] = ba * k; x[i] += e[i] * air
  }
  if (modes) for (const [f, a, d] of modes) {
    if (f > sr * 0.45) continue
    const b = Math.exp(-1 / (d * sr)), c = 2 * b * Math.cos((TAU * f) / sr), b2 = b * b, in2 = a * g * Math.sqrt(1 - b2) * Math.sin((TAU * f) / sr) * 1.4
    let y1 = 0, y2 = 0
    for (let i = 0; i < n; i++) { const y = c * y1 - b2 * y2 + e[i] * in2; y2 = y1; y1 = y; x[i] += y }
  }
  if (bite) P.many(Math.round(P.secs * bite), P.secs, (t, s) => P.noise(t, { g: s * 1.4, bp: bp * (0.7 + r() * 0.8), q: 1.6, a: 0.0006, d: 0.006 + r() * 0.012 }), 1)
  return P
}
// rolling: bumps at uneven moments, with the beat of something that is not quite round
function bumps(P, { rate = 14, turn = 2.5, hit }) {
  for (let t = 0; t < P.secs; t += (0.5 + P.r()) / rate) hit(t, 0.35 + 0.35 * Math.sin(TAU * turn * t) + P.r() * 0.45)
  return P
}
// one blow and what follows as the thing comes to rest
const tumble = (P, n, gap, hit, first = 0) => { let t = first, g = 1; for (let i = 0; i < n; i++) { hit(t, g, i); t += gap * (0.7 + P.r() * 0.6); gap *= 0.72; g *= 0.5 + P.r() * 0.22 } return P }

// ---- the families
const F = {
  wood: {
    touch: [0.16, (P, r) => P.ring(0, wood(r, 430, 0.03), { w: 0.0011 }).noise(0, { g: 0.12, bp: 1900, d: 0.006 })],
    hit: [0.34, (P, r) => { P.ring(0, wood(r, 265, 0.06), { g: 1.4, w: 0.0008, rough: 0.25 }).thump(0, 150, 105, 0.04, 0.35).noise(0, { g: 0.25, bp: 1500, d: 0.014 }); if (r() < 0.6) P.ring(0.035 + r() * 0.06, wood(r, 310, 0.035), { g: 0.35 }) }],
    heavy: [0.6, (P, r) => { P.ring(0, wood(r, 138, 0.13), { g: 1.8, w: 0.0013, rough: 0.35 }).thump(0, 96, 58, 0.1, 0.7).noise(0, { g: 0.3, lp: 2300, to: 700, d: 0.035 }); P.many(4, 0.16, (t, s) => P.ring(0.02 + t, wood(r, 420, 0.02), { g: s * 0.4 })) }],
    crack: [0.4, (P, r) => { P.many(8, 0.09, (t, s) => P.noise(t, { g: 1.3 * s, bp: 1700 + r() * 2000, q: 1.1, a: 0.0002, d: 0.005 + s * 0.01 }).ring(t, wood(r, 520 + r() * 300, 0.018), { g: s * 0.7, w: 0.0005 })) }],
    break: [1.1, (P, r) => { P.noise(0, { g: 1.1, bp: 2100, d: 0.014, a: 0.0002 }).ring(0, wood(r, 190, 0.07), { w: 0.0006, rough: 0.6 }).thump(0, 120, 70, 0.07, 0.6); P.many(26, 0.42, (t, s) => P.noise(t, { g: s, bp: 1100 + r() * 2600, q: 1.4, a: 0.0003, d: 0.004 + s * 0.013 }).ring(t, wood(r, 380 + r() * 500, 0.02), { g: s * 0.45 })); P.many(6, 0.5, (t, s) => P.ring(0.35 + t, wood(r, 520 + r() * 500, 0.03), { g: s * 0.45 }), 1) }],
    topple: [1.1, (P, r) => tumble(P, 5, 0.19, (t, g, i) => P.ring(t, wood(r, i ? 250 : 170, 0.06), { g, w: 0.0011 }).thump(t, 120, 80, 0.05, g * 0.6).noise(t, { g: g * 0.35, bp: 1400, d: 0.015 }))],
    bits: [0.95, (P, r) => P.many(9, 0.7, (t, s) => P.ring(t, wood(r, 560 + r() * 700, 0.026), { g: 0.25 + s * 0.7, w: 0.0007 }), 1.3)],
    scrape: [1.6, (P, r) => rub(P, { modes: wood(r, 340, 0.02), g: 2.2, bp: 1150, rough: 48, depth: 0.85, bite: 14, air: 0.5 }), 'loop'],
    slide: [1.6, (P, r) => rub(P, { modes: wood(r, 210, 0.018), g: 1.8, bp: 620, q: 0.6, rough: 24, depth: 0.6, air: 0.7 }), 'loop'],
    roll: [1.8, (P, r) => bumps(P, { rate: 17, turn: 2.2, hit: (t, g) => P.ring(t, wood(r, 185, 0.04), { g: g * 0.7, w: 0.0022 }).thump(t, 90, 70, 0.03, g * 0.4) }), 'loop'],
  },
  sheet: {
    touch: [0.4, (P, r) => P.ring(0, plate(r, 14, 620, 5200, 0.08), { w: 0.0006, rough: 0.2 })],
    hit: [0.9, (P, r) => P.ring(0, plate(r, 28, 190, 6200, 0.2, 0.18), { g: 1.2, w: 0.0003, rough: 0.5 }).noise(0, { g: 0.25, bp: 2600, d: 0.012 }).thump(0, 180, 120, 0.05, 0.5)],
    heavy: [1.5, (P, r) => P.ring(0, plate(r, 36, 78, 5900, 0.4, 0.15), { g: 1.5, w: 0.0004, rough: 0.6 }).thump(0, 105, 62, 0.12, 0.8).noise(0.004, { g: 0.12, a: 0.03, hp: 2600, d: 0.12 }).noise(0, { g: 0.35, lp: 2600, d: 0.03 }).hot(1.4)],
    crumple: [0.95, (P, r) => { P.thump(0, 110, 60, 0.08, 0.7); P.many(44, 0.62, (t, s) => { const f = 240 + r() * 1700; P.ring(t, [[f, 1, 0.02], [f * 1.7, 0.7, 0.014], [f * 2.9, 0.5, 0.01], [f * 4.3, 0.3, 0.008]], { g: s * 0.9, w: 0.0007, rough: 0.7 }).noise(t, { g: s * 0.35, bp: 2300 + r() * 1800, d: 0.005 }) }) }],
    break: [0.8, (P, r) => { const n = 30; for (let i = 0; i < n; i++) { const t = 0.4 * Math.pow(i / n, 1.15) + r() * 0.004; P.noise(t, { g: 0.5 + r() * 0.5, bp: 2500 + r() * 1500, q: 1.2, a: 0.0004, d: 0.007 }).ring(t, plate(r, 5, 700, 4600, 0.05), { g: 0.35 }) } P.ring(0.41, plate(r, 18, 260, 5000, 0.16), { g: 0.8 }) }],
    topple: [1.7, (P, r) => tumble(P, 6, 0.24, (t, g, i) => P.ring(t, plate(r, 18, i ? 230 : 130, 4800, 0.2), { g, w: 0.0008, rough: 0.5 }).thump(t, 130, 85, 0.05, g * 0.5))],
    bits: [1.1, (P, r) => P.many(8, 0.75, (t, s) => P.ring(t, plate(r, 8, 900 + r() * 700, 6200, 0.05), { g: 0.2 + s * 0.7 }), 1.3)],
    scrape: [1.8, (P, r) => rub(P, { modes: [[1180, 1, 0.05], [1730, 1, 0.06], [2610, 0.9, 0.05], [3890, 0.7, 0.03], [5100, 0.4, 0.02]].map(([f, a, d]) => [f * vary(r, 0.05), a, d]), g: 2.4, bp: 2500, rough: 34, depth: 0.9, bite: 18, air: 0.45 }), 'loop'],
    slide: [1.6, (P, r) => rub(P, { modes: plate(r, 12, 320, 2600, 0.03), g: 1.8, bp: 1250, rough: 22, depth: 0.7, air: 0.5 }), 'loop'],
    roll: [2, (P, r) => { const m = plate(r, 16, 150, 3200, 0.12); bumps(P, { rate: 13, turn: 1.5, hit: (t, g) => P.ring(t, m, { g: g * 0.7, w: 0.0016, rough: 0.3 }) }) }, 'loop'],
  },
  pipe: {
    touch: [0.8, (P, r) => P.ring(0, tube(r, 690, 0.16), { w: 0.0005, rough: 0.1 })],
    hit: [1.6, (P, r) => P.ring(0, tube(r, 355, 0.42), { w: 0.0005, rough: 0.2 }).noise(0, { g: 0.2, bp: 3200, d: 0.006 })],
    heavy: [2.2, (P, r) => P.ring(0, tube(r, 176, 0.7), { w: 0.0008, rough: 0.35 }).thump(0, 92, 54, 0.12, 0.7).noise(0, { g: 0.5, lp: 2600, d: 0.03 })],
    break: [2, (P, r) => P.noise(0, { g: 1.2, bp: 1900, d: 0.012, a: 0.0002 }).ring(0, tube(r, 230, 0.45), { g: 1.1, w: 0.0004, rough: 0.5 }).thump(0, 130, 60, 0.08, 0.7).ring(0.09 + r() * 0.05, tube(r, 410, 0.3), { g: 0.5 })],
    topple: [2.8, (P, r) => { const m = tube(r, 262, 0.4); tumble(P, 7, 0.3, (t, g) => P.ring(t, m, { g, w: 0.0006 }).thump(t, 110, 75, 0.05, g * 0.5).noise(t, { g: g * 0.2, bp: 2600, d: 0.008 })) }],
    bits: [1.3, (P, r) => P.many(6, 0.8, (t, s) => P.ring(t, tube(r, 1100 + r() * 900, 0.09), { g: 0.25 + s * 0.6, w: 0.0004 }), 1.2)],
    scrape: [1.8, (P, r) => rub(P, { modes: tube(r, 610, 0.12), g: 2.6, bp: 2300, rough: 30, depth: 0.85, bite: 10, air: 0.3 }), 'loop'],
    roll: [2, (P, r) => { const m = tube(r, 330, 0.2); bumps(P, { rate: 15, turn: 3.2, hit: (t, g) => P.ring(t, m, { g: g * 0.6, w: 0.0008 }) }) }, 'loop'],
  },
  metal: {
    touch: [0.3, (P, r) => P.ring(0, block(r, 1650, 0.05), { w: 0.0004, rough: 0.1 })],
    hit: [0.55, (P, r) => P.ring(0, block(r, 870, 0.1), { w: 0.0005, rough: 0.2 }).thump(0, 170, 120, 0.035, 0.5).noise(0, { g: 0.3, bp: 3400, d: 0.006 })],
    heavy: [1.1, (P, r) => P.ring(0, block(r, 310, 0.22), { w: 0.0008, rough: 0.35 }).thump(0, 82, 46, 0.14, 1.1).noise(0, { g: 0.6, lp: 1900, d: 0.04 })],
    break: [1, (P, r) => P.noise(0, { g: 1.3, bp: 2500, d: 0.01, a: 0.0002 }).ring(0, block(r, 540, 0.14), { g: 1.1, w: 0.0004, rough: 0.5 }).thump(0, 110, 60, 0.09, 0.8).ring(0.12 + r() * 0.08, block(r, 980, 0.08), { g: 0.4 })],
    topple: [1.4, (P, r) => tumble(P, 4, 0.22, (t, g, i) => P.ring(t, block(r, i ? 520 : 300, 0.15), { g, w: 0.0008 }).thump(t, 95, 58, 0.08, g * 0.9).noise(t, { g: g * 0.3, lp: 2200, d: 0.02 }))],
    bits: [0.9, (P, r) => P.many(7, 0.65, (t, s) => P.ring(t, block(r, 1900 + r() * 1300, 0.05), { g: 0.25 + s * 0.6, w: 0.0004 }), 1.2)],
    scrape: [1.6, (P, r) => rub(P, { modes: block(r, 940, 0.04), g: 2.2, bp: 1800, rough: 58, depth: 0.8, bite: 24, air: 0.6 }), 'loop'],
    slide: [1.6, (P, r) => rub(P, { modes: block(r, 420, 0.03), g: 1.6, bp: 760, rough: 30, depth: 0.65, air: 0.6 }), 'loop'],
    roll: [1.8, (P, r) => { const m = block(r, 420, 0.07); bumps(P, { rate: 12, turn: 2, hit: (t, g) => P.ring(t, m, { g: g * 0.5, w: 0.0014 }).thump(t, 75, 60, 0.04, g * 0.6) }) }, 'loop'],
  },
  glass: {
    touch: [0.3, (P, r) => P.ring(0, pane(r, 2450, 0.045), { w: 0.0003, rough: 0.05 })],
    hit: [0.4, (P, r) => P.ring(0, pane(r, 1180, 0.05), { w: 0.0005, rough: 0.1 }).thump(0, 260, 190, 0.02, 0.25)],
    heavy: [0.5, (P, r) => P.ring(0, pane(r, 540, 0.06), { w: 0.0007, rough: 0.2 }).thump(0, 170, 110, 0.05, 0.6).ring(0.02, pane(r, 2600, 0.03), { g: 0.3 })],
    crack: [0.45, (P, r) => P.many(9, 0.24, (t, s) => P.noise(t, { g: s * 1.2, hp: 3600, a: 0.0001, d: 0.003 + s * 0.004 }).ring(t, pane(r, 3200 + r() * 2600, 0.014), { g: s * 0.6, w: 0.0002 }), 2.4)],
    shatter: [1.5, (P, r) => { P.noise(0, { g: 1, hp: 2600, a: 0.0002, d: 0.035 }).ring(0, pane(r, 900, 0.03), { g: 0.6 }); P.many(120, 1.1, (t, s) => P.ring(t + 0.004, pane(r, 2300 + r() * 4200, 0.02 + r() * 0.05), { g: (0.1 + s) * 0.6, w: 0.0002, rough: 0.05 }), 2.6); P.many(24, 0.5, (t, s) => P.noise(t, { g: s * 0.5, hp: 5000, a: 0.0002, d: 0.005 })) }],
    bits: [1, (P, r) => P.many(14, 0.75, (t, s) => P.ring(t, pane(r, 3000 + r() * 3600, 0.045), { g: 0.15 + s * 0.6, w: 0.0002, rough: 0.05 }), 1.4)],
    scrape: [1.4, (P, r) => rub(P, { modes: pane(r, 2700, 0.02), g: 1.6, bp: 4300, rough: 70, depth: 0.85, bite: 30, air: 0.4 }), 'loop'],
    roll: [1.6, (P, r) => { const m = pane(r, 1500, 0.05); bumps(P, { rate: 16, turn: 4, hit: (t, g) => P.ring(t, m, { g: g * 0.5, w: 0.0006, rough: 0.05 }) }) }, 'loop'],
  },
  concrete: {
    touch: [0.14, (P, r) => P.noise(0, { g: 0.9, bp: 620 * vary(r, 0.2), q: 0.9, d: 0.012 }).ring(0, [[540 * vary(r, 0.15), 1, 0.01]], { g: 0.4 }).many(3, 0.05, (t, s) => P.noise(t, { g: s * 0.2, bp: 1500, q: 1.2, d: 0.003 }))],
    hit: [0.32, (P, r) => P.noise(0, { g: 1.3, bp: 520 * vary(r, 0.15), q: 0.8, d: 0.026 }).thump(0, 150, 95, 0.035, 0.9).ring(0, [[430 * vary(r, 0.1), 1, 0.016], [690 * vary(r, 0.1), 0.7, 0.012]], { g: 0.5, rough: 0.5 }).many(8, 0.16, (t, s) => P.noise(0.012 + t, { g: s * 0.35, bp: 1000 + r() * 700, q: 1.3, a: 0.0004, d: 0.005 }))],
    heavy: [0.8, (P, r) => P.thump(0, 88, 44, 0.13, 1.5).noise(0, { g: 1.6, lp: 620, to: 260, d: 0.06 }).ring(0, [[260 * vary(r, 0.1), 1, 0.03], [410 * vary(r, 0.1), 0.8, 0.02]], { g: 0.6, rough: 0.6 }).many(26, 0.5, (t, s) => P.noise(0.02 + t, { g: s * 0.45, bp: 700 + r() * 900, q: 1.3, a: 0.0005, d: 0.01 }))],
    crack: [0.45, (P, r) => P.noise(0, { g: 1.4, bp: 820, q: 0.7, a: 0.0002, d: 0.016 }).many(12, 0.22, (t, s) => P.noise(t, { g: s, bp: 700 + r() * 1700, q: 1.2, a: 0.0003, d: 0.008 }))],
    break: [1.6, (P, r) => P.thump(0, 80, 42, 0.14, 1).noise(0, { g: 1.4, lp: 1400, to: 350, d: 0.09 }).many(60, 1.05, (t, s) => { const f = 480 + r() * 1700; P.noise(t, { g: s, bp: f, q: 1.1, a: 0.0006, d: 0.006 + s * 0.018 }).thump(t, f * 0.4, f * 0.3, 0.012, s * 0.3) }, 1.9)],
    topple: [1.2, (P, r) => tumble(P, 3, 0.26, (t, g) => P.thump(t, 82, 45, 0.1, g).noise(t, { g: g * 1.2, lp: 1000, to: 350, d: 0.05 }).many(7, 0.12, (k, s) => P.noise(t + k, { g: s * g * 0.7, bp: 1500, q: 1.2, d: 0.006 })))],
    bits: [1.1, (P, r) => P.many(17, 0.85, (t, s) => { const f = 850 + r() * 1200; P.noise(t, { g: 0.2 + s, bp: f, q: 1.6, a: 0.0004, d: 0.007 }).ring(t, [[f * 1.3, 0.5, 0.005]], { g: s }) }, 1.4)],
    scrape: [1.6, (P, r) => rub(P, { bp: 820, q: 0.5, rough: 62, depth: 0.9, bite: 46, air: 1 }), 'loop'],
    roll: [1.8, (P, r) => bumps(P, { rate: 11, turn: 1.6, hit: (t, g) => P.thump(t, 85, 62, 0.04, g).noise(t, { g: g * 0.6, lp: 700, d: 0.02 }) }), 'loop'],
  },
  stone: {
    touch: [0.1, (P, r) => { const f = 2900 * vary(r, 0.15); P.ring(0, [[f, 1, 0.007], [f * 1.6, 0.7, 0.005], [f * 2.3, 0.3, 0.004]], { w: 0.0003, rough: 0.1 }) }],
    hit: [0.24, (P, r) => { const f = 1750 * vary(r, 0.12); P.ring(0, [[f, 1, 0.012], [f * 1.55, 0.8, 0.01], [f * 2.4, 0.5, 0.007]], { g: 1.4, w: 0.0004, rough: 0.15 }).thump(0, 210, 150, 0.018, 0.4).many(4, 0.1, (t, s) => P.ring(0.01 + t, [[f * 1.3, 1, 0.006]], { g: s * 0.4, w: 0.0003 })) }],
    heavy: [0.6, (P, r) => { const f = 780 * vary(r, 0.12); P.ring(0, [[f, 1, 0.024], [f * 1.6, 0.9, 0.017], [f * 2.7, 0.7, 0.012], [f * 4.2, 0.4, 0.008]], { g: 1.7, w: 0.0006, rough: 0.3 }).thump(0, 92, 50, 0.1, 0.9).many(9, 0.28, (t, s) => { const q = 1500 + r() * 1500; P.ring(0.015 + t, [[q, 1, 0.008], [q * 1.6, 0.5, 0.006]], { g: s * 0.6, w: 0.0004 }) }) }],
    crack: [0.35, (P, r) => P.noise(0, { g: 1.5, bp: 2300, q: 0.8, a: 0.0002, d: 0.007 }).ring(0, [[1700 * vary(r, 0.1), 1, 0.012]], { g: 0.8 }).many(8, 0.16, (t, s) => P.noise(t, { g: s, bp: 2600 + r() * 1400, q: 1.4, d: 0.004 }))],
    break: [1.4, (P, r) => P.thump(0, 95, 50, 0.1, 0.9).noise(0, { g: 1.2, bp: 1700, to: 800, d: 0.05 }).many(48, 0.95, (t, s) => { const f = 1300 + r() * 2300; P.ring(t, [[f, 1, 0.01], [f * 1.7, 0.6, 0.007]], { g: s, w: 0.0004, rough: 0.5 }).noise(t, { g: s * 0.4, bp: f, q: 1.2, d: 0.006 }) })],
    bits: [1, (P, r) => P.many(13, 0.8, (t, s) => { const f = 1900 + r() * 2100; P.ring(t, [[f, 1, 0.009], [f * 1.6, 0.6, 0.006]], { g: 0.2 + s, w: 0.0003 }) }, 1.3)],
    scrape: [1.6, (P, r) => rub(P, { modes: [[1650, 1, 0.006], [2700, 0.8, 0.005]], g: 1.2, bp: 1900, q: 0.6, rough: 80, depth: 0.9, bite: 40, air: 0.8 }), 'loop'],
    roll: [1.6, (P, r) => bumps(P, { rate: 18, turn: 3, hit: (t, g) => { const f = 1100 + r() * 500; P.ring(t, [[f, 1, 0.01], [f * 1.7, 0.6, 0.008]], { g: g * 0.6, w: 0.0007 }).thump(t, 110, 80, 0.03, g * 0.5) } }), 'loop'],
  },
  plastic: {
    touch: [0.13, (P, r) => P.ring(0, shell(r, 760, 0.014), { w: 0.0008 })],
    hit: [0.32, (P, r) => { P.ring(0, shell(r, 385, 0.03), { w: 0.0009, rough: 0.2 }).noise(0, { g: 0.22, bp: 2700, d: 0.006 }); if (r() < 0.7) P.ring(0.06 + r() * 0.05, shell(r, 420, 0.024), { g: 0.4 }) }],
    heavy: [0.5, (P, r) => P.ring(0, shell(r, 172, 0.06), { g: 1.7, w: 0.0012, rough: 0.25 }).thump(0, 115, 78, 0.07, 0.6).noise(0, { g: 0.4, bp: 1500, d: 0.02 }).many(5, 0.14, (t, s) => P.ring(0.015 + t, shell(r, 640, 0.012), { g: s * 0.45 }))],
    crack: [0.3, (P, r) => P.many(6, 0.08, (t, s) => P.noise(t, { g: s * 1.3, bp: 3300 + r() * 1300, q: 0.9, a: 0.0001, d: 0.0035 }).ring(t, shell(r, 1050 + r() * 500, 0.01), { g: s * 0.8, w: 0.0003 }))],
    break: [0.9, (P, r) => P.noise(0, { g: 1.1, bp: 2900, d: 0.009, a: 0.0002 }).ring(0, shell(r, 260, 0.04), { g: 0.9 }).many(24, 0.5, (t, s) => P.ring(t, shell(r, 800 + r() * 1300, 0.012), { g: s * 0.8, w: 0.0004, rough: 0.4 }).noise(t, { g: s * 0.3, bp: 3600, d: 0.003 }))],
    topple: [1.1, (P, r) => tumble(P, 6, 0.17, (t, g, i) => P.ring(t, shell(r, i ? 340 : 230, 0.032), { g, w: 0.001 }).thump(t, 140, 110, 0.03, g * 0.35))],
    bits: [0.9, (P, r) => P.many(10, 0.68, (t, s) => P.ring(t, shell(r, 980 + r() * 900, 0.013), { g: 0.2 + s * 0.8, w: 0.0005 }), 1.3)],
    scrape: [1.5, (P, r) => rub(P, { modes: shell(r, 690, 0.012), g: 1.7, bp: 2050, rough: 105, depth: 0.7, air: 0.5 }), 'loop'],
    slide: [1.5, (P, r) => rub(P, { modes: shell(r, 380, 0.014), g: 1.7, bp: 980, rough: 52, depth: 0.55, air: 0.45 }), 'loop'],
    roll: [1.6, (P, r) => bumps(P, { rate: 19, turn: 2.6, hit: (t, g) => P.ring(t, shell(r, 235, 0.025), { g: g * 0.6, w: 0.002 }) }), 'loop'],
  },
  rubber: {
    touch: [0.18, (P, r) => P.thump(0, 170 * vary(r, 0.16), 120 * vary(r, 0.12), 0.024 * vary(r, 0.3), 1).noise(0, { g: 0.2 + r() * 0.25, lp: 700 * vary(r, 0.3), a: 0.002, d: 0.012 })],
    hit: [0.36, (P, r) => P.thump(0, 128 * vary(r, 0.16), 84 * vary(r, 0.12), 0.055 * vary(r, 0.3), 1).noise(0, { g: 0.45, lp: 620, a: 0.0025, d: 0.02 }).ring(0, [[205 * vary(r, 0.06), 0.35, 0.05]], { w: 0.004 })],
    heavy: [0.6, (P, r) => P.thump(0, 86 * vary(r, 0.16), 52 * vary(r, 0.12), 0.12 * vary(r, 0.25), 1).noise(0, { g: 0.7, lp: 520, a: 0.003, d: 0.04 }).ring(0, [[142, 0.3, 0.07]], { w: 0.005 })],
    slide: [1.6, (P, r) => { // sticks and lets go some hundreds of times a second: a squeak that never keeps its pitch
      const { sr, n, x } = P; let ph = 0, f = 640, want = 640, amp = 0.6, wa = 0.6
      for (let i = 0; i < n; i++) { if (i % 700 === 0) { want = 560 + r() * 210; wa = r() < 0.22 ? 0.06 : 0.4 + r() * 0.6 } f += (want - f) * 0.0011; amp += (wa - amp) * 0.0022; ph += f / sr; const s = ph % 1; x[i] += (Math.sin(TAU * s) + 0.55 * Math.sin(2 * TAU * s) + 0.35 * Math.sin(3 * TAU * s)) * amp * 0.35 }
      rub(P, { bp: 900, q: 0.6, rough: 30, depth: 0.7, air: 0.5 }) }, 'loop'],
    roll: [1.6, (P, r) => bumps(P, { rate: 12, turn: 2.4, hit: (t, g) => P.thump(t, 96, 78, 0.035, g * 0.8).noise(t, { g: g * 0.25, lp: 420, a: 0.004, d: 0.02 }) }), 'loop'],
  },
  dirt: {
    touch: [0.18, (P, r) => P.noise(0, { g: 1, lp: 300, a: 0.003, d: 0.022 }).many(5, 0.08, (t, s) => P.noise(t, { g: s * 0.18, bp: 620, q: 1, d: 0.006 }))],
    hit: [0.34, (P, r) => P.thump(0, 104 * vary(r, 0.1), 66, 0.05, 1).noise(0, { g: 1.4, lp: 310, a: 0.0025, d: 0.036 }).many(14, 0.2, (t, s) => P.noise(0.012 + t, { g: s * 0.28, bp: 480 + r() * 520, q: 1, d: 0.008 }))],
    heavy: [0.8, (P, r) => P.thump(0, 74, 40, 0.14, 1.5).noise(0, { g: 1.7, lp: 290, to: 150, a: 0.003, d: 0.08 }).many(34, 0.5, (t, s) => P.noise(0.03 + t, { g: s * 0.35, bp: 380 + r() * 560, q: 0.9, d: 0.013 }))],
    bits: [0.9, (P, r) => P.many(24, 0.7, (t, s) => P.noise(t, { g: s, bp: 700 + r() * 800, q: 0.9, a: 0.001, d: 0.009 }), 1.4)],
    slide: [1.6, (P, r) => rub(P, { bp: 540, q: 0.45, rough: 30, depth: 0.7, bite: 34, air: 1 }), 'loop'],
    roll: [1.6, (P, r) => bumps(P, { rate: 10, turn: 1.8, hit: (t, g) => P.thump(t, 72, 58, 0.04, g).noise(t, { g: g * 0.6, lp: 380, a: 0.004, d: 0.03 }) }), 'loop'],
  },
  sand: {
    touch: [0.16, (P, r) => P.noise(0, { g: 1, bp: 2300 * vary(r, 0.15), q: 0.4, a: 0.006, d: 0.022 })],
    hit: [0.34, (P, r) => P.noise(0, { g: 1, bp: 1700 * vary(r, 0.12), to: 2600, q: 0.4, a: 0.007, d: 0.05 }).noise(0, { g: 0.8, lp: 300, a: 0.004, d: 0.03 })],
    heavy: [0.9, (P, r) => P.noise(0, { g: 1.1, bp: 1150, to: 2500, q: 0.35, a: 0.012, d: 0.14 }).thump(0, 66, 42, 0.09, 0.7).noise(0.12, { g: 0.35, bp: 3100, q: 0.4, a: 0.08, d: 0.16 })],
    bits: [0.9, (P, r) => P.noise(0, { g: 0.8, bp: 3200, q: 0.4, a: 0.12, d: 0.2 }).many(20, 0.6, (t, s) => P.noise(t, { g: s * 0.4, bp: 3600, q: 0.8, d: 0.006 }), 1.2)],
    slide: [1.6, (P, r) => rub(P, { bp: 2300, q: 0.35, rough: 12, depth: 0.35, air: 1 }), 'loop'],
    roll: [1.6, (P, r) => rub(P, { bp: 1500, q: 0.4, rough: 9, depth: 0.6, air: 1 }), 'loop'],
  },
  asphalt: {
    touch: [0.1, (P, r) => P.noise(0, { g: 1, bp: 2700 * vary(r, 0.15), q: 0.9, a: 0.0003, d: 0.004 })],
    hit: [0.24, (P, r) => P.noise(0, { g: 1.2, bp: 2300 * vary(r, 0.12), q: 0.9, a: 0.0003, d: 0.009 }).thump(0, 135, 90, 0.026, 0.45).many(11, 0.1, (t, s) => P.noise(t, { g: s * 0.8, bp: 2800 + r() * 900, q: 1.4, a: 0.0002, d: 0.0025 }))],
    heavy: [0.6, (P, r) => P.thump(0, 84, 46, 0.09, 1).noise(0, { g: 1, bp: 1900, q: 0.7, a: 0.0004, d: 0.02 }).many(26, 0.26, (t, s) => P.noise(t, { g: s * 0.9, bp: 2500 + r() * 1200, q: 1.2, a: 0.0002, d: 0.004 }))],
    bits: [0.8, (P, r) => P.many(18, 0.6, (t, s) => P.noise(t, { g: 0.1 + s, bp: 2000 + r() * 1300, q: 1.5, a: 0.0003, d: 0.004 }), 1.3)],
    scrape: [1.6, (P, r) => rub(P, { bp: 1650, q: 0.45, rough: 125, depth: 0.85, bite: 60, air: 1 }), 'loop'],
    roll: [1.6, (P, r) => bumps(P, { rate: 26, turn: 2, hit: (t, g) => P.noise(t, { g: g * 0.8, bp: 900, q: 0.6, d: 0.012 }) }), 'loop'],
  },
  grass: {
    touch: [0.24, (P, r) => P.many(18, 0.13, (t, s) => P.noise(t, { g: s * 0.6, bp: 3300 + r() * 2200, q: 1.2, a: 0.002, d: 0.007 }), 1.2).noise(0, { g: 0.3, lp: 380, a: 0.004, d: 0.02 })],
    hit: [0.36, (P, r) => P.thump(0, 92 * vary(r, 0.1), 60, 0.05, 1).noise(0, { g: 0.9, lp: 340, a: 0.003, d: 0.03 }).many(26, 0.13, (t, s) => P.noise(t, { g: s * 0.2, bp: 3000 + r() * 2400, q: 1.2, a: 0.002, d: 0.007 }), 1.2)],
    heavy: [0.7, (P, r) => P.thump(0, 70, 40, 0.13, 1.4).noise(0, { g: 1.2, lp: 310, a: 0.003, d: 0.07 }).many(50, 0.28, (t, s) => P.noise(t, { g: s * 0.22, bp: 2700 + r() * 2400, q: 1.2, a: 0.002, d: 0.009 }), 1.2)],
    slide: [1.6, (P, r) => rub(P, { bp: 3200, q: 0.45, rough: 16, depth: 0.7, air: 0.8 }).many(26, 1.6, (t, s) => P.noise(t, { g: s * 0.4, bp: 700, q: 0.7, a: 0.004, d: 0.02 }), 1), 'loop'],
    roll: [1.6, (P, r) => bumps(P, { rate: 9, turn: 1.7, hit: (t, g) => P.thump(t, 70, 56, 0.04, g * 0.8).noise(t, { g: g * 0.3, bp: 2900, q: 0.5, a: 0.01, d: 0.03 }) }), 'loop'],
  },
  water: {
    touch: [0.35, (P, r) => P.many(3, 0.09, (t, s) => { const f = 620 + r() * 700; P.chirp(0.004 + t, f, f * 1.9, 0.03, 0.4 + s) }).noise(0, { g: 0.15, bp: 3000, d: 0.01 })],
    hit: [0.9, (P, r) => P.noise(0, { g: 1.1, bp: 850, to: 1900, q: 0.5, a: 0.002, d: 0.07 }).noise(0.03, { g: 0.4, bp: 3600, q: 0.5, a: 0.03, d: 0.13 }).many(13, 0.5, (t, s) => { const f = 360 + r() * 800; P.chirp(0.05 + t, f, f * 1.8, 0.025 + r() * 0.03, s * 0.8) }, 1.4)],
    heavy: [1.9, (P, r) => P.thump(0, 92, 44, 0.12, 0.8).noise(0, { g: 1.4, bp: 420, to: 1500, q: 0.45, a: 0.004, d: 0.22 }).noise(0.16, { g: 0.7, bp: 1900, to: 3300, q: 0.4, a: 0.12, d: 0.32 }).thump(0.2, 62, 98, 0.09, 0.7).many(34, 1.2, (t, s) => { const f = 260 + r() * 900; P.chirp(0.14 + t, f, f * 1.8, 0.025 + r() * 0.04, s * 0.7) }, 1.3).many(40, 0.9, (t, s) => P.noise(0.5 + t, { g: s * 0.25, bp: 2600 + r() * 1800, q: 1, d: 0.005 }), 1)],
    slide: [1.8, (P, r) => rub(P, { bp: 1050, q: 0.4, rough: 9, depth: 0.55, air: 0.8 }).many(26, 1.8, (t, s) => { const f = 320 + r() * 700; P.chirp(t, f, f * 1.7, 0.03, s * 0.5) }, 1), 'loop'],
  },
  plants: {
    touch: [0.35, (P, r) => P.many(16, 0.2, (t, s) => P.noise(t, { g: s * 0.7, bp: 3600 + r() * 2400, q: 0.9, a: 0.0015, d: 0.006 }), 1.3)],
    hit: [0.6, (P, r) => P.many(52, 0.36, (t, s) => P.noise(t, { g: s * 0.8, bp: 2700 + r() * 3000, q: 0.8, a: 0.001, d: 0.008 }), 1.6).noise(0, { g: 0.3, lp: 500, a: 0.004, d: 0.03 }).many(2, 0.12, (t, s) => P.noise(t, { g: s, bp: 1900, q: 1.3, a: 0.0002, d: 0.006 }))],
    heavy: [1.1, (P, r) => P.many(110, 0.75, (t, s) => P.noise(t, { g: s * 0.7, bp: 2300 + r() * 3200, q: 0.7, a: 0.001, d: 0.012 }), 1.7).thump(0, 105, 60, 0.07, 0.6).many(9, 0.4, (t, s) => P.noise(t, { g: s * 1.2, bp: 1500 + r() * 900, q: 1.2, a: 0.0002, d: 0.008 }).ring(t, wood(r, 480, 0.02), { g: s * 0.5 }))],
    crack: [0.25, (P, r) => P.many(4, 0.05, (t, s) => P.noise(t, { g: 0.4 + s, bp: 2100 + r() * 900, q: 1.1, a: 0.0002, d: 0.005 }).ring(t, wood(r, 900, 0.01), { g: 0.3 + s * 0.5, w: 0.0004 }))],
    break: [1.9, (P, r) => P.noise(0, { g: 1.4, bp: 1300, d: 0.016, a: 0.0002 }).ring(0, wood(r, 145, 0.06), { g: 1.1, rough: 0.6 }).thump(0, 98, 52, 0.1, 0.8).many(22, 0.6, (t, s) => P.noise(t, { g: s * 1.1, bp: 1000 + r() * 1500, q: 1.2, a: 0.0003, d: 0.009 }).ring(t, wood(r, 330 + r() * 300, 0.02), { g: s * 0.4 })).many(120, 1.1, (t, s) => P.noise(0.25 + t, { g: s * 0.6, bp: 2500 + r() * 3000, q: 0.7, a: 0.001, d: 0.011 }), 1)],
    bits: [1, (P, r) => P.many(30, 0.85, (t, s) => P.noise(t, { g: s * 0.7, bp: 3600 + r() * 2000, q: 0.8, a: 0.002, d: 0.01 }), 1)],
    slide: [1.6, (P, r) => P.many(210, 1.6, (t, s) => P.noise(t, { g: s * 0.7, bp: 2600 + r() * 3000, q: 0.8, a: 0.0015, d: 0.01 }), 1), 'loop'],
  },
  cloth: {
    touch: [0.18, (P, r) => P.noise(0, { g: 0.8, bp: 860 * vary(r, 0.15), q: 0.45, a: 0.018, d: 0.026 })],
    hit: [0.32, (P, r) => P.noise(0, { g: 1.4, lp: 230 * vary(r, 0.12), a: 0.007, d: 0.04 }).noise(0.006, { g: 0.045, bp: 1500, q: 0.4, a: 0.02, d: 0.035 }).thump(0, 98, 74, 0.035, 0.5)],
    heavy: [0.55, (P, r) => P.thump(0, 78, 50, 0.09, 1.1).noise(0, { g: 1.6, lp: 190, a: 0.008, d: 0.065 }).noise(0.01, { g: 0.04, bp: 1300, q: 0.4, a: 0.03, d: 0.07 })],
    break: [0.6, (P, r) => { for (let i = 0; i < 46; i++) P.noise(i * 0.0072 + r() * 0.003, { g: (0.4 + r() * 0.6) * Math.min(1, (46 - i) / 14), bp: 1700 + i * 28, q: 0.9, a: 0.0006, d: 0.004 }) }],
    slide: [1.5, (P, r) => rub(P, { bp: 1450, q: 0.35, rough: 14, depth: 0.6, air: 0.9 }), 'loop'],
  },
  card: {
    touch: [0.14, (P, r) => P.ring(0, [[410 * vary(r, 0.08), 1, 0.012], [760 * vary(r, 0.08), 0.6, 0.008]], { w: 0.0015, rough: 0.5 }).noise(0, { g: 0.3, bp: 1700, q: 0.7, a: 0.001, d: 0.006 })],
    hit: [0.28, (P, r) => P.ring(0, [[225, 1, 0.034], [365, 0.9, 0.026], [590, 0.6, 0.016], [880, 0.35, 0.01]].map(([f, g, d]) => [f * vary(r, 0.07), g, d]), { g: 1.2, w: 0.002, rough: 0.4 }).thump(0, 190, 150, 0.03, 0.6).noise(0, { g: 0.22, bp: 1700, q: 0.6, a: 0.001, d: 0.012 })],
    heavy: [0.45, (P, r) => P.ring(0, [[148, 1, 0.05], [242, 1, 0.04], [395, 0.7, 0.025], [610, 0.4, 0.015]].map(([f, g, d]) => [f * vary(r, 0.07), g, d]), { g: 1.3, w: 0.003, rough: 0.5 }).thump(0, 142, 98, 0.055, 1).noise(0, { g: 0.3, bp: 1500, q: 0.6, a: 0.0015, d: 0.02 }).many(8, 0.18, (t, s) => P.noise(0.02 + t, { g: s * 0.35, bp: 1800 + r() * 900, q: 0.9, d: 0.005 }))],
    crumple: [0.85, (P, r) => P.thump(0, 150, 110, 0.04, 0.6).many(60, 0.6, (t, s) => P.noise(t, { g: s * 0.9, bp: 1100 + r() * 1700, q: 0.7, a: 0.0005, d: 0.005 + s * 0.008 }), 1.5)],
    topple: [0.8, (P, r) => tumble(P, 4, 0.17, (t, g) => P.thump(t, 195, 150, 0.032, g).noise(t, { g: g * 0.7, bp: 1100, q: 0.5, d: 0.014 }))],
    slide: [1.4, (P, r) => rub(P, { modes: [[330, 1, 0.02], [610, 0.6, 0.015]], g: 1.2, bp: 1350, q: 0.5, rough: 36, depth: 0.5, air: 0.7 }), 'loop'],
  },
  flesh: {
    touch: [0.14, (P, r) => P.noise(0, { g: 1, lp: 330, a: 0.003, d: 0.014 }).noise(0, { g: 0.05, bp: 1100, q: 0.5, a: 0.004, d: 0.012 })],
    hit: [0.28, (P, r) => P.thump(0, 118 * vary(r, 0.1), 74, 0.035, 1).noise(0, { g: 1.1, bp: 340 * vary(r, 0.12), to: 210, q: 1.1, a: 0.0012, d: 0.02 }).noise(0, { g: 0.22, bp: 950, q: 0.7, a: 0.0008, d: 0.006 })],
    heavy: [0.55, (P, r) => P.thump(0, 84 * vary(r, 0.1), 46, 0.1, 1.4).noise(0, { g: 1.3, bp: 270, to: 150, q: 1, a: 0.002, d: 0.04 }).noise(0, { g: 0.6, bp: 900, q: 0.7, a: 0.0008, d: 0.01 }).thump(0.075 + r() * 0.05, 92, 62, 0.05, 0.6)],
    slide: [1.5, (P, r) => rub(P, { bp: 1100, q: 0.35, rough: 11, depth: 0.7, air: 0.9 }), 'loop'],
  },
}

// ---- bodywork: a damped shell with bumpers, hinges and a heavy lump inside
const panel = (r, lo = 96, d = 0.045) => plate(r, 20, lo, 2600, d, 0.75)
const buckle = (P, r, at, n, span, g, lo = 170) => P.many(n, span, (t, s) => { const f = lo + r() * r() * 1500; P.ring(at + t, [[f, 1, 0.022], [f * 1.63, 0.8, 0.016], [f * 2.71, 0.6, 0.011], [f * 4.2, 0.35, 0.007]], { g: s * g, w: 0.0009, rough: 0.75 }).noise(at + t, { g: s * g * 0.3, bp: 1800 + r() * 1700, d: 0.006 }) })
F.car = {
  tap: [0.3, (P, r) => P.ring(0, panel(r, 175, 0.026), { w: 0.0015, rough: 0.3 }).ring(0.004, shell(r, 410, 0.018), { g: 0.4 }).thump(0, 120, 95, 0.03, 0.4)],
  bump: [0.6, (P, r) => P.thump(0, 96, 62, 0.07, 1).ring(0, shell(r, 178, 0.05), { g: 1.2, w: 0.0016, rough: 0.4 }).ring(0.006, panel(r, 120, 0.05), { g: 0.9, w: 0.0014, rough: 0.5 }).noise(0, { g: 0.25, lp: 1500, d: 0.02 }).many(9, 0.22, (t, s) => P.ring(0.02 + t, shell(r, 700 + r() * 500, 0.012), { g: s * 0.45 }))],
  hit: [1.1, (P, r) => { P.thump(0, 86, 48, 0.12, 1.3).ring(0, panel(r, 92, 0.08), { g: 1.7, w: 0.0012, rough: 0.6 }).noise(0, { g: 0.55, lp: 1700, to: 500, d: 0.05 }); buckle(P, r, 0.008, 34, 0.42, 1.2); P.many(8, 0.4, (t, s) => P.ring(0.06 + t, shell(r, 620 + r() * 700, 0.014), { g: s * 0.5 })) }],
  crash: [1.9, (P, r) => { P.thump(0, 76, 36, 0.2, 1.7).ring(0, panel(r, 70, 0.11), { g: 1.9, w: 0.0014, rough: 0.7 }).noise(0, { g: 0.9, lp: 2300, to: 380, d: 0.1 }); buckle(P, r, 0.006, 66, 0.75, 1.6, 130); const f = 150 + r() * 60; P.ring(0.1, [[f, 0.8, 0.2], [f * 1.52, 0.6, 0.16], [f * 2.31, 0.4, 0.12]], { g: 0.5, w: 0.02, rough: 0.8 }).thump(0.17 + r() * 0.08, 70, 42, 0.1, 0.6); P.many(14, 0.9, (t, s) => P.ring(0.25 + t, plate(r, 6, 700, 4200, 0.04), { g: s * 0.35 }), 1.2); P.hot(1.7) }],
  wreck: [2.6, (P, r) => { P.thump(0, 70, 30, 0.28, 2.1).ring(0, panel(r, 58, 0.15), { g: 2.1, w: 0.0016, rough: 0.8 }).noise(0, { g: 1.2, lp: 2700, to: 300, d: 0.14 }); buckle(P, r, 0.004, 100, 1.05, 1.7, 110); for (const at of [0.22, 0.46]) { const k = at + r() * 0.08; P.thump(k, 78, 40, 0.12, 0.9).noise(k, { g: 0.7, lp: 1500, to: 500, d: 0.06 }); buckle(P, r, k, 14, 0.25, 0.6) } P.many(22, 1.3, (t, s) => P.ring(0.4 + t, plate(r, 6, 600, 4600, 0.06), { g: s * 0.4 }), 1.1); P.hot(2.1) }],
  roof: [1.2, (P, r) => { P.thump(0, 92, 50, 0.13, 1.2).ring(0, plate(r, 26, 84, 2400, 0.13, 0.6), { g: 1.2, w: 0.002, rough: 0.6 }).noise(0, { g: 0.7, lp: 1500, d: 0.05 }); buckle(P, r, 0.03, 22, 0.5, 0.6, 140) }],
  under: [0.7, (P, r) => { P.thump(0, 98, 60, 0.07, 1).ring(0, block(r, 210, 0.09), { g: 0.8, w: 0.0014, rough: 0.5 }); P.noise(0.004, { g: 0.9, bp: 1500, q: 0.6, a: 0.008, h: 0.05, d: 0.06 }) }],
  frame: [1.1, (P, r) => { P.thump(0, 120, 74, 0.06, 0.8).ring(0, tube(r, 250, 0.1), { g: 0.9, rough: 0.5 }).ring(0.01, shell(r, 420, 0.024), { g: 0.8 }).noise(0, { g: 0.6, bp: 1700, d: 0.025 }); buckle(P, r, 0.03, 12, 0.3, 0.5, 400); P.many(6, 0.6, (t, s) => P.ring(0.12 + t, block(r, 1300 + r() * 900, 0.05), { g: s * 0.6 }), 1) }],
  scrape: [2, (P, r) => rub(P, { modes: [[230, 1, 0.05], [410, 0.9, 0.04], [760, 0.8, 0.04], [1420, 0.9, 0.05], [2280, 0.8, 0.04], [3350, 0.5, 0.02]].map(([f, a, d]) => [f * vary(r, 0.05), a, d]), g: 2.2, bp: 1500, q: 0.45, rough: 27, depth: 0.85, bite: 16, air: 0.55 }), 'loop'],
  roll: [1.6, (P, r) => bumps(P, { rate: 7, turn: 1.4, hit: (t, g) => P.thump(t, 84, 56, 0.06, g).ring(t, panel(r, 120, 0.05), { g: g * 0.7, rough: 0.5 }) }), 'loop'],
  // ---- small noises of a car that moves
  spring: [0.42, (P, r) => { P.thump(0, 82 * vary(r, 0.18), 58 * vary(r, 0.12), 0.055 * vary(r, 0.3), 1).noise(0, { g: 0.4, lp: 420, a: 0.003, d: 0.03 }); if (r() < 0.5) P.ring(0.03, [[640 * vary(r, 0.1), 0.12, 0.05], [905, 0.08, 0.04]], { w: 0.004 }) }],
  stop: [0.45, (P, r) => P.thump(0, 96, 52, 0.075, 1.1).noise(0, { g: 0.9, lp: 700, d: 0.03 }).ring(0, block(r, 240, 0.05), { g: 0.6, w: 0.0016, rough: 0.4 })],
  rattle: [0.5, (P, r) => P.many(9, 0.36, (t, s) => P.ring(t, plate(r, 6, 420, 3600, 0.025), { g: 0.2 + s, w: 0.0006, rough: 0.4 }), 1.1)],
  clunk: [0.3, (P, r) => P.ring(0, block(r, 330, 0.035), { w: 0.0014, rough: 0.3 }).thump(0, 105, 78, 0.04, 0.9)],
  stones: [0.4, (P, r) => P.many(9, 0.28, (t, s) => P.ring(t, plate(r, 5, 700 + r() * 600, 3800, 0.018), { g: 0.15 + s, w: 0.0004 }), 1)],
  squeak: [0.9, (P, r) => { const { sr, n, x } = P, f = 1950 * vary(r, 0.12); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, u = t / 0.8; ph += (f * (1 - 0.13 * u) * (1 + 0.006 * Math.sin(TAU * 31 * t))) / sr; const e = Math.min(1, t * 14) * Math.max(0, 1 - u) ** 0.7; x[i] += (Math.sin(TAU * ph) + 0.4 * Math.sin(2 * TAU * ph)) * e * 0.6 } P.noise(0, { g: 0.3, bp: 1200, q: 0.4, a: 0.1, d: 0.2 }) }],
  chirp: [0.4, (P, r) => { const { sr, n, x } = P, f = 980 * vary(r, 0.1); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += (f * (1 - 0.35 * Math.min(1, t / 0.2)) * (1 + (r() - 0.5) * 0.12)) / sr; const s = ph % 1; x[i] += (Math.sin(TAU * s) + 0.6 * Math.sin(2 * TAU * s) + 0.3 * Math.sin(3 * TAU * s)) * Math.min(1, t * 160) * Math.exp(-t / 0.07) * 0.6 } P.noise(0, { g: 0.7, bp: 1500, q: 0.6, a: 0.003, d: 0.05 }) }],
  valve: [0.5, (P, r) => P.noise(0, { g: 1, bp: 3700, to: 1500, q: 0.7, a: 0.004, h: 0.03, d: 0.085 }).noise(0.02, { g: 0.4, bp: 900, q: 1.2, a: 0.01, d: 0.06 })],
  lever: [0.45, (P, r) => { for (let i = 0; i < 7; i++) P.ring(0.012 + i * 0.034 + r() * 0.004, block(r, 1500 + i * 30, 0.01), { g: 0.6 + r() * 0.3, w: 0.0005 }); P.ring(0.27, block(r, 700, 0.03), { g: 0.8 }) }],
}

// ---- steps and doors by what they are made of
F.foot = {
  metal: [0.42, (P, r) => P.ring(0, plate(r, 12, 260, 3800, 0.06), { g: 1, w: 0.0014, rough: 0.2 }).thump(0, 125, 90, 0.04, 0.8).ring(0.06 + r() * 0.03, plate(r, 9, 420, 4200, 0.04), { g: 0.4, w: 0.001 })],
  gravel: [0.32, (P, r) => P.many(26, 0.2, (t, s) => { const f = 1300 + r() * 1900; P.ring(t, [[f, 1, 0.005], [f * 1.6, 0.6, 0.004]], { g: s * 0.8, w: 0.0005, rough: 0.6 }).noise(t, { g: s * 0.5, bp: f, q: 1, d: 0.005 }) }, 1.2).thump(0, 95, 70, 0.03, 0.4)],
  glass: [0.36, (P, r) => P.many(18, 0.2, (t, s) => P.ring(t, pane(r, 2900 + r() * 2900, 0.012), { g: s * 0.8, w: 0.0002, rough: 0.2 }).noise(t, { g: s * 0.5, hp: 3800, a: 0.0002, d: 0.003 }), 1.2)],
  leaves: [0.34, (P, r) => P.many(34, 0.24, (t, s) => P.noise(t, { g: s * 0.8, bp: 2600 + r() * 2700, q: 0.9, a: 0.001, d: 0.007 }), 1.1).thump(0, 88, 64, 0.03, 0.35)],
}
F.door = {
  glass: [0.75, (P, r) => P.thump(0, 118, 80, 0.05, 0.7).ring(0, pane(r, 420, 0.05), { g: 0.5, w: 0.002 }).ring(0.012, plate(r, 9, 900, 3600, 0.03), { g: 0.3 }).noise(0.02, { g: 0.12, bp: 1500, q: 0.6, a: 0.12, h: 0.12, d: 0.12 }).many(4, 0.12, (t, s) => P.ring(0.03 + t, pane(r, 2100, 0.03), { g: s * 0.3 }))],
  metal: [1.1, (P, r) => P.ring(0, block(r, 1250, 0.02), { g: 0.5 }).ring(0.07, plate(r, 22, 105, 2800, 0.24, 0.5), { g: 1.3, w: 0.0014, rough: 0.4 }).thump(0.07, 92, 54, 0.12, 1).ring(0.085, block(r, 640, 0.04), { g: 0.7 })],
  wood: [0.6, (P, r) => P.ring(0, block(r, 1500, 0.014), { g: 0.35 }).ring(0.06, wood(r, 122, 0.075), { g: 1.4, w: 0.0014, rough: 0.3 }).thump(0.06, 98, 62, 0.07, 0.9).ring(0.075, block(r, 1050, 0.02), { g: 0.4 })],
}

export const FAMILIES = Object.keys(F).filter((k) => k !== 'foot' && k !== 'door')
export const ACTIONS = Object.fromEntries(Object.keys(F).map((k) => [k, Object.keys(F[k])]))

// loudest a sound may be, how far it carries, how it gives way to others
const TIER = {
  touch: { level: 0.16, ref: 3, max: 28, prio: 0, cap: 4 }, hit: { level: 0.42, ref: 6, max: 85, prio: 1, cap: 5, send: 0.08 }, heavy: { level: 0.78, ref: 9, max: 150, prio: 2, cap: 4, send: 0.16 },
  crack: { level: 0.42, ref: 6, max: 80, prio: 1, cap: 3, send: 0.08 }, break: { level: 0.7, ref: 8, max: 130, prio: 2, cap: 3, send: 0.14 }, shatter: { level: 0.62, ref: 8, max: 130, prio: 2, cap: 3, send: 0.18 },
  crumple: { level: 0.5, ref: 7, max: 100, prio: 1, cap: 3, send: 0.1 }, topple: { level: 0.55, ref: 7, max: 110, prio: 2, cap: 3, send: 0.12 }, bits: { level: 0.24, ref: 4, max: 45, prio: 0, cap: 3 },
  scrape: { level: 0.34, ref: 6, max: 75 }, slide: { level: 0.26, ref: 5, max: 45 }, roll: { level: 0.26, ref: 5, max: 50 },
}
const CAR = {
  tap: { level: 0.3, ref: 5, max: 50, cap: 3 }, bump: { level: 0.6, ref: 7, max: 100, prio: 2, cap: 3, send: 0.1 }, hit: { level: 0.85, ref: 9, max: 160, prio: 3, cap: 3, send: 0.16, duck: 0.25 },
  crash: { level: 1.05, ref: 11, max: 230, prio: 4, cap: 3, send: 0.22, duck: 0.4, hold: 0.4 }, wreck: { level: 1.2, ref: 14, max: 300, prio: 5, cap: 2, send: 0.26, duck: 0.5, hold: 0.7 }, roof: { level: 0.85, ref: 9, max: 150, prio: 3, cap: 2, send: 0.14 },
  under: { level: 0.55, ref: 6, max: 70, prio: 1, cap: 2 }, frame: { level: 0.7, ref: 7, max: 110, prio: 3, cap: 3, send: 0.12 }, scrape: { level: 0.42, ref: 7, max: 95 }, roll: { level: 0.5, ref: 7, max: 90 },
  spring: { level: 0.2, ref: 3, max: 28, prio: 0, cap: 2 }, stop: { level: 0.42, ref: 4, max: 45, cap: 2 }, rattle: { level: 0.16, ref: 3, max: 28, prio: 0, cap: 2 }, clunk: { level: 0.16, ref: 3, max: 26, prio: 0, cap: 2 },
  stones: { level: 0.16, ref: 3, max: 26, prio: 0, cap: 2 }, squeak: { level: 0.1, ref: 5, max: 45, prio: 0, cap: 2 }, chirp: { level: 0.26, ref: 6, max: 70, cap: 3 }, valve: { level: 0.16, ref: 4, max: 40, prio: 0, cap: 2 }, lever: { level: 0.14, ref: 2, max: 12, prio: 0, cap: 1 },
}
// stuff that does not carry as far as its energy suggests
const DULL = { rubber: 0.7, dirt: 0.75, sand: 0.7, grass: 0.7, cloth: 0.6, card: 0.75, flesh: 0.75, plants: 0.75, stone: 0.95, concrete: 0.95, plastic: 0.85 }
const BRIGHT = new Set(['glass', 'plants', 'sheet', 'pipe'])
const LOOK = { bits: 4, shatter: 5, break: 4, crumple: 5 }

const FOOT = { level: 0.2, gap: 60, cap: 4, prio: 0 }, DOOR = { level: 0.36, ref: 5, max: 45, gap: 120, cap: 3, send: 0.1 }

export const MATTER = {}
for (const fam of Object.keys(F)) for (const act of ACTIONS[fam]) {
  const [dur, fn, loop] = F[fam][act], T = fam === 'foot' ? FOOT : fam === 'door' ? DOOR : (fam === 'car' ? CAR : TIER)[act]
  MATTER[`${fam}/${act}`] = {
    ...T, level: T.level * (fam === 'car' ? 1 : DULL[fam] ?? 1), dur, n: loop ? 1 : LOOK[act] || 5, rate: BRIGHT.has(fam) ? 32000 : 24000, lazy: 1, gap: T.gap ?? 18, late: 0.25, least: 4,
    ...(loop ? { loop: 1, fold: 0.3 } : {}),
pad: `${fam}/${act}`,
  }
}

// One take as plain samples, peak 1. Loops get their tail folded over the head; others fade out over their last tenth.
export function drawPad(id, seed, rate) {
  const [fam, act] = id.split('/'), [dur, fn, loop] = F[fam][act], fold = loop ? 0.3 : 0, r = rng(seed), P = new Pad(rate, dur + fold, r), n = Math.floor(dur * rate)
  fn(P, r)
  let x = P.x
  // nothing below hearing: it only eats headroom
  let y = 0, px = 0
  const k = 1 - (TAU * 26) / rate
  for (let i = 0; i < x.length; i++) { y = k * (y + x[i] - px); px = x[i]; x[i] = y }
  if (loop) { const f = Math.floor(fold * rate), raw = x; x = raw.slice(0, n); for (let i = 0; i < f; i++) { const u = i / f; x[i] = raw[i] * Math.sqrt(u) + raw[n + i] * Math.sqrt(1 - u) } } else { x = x.slice(0, n); const f = Math.floor(n * 0.12); for (let i = 0; i < f; i++) x[n - 1 - i] *= i / f }
  let p = 1e-6
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]))
  for (let i = 0; i < x.length; i++) x[i] /= p
  return x
}
