// Voices of the other players in a room: a bus of their own past the game's compressors, a level per voice, and a dip in the music.
import { gain, Glide } from './dsp.js'
import { comp } from './mixer.js'

const SIZE = 2048

export class Comms {
  constructor(ctx, mix) {
    this.ctx = ctx; this.mix = mix
    this.out = gain(ctx, 1.6, mix.voice)
    this.bus = gain(ctx, 1, comp(ctx, { threshold: -22, ratio: 3, knee: 12, attack: 0.004, release: 0.25 }, this.out))
    this.people = new Map()
    this.own = null
    this.buf = new Float32Array(SIZE)
  }

  // a track that carries nothing: enough to set up a call without a microphone
  silence() {
    if (!this.quiet) { const d = this.quiet = this.ctx.createMediaStreamDestination(); d.channelCount = 1; d.channelCountMode = 'explicit' }
    return this.quiet.stream
  }

  _ear(stream) {
    const src = this.ctx.createMediaStreamSource(stream), an = this.ctx.createAnalyser()
    an.fftSize = SIZE
    src.connect(an)
    return { src, an }
  }

  add(id, stream) {
    this.remove(id)
    // Chrome only decodes a remote stream that a media element holds as well
    const el = new Audio()
    el.muted = true; el.srcObject = stream
    el.play()?.catch?.(() => {})
    const p = this._ear(stream)
    p.el = el
    p.amp = gain(this.ctx, 0, this.bus)
    p.g = new Glide(p.amp.gain, 0)
    p.src.connect(p.amp)
    this.people.set(id, p)
  }

  remove(id) {
    const p = this.people.get(id)
    if (!p) return
    this.people.delete(id)
    p.src.disconnect(); p.an.disconnect(); p.amp.disconnect()
    p.el.pause(); p.el.srcObject = null
  }

  hear(id, on) { this.people.get(id)?.g.to(on ? 1 : 0, this.ctx.currentTime, 0.02) }

  mic(stream) {
    if (this.own) { this.own.src.disconnect(); this.own.an.disconnect(); this.own = null }
    if (stream) this.own = this._ear(stream)
  }

  // loudness of the last few hundredths of a second, 0 to 1; no id: the own microphone
  level(id) {
    const p = id === undefined ? this.own : this.people.get(id)
    if (!p) return 0
    p.an.getFloatTimeDomainData(this.buf)
    let s = 0
    for (let i = 0; i < SIZE; i++) s += this.buf[i] * this.buf[i]
    return Math.sqrt(s / SIZE)
  }

  duck(on) { if (on !== this.low) { this.low = on; this.mix.comms(on) } }

  close() {
    this.duck(false)
    this.mic(null)
    for (const id of [...this.people.keys()]) this.remove(id)
    for (const t of this.quiet?.stream.getTracks() || []) t.stop()
    this.bus.disconnect(); this.out.disconnect()
  }
}
