// City bed, surf, crickets, gulls, distant traffic and the murmur of a crowd.
import { rng, clamp, makeBuffer, gain, filter, panner, noises, Glide, keep } from './dsp.js'

const RATE = 32000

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
  return (_crickets = keep(makeBuffer(chans, RATE)))
}

const RING = []
for (const [d, w] of [[14, 1], [38, 0.8], [75, 0.5], [120, 0.28]]) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + d; RING.push([Math.sin(a) * d, Math.cos(a) * d, w]) }
const TOTAL = RING.reduce((s, p) => s + p[2], 0)

// how busy the streets are around the clock: dead at four, two rush hours, late bars
const HOURS = [0.62, 0.48, 0.34, 0.24, 0.2, 0.28, 0.5, 0.82, 1, 0.92, 0.85, 0.9, 1, 0.98, 0.92, 0.92, 0.98, 1.08, 1.1, 1.05, 1, 0.98, 0.9, 0.78]
export const busy = (h) => { if (!Number.isFinite(h)) return 1; const x = ((h % 24) + 24) % 24, i = Math.floor(x); return HOURS[i] + (HOURS[(i + 1) % 24] - HOURS[i]) * (x - i) }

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
    // steady wash of cars beyond the three that have their own engine
    this.roads = panner(ctx, 0, out); this.pRoads = this.roads.pan ? new Glide(this.roads.pan, 0) : null
    const road = gain(ctx, 0, this.roads); this.gRoads = new Glide(road.gain, 0)
    this.roadIn = filter(ctx, 'bandpass', 420, 0.4, road); this.fRoads = new Glide(this.roadIn.frequency, 420)
    src(N.pink, this.roadIn, 3.1, 0.9); src(N.brown, filter(ctx, 'lowpass', 160, 0.6, gain(ctx, 0.6, road)), 1.9)
    this.folk = panner(ctx, 0, out); this.pFolk = this.folk.pan ? new Glide(this.folk.pan, 0) : null
    this.people = gain(ctx, 0, this.folk); this.gFolk = new Glide(this.people.gain, 0)
    this.scan = 0; this.traffic = 0; this.crowd = 0; this.tx = this.tz = this.cx = this.cz = 0
  }
  // looping buffers that are rendered in the background arrive here when ready
  addMurmur(buf) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(this.people); s.start(); this.srcs.push(s) }
  _count(game, L, mine) {
    let s = 0, x = 0, z = 0
    for (const v of game.vehicles?.list || []) {
      if (v === mine || !v?.pos || v.wrecked || !(Math.abs(v.speed) > 2)) continue
      const dx = v.pos.x - L.x, dz = v.pos.z - L.z, d = Math.sqrt(dx * dx + dz * dz)
      if (d < 85) { const w = 1 - d / 85; s += w; x += (dx / (d + 4)) * w; z += (dz / (d + 4)) * w }
    }
    this.traffic = s; this.tx = x / (s || 1); this.tz = z / (s || 1)
    s = x = z = 0
    for (const n of game.npcs?.list || []) {
      if (!n?.pos || n.alive === false || n.vehicle) continue
      const dx = n.pos.x - L.x, dz = n.pos.z - L.z, d = Math.sqrt(dx * dx + dz * dz)
      // rooms hang high above their front door: whoever is on another level is not in this crowd
      if (d < 34 && !(Math.abs((n.pos.y || 0) - L.y) > 14)) { const w = 1 / (1 + (d / 9) * (d / 9)); s += w; x += (dx / (d + 3)) * w; z += (dz / (d + 3)) * w }
    }
    this.crowd = s; this.cx = x / (s || 1); this.cz = z / (s || 1)
  }
  update(dt, game, L, now, mine, rain = 0, wet = 0) {
    const inCar = !!mine
    this.probe -= dt
    if (this.probe <= 0 && game.nav?.surfAt) {
      this.probe = 0.25
      let w = 0, x = 0, z = 0
      for (const [ox, oz, k] of RING) if (game.nav.surfAt(L.x + ox, L.z + oz) === 255) { w += k; const d = Math.hypot(ox, oz); x += (ox / d) * k; z += (oz / d) * k }
      this.sea = clamp((w / TOTAL) * 1.9, 0, 1) * clamp(1.25 - Math.max(0, L.y) / 90, 0.25, 1)
      this.sx = x / (w || 1); this.sz = z / (w || 1)
    }
    const life = busy(game.sky?.hour), night = game.sky?.night > 0.5 ? 1 : 0, quiet = inCar ? 0.45 : 1
    this.gCity.to(0.12 * quiet * (1 - this.sea * 0.45) * (0.55 + life * 0.45), now, 0.8)
    this.gSea.to(Math.pow(this.sea, 1.2) * 0.3 * quiet, now, 0.6)
    this.gPan?.to(clamp(this.sx * L.rx + this.sz * L.rz, -1, 1) * 0.7, now, 0.25)
    this.gBugs.to(night * 0.035 * quiet * (1 - this.sea * 0.5) * Math.max(0, 1 - rain * 3), now, 1.2)
    this.scan -= dt
    if (this.scan <= 0) { this.scan = 0.3; this._count(game, L, mine) }
    this.gRoads.to((1 - Math.exp(-this.traffic / 3.2)) * 0.24 * quiet, now, 0.7); this.fRoads.to(420 + wet * 900, now, 1)
    this.pRoads?.to(clamp(this.tx * L.rx + this.tz * L.rz, -1, 1) * 0.6, now, 0.4)
    // one or two people are not a crowd
    this.gFolk.to((1 - Math.exp(-Math.max(0, this.crowd - 0.8) / 3.5)) * 0.2 * quiet * (0.6 + life * 0.4), now, 0.7)
    this.pFolk?.to(clamp(this.cx * L.rx + this.cz * L.rz, -1, 1) * 0.5, now, 0.4)
    this.gull -= dt
    if (this.gull <= 0) {
      this.gull = 5 + Math.random() * 14
      if (!night && this.sea > 0.18 && rain < 0.3) {
        const a = Math.random() * 6.2832, d = 14 + Math.random() * 40
        this.playGull?.({ x: L.x + Math.sin(a) * d, y: L.y + 12, z: L.z + Math.cos(a) * d })
      }
    }
  }
  silence(now) { for (const g of [this.gCity, this.gSea, this.gBugs, this.gRoads, this.gFolk]) g.to(0, now, 0.15) }
  dispose() { for (const s of this.srcs) { try { s.stop() } catch (e) { /* already stopped */ } } }
}
