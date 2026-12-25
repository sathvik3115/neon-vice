// Where the rendered sounds live, and how long. Everyday sounds are made while the menu is up, the rest on first use.
// A sound that has not been heard for a while is dropped again, so memory stays under a budget; asking for it brings it back.
import { renderSound } from './render.js'
import { noises } from './dsp.js'

const MB = 1e6
// budget: the most the bank may hold. warm: how much of it is filled ahead of time. idle: seconds unheard before a sound may go early.
export const LIMITS = {
  low: { budget: 25 * MB, warm: 15 * MB, idle: 60, lean: true },
  medium: { budget: 40 * MB, warm: 28 * MB, idle: 150, lean: false },
  high: { budget: 42 * MB, warm: 30 * MB, idle: 180, lean: false },
}
const HOLD = 20

// on a small machine: fewer takes, a lower rate, and one channel for everything that has a place in the world
export const slim = (d) => { const r = d.rate || 32000; return { ...d, n: Math.ceil((d.n || 1) * 0.6), rate: r > 24000 ? 24000 : r > 16000 ? 16000 : r, stereo: d.ui ? d.stereo : 0 } }
export const sizeOf = (b) => b.length * b.numberOfChannels * 4
const seedOf = (name, v) => { let s = 17 + v * 7919; for (let i = 0; i < name.length; i++) s = (s * 31 + name.charCodeAt(i)) | 0; return s }
const clock = () => performance.now() / 1000

export class Bank extends Map {
  constructor(sounds, first) {
    super()
    this.sounds = sounds; this.first = new Set(first); this.jobs = new Map(); this.used = new Map(); this.size4 = new Map()
    this.bytes = 0; this.freed = 0; this.made = 0; this.limit = LIMITS.high; this.keep = false
    noises()
  }
  setLimit(name) { this.limit = LIMITS[name] || LIMITS.high }
  // makes every take of a sound; `head` settles as soon as the first one can be played
  _job(name) {
    let j = this.jobs.get(name)
    if (j) return j
    j = {}
    j.head = new Promise((ok) => { j.ok = ok })
    j.all = (async () => {
      const full = this.sounds[name]
      if (!full) { j.ok(); return }
      const d = this.limit.lean && !this.keep ? slim(full) : full
      for (let v = 0; v < (d.n || 1); v++) {
        try {
          const b = await renderSound(d, seedOf(name, v))
          if (!this.has(name)) { this.set(name, []); this.used.set(name, clock()) }
          this.get(name).push(b); this.made++
          const s = sizeOf(b); this.bytes += s; this.size4.set(name, (this.size4.get(name) || 0) + s)
        } catch (e) { this.error = e }
        if (!v) j.ok(this.get(name))
      }
      j.done = true
      return this.get(name)
    })()
    this.jobs.set(name, j)
    return j
  }
  want(name) { return this._job(name).all }
  head(name) { return this._job(name).head }
  // the takes of a sound that is about to be played
  take(name) { const b = this.get(name); if (b) this.used.set(name, clock()); return b }

  // the everyday sounds, most wanted first, until the warm share is full
  get ready() {
    return (this._ready ||= (async () => {
      const all = [...this.first, ...Object.keys(this.sounds).filter((n) => !this.first.has(n) && !this.sounds[n].lazy)]
      for (const n of all) if (this.keep || this.bytes < this.limit.warm) await this.want(n)
      return this
    })())
  }
  all() { return Promise.all(Object.keys(this.sounds).map((n) => this.want(n))) }

  _drop(name) { this.bytes -= this.size4.get(name) || 0; this.size4.delete(name); this.delete(name); this.jobs.delete(name); this.used.delete(name); this.freed++ }
  // called every few seconds with the names that are sounding now
  trim(busy) {
    if (this.keep) return
    const { budget, idle } = this.limit, now = clock(), low = budget * 0.72
    if (this.bytes < low) return
    const old = []
    for (const [n, t] of this.used) if (!this.first.has(n) && !busy.has(n) && this.jobs.get(n)?.done && now - t > HOLD) old.push([t, n])
    old.sort((a, b) => a[0] - b[0])
    for (const [t, n] of old) { if (this.bytes < low || (this.bytes < budget && now - t < idle)) break; this._drop(n) }
  }
}
