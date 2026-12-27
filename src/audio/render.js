import { rng, gain, filter, makeBuffer } from './dsp.js'
import { drawPad } from './matter.js'
import MatterWorker from './matterWorker.js?worker&inline'

// Sounds of touching (matter.js) are drawn by hand, sample by sample: a worker does it, so that no frame waits for a crash.
let hand = null, turn = 0
const wait = new Map()
function draw(id, seed, rate) {
  if (hand === null) try { hand = new MatterWorker(); hand.onmessage = ({ data: [n, x, e] }) => { const w = wait.get(n); wait.delete(n); if (x) w[0](x); else w[1](new Error(e)) }; hand.onerror = () => { hand = false; for (const [k, w] of wait) { wait.delete(k); w[1](new Error('worker')) } } } catch (e) { hand = false }
  if (!hand) return Promise.resolve(drawPad(id, seed, rate))
  return new Promise((ok, no) => { wait.set(++turn, [ok, no]); hand.postMessage([turn, id, seed, rate]) }).catch((e) => { if (e.message !== 'worker') throw e; return drawPad(id, seed, rate) })
}

// Renders one recipe to a buffer. `loop` recipes get their tail folded over the head; `beat` marks
// periodic ones, whose head and tail are in phase and need a linear fold.
export async function renderSound(d, seed, normalise = true) {
  if (d.pad) return makeBuffer(await draw(d.pad, seed, d.rate), d.rate)
  const rate = d.rate || 32000, fold = d.loop ? d.fold ?? 0.4 : 0, dur = d.dur + fold
  const c = new OfflineAudioContext(d.stereo ? 2 : 1, Math.ceil(dur * rate), rate)
  // keep subsonic drift out of the mix, and fade the last 20 ms so nothing is cut off
  const out = filter(c, 'highpass', 24, 0.7), fade = gain(c, 1, c.destination)
  out.connect(fade)
  if (!d.loop) { fade.gain.setValueAtTime(1, dur - 0.02); fade.gain.linearRampToValueAtTime(0, dur - 0.001) }
  d.draw(c, out, 0.001, rng(seed), dur)
  const buf = await c.startRendering(), chans = []
  const n = Math.floor(d.dur * rate), f = Math.floor(fold * rate)
  let peak = 0
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    let a = buf.getChannelData(ch)
    if (f) { const raw = a; a = raw.slice(0, n); for (let i = 0; i < f; i++) { const k = i / f; a[i] = d.beat ? raw[i] * k + raw[n + i] * (1 - k) : raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) } }
    for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > peak) peak = v }
    chans.push(a)
  }
  if (normalise && peak > 1e-5) for (const a of chans) for (let i = 0; i < a.length; i++) a[i] /= peak
  return f ? makeBuffer(chans, rate) : buf
}
