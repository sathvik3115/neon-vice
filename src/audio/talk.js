// The talk station: a host, callers down a bad line, adverts over a cheap tune and a jingle, all in invented speech.
import { rng, mtof, gain, filter, shaper, panner, tone, hiss, fm } from './dsp.js'
import { brass } from './parts.js'
import { speak, speaker } from './voices.js'

// twelve seconds of clock stand for one `bar`, see Radio.bars
export const TALK = { name: 'Bay Talk 1340', talk: 1, seed: 1340, bpm: 20, level: 0.44 }

export class TalkPlayer {
  constructor(ctx, out, station, { bar = 0 } = {}) {
    this.ctx = ctx; this.st = station; this.song = { bpm: station.bpm }; this.time = null; this.trash = []; this.queue = []
    this.r = rng(station.seed + bar * 977); this.turn = bar % 5
    // a different host every hour of clock
    this.host = { ...speaker(2 * (Math.floor(bar / 300) % 12)), breath: 0.03, rough: 0.15, speed: 1.02 }
    this.out = gain(ctx, 0.0001, out)
    const band = filter(ctx, 'highpass', 110, 0.7, filter(ctx, 'lowpass', 5200, 0.7, gain(ctx, station.level, this.out)))
    this.desk = filter(ctx, 'peaking', 190, 0.8, band); this.desk.gain.value = 4
    this.line = filter(ctx, 'highpass', 480, 0.9, shaper(ctx, 2.6, filter(ctx, 'lowpass', 2500, 0.9, gain(ctx, 0.6, band))))
    this.bed = gain(ctx, 1, band)
  }
  fade(v, tc = 0.12) { const t = this.ctx.currentTime, g = this.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(Math.max(v, 0.00001), t, tc) }
  _at(out, until) { const n = gain(this.ctx, 1, out); this.trash.push([until, n]); return n }

  // each entry plays from the time it is given and returns when the next may begin
  _plan() {
    const r = this.r, q = this.queue, host = this.host, say = (who, kind, to, gap) => q.push((t) => speak(this.ctx, this._at(to, t + 6), t, r, who, kind) + gap)
    const talk = (who, to, n) => { for (let i = 0; i < n; i++) say(who, r() < 0.12 ? 'laugh' : 'chat', to, 0.06 + r() * r() * 0.55) }
    switch (this.turn++ % 5) {
      case 0: q.push((t) => this._jingle(t)); say(host, 'greet', this.desk, 0.15); talk(host, this.desk, 4); break
      case 1: { const guest = { ...speaker(Math.floor(r() * 24)), breath: 0 }; q.push((t) => { tone(this.ctx, this._at(this.line, t + 2), t, { f: 440, a: 0.01, h: 0.12, d: 0.05, g: 0.3 }); return t + 0.3 }); for (let i = 0; i < 3; i++) { talk(guest, this.line, 1 + Math.floor(r() * 3)); talk(host, this.desk, 1 + Math.floor(r() * 2)) } say(guest, r() < 0.5 ? 'angry' : 'laugh', this.line, 0.2); break }
      case 2: { const pitch = { ...speaker(1 + 2 * Math.floor(r() * 12)), breath: 0.05, speed: 1.14 }; q.push((t) => this._advert(t, 7.2)); talk(pitch, this.desk, 4); say(pitch, 'cheer', this.desk, 0.7); break }
      case 3: talk(host, this.desk, 6); break
      default: { const other = { ...speaker(1 + 2 * Math.floor(r() * 12)), breath: 0.04 }; for (let i = 0; i < 4; i++) { talk(host, this.desk, 1); talk(other, this.desk, 1 + Math.floor(r() * 2)) } }
    }
  }
  run(until) {
    const now = this.ctx.currentTime
    if (this.time === null || this.time < now - 0.02) this.time = now + 0.05
    if (this.trash.length) this.trash = this.trash.filter(([at, n]) => at > now || n.disconnect())
    for (let guard = 0; this.time < until && guard < 40; guard++) { if (!this.queue.length) this._plan(); this.time = this.queue.shift()(this.time) }
  }
  _jingle(t) {
    const c = this.ctx, o = this._at(this.bed, t + 5)
    ;[[0, [60, 64, 67]], [0.22, [62, 65, 69]], [0.44, [64, 67, 72]]].forEach(([at, n], i) => brass(c, o, t + at, n, { h: i === 2 ? 0.3 : 0.05, d: i === 2 ? 0.7 : 0.12, g: 0.13, lp: 3400 }))
    ;[84, 79, 76, 88].forEach((n, i) => fm(c, o, t + 0.5 + i * 0.12, { f: mtof(n), ratio: 3, index: 0.8, a: 0.002, d: 0.6, g: 0.16 }))
    return t + 1.5
  }
  _advert(t, len) {
    const c = this.ctx, o = this._at(this.bed, t + len + 3), pan = [-0.4, 0.4].map((p) => panner(c, p, o)), q = 0.25
    for (let i = 0; i * q < len; i++) {
      const at = t + i * q, root = [48, 45, 41, 43][Math.floor(i / 8) % 4], ch = [0, 4, 7, 12]
      if (i % 2 === 0) tone(c, o, at, { type: 'triangle', f: mtof(root), a: 0.004, d: 0.2, g: 0.16 })
      fm(c, pan[i & 1], at, { f: mtof(root + 24 + ch[(i * 3) % 4]), ratio: 2, index: 0.7, a: 0.002, d: 0.22, g: 0.06 })
      hiss(c, o, at, { hp: 6000, a: 0.001, d: 0.03, g: i % 2 ? 0.07 : 0.03, r: this.r })
    }
    return t + 0.6
  }
  dispose() { this.out.disconnect(); for (const [, n] of this.trash) n.disconnect() }
}
