// Buses and master chain. Used unchanged by the live context and the offline checks.
import { gain, filter, convolver, impulse, ceilingCurve, Glide } from './dsp.js'

let _street = null
export const street = () => (_street ||= impulse(1.5, { decay: 2.4, pre: 0.02, lp: 0.42, seed: 11, slaps: [[0.07, 0.8], [0.13, 0.55], [0.21, 0.35]] }))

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

function comp(ctx, o, to) {
  const c = ctx.createDynamicsCompressor()
  c.threshold.value = o.threshold; c.ratio.value = o.ratio; c.knee.value = o.knee; c.attack.value = o.attack; c.release.value = o.release
  c.connect(gain(ctx, 1 / makeup(o.threshold, o.ratio, o.knee), to))
  return c
}

export function createMixer(ctx) {
  const master = gain(ctx, 1, ctx.destination)
  const clip = ctx.createWaveShaper(); clip.curve = ceilingCurve(); clip.connect(master)
  const limiter = comp(ctx, { threshold: -5, ratio: 18, knee: 4, attack: 0.001, release: 0.12 }, gain(ctx, 0.25, clip))
  const glue = comp(ctx, { threshold: -12, ratio: 2.5, knee: 10, attack: 0.006, release: 0.22 }, limiter)
  const sfx = gain(ctx, 1, glue), ui = gain(ctx, 1, glue), music = gain(ctx, 1, glue)
  const duck = gain(ctx, 1, music)
  const world = gain(ctx, 0, sfx)
  const send = filter(ctx, 'highpass', 160, 0.7)
  send.connect(convolver(ctx, street(), gain(ctx, 0.9, sfx)))
  const m = new Glide(master.gain, 1), s = new Glide(sfx.gain, 1), u = new Glide(ui.gain, 1), mu = new Glide(music.gain, 1)
  let duckEnd = 0, duckDepth = 0
  return {
    ctx, master, sfx, ui, music, radio: duck, world, worldGain: new Glide(world.gain, 0), send, glue, limiter,
    setVolumes(v) {
      const t = ctx.currentTime, k = (x) => Math.pow(Math.min(1, Math.max(0, x)), 1.6)
      if (Number.isFinite(v.master)) m.to(k(v.master), t, 0.03)
      if (Number.isFinite(v.sfx)) { s.to(k(v.sfx), t, 0.03); u.to(k(v.sfx), t, 0.03) }
      if (Number.isFinite(v.music)) mu.to(k(v.music), t, 0.03)
    },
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
