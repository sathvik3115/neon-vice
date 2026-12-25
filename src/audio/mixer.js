// Buses and master chain. Used unchanged by the live context and the offline checks.
import { gain, filter, convolver, impulse, ceilingCurve, Glide, keep } from './dsp.js'

let _street = null
export const street = () => (_street ||= keep(impulse(1.5, { decay: 2.4, pre: 0.02, lp: 0.42, seed: 11, slaps: [[0.07, 0.8], [0.13, 0.55], [0.21, 0.35]] })))

const OPEN = 20000
let _closet = null, _atrium = null
export const closet = () => (_closet ||= keep(impulse(0.42, { decay: 2.6, lp: 0.55, pre: 0.003, seed: 61, slaps: [[0.009, 0.9], [0.017, 0.6]] })))
export const atrium = () => (_atrium ||= keep(impulse(2.2, { decay: 2.2, lp: 0.4, pre: 0.024, seed: 67, slaps: [[0.04, 0.6], [0.071, 0.45]] })))

// Chrome adds make-up gain to DynamicsCompressor; undo it so quiet signals pass at unity
function makeup(threshold, ratio, knee) {
  const lin = (d) => Math.pow(10, d / 20), dB = (x) => 20 * Math.log10(x)
  const k = kneeK(threshold, ratio, knee), th = lin(threshold)
  const curve = (x, kk) => (x < th ? x : th + (1 - Math.exp(-kk * (x - th))) / kk)
  const kneeEnd = threshold + knee, y = dB(curve(lin(kneeEnd), k)) + (0 - kneeEnd) / ratio
  return Math.pow(1 / lin(y), 0.6)
}
function kneeK(threshold, ratio, knee) {
  const lin = (d) => Math.pow(10, d / 20), dB = (x) => 20 * Math.log10(x), th = lin(threshold)
  const curve = (x, k) => (x < th ? x : th + (1 - Math.exp(-k * (x - th))) / k)
  const slope = (k) => { const a = lin(threshold + knee), b = a * 1.001; return (dB(curve(b, k)) - dB(curve(a, k))) / (dB(b) - dB(a)) }
  let lo = 0.1, hi = 10000, k = 5
  for (let i = 0; i < 15; i++) { if (slope(k) < 1 / ratio) hi = k; else lo = k; k = Math.sqrt(lo * hi) }
  return k
}

export function comp(ctx, o, to) {
  const c = ctx.createDynamicsCompressor()
  c.threshold.value = o.threshold; c.ratio.value = o.ratio; c.knee.value = o.knee; c.attack.value = o.attack; c.release.value = o.release
  c.connect(gain(ctx, 1 / makeup(o.threshold, o.ratio, o.knee), to))
  return c
}

export function createMixer(ctx) {
  const master = gain(ctx, 1, ctx.destination)
  const clip = ctx.createWaveShaper(); clip.curve = ceilingCurve(); clip.connect(master)
  // the game on one side, the other players' voices on the other
  const game = gain(ctx, 1, clip), voice = gain(ctx, 1, clip), gg = new Glide(game.gain, 1), gv = new Glide(voice.gain, 1)
  const limiter = comp(ctx, { threshold: -5, ratio: 18, knee: 4, attack: 0.001, release: 0.12 }, gain(ctx, 0.25, game))
  const glue = comp(ctx, { threshold: -12, ratio: 2.5, knee: 10, attack: 0.006, release: 0.22 }, limiter)
  const sfx = gain(ctx, 1, glue), ui = gain(ctx, 1, glue), music = gain(ctx, 1, glue)
  // under: everything that water covers. outside: what a wall covers. near: what is in the room with you.
  const under = filter(ctx, 'lowpass', OPEN, 0.5, sfx), underMusic = filter(ctx, 'lowpass', OPEN, 0.5, music)
  const near = gain(ctx, 1, under), wall = filter(ctx, 'lowpass', OPEN, 0.5, under), outside = gain(ctx, 1, wall)
  // speech on screen pushes the music and the street back
  const talkMusic = gain(ctx, 1, underMusic), talkWorld = gain(ctx, 1, outside), gm = new Glide(talkMusic.gain, 1), gw = new Glide(talkWorld.gain, 1)
  const duck = gain(ctx, 1, talkMusic)
  const world = gain(ctx, 0, talkWorld), cabin = gain(ctx, 0, near)
  const send = filter(ctx, 'highpass', 160, 0.7)
  send.connect(convolver(ctx, street(), gain(ctx, 0.9, outside)))
  const rooms = gain(ctx, 1), small = gain(ctx, 0), large = gain(ctx, 0)
  rooms.connect(small); rooms.connect(large)
  small.connect(filter(ctx, 'highpass', 140, 0.6, convolver(ctx, closet(), near)))
  large.connect(filter(ctx, 'highpass', 140, 0.6, convolver(ctx, atrium(), near)))
  const envs = { small: new Glide(small.gain, 0), large: new Glide(large.gain, 0), out: new Glide(outside.gain, 1), wall: new Glide(wall.frequency, OPEN), under: new Glide(under.frequency, OPEN), underMusic: new Glide(underMusic.frequency, OPEN) }
  const m = new Glide(master.gain, 1), s = new Glide(sfx.gain, 1), u = new Glide(ui.gain, 1), mu = new Glide(music.gain, 1)
  let duckEnd = 0, duckDepth = 0, talking = false, comms = false
  const lean = (on) => { const t = ctx.currentTime, tc = on ? 0.12 : 0.5; gm.to(talking ? 0.36 : comms ? 0.55 : 1, t, tc); gw.to(talking ? 0.62 : 1, t, tc) }
  return {
    ctx, master, sfx, ui, music, radio: duck, world, cabin, near, outside, rooms, send, glue, limiter, voice,
    worldGain: { a: new Glide(world.gain, 0), b: new Glide(cabin.gain, 0), to(v, t, tc) { this.a.to(v, t, tc); this.b.to(v, t, tc) } },
    // cross-fade to a place described in places.js
    place(e, tc = 0.35) {
      const t = ctx.currentTime
      envs.small.to(e.small, t, tc); envs.large.to(e.large, t, tc); envs.out.to(e.out, t, tc); envs.wall.to(e.wall || OPEN, t, tc); envs.under.to(e.under || OPEN, t, tc * 0.4); envs.underMusic.to(e.under || OPEN, t, tc * 0.4)
    },
    setVolumes(v) {
      const t = ctx.currentTime, k = (x) => Math.pow(Math.min(1, Math.max(0, x)), 1.6)
      if (Number.isFinite(v.master)) m.to(k(v.master), t, 0.03)
      if (Number.isFinite(v.sfx)) { s.to(k(v.sfx), t, 0.03); u.to(k(v.sfx), t, 0.03) }
      if (Number.isFinite(v.music)) mu.to(k(v.music), t, 0.03)
      if (Number.isFinite(v.voice)) gv.to(k(v.voice), t, 0.03)
    },
    talk(on) { talking = on; lean(on) },
    // somebody in the room speaks: only the music gives way
    comms(on) { comms = on; lean(on) },
    // the game falls silent while its tab is hidden; voices carry on
    away(on) { gg.to(on ? 0 : 1, ctx.currentTime, 0.05) },
    // dip the radio by `depth` (0..1) for `hold` seconds
    duck(depth, hold = 0.22, t = ctx.currentTime) {
      if (t < duckEnd && depth < duckDepth) { if (t + hold <= duckEnd) return; depth = duckDepth }
      duckDepth = depth; duckEnd = Math.max(t < duckEnd ? duckEnd : 0, t + hold)
      const p = duck.gain
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t)
      p.setTargetAtTime(1 - depth, t, 0.018)
      p.setTargetAtTime(1, duckEnd, 0.3)
    },
  }
}
