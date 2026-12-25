// One-shots and beds for fights, damaged vehicles and the emergency services. Same recipe format as oneshots.js.
import { gain, filter, shaper, tone, hiss, fm } from './dsp.js'
import { metal, click } from './parts.js'
import { speak, speaker } from './voices.js'

const thump = (c, o, t, f, d, g) => tone(c, o, t, { f, f2: f * 0.4, ft: d * 0.6, a: 0.0015, d, g })
const dirt = (c, o, t, lp, d, g, r) => hiss(c, o, t, { kind: 'pink', lp, lp2: lp * 0.3, a: 0.001, d, g, r })
const scatter = (n, span, r, fn) => { for (let i = 0; i < n; i++) fn(r() * r() * span, r()) }

export const ACTION = {
  // ---- what the surroundings do to a shot
  'tail:open': { dur: 1.7, n: 4, rate: 24000, level: 0.3, ref: 14, max: 320, hf: 90, prio: 1, gap: 90, cap: 4, dry: 1, draw(c, o, t, r) {
    hiss(c, o, t + 0.03, { kind: 'pink', lp: 2400, lp2: 260, a: 0.03, d: 1.4, g: 0.8, r })
    for (const at of [0.09, 0.17, 0.29, 0.46]) hiss(c, o, t + at * (0.8 + r() * 0.5), { kind: 'pink', bp: 1500 - at * 1900, q: 0.6, a: 0.006, d: 0.24, g: 0.8 - at, r })
  } },
  'tail:far': { dur: 3, n: 3, rate: 24000, level: 0.42, ref: 70, max: 620, hf: 260, prio: 1, gap: 140, cap: 3, dry: 1, draw(c, o, t, r) {
    tone(c, o, t, { f: 92, f2: 44, a: 0.012, d: 0.5, g: 0.6 })
    let at = 0
    for (let i = 0; i < 6; i++) { hiss(c, o, t + at, { kind: 'pink', lp: 900 - i * 110, lp2: 160, a: 0.025, d: 0.55 + r() * 0.6, g: 1 - i * 0.14, r }); at += 0.13 + r() * 0.28 }
  } },
  'tail:room': { dur: 0.75, n: 4, rate: 32000, level: 0.42, ref: 9, max: 60, hf: 40, prio: 2, gap: 60, cap: 4, dry: 1, draw(c, o, t, r) {
    for (let i = 0; i < 9; i++) hiss(c, o, t + 0.006 + i * (0.011 + r() * 0.008), { bp: 700 + r() * 1900, q: 0.8, a: 0.0008, d: 0.05, g: 1 - i * 0.09, r })
    hiss(c, o, t + 0.02, { kind: 'pink', bp: 620, bp2: 380, q: 0.6, a: 0.01, d: 0.55, g: 0.9, r })
  } },
  // ---- bullets arriving
  'impact:stone': { dur: 0.5, n: 6, level: 0.34, ref: 6, max: 80, gap: 28, cap: 5, draw(c, o, t, r) {
    hiss(c, o, t, { bp: 2600 + r() * 1400, bp2: 900, q: 0.7, a: 0.0004, d: 0.05, g: 1.4, r }); thump(c, o, t, 260, 0.05, 0.6)
    scatter(8, 0.32, r, (at, x) => hiss(c, o, t + 0.03 + at, { bp: 2200 + x * 3200, q: 3, a: 0.0005, d: 0.02, g: 0.4 * x, r }))
  } },
  'impact:dirt': { dur: 0.45, n: 5, level: 0.3, ref: 5, max: 60, gap: 28, cap: 4, draw(c, o, t, r) { dirt(c, o, t, 1300 + r() * 500, 0.1, 1.5, r); thump(c, o, t, 150, 0.08, 0.7); hiss(c, o, t + 0.04, { bp: 2100, q: 0.6, a: 0.02, d: 0.2, g: 0.35, r }) } },
  'impact:metal': { dur: 0.55, n: 6, level: 0.36, ref: 7, max: 90, gap: 28, cap: 5, send: 0.08, draw(c, o, t, r) { click(c, o, t, 3300, 0.9, r, 0.012); const f = 620 + r() * 420; metal(c, o, t, [f, f * 1.83, f * 2.71, f * 4.1], 0.16, 0.4, r); thump(c, o, t, 210, 0.07, 0.6) } },
  'impact:flesh': { dur: 0.3, n: 5, level: 0.34, ref: 5, max: 50, gap: 40, cap: 4, draw(c, o, t, r) { thump(c, o, t, 170, 0.08, 0.9); hiss(c, o, t, { bp: 1100, bp2: 420, q: 0.8, a: 0.001, d: 0.07, g: 1.5, r }); hiss(c, o, t + 0.02, { bp: 2400, q: 1.2, a: 0.006, d: 0.05, g: 0.3, r }) } },
  'impact:wood': { dur: 0.4, n: 5, level: 0.34, ref: 6, max: 70, gap: 28, cap: 4, draw(c, o, t, r) { const f = 330 + r() * 160; for (const k of [1, 2.3, 3.9]) tone(c, o, t, { type: 'triangle', f: f * k, a: 0.0006, d: 0.06, g: 0.6 / k }); scatter(6, 0.2, r, (at, x) => hiss(c, o, t + at, { bp: 1500 + x * 2500, q: 2, a: 0.0005, d: 0.018, g: 0.7 * x, r })) } },
  'impact:water': { dur: 0.6, n: 4, level: 0.3, ref: 6, max: 70, gap: 40, cap: 4, draw(c, o, t, r) { hiss(c, o, t, { bp: 1700, bp2: 700, q: 0.6, a: 0.002, d: 0.22, g: 1.2, r }); for (let i = 0; i < 6; i++) { const f = 420 + r() * 900; tone(c, o, t + 0.05 + r() * 0.3, { f, f2: f * 1.8, ft: 0.04, a: 0.003, d: 0.05, g: 0.3 }) } } },
  'shell:soft': { dur: 0.2, n: 3, level: 0.06, ref: 3, max: 14, gap: 20, cap: 3, prio: 0, draw(c, o, t, r) { dirt(c, o, t, 1500, 0.03, 1, r); metal(c, o, t, [2900 + r() * 400], 0.03, 0.2, r) } },
  // a round that passes the head: the crack first, then the air closing behind it
  whizz: { dur: 0.45, n: 6, level: 0.4, ref: 3, max: 30, gap: 60, cap: 3, prio: 2, draw(c, o, t, r) {
    hiss(c, o, t, { hp: 3800, a: 0.0003, d: 0.012, g: 1.2, r }); const f = 4600 + r() * 1800
    hiss(c, o, t + 0.004, { bp: f, bp2: f * 0.24, ft: 0.16, q: 5, a: 0.012, d: 0.22, g: 2.2, r }); tone(c, o, t + 0.004, { f: 2100 + r() * 900, f2: 620, ft: 0.17, a: 0.01, d: 0.16, g: 0.07 })
  } },
  earRing: { dur: 2.8, n: 1, rate: 24000, level: 0.05, dry: 1, cap: 1, gap: 1500, prio: 2, draw(c, o, t) { for (const [f, g] of [[4150, 0.6], [5230, 0.5]]) tone(c, o, t, { f, a: 0.03, h: 0.4, d: 2.2, g }) } },
  // ---- blows
  knife: { dur: 0.36, n: 4, level: 0.4, ref: 5, max: 40, gap: 60, draw(c, o, t, r) { hiss(c, o, t, { bp: 5200, bp2: 2600, q: 1.1, a: 0.012, d: 0.06, g: 0.9, r }); hiss(c, o, t + 0.045, { bp: 1150, bp2: 420, q: 0.9, a: 0.004, d: 0.09, g: 1.5, r }); thump(c, o, t + 0.045, 130, 0.09, 0.6) } },
  bat: { dur: 0.4, n: 4, level: 0.55, ref: 6, max: 60, gap: 60, send: 0.08, draw(c, o, t, r) { const f = 480 + r() * 90; for (const [k, g] of [[1, 0.8], [2.18, 0.5], [3.6, 0.3]]) tone(c, o, t, { type: 'triangle', f: f * k, a: 0.0005, d: 0.055, g }); thump(c, o, t, 170, 0.15, 1); hiss(c, o, t, { bp: 1400, bp2: 600, q: 0.7, a: 0.0006, d: 0.05, g: 1.3, r }) } },
  takedown: { dur: 0.9, n: 2, level: 0.34, ref: 4, max: 25, gap: 300, draw(c, o, t, r) { hiss(c, o, t, { kind: 'pink', bp: 1500, q: 0.6, a: 0.04, d: 0.12, g: 0.8, r }); const h = t + 0.16; for (let i = 0; i < 4; i++) click(c, o, h + i * 0.011, 1300 + r() * 900, 0.7, r, 0.012); thump(c, o, h, 120, 0.12, 0.8); hiss(c, o, h + 0.08, { kind: 'pink', bp: 950, bp2: 520, q: 1.2, a: 0.03, d: 0.35, g: 0.5, r }) } },
  grenadeBounce: { dur: 0.45, n: 4, level: 0.32, ref: 5, max: 50, gap: 70, cap: 3, draw(c, o, t, r) { const f = 760 + r() * 180; metal(c, o, t, [f, f * 1.94, f * 3.3], 0.09, 0.5, r); thump(c, o, t, 240, 0.05, 0.9); click(c, o, t, 2100, 0.6, r, 0.014); click(c, o, t + 0.05 + r() * 0.02, 1800, 0.15, r, 0.014) } },
  molotov: { dur: 1.6, n: 3, level: 0.85, ref: 9, max: 140, prio: 3, gap: 100, cap: 3, send: 0.14, duck: 0.35, draw(c, o, t, r) {
    click(c, o, t, 3600, 0.8, r, 0.02); scatter(26, 0.5, r, (at, x) => tone(c, o, t + at, { f: 2800 + x * 5200, a: 0.0004, d: 0.03 + x * 0.08, g: 0.16 * (0.4 + x) }))
    const h = t + 0.05
    hiss(c, o, h, { kind: 'pink', bp: 240, bp2: 1150, ft: 0.28, q: 0.6, a: 0.07, d: 0.75, g: 2.2, r }); tone(c, o, h, { f: 74, f2: 40, a: 0.05, d: 0.5, g: 0.8 }); hiss(c, o, h + 0.2, { kind: 'brown', lp: 700, a: 0.15, d: 1, g: 0.9, r })
  } },
  // ---- damaged and borrowed vehicles
  misfire: { dur: 0.45, n: 5, level: 0.34, ref: 6, max: 70, gap: 120, cap: 2, draw(c, o, t, r) { const n = 1 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const at = t + i * (0.07 + r() * 0.05); hiss(c, o, at, { bp: 360 + r() * 240, q: 0.7, a: 0.001, d: 0.08, g: 1.3, r }); thump(c, o, at, 120, 0.09, 1) } hiss(c, o, t + 0.1, { kind: 'pink', bp: 900, q: 0.7, a: 0.03, d: 0.15, g: 0.4, r }) } },
  tyreFlap: { dur: 1, fold: 0.1, beat: 1, loop: 1, rate: 24000, level: 0.42, ref: 5, max: 60, draw(c, o, t, r, len) { for (let i = 0; i < Math.ceil(len * 5); i++) { const at = t + i * 0.2; thump(c, o, at, 96, 0.09, 1); hiss(c, o, at, { kind: 'pink', bp: 620, bp2: 300, q: 0.7, a: 0.004, d: 0.07, g: 1.3, r }); hiss(c, o, at + 0.075, { bp: 1500, q: 1, a: 0.003, d: 0.03, g: 0.3, r }) } } },
  engineKnock: { dur: 1.2, fold: 0.1, beat: 1, loop: 1, rate: 24000, level: 0.2, ref: 5, max: 45, draw(c, o, t, r, len) { for (let i = 0; i < Math.ceil(len * 10); i++) { const at = t + i * 0.1, k = i % 3 === 0 ? 1 : 0.4; metal(c, o, at, [860, 1410, 2330], 0.035, 0.6 * k, r); thump(c, o, at, 150, 0.04, 0.5 * k) } } },
  sputter: { dur: 1.9, n: 1, level: 0.32, ref: 6, max: 50, gap: 800, lazy: 1, draw(c, o, t, r) { let at = t; for (let i = 0; i < 9; i++) { const k = 1 - i / 11; tone(c, o, at, { type: 'sawtooth', f: 92 * k + 28, f2: 40, a: 0.008, d: 0.09, g: 0.5 * k, lp: 700 }); hiss(c, o, at, { kind: 'pink', bp: 420, q: 0.9, a: 0.006, d: 0.08, g: k, r }); at += 0.09 + i * 0.022 + r() * 0.04 } } },
  hotwire: { dur: 1.1, n: 2, level: 0.26, ref: 4, max: 20, gap: 500, lazy: 1, draw(c, o, t, r) { click(c, o, t, 900, 0.6, r, 0.05); for (const at of [0.16, 0.34, 0.41, 0.6, 0.66, 0.71]) { hiss(c, o, t + at, { hp: 3200, a: 0.0004, d: 0.02 + r() * 0.03, g: 1.1, r }); tone(c, o, t + at, { type: 'square', f: 100, a: 0.001, d: 0.05, g: 0.3, lp: 2500 }) } } },
  fuelPump: { dur: 3.2, n: 1, rate: 32000, level: 0.26, ref: 4, max: 30, gap: 800, cap: 1, lazy: 1, draw(c, o, t, r) {
    click(c, o, t, 1300, 0.9, r, 0.05); thump(c, o, t, 190, 0.08, 0.7)
    for (const [f, g] of [[98, 0.35], [147, 0.2], [392, 0.05]]) tone(c, o, t + 0.25, { type: 'triangle', f, a: 0.15, h: 2, d: 0.25, g })
    hiss(c, o, t + 0.35, { kind: 'pink', bp: 760, q: 0.8, a: 0.15, h: 1.8, d: 0.3, g: 0.5, r }); for (let i = 0; i < 13; i++) { const f = 210 + r() * 260; tone(c, o, t + 0.45 + i * 0.15 + r() * 0.05, { f, f2: f * 1.7, ft: 0.07, a: 0.006, d: 0.08, g: 0.3 }) }
    click(c, o, t + 2.75, 1500, 1, r, 0.03); metal(c, o, t + 2.75, [720, 1650], 0.1, 0.25, r)
  } },
  carDoorOpen: { dur: 0.4, n: 3, level: 0.26, ref: 4, max: 35, gap: 120, draw(c, o, t, r) { click(c, o, t, 1700, 0.8, r, 0.03); click(c, o, t + 0.045, 2500, 0.5, r, 0.02); thump(c, o, t + 0.045, 150, 0.07, 0.5); tone(c, o, t + 0.1, { type: 'triangle', f: 380 + r() * 120, f2: 520, a: 0.04, d: 0.14, g: 0.07 }); dirt(c, o, t + 0.09, 1000, 0.14, 0.3, r) } },
  lidOpen: { dur: 0.6, n: 2, level: 0.28, ref: 4, max: 35, gap: 150, draw(c, o, t, r) { click(c, o, t, 1200, 0.9, r, 0.04); metal(c, o, t, [540, 1150], 0.08, 0.2, r); for (let i = 0; i < 4; i++) tone(c, o, t + 0.12 + i * 0.05, { type: 'triangle', f: 460 + i * 60 + r() * 40, a: 0.012, d: 0.05, g: 0.12 }); hiss(c, o, t + 0.1, { kind: 'pink', bp: 700, q: 0.7, a: 0.08, d: 0.2, g: 0.4, r }) } },
  lidShut: { dur: 0.55, n: 2, level: 0.42, ref: 6, max: 60, gap: 150, draw(c, o, t, r) { thump(c, o, t, 115, 0.2, 1); dirt(c, o, t, 1500, 0.09, 1.1, r); metal(c, o, t, [300, 520, 910], 0.13, 0.22, r); click(c, o, t + 0.03, 1900, 0.5, r, 0.03) } },
  kickstand: { dur: 0.3, n: 2, level: 0.24, ref: 4, max: 25, gap: 200, draw(c, o, t, r) { click(c, o, t, 1500, 0.8, r, 0.02); metal(c, o, t + 0.05, [780, 1690, 2900], 0.12, 0.4, r); thump(c, o, t + 0.05, 170, 0.06, 0.6) } },
  carAlarm: { dur: 3.2, fold: 0.05, beat: 1, loop: 1, level: 0.16, ref: 9, max: 130, hf: 60, lazy: 1, draw(c, o, t, r, len) {
    const f = filter(c, 'bandpass', 1500, 0.6, o)
    for (let at = 0, k = 0; at < len; at += 0.8, k++) for (let i = 0; i < 4; i++) tone(c, f, t + at + i * 0.2, k % 2 ? { type: 'square', f: i % 2 ? 960 : 1340, a: 0.004, h: 0.17, d: 0.02, g: 0.5 } : { type: 'square', f: 820, f2: 1720, a: 0.004, h: 0.15, d: 0.03, g: 0.5 })
  } },
  // ---- police, ambulance and fire
  cuffs: { dur: 1.1, n: 2, level: 0.4, ref: 5, max: 30, gap: 700, cap: 2, prio: 3, draw(c, o, t, r) { for (const s of [0, 0.5]) { metal(c, o, t + s, [2300, 3900, 5600], 0.05, 0.25, r); for (let i = 0; i < 9; i++) click(c, o, t + s + 0.06 + i * (0.026 - i * 0.0009), 3000 + i * 130, 0.75, r, 0.009); click(c, o, t + s + 0.3, 1900, 1, r, 0.03); metal(c, o, t + s + 0.3, [1750, 3250], 0.09, 0.3, r) } } },
  stretcher: { dur: 2, fold: 0.3, loop: 1, rate: 32000, level: 0.24, ref: 4, max: 35, lazy: 1, draw(c, o, t, r, len) { hiss(c, o, t, { kind: 'pink', bp: 340, q: 0.7, a: 0.01, h: len, d: 0.1, g: 0.6, r }); for (let i = 0; i < 26; i++) metal(c, o, t + r() * len, [1300 + r() * 500, 2900 + r() * 900], 0.03, 0.22, r); for (let i = 0; i < 4; i++) tone(c, o, t + 0.2 + i * 0.52, { f: 2350, f2: 2700, a: 0.03, d: 0.12, g: 0.06 }) } },
  hose: { dur: 3, fold: 0.4, loop: 1, level: 0.34, ref: 7, max: 80, hf: 45, lazy: 1, draw(c, o, t, r, len) { hiss(c, o, t, { bp: 1500, q: 0.35, a: 0.01, h: len, d: 0.1, g: 0.9, r }); hiss(c, o, t, { kind: 'pink', lp: 620, a: 0.01, h: len, d: 0.1, g: 1, r }); for (let i = 0; i < 40; i++) hiss(c, o, t + r() * len, { bp: 900 + r() * 3800, q: 1, a: 0.02, d: 0.09, g: 0.35 * r(), r }) } },
  airHorn: { dur: 1.3, n: 1, level: 0.42, ref: 14, max: 260, hf: 90, gap: 900, cap: 1, send: 0.3, lazy: 1, draw(c, o, t) { const f = filter(c, 'lowpass', 2300, 0.8, shaper(c, 1.6, gain(c, 0.6, o))); for (const [at, h] of [[0, 0.2], [0.34, 0.62]]) for (const p of [233, 277, 349]) tone(c, f, t + at, { type: 'sawtooth', f: p * 0.98, f2: p, ft: 0.05, a: 0.02, h, d: 0.09, g: 0.3 }) } },
  // two tones and a dispatcher who reads out what just came in
  dispatch: { dur: 3.4, n: 4, rate: 24000, level: 0.22, ref: 4, max: 45, gap: 1200, cap: 1, prio: 2, lazy: 1, late: 0.8, draw(c, o, t, r) {
    const band = filter(c, 'highpass', 460, 0.9, filter(c, 'lowpass', 2900, 0.9, o)), hot = shaper(c, 3, gain(c, 0.75, band)), who = { ...speaker(1 + 2 * Math.floor(r() * 12)), breath: 0, rough: 0.1 }
    tone(c, o, t, { f: 853, a: 0.004, h: 0.16, d: 0.02, g: 0.22 }); tone(c, o, t + 0.2, { f: 960, a: 0.004, h: 0.2, d: 0.02, g: 0.22 })
    let end = speak(c, hot, t + 0.5, r, who, 'chat'); if (end < t + 1.9) end = speak(c, hot, end + 0.08, r, who, 'order')
    end = Math.min(end, t + 3.1); hiss(c, band, t + 0.45, { kind: 'pink', a: 0.02, h: end - t - 0.45, d: 0.05, g: 0.06, r }); hiss(c, band, end + 0.05, { a: 0.003, d: 0.12, g: 0.35, r })
  } },
  // the same order as a megaphone, but from above: chopped by the blades and echoing off the street
  heliSpeaker: { dur: 3.6, n: 4, rate: 24000, level: 0.62, ref: 28, max: 320, hf: 120, cap: 1, gap: 700, prio: 3, send: 0.4, duck: 0.3, lazy: 1, late: 0.8, draw(c, o, t, r) {
    const chop = gain(c, 0.78, o), lfo = c.createOscillator(); lfo.frequency.value = 11.5; lfo.connect(gain(c, 0.2, chop.gain)); lfo.start(t); lfo.stop(t + 3.6)
    const horn = filter(c, 'peaking', 1250, 1.6, chop); horn.gain.value = 10
    const band = filter(c, 'highpass', 380, 0.8, filter(c, 'lowpass', 2700, 0.8, horn)), out = gain(c, 1, band), hot = shaper(c, 5, gain(c, 0.55, out))
    for (const [at, g] of [[0.19, 0.42], [0.41, 0.24]]) { const d = c.createDelay(1); d.delayTime.value = at; hot.connect(d); d.connect(gain(c, g * 0.55, band)) }
    click(c, o, t, 1100, 0.3, r, 0.03)
    const who = { ...speaker(4), breath: 0, rough: 0.4, size: 0.97, speed: 0.74 }
    speak(c, hot, t + 0.15, r, who, 'order')
  } },
  alarmBell: { dur: 2, fold: 0.1, beat: 1, loop: 1, level: 0.2, ref: 9, max: 120, hf: 60, lazy: 1, draw(c, o, t, r, len) { for (let i = 0; i < Math.ceil(len * 20); i++) fm(c, o, t + i * 0.05, { f: 1870, ratio: 1.47, index: 1.4, a: 0.0008, d: 0.12, g: 0.4 * (i % 2 ? 0.8 : 1) }) } },
}
