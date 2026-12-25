// Building blocks shared by the one-shot recipes.
import { mtof, gain, filter, convolver, impulse, tone, hiss } from './dsp.js'

export const metal = (c, o, t, fs, d, g, r) => { for (const f of fs) tone(c, o, t, { f: f * (0.98 + r() * 0.04), a: 0.001, d: d * (0.6 + r() * 0.6), g: g * (0.6 + r() * 0.5) }) }
export const click = (c, o, t, f, g, r, d = 0.02) => { hiss(c, o, t, { bp: f, q: 1.6, a: 0.0005, d, g, r }); tone(c, o, t, { f: f * 0.62, type: 'triangle', a: 0.0005, d: d * 1.4, g: g * 0.35 }) }

// throat pulse through three vowel formants
export function voice(c, o, t, r, { f, f2, dur, vowel, breath, a = 0.012 }) {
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
export function brass(c, o, t, notes, { d = 0.5, h = 0.1, a = 0.012, g = 0.2, lp = 3200, from = 500 } = {}) {
  const f = filter(c, 'lowpass', from, 1.1, o)
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(lp, t + 0.06 + a); f.frequency.exponentialRampToValueAtTime(from, t + a + h + d)
  for (const n of notes) for (const s of [-9, 8]) tone(c, f, t, { type: 'sawtooth', f: mtof(n), det: s, a, h, d, g })
}
export function kick(c, o, t, g = 0.9) { tone(c, o, t, { f: 165, f2: 46, ft: 0.07, a: 0.001, d: 0.32, g }); hiss(c, o, t, { hp: 1800, a: 0.0005, d: 0.012, g: g * 0.3 }) }
export function gated(c, o) { const v = convolver(c, impulse(0.3, { gate: 0.55, lp: 0.6, seed: 21, rate: c.sampleRate }), o); return gain(c, 0.55, v) }
export function snare(c, o, v, t, r, g = 0.7) {
  const b = gain(c, 1, o); b.connect(v)
  tone(c, b, t, { type: 'triangle', f: 235, f2: 165, ft: 0.05, a: 0.001, d: 0.16, g: g * 0.6 })
  hiss(c, b, t, { bp: 2300, q: 0.4, a: 0.001, d: 0.2, g, r })
}
export function tom(c, o, v, t, f, g = 0.8) { const b = gain(c, 1, o); b.connect(v); tone(c, b, t, { f: f * 1.5, f2: f * 0.8, ft: 0.14, a: 0.001, d: 0.34, g }) }
export function room(c, o, s = 1.6) { const v = convolver(c, impulse(s, { decay: 2.6, lp: 0.4, seed: 5, rate: c.sampleRate }), o); return gain(c, 0.35, v) }
