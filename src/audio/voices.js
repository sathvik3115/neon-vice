// People without recordings: a small formant voice that babbles with emotion but never says a word.
import { rng, gain, filter, shaper, tone, hiss, clamp } from './dsp.js'
import { click } from './parts.js'
import { renderSound } from './render.js'

// first four resonances of an adult male throat, Hz
const V = { a: [730, 1090, 2440, 3400], e: [530, 1840, 2480, 3500], i: [280, 2250, 3010, 3600], o: [570, 840, 2410, 3300], u: [310, 870, 2240, 3200], uh: [640, 1190, 2390, 3300], ae: [660, 1720, 2410, 3400] }
const VOWELS = Object.keys(V)

// who is speaking: even seeds are men, odd seeds are women
export function speaker(seed) {
  const n = Math.abs(Math.floor(seed) || 0) % 24, r = rng(n * 733 + 41), woman = n & 1
  for (let i = 0; i < 3; i++) r()
  return { n, woman, f0: woman ? 178 + r() * 62 : 92 + r() * 44, size: woman ? 1.13 + r() * 0.1 : 0.94 + r() * 0.11, speed: 0.86 + r() * 0.3, breath: 0.05 + r() * (woman ? 0.16 : 0.1), rough: r() * (woman ? 0.25 : 0.5) }
}

// s: [vowel, glide-to vowel, seconds, pitch start, pitch end, loudness, consonant before it]
// consonants: h breath, k hard stop, s hiss, m hum, '' none
function phrase(kind, r) {
  const pick = (a) => a[Math.floor(r() * a.length)], any = () => pick(VOWELS), con = () => pick(['k', 'm', 's', 'k', 'h', '', 'm'])
  switch (kind) {
    case 'greet': return r() < 0.5 ? [['e', 'i', 0.3, 1.12, 1.42, 1, 'h']] : [['e', 'o', 0.13, 1.05, 1.1, 0.7, 'h'], ['o', 'u', 0.3, 1.38, 1.05, 1, 'm']]
    case 'annoyed': return r() < 0.5 ? [['uh', 'uh', 0.36, 1.16, 0.78, 1, '']] : [['uh', 'a', 0.15, 1.1, 1.18, 0.8, 'k'], ['o', 'a', 0.36, 1.22, 0.8, 1, 'm']]
    case 'scared': return Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => [pick(['a', 'ae', 'o']), 'a', 0.17 + r() * 0.2, 1.75 + r() * 0.35, 2.05 - i * 0.1, 1, i ? 'h' : ''])
    case 'angry': return Array.from({ length: 3 + Math.floor(r() * 3) }, (_, i) => [any(), any(), 0.1 + r() * 0.08, i & 1 ? 1.62 : 1.34, i & 1 ? 1.36 : 1.26, i & 1 ? 1 : 0.75, pick(['k', 'k', 's', 'm'])])
    case 'pain': return [['uh', 'a', 0.34 + r() * 0.2, 1.72, 1.02, 1, r() < 0.5 ? '' : 'h']]
    case 'cheer': return r() < 0.5 ? [['u', 'u', 0.7, 1.5, 2.05, 1, 'h']] : [['i', 'ae', 0.2, 1.5, 1.9, 0.8, ''], ['ae', 'a', 0.5, 1.95, 1.55, 1, '']]
    case 'laugh': { const p = 1.55 + r() * 0.3, v = pick(['a', 'ae', 'uh']); return Array.from({ length: 4 + Math.floor(r() * 3) }, (_, i) => [v, v, 0.095, p - i * 0.09, p - 0.12 - i * 0.09, 1 - i * 0.11, 'h']) }
    case 'shout': return r() < 0.5 ? [['e', 'i', 0.4, 1.6, 1.78, 1, 'h']] : [['o', 'i', 0.24, 1.75, 1.6, 1, ''], ['uh', 'a', 0.3, 1.7, 1.35, 0.95, 'k']]
    // a street trader: short words, then one long one that rises
    case 'cry': return [...Array.from({ length: 1 + Math.floor(r() * 2) }, () => [pick(['a', 'o', 'i']), any(), 0.13 + r() * 0.06, 1.4, 1.46, 0.85, pick(['k', 'm', 'h'])]), [pick(['o', 'a']), pick(['i', 'e', 'a']), 0.5 + r() * 0.2, 1.5, r() < 0.5 ? 1.85 : 1.22, 1, pick(['k', 'm'])]]
    case 'order': return Array.from({ length: 6 + Math.floor(r() * 4) }, (_, i) => [any(), any(), 0.11 + r() * 0.09, 1.3 - i * 0.02 + (r() - 0.5) * 0.14, 1.2 - i * 0.025, r() < 0.3 ? 0.7 : 1, con()])
    default: { const n = 5 + Math.floor(r() * 5), ask = r() < 0.35; return Array.from({ length: n }, (_, i) => [any(), any(), 0.08 + r() * 0.1, 1.16 - (i / n) * 0.3 + (r() - 0.5) * 0.2, 1.1 - (i / n) * 0.3 + (ask && i === n - 1 ? 0.42 : 0), 0.6 + r() * 0.4, con()]) }
  }
}
const DRIVE = { angry: 2.6, shout: 2.4, pain: 2.2, scared: 1.7, cheer: 1.8, order: 2, cry: 1.9 }

// speaks one phrase into `out`; returns the time it ends
export function speak(c, out, t, r, who, kind) {
  const seq = phrase(kind, r), hot = DRIVE[kind] || 0
  const sum = hot ? shaper(c, hot, gain(c, 0.8, out)) : out
  const amp = gain(c, 0, sum), src = c.createOscillator(), dull = filter(c, 'lowpass', hot ? 2300 : 1300, 0.4), nose = filter(c, 'lowpass', 340, 0.7, gain(c, 0.5, amp))
  src.type = 'sawtooth'; src.connect(dull); src.connect(nose)
  const wob = c.createOscillator(); wob.type = 'triangle'; wob.frequency.value = 5 + r() * 1.5; wob.connect(gain(c, who.f0 * (kind === 'scared' ? 0.05 : 0.014), src.frequency))
  const grit = c.createOscillator(); grit.type = 'square'; grit.frequency.value = 31 + r() * 14; grit.connect(gain(c, who.f0 * 0.05 * (who.rough + (hot ? 0.35 : 0)), src.frequency))
  const bands = [0, 1, 2, 3].map((i) => { const b = filter(c, 'bandpass', 800, [6, 9, 11, 12][i], gain(c, [2.4, 1.7, 0.95, 0.5][i], amp)); dull.connect(b); return b })
  // slow syllables down for a slower speaker, but keep reactions quick
  const pace = kind === 'chat' || kind === 'annoyed' || kind === 'greet' ? who.speed : 0.5 + who.speed * 0.5
  let at = t + 0.01, first = true
  amp.gain.setValueAtTime(0, t)
  for (const [v0, v1, len, p0, p1, g, con] of seq) {
    const d = len / pace
    if (con === 'h') { hiss(c, out, at, { bp: V[v0][1] * who.size, q: 1.3, a: 0.02, d: 0.075, g: 0.16 * g, r }); at += kind === 'laugh' ? 0.055 : 0.045 }
    if (con === 's') { hiss(c, out, at, { hp: 3600, a: 0.02, h: 0.025, d: 0.05, g: 0.13 * g, r }); at += 0.075 }
    if (con === 'k') { at += 0.03; hiss(c, out, at, { bp: 1500 + r() * 1700, q: 1, a: 0.001, d: 0.025, g: 0.32 * g, r }); at += 0.014 }
    if (con === 'm') { amp.gain.setTargetAtTime(0.18 * g, at, 0.012); at += 0.055 }
    src.frequency.setValueAtTime(who.f0 * p0 * (first ? 0.92 : 1), at); src.frequency.linearRampToValueAtTime(who.f0 * p0, at + 0.03); src.frequency.linearRampToValueAtTime(who.f0 * p1, at + d)
    bands.forEach((b, i) => { b.frequency.setValueAtTime(V[v0][i] * who.size, at); b.frequency.linearRampToValueAtTime(clamp(V[v1][i] * who.size, 200, 5200), at + d * 0.85) })
    amp.gain.setTargetAtTime(g, at, 0.013); amp.gain.setTargetAtTime(0, at + d * 0.82, kind === 'laugh' ? 0.014 : 0.03)
    if (who.breath) hiss(c, out, at, { bp: V[v0][2] * who.size, q: 0.8, a: 0.03, d: d + 0.05, g: who.breath * 0.35 * g, r })
    at += d + (kind === 'chat' || kind === 'order' ? r() * 0.05 : 0); first = false
  }
  for (const o of [src, wob, grit]) { o.start(t); o.stop(at + 0.2) }
  return at + 0.12
}

// one held syllable at an exact moment, for chants and crowds that must stay together
export function syllable(c, out, t, who, v0, v1, len, p0 = 1.2, p1 = p0) {
  const amp = gain(c, 0, out), src = c.createOscillator(), dull = filter(c, 'lowpass', 2100, 0.4)
  src.type = 'sawtooth'; src.connect(dull)
  src.frequency.setValueAtTime(who.f0 * p0 * 0.94, t); src.frequency.linearRampToValueAtTime(who.f0 * p0, t + 0.04); src.frequency.linearRampToValueAtTime(who.f0 * p1, t + len)
  for (const [i, g] of [2.4, 1.7, 0.9].entries()) { const b = filter(c, 'bandpass', V[v0][i] * who.size, [6, 9, 11][i], gain(c, g, amp)); dull.connect(b); b.frequency.setValueAtTime(V[v0][i] * who.size, t); b.frequency.linearRampToValueAtTime(V[v1][i] * who.size, t + len * 0.8) }
  amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(1, t + 0.035); amp.gain.setValueAtTime(1, t + len * 0.65); amp.gain.linearRampToValueAtTime(0, t + len)
  src.start(t); src.stop(t + len + 0.02)
}

function whistle(c, out, t, r) {
  const wolf = r() < 0.5, pts = wolf ? [[0, 1050], [0.3, 2350], [0.42, 1150], [0.58, 1900], [0.95, 820]] : [[0, 1900], [0.12, 2150], [0.2, 1500], [0.5, 1720], [0.62, 1680]]
  const o = c.createOscillator(), g = gain(c, 0, out), end = pts[pts.length - 1][0]
  o.frequency.setValueAtTime(pts[0][1], t); for (const [at, f] of pts.slice(1)) o.frequency.exponentialRampToValueAtTime(f, t + at)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8, t + 0.05)
  if (wolf) { g.gain.setValueAtTime(0.8, t + 0.3); g.gain.linearRampToValueAtTime(0.02, t + 0.36); g.gain.linearRampToValueAtTime(0.8, t + 0.45) }
  g.gain.setValueAtTime(0.8, t + end - 0.08); g.gain.linearRampToValueAtTime(0, t + end)
  o.connect(g); o.start(t); o.stop(t + end + 0.02)
  hiss(c, out, t, { bp: 2100, q: 1.5, a: 0.05, d: end, g: 0.07, r })
}

// level, how far it carries, longest length in seconds
export const BARKS = {
  greet: [0.26, 45, 0.8], annoyed: [0.26, 45, 0.9], scared: [0.38, 85, 1.5], angry: [0.36, 75, 1.8], pain: [0.36, 70, 1], cheer: [0.36, 85, 1.3],
  chat: [0.16, 26, 2.6], laugh: [0.27, 45, 1.5], whistle: [0.2, 70, 1.15], shout: [0.4, 95, 1.2], cry: [0.32, 70, 1.5],
}
export const barkSound = (kind) => ({ level: BARKS[kind][0], ref: kind === 'chat' ? 2.5 : 4.5, max: BARKS[kind][1], hf: 34, prio: kind === 'chat' ? 0 : 1, cap: 5, gap: 0, send: 0.08 })

const clips = new Map()
let KEEP = 40
export const barkBudget = (n) => { KEEP = n; while (clips.size > KEEP) clips.delete(clips.keys().next().value) }
// one short clip per kind, person and take, rendered on demand and kept for a while
export function barkClip(kind, seed, take) {
  const who = speaker(seed), key = `${kind}|${who.n}|${take}`
  let p = clips.get(key)
  if (p) { clips.delete(key); clips.set(key, p); return p }
  p = { buf: null }
  p.ready = renderSound({ dur: BARKS[kind][2] + 0.15, rate: 24000, draw: (c, o, t, r) => { if (kind === 'whistle') whistle(c, o, t, r); else speak(c, o, t, r, who, kind) } }, who.n * 977 + take * 131 + kind.length * 7 + kind.charCodeAt(0)).then((b) => (p.buf = b))
  clips.set(key, p)
  if (clips.size > KEEP) clips.delete(clips.keys().next().value)
  return p
}

const cop = (r) => ({ ...speaker(r() < 0.75 ? 2 * Math.floor(r() * 12) : 1 + 2 * Math.floor(r() * 12)), breath: 0, rough: 0.4 })
export const VOICED = {
  // squelch opens, clipped chatter through a tiny speaker, courtesy tone, squelch tail
  radio: { dur: 2.9, n: 5, rate: 24000, level: 0.2, ref: 4, max: 45, cap: 2, gap: 200, draw(c, o, t, r) {
    const band = filter(c, 'highpass', 480, 0.9, filter(c, 'lowpass', 2700, 0.9, o)), hot = shaper(c, 3.5, gain(c, 0.7, band))
    click(c, o, t, 1700, 0.25, r, 0.02); hiss(c, band, t, { a: 0.004, d: 0.09, g: 0.35, r })
    let end = speak(c, hot, t + 0.09, r, cop(r), r() < 0.5 ? 'chat' : 'order')
    if (r() < 0.5 && end < t + 1.4) { tone(c, o, end, { f: 1450, a: 0.004, h: 0.05, d: 0.02, g: 0.2 }); end = speak(c, hot, end + 0.16, r, cop(r), 'annoyed') }
    end = Math.min(end, t + 2.5)
    hiss(c, band, t + 0.06, { kind: 'pink', a: 0.02, h: end - t - 0.08, d: 0.05, g: 0.07, r })
    tone(c, o, end, { f: r() < 0.5 ? 1050 : 1320, a: 0.004, h: 0.09, d: 0.02, g: 0.24 }); hiss(c, band, end + 0.13, { a: 0.003, d: 0.13, g: 0.4, r })
  } },
  megaphone: { dur: 2.8, n: 4, rate: 24000, level: 0.5, ref: 11, max: 190, hf: 60, cap: 2, gap: 400, prio: 2, send: 0.35, duck: 0.3, draw(c, o, t, r) {
    const horn = filter(c, 'peaking', 1500, 1.4, o); horn.gain.value = 9
    const band = filter(c, 'highpass', 430, 0.8, filter(c, 'lowpass', 3400, 0.8, horn)), hot = shaper(c, 4.5, gain(c, 0.6, band))
    click(c, o, t, 1300, 0.3, r, 0.03); tone(c, o, t + 0.03, { f: 1980, f2: 2060, a: 0.03, d: 0.14, g: 0.1 })
    speak(c, hot, t + 0.16, r, { ...cop(r), n: 0, size: 0.98, speed: 0.85 }, 'order')
  } },
  gasp: { dur: 0.6, n: 2, level: 0.26, cap: 1, draw(c, o, t, r) { hiss(c, o, t, { kind: 'pink', bp: 900, bp2: 1900, q: 1.1, a: 0.16, d: 0.12, g: 1, r }); hiss(c, o, t + 0.3, { kind: 'pink', bp: 1300, bp2: 700, q: 1, a: 0.05, d: 0.2, g: 0.45, r }) } },
  // a dozen people talking at once, too many to pick out
  murmur: { dur: 7, fold: 0.6, loop: 1, stereo: 1, rate: 24000, level: 0.2, ref: 8, max: 60, draw(c, o, t, r, len) {
    for (let p = 0; p < 13; p++) {
      const pan = c.createStereoPanner(), far = filter(c, 'lowpass', 900 + r() * 1500, 0.5, gain(c, 0.25 + r() * 0.6, pan)), who = speaker(Math.floor(r() * 24))
      pan.pan.value = r() * 1.7 - 0.85; pan.connect(o)
      for (let at = t + r() * 0.7; at < t + len - 0.2;) at = speak(c, far, at, r, who, r() < 0.08 ? 'laugh' : 'chat') + 0.15 + r() * 0.8
    }
  } },
}
