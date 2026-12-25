// Every one-shot effect. A recipe draws into `out` from time t; the bank renders the variants
// to buffers once and scales each to peak 1, so `level` is the real loudness control.
import { RATE, rng, clamp, mtof, gain, filter, shaper, convolver, panner, impulse, tone, hiss, fm, noises } from './dsp.js'

const metal = (c, o, t, fs, d, g, r) => { for (const f of fs) tone(c, o, t, { f: f * (0.98 + r() * 0.04), a: 0.001, d: d * (0.6 + r() * 0.6), g: g * (0.6 + r() * 0.5) }) }
const click = (c, o, t, f, g, r, d = 0.02) => { hiss(c, o, t, { bp: f, q: 1.6, a: 0.0005, d, g, r }); tone(c, o, t, { f: f * 0.62, type: 'triangle', a: 0.0005, d: d * 1.4, g: g * 0.35 }) }

function gun(c, o, t, r, s) {
  const j = 0.94 + r() * 0.12
  const hot = shaper(c, s.drive, gain(c, 0.8, o))
  hiss(c, hot, t, { hp: s.crackHp, a: 0.0003, d: s.crackD, g: s.crack * 1.7, r })
  hiss(c, hot, t, { bp: s.body * j, bp2: s.body * j * 0.5, q: 0.55, a: 0.0006, d: s.bodyD, g: s.bodyG * 2.6, r })
  tone(c, hot, t, { f: s.thump * j, f2: s.thump2, ft: s.thumpD * 0.55, a: 0.0008, d: s.thumpD, g: s.thumpG * 0.62 })
  // the shot rolling away between the buildings
  hiss(c, o, t + 0.012, { kind: 'pink', lp: s.tailLp, lp2: 260, a: 0.012, d: s.tailD, g: s.tailG, r })
  hiss(c, o, t + 0.085 + r() * 0.02, { kind: 'pink', bp: 700, q: 0.5, a: 0.02, d: s.tailD * 0.7, g: s.tailG * 0.4, r })
}

const HARD = { heel: 135, heelG: 0.24, lp: 3400, scuff: 3200, scuffG: 0.42, d: 0.055 }
const STEPS = {
  hard: HARD,
  tarmac: { heel: 115, heelG: 0.28, lp: 2300, scuff: 2100, scuffG: 0.42, d: 0.06 },
  pave: { heel: 155, heelG: 0.2, lp: 4600, scuff: 4200, scuffG: 0.38, d: 0.045 },
  grass: { heel: 85, heelG: 0.18, lp: 1100, scuff: 2700, scuffG: 0.75, d: 0.13, soft: 1 },
  sand: { heel: 72, heelG: 0.14, lp: 760, scuff: 1500, scuffG: 0.8, d: 0.17, soft: 1 },
  dirt: { heel: 95, heelG: 0.24, lp: 1400, scuff: 1700, scuffG: 0.6, d: 0.1, grit: 1 },
}
const step = (s) => (c, o, t, r) => {
  const j = 0.88 + r() * 0.24, toe = t + 0.055 + r() * 0.03
  tone(c, o, t, { f: s.heel * 1.5 * j, f2: s.heel * 0.6, ft: 0.05, a: s.soft ? 0.006 : 0.0015, d: 0.09, g: s.heelG })
  hiss(c, o, t, { kind: 'pink', lp: s.lp * j, a: s.soft ? 0.01 : 0.001, d: s.d, g: 0.6, r })
  hiss(c, o, toe, { bp: s.scuff * j, q: 0.7, a: s.soft ? 0.025 : 0.008, d: s.d * 1.1, g: s.scuffG * (0.6 + r() * 0.6), r })
  if (s.grit) for (let i = 0; i < 4; i++) hiss(c, o, t + 0.02 + r() * 0.09, { bp: 1800 + r() * 2600, q: 3, a: 0.0005, d: 0.014, g: 0.35 * r(), r })
}

// throat pulse through three vowel formants
function voice(c, o, t, r, { f, f2, dur, vowel, breath, a = 0.012 }) {
  const body = gain(c, 0, o)
  body.gain.setValueAtTime(0.0001, t)
  body.gain.linearRampToValueAtTime(1, t + a)
  body.gain.setValueAtTime(1, t + dur * 0.35)
  body.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  const src = c.createOscillator(); src.type = 'sawtooth'
  src.frequency.setValueAtTime(f * 1.08, t); src.frequency.linearRampToValueAtTime(f * 1.2, t + dur * 0.15); src.frequency.exponentialRampToValueAtTime(f2, t + dur)
  const wob = c.createOscillator(); wob.type = 'triangle'; wob.frequency.value = 27 + r() * 9; wob.connect(gain(c, f * 0.05, src.frequency))
  const soft = filter(c, 'lowpass', 1900, 0.5)
  src.connect(soft)
  vowel.forEach((h, i) => { const b = filter(c, 'bandpass', h, 5 + i * 2, gain(c, [1, 0.65, 0.28][i] * 2.4, body)); soft.connect(b) })
  hiss(c, body, t, { kind: 'pink', bp: vowel[1], q: 1.2, a: 0.02, d: dur, g: breath, r })
  src.start(t); wob.start(t); src.stop(t + dur + 0.02); wob.stop(t + dur + 0.02)
}

// layered saw brass with a filter swell, used by the stingers
function brass(c, o, t, notes, { d = 0.5, h = 0.1, a = 0.012, g = 0.2, lp = 3200, from = 500 } = {}) {
  const f = filter(c, 'lowpass', from, 1.1, o)
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(lp, t + 0.06 + a); f.frequency.exponentialRampToValueAtTime(from, t + a + h + d)
  for (const n of notes) for (const s of [-9, 8]) tone(c, f, t, { type: 'sawtooth', f: mtof(n), det: s, a, h, d, g })
}
function kick(c, o, t, g = 0.9) { tone(c, o, t, { f: 165, f2: 46, ft: 0.07, a: 0.001, d: 0.32, g }); hiss(c, o, t, { hp: 1800, a: 0.0005, d: 0.012, g: g * 0.3 }) }
function gated(c, o) { const v = convolver(c, impulse(0.3, { gate: 0.55, lp: 0.6, seed: 21 }), o); return gain(c, 0.55, v) }
function snare(c, o, v, t, r, g = 0.7) {
  const b = gain(c, 1, o); b.connect(v)
  tone(c, b, t, { type: 'triangle', f: 235, f2: 165, ft: 0.05, a: 0.001, d: 0.16, g: g * 0.6 })
  hiss(c, b, t, { bp: 2300, q: 0.4, a: 0.001, d: 0.2, g, r })
}
function tom(c, o, v, t, f, g = 0.8) { const b = gain(c, 1, o); b.connect(v); tone(c, b, t, { f: f * 1.5, f2: f * 0.8, ft: 0.14, a: 0.001, d: 0.34, g }) }
function room(c, o, s = 1.6) { const v = convolver(c, impulse(s, { decay: 2.6, lp: 0.4, seed: 5 }), o); return gain(c, 0.35, v) }

const siren = (c, o, t, pts, g) => {
  const amp = gain(c, 0, o), horn = filter(c, 'bandpass', 1150, 0.7, amp), src = c.createOscillator()
  src.type = 'square'
  src.frequency.setValueAtTime(pts[0][1], t)
  for (const [at, f] of pts.slice(1)) src.frequency.exponentialRampToValueAtTime(f, t + at)
  const end = t + pts[pts.length - 1][0]
  amp.gain.setValueAtTime(0.0001, t); amp.gain.linearRampToValueAtTime(g, t + 0.02)
  amp.gain.setValueAtTime(g, end - 0.07); amp.gain.linearRampToValueAtTime(0.0001, end)
  src.connect(horn); src.start(t); src.stop(end + 0.02)
}

// level: peak gain. ref: metres at full level. max: silent beyond. hf: metres for highs to fall by e.
// gap: ms in which an identical sound is dropped. cap: simultaneous copies. duck: radio dip depth.
export const SOUNDS = {
  pistol: { dur: 0.75, n: 3, level: 0.72, ref: 9, max: 300, hf: 46, prio: 3, cap: 6, send: 0.2, duck: 0.5, draw(c, o, t, r) {
    gun(c, o, t, r, { drive: 2.6, crack: 0.9, crackHp: 2400, crackD: 0.022, body: 1500, bodyD: 0.11, bodyG: 1.1, thump: 210, thump2: 62, thumpD: 0.15, thumpG: 0.9, tailLp: 2600, tailD: 0.5, tailG: 0.3 })
    click(c, o, t + 0.055, 3300, 0.1, r)
  } },
  smg: { dur: 0.42, n: 4, level: 0.6, ref: 9, max: 280, hf: 42, prio: 3, cap: 5, send: 0.14, duck: 0.45, draw(c, o, t, r) {
    gun(c, o, t, r, { drive: 2.2, crack: 1, crackHp: 3200, crackD: 0.016, body: 2100, bodyD: 0.065, bodyG: 1, thump: 255, thump2: 95, thumpD: 0.075, thumpG: 0.65, tailLp: 3000, tailD: 0.26, tailG: 0.2 })
    click(c, o, t + 0.034, 4200, 0.16, r, 0.012)
  } },
  shotgun: { dur: 1.35, n: 3, level: 0.92, ref: 11, max: 330, hf: 50, prio: 4, cap: 4, send: 0.3, duck: 0.6, draw(c, o, t, r) {
    gun(c, o, t, r, { drive: 3.4, crack: 0.8, crackHp: 1500, crackD: 0.04, body: 760, bodyD: 0.26, bodyG: 1.7, thump: 135, thump2: 36, thumpD: 0.4, thumpG: 1.3, tailLp: 1900, tailD: 0.95, tailG: 0.5 })
    click(c, o, t + 0.46, 1500, 0.13, r, 0.04); hiss(c, o, t + 0.47, { bp: 1900, bp2: 2700, q: 1.4, a: 0.02, d: 0.06, g: 0.05, r }); click(c, o, t + 0.6, 2100, 0.16, r, 0.04)
  } },
  rifle: { dur: 1.1, n: 4, level: 0.8, ref: 12, max: 380, hf: 58, prio: 4, cap: 6, send: 0.26, duck: 0.55, draw(c, o, t, r) {
    gun(c, o, t, r, { drive: 3, crack: 1.4, crackHp: 3000, crackD: 0.034, body: 1050, bodyD: 0.15, bodyG: 1.4, thump: 165, thump2: 48, thumpD: 0.2, thumpG: 1, tailLp: 3400, tailD: 0.8, tailG: 0.36 })
    click(c, o, t + 0.045, 3700, 0.1, r, 0.014)
  } },
  empty: { dur: 0.12, n: 2, level: 0.2, draw(c, o, t, r) { click(c, o, t, 2600, 0.8, r, 0.022); click(c, o, t + 0.032, 3900, 0.35, r, 0.016) } },
  reload: { dur: 0.95, n: 2, level: 0.26, draw(c, o, t, r) {
    click(c, o, t, 2300, 0.6, r, 0.028); hiss(c, o, t + 0.03, { bp: 1500, bp2: 2600, q: 1.2, a: 0.03, d: 0.09, g: 0.2, r })
    click(c, o, t + 0.4, 1300, 0.9, r, 0.045); tone(c, o, t + 0.4, { f: 210, f2: 110, a: 0.001, d: 0.06, g: 0.5 })
    hiss(c, o, t + 0.66, { bp: 1800, bp2: 3000, q: 1.5, a: 0.03, d: 0.05, g: 0.25, r }); click(c, o, t + 0.73, 2700, 1, r, 0.035); metal(c, o, t + 0.73, [3100, 4700], 0.07, 0.12, r)
  } },
  punch: { dur: 0.32, n: 3, level: 0.42, draw(c, o, t, r) {
    hiss(c, o, t, { kind: 'pink', bp: 500, bp2: 1500, q: 1.1, a: 0.05, d: 0.05, g: 0.35, r })
    const h = t + 0.075
    hiss(c, o, h, { bp: 1300 + r() * 500, bp2: 500, q: 0.6, a: 0.0008, d: 0.06, g: 1.9, r })
    tone(c, o, h, { f: 190, f2: 68, ft: 0.06, a: 0.001, d: 0.13, g: 0.6 })
  } },
  land: { dur: 0.4, n: 2, level: 0.34, draw(c, o, t, r) {
    tone(c, o, t, { f: 150, f2: 48, ft: 0.08, a: 0.002, d: 0.17, g: 0.9 })
    hiss(c, o, t, { kind: 'pink', lp: 1500, lp2: 400, a: 0.002, d: 0.13, g: 0.9, r })
    hiss(c, o, t + 0.05, { bp: 2400, q: 0.6, a: 0.02, d: 0.14, g: 0.12, r })
  } },
  hurt: { dur: 0.34, n: 4, level: 0.4, gap: 160, cap: 2, draw(c, o, t, r) {
    voice(c, o, t, r, { f: 128 + r() * 22, f2: 92, dur: 0.2 + r() * 0.08, vowel: [620 + r() * 90, 1080 + r() * 120, 2450], breath: 0.5 })
  } },
  death: { dur: 1, n: 4, level: 0.34, ref: 6, max: 90, cap: 3, send: 0.1, draw(c, o, t, r) {
    voice(c, o, t, r, { f: 140 + r() * 34, f2: 68, dur: 0.6 + r() * 0.3, vowel: [680 + r() * 80, 1120 + r() * 120, 2500], breath: 0.7, a: 0.02 })
  } },
  pickup: { dur: 0.45, n: 1, level: 0.24, ui: 1, draw(c, o, t) {
    tone(c, o, t, { type: 'triangle', f: mtof(76), a: 0.002, d: 0.11, g: 0.7 }); tone(c, o, t + 0.07, { type: 'triangle', f: mtof(83), a: 0.002, d: 0.3, g: 0.8 }); tone(c, o, t + 0.07, { f: mtof(95), a: 0.002, d: 0.16, g: 0.2 })
  } },
  cash: { dur: 1, n: 1, level: 0.28, ui: 1, draw(c, o, t, r) {
    click(c, o, t, 1900, 0.6, r, 0.03); hiss(c, o, t + 0.03, { bp: 2600, q: 0.9, a: 0.02, d: 0.07, g: 0.25, r })
    for (const [f, g] of [[2093, 0.5], [3136, 0.4], [4186, 0.25], [5588, 0.12]]) tone(c, o, t + 0.11, { f, a: 0.001, d: 0.75, g })
    for (let i = 0; i < 5; i++) tone(c, o, t + 0.13 + r() * 0.22, { f: 4200 + r() * 3200, a: 0.0005, d: 0.06, g: 0.16 })
  } },
  door: { dur: 0.45, n: 2, level: 0.36, ref: 5, max: 60, draw(c, o, t, r) {
    click(c, o, t, 2100, 0.25, r, 0.025)
    const h = t + 0.09
    tone(c, o, h, { f: 145, f2: 58, ft: 0.07, a: 0.001, d: 0.17, g: 1 }); hiss(c, o, h, { kind: 'pink', lp: 1300, lp2: 350, a: 0.001, d: 0.1, g: 0.9, r })
    click(c, o, h + 0.012, 2700, 0.4, r, 0.03); metal(c, o, h, [410, 730], 0.09, 0.1, r)
  } },
  ignition: { dur: 1, n: 1, level: 0.24, ref: 6, max: 50, draw(c, o, t, r) {
    for (let i = 0; i < 5; i++) { const at = t + i * 0.082; hiss(c, o, at, { kind: 'pink', bp: 620 + (i % 2) * 90, q: 1.4, a: 0.012, d: 0.06, g: 0.7, r }); tone(c, o, at, { type: 'sawtooth', f: 88, f2: 104, a: 0.012, d: 0.07, g: 0.28, lp: 900 }) }
    hiss(c, o, t + 0.42, { kind: 'brown', lp: 700, lp2: 200, a: 0.03, d: 0.4, g: 1.4, r }); tone(c, o, t + 0.42, { type: 'sawtooth', f: 62, f2: 44, a: 0.03, d: 0.4, g: 0.5, lp: 420 })
  } },
  horn: { dur: 0.62, n: 1, level: 0.33, ref: 9, max: 130, hf: 60, gap: 250, cap: 3, send: 0.14, draw(c, o, t) {
    const f = filter(c, 'lowpass', 3000, 0.8, gain(c, 0.6, o)), b = filter(c, 'peaking', 1150, 1.1, f); b.gain.value = 8
    for (const p of [415, 523]) { tone(c, b, t, { type: 'sawtooth', f: p, a: 0.012, h: 0.42, d: 0.09, g: 0.3 }); tone(c, b, t, { type: 'square', f: p * 1.003, a: 0.012, h: 0.42, d: 0.09, g: 0.14 }) }
  } },
  crash: { dur: 1.2, n: 4, level: 0.85, ref: 9, max: 170, hf: 50, prio: 3, gap: 90, cap: 4, send: 0.16, duck: 0.35, soft: 1, draw(c, o, t, r) {
    const hot = shaper(c, 2.4, gain(c, 0.8, o))
    tone(c, hot, t, { f: 120, f2: 40, ft: 0.12, a: 0.001, d: 0.26, g: 1 }); hiss(c, hot, t, { lp: 4200, lp2: 500, a: 0.001, d: 0.24, g: 1, r })
    metal(c, hot, t, [286, 431, 677, 1013, 1490, 2230], 0.42, 0.22, r)
    hiss(c, o, t + 0.05, { bp: 900, bp2: 420, q: 1.6, a: 0.02, d: 0.34, g: 0.45, r })
    for (let i = 0; i < 16; i++) tone(c, o, t + 0.04 + r() * r() * 0.7, { f: 2900 + r() * 5200, a: 0.0005, d: 0.03 + r() * 0.07, g: 0.05 + r() * 0.1 })
  } },
  thud: { dur: 0.45, n: 3, level: 0.62, ref: 7, max: 90, prio: 2, gap: 110, cap: 3, draw(c, o, t, r) {
    tone(c, o, t, { f: 125, f2: 42, ft: 0.09, a: 0.0015, d: 0.24, g: 1 }); hiss(c, o, t, { kind: 'pink', lp: 1000, lp2: 260, a: 0.001, d: 0.13, g: 1.1, r })
    metal(c, o, t, [230, 390], 0.12, 0.16, r); hiss(c, o, t + 0.09, { kind: 'pink', lp: 700, a: 0.01, d: 0.12, g: 0.4, r })
  } },
  explosion: { dur: 3.6, n: 2, level: 1.25, ref: 18, max: 420, hf: 95, prio: 5, gap: 60, cap: 4, send: 0.3, duck: 0.75, draw(c, o, t, r) {
    const hot = shaper(c, 3.2, gain(c, 0.85, o))
    hiss(c, hot, t, { hp: 900, a: 0.0005, d: 0.07, g: 0.8, r }); hiss(c, hot, t, { lp: 5200, lp2: 240, ft: 0.9, a: 0.004, d: 1.4, g: 2, r })
    tone(c, hot, t, { f: 98, f2: 27, ft: 0.6, a: 0.002, d: 1.4, g: 0.95 })
    hiss(c, o, t + 0.05, { kind: 'brown', lp: 420, lp2: 70, a: 0.09, d: 3, g: 1.3, r })
    hiss(c, o, t + 0.22, { kind: 'pink', bp: 520, bp2: 190, q: 0.7, a: 0.12, d: 1.9, g: 1.3, r })
    for (let i = 0; i < 22; i++) hiss(c, o, t + 0.25 + r() * 1.7, { bp: 700 + r() * 3000, q: 2.5, a: 0.0006, d: 0.02 + r() * 0.05, g: 0.35 * r(), r })
  } },
  splash: { dur: 1.5, n: 2, level: 0.55, ref: 9, max: 120, prio: 2, gap: 200, draw(c, o, t, r) {
    tone(c, o, t, { f: 95, f2: 42, a: 0.003, d: 0.22, g: 0.6 }); hiss(c, o, t, { bp: 480, bp2: 1700, ft: 0.25, q: 0.5, a: 0.02, d: 0.75, g: 1, r })
    hiss(c, o, t + 0.16, { hp: 2200, a: 0.14, d: 0.9, g: 0.28, r })
    for (let i = 0; i < 14; i++) { const f = 320 + r() * 700; tone(c, o, t + 0.2 + r() * 0.8, { f, f2: f * 1.7, ft: 0.05, a: 0.004, d: 0.05, g: 0.12 * r() + 0.03 }) }
  } },
  siren: { dur: 0.75, n: 1, level: 0.17, ref: 10, max: 180, gap: 300, cap: 1, send: 0.2, draw(c, o, t) { siren(c, o, t, [[0, 560], [0.2, 1420], [0.42, 620], [0.55, 980]], 0.9) } },
  pop: { dur: 0.16, n: 3, level: 0.3, cap: 3, gap: 30, draw(c, o, t, r) { hiss(c, o, t, { bp: 420 + r() * 260, q: 0.8, a: 0.001, d: 0.07, g: 1, r }); tone(c, o, t, { f: 140, f2: 62, a: 0.001, d: 0.08, g: 0.8 }) } },
  gull: { dur: 1.5, n: 4, level: 0.2, ref: 10, max: 120, cap: 2, prio: 0, send: 0.25, draw(c, o, t, r) {
    const n = 2 + Math.floor(r() * 3), f = filter(c, 'bandpass', 1900, 0.9, o)
    let at = t
    for (let i = 0; i < n; i++) {
      const d = 0.16 + r() * 0.16, p = 1050 + r() * 260, g = gain(c, 0, f), src = c.createOscillator()
      src.type = 'sawtooth'
      src.frequency.setValueAtTime(p * 0.8, at); src.frequency.linearRampToValueAtTime(p * 1.32, at + d * 0.3); src.frequency.exponentialRampToValueAtTime(p * 0.72, at + d)
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.7, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, at + d)
      src.connect(g); src.start(at); src.stop(at + d + 0.02); at += d + 0.03 + r() * 0.08
    }
  } },
  tune: { dur: 0.6, n: 3, level: 0.2, music: 1, cap: 1, gap: 40, draw(c, o, t, r) {
    hiss(c, o, t, { bp: 700, bp2: 3400, q: 0.8, a: 0.015, h: 0.22, d: 0.28, g: 0.9, r })
    for (let i = 0; i < 3; i++) { const f = 500 + r() * 1900; tone(c, o, t + i * 0.11 + r() * 0.05, { f, f2: f * (r() < 0.5 ? 0.45 : 2.1), ft: 0.12, a: 0.01, d: 0.12, g: 0.16 }) }
  } },
  click: { dur: 0.08, n: 1, level: 0.13, ui: 1, draw(c, o, t, r) { tone(c, o, t, { type: 'triangle', f: 1500, f2: 900, ft: 0.03, a: 0.001, d: 0.05, g: 0.8 }); hiss(c, o, t, { hp: 3500, a: 0.0005, d: 0.008, g: 0.35, r }) } },
  hover: { dur: 0.06, n: 1, level: 0.07, ui: 1, gap: 35, draw(c, o, t) { tone(c, o, t, { f: 2200, f2: 2500, ft: 0.03, a: 0.003, d: 0.035, g: 0.8 }) } },
  objective: { dur: 1.3, n: 1, level: 0.2, ui: 1, prio: 4, stereo: 1, draw(c, o, t) {
    const v = room(c, o); const b = gain(c, 1, o); b.connect(v)
    fm(c, b, t, { f: mtof(81), ratio: 3.5, index: 1.4, a: 0.002, d: 0.5, g: 0.5 }); fm(c, b, t + 0.12, { f: mtof(88), ratio: 3.5, index: 1.2, a: 0.002, d: 0.95, g: 0.6 })
  } },
  missionStart: { dur: 3, n: 1, level: 0.6, ui: 1, prio: 5, duck: 0.6, hold: 1.8, stereo: 1, draw(c, o, t, r) {
    const v = room(c, o, 2), gv = gated(c, o), b = gain(c, 1, o); b.connect(v)
    hiss(c, b, t, { bp: 500, bp2: 5200, ft: 0.5, q: 0.8, a: 0.42, d: 0.14, g: 0.3, r })
    ;[180, 140, 105].forEach((f, i) => tom(c, o, gv, t + 0.14 + i * 0.125, f, 0.5))
    const h = t + 0.52
    kick(c, o, h); snare(c, o, gv, h, r, 0.45); tone(c, o, h, { type: 'sawtooth', f: mtof(33), a: 0.006, h: 0.3, d: 1, g: 0.35, lp: 700, lp2: 160 })
    brass(c, b, h, [57, 64, 69, 71, 76], { h: 0.12, d: 1.4, g: 0.1, lp: 4200 })
    ;[69, 76, 81, 83, 88].forEach((n, i) => fm(c, b, h + 0.12 + i * 0.12, { f: mtof(n), ratio: 2, index: 1.1, a: 0.002, d: 0.5, g: 0.13 }))
  } },
  missionPassed: { dur: 4.6, n: 1, level: 0.75, ui: 1, prio: 5, duck: 0.8, hold: 3.2, stereo: 1, draw(c, o, t, r) {
    const v = room(c, o, 2.2), gv = gated(c, o), b = gain(c, 1, o); b.connect(v)
    const q = 60 / 126, hits = [[0, [57, 62, 66, 69], 38], [1, [59, 64, 67, 71], 40], [1.5, [61, 64, 69, 73], 33], [2.5, [62, 66, 69, 74, 78], 38]]
    hits.forEach(([at, ch, bass], i) => {
      const x = t + at * q, last = i === 3
      kick(c, o, x, 0.85); snare(c, o, gv, x, r, last ? 0.65 : 0.42)
      brass(c, b, x, ch, { h: last ? 0.75 : 0.1, d: last ? 1.5 : 0.24, g: 0.1, lp: 5000, from: 800 })
      tone(c, o, x, { type: 'sawtooth', f: mtof(bass), a: 0.004, h: last ? 0.6 : 0.12, d: last ? 1.4 : 0.2, g: 0.38, lp: 900, lp2: 220 })
    })
    ;[0.25, 0.5, 0.75].forEach((k, i) => tom(c, o, gv, t + (1.5 + k) * q, [190, 150, 112][i], 0.5))
    const end = t + 2.5 * q
    hiss(c, b, end, { hp: 5200, a: 0.002, d: 1.8, g: 0.24, r })
    ;[74, 78, 81, 86, 90, 93, 98].forEach((n, i) => { const p = panner(c, i % 2 ? 0.5 : -0.5, b); tone(c, p, end + 0.1 + i * q / 4, { type: 'square', f: mtof(n), a: 0.003, d: 0.45, g: 0.1, lp: 4200 }) })
  } },
  missionFailed: { dur: 3.6, n: 1, level: 0.6, ui: 1, prio: 5, duck: 0.8, hold: 2.6, stereo: 1, draw(c, o, t, r) {
    const v = room(c, o, 2.2), gv = gated(c, o), b = gain(c, 1, o); b.connect(v)
    ;[[0, [57, 60, 64], 45], [0.42, [55, 58, 62], 43], [0.84, [53, 56, 60, 63], 41]].forEach(([at, ch, bass], i) => {
      const last = i === 2, x = t + at
      brass(c, b, x, ch, { h: last ? 0.5 : 0.12, d: last ? 1.7 : 0.35, g: 0.12, lp: 1500, from: 320, a: 0.02 })
      tone(c, o, x, { type: 'sawtooth', f: mtof(bass - 12), f2: last ? mtof(bass - 14) : undefined, a: 0.008, h: last ? 0.3 : 0.1, d: last ? 1.7 : 0.3, g: 0.4, lp: 500, lp2: 140 })
      tom(c, o, gv, x, 92 - i * 12, 0.75)
    })
  } },
}

const add = (name, d) => { SOUNDS[name] = { n: 5, dur: 0.34, level: 0.2, gap: 60, cap: 4, prio: 0, draw: step(d) } }
for (const k in STEPS) add('step:' + k, STEPS[k])
export const STEP_OF = ['step:hard', 'step:tarmac', 'step:pave', 'step:grass', 'step:sand', 'step:dirt', 'step:sand', 'step:tarmac']

export const PUBLIC_NAMES = ['pistol', 'smg', 'shotgun', 'rifle', 'empty', 'reload', 'punch', 'step', 'land', 'hurt', 'death', 'pickup', 'cash', 'door', 'horn', 'crash', 'thud', 'explosion', 'splash', 'siren', 'objective', 'missionStart', 'missionPassed', 'missionFailed', 'click', 'hover']

const FIRST = ['click', 'hover', 'pistol', 'smg', 'rifle', 'shotgun', 'step:hard', 'step:tarmac', 'step:pave', 'door', 'missionStart']

async function render(name, v) {
  const d = SOUNDS[name]
  const c = new OfflineAudioContext(d.stereo ? 2 : 1, Math.ceil(d.dur * RATE), RATE)
  let seed = 17 + v * 7919
  for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) | 0
  // keep subsonic drift out of the mix, and fade the last 20 ms so nothing is cut off
  const out = filter(c, 'highpass', 24, 0.7)
  const fade = gain(c, 1, c.destination)
  out.connect(fade)
  fade.gain.setValueAtTime(1, d.dur - 0.02); fade.gain.linearRampToValueAtTime(0, d.dur - 0.001)
  d.draw(c, out, 0.001, rng(seed))
  const buf = await c.startRendering()
  let peak = 0
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i])) }
  if (peak > 1e-5) for (let ch = 0; ch < buf.numberOfChannels; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < a.length; i++) a[i] = clamp(a[i] / peak, -1, 1) }
  return buf
}

let _bank = null
// Map name -> AudioBuffer[]; fills in the background, `ready` resolves when complete
export function bank() {
  if (_bank) return _bank
  const map = new Map()
  const names = [...FIRST, ...Object.keys(SOUNDS).filter((n) => !FIRST.includes(n))]
  noises()
  map.ready = (async () => {
    for (const name of names) {
      for (let v = 0; v < SOUNDS[name].n; v++) {
        try { const b = await render(name, v); if (!map.has(name)) map.set(name, []); map.get(name).push(b) } catch (e) { map.error = e }
      }
    }
    return map
  })()
  return (_bank = map)
}
