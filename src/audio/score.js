// Music that follows the game. The story asks for a mood (a scene, a tail, a chase, the last fight), which plays in a car too
// and holds the radio back; without one there is music on foot: silent unless the player is hunted or under fire, then a low pulse that thickens with the danger.
import { clamp } from './dsp.js'
import { StationPlayer } from './radio.js'

const TENSION = {
  name: 'tension', seed: 313, bpm: 104, spread: 4, root: 40, keys: [0, -2, 1, 3], scale: [0, 1, 3, 5, 7, 8, 10], seventh: 0, swing: 0, level: 0.8,
  verse: [[0, 0, 1, 0], [0, 0, 5, 1], [0, 0, 0, 1]], chorus: [[0, 1, 0, 5]], bridge: [[0, 0, 1, 1]],
  kick: ['x.....x...x.....', 'x.......x.x.....'], snare: ['............x...'], hat: ['x.x.x.x.x.x.x.x.', '..x...x...x...x.', 'x.xxx.x.x.xxx.x.'], open: ['................'],
  bass: ['x.x.x.x.x.x.x.x.', 'x.xxx.x.x.xxx.x.', 'x..x..x.x..x..x.'], bassVoice: 'pulse', octave: [0, 0, 0, 0], arpVoice: 'saw', arpRate: 1, leadVoice: 'saw', extra: null,
  form: [{ id: 'loop', bars: 16, prog: 'verse' }],
}

class TensionPlayer extends StationPlayer {
  constructor(...a) { super(...a); this.heat = 0 }
  _where() {
    const h = this.heat, f = this._f ||= { id: 'loop', bars: 16, prog: 'verse' }
    f.bass = 1; f.pad = 0.9; f.hat = h > 0.35 ? 0.35 + h * 0.5 : 0; f.kick = h > 0.55 ? 1 : 0; f.snare = h > 0.72 ? 1 : 0; f.arp = h > 0.8 ? 0.55 : 0
    this.song.bright = 0.4 + h * 0.6
    return [f, this.bar]
  }
}

const song = (o) => ({ name: 'story', spread: 0, seventh: 0, swing: 0, bassVoice: 'round', arpVoice: 'keys', arpRate: 2, leadVoice: 'bell', extra: null, octave: [0, 0, 0, 0], kick: ['x.......x.......'], snare: ['....x.......x...'], hat: ['x.x.x.x.x.x.x.x.'], open: ['................'], ...o })
// `loud` is the level of the whole song, `tc` how slowly it comes and goes
export const MOODS = {
  // under a conversation: long chords and a few glass notes
  scene: song({ seed: 2101, bpm: 72, root: 45, keys: [0, 3, -2, 5], scale: [0, 2, 3, 5, 7, 8, 10], seventh: 1, level: 0.9, loud: 0.5, tc: 0.9,
    verse: [[0, 5, 3, 4], [0, 2, 5, 4]], chorus: [[5, 3, 0, 4]], bridge: [[3, 3, 4, 4]], bass: ['x.........x.....', 'x.......x.......'],
    form: [{ id: 'a', bars: 8, prog: 'verse', pad: 1, bass: 1 }, { id: 'b', bars: 8, prog: 'chorus', pad: 1, bass: 1, arp: 0.45 }, { id: 'c', bars: 8, prog: 'bridge', pad: 1, lead: 0.45 }] }),
  // following somebody, or waiting for them: a pulse, a clock and not much else
  tension: song({ seed: 2207, bpm: 92, root: 38, keys: [0, 1, -2, 3], scale: [0, 1, 3, 5, 7, 8, 10], level: 0.9, loud: 0.55, tc: 0.7, leadVoice: 'reed',
    verse: [[0, 0, 1, 0], [0, 0, 5, 1]], chorus: [[0, 1, 5, 0]], bridge: [[3, 3, 1, 1]], kick: ['x..x............', 'x.....x.........'], bass: ['x...x...x...x...', 'x...x...x..xx...'], bassVoice: 'pulse', hat: ['x...x...x...x...', 'x...x...x.x.x...'],
    form: [{ id: 'a', bars: 8, prog: 'verse', bass: 0.7, pad: 0.7, hat: 0.35 }, { id: 'b', bars: 8, prog: 'chorus', bass: 0.7, pad: 0.8, hat: 0.5, kick: 1 }, { id: 'c', bars: 4, prog: 'bridge', pad: 1, hat: 0.4, lead: 0.3 }] }),
  // tyres and sirens: sixteenths all the way
  chase: song({ seed: 2311, bpm: 138, root: 40, keys: [0, 3, -2, 1], scale: [0, 2, 3, 5, 7, 8, 10], level: 0.92, loud: 0.8, tc: 0.35, arpVoice: 'saw', arpRate: 1, leadVoice: 'saw', bassVoice: 'pulse', octave: [0, 0, 12, 0],
    verse: [[0, 0, 5, 6], [0, 0, 3, 6]], chorus: [[5, 6, 0, 0], [3, 5, 6, 0]], bridge: [[5, 5, 6, 6]], kick: ['x...x...x...x...', 'x...x...x..xx...'], hat: ['xxxxxxxxxxxxxxxx', 'x.xxx.xxx.xxx.xx'], open: ['..x...x...x...x.'], bass: ['xxxxxxxxxxxxxxxx', 'x.xxx.xxx.xxx.xx'],
    form: [{ id: 'a', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 0.8, bass: 1 }, { id: 'b', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 0.9, bass: 1, arp: 0.7 }, { id: 'c', bars: 8, prog: 'chorus', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, arp: 0.7, pad: 0.7 }, { id: 'break', bars: 4, prog: 'bridge', hat: 0.7, bass: 1, arp: 0.8, build: 1 }] }),
  // the last two missions: the chase key a step down, with guitars and a tune that stays
  finale: song({ seed: 2417, bpm: 126, root: 38, keys: [0, 5, 3, 0], scale: [0, 2, 3, 5, 7, 8, 10], level: 0.88, loud: 0.85, tc: 0.4, kit: 'rock', arpVoice: 'saw', arpRate: 1, leadVoice: 'guitar', bassVoice: 'pick',
    verse: [[0, 0, 5, 6], [0, 3, 5, 6]], chorus: [[5, 6, 0, 2], [0, 5, 2, 6]], bridge: [[3, 5, 6, 6]], kick: ['x.....x.x.......', 'x..x....x.x.....'], hat: ['x.x.x.x.x.x.x.x.'], open: ['..............o.'], bass: ['x.x.x.x.x.x.x.x.', 'x.xxx.x.x.xxx.x.'], chug: ['x.xxx.x.x.xxx.x.', 'x.xxx.xxx.x.xxx.'], ring: ['x.......x..x....', 'x.....x.x.......'],
    form: [{ id: 'a', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 0.8, bass: 1, pad: 0.6 }, { id: 'b', bars: 8, prog: 'chorus', kick: 1, snare: 1, hat: 1, open: 1, bass: 1, stab: 1, pad: 0.8, lead: 0.7, harmony: 1 }, { id: 'c', bars: 8, prog: 'verse', kick: 1, snare: 1, hat: 0.9, bass: 1, arp: 0.6 }, { id: 'break', bars: 4, prog: 'bridge', hat: 0.5, bass: 1, pad: 1, build: 1 }] }),
}

const LEVEL = [0, 0.24, 0.42, 0.62, 0.82, 1]

export class Score {
  constructor(ctx, out, fx, sting) { this.ctx = ctx; this.out = out; this.fx = fx; this.sting = sting; this.heat = 0; this.fire = 0; this.player = null; this.on = true; this.poll = 0; this.was = 0; this.peak = 0; this.since = 99; this.calm = 0; this.v = 0; this.mood = null; this.told = null; this.bed = null }
  // what the story wants to hear; null hands the music back
  setMood(name) { this.told = Object.hasOwn(MOODS, name || '') ? name : null }
  _bed(name) {
    const old = this.bed
    this.mood = name; this.bed = null
    if (old) { old.fade(0, old.st.tc * 0.7); setTimeout(() => old.dispose(), old.st.tc * 4500 + 400) }
    if (name) { const m = MOODS[name]; this.bed = new StationPlayer(this.ctx, this.out, m, { bar: 0, fx: this.fx }); this.bed.fade(m.loud, m.tc) }
  }
  // a shot at or near the player; fades over about ten seconds
  danger(x) { this.fire = Math.min(1, this.fire + x) }
  update(dt, game, onFoot, now) {
    const p = game.player, alive = !!p && p.alive !== false, wanted = clamp(Math.floor(p?.wanted || 0), 0, 5)
    this.poll -= dt
    if (this.poll <= 0) { this.poll = 1; let s; try { s = game.ui?.settings?.get?.('dynamicMusic') } catch (e) { s = undefined } this.on = s !== false && s !== 0 && s !== 'off' }
    this.since += dt; this.fire = Math.max(0, this.fire - dt / 10)
    if (wanted > this.was && !this.was && this.since > 30 && this.on && alive) { this.sting('chaseStart'); this.since = 0 }
    if (wanted) { this.peak = Math.max(this.peak, wanted); this.calm += dt }
    if (!wanted && this.was) { if (alive && this.on && (this.peak > 1 || this.calm > 10)) this.sting('chaseLost'); this.peak = 0; this.calm = 0; this.fire = Math.min(this.fire, 0.1) }
    this.was = wanted
    const mood = this.on && alive ? this.told : null
    if (mood !== this.mood) this._bed(mood)
    const want = this.on && onFoot && alive && !mood ? Math.max(LEVEL[wanted], this.fire * 0.7) : 0
    this.heat += (want - this.heat) * Math.min(1, dt * (want > this.heat ? 0.9 : onFoot ? 0.22 : 1.4))
    if (this.heat > 0.1 && !this.player) { this.player = new TensionPlayer(this.ctx, this.out, TENSION, { bar: 16 * Math.floor(Math.random() * 40), fx: this.fx }); this.v = 0 }
    if (!this.player) return
    this.player.heat = this.heat
    const v = clamp((this.heat - 0.05) * 1.5, 0, 0.62)
    if (Math.abs(v - this.v) > 0.02 || (!v && this.v)) { this.v = v; this.player.fade(v, 0.5) }
    if (this.heat < 0.03) this.stop()
  }
  stop() { if (this.bed) this._bed(null); const p = this.player; this.heat = 0; if (!p) return; this.player = null; p.fade(0, 0.2); setTimeout(() => p.dispose(), 1600) }
  reset() { this.told = null; this.stop(); this.fire = 0; this.was = 0; this.peak = 0; this.calm = 0; this.since = 99 }
  tick(ahead) { const t = this.ctx.currentTime + ahead; this.player?.run(t); this.bed?.run(t) }
}
