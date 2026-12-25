// How a place sounds, and the club: a bed from the radio voices that opens up as you walk in.
import { clamp, gain, filter, panner, Glide } from './dsp.js'
import { StationPlayer, effects } from './radio.js'

// small, large: reverb sends. out, wall: level and low-pass of everything beyond `reach` metres. under: low-pass on the lot.
export const PLACES = {
  street: { small: 0, large: 0, out: 1, wall: 0, reach: Infinity },
  interior: { small: 0.3, large: 0, out: 0.4, wall: 620, reach: 16, indoors: 1 },
  hall: { small: 0.05, large: 0.34, out: 0.3, wall: 520, reach: 55, indoors: 1 },
  club: { small: 0.1, large: 0.12, out: 0.16, wall: 280, reach: 30, indoors: 1 },
  underwater: { small: 0, large: 0.16, out: 0.5, wall: 0, under: 430, reach: Infinity },
}

const CLUB = {
  name: 'club', seed: 1986, bpm: 122, spread: 3, root: 43, keys: [0, 3, -2, 5], scale: [0, 2, 3, 5, 7, 8, 10], seventh: 0, swing: 0, level: 1,
  verse: [[0, 0, 5, 6], [0, 5, 0, 6]], chorus: [[5, 6, 0, 0], [0, 2, 5, 6]], bridge: [[3, 3, 5, 6]],
  kick: ['x...x...x...x...'], snare: ['....x.......x...'], hat: ['..x...x...x...x.', 'x.xxx.xxx.xxx.xx'], open: ['..o...o...o...o.'],
  bass: ['..x...x...x..xx.', '.xxx.xxx.xxx.xxx'], bassVoice: 'pulse', octave: [0, 0, 12, 0], arpVoice: 'saw', arpRate: 1, leadVoice: 'saw', extra: 'latin',
  form: [
    { id: 'a', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 1, open: 1, bass: 1 }, { id: 'b', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, arp: 0.8, extra: 1 },
    { id: 'c', bars: 8, prog: 'chorus', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, pad: 0.8, stab: 1, extra: 1 }, { id: 'd', bars: 8, prog: 'chorus', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, arp: 0.7, pad: 0.8, lead: 0.7, extra: 1 },
    { id: 'break', bars: 4, prog: 'bridge', hat: 0.6, pad: 1, arp: 1, build: 1 },
  ],
}

export class Club {
  constructor(ctx, out) {
    this.pan = panner(ctx, 0, out); this.gPan = this.pan.pan ? new Glide(this.pan.pan, 0) : null
    const vol = gain(ctx, 0, this.pan); this.vol = new Glide(vol.gain, 0)
    this.lp = filter(ctx, 'lowpass', 160, 0.7, filter(ctx, 'lowpass', 20000, 0.5, vol)); this.cut = new Glide(this.lp.frequency, 160)
    this.ctx = ctx; this.fx = effects(ctx, this.lp); this.player = null; this.idle = 0
  }
  // open 0 (through the wall) to 1 (on the floor)
  update(dt, vol, open, pan, now) {
    if (vol > 0.003) {
      this.idle = 0
      if (!this.player) { this.player = new StationPlayer(this.ctx, this.lp, CLUB, { bar: Math.floor(Math.random() * 60), fx: this.fx }); this.player.fade(1, 0.2) }
    } else if (this.player && (this.idle += dt) > 1.5) { this.player.dispose(); this.player = null }
    this.vol.to(vol, now, 0.2); this.cut.to(130 * Math.pow(120, clamp(open, 0, 1)), now, 0.25); this.gPan?.to(pan, now, 0.15)
  }
  tick(ahead) { this.player?.run(this.ctx.currentTime + ahead) }
}
