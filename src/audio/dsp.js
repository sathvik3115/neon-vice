// Shared synthesis helpers. Everything here works on any BaseAudioContext, live or offline.

export function rng(seed) {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)

export const RATE = 48000

export function makeBuffer(data, rate = RATE) {
  const ch = Array.isArray(data) ? data : [data]
  const b = new AudioBuffer({ numberOfChannels: ch.length, length: ch[0].length, sampleRate: rate })
  ch.forEach((d, i) => b.copyToChannel(d, i))
  return b
}

// buffers that are made once and stay: noise, rooms, engines, sirens
export const kept = { bytes: 0 }
export const keep = (b) => { kept.bytes += b.length * b.numberOfChannels * 4; return b }

let _noise = null
export function noises() {
  if (_noise) return _noise
  const n = RATE * 4, r = rng(1986)
  const white = new Float32Array(n), pink = new Float32Array(n), brown = new Float32Array(n)
  let b0 = 0, b1 = 0, b2 = 0, br = 0, slow = 0
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1
    white[i] = w
    b0 = 0.99765 * b0 + w * 0.0990460
    b1 = 0.96300 * b1 + w * 0.2965164
    b2 = 0.57000 * b2 + w * 1.0526913
    pink[i] = (b0 + b1 + b2 + w * 0.1848) * 0.21
    br = br * 0.996 + w * 0.06
    // take out what sits below hearing, it only eats headroom
    slow += (br - slow) * 0.0052
    brown[i] = br - slow
  }
  // crossfade the seams so the loops do not tick
  const f = 2400
  for (const d of [pink, brown]) for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[0] * k }
  _noise = { white: keep(makeBuffer(white)), pink: keep(makeBuffer(pink)), brown: keep(makeBuffer(brown)) }
  return _noise
}

const curves = new Map()
export function driveCurve(amount) {
  let c = curves.get(amount)
  if (!c) {
    c = new Float32Array(1025)
    const k = Math.tanh(amount)
    for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * amount) / k
    curves.set(amount, c)
  }
  return c
}

// linear up to `knee`, then bends towards a hard ceiling that is never crossed
export function ceilingCurve(knee = 0.72, ceil = 0.97) {
  const n = 4097, c = new Float32Array(n), room = ceil - knee
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 4, a = Math.abs(x)
    c[i] = Math.sign(x) * (a <= knee ? a : knee + room * Math.tanh((a - knee) / room))
  }
  return c
}

export function impulse(seconds, { decay = 3, pre = 0, lp = 0.35, gate = 0, seed = 7, slaps = [], rate = RATE } = {}) {
  const n = Math.floor(seconds * rate), r = rng(seed), step = RATE / rate
  const out = []
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(n), p = Math.floor(pre * rate)
    let y = 0
    for (let i = p; i < n; i++) {
      const t = (i - p) / (n - p)
      // the tail gets darker as it decays, a gated one stays bright and then stops dead
      const b = gate ? lp : lp * (1 - t * 0.75), k = step === 1 ? b : 1 - Math.pow(1 - b, step)
      y += ((r() * 2 - 1) - y) * k
      const e = gate ? (1 - t * (1 - gate)) * (t > 0.94 ? (1 - t) / 0.06 : 1) : Math.exp(-decay * 2.3 * t)
      d[i] = y * e
    }
    for (const [at, g] of slaps) {
      const s = Math.floor((at + (c ? 0.006 : 0)) * rate)
      for (let i = 0; i < 260 && s + i < n; i++) d[s + i] += (r() * 2 - 1) * g * (1 - i / 260)
    }
    let e = 0
    for (let i = 0; i < n; i++) e += d[i] * d[i]
    const s = 1 / Math.sqrt(e || 1)
    for (let i = 0; i < n; i++) d[i] *= s
    out.push(d)
  }
  return makeBuffer(out, rate)
}

export function gain(ctx, v, to) { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g }
export function filter(ctx, type, f, q, to) {
  const b = ctx.createBiquadFilter()
  b.type = type; b.frequency.value = Math.min(f, ctx.sampleRate * 0.49); if (q != null) b.Q.value = q
  if (to) b.connect(to)
  return b
}
export function shaper(ctx, amount, to) { const w = ctx.createWaveShaper(); w.curve = driveCurve(amount); if (to) w.connect(to); return w }
export function convolver(ctx, buf, to) { const c = ctx.createConvolver(); c.normalize = false; c.buffer = buf; if (to) c.connect(to); return c }
export function panner(ctx, v, to) {
  if (!ctx.createStereoPanner) return gain(ctx, 1, to)
  const p = ctx.createStereoPanner(); p.pan.value = v; if (to) p.connect(to); return p
}

const LOW = 0.0001
// attack, optional hold, then an exponential fall to silence over d seconds
export function env(param, t, { a = 0.002, h = 0, d = 0.1, g = 1 }) {
  param.setValueAtTime(LOW, t)
  param.linearRampToValueAtTime(g, t + a)
  if (h) param.setValueAtTime(g, t + a + h)
  param.exponentialRampToValueAtTime(LOW, t + a + h + d)
  return t + a + h + d
}

function sweep(param, t, from, to, time) {
  param.setValueAtTime(from, t)
  if (to != null && to !== from) param.exponentialRampToValueAtTime(to, t + time)
}

// one enveloped oscillator
export function tone(ctx, out, t, o) {
  const g = gain(ctx, 0, out), osc = ctx.createOscillator()
  osc.type = o.type || 'sine'
  const end = env(g.gain, t, o)
  sweep(osc.frequency, t, o.f, o.f2, o.ft ?? (end - t))
  if (o.det) osc.detune.value = o.det
  let head = osc
  if (o.lp) { const f = filter(ctx, 'lowpass', o.lp, o.q ?? 0.7); if (o.lp2) sweep(f.frequency, t, o.lp, o.lp2, o.lpt ?? (end - t)); osc.connect(f); head = f }
  head.connect(g)
  osc.onended = () => g.disconnect()
  osc.start(t); osc.stop(end + 0.01)
  return end
}

// one enveloped burst of filtered noise; o.r supplies the random start offset
export function hiss(ctx, out, t, o) {
  const g = gain(ctx, 0, out), src = ctx.createBufferSource()
  src.buffer = noises()[o.kind || 'white']; src.loop = true
  if (o.rate) src.playbackRate.value = o.rate
  const end = env(g.gain, t, o)
  let head = src
  const stage = (type, f, f2, q) => {
    const b = filter(ctx, type, f, q); sweep(b.frequency, t, f, f2, o.ft ?? (end - t)); head.connect(b); head = b
  }
  if (o.hp) stage('highpass', o.hp, o.hp2, o.hq ?? 0.7)
  if (o.bp) stage('bandpass', o.bp, o.bp2, o.q ?? 0.8)
  if (o.lp) stage('lowpass', o.lp, o.lp2, o.lq ?? 0.7)
  head.connect(g)
  src.onended = () => g.disconnect()
  src.start(t, (o.r ? o.r() : 0.37) * 3); src.stop(end + 0.01)
  return end
}

// two-operator FM, for bells, keys and slap bass
export function fm(ctx, out, t, o) {
  const g = gain(ctx, 0, out), c = ctx.createOscillator(), m = ctx.createOscillator(), mg = gain(ctx, 0, c.frequency)
  const end = env(g.gain, t, o)
  c.frequency.value = o.f; m.frequency.value = o.f * o.ratio
  mg.gain.setValueAtTime(o.f * o.index, t)
  mg.gain.exponentialRampToValueAtTime(o.f * o.index * (o.indexEnd ?? 0.03) + 0.001, t + (o.md ?? (end - t) * 0.6))
  m.connect(mg); c.connect(g)
  c.onended = () => g.disconnect()
  c.start(t); m.start(t); c.stop(end + 0.01); m.stop(end + 0.01)
  return end
}

// AudioParam wrapper that only schedules when the target really moved
export class Glide {
  constructor(param, v = param.value) { this.p = param; this.v = v; param.value = v }
  to(v, now, tc = 0.05) {
    if (!Number.isFinite(v)) return
    if (Math.abs(v - this.v) <= Math.abs(this.v) * 0.004 + 1e-5) return
    this.v = v
    this.p.setTargetAtTime(v, now, tc)
  }
}
