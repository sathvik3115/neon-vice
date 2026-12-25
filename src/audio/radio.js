// Generative radio. A station writes an endless run of songs; every song is composed from a seed
// (key, progressions, bass and arp patterns, a developed melody) and laid out in sections.
import { rng, mtof, clamp, gain, filter, panner, convolver, impulse, shaper, tone, hiss, fm, keep } from './dsp.js'
import { TALK, TalkPlayer } from './talk.js'

const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10]

export const STATIONS = [
  {
    name: 'Voltage 88', seed: 881, bpm: 116, spread: 5, root: 45, keys: [0, 3, -2, 5, 1], scale: MINOR, seventh: 0, swing: 0, level: 0.92,
    verse: [[0, 5, 2, 6], [0, 0, 5, 6], [0, 3, 5, 6], [0, 2, 6, 3]], chorus: [[5, 6, 0, 0], [5, 6, 0, 2], [3, 5, 0, 6], [5, 2, 6, 0]], bridge: [[3, 3, 5, 5], [5, 5, 6, 6]],
    kick: ['x...x...x...x...', 'x...x...x...x.x.'], snare: ['....x.......x...'], hat: ['x.x.x.x.x.x.x.x.', 'xxx.xxx.xxx.xxx.', '..x...x...x...x.'], open: ['..............o.', '......o.......o.'],
    bass: ['xxxxxxxxxxxxxxxx', '.xxx.xxx.xxx.xxx', 'x.xxx.xxx.xxx.xx'], bassVoice: 'pulse', octave: [0, 0, 12, 0], arpVoice: 'saw', arpRate: 1, leadVoice: 'saw', extra: null,
  },
  {
    name: 'Flamingo FM', seed: 1052, bpm: 108, spread: 6, root: 41, keys: [0, 2, -3, 4, -1], scale: MAJOR, seventh: 1, swing: 0.08, level: 1.25,
    verse: [[0, 5, 3, 4], [3, 4, 2, 5], [0, 2, 3, 4], [1, 4, 0, 5]], chorus: [[3, 4, 0, 5], [3, 4, 2, 5], [0, 4, 5, 3], [3, 0, 1, 4]], bridge: [[1, 1, 4, 4], [5, 3, 1, 4]],
    kick: ['x.....x.x.......', 'x..x..x...x.....', 'x.....x...x..x..'], snare: ['....x.......x...'], hat: ['x.xxx.xxx.xxx.xx', 'x.x.x.x.x.x.x.x.'], open: ['..o...o...o...o.', '......o.........'],
    bass: ['x..x..x.x.x..x..', 'x.xx..x...x.x.x.', 'x..x..xx..x..x.x'], bassVoice: 'slap', octave: [0, 0, 7, 12], arpVoice: 'mallet', arpRate: 1, leadVoice: 'bell', extra: 'latin',
  },
  {
    name: 'Velvet Tide 94.6', seed: 946, bpm: 86, spread: 4, root: 38, keys: [0, 5, 3, -2, 7], scale: DORIAN, seventh: 1, swing: 0.05, level: 0.92,
    verse: [[0, 3, 0, 3], [0, 6, 3, 0], [0, 2, 3, 6], [3, 0, 6, 0]], chorus: [[2, 6, 3, 0], [3, 4, 0, 0], [2, 3, 0, 6], [6, 3, 0, 0]], bridge: [[3, 3, 4, 4], [2, 2, 3, 4]],
    kick: ['x.......x.x.....', 'x..x......x.....', 'x.......x.......'], snare: ['....x.......x...'], hat: ['x.x.x.x.x.x.x.x.', 'x.xxx.x.x.xxx.x.'], open: ['..............o.', '................'],
    bass: ['x.....x.x.......', 'x..x....x.....x.', 'x.......x..x..x.'], bassVoice: 'round', octave: [0, 0, 0, 12], arpVoice: 'keys', arpRate: 2, leadVoice: 'reed', extra: null,
  },
  {
    name: 'Ironwave 101', seed: 1010, bpm: 134, spread: 10, root: 40, keys: [0, 5, 2, -2, 3], scale: MINOR, seventh: 0, swing: 0, level: 0.86, kit: 'rock',
    verse: [[0, 0, 5, 6], [0, 6, 5, 6], [0, 3, 6, 0], [0, 0, 3, 5]], chorus: [[0, 5, 2, 6], [5, 6, 0, 0], [2, 6, 0, 5], [0, 2, 5, 6]], bridge: [[3, 3, 5, 5], [5, 5, 6, 6]],
    kick: ['x.......x.x.....', 'x..x....x.x.....', 'x.x.....x..x..x.'], snare: ['....x.......x...'], hat: ['x.x.x.x.x.x.x.x.'], open: ['..............o.', '......o.......o.'],
    bass: ['x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x.xx'], bassVoice: 'pick', octave: [0, 0, 0, 0], arpVoice: 'saw', arpRate: 1, leadVoice: 'guitar', extra: null, mute: { arp: 1 },
    chug: ['x.xxx.xxx.xxx.xx', 'x.xxx.x.x.xxx.x.', 'xxx.xxx.xxx.x.x.'], ring: ['x.....x.....x...', 'x..x..x.........', 'x.......x.....x.'],
  },
  {
    name: 'Circuit 107', seed: 1077, bpm: 112, spread: 8, root: 41, keys: [0, -2, 3, 1, 5], scale: MINOR, seventh: 0, swing: 0, level: 0.95, kit: '808',
    verse: [[0, 0, 0, 6], [0, 0, 5, 0], [0, 6, 0, 5]], chorus: [[0, 5, 6, 0], [0, 0, 2, 6], [5, 5, 6, 0]], bridge: [[3, 3, 6, 6], [0, 0, 5, 5]],
    kick: ['x.....x...x.....', 'x..x..x...x...x.', 'x.....x.x.x.....'], snare: ['....x.......x...', '....x.......x..x'], hat: ['x.x.x.x.x.x.x.x.', 'xxxxx.xxxxx.xxxx', 'x.xxx.x.x.xxx.xx'], open: ['..o.......o.....', '......o.......o.'],
    bass: ['x.....x...x.....', 'x..x..x...x..x..', 'x.....x.x.....x.'], bassVoice: 'sub', octave: [0, 0, 0, 0], arpVoice: 'chip', arpRate: 1, leadVoice: 'vox', extra: 'electro',
  },
  TALK,
]

// section: bars, then which parts play
const FORM = [
  { id: 'intro', bars: 4, prog: 'verse', kick: 1, hat: 1, bass: 1, arp: 1, build: 1 },
  { id: 'verse', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 1, bass: 1, arp: 1, pad: 0.7, stab: 0 },
  { id: 'chorus', bars: 8, prog: 'chorus', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, arp: 0.7, pad: 1, lead: 1, stab: 1, extra: 1 },
  { id: 'verse2', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, arp: 1, pad: 0.8, lead: 0.6, extra: 1 },
  { id: 'chorus2', bars: 8, prog: 'chorus', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, arp: 0.8, pad: 1, lead: 1, stab: 1, extra: 1 },
  { id: 'break', bars: 8, prog: 'bridge', hat: 0.5, arp: 1, pad: 1.1, lead: 0.5, extra: 0.6, build: 1 },
  { id: 'chorus3', bars: 8, prog: 'chorus', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, arp: 1, pad: 1, lead: 1, stab: 1, extra: 1, harmony: 1 },
  { id: 'outro', bars: 4, prog: 'verse', kick: 1, snare: 1, hat: 1, bass: 1, pad: 1, arp: 0.6 },
]
const total = (form) => form.reduce((s, f) => s + f.bars, 0)
export const SONG_BARS = total(FORM)

const RHYTHMS = [
  [[0, 3], [3, 3], [6, 2], [8, 6], [16, 3], [19, 3], [22, 8]],
  [[0, 6], [6, 2], [8, 4], [12, 4], [16, 10], [28, 2], [30, 2]],
  [[2, 2], [4, 4], [8, 3], [11, 5], [18, 2], [20, 4], [24, 7]],
  [[0, 4], [4, 2], [6, 6], [14, 2], [16, 4], [20, 2], [22, 9]],
  [[0, 8], [8, 3], [11, 3], [14, 2], [16, 12]],
  [[4, 2], [6, 2], [8, 6], [14, 4], [20, 2], [22, 2], [24, 7]],
]
const ARPS = [[0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 1, 3, 2, 4, 3, 1], [0, 1, 2, 4, 3, 2, 4, 2], [3, 2, 1, 0, 1, 2, 4, 2], [0, 2, 4, 2, 1, 3, 4, 3]]

const pick = (r, a) => a[Math.floor(r() * a.length)]

export function compose(st, index) {
  const r = rng(st.seed * 131 + index * 7907)
  for (let i = 0; i < 4; i++) r()
  const root = st.root + st.keys[index % st.keys.length], S = st.scale
  const note = (deg) => root + S[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7)
  const song = {
    index, root, bpm: st.bpm + Math.round((r() - 0.5) * st.spread), note,
    prog: { verse: pick(r, st.verse), chorus: pick(r, st.chorus), bridge: pick(r, st.bridge) },
    kick: pick(r, st.kick), snare: pick(r, st.snare), hat: pick(r, st.hat), open: pick(r, st.open), bass: pick(r, st.bass), bass2: pick(r, st.bass),
    arp: pick(r, ARPS), arp2: pick(r, ARPS), stab: pick(r, ['x..x..x.........', '......x...x.....', 'x.....x.........', '..x..x..x.......']), bright: 0.85 + r() * 0.4,
  }
  // chord tones packed into one register, so voices move as little as possible
  song.chord = (deg) => {
    const out = [], lo = 57
    for (const k of st.seventh ? [0, 2, 4, 6] : [0, 2, 4]) { let n = note(deg + k); while (n < lo) n += 12; while (n >= lo + 12) n -= 12; out.push(n) }
    return out.sort((a, b) => a - b)
  }
  // eight-bar tune in the shape A A' B A'': one motif, moved with the harmony and resolved at the end
  const tune = (prog) => {
    const make = () => { const rh = pick(r, RHYTHMS); let c = 2 + Math.floor(r() * 4); return rh.map(([s, l], i) => { const n = [s, l, c]; c = clamp(c + pick(r, i % 3 === 2 ? [-3, 3, -2] : [-1, 1, 1, -1, 2, 0]), -1, 7); return n }) }
    const A = make(), B = make(), bars = Array.from({ length: 8 }, () => [])
    ;[A, A, B, A].forEach((m, p) => m.forEach(([s, l, c], i) => {
      const bar = p * 2 + (s >> 4), deg = prog[bar % prog.length], last = p === 3 && i === m.length - 1
      let d = c + (p === 1 && i >= m.length - 2 ? 1 : 0) + (p === 2 ? 1 : 0)
      const strong = s % 8 === 0 || l >= 4
      if (last) d = 7
      else if (strong) { const set = [0, 2, 4].map((k) => (deg + k) % 7); for (let q = 0; q < 7; q++) { const t = d + (q & 1 ? -1 : 1) * Math.ceil(q / 2); if (set.includes(((t % 7) + 7) % 7)) { d = t; break } } }
      let n = note(d) + 24
      while (n < 67) n += 12
      while (n > 86) n -= 12
      bars[bar].push([s & 15, l, n])
    }))
    return bars
  }
  if (st.chug) { const q = rng(st.seed * 17 + index); song.chug = pick(q, st.chug); song.ring = pick(q, st.ring) }
  song.lead = { chorus: tune(song.prog.chorus), verse: tune(song.prog.verse), bridge: tune(song.prog.bridge) }
  return song
}

let _gate = null, _hall = null
const gateIR = () => (_gate ||= keep(impulse(0.27, { gate: 0.6, lp: 0.62, pre: 0.006, seed: 31 })))
const hallIR = () => (_hall ||= keep(impulse(1.9, { decay: 2.1, lp: 0.42, pre: 0.02, seed: 9 })))
export const WARM = [gateIR, hallIR]

// reverbs shared by all stations; setting up a convolver is too slow to repeat on every retune
export function effects(ctx, out) {
  const tilt = filter(ctx, 'highshelf', 3600, null, out); tilt.gain.value = 3.5
  return {
    gate: filter(ctx, 'highpass', 220, 0.6, convolver(ctx, gateIR(), gain(ctx, 0.62, tilt))),
    hall: filter(ctx, 'highpass', 260, 0.6, convolver(ctx, hallIR(), gain(ctx, 0.75, tilt))),
  }
}

// a special day colours the music on the air: sleigh bells, or hand drums
export const AIR = { day: null }

const click808 = (c, o, t) => tone(c, o, t, { type: 'triangle', f: 900, f2: 200, ft: 0.01, a: 0.0005, d: 0.012, g: 0.25 })
export const playerFor = (ctx, out, st, o) => new (st.talk ? TalkPlayer : StationPlayer)(ctx, out, st, o)

// one tuned station: voices, effects and a step scheduler
export class StationPlayer {
  constructor(ctx, out, station, { bar = 0, fx = null } = {}) {
    this.ctx = ctx; this.st = station; this.r = rng(station.seed + 3); this.form = station.form || FORM; this.bars = total(this.form)
    this.out = gain(ctx, 0.0001, out); this.trash = []
    const tilt = filter(ctx, 'highshelf', 3600, null, this.out); tilt.gain.value = 3.5
    const bus = this.bus = gain(ctx, 0.5 * station.level, filter(ctx, 'highpass', 38, 0.6, tilt))
    this.drums = gain(ctx, 1, bus)
    this.pump = gain(ctx, 1, bus)
    this.dry = gain(ctx, 1, bus)
    const room = fx || effects(ctx, out)
    this.sends = [room.gate, room.hall].map((to) => gain(ctx, 0.0001, to));
    [this.gate, this.hall] = this.sends.map((g) => gain(ctx, 0.5 * station.level, g))
    this.song = compose(station, this.index = Math.floor(bar / this.bars)); this.bar = bar % this.bars; this.step = 0; this.time = null
    this.echo = this._echo(bus)
  }
  _echo(bus) {
    const c = this.ctx, t = (60 / this.st.bpm) * 0.75, inp = gain(c, 1), a = c.createDelay(2), b = c.createDelay(2)
    a.delayTime.value = t; b.delayTime.value = t
    const fb = gain(c, 0.36), lp = filter(c, 'lowpass', 3200, 0.5)
    inp.connect(a); a.connect(b); b.connect(lp); lp.connect(fb); fb.connect(a)
    a.connect(panner(c, -0.6, gain(c, 0.5, bus))); b.connect(panner(c, 0.6, gain(c, 0.4, bus)))
    return inp
  }
  fade(v, tc = 0.12) { const t = this.ctx.currentTime; for (const g of [this.out, ...this.sends]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(Math.max(v, 0.00001), t, tc) } }
  // per-note node, unplugged once the note is over so dead branches never pile up
  _node(n, until) { this.trash.push([until, n]); return n }
  // write everything that starts before `until` (context time)
  run(until) {
    const now = this.ctx.currentTime
    if (this.time === null) this.time = now + 0.06
    // after a stall carry on from here rather than firing the backlog at once
    if (this.time < now - 0.02) this.time = now + 0.03
    if (this.trash.length) this.trash = this.trash.filter(([at, n]) => at > now || n.disconnect())
    let guard = 0
    while (this.time < until && guard++ < 4000) {
      const s16 = 60 / this.song.bpm / 4
      this._step(this.time + (this.step & 1 ? s16 * this.st.swing * 2 : 0), s16)
      this.time += s16
      if (++this.step === 16) { this.step = 0; if (++this.bar === this.bars) { this.bar = 0; this.song = compose(this.st, ++this.index) } }
    }
  }
  _where() { let b = this.bar; for (const f of this.form) { if (b < f.bars) return [f, b]; b -= f.bars } return [this.form[0], 0] }
  _step(t, s16) {
    const [f, b] = this._where(), { song, st, step } = this, r = this.r
    const prog = song.prog[f.prog], deg = prog[b % prog.length], lastBar = b === f.bars - 1, rise = f.build ? b / f.bars : 1
    const on = (p) => p[step] !== '.' && p[step] !== undefined
    const fill = lastBar && step >= 8 && f.id !== 'intro'
    if (step === 0 && b === 0 && f.open) hiss(this.ctx, this.drums, t, { hp: 4600, a: 0.002, d: 1.7, g: 0.16, r })
    if (f.kick && on(song.kick) && !(fill && step >= 12 && f.id === 'break')) this._kick(t)
    if (f.snare && on(song.snare)) this._snare(t, 0.5)
    if (fill && f.snare) { const toms = { 8: 185, 10: 185, 11: 150, 12: 150, 14: 115, 15: 98 }; if (toms[step] && (song.index + f.bars + b) % 2 === 0) this._tom(t, toms[step]); else if (step >= 13) this._snare(t, 0.16 + (step - 13) * 0.1) }
    if (f.id === 'break' && b >= 6 && step % (b === 7 ? 2 : 4) === 0) this._snare(t, 0.1 + (b - 6) * 0.12 + step * 0.012)
    if (f.hat && on(song.hat)) hiss(this.ctx, this.drums, t, { hp: 7600, a: 0.001, d: 0.045, g: (step % 4 === 0 ? 0.19 : 0.12) * f.hat * (0.85 + r() * 0.3), r })
    if (f.open && on(song.open)) hiss(this.ctx, this.drums, t, { hp: 6800, a: 0.001, d: 0.2, g: 0.16, r })
    if (AIR.day && STATIONS.includes(st)) this._festive(t, step, b)
    if (f.extra && st.extra === 'latin') this._latin(t, step, b, f.extra)
    if (st.extra === 'electro' && f.snare) this._electro(t, step, b, f.extra || 0.5)
    // muted chords carry the verse, open ones the chorus
    if (st.chug && f.kick) { if (f.stab) { if (on(song.ring)) this._guitar(t, song.note(deg), s16 * 5, 1) } else if (on(song.chug)) this._guitar(t, song.note(deg), s16 * (step % 4 === 0 ? 1.5 : 0.85), 0.5 + rise * 0.4, step % 8 !== 0) }
    const pat = f.prog === 'chorus' ? song.bass2 : song.bass
    if (f.bass && on(pat)) {
      let n = song.note(deg); while (n > 47) n -= 12; while (n < 33) n += 12
      const oct = st.octave[step % 4]
      this._bass(t, n + (oct === 7 && step < 8 ? 0 : oct), s16, step % 4 === 0 ? 1 : 0.82, rise)
    }
    if (f.arp && !st.mute?.arp && step % st.arpRate === 0) {
      const ch = song.chord(deg), seq = b % 4 === 3 ? song.arp2 : song.arp, i = seq[(step / st.arpRate) % seq.length]
      this._arp(t, ch[i % ch.length] + 12 * Math.floor(i / ch.length) + 12, s16, f.arp * (step % 4 === 0 ? 1 : 0.75), rise, step)
    }
    if (f.pad && step === 0) this._pad(t, song.chord(deg), s16 * 16, f.pad, f.build ? 0.6 + rise * 0.8 : 1)
    if (f.stab && !st.chug && on(song.stab) && b % 2 === 0) this._stab(t, song.chord(deg).map((n) => n + 12), s16)
    if (f.lead) for (const [s, l, n] of song.lead[f.prog][b % 8]) if (s === step) { this._lead(t, n, l * s16, f.lead, l); if (f.harmony && l >= 4) this._lead(t, this._third(n), l * s16, 0.4, l) }
  }
  _third(n) { const S = this.st.scale, pc = (((n - this.song.root) % 12) + 12) % 12, i = S.indexOf(pc); return i < 0 ? n - 12 : n - ((pc - S[(i + 5) % 7] + 12) % 12) }

  _kick(t) {
    const kit = this.st.kit
    if (kit === '808') { tone(this.ctx, this.drums, t, { f: 118, f2: 43, ft: 0.09, a: 0.001, d: 0.62, g: 0.85 }); click808(this.ctx, this.drums, t); return }
    if (kit === 'rock') { tone(this.ctx, this.drums, t, { f: 128, f2: 54, ft: 0.05, a: 0.001, d: 0.2, g: 0.85 }); hiss(this.ctx, this.drums, t, { bp: 3200, q: 0.8, a: 0.0005, d: 0.014, g: 0.5, r: this.r }); return }
    tone(this.ctx, this.drums, t, { f: 158, f2: 47, ft: 0.065, a: 0.001, d: 0.3, g: 0.82 }); hiss(this.ctx, this.drums, t, { hp: 2200, a: 0.0005, d: 0.01, g: 0.22, r: this.r })
    // everything tuned breathes with the kick
    const p = this.pump.gain; p.setTargetAtTime(0.5, t, 0.008); p.setTargetAtTime(1, t + 0.07, 0.085)
  }
  _snare(t, g) {
    const kit = this.st.kit
    if (kit === '808') { for (const d of [0, 0.012, 0.023]) hiss(this.ctx, this.drums, t + d, { bp: 1250, q: 1.1, a: 0.001, d: d > 0.02 ? 0.17 : 0.011, g: g * 0.95, r: this.r }); tone(this.ctx, this.drums, t, { type: 'triangle', f: 196, f2: 176, a: 0.001, d: 0.1, g: g * 0.4 }); return }
    if (kit === 'rock') g *= 1.25
    const b = this._node(gain(this.ctx, 1, this.drums), t + 0.6); b.connect(this.gate)
    tone(this.ctx, b, t, { type: 'triangle', f: 240, f2: 172, ft: 0.05, a: 0.001, d: 0.13, g: g * 0.8 }); hiss(this.ctx, b, t, { bp: 2500, q: 0.45, a: 0.001, d: 0.15, g: g * 1.05, r: this.r })
  }
  _tom(t, f) { const b = this._node(gain(this.ctx, 1, this.drums), t + 0.6); b.connect(this.gate); tone(this.ctx, b, t, { f: f * 1.45, f2: f * 0.82, ft: 0.13, a: 0.001, d: 0.26, g: 0.5 }) }
  _latin(t, s, bar, g) {
    const c = this.ctx, r = this.r
    if ('..x...xx..x...x.'[s] === 'x') { const hi = s === 6 || s === 14, f = hi ? 330 : 222; tone(c, this.drums, t, { f: f * 1.25, f2: f, ft: 0.03, a: 0.001, d: hi ? 0.11 : 0.19, g: 0.24 * g }) }
    if ((bar & 1 ? '....x..x....x...' : 'x..x..x...x.x...')[s] === 'x') for (const f of [2350, 2520]) tone(c, this.drums, t, { f, a: 0.0005, d: 0.035, g: 0.055 * g })
    if (s % 4 === 0 && bar % 2 === 1) for (const f of [562, 845]) tone(c, this.drums, t, { type: 'square', f, a: 0.001, d: 0.07, g: 0.03 * g, lp: 3000 })
    if (s === 4 || s === 12) for (const d of [0, 0.011, 0.024]) hiss(c, this.drums, t + d, { bp: 1500, q: 1.3, a: 0.001, d: d > 0.02 ? 0.12 : 0.012, g: 0.2 * g, r })
  }
  _festive(t, s, bar) {
    const c = this.ctx
    if (AIR.day === 'holiday') { if (s % 2 === 0) for (const f of [5150, 6480, 7900]) tone(c, this.drums, t, { f, a: 0.001, d: 0.08, g: s % 4 === 0 ? 0.045 : 0.025 }); return }
    if (AIR.day === 'carnival' && this.st.extra !== 'latin') this._latin(t, s, bar, 0.7)
  }
  _electro(t, s, bar, g) {
    const c = this.ctx
    if ((bar & 1 ? 'x..x..x...x..x..' : '..x..x....x..x..')[s] === 'x') for (const f of [540, 800]) tone(c, this.drums, t, { type: 'square', f, a: 0.001, d: 0.11, g: 0.05 * g, lp: 3400 })
    if (bar % 4 === 3 && s >= 12) tone(c, this.drums, t, { f: 1400 - (s - 12) * 260, f2: 160, ft: 0.09, a: 0.001, d: 0.12, g: 0.14 * g })
  }
  // two distorted strings through one small speaker; `mute` damps them with the palm
  _amp(drive, level, lp, pan = 0) { const c = this.ctx, out = gain(c, level, panner(c, pan, this.dry)); out.connect(this.hall); return filter(c, 'highpass', 90, 0.7, shaper(c, drive, filter(c, 'lowpass', lp, 0.9, filter(c, 'peaking', 1900, 0.9, out)))) }
  _guitar(t, n, len, g, mute) {
    const c = this.ctx; this.rhythm ||= [-0.6, 0.6].map((p) => this._amp(9, 0.14, 3300, p))
    while (n > 52) n -= 12; while (n < 40) n += 12
    for (const [i, a] of this.rhythm.entries()) { const lp = this._node(filter(c, 'lowpass', mute ? 900 : 3800, 0.7, a), t + len + 0.6); for (const k of [0, 7, 12]) tone(c, lp, t + i * 0.006, { type: 'sawtooth', f: mtof(n + k), det: i ? 7 : -6, a: 0.003, h: mute ? 0.01 : len * 0.6, d: mute ? 0.09 : len * 0.6, g: 0.2 * g }) }
  }
  _bass(t, n, s, g, rise) {
    const c = this.ctx, v = this.st.bassVoice, f = mtof(n), o = this.pump
    if (v === 'sub') { tone(c, o, t, { f: f * 1.5, f2: f, ft: 0.035, a: 0.003, h: s * 0.8, d: s * 2.6, g: 0.42 * g }); tone(c, o, t, { type: 'triangle', f: f * 2, a: 0.003, d: s * 1.4, g: 0.12 * g }); return }
    if (v === 'pick') { const lp = this._node(filter(c, 'lowpass', 1500, 1.2, o), t + s * 3 + 0.1); lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(420, t + s * 1.6); tone(c, lp, t, { type: 'sawtooth', f, a: 0.002, h: s * 0.6, d: s * 1.3, g: 0.34 * g }); tone(c, o, t, { f, a: 0.004, h: s * 0.6, d: s, g: 0.2 * g }); return }
    if (v === 'slap') {
      fm(c, o, t, { f, ratio: 1, index: 2.6 * g, indexEnd: 0.25, md: 0.12, a: 0.002, d: s * 2.4, g: 0.36 * g }); tone(c, o, t, { type: 'triangle', f, a: 0.003, d: s * 2, g: 0.2 * g })
      return
    }
    const long = v === 'round', d = s * (long ? 5 : 1.5), top = (long ? 620 : 1700) * this.song.bright * (0.45 + rise * 0.55)
    const lp = this._node(filter(c, 'lowpass', top, long ? 1 : 4, o), t + d * 1.4 + 0.1)
    lp.frequency.setValueAtTime(top, t); lp.frequency.exponentialRampToValueAtTime(long ? 190 : 240, t + d * 0.8)
    tone(c, lp, t, { type: 'sawtooth', f, det: -4, a: 0.004, h: d * 0.3, d, g: 0.27 * g }); tone(c, lp, t, { type: 'square', f, det: 5, a: 0.004, h: d * 0.3, d, g: 0.16 * g })
    tone(c, o, t, { f: n < 40 ? f : f / 2, a: 0.005, h: d * 0.3, d: d * 0.8, g: (long ? 0.13 : 0.17) * g })
  }
  _arp(t, n, s, g, rise, step) {
    const c = this.ctx, v = this.st.arpVoice, f = mtof(n), p = this._node(panner(c, step & 2 ? 0.35 : -0.35, this.pump), t + 1.2)
    p.connect(this.echo)
    if (v === 'mallet') { fm(c, p, t, { f, ratio: 4, index: 0.9, a: 0.0015, d: 0.24, md: 0.05, g: 0.13 * g }); return }
    if (v === 'keys') { fm(c, p, t, { f, ratio: 1, index: 1.3, a: 0.003, d: 0.9, g: 0.12 * g }); fm(c, p, t, { f, ratio: 14, index: 0.12, a: 0.001, d: 0.16, g: 0.05 * g }); return }
    if (v === 'chip') { tone(c, p, t, { type: 'square', f, a: 0.001, d: s * 0.9, g: 0.055 * g, lp: 2600 + rise * 1600 }); return }
    const lp = 700 + 2900 * this.song.bright * (0.3 + rise * 0.7)
    const q = filter(c, 'lowpass', lp, 3, p)
    q.frequency.setValueAtTime(lp, t); q.frequency.exponentialRampToValueAtTime(420, t + s * 1.5)
    tone(c, q, t, { type: 'sawtooth', f, a: 0.002, d: s * 1.5, g: 0.11 * g }); tone(c, q, t, { type: 'square', f, det: 7, a: 0.002, d: s * 1.4, g: 0.06 * g })
  }
  _pad(t, ch, len, g, open) {
    const c = this.ctx, lp = filter(c, 'lowpass', 700, 0.6), e = this._node(gain(c, 0, this.pump), t + len + 0.8)
    lp.connect(e); e.connect(this.hall)
    const peak = 0.05 * g, top = clamp(1900 * open * this.song.bright, 300, 5000)
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(peak, t + Math.min(0.22, len * 0.2)); e.gain.setValueAtTime(peak, t + len * 0.92); e.gain.setTargetAtTime(0.0001, t + len * 0.92, 0.12)
    lp.frequency.setValueAtTime(top * 0.55, t); lp.frequency.linearRampToValueAtTime(top, t + len * 0.55); lp.frequency.linearRampToValueAtTime(top * 0.6, t + len)
    const L = panner(c, -0.65, lp), R = panner(c, 0.65, lp)
    for (const n of ch) for (const [det, to] of [[-10, L], [9, R]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det; o.connect(to); o.start(t); o.stop(t + len + 0.7) }
  }
  _stab(t, ch, s) {
    const c = this.ctx, b = this._node(gain(c, 1, this.pump), t + 1.2); b.connect(this.hall)
    if (this.st.leadVoice === 'reed') { for (const n of ch) fm(c, b, t, { f: mtof(n), ratio: 1, index: 1.6, a: 0.004, d: 0.7, g: 0.05 }); return }
    const lp = filter(c, 'lowpass', 3600 * this.song.bright, 1, b)
    lp.frequency.setValueAtTime(700, t); lp.frequency.exponentialRampToValueAtTime(3600 * this.song.bright, t + 0.03); lp.frequency.exponentialRampToValueAtTime(600, t + s * 3)
    for (const n of ch) for (const d of [-8, 8]) tone(c, lp, t, { type: 'sawtooth', f: mtof(n), det: d, a: 0.005, h: s * 0.8, d: s * 1.6, g: 0.05 })
  }
  _lead(t, n, len, g, l) {
    const c = this.ctx, v = this.st.leadVoice, f = mtof(n), b = this._node(gain(c, 1, this.dry), t + Math.max(0.6, len * 1.4) + 0.6)
    b.connect(this.hall); b.connect(this.echo)
    if (v === 'bell') { fm(c, b, t, { f, ratio: 3, index: 1.5, a: 0.002, d: Math.max(0.5, len * 1.3), md: 0.3, g: 0.17 * g }); fm(c, b, t, { f: f * 2, ratio: 1, index: 0.6, a: 0.002, d: 0.35, g: 0.05 * g }); return }
    const until = t + Math.max(0.12, len * 0.95)
    if (v === 'guitar') {
      this.solo ||= this._amp(12, 0.17, 4200)
      const e = this._node(gain(c, 0, this.solo), until + 0.5), o = c.createOscillator(), vib = c.createOscillator(), depth = gain(c, 0, o.detune)
      e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(0.42 * g, t + 0.008); e.gain.setTargetAtTime(0.0001, until, 0.05)
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f * (l >= 4 ? 0.891 : 0.97), t); o.frequency.exponentialRampToValueAtTime(f, t + (l >= 4 ? 0.11 : 0.02))
      vib.frequency.value = 5.8; vib.connect(depth); depth.gain.setValueAtTime(0, t); if (l >= 4) depth.gain.linearRampToValueAtTime(26, t + Math.min(0.45, len))
      o.connect(e); for (const x of [o, vib]) { x.start(t); x.stop(until + 0.4) }
      return
    }
    if (v === 'vox') {
      // a robot choir: one buzzing tone through moving throat resonances
      const e = gain(c, 0, b), o = c.createOscillator(), sub = c.createOscillator(), to = (this.vowel = !this.vowel)
      e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(0.3 * g, t + 0.015); e.gain.setTargetAtTime(0.0001, until, 0.03)
      for (const [x, k, y] of [[to ? 700 : 320, 1, to ? 420 : 640], [to ? 1150 : 2100, 0.8, to ? 1900 : 1150], [2600, 0.45, 2500]]) { const q = filter(c, 'bandpass', x, 7, gain(c, k, e)); q.frequency.setValueAtTime(x, t); q.frequency.linearRampToValueAtTime(y, until); o.connect(q); sub.connect(q) }
      o.type = sub.type = 'sawtooth'; o.frequency.value = f / 2; sub.frequency.value = f / 4
      for (const x of [o, sub]) { x.start(t); x.stop(until + 0.25) }
      return
    }
    const reed = v === 'reed', e = gain(c, 0, b), lp = filter(c, 'lowpass', reed ? 1500 : 2600, reed ? 1.6 : 0.9, e), peak = (reed ? 0.17 : 0.12) * g
    const end = t + Math.max(0.09, len * 0.93)
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(peak, t + (reed ? 0.05 : 0.018)); e.gain.setValueAtTime(peak * 0.85, end - 0.01); e.gain.setTargetAtTime(0.0001, end, 0.045)
    lp.frequency.setValueAtTime(reed ? 850 : 1500, t); lp.frequency.linearRampToValueAtTime(reed ? 2100 : 3700, t + 0.09)
    const vib = c.createOscillator(), vg = gain(c, 0); vib.frequency.value = 5.4; vib.connect(vg)
    vg.gain.setValueAtTime(0, t); if (l >= 4) vg.gain.linearRampToValueAtTime(14, t + Math.min(0.5, len))
    const stop = end + 0.35
    for (const [type, det, a] of reed ? [['sawtooth', 0, 0.8], ['square', 6, 0.45]] : [['sawtooth', -8, 0.7], ['sawtooth', 8, 0.7], ['square', 0, 0.3]]) {
      const o = c.createOscillator(); o.type = type; o.detune.value = det; vg.connect(o.detune)
      o.frequency.setValueAtTime(f * (reed ? 0.955 : 0.985), t); o.frequency.exponentialRampToValueAtTime(f, t + (reed ? 0.06 : 0.03))
      o.connect(gain(c, a, lp)); o.start(t); o.stop(stop)
    }
    if (reed) hiss(c, e, t, { kind: 'pink', bp: 2300, q: 0.8, a: 0.03, d: Math.min(0.5, len), g: 0.2, r: this.r })
    vib.start(t); vib.stop(stop)
  }
  dispose() { for (const g of [this.out, ...this.sends]) g.disconnect(); for (const [, n] of this.trash) n.disconnect() }
}

// station dial with an off position; `tick` is called from a timer and keeps the schedule ahead.
// Stations run on the clock, so one that was left is further on when you come back to it.
export class Radio {
  constructor() { this.pos = Math.floor(Math.random() * STATIONS.length); this.powered = false; this.service = null; this.player = null; this.born = Date.now(); this.held = false; this.off = STATIONS.map(() => Math.floor(Math.random() * SONG_BARS * 4)) }
  // a service vehicle has no music, only its own channel
  get stationName() { return this.service ? this.labels?.[this.service] ?? this.service : STATIONS[this.pos]?.name ?? null }
  step(d) { const n = STATIONS.length + 1; this.pos = (this.pos + d + n) % n }
  tune(i) { this.pos = Number.isInteger(i) && i >= 0 && i < STATIONS.length ? i : STATIONS.length }
  bars(i) { return this.off[i] + Math.floor((Date.now() - this.born) / 1000 / (240 / STATIONS[i].bpm)) }
  attach(ctx, out) { this.ctx = ctx; this.out = out; this.fx = effects(ctx, out) }
  _drop(tc = 0.05) { const p = this.player; if (!p) return; this.player = null; p.fade(0, tc); setTimeout(() => p.dispose(), tc * 6000 + 200) }
  sync(delay = 0) {
    if (!this.ctx) return
    const st = this.powered && !this.service && !this.held ? STATIONS[this.pos] : null
    if (this.player && this.player.st === st) return
    this._drop()
    if (!st) return
    this.player = playerFor(this.ctx, this.out, st, { bar: this.bars(this.pos), fx: this.fx })
    this.player.time = this.ctx.currentTime + 0.05 + delay
    this.player.fade(1, 0.15)
  }
  tick(ahead) { this.player?.run(this.ctx.currentTime + ahead) }
}
