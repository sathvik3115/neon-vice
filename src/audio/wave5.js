// Road works, seasons, storms, shops, the fire station and the story. Same recipe format as oneshots.js; all of it is made
// on first use. A held sound that is played once without `loop` gives about a second of itself.
import { mtof, gain, filter, shaper, tone, hiss, fm } from './dsp.js'
import { metal, click, brass, kick, gated, tom, room } from './parts.js'
import { air, bed, bells, claps, crowd, floor, hum, pans, sting, thump, wet } from './town.js'
import { speak, speaker } from './voices.js'

const LOW = 24000
// something that runs: a machine in the street
const machine = (dur, level, draw, more) => ({ dur, fold: 0.3, loop: 1, rate: LOW, level, ref: 7, max: 90, hf: 38, prio: 1, lazy: 1, draw, ...more })
const once = (dur, n, level, draw, more) => ({ dur, n, level, ref: 7, max: 90, prio: 1, cap: 2, gap: 150, rate: LOW, lazy: 1, late: 0.6, draw, ...more })
// a pitch that glides through [seconds, Hz] points
const glide = (c, o, t, pts, { type = 'sawtooth', g = 0.3, lp = 2400, a = 0.05 } = {}) => {
  const end = t + pts[pts.length - 1][0], e = gain(c, 0, filter(c, 'lowpass', lp, 0.8, o)), s = c.createOscillator()
  s.type = type; s.frequency.setValueAtTime(pts[0][1], t)
  for (const [at, f] of pts.slice(1)) s.frequency.linearRampToValueAtTime(f, t + at)
  e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setValueAtTime(g, end - a); e.gain.linearRampToValueAtTime(0.0001, end)
  s.connect(e); s.start(t); s.stop(end + 0.02)
}
// regular firing of a small engine
const putter = (c, o, t, len, hz, r, { f = 90, g = 0.6, bp = 700, n = 0.5 } = {}) => { for (let i = 0; i < Math.floor(len * hz); i++) { const at = t + i / hz + r() * 0.003, k = 0.85 + r() * 0.3; tone(c, o, at, { type: 'triangle', f: f * k, f2: f * 0.6, a: 0.002, d: 0.8 / hz, g: g * k }); hiss(c, o, at, { bp: bp * k, q: 1, a: 0.001, d: 0.45 / hz, g: n * k, r }) } }
const flute = (c, o, t, n, len, g) => { tone(c, o, t, { type: 'triangle', f: mtof(n), a: 0.02, h: len * 0.6, d: len * 0.4, g }); tone(c, o, t, { f: mtof(n) * 2, a: 0.02, h: len * 0.5, d: len * 0.4, g: g * 0.25 }) }

export const WAVE5 = {
  // ---- road works and the night shift
  // arms take the bin, it goes up with a whine, is shaken out twice, and comes down again
  'refuse.lift': once(4.6, 1, 0.42, (c, o, t, r) => {
    const w = filter(c, 'peaking', 900, 1.2, o); w.gain.value = 6
    glide(c, w, t + 0.05, [[0, 150], [0.25, 260], [1.4, 330]], { g: 0.24, lp: 1600 }); glide(c, w, t + 3, [[0, 300], [1.1, 190], [1.3, 120]], { g: 0.16, lp: 1100 })
    for (const at of [0.05, 1.5, 1.95, 4.3]) { thump(c, o, t + at, 130, 0.16, 0.8); metal(c, o, t + at, [390, 850, 1460, 2300], 0.22, 0.24, r) }
    for (let i = 0; i < 46; i++) { const at = t + 1.55 + r() * r() * 1.3; hiss(c, o, at, { bp: 500 + r() * 2600, q: 1.4, a: 0.002, d: 0.03 + r() * 0.07, g: 0.5 * r(), r }) }
    for (let i = 0; i < 5; i++) metal(c, o, t + 1.7 + r() * 0.9, [2300 + r() * 1500, 4100], 0.12, 0.16, r)
    hiss(c, o, t + 4.35, { bp: 3200, bp2: 1800, q: 0.6, a: 0.01, d: 0.2, g: 0.5, r })
  }, { max: 80, cap: 1 }),
  // a diesel on a trailer, holding pressure
  compressor: machine(3, 0.2, (c, o, t, r, len) => { putter(c, o, t, len, 23, r, { f: 78, bp: 620, n: 0.45 }); hum(c, o, t, len, [[46, 0.3], [184, 0.12, 'triangle'], [690, 0.04, 'triangle']]); hiss(c, o, t, { bp: 3800, q: 0.7, a: 0.01, h: len, d: 0.1, g: 0.12, r }); hiss(c, o, t + 1.7, { bp: 4600, bp2: 2600, q: 0.8, a: 0.01, d: 0.35, g: 0.35, r }) }),
  // burner roar under a kettle that bubbles
  tarMachine: machine(4, 0.2, (c, o, t, r, len) => { hiss(c, o, t, { kind: 'pink', bp: 260, q: 0.5, a: 0.01, h: len, d: 0.1, g: 1.1, r }); hiss(c, o, t, { bp: 1500, q: 0.5, a: 0.01, h: len, d: 0.1, g: 0.16, r }); putter(c, o, t, len, 14, r, { f: 66, bp: 420, g: 0.35, n: 0.25 }); for (let i = 0; i < 26; i++) { const f = 110 + r() * 160; tone(c, o, t + r() * len, { f, f2: f * 1.8, ft: 0.05, a: 0.004, d: 0.07, g: 0.3 * r() + 0.08 }) } }, { max: 70 }),
  jackhammer: machine(1.6, 0.42, (c, o, t, r, len) => { const hot = shaper(c, 2.4, gain(c, 0.7, o)), hz = 17.5; for (let i = 0; i < len * hz; i++) { const at = t + i / hz, k = 0.8 + r() * 0.4; thump(c, hot, at, 150 * k, 0.05, 0.9); hiss(c, hot, at, { bp: 1700 * k, q: 0.7, a: 0.0006, d: 0.024, g: 1, r }); metal(c, hot, at, [1130, 2440, 3650], 0.03, 0.16 * k, r); hiss(c, o, at + 0.02, { bp: 4300, q: 0.7, a: 0.004, d: 0.02, g: 0.25, r }) } }, { max: 150, hf: 60, ref: 9 }),
  // round brushes on the kerb, water and a fan
  sweeper: machine(3, 0.24, (c, o, t, r, len) => { hiss(c, o, t, { bp: 900, q: 0.4, kind: 'pink', a: 0.01, h: len, d: 0.1, g: 0.8, r }); for (let i = 0; i < len * 7; i++) hiss(c, o, t + i / 7, { bp: 3100, q: 0.7, a: 0.05, d: 0.08, g: 0.55, r }); hum(c, o, t, len, [[210, 0.16, 'triangle'], [420, 0.1], [633, 0.05, 'triangle']]); hiss(c, o, t, { hp: 5200, a: 0.01, h: len, d: 0.1, g: 0.1, r }) }),
  // gravel and wet sand going round in a steel drum
  mixerDrum: machine(4, 0.24, (c, o, t, r, len) => { hiss(c, o, t, { kind: 'brown', lp: 420, a: 0.01, h: len, d: 0.1, g: 0.9, r }); hum(c, o, t, len, [[58, 0.24, 'triangle'], [116, 0.1]]); for (let n = 0; n < 4; n++) for (let i = 0; i < 30; i++) { const u = r(); hiss(c, o, t + n + u * 0.9, { bp: 700 + r() * 1900, q: 1.6, a: 0.002, d: 0.03 + r() * 0.04, g: 0.6 * r() * Math.sin(u * 3.1), r }) } for (let i = 0; i < 4; i++) metal(c, o, t + i + 0.4, [310, 720], 0.12, 0.08, r) }),
  // a car thrown sideways
  skid: once(1.5, 3, 0.36, (c, o, t, r) => { const f = filter(c, 'bandpass', 1300, 0.5, o), k = 0.92 + r() * 0.16; for (const [h, g] of [[860, 0.5], [1090, 0.35], [1620, 0.16]]) glide(c, f, t, [[0, h * k * 1.12], [0.2, h * k], [0.8, h * k * 0.95], [1.25, h * k * 0.72]], { g, lp: 5200, a: 0.03, type: 'triangle' }); hiss(c, o, t, { bp: 1900, bp2: 900, q: 0.8, a: 0.02, h: 0.7, d: 0.5, g: 0.5, r }) }, { max: 130, ref: 8, late: 0.3 }),

  // ---- the city's year
  fireworkLaunch: once(1.3, 2, 0.26, (c, o, t, r) => { thump(c, o, t, 130, 0.14, 1); hiss(c, o, t, { kind: 'pink', lp: 1500, a: 0.001, d: 0.12, g: 0.8, r }); const f = 900 + r() * 300; tone(c, o, t + 0.04, { f, f2: f * 2.3, a: 0.05, h: 0.5, d: 0.6, g: 0.22 }); hiss(c, o, t + 0.04, { bp: 2100, bp2: 4300, q: 1.2, a: 0.08, h: 0.4, d: 0.7, g: 0.35, r }) }, { ref: 12, max: 260, hf: 90, cap: 3, gap: 60 }),
  // a report over the bay, the echo of it, and a crackle that rains down
  firework: once(3, 3, 0.8, (c, o, t, r) => { const hot = shaper(c, 2.6, gain(c, 0.8, o)); tone(c, hot, t, { f: 105, f2: 36, ft: 0.25, a: 0.001, d: 0.6, g: 1 }); hiss(c, hot, t, { lp: 3600, lp2: 300, ft: 0.4, a: 0.001, d: 0.5, g: 1.2, r }); hiss(c, o, t + 0.2, { kind: 'brown', lp: 380, a: 0.08, d: 1.6, g: 0.7, r }); const n = 30 + Math.floor(r() * 60); for (let i = 0; i < n; i++) { const u = r(); hiss(c, o, t + 0.5 + u * 1.9, { bp: 2600 + r() * 5200, q: 2, a: 0.0005, d: 0.012 + r() * 0.02, g: 0.4 * (1 - u) * r(), r }) } }, { ref: 34, max: 620, hf: 190, prio: 3, cap: 5, gap: 40, send: 0.3, duck: 0.2 }),
  // people along the route: voices, hands, cowbells and a rattle
  marathonCheer: { dur: 7, fold: 0.6, loop: 1, stereo: 1, rate: LOW, level: 0.36, ref: 9, max: 120, hf: 50, lazy: 1, draw(c, o, t, r, len) { crowd(c, o, r, 9, (out, who) => { for (let at = t + r() * 1.5; at < t + len - 1;) at = speak(c, out, at, r, who, r() < 0.35 ? 'shout' : 'cheer') + 0.3 + r() * 1.3 }); claps(c, o, t, len, 7, r, () => 0.55); const P = pans(c, o, [-0.6, 0.5]); for (const [i, f] of [560, 812].entries()) for (let at = r() * 0.3; at < len; at += 0.21 + r() * 0.12) { metal(c, P[i], t + at, [f, f * 1.51], 0.09, 0.09, r) } } },
  // drums, bells and whistles from the carnival stage: eight bars, a samba of our own
  carnivalBand: { dur: 15.36, fold: 0.3, beat: 1, loop: 1, rate: LOW, level: 0.4, ref: 13, max: 190, hf: 70, lazy: 1, draw(c, o, t, r, len) {
    const s = 0.12, L = filter(c, 'lowpass', 5200, 0.5, o), tune = [[0, 72, 3], [3, 76, 3], [6, 79, 2], [8, 77, 3], [11, 76, 3], [14, 74, 2], [16, 74, 3], [19, 77, 3], [22, 81, 2], [24, 79, 6]]
    for (let i = 0; i * s < len; i++) { const x = t + i * s, b = i % 16; if (b % 8 === 4) thump(c, L, x, 78, 0.34, 1); if (b % 8 === 0) thump(c, L, x, 108, 0.2, 0.6); hiss(c, L, x, { hp: 5200, a: 0.001, d: 0.03, g: b % 4 === 0 || b % 4 === 3 ? 0.24 : 0.12, r }); if ('x.x.xx.x.x.xx.x.'[b] === 'x') { const hi = b % 3 === 0; for (const f of hi ? [1180, 1790] : [790, 1195]) tone(c, L, x, { type: 'square', f, a: 0.001, d: 0.07, g: 0.08, lp: 3600 }) } if ('..x..x.x..x..xx.'[b] === 'x') tone(c, L, x, { f: 420, f2: 300, a: 0.001, d: 0.06, g: 0.3 }) }
    for (let k = 0; k < 4; k++) for (const [i, n, l] of tune) { const up = k === 3 ? 5 : k & 1 ? 2 : 0; brass(c, L, t + (k * 32 + i) * s, [n + up - 12, n + up - 8], { h: l * s * 0.5, d: 0.12, g: 0.09, lp: 2600 }) }
    for (const at of [0, 7.68]) for (let i = 0; i < 3; i++) tone(c, L, t + at + i * 0.24, { f: 2350, a: 0.005, h: 0.1, d: 0.04, g: 0.13 })
  } },
  // the festival stage heard over the crowd: slow drums, a round bass and a tune on glass keys
  festivalBand: { dur: 17.45, fold: 0.3, beat: 1, loop: 1, rate: LOW, level: 0.4, ref: 13, max: 190, hf: 60, lazy: 1, draw(c, o, t, r, len) {
    const q = 60 / 110, L = filter(c, 'lowpass', 4600, 0.5, o), ch = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]], tune = [76, 0, 74, 76, 79, 0, 76, 0, 72, 0, 74, 72, 69, 0, 0, 0, 72, 0, 71, 72, 76, 0, 79, 0, 74, 0, 72, 71, 71, 0, 0, 0]
    for (let b = 0; b * q < len; b++) { const x = t + b * q, k = ch[Math.floor(b / 4) % 4]; kick(c, L, x, 0.7); if (b % 2) hiss(c, L, x, { bp: 1900, q: 0.5, a: 0.001, d: 0.16, g: 0.5, r }); for (const e of [0, 0.5]) { tone(c, L, x + e * q, { type: 'sawtooth', f: mtof(k[0] - 24), a: 0.004, d: 0.2, g: 0.3, lp: 700 }); hiss(c, L, x + (e + 0.25) * q, { hp: 6200, a: 0.001, d: 0.03, g: 0.13, r }) } if (b % 4 === 0) for (const n of k) tone(c, L, x, { type: 'sawtooth', f: mtof(n), a: 0.1, h: q * 2.6, d: q, g: 0.05, lp: 1700 }) }
    for (let i = 0; i < 64; i++) { const n = tune[i % 32]; if (n) fm(c, L, t + i * q / 2, { f: mtof(n), ratio: 3, index: 1.2, a: 0.002, d: 0.45, g: 0.16 }) }
  } },
  // the winter market: hand bells and a small organ
  holidayBells: { dur: 16, fold: 0.6, beat: 1, loop: 1, rate: LOW, level: 0.2, ref: 8, max: 75, hf: 40, lazy: 1, draw(c, o, t, r, len) {
    const s = 0.25, tune = [79, 0, 76, 79, 83, 0, 81, 0, 79, 0, 76, 74, 76, 0, 0, 0, 77, 0, 74, 77, 81, 0, 79, 0, 76, 0, 74, 71, 72, 0, 0, 0], low = [60, 64, 57, 55, 53, 62, 60, 60]
    for (let i = 0; i * s < len - 0.1; i++) { const n = tune[i % 32]; if (n) { fm(c, o, t + i * s, { f: mtof(n + 12), ratio: 2.76, index: 0.8, a: 0.001, d: 1.1, g: 0.3 }); fm(c, o, t + i * s, { f: mtof(n), ratio: 1, index: 0.4, a: 0.002, d: 0.7, g: 0.16 }) } if (i % 4 === 0) flute(c, o, t + i * s, low[Math.floor(i / 4) % 8], 0.9, 0.14); if (i % 2 === 0) for (const f of [5200, 6900]) tone(c, o, t + i * s, { f: f + r() * 200, a: 0.001, d: 0.07, g: 0.05 }) }
  } },

  // ---- weather
  chainsaw: machine(1.6, 0.36, (c, o, t, r, len) => { const hot = shaper(c, 3, gain(c, 0.6, filter(c, 'peaking', 1500, 1, o))); hum(c, hot, t, len, [[95, 0.5, 'sawtooth'], [190, 0.3, 'square'], [285, 0.14, 'sawtooth']]); for (let i = 0; i < len * 38; i++) hiss(c, hot, t + i / 38, { bp: 2700, q: 0.8, a: 0.002, d: 0.016, g: 0.5 + r() * 0.3, r }) }, { max: 170, hf: 70, ref: 9 }),
  steam: machine(2.4, 0.2, (c, o, t, r, len) => { hiss(c, o, t, { bp: 5200, q: 0.5, a: 0.01, h: len, d: 0.1, g: 0.8, r }); hiss(c, o, t, { bp: 2600, q: 1.2, a: 0.01, h: len, d: 0.1, g: 0.35, r }); for (let i = 0; i < 14; i++) tone(c, o, t + r() * len, { f: 200 + r() * 260, f2: 480, a: 0.004, d: 0.05, g: 0.12 }) }, { max: 45, ref: 5 }),
  // a transformer gives up: a bang, arcs that stutter at mains pitch, sparks on the pavement
  spark: once(1.9, 2, 0.6, (c, o, t, r) => {
    const hot = shaper(c, 4, gain(c, 0.5, o))
    thump(c, o, t, 110, 0.22, 0.9); hiss(c, o, t, { bp: 1800, q: 0.5, a: 0.001, d: 0.16, g: 0.9, r })
    for (let i = 0, at = 0.09; i < 6; i++) { const d = 0.04 + r() * 0.13; hum(c, hot, t + at, d, [[100, 0.6, 'sawtooth'], [300, 0.3, 'square']]); hiss(c, hot, t + at, { bp: 3400 + r() * 1500, q: 0.7, a: 0.001, h: d, d: 0.02, g: 0.4, r }); at += d + 0.03 + r() * 0.12 }
    for (let i = 0; i < 22; i++) click(c, o, t + 0.35 + r() * 1.3, 3800 + r() * 4500, 0.05 + r() * 0.12, r, 0.008)
  }, { ref: 14, max: 220, prio: 3, cap: 1, send: 0.2, rate: 32000, late: 0.8 }),
  // a trunk comes down across the road: it cracks, lands, and the leaves follow
  crashHeavy: once(2.4, 2, 0.8, (c, o, t, r) => {
    for (const at of [0, 0.07, 0.16, 0.24]) { click(c, o, t + at, 900 + r() * 700, 0.5, r, 0.03); hiss(c, o, t + at, { bp: 1300, q: 0.9, a: 0.001, d: 0.06, g: 0.5, r }) }
    thump(c, o, t + 0.42, 74, 0.5, 1); hiss(c, o, t + 0.42, { bp: 320, bp2: 120, q: 0.7, a: 0.002, d: 0.4, g: 1, r }); thump(c, o, t + 0.72, 92, 0.2, 0.4)
    hiss(c, o, t + 0.44, { bp: 4200, bp2: 2200, q: 0.5, a: 0.05, h: 0.25, d: 1.1, g: 0.4, r })
  }, { ref: 13, max: 200, prio: 3, cap: 1, send: 0.2, duck: 0.3, late: 0.8 }),
  // the storm warning on the roofs: up slowly, held, down slowly
  stormSiren: { dur: 14, fold: 0.6, loop: 1, rate: 16000, level: 0.4, ref: 60, max: 900, hf: 420, prio: 4, lazy: 1, draw(c, o, t, r, len) { for (const [k, g] of [[1, 0.5], [1.19, 0.4]]) { glide(c, o, t, [[0, 180 * k], [4, 430 * k], [8.5, 440 * k], [len, 180 * k]], { g, lp: 1900, a: 0.3 }); glide(c, o, t + 0.02, [[0, 361 * k], [4, 858 * k], [8.5, 876 * k], [len - 0.04, 361 * k]], { g: g * 0.3, type: 'triangle', lp: 2600, a: 0.3 }) } } },
  // a car that runs into standing water: the blow, the sheet that goes up, and what falls back
  deepWater: once(2, 2, 0.6, (c, o, t, r) => { thump(c, o, t, 88, 0.3, 1); hiss(c, o, t, { bp: 420, bp2: 1500, ft: 0.35, q: 0.5, a: 0.03, h: 0.25, d: 0.8, g: 1.1, r }); hiss(c, o, t + 0.1, { hp: 2400, a: 0.2, d: 1, g: 0.35, r }); for (let i = 0; i < 26; i++) hiss(c, o, t + 0.45 + r() * 1.2, { bp: 900 + r() * 2600, q: 2, a: 0.002, d: 0.03, g: 0.3 * r(), r }) }, { max: 120, gap: 300, late: 0.4 }),
  wading: machine(3, 0.3, (c, o, t, r, len) => { hiss(c, o, t, { bp: 650, q: 0.5, a: 0.01, h: len, d: 0.1, g: 0.9, r }); hiss(c, o, t, { bp: 2700, q: 0.5, a: 0.01, h: len, d: 0.1, g: 0.25, r }); for (let i = 0; i < 40; i++) { const f = 260 + r() * 520; tone(c, o, t + r() * len, { f, f2: f * 1.6, ft: 0.04, a: 0.004, d: 0.05, g: 0.2 * r() }) } }, { max: 60 }),

  // ---- the mall and the fire station
  bayDoor: once(2.7, 1, 0.34, (c, o, t, r) => { glide(c, o, t, [[0, 60], [0.15, 118], [2, 122], [2.25, 70]], { g: 0.22, lp: 900 }); hiss(c, o, t, { kind: 'pink', bp: 520, q: 0.6, a: 0.05, h: 1.8, d: 0.3, g: 0.4, r }); for (let i = 0; i < 26; i++) { const at = t + 0.08 + i * 0.08; click(c, o, at, 1500 + r() * 900, 0.35, r, 0.014); metal(c, o, at, [620, 1380], 0.05, 0.08, r) } for (const at of [0.02, 2.2]) { thump(c, o, t + at, 100, 0.2, 0.9); metal(c, o, t + at, [260, 540, 1210], 0.25, 0.2, r) } }, { gap: 700, cap: 2, late: 0.8 }),
  escalator: machine(4, 0.09, (c, o, t, r, len) => { hum(c, o, t, len, [[75, 0.4, 'triangle'], [150, 0.26], [225, 0.1, 'triangle'], [452, 0.05]]); air(c, o, t, len, 300, 0.7, r); for (let i = 0; i < len * 2.5; i++) { click(c, o, t + i * 0.4, 900, 0.22, r, 0.02); thump(c, o, t + i * 0.4 + 0.02, 120, 0.05, 0.12) } }, { ref: 4, max: 26 }),
  fountain: machine(3, 0.14, (c, o, t, r, len) => { hiss(c, o, t, { bp: 2600, q: 0.4, a: 0.01, h: len, d: 0.1, g: 0.35, r }); hiss(c, o, t, { bp: 780, q: 0.6, a: 0.01, h: len, d: 0.1, g: 0.3, r }); for (let i = 0; i < 90; i++) { const f = 480 + r() * 1300; tone(c, o, t + r() * len, { f, f2: f * 1.5, ft: 0.03, a: 0.003, d: 0.035, g: 0.2 * r() }) } }, { ref: 4, max: 34, hf: 24 }),
  // a hundred people a long way off, under a glass roof
  'bed:mall': { ...bed(8, 0.13, (c, o, t, r, len) => { const far = filter(c, 'lowpass', 1500, 0.5, o); air(c, o, t, len, 340, 0.7, r); hiss(c, o, t, { kind: 'pink', bp: 700, q: 0.4, a: 0.01, h: len, d: 0.1, g: 0.3, r }); crowd(c, far, r, 12, (out, who) => { for (let at = t + r(); at < t + len - 0.4;) at = speak(c, out, at, r, who, r() < 0.12 ? 'laugh' : 'chat') + 0.2 + r() }); for (let i = 0; i < 7; i++) click(c, far, t + r() * len, 2200, 0.25, r) }), fold: 0.6 },
  'bed:station': bed(5, 0.1, (c, o, t, r, len) => { air(c, o, t, len, 260, 1.2, r); hum(c, o, t, len, [[50, 0.24], [100, 0.18, 'triangle'], [200, 0.07]]); hiss(c, o, t, { bp: 2400, q: 0.8, a: 0.01, h: len, d: 0.1, g: 0.03, r }) }),
  // a hammer on a big round bell
  fireBell: { dur: 1.6, fold: 0.1, beat: 1, loop: 1, rate: LOW, level: 0.3, ref: 9, max: 130, hf: 60, prio: 3, lazy: 1, draw(c, o, t, r, len) { for (let i = 0; i < Math.ceil(len * 12.5); i++) { const x = t + i * 0.08, g = i % 2 ? 0.34 : 0.42; fm(c, o, x, { f: 1190, ratio: 1.53, index: 1.1, a: 0.0008, d: 0.4, g }); tone(c, o, x, { f: 3120, a: 0.0006, d: 0.12, g: g * 0.3 }); click(c, o, x, 4200, 0.12, r, 0.008) } } },
  // hands and boots down a steel pole, and a landing on the mat
  poleSlide: once(1.5, 2, 0.34, (c, o, t, r) => { hiss(c, o, t, { bp: 1100, bp2: 2900, q: 1.1, a: 0.12, h: 0.55, d: 0.3, g: 0.8, r }); glide(c, o, t + 0.03, [[0, 420], [0.8, 900]], { type: 'triangle', g: 0.05, lp: 3000 }); metal(c, o, t, [330, 910], 0.35, 0.12, r); thump(c, o, t + 1.02, 105, 0.24, 1); hiss(c, o, t + 1.02, { kind: 'pink', lp: 900, a: 0.002, d: 0.16, g: 0.8, r }) }, { ref: 5, max: 40 }),
  // the motor siren of an engine getting up to speed as it leaves
  sirenStart: once(2.6, 1, 0.34, (c, o, t, r) => { for (const [k, g] of [[1, 0.5], [2, 0.26], [3, 0.12]]) glide(c, o, t, [[0, 90 * k], [0.5, 210 * k], [1.7, 560 * k], [2.4, 520 * k]], { g, lp: 3000, a: 0.12 }); hiss(c, o, t, { bp: 700, bp2: 1700, q: 0.8, a: 0.3, h: 1.3, d: 0.7, g: 0.16, r }) }, { ref: 10, max: 200, hf: 70, prio: 3, gap: 2000, cap: 1, late: 0.9 }),
  doorbell: once(1.9, 1, 0.2, (c, o, t) => { for (const [at, n] of [[0, 76], [0.42, 72]]) { fm(c, o, t + at, { f: mtof(n), ratio: 2, index: 0.7, a: 0.002, d: 1.2, g: 0.5 }); tone(c, o, t + at, { f: mtof(n) * 3.01, a: 0.001, d: 0.3, g: 0.1 }) } }, { ref: 5, max: 40, gap: 500 }),
  // wet shoes on tiles, and legs through knee-high water
  'step:slick': floor(0.2, (c, o, t, r) => { hiss(c, o, t, { bp: 1900, bp2: 3600, ft: 0.05, q: 0.8, a: 0.004, d: 0.07, g: 0.9, r }); if (r() < 0.6) { const f = 1500 + r() * 900; tone(c, o, t + 0.05, { type: 'triangle', f, f2: f * 1.35, ft: 0.06, a: 0.008, d: 0.06, g: 0.3 }) } thump(c, o, t, 170, 0.05, 0.4) }),
  'step:wade': { ...floor(0.36, (c, o, t, r) => { hiss(c, o, t, { bp: 380, bp2: 1200, ft: 0.3, q: 0.6, a: 0.08, d: 0.42, g: 1, r }); hiss(c, o, t + 0.12, { hp: 2100, a: 0.1, d: 0.35, g: 0.14, r }); for (let i = 0; i < 10; i++) { const f = 280 + r() * 520; tone(c, o, t + 0.1 + r() * 0.45, { f, f2: f * 1.6, ft: 0.04, a: 0.004, d: 0.05, g: 0.2 * r() }) } }), dur: 0.8, n: 4, gap: 180, lazy: 1 },

  // ---- street trade
  // the van's own tune: sixteen notes on a music box through a tin horn
  iceCreamVan: once(6.4, 1, 0.26, (c, o, t) => { const horn = filter(c, 'highpass', 520, 0.8, filter(c, 'lowpass', 3800, 0.9, o)), s = 0.19, l = [[0, 72], [2, 76], [3, 79], [4, 84], [6, 81], [8, 79], [10, 76], [11, 77], [12, 79], [15, 74], [16, 77], [18, 81], [19, 79], [20, 77], [22, 74], [24, 76], [26, 71], [28, 72]]; for (const [i, n] of l) { const x = t + 0.03 + i * s; fm(c, horn, x, { f: mtof(n), ratio: 4, index: 0.8, a: 0.0015, d: 0.6, g: 0.42 }); tone(c, horn, x, { type: 'triangle', f: mtof(n), a: 0.002, d: 0.4, g: 0.18 }) } for (let i = 0; i < 28; i += 4) for (const n of [[48, 55], [53, 57], [48, 55], [50, 59], [50, 57], [55, 59], [48, 52]][i / 4]) tone(c, horn, t + 0.03 + i * s, { type: 'triangle', f: mtof(n + 12), a: 0.002, d: 0.5, g: 0.14 }) }, { ref: 11, max: 130, hf: 60, gap: 3000, cap: 1, late: 1 }),
  // a few people in a queue or around a table
  queueTalk: { dur: 8, fold: 0.5, loop: 1, rate: LOW, level: 0.14, ref: 4, max: 34, hf: 26, prio: 0, lazy: 1, draw(c, o, t, r, len) { for (let p = 0; p < 4; p++) { const out = filter(c, 'lowpass', 2300, 0.5, gain(c, 0.6 + r() * 0.3, o)), who = speaker(Math.floor(r() * 24)); for (let at = t + p * 1.3 + r(); at < t + len - 1;) at = speak(c, out, at, r, who, r() < 0.15 ? 'laugh' : 'chat') + 1 + r() * 2.6 } } },

  // ---- the story
  // the name of a chapter comes up: a low fall, a held chord that opens, five notes to remember
  storyTitle: sting(6, 0.62, (c, o, t, r) => {
    const v = room(c, o, 2.4), gv = gated(c, o), b = gain(c, 1, o), P = pans(c, b, [-0.55, 0.55]); b.connect(v)
    tone(c, o, t, { f: 82, f2: 31, ft: 1.2, a: 0.004, d: 2.4, g: 0.75 }); tom(c, o, gv, t, 88, 0.7); hiss(c, b, t, { hp: 3800, a: 0.003, d: 2.2, g: 0.13, r })
    ;[45, 52, 57, 60, 64, 71].forEach((n, i) => { for (const d of [-9, 9]) tone(c, P[d > 0 ? 1 : 0], t + 0.1, { type: 'sawtooth', f: mtof(n), det: d + i, a: 0.9, h: 1.5, d: 2.8, g: 0.05, lp: 500, lp2: 2600, lpt: 2.2 }) })
    ;[[1.1, 76], [1.55, 79], [1.85, 83], [2.6, 81], [3.05, 76]].forEach(([at, n]) => { fm(c, b, t + at, { f: mtof(n), ratio: 3, index: 1.2, a: 0.003, d: 1.9, g: 0.26 }); tone(c, b, t + at, { type: 'triangle', f: mtof(n - 12), a: 0.01, d: 1.2, g: 0.12 }) })
  }, { hold: 4 }),
  retrySting: sting(2, 0.42, (c, o, t, r) => { const b = wet(c, o, 1.4); hiss(c, b, t, { bp: 3000, bp2: 500, ft: 0.4, q: 0.8, a: 0.3, d: 0.12, g: 0.4, r }); thump(c, o, t + 0.42, 92, 0.5, 0.9); bells(c, b, t + 0.44, [64, 69, 76], 0.11, 0.24, 0.9); tone(c, o, t + 0.42, { type: 'sawtooth', f: mtof(45), a: 0.005, h: 0.1, d: 0.8, g: 0.28, lp: 800, lp2: 180 }) }),
  // mirror up, shutter, film wound on
  cameraClick: { dur: 0.7, n: 2, level: 0.34, ref: 4, max: 35, gap: 120, cap: 2, prio: 2, lazy: 1, late: 0.6, draw(c, o, t, r) { click(c, o, t, 2400, 0.9, r, 0.018); thump(c, o, t, 210, 0.04, 0.5); hiss(c, o, t + 0.02, { bp: 4200, q: 1.2, a: 0.003, d: 0.03, g: 0.5, r }); click(c, o, t + 0.075, 3300, 0.8, r, 0.02); for (let i = 0; i < 13; i++) click(c, o, t + 0.22 + i * 0.026, 1900 + i * 40, 0.28, r, 0.01); hiss(c, o, t + 0.2, { bp: 1700, bp2: 2600, q: 1.5, a: 0.05, h: 0.2, d: 0.08, g: 0.16, r }) } },
  // a lid that sticks, coins and paper, and a small reward
  tinBox: { dur: 2.4, n: 1, level: 0.5, ui: 1, prio: 4, cap: 1, gap: 300, stereo: 1, lazy: 1, duck: 0.4, hold: 1, draw(c, o, t, r) { hiss(c, o, t, { bp: 2300, bp2: 3400, q: 2, a: 0.03, d: 0.12, g: 0.4, r }); metal(c, o, t + 0.13, [720, 1490, 2380, 3510], 0.34, 0.24, r); thump(c, o, t + 0.13, 190, 0.08, 0.5); for (let i = 0; i < 9; i++) metal(c, o, t + 0.3 + r() * 0.45, [3000 + r() * 2400, 5200], 0.08, 0.16, r); hiss(c, o, t + 0.55, { bp: 5200, q: 0.7, a: 0.04, d: 0.15, g: 0.25, r }); const b = wet(c, o, 1.4); bells(c, b, t + 0.8, [72, 76, 81, 84], 0.09, 0.22, 0.9) } },
}
// stings are made when they are first needed
for (const n of ['storyTitle', 'retrySting']) Object.assign(WAVE5[n], { lazy: 1, late: 1 })
