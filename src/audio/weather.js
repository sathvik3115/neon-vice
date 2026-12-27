// Rain and wind, driven by game.weather. Rain has four layers: hiss, body, single drops and roof patter.
import { clamp, lerp, gain, filter, noises, Glide } from './dsp.js'

const UP = { x: 0, y: 1, z: 0 }
// rain on what lies there, by SURF number: [hiss, body, single drops, brightness]; 255 the sea
const FALL = { 0: [1, 1, 1, 1], 1: [1, 1, 1, 1], 2: [1.1, 0.95, 1.15, 1.05], 3: [0.5, 1.05, 0.35, 0.55], 4: [0.45, 0.85, 0.2, 0.5], 5: [0.6, 1, 0.45, 0.6], 6: [1.25, 0.9, 0.6, 1], 7: [1, 1, 1, 1], 255: [1.35, 0.8, 0.25, 0.95] }
const num = (v) => (Number.isFinite(v) ? v : 0)

export class WeatherBed {
  constructor(ctx, outside, near) {
    const N = noises(), t = ctx.currentTime
    this.ctx = ctx; this.srcs = []; this.hit = {}; this.probe = 0; this.cover = 0; this.low = 0
    this.rain = 0; this.wet = 0; this.wind = 0; this.flutter = 0; this.ft = 0
    const src = (buf, to, off) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(to); s.start(t, off); this.srcs.push(s) }
    const layer = (out) => { const g = gain(ctx, 0, out); return [g, new Glide(g.gain, 0)] }
    this.veil = filter(ctx, 'lowpass', 9000, 0.4, outside); this.fVeil = new Glide(this.veil.frequency, 9000)
    let g;
    [g, this.gHiss] = layer(this.veil); src(N.white, filter(ctx, 'highpass', 2100, 0.5, g), 0.4);
    [g, this.gBody] = layer(this.veil); src(N.pink, filter(ctx, 'bandpass', 780, 0.35, g), 1.3);
    [this.drops, this.gDrops] = layer(this.veil);
    [this.roof, this.gRoof] = layer(near);
    [g, this.gWind] = layer(outside); this.air = filter(ctx, 'bandpass', 320, 0.55, g); this.fWind = new Glide(this.air.frequency, 320); src(N.pink, this.air, 2.2);
    [g, this.gHowl] = layer(outside); this.pipe = filter(ctx, 'bandpass', 560, 11, g); this.fHowl = new Glide(this.pipe.frequency, 560); src(N.pink, this.pipe, 0.9);
    [g, this.gLeaf] = layer(outside); src(N.white, filter(ctx, 'bandpass', 4600, 0.5, g), 1.6)
  }
  addLoop(which, buf) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(this[which]); s.start(); this.srcs.push(s); (this.wetLoops ||= []).push(s) }
  dropLoops() { for (const s of this.wetLoops || []) { try { s.stop() } catch (e) { /* already stopped */ } s.disconnect(); this.srcs.splice(this.srcs.indexOf(s), 1) } this.wetLoops = null }

  // trees: 0 none near to 1 among them
  update(dt, game, L, now, inCar, indoors, trees = 0.4) {
    const w = game.weather, v = w?.wind
    this.rain = clamp(num(w?.rain), 0, 1); this.wet = clamp(num(w?.wetness), 0, 1)
    this.wind = typeof v === 'number' ? num(v) : v ? Math.hypot(num(v.x), num(v.z)) : 0
    this.probe -= dt
    if (this.probe <= 0) {
      this.probe = 0.4
      const hit = game.world?.raycast ? game.world.raycast(L, UP, 40, this.hit) : null
      this.cover = hit ? 1 : 0; this.low = hit && hit.distance < 7 ? 1 : 0
      this.on = FALL[game.nav?.surfAt?.(L.x, L.z)] || FALL[1]
    }
    const cover = indoors || this.cover, r = this.rain, open = inCar ? 0.34 : cover ? 0.5 : 1, [fh, fb, fd, fl] = this.on || FALL[1]
    // stone and tar spit, grass and sand swallow, the sea seethes
    this.gHiss.to(Math.pow(r, 1.4) * 0.085 * open * fh, now, 0.6); this.gBody.to(Math.pow(r, 1.7) * 0.23 * open * fb, now, 0.6)
    // single drops stand out in light rain and drown in a downpour
    this.gDrops.to(Math.sqrt(r) * (1 - r * 0.55) * 0.13 * open * fd, now, 0.6)
    this.gRoof.to(Math.pow(r, 0.9) * (inCar ? 0.17 : cover && (this.low || indoors) ? 0.1 : 0), now, 0.25)
    this.fVeil.to(inCar ? 1100 : cover ? 2400 : lerp(6500, 12000, r) * fl, now, 0.4)
    // gusts come with the weather; add a faster unsteadiness of our own
    this.ft -= dt; if (this.ft <= 0) { this.ft = 0.25 + Math.random() * 0.7; this.flutter = Math.random() }
    const high = 1 + clamp((L.y - 8) / 70, 0, 0.8), u = clamp((this.wind - 2.2) / 13, 0, 1.2) * high, shut = inCar ? 0.3 : cover ? 0.45 : 1
    this.gWind.to(Math.pow(u, 1.35) * (0.75 + this.flutter * 0.5) * 0.22 * shut, now, 0.35); this.fWind.to(230 + this.wind * 34 + this.flutter * 120, now, 0.4)
    this.gHowl.to(clamp((this.wind - 8) / 10, 0, 1) * (0.4 + this.flutter * 0.6) * 0.25 * shut, now, 0.5); this.fHowl.to(430 + this.wind * 16 + this.flutter * 190, now, 0.7)
    this.gLeaf.to(u * (0.4 + this.flutter * 0.6) * 0.035 * (0.25 + trees * 1.9) * shut, now, 0.3)
  }
  silence(now) { for (const g of [this.gHiss, this.gBody, this.gDrops, this.gRoof, this.gWind, this.gHowl, this.gLeaf]) g.to(0, now, 0.15) }
}
