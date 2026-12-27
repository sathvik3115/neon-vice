// How a place sounds, and the club: a bed from the radio voices that opens up as you walk in.
import { clamp, gain, filter, panner, Glide } from './dsp.js'
import { StationPlayer, effects } from './radio.js'

// small, large: reverb sends. out, wall: level and low-pass of everything beyond `reach` metres. under: low-pass on the lot.
// floor: what steps sound like where the ground says nothing. bed: held sounds with their level.
// door: what its front door is made of. secs: length of the echo, otherwise from size and floor (mixer.js).
// spots: [sound, shortest and longest pause in seconds, volume], placed somewhere across the room.
const room = (o) => ({ small: 0.3, large: 0, out: 0.34, wall: 580, reach: 16, indoors: 1, floor: 'wood', ...o })
export const PLACES = {
  street: { small: 0, large: 0, out: 1, wall: 0, reach: Infinity },
  // outdoors, but under something with walls near: an underpass, a car park, an arcade
  cover: { small: 0.1, large: 0.16, out: 1, wall: 0, reach: Infinity, floor: null, secs: 1.3 },
  interior: room({}),
  hall: { small: 0.05, large: 0.34, out: 0.3, wall: 520, reach: 55, indoors: 1, floor: 'tile' },
  club: { small: 0.1, large: 0.12, out: 0.16, wall: 280, reach: 30, indoors: 1, floor: 'wood', spots: [['crowdCheer', 25, 60, 0.4], ['spot:glasses', 5, 14, 0.7]] },
  underwater: { small: 0, large: 0.16, out: 0.5, wall: 0, under: 430, reach: Infinity },
  bank: room({ door: 'glass', small: 0.04, large: 0.36, out: 0.22, wall: 480, reach: 40, floor: 'tile', bed: [['bed:vent', 0.8]], spots: [['spot:stamp', 5, 14, 0.7], ['spot:typing', 6, 15, 0.6], ['phoneRing', 45, 110, 0.35]] }),
  policeStation: room({ door: 'metal', small: 0.1, large: 0.2, out: 0.24, wall: 480, reach: 34, floor: 'tile', bed: [['bed:lamps', 1]], spots: [['spot:typing', 4, 10, 0.9], ['phoneRing', 25, 60, 0.45], ['radio', 14, 35, 0.4], ['spot:stamp', 12, 30, 0.5]] }),
  hospital: room({ door: 'glass', small: 0.14, large: 0.14, out: 0.2, wall: 440, reach: 34, floor: 'tile', bed: [['bed:ward', 1]], spots: [['spot:tannoy', 35, 80, 0.7], ['phoneRing', 50, 120, 0.3]] }),
  gym: room({ door: 'metal', small: 0.2, large: 0.12, out: 0.3, wall: 560, reach: 30, floor: 'wood', bed: [['bed:gym', 1]], spots: [['spot:weights', 3, 9, 0.8], ['spot:grunt', 9, 22, 0.5]] }),
  diner: room({ door: 'glass', small: 0.24, out: 0.42, wall: 760, reach: 22, floor: 'tile', bed: [['bed:kitchen', 1], ['bed:fridge', 0.5]], spots: [['spot:dishes', 4, 11, 0.8], ['spot:glasses', 9, 22, 0.5], ['spot:bell', 25, 60, 0.7]] }),
  cafe: room({ door: 'glass', small: 0.26, out: 0.46, wall: 820, reach: 20, floor: 'tile', bed: [['bed:fridge', 0.7]], spots: [['spot:steam', 14, 32, 0.9], ['spot:dishes', 5, 14, 0.7]] }),
  bar: room({ small: 0.22, out: 0.3, wall: 520, reach: 22, bed: [['bed:fridge', 0.7]], spots: [['spot:glasses', 3, 9, 1], ['bark', 14, 34, 0.7]] }),
  supermarket: room({ door: 'glass', small: 0.1, large: 0.16, out: 0.26, wall: 520, reach: 36, floor: 'tile', bed: [['bed:lamps', 0.7], ['bed:muzak', 0.7]], spots: [['spot:tannoy', 28, 70, 1], ['till', 8, 20, 0.35]] }),
  garage: room({ door: 'metal', small: 0.16, large: 0.16, out: 0.45, wall: 900, reach: 30, floor: null, bed: [['bed:lamps', 0.9]], spots: [['spot:tools', 5, 15, 0.9], ['radio', 40, 90, 0.15]] }),
  gunshop: room({ door: 'metal', small: 0.26, out: 0.34, bed: [['bed:lamps', 0.6]], spots: [['shell', 14, 40, 1]] }),
  clothes: room({ door: 'glass', small: 0.16, out: 0.3, reach: 24, floor: 'carpet', bed: [['bed:vent', 0.5], ['bed:muzak', 0.55]], spots: [['spot:hangers', 6, 16, 0.9], ['till', 25, 60, 0.3]] }),
  office: room({ door: 'glass', small: 0.14, out: 0.2, wall: 460, reach: 30, floor: 'carpet', bed: [['bed:vent', 1]], spots: [['spot:typing', 2, 7, 0.9], ['phoneRing', 18, 45, 0.4]] }),
  hotel: room({ door: 'glass', small: 0.08, large: 0.2, out: 0.24, wall: 480, reach: 34, floor: 'carpet', bed: [['bed:vent', 0.6], ['bed:muzak', 0.5]], spots: [['spot:bell', 30, 80, 1], ['phoneRing', 40, 100, 0.3]] }),
  mall: room({ door: 'glass', small: 0.03, large: 0.34, out: 0.2, wall: 460, reach: 60, floor: 'tile', bed: [['bed:mall', 1], ['bed:muzak', 0.35]], spots: [['spot:tannoy', 30, 75, 0.7], ['till', 14, 34, 0.25], ['spot:dishes', 12, 30, 0.35]] }),
  mallSmall: room({ door: 'glass', small: 0.08, large: 0.24, out: 0.26, wall: 520, reach: 42, floor: 'tile', bed: [['bed:mall', 0.6], ['bed:muzak', 0.4]], spots: [['till', 12, 30, 0.3], ['spot:hangers', 14, 34, 0.4], ['spot:bell', 40, 90, 0.4]] }),
  fireStation: room({ door: 'metal', small: 0.08, large: 0.24, out: 0.4, wall: 800, reach: 44, floor: 'tile', bed: [['bed:station', 1]], spots: [['radio', 16, 40, 0.35], ['spot:tools', 14, 36, 0.6], ['phoneRing', 60, 140, 0.3]] }),
  safehouse: room({ out: 0.42, wall: 700, bed: [['bed:fridge', 0.5]] }),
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
  // where the dance floor is in the music, in seconds at 122 beats a minute; undefined while it is silent
  get time() {
    const p = this.player
    if (!p || p.time === null) return undefined
    const s16 = 60 / p.song.bpm / 4
    return ((p.index * p.bars + p.bar) * 4 + (p.step - (p.time - this.ctx.currentTime) / s16) / 4) * 60 / 122
  }
  tick(ahead) { this.player?.run(this.ctx.currentTime + ahead) }
}
