// Music on foot: silent unless the player is hunted or under fire, then a low pulse that thickens with the danger.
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

const LEVEL = [0, 0.24, 0.42, 0.62, 0.82, 1]

export class Score {
  constructor(ctx, out, fx, sting) { this.ctx = ctx; this.out = out; this.fx = fx; this.sting = sting; this.heat = 0; this.fire = 0; this.player = null; this.on = true; this.poll = 0; this.was = 0; this.peak = 0; this.since = 99; this.calm = 0; this.v = 0 }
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
    const want = this.on && onFoot && alive ? Math.max(LEVEL[wanted], this.fire * 0.7) : 0
    this.heat += (want - this.heat) * Math.min(1, dt * (want > this.heat ? 0.9 : onFoot ? 0.22 : 1.4))
    if (this.heat > 0.1 && !this.player) { this.player = new TensionPlayer(this.ctx, this.out, TENSION, { bar: 16 * Math.floor(Math.random() * 40), fx: this.fx }); this.v = 0 }
    if (!this.player) return
    this.player.heat = this.heat
    const v = clamp((this.heat - 0.05) * 1.5, 0, 0.62)
    if (Math.abs(v - this.v) > 0.02 || (!v && this.v)) { this.v = v; this.player.fade(v, 0.5) }
    if (this.heat < 0.03) this.stop()
  }
  stop() { const p = this.player; this.heat = 0; if (!p) return; this.player = null; p.fade(0, 0.2); setTimeout(() => p.dispose(), 1600) }
  reset() { this.stop(); this.fire = 0; this.was = 0; this.peak = 0; this.calm = 0; this.since = 99 }
  tick(ahead) { this.player?.run(this.ctx.currentTime + ahead) }
}
