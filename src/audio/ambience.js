// City bed, surf, crickets, gulls and a low pulse while the player is wanted.
import { RATE, rng, clamp, makeBuffer, gain, filter, panner, noises, Glide } from './dsp.js'

let _crickets = null
export function crickets() {
  if (_crickets) return _crickets
  const n = RATE * 4, chans = [new Float32Array(n), new Float32Array(n)], r = rng(77)
  // each insect: bursts of short pulses, a whole number of bursts per loop
  for (let c = 0; c < 7; c++) {
    const f = 3900 + r() * 1100, per = 4 / (4 + Math.floor(r() * 5)), pulses = 3 + Math.floor(r() * 2), pan = r(), g = 0.25 + r() * 0.75, off = r() * per
    for (let t0 = 0; t0 < 4 - 1e-6; t0 += per) for (let p = 0; p < pulses; p++) {
      const s = Math.floor((t0 + off + p * 0.034) * RATE), len = Math.floor(0.021 * RATE)
      for (let i = 0; i < len; i++) {
        const v = Math.sin((6.283185 * f * i) / RATE) * Math.sin((Math.PI * i) / len) ** 2 * g, k = (s + i) % n
        chans[0][k] += v * Math.cos(pan * 1.5708); chans[1][k] += v * Math.sin(pan * 1.5708)
      }
    }
  }
  return (_crickets = makeBuffer(chans))
}

const RING = []
for (const [d, w] of [[14, 1], [38, 0.8], [75, 0.5], [120, 0.28]]) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + d; RING.push([Math.sin(a) * d, Math.cos(a) * d, w]) }
const TOTAL = RING.reduce((s, p) => s + p[2], 0)

export class Ambience {
  constructor(ctx, out, { playGull } = {}) {
    const N = noises(), t = ctx.currentTime
    this.ctx = ctx; this.playGull = playGull; this.srcs = []; this.sea = 0; this.sx = 0; this.sz = 0; this.probe = 0; this.gull = 5
    const src = (buf, to, off = 0, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(t, off); this.srcs.push(s); return s }
    const lfo = (f, depth, to) => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain(ctx, depth, to)); o.start(t); this.srcs.push(o) }
    // city: distant traffic rumble and a soft mid wash that breathes
    this.city = gain(ctx, 0, out); this.gCity = new Glide(this.city.gain, 0)
    src(N.brown, filter(ctx, 'lowpass', 210, 0.6, gain(ctx, 1, this.city)), 0.2)
    const wash = gain(ctx, 0.2, this.city); lfo(0.063, 0.09, wash.gain); lfo(0.17, 0.05, wash.gain)
    src(N.pink, filter(ctx, 'bandpass', 480, 0.5, wash), 1.7, 0.8)
    // sea: two sets of waves with unrelated periods, brighter as they break
    this.seaPan = panner(ctx, 0, out); this.gPan = this.seaPan.pan ? new Glide(this.seaPan.pan, 0) : null
    this.waves = gain(ctx, 0, this.seaPan); this.gSea = new Glide(this.waves.gain, 0)
    for (const [per, off, g] of [[7.3, 0.9, 0.55], [11.6, 2.4, 0.45]]) {
      const amp = gain(ctx, g * 0.55, this.waves), f = filter(ctx, 'lowpass', 900, 0.4, amp)
      lfo(1 / per, g * 0.42, amp.gain); lfo(1 / per, 520, f.frequency)
      src(N.pink, f, off)
    }
    src(N.brown, filter(ctx, 'lowpass', 150, 0.6, gain(ctx, 0.5, this.waves)), 3)
    this.bugs = gain(ctx, 0, out); this.gBugs = new Glide(this.bugs.gain, 0)
    src(crickets(), this.bugs)
    // wanted: muted low pulse, faster with each star
    this.heat = gain(ctx, 0, out); this.gHeat = new Glide(this.heat.gain, 0)
    const pulse = gain(ctx, 0.5, this.heat), low = filter(ctx, 'lowpass', 190, 2, pulse)
    this.beat = ctx.createOscillator(); this.beat.type = 'sine'; this.beat.frequency.value = 2; this.beat.connect(gain(ctx, 0.5, pulse.gain)); this.beat.start(t); this.srcs.push(this.beat)
    this.gBeat = new Glide(this.beat.frequency, 2)
    for (const f of [55, 55.6, 82.4]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(low); o.start(t); this.srcs.push(o) }
  }
  update(dt, game, L, now, inCar) {
    this.probe -= dt
    if (this.probe <= 0 && game.nav?.surfAt) {
      this.probe = 0.25
      let w = 0, x = 0, z = 0
      for (const [ox, oz, k] of RING) if (game.nav.surfAt(L.x + ox, L.z + oz) === 255) { w += k; const d = Math.hypot(ox, oz); x += (ox / d) * k; z += (oz / d) * k }
      this.sea = clamp((w / TOTAL) * 1.9, 0, 1) * clamp(1.25 - Math.max(0, L.y) / 90, 0.25, 1)
      this.sx = x / (w || 1); this.sz = z / (w || 1)
    }
    const night = game.sky?.night > 0.5 ? 1 : 0, quiet = inCar ? 0.45 : 1
    this.gCity.to(0.12 * quiet * (1 - this.sea * 0.45) * (night ? 0.75 : 1), now, 0.8)
    this.gSea.to(Math.pow(this.sea, 1.2) * 0.3 * quiet, now, 0.6)
    this.gPan?.to(clamp(this.sx * L.rx + this.sz * L.rz, -1, 1) * 0.7, now, 0.25)
    this.gBugs.to(night * 0.035 * quiet * (1 - this.sea * 0.5), now, 1.2)
    const w = game.player?.wanted || 0
    this.gHeat.to(w >= 2 ? 0.016 + w * 0.009 : 0, now, 0.8); this.gBeat.to(1.5 + w * 0.35, now, 0.5)
    this.gull -= dt
    if (this.gull <= 0) {
      this.gull = 5 + Math.random() * 14
      if (!night && this.sea > 0.18) {
        const a = Math.random() * 6.2832, d = 14 + Math.random() * 40
        this.playGull?.({ x: L.x + Math.sin(a) * d, y: L.y + 12, z: L.z + Math.cos(a) * d })
      }
    }
  }
  silence(now) { for (const g of [this.gCity, this.gSea, this.gBugs, this.gHeat]) g.to(0, now, 0.15) }
  dispose() { for (const s of this.srcs) { try { s.stop() } catch (e) { /* already stopped */ } } }
}
