// Neon Vice sound system. Everything is synthesised at run time: no files, no requests.
import { SOUNDS, ROUTE, FLOORS, TAILS, bank } from './oneshots.js'
import { BARKS, barkClip, barkSound, barkBudget } from './voices.js'
import { createMixer, street } from './mixer.js'
import { EngineVoice, Emitter, Gearbox, HeliVoice, PROFILES, RoadNoise, SirenVoice, TyreWash, engineOf, isHeli, serviceOf, WARM as CARS } from './engine.js'
import { Ambience, crickets } from './ambience.js'
import { AIR, Radio, STATIONS, WARM as MUSIC } from './radio.js'
import { WeatherBed } from './weather.js'
import { Club, PLACES } from './places.js'
import { Score } from './score.js'
import { Comms } from './comms.js'
import { BIKES, HEAVY, CarLife, revsOf, sickOf, tyresOf } from './carlife.js'
import { Vector3 } from 'three'
import { clamp, gain, filter, panner, Glide, kept } from './dsp.js'

const TRAFFIC = 3, SIRENS = 3
// how many one-shots, held sounds, engines and sirens may play at once, by graphics quality
export const BUDGET = { low: { voices: 14, loops: 6, traffic: 1, sirens: 1 }, medium: { voices: 20, loops: 8, traffic: 2, sirens: 2 }, high: { voices: 24, loops: 10, traffic: 3, sirens: 3 } }
const SOFT = new Set([3, 4, 5])
const GUNS = new Set(['pistol', 'smg', 'shotgun', 'rifle'])
const finite = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.z)
let warmed = false, warm = false

// distance, pan and high-frequency loss relative to listener L
export function spatial(L, p, ref, max, hf, o = {}) {
  const x = p.x - L.x, y = (p.y || 0) - L.y, z = p.z - L.z, d = Math.sqrt(x * x + y * y + z * z)
  const edge = clamp((max - d) / (max * 0.3), 0, 1)
  o.d = d
  o.gain = (ref / (ref + Math.max(0, d - ref) * 1.15)) * edge
  const near = Math.min(1, d / 7) / (d || 1), back = (x * L.fx + y * L.fy + z * L.fz) * near
  o.pan = clamp((x * L.rx + y * L.ry + z * L.rz) * near * 0.85, -0.85, 0.85)
  o.lp = clamp(19000 * Math.exp(-Math.max(0, d - ref) / hf) * (back < 0 ? 1 + back * 0.35 : 1), 380, 19000)
  return o
}

// what must not come late once somebody is at the wheel
const READY = ['car/bump', 'car/hit', 'car/crash', 'concrete/heavy', 'car/stop', 'car/spring', 'car/scrape']
const IDLE = { set() {}, stop() {}, playing: false }
const LOUDEST = (a, b) => b.rank - a.rank
const HERE = { gain: 1, pan: 0, lp: 19000, d: 0 }

export class AudioSystem {
  constructor() {
    this.ctx = null; this.mix = null; this.failed = false; this.offline = false
    this.vol = { master: 0.8, sfx: 0.9, music: 0.6, voice: 0.8 }; this.comms = null; this.away = false
    this.L = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0 }
    this.voices = []; this.last = new Map(); this.variant = new Map(); this.sp = {}
    this.live = false; this.stale = 0; this.unlockAt = 0
    this.dial = new Radio()
    this.bank = null
    this.env = 'street'; this.depth = 1; this.under = false; this.place = PLACES.street; this.clubOpen = 0
    this.loops = new Map(); this.loopId = 0; this.barks = new Map(); this.me = null; this.wet = 0; this.covered = false
    this.game = null; this.max = BUDGET.high; this.talking = false; this.spots = []; this.beds = []
  }

  // builds every buffer in the background while the menu is up, so nothing stalls mid-game
  prepare(quality) {
    if (!this.bank && typeof OfflineAudioContext !== 'undefined') {
      this.bank = bank()
      this._limits(quality)
      this.bank.want('car/tap') // starts the worker that draws them (render.js)
      // a small machine makes its engines and sirens when they are first heard
      const jobs = [() => street(this.ctx?.sampleRate), ...MUSIC, ...(this.bank.limit.lean ? CARS.slice(0, 2) : CARS), crickets]
      const step = () => { const j = jobs.shift(); if (!j) { warm = true; return } try { j() } catch (e) { /* built on demand instead */ } setTimeout(step, 40) }
      if (!warmed) { warmed = true; setTimeout(step, 60) }
    }
    return this.bank?.ready
  }

  _limits(name) { this.bank?.setLimit(name); barkBudget(this.bank?.limit.lean ? 18 : 40) }

  // must run inside a user gesture the first time
  unlock() {
    if (this.failed) return
    if (!this.ctx) {
      const C = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!C) { this.failed = true; return }
      this.open(new C({ latencyHint: 'interactive' }))
      this.timer = setInterval(() => { try { this._tick() } catch (e) { /* keep the clock running */ } }, 60)
    }
    if (this.ctx.state !== 'running') { this.unlockAt = performance.now(); this.ctx.resume?.()?.catch?.(() => {}) }
  }

  open(ctx) {
    this.prepare()
    this.ctx = ctx
    this.mix = createMixer(ctx)
    this.mix.setVolumes(this.vol)
    this.mix.place(this.place, 0.05)
    this.dial.attach(ctx, this.mix.radio)
  }

  get running() { return !!this.ctx && (this.offline || this.ctx.state === 'running') }
  get ready() { return !!this.ctx && (this.running || performance.now() - this.unlockAt < 700) }

  // one-shot, or with { loop: true } a bed that lasts until its handle is stopped
  play(name, opts) {
    const o = opts || {}
    // weather drives these two itself
    if (o.loop && (name === 'rain' || name === 'wind')) return IDLE
    if (o.loop) return this.loop(name, o)
    if (!this.ready) return undefined
    const pos = finite(o.pos) ? o.pos : null, vol = clamp(Number.isFinite(o.volume) ? o.volume : 1, 0, 1)
    if (name === 'bark') return this._bark(o, pos, vol)
    if (name === 'thunder') return this._thunder(o, pos, vol)
    let id = Object.hasOwn(ROUTE, name) ? ROUTE[name](o) : name
    if ((name === 'step' || name === 'shell') && !(o.surf > 0) && !o.mat) id = this._ground(name, id, pos)
    else if (name === 'megaphone' && pos && pos.y - this.L.y > 14) id = 'heliSpeaker'
    if (name === 'horn' && !o.kind && pos && this.me?.vehicle?.pos === pos) id = ROUTE.horn({ kind: this.me.vehicle.def?.kind })
    // a door by its place when nobody says what it is made of, and a car's by the car
    if (id === 'doorBuilding' && this.place.door) id = 'door/' + this.place.door
    let bend = 1
    if (name === 'door' && pos && o.pitch === undefined) { const v = this.me?.vehicle?.pos === pos ? this.me.vehicle : this.game?.vehicles?.list?.find?.((q) => q.pos === pos); if (v?.def?.mass) bend = clamp(Math.pow(1600 / v.def.mass, 0.24), 0.62, 1.25) }
    if (!Object.hasOwn(SOUNDS, id)) return undefined
    if (name === 'step') {
      // what lies on the ground is heard on top of it
      const at = pos || this.me?.pos
      if (at && this.litter?.(at)) this._fire('foot/glass', SOUNDS['foot/glass'], pos, vol * 0.9, 1, 0)
      else if (this.bush && (!pos || pos === this.me?.pos) && !this.place.indoors && at === this.me?.pos) this._fire('foot/leaves', SOUNDS['foot/leaves'], pos, vol * 0.7, 1, 0)
      const wet = o.wet === true ? 1 : Number.isFinite(o.wet) ? clamp(o.wet, 0, 1) : this.covered || PLACES[this.env].indoors ? 0 : this.wet
      const deep = this._deep(pos)
      if (deep > 0.3) id = 'step:wade'; else if (deep > 0.04) id = 'step:water'
      else if (wet > 0.3 && id !== 'step:water') this._fire('step:wet', SOUNDS['step:wet'], pos, vol * wet, 1, 0)
      // shoes stay wet for a while after coming in from the rain
      else if (this.shoes > 0.15 && this.place.indoors) this._fire('step:slick', SOUNDS['step:slick'], pos, vol * this.shoes, 1, 0)
    }
    if (GUNS.has(name) && pos && this.score && this.me?.pos) { const p = this.me.pos, d = Math.hypot(pos.x - p.x, pos.z - p.z); if (d > 3.5 && d < 45) this.score.danger(0.14) }
    this._fire(id, SOUNDS[id], pos, vol, Number.isFinite(o.pitch) ? o.pitch : bend, Number.isFinite(o.delay) ? clamp(o.delay, 0, 10) : 0, id, o.cut)
    if (TAILS[id]) this._tail(id, pos, vol)
    if (name === 'busted') this._fire('cuffs', SOUNDS.cuffs, null, 0.8, 1, 0)
    return undefined
  }

  // 0 in the open, 1 with a wall between: one ray per place and moment, a few per frame, remembered for a while
  _behind(p, d) {
    const W = this.game?.world, L = this.L
    if (!W?.raycast || this.place.indoors || this.under || d < 5 || d > 140) return 0
    const key = Math.round(p.x / 3) * 73856093 ^ Math.round((p.y || 0) / 4) * 83492791 ^ Math.round(p.z / 3) * 19349663, now = this.ctx.currentTime, m = this.walls ||= new Map()
    let w = m.get(key)
    if (w && now - w.at < 0.5 + d * 0.01) return w.v
    if (this.rays <= 0) return w ? w.v : 0
    this.rays--
    const y = (p.y || 0) + 1, dx = p.x - L.x, dy = y - L.y, dz = p.z - L.z, l = Math.hypot(dx, dy, dz) || 1
    let v = 0
    try { const r = this.ray ||= { o: new Vector3(), d: new Vector3(), hit: {} }; r.o.set(L.x, L.y, L.z); r.d.set(dx / l, dy / l, dz / l); v = W.raycast(r.o, r.d, l - 1.5, r.hit) ? 1 : 0 } catch (e) { v = 0 }
    if (m.size > 160) m.clear()
    // one ray that just catches a corner is not a wall yet
    if (w) { w.v += (v - w.v) * 0.7; w.at = now; return w.v }
    m.set(key, { v: v * 0.85, at: now })
    return v * 0.85
  }

  // What stands round the listener: one ray a time, in turn to six sides, for how much the street answers; and the trees.
  _around(dt, game) {
    if ((this.lookT = (this.lookT ?? 0) - dt) > 0) return
    this.lookT = 0.2
    const L = this.L, W = game.world, far = this.far ||= [60, 60, 60, 60, 60, 60], i = this.side = ((this.side || 0) + 1) % 6
    if (W?.raycast && !this.place.indoors) {
      const r = this.ray ||= { o: new Vector3(), d: new Vector3(), hit: {} }
      r.o.set(L.x, L.y, L.z); r.d.set(Math.sin(i * 1.0472), 0.04, Math.cos(i * 1.0472))
      const h = W.raycast(r.o, r.d, 60, r.hit)
      far[i] = h ? h.distance : 60
      let k = 0, close = 0
      for (const d of far) { k += (1 - d / 60) / 6; if (d < 13) close++ }
      this.mix.walls(k)
      const roofed = !!this.world.sky.low && close >= 2
      if (roofed !== !!this.roofed) { this.roofT = (this.roofT || 0) + 0.2; if (this.roofT > 0.5) { this.roofed = roofed; this.roofT = 0; this._place() } } else this.roofT = 0
    }
    // leaves within forty metres, the near ones most
    if (i % 3) return
    let sum = 0, near = 99
    for (const t of game.plants?.list || []) {
      const P = t.P
      if (!P) continue
      for (let q = 0; q < t.n; q++) { const o = q * 12, dx = P[o] - L.x, dz = P[o + 2] - L.z, d = dx * dx + dz * dz; if (d > 1600) continue; const tall = P[o + 9] || 1; sum += Math.min(1.5, (P[o + 8] || 1) * 0.3) * (tall > 2.5 ? 1 : 0.35) / (1 + d / 90); if (tall < 2 && this.me?.pos) { const mx = P[o] - this.me.pos.x, mz = P[o + 2] - this.me.pos.z, m = mx * mx + mz * mz; if (m < near && Math.abs(P[o + 1] - this.me.pos.y) < 1.5) near = m } }
    }
    this.trees = clamp(sum / 3, 0, 1.4); this.bush = near < 0.6
  }

  // metres of water somebody stands in: the sea, or a flooded street
  _deep(pos) {
    const g = this.game, p = pos || this.me?.pos
    if (!g || !p || this.place.indoors) return 0
    const wade = p === this.me?.pos ? (this.me.vis?._gait?.wade || 0) * 0.55 : 0
    return Math.max(wade, g.weatherEvents?.depthAt?.(p) || 0)
  }

  // what lies underfoot when the caller did not say: the floor of the room, or the map
  _ground(name, id, pos) {
    const f = this.place.floor
    if (this.place.indoors) return name === 'step' ? FLOORS[f] || id : f === 'carpet' ? 'shell:soft' : id
    if (name === 'step') return id
    const s = pos && this.game?.nav?.surfAt?.(pos.x, pos.z)
    return SOFT.has(s) ? 'shell:soft' : s === 6 || s === 255 ? 'none' : id
  }

  // walls answer a shot at once, streets after a moment, and far away only the roll is left
  _tail(id, pos, vol) {
    const [g, pitch] = TAILS[id], p = this.place, d = pos ? Math.hypot(pos.x - this.L.x, (pos.y || 0) - this.L.y, pos.z - this.L.z) : 0
    if (id.startsWith('explosion') && d < 11 && !this.me?.vehicle) this._fire('earRing', SOUNDS.earRing, null, 1 - d / 14, 1, 0.12)
    if (this.under) return
    const kind = p.indoors && d < p.reach ? 'tail:room' : d > 85 ? 'tail:far' : 'tail:open'
    this._fire(kind, SOUNDS[kind], pos, vol * g, pitch * (0.94 + Math.random() * 0.12), kind === 'tail:far' ? Math.min(0.5, d / 900) : 0)
  }

  // drop a sound that was only just started, so that a better one can take its place
  // with `must` nothing happens unless the old one was really there.
  swap(old, name, opts) {
    const now = this.ctx?.currentTime
    if (now === undefined) return false
    const found = this.voices.filter((v) => v.id === old && now - v.at < 0.09)
    if (!found.length && opts?.must) return false
    for (const v of found) this._steal(v, now)
    if (name) this.play(name, opts)
    return found.length > 0
  }

  _fire(id, d, pos, vol, pitch, delay, gate = id, cut = 0) {
    const s = pos ? spatial(this.L, pos, d.ref || 7, d.max || 120, d.hf || 45, this.sp) : null
    let loud = d.level * vol * (s ? s.gain : 1)
    if (loud < 0.0012) return
    if (s) { const w = this._behind(pos, s.d); if (w) { loud *= 1 - w * 0.45; s.lp = Math.min(s.lp, 20000 * Math.pow(0.025, w)) } }
    if (s && cut) s.lp = Math.min(s.lp, Math.max(250, cut))
    const now = this.ctx.currentTime, prev = this.last.get(gate)
    if (d.gap !== 0) {
      if (prev && (now - prev.at) * 1000 < (d.gap ?? 22) && loud < prev.loud * 1.5) return
      this.last.set(gate, { at: now, loud })
    }
    const place = s && { gain: s.gain, pan: s.pan, lp: s.lp, d: s.d }, bufs = this.bank?.take(id)
    if (bufs?.length) this._start(id, d, bufs, place, vol, loud, pitch, delay)
    // not made yet, or dropped since: render it and play it if that did not take too long
    else if (this.bank) this.bank.head(id).then((b) => { const late = this.ctx.currentTime - now; if (b && late < (d.late ?? (d.ui ? 0.8 : 0.35))) this._start(id, d, b, place, vol, loud, pitch, Math.max(0, delay - late)) }).catch(() => {})
  }

  _start(id, d, bufs, s, vol, loud, pitch, delay) {
    const now = this.ctx.currentTime
    if (!this._room(id, d, now)) return
    const c = this.ctx, src = c.createBufferSource()
    let v = Math.floor(Math.random() * bufs.length)
    if (bufs.length > 1 && v === this.variant.get(id)) v = (v + 1) % bufs.length
    this.variant.set(id, v)
    src.buffer = bufs[v]
    const loose = d.ui || d.music ? 0 : 0.035
    src.playbackRate.value = clamp(pitch, 0.25, 4) * (1 + (Math.random() - 0.5) * 2 * loose)
    const inside = !s || s.d < this.place.reach, mix = this.mix
    const bus = d.music ? mix.music : d.ui ? mix.ui : d.dry && inside ? mix.sfx : inside ? mix.near : mix.outside
    const amp = gain(c, loud)
    let head = src
    // light impacts are duller than hard ones
    const lp = Math.min(s ? s.lp : 20000, d.soft ? 900 + 17000 * vol * vol : 20000)
    if (lp < 17000) { const f = filter(c, 'lowpass', lp, 0.5); head.connect(f); head = f }
    head.connect(amp)
    if (s) amp.connect(panner(c, s.pan, bus)); else amp.connect(bus)
    if (!d.ui && !d.music && !d.dry) {
      if (this.place !== PLACES.street && inside) amp.connect(mix.rooms)
      else if (d.send) amp.connect(gain(c, d.send * (s ? 1 + Math.min(1.6, s.d / 60) : 1), mix.send))
    }
    if (d.loop) { const end = now + delay + 1.1; amp.gain.setValueAtTime(loud, end - 0.3); amp.gain.linearRampToValueAtTime(0, end); src.start(now + delay); src.stop(end) } else src.start(now + delay)
    const voice = { id, src, amp, prio: d.prio ?? 1, at: now }
    this.voices.push(voice)
    src.onended = () => { const i = this.voices.indexOf(voice); if (i >= 0) this.voices.splice(i, 1); amp.disconnect() }
    if (d.duck && loud > 0.12) mix.duck(d.duck * Math.min(1, loud / d.level + 0.25), d.hold || 0.22)
  }

  // a wordless remark; the clip depends on kind, speaker and take, and is rendered the first time it is needed
  _bark(o, pos, vol) {
    const kind = Object.hasOwn(BARKS, o.kind) ? o.kind : 'chat', d = barkSound(kind), who = Math.abs(Math.floor(o.voice) || 0)
    if (pos) { const s = spatial(this.L, pos, d.ref, d.max, d.hf, this.sp); if (d.level * vol * s.gain < 0.0025) return undefined }
    const now = this.ctx.currentTime, key = who + (pos ? '|' + Math.round(pos.x / 3) + '|' + Math.round(pos.z / 3) : '')
    if (now - (this.barks.get(key) ?? -9) < 0.35) return undefined
    if (this.barks.size > 60) this.barks.clear()
    this.barks.set(key, now)
    const at = pos && { x: pos.x, y: pos.y || 0, z: pos.z }, clip = barkClip(kind, who, Math.floor(Math.random() * 2)), pitch = Number.isFinite(o.pitch) ? o.pitch : 1
    const go = (b) => { if (b && this.ctx.currentTime - now < 0.45) { const s = at ? spatial(this.L, at, d.ref, d.max, d.hf, {}) : null; this._start('bark', d, [b], s, vol, d.level * vol * (s ? s.gain : 1), pitch, 0) } }
    if (clip.buf) go(clip.buf); else clip.ready.then(go).catch(() => {})
    return undefined
  }

  // rolls and cracks from a small set, laid over each other differently every time
  _thunder(o, pos, vol) {
    const roll = SOUNDS['thunder:roll'], crack = SOUNDS['thunder:crack'], r = Math.random
    const d = pos ? Math.hypot(pos.x - this.L.x, pos.z - this.L.z) : 300, close = clamp(1 - d / 480, 0, 1)
    if (close > 0.05) this._fire('thunder:crack', crack, pos, vol * (0.35 + close * 0.65), 0.72 + r() * 0.5, 0)
    let at = close > 0.05 ? 0.12 : 0
    for (let i = 0; i < (close > 0.4 ? 3 : 2); i++) { this._fire('thunder:roll', roll, pos, vol * (0.95 - i * 0.24) * (0.8 + r() * 0.2), 0.62 + r() * 0.6, at); at += 0.4 + r() * 1.5 }
    return undefined
  }

  // Held sounds. `pos` is read every frame, so pass a live vector. Without `pos` (or with a `key`) the same
  // name always means the same loop, and volume 0 ends it.
  loop(name, o = {}) {
    const id = Object.hasOwn(ROUTE, name) ? ROUTE[name]({ ...o, loop: true }) : name
    if (id !== 'club' && !Object.hasOwn(SOUNDS, id)) return IDLE
    let key = o.key ?? (finite(o.pos) ? null : name)
    if (key === null) for (const [k, l] of this.loops) if (l.id === id && l.pos === o.pos) key = k
    let l = this.loops.get(key)
    if (l) { l.handle.set(o); return l.handle }
    if (o.volume === 0) return IDLE
    key ??= '#' + ++this.loopId
    l = { id, d: SOUNDS[id], pos: null, volume: 1, pitch: 1, voice: null }
    l.handle = {
      set: (p) => { if (!p) return; if (p.pos !== undefined) l.pos = finite(p.pos) ? p.pos : null; if (Number.isFinite(p.volume)) l.volume = clamp(p.volume, 0, 1); if (Number.isFinite(p.pitch)) l.pitch = clamp(p.pitch, 0.25, 4); if (l.volume === 0) l.handle.stop() },
      stop: () => { if (this.loops.get(key) === l) this.loops.delete(key); this._unloop(l) },
      get playing() { return !!l.voice },
    }
    l.handle.set(o)
    this.loops.set(key, l)
    if (this.loops.size > 40 && this._thin(l)) return l.handle
    if (l.d && this._heft(l) >= 0.0015) this.bank?.want(id)
    return l.handle
  }
  // too many: of the sound there is most of, the faintest goes; true if that was the new one
  _thin(l) {
    const n = new Map(); let id = l.id, w = null
    l.loud = this._heft(l)
    for (const x of this.loops.values()) { const k = (n.get(x.id) || 0) + 1; n.set(x.id, k); if (k > (n.get(id) || 0)) id = x.id }
    for (const x of this.loops.values()) if (x.id === id && (!w || (x.loud ?? 1) < w.loud)) w = x
    w.handle.stop()
    return w === l
  }
  _unloop(l) {
    const v = l.voice
    if (!v) return
    l.voice = null
    const now = this.ctx.currentTime
    v.src.onended = () => v.dispose()
    v.mute(now); try { v.src.stop(now + 0.5) } catch (e) { /* already stopped */ }
  }
  // how loud a held sound would be at the ears
  _heft(l) { const d = l.d; return d ? d.level * l.volume * (l.pos ? spatial(this.L, l.pos, d.ref || 6, d.max || 60, d.hf || 40, this.sp).gain : 1) : l.volume }
  // The loudest win the places there are, three of a kind at most, so that one big fire does not silence the street.
  _serveLoops(now) {
    const list = this.queue ||= [], same = this.same ||= new Map()
    list.length = 0; same.clear(); this.clubNear = null
    for (const l of this.loops.values()) {
      if (l.id === 'club') { const s = l.pos ? spatial(this.L, l.pos, 6, 70, 60, this.sp) : null; const g = l.volume * (s ? s.gain : 1); if (!this.clubNear || g > this.clubNear.gain) this.clubNear = { gain: g, pan: s ? s.pan : 0, d: s ? s.d : 0 }; continue }
      l.loud = this._heft(l)
      if (l.loud < 0.0015) { if (l.voice) this._unloop(l); continue }
      if (!l.voice && !this.bank?.take(l.id)?.[0]) { this.bank?.want(l.id); continue }
      // one that is playing keeps its place unless clearly beaten
      l.rank = l.loud * (l.voice ? 1.4 : 1)
      list.push(l)
    }
    list.sort(LOUDEST)
    let on = 0
    for (const l of list) { const n = same.get(l.id) || 0; l.pick = on < this.max.loops && n < 3; if (l.pick) { on++; same.set(l.id, n + 1) } else if (l.voice) this._unloop(l) }
    for (const l of list) {
      if (!l.pick) continue
      const d = l.d, s = l.pos ? spatial(this.L, l.pos, d.ref || 6, d.max || 60, d.hf || 40, this.sp) : HERE
      if (l.pos) { const w = this._behind(l.pos, s.d); if (w) { s.gain *= 1 - w * 0.45; s.lp = Math.min(s.lp, 20000 * Math.pow(0.025, w)) } }
      if (!l.voice) {
        const buf = this.bank.take(l.id)[0], v = l.voice = new Emitter(this.ctx, d.ui ? this.mix.ui : s.d < this.place.reach ? this.mix.near : this.mix.outside)
        v.src = this.ctx.createBufferSource(); v.src.buffer = buf; v.src.loop = true; v.src.connect(v.input); v.src.start(now, Math.random() * buf.duration * (d.loop ? 1 : 0)); v.rate = new Glide(v.src.playbackRate, 1)
        if (this.place !== PLACES.street && !d.ui) v.vol.connect(this.mix.rooms)
      }
      l.voice.place(s, d.level * l.volume, now); l.voice.rate.to(l.pitch, now, 0.08)
    }
  }

  // ---- places
  setEnvironment(name, opts) {
    if (!Object.hasOwn(PLACES, name)) name = 'street'
    if (Number.isFinite(opts?.depth)) this.depth = clamp(opts.depth, 0, 1); else if (name !== this.env) this.depth = 1
    if (name === this.env) return
    if (name === 'club' && this.env !== 'club') this.clubOpen = 0.12
    this.env = name
    this._place()
    this._furnish()
  }
  // the held sounds of a room, and when its occasional ones are due
  _furnish() {
    const p = PLACES[this.env], r = Math.random
    for (const h of this.beds.splice(0)) h.stop()
    for (const [n, volume] of p.bed || []) this.beds.push(this.loop(n, { key: 'room:' + n, volume }))
    this.spots = (p.spots || []).map(([n, lo, hi, volume]) => ({ n, lo, hi, volume, t: (0.3 + r() * 0.7) * lo }))
    for (const s of this.spots) if (SOUNDS[s.n]?.lazy) this.bank?.want(s.n)
  }
  _occasional(dt) {
    const r = Math.random
    for (const s of this.spots) {
      if ((s.t -= dt) > 0) continue
      s.t = s.lo + r() * (s.hi - s.lo)
      const a = r() * 6.2832, d = 3 + r() * Math.min(9, this.place.reach * 0.35), pos = { x: this.L.x + Math.sin(a) * d, y: this.L.y, z: this.L.z + Math.cos(a) * d }
      this.play(s.n, s.n === 'bark' ? { kind: r() < 0.5 ? 'laugh' : 'cheer', voice: Math.floor(r() * 24), pos, volume: s.volume } : { pos, volume: s.volume })
    }
  }
  setTalking(on) { if (on === this.talking) return; this.talking = on; this.mix?.talk(on) }
  setBudget(name) {
    const m = BUDGET[name] || BUDGET.high
    if (m === this.max && this.slots) return
    this.max = m
    this._limits(name)
    const w = this.world
    if (!w) return
    const now = this.ctx.currentTime
    this.slots = { traffic: w.traffic.slice(0, m.traffic), sirens: w.sirens.slice(0, m.sirens) }
    for (const s of [...w.traffic.slice(m.traffic), ...w.sirens.slice(m.sirens)]) { s.car = null; s.mute(now) }
  }
  // what is playing right now, for the checks and for anybody watching the budget
  stats() { let held = 0; for (const l of this.loops.values()) if (l.voice) held++; return { voices: this.voices.length, held, loops: this.loops.size, max: this.max, radio: !!this.dial.player, score: !!this.score?.player, mood: this.score?.mood || null, club: !!this.club?.player, MB: +((this.bank?.bytes || 0) / 1e6).toFixed(1), fixedMB: +(kept.bytes / 1e6).toFixed(1), names: this.bank?.size || 0, freed: this.bank?.freed || 0 } }
  // every few seconds: drop what has not been heard for a while
  _clean(dt) {
    if ((this.cleanT = (this.cleanT ?? 5) - dt) > 0) return
    this.cleanT = 4
    const busy = this.busy ||= new Set()
    busy.clear(); busy.add('murmur')
    if (this.wetT > 0) { busy.add('rain:drops'); busy.add('rain:roof') }
    if (this.world?.heli.r1 || this.world?.chopper.r1) { busy.add('heli:rotor'); busy.add('heli:turbine') }
    for (const v of this.voices) busy.add(v.id)
    for (const l of this.loops.values()) if (l.voice) busy.add(l.id)
    for (const s of this.spots) busy.add(s.n)
    this.bank.trim(busy)
  }
  // the two rain loops exist only while it is wet
  _rain(dt) {
    const w = this.world, on = w.sky.rain > 0.005
    if (on) { if (!(this.wetT > 0)) for (const [id, to] of [['rain:drops', 'drops'], ['rain:roof', 'roof']]) this.bank?.want(id).then((b) => { if (b?.[0] && this.wetT > 0) w.sky.addLoop(to, b[0]) }).catch(() => {}); this.wetT = 45 } else if (this.wetT > 0 && (this.wetT -= dt) <= 0) w.sky.dropLoops()
  }
  _place() {
    const p = PLACES[this.under ? 'underwater' : this.env === 'street' && this.roofed ? 'cover' : this.env]
    if (p === this.place) return
    this.place = p
    if (!this.mix) return
    this.mix.place(p, this.under ? 0.12 : 0.35)
    // held sounds are re-routed to the right side of the wall
    for (const l of this.loops.values()) this._unloop(l)
  }

  // make space for one more voice: oldest copy of the same sound first, then oldest of least importance
  _room(id, d, now) {
    const same = this.voices.filter((v) => v.id === id)
    if (same.length >= (d.cap ?? 5)) this._steal(same[0], now)
    if (this.voices.length < this.max.voices) return true
    let w = null
    for (const v of this.voices) if (!w || v.prio < w.prio) w = v
    if (w.prio > (d.prio ?? 1)) return false
    this._steal(w, now)
    return true
  }
  _steal(v, now) {
    const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1)
    v.amp.gain.setTargetAtTime(0, now, 0.012)
    try { v.src.stop(now + 0.08) } catch (e) { /* already ended */ }
  }

  setVolumes(v) {
    if (!v) return
    for (const k of ['master', 'sfx', 'music', 'voice']) if (Number.isFinite(v[k])) this.vol[k] = clamp(v[k], 0, 1)
    this.mix?.setVolumes(this.vol)
  }

  setListener(pos, f, up) {
    const L = this.L
    if (pos) { L.x = pos.x; L.y = pos.y; L.z = pos.z }
    if (f) {
      const u = up || { x: 0, y: 1, z: 0 }
      L.fx = f.x; L.fy = f.y; L.fz = f.z
      const x = f.y * u.z - f.z * u.y, y = f.z * u.x - f.x * u.z, z = f.x * u.y - f.y * u.x, n = Math.hypot(x, y, z) || 1
      L.rx = x / n; L.ry = y / n; L.rz = z / n
    }
  }

  _build() {
    if (this.world) return
    const c = this.ctx, out = this.mix.world, cabin = this.mix.cabin, B = this.bank
    this.world = {
      engine: new EngineVoice(c, cabin), life: new CarLife((n, o) => this.play(n, o)), box: new Gearbox(PROFILES.sedan), road: new RoadNoise(c, cabin), car: null, lastSpeed: 0, throttle: 0,
      heli: new HeliVoice(c, cabin), chopper: new HeliVoice(c, out), sky: new WeatherBed(c, out, cabin), chatter: 6, beep: 0, tick: 0, slap: 0, beat: 0,
      amb: new Ambience(c, out, { playGull: (pos) => this.play('gull', { pos, volume: 0.5 + Math.random() * 0.5 }) }),
      traffic: Array.from({ length: TRAFFIC }, (_, i) => { const e = new Emitter(c, out); e.tyres = new TyreWash(c, e.input, i); e.engine = new EngineVoice(c, e.input, { full: false }); e.rpm = 900; return e }),
      sirens: Array.from({ length: SIRENS }, (_, i) => new SirenVoice(c, out, i)),
    }
    const w = this.world, when = (id, fn) => B?.want(id).then((b) => { if (b?.[0]) fn(b[0]) }).catch(() => {})
    when('murmur', (b) => w.amb.addMurmur(b))
    this.club = null
    this.score = new Score(c, this.mix.radio, this.dial.fx, (n) => this.play(n))
  }

  update(dt, game) {
    if (!game) return
    const m = game.camera?.matrixWorld?.elements
    if (m && Number.isFinite(m[12])) { const L = this.L; L.x = m[12]; L.y = m[13]; L.z = m[14]; L.fx = -m[8]; L.fy = -m[9]; L.fz = -m[10]; L.rx = m[0]; L.ry = m[1]; L.rz = m[2] }
    const p = this.me = game.player, car = p?.vehicle || null
    this.dial.powered = !!car && car.driver === p && !car.wrecked && p.alive !== false
    this.dial.service = car && car.driver ? serviceOf(car) : null
    this.stale = 0; this.live = true; this.game = game; this.rays = 5
    if (!this.running) return
    this._build()
    this.setBudget(game.quality?.name)
    const now = this.ctx.currentTime, w = this.world
    dt = clamp(dt || 0, 0.001, 0.1)
    this.mix.worldGain.to(1, now, 0.12)
    this._playerCar(dt, game, car, p, now)
    this._traffic(dt, game, car, now)
    const swim = p?.vis?.state?.swim === 2, indoors = !!PLACES[this.env].indoors
    if (swim !== this.under) { this.under = swim; this._place() }
    w.sky.update(dt, game, this.L, now, !!car, indoors, this.trees || 0); this.wet = w.sky.wet; this.covered = !!w.sky.cover
    this._around(dt, game)
    w.amb.update(dt, game, this.L, now, car, w.sky.rain, w.sky.wet)
    this._water(dt, game, now)
    if (this.spots.length) this._occasional(dt)
    this._rain(dt); this._clean(dt)
    this.shoes = indoors ? Math.max(0, (this.shoes || 0) - dt / 14) : car || this.covered ? this.shoes || 0 : clamp(this.wet, 0, 1)
    this._serveLoops(now)
    this._clubs(dt, now)
    this._listen(game)
    this.score.update(dt, game, !car && this.env !== 'club' && !this.under, now)
    // the story plays its own music unless somebody turns the dial
    this.dial.held = !!this.score.mood && !this.dialled; if (!this.score.told) this.dialled = false
    this.dial.sync()
  }
  setMood(name) { this.score?.setMood(name) }
  setDay(id) { AIR.day = id || null }

  // bubbles, and a heartbeat that quickens as the air runs out
  _water(dt, game, now) {
    const w = this.world
    if (!this.under) { if (this.bubbles) { this.bubbles.stop(); this.bubbles = null } return }
    this.bubbles ||= this.loop('bubbles', { key: 'bubbles' })
    const breath = game.local?.breath ?? game.local?.mover?.breath ?? game._hudState?.breath ?? 1
    w.beat -= dt
    if (breath < 0.4 && w.beat <= 0) { const u = 1 - clamp(breath / 0.4, 0, 1); this.play('heart', { volume: 0.45 + u * 0.55 }); w.beat = 1.05 - u * 0.5 }
  }

  _clubs(dt, now) {
    const inside = this.env === 'club', near = this.clubNear
    if (inside) this.clubOpen += (0.25 + this.depth * 0.75 - this.clubOpen) * Math.min(1, dt * 0.9)
    if (!inside && !near && !this.club) return
    this.club ||= new Club(this.ctx, this.mix.radio)
    if (inside) this.club.update(dt, 0.4 + this.clubOpen * 0.6, this.clubOpen, 0, now)
    else {
      // a jukebox across the room, or a dance floor behind a door
      const here = near && this.place.indoors
      this.club.update(dt, near ? near.gain * (here ? 0.55 : 0.75) : 0, near ? (here ? 0.72 : clamp(0.17 - near.d / 400, 0, 0.17)) : 0, near?.pan || 0, now)
    }
  }

  // being hit counts as being shot at
  _listen(game) {
    if (this.heard === game || !game.events?.on) return
    this.unhear?.()
    this.heard = game
    this.unhear = game.events.on('playerHurt', (e) => { if (e?.by && e.actor === this.me) this.score?.danger(0.5) })
  }

  _playerCar(dt, game, car, p, now) {
    const w = this.world, heli = isHeli(car), kind = car?.def?.kind
    if (car !== w.car) {
      w.car = car; w.spool = 0; w.beep = w.tick = 0; w.braked = false; w.chatter = 3 + Math.random() * 6
      if (car) {
        if (!isHeli(car)) for (const n of READY) this.bank?.want(n)
        w.engine.set(engineOf(car)); w.box.set(PROFILES[w.engine.cls]); w.lastSpeed = car.speed || 0; w.throttle = 0
        w.heli.spool = heli && Math.abs(car.speed || 0) > 4 ? 1 : 0.15
        if (!car.wrecked && !car.hotwire && !(car.fuel <= 0) && !heli && Math.abs(car.speed || 0) < 2) this.play('ignition', { pitch: { bike: 1.35, truck: 0.72, bus: 0.72, boat: 0.9 }[kind] || (w.engine.cls === 'cruiser' ? 0.86 : 1) })
      }
    }
    if (!heli) w.heli.mute(now)
    if (!car) { w.engine.level.to(0, now, 0.12); w.road.silence(now); w.life.car = null; return }
    const speed = Number.isFinite(car.speed) ? car.speed : 0, ctl = game.carControl || {}
    const acc = (speed - w.lastSpeed) / dt; w.lastSpeed = speed
    const mine = car.driver === p, grounded = car.grounded !== false
    // passengers and remote drivers have no pedal data, so infer it from acceleration
    const pedal = mine ? clamp(ctl.throttle || 0, -1, 1) : clamp(acc / 6, 0, 1)
    w.throttle += (pedal - w.throttle) * Math.min(1, dt * 11)
    if (heli) {
      w.engine.level.to(0, now, 0.12)
      this._spin(w.heli, car, Math.max(0, w.throttle), dt, now, 1)
      w.heli.place(HERE, 1, now)
      w.road.update(speed, 0, false, false, false, now, { air: true })
      return
    }
    const boat = w.engine.cls === 'outboard', was = w.box.load || 0, handbrake = mine && !!ctl.handbrake
    let rpm = w.box.update(dt, speed, car.def?.topSpeed || 50, w.throttle, grounded || boat, !boat && handbrake && Math.abs(speed) < 6)
    // the physics knows the revs and the load; the box above only guesses them
    const real = revsOf(car, w.box.p), own = real > 0, cls = w.engine.cls, upshift = own && car.gear > w.gear && w.gear > 0
    if (own) { rpm = real; w.box.load = clamp(Number.isFinite(car.load) ? Math.abs(car.load) : car.shift > 0 ? 0.06 : Math.abs(w.throttle), 0, 1) }
    w.gear = car.gear
    const hot = cls === 'sport' || cls === 'hyper' || cls === 'muscle' || cls === 'bike' || cls === 'vtwin'
    if (hot && rpm > w.box.p.red * 0.6 && (((own ? upshift : w.box.shifted === 1) && was > 0.7) || (was > 0.55 && pedal < 0.1 && Math.random() < dt * 14))) this.play('pop', { volume: 0.4 + Math.random() * 0.6 })
    // no fuel or no key: only the tyres are left
    const alive = car.engineOn ? car.engineOn(ctl) : car.wrecked ? 0 : 1
    const wheels = !!car.wheels?.length && car.wheels[0].slipLat !== undefined
    w.engine.update(rpm, w.box.load, alive > 0 ? 0.65 + 0.35 * Math.min(1, alive) : 0, now, 1, { sick: sickOf(car), speed, back: speed < -0.5 && !boat })
    const soft = car.surf === 3 || car.surf === 4 || car.surf === 5, tyre = boat ? null : tyresOf(car, speed), wet = this.covered ? 0 : this.wet
    w.road.update(speed, Number.isFinite(car.slip) ? car.slip : 0, wheels && tyre ? tyre.on > 0 : grounded, handbrake, soft, now, { wet, hull: boat, open: BIKES.has(cls), tyre: wheels && tyre ? tyre : null, heavy: HEAVY.has(cls) })
    if (tyre && !car.wrecked) w.life.update(dt, car, { cls, p: w.engine.p, speed, pedal, load: w.box.load, x: rpm / w.box.p.red, tyre, handbrake, shifted: w.box.shifted, wet })
    if (car.wrecked) return
    // the small noises: hull slaps, air brakes, reversing beeper, indicators, police radio
    if (boat && Math.abs(speed) > 7) { w.slap -= dt * Math.abs(speed) / 12; if (w.slap <= 0) { w.slap = 0.35 + Math.random() * 1.1; this.play('slap', { volume: clamp(Math.abs(speed) / 26, 0.2, 1) * (0.5 + Math.random() * 0.5) }) } }
    if (HEAVY.has(cls) && !car.body) {
      if (pedal < -0.1 && speed > 1.5) w.braked = true
      if (w.braked && (speed < 0.6 || pedal >= 0)) { w.braked = false; this.play('airBrake') }
      this._beeper(w, dt, speed < -0.4 || (pedal < -0.1 && speed < 0.4), null)
    }
    const side = car.indicator ?? car.indicators ?? car.blinker ?? car.signal
    if (side) { w.tick -= dt; if (w.tick <= 0) { w.tick = 0.36; w.tock = !w.tock; this.play(w.tock ? 'indicatorOn' : 'indicatorOff') } } else w.tick = 0
    // a service channel instead of music, busier as the hunt grows
    if (this.dial.service) { w.chatter -= dt; if (w.chatter <= 0) { const hunt = clamp(p.wanted || 0, 0, 5); w.chatter = (4 + Math.random() * 9) / (1 + hunt * 0.45); this.play(Math.random() < 0.28 + hunt * 0.05 ? 'dispatch' : 'radio', { volume: 0.7 }) } }
  }

  _beeper(s, dt, on, pos) { if (!on) { s.beep = 0; return } s.beep = (s.beep || 0) - dt; if (s.beep <= 0) { s.beep = 0.95; this.play('reverseBeep', pos ? { pos } : { volume: 0.8 }) } }

  // rotor speed builds over a few seconds, then follows the lever
  _spin(h, car, power, dt, now, doppler) {
    const B = this.bank
    if (!h.r1) { const r = B?.get('heli:rotor')?.[0], t = B?.get('heli:turbine')?.[0]; if (r && t) h.load(r, t); else { B?.want('heli:rotor'); B?.want('heli:turbine') } }
    const own = [car.rotor, car.rotorSpeed, car.spool].find(Number.isFinite)
    h.spool = own !== undefined ? clamp(own, 0, 1) : clamp(h.spool + (car.wrecked || !car.driver ? -dt / 6 : dt / 4), 0, 1)
    h.power = (h.power || 0) + (power - (h.power || 0)) * Math.min(1, dt * 3)
    h.drive(h.power, now, doppler)
  }

  _nearest(list, slots, ok, max) {
    const L = this.L, found = []
    for (const v of list) { if (!v?.pos || !ok(v)) continue; const d = (v.pos.x - L.x) ** 2 + (v.pos.y - L.y) ** 2 + (v.pos.z - L.z) ** 2; if (d < max * max) found.push([slots.some((s) => s.car === v) ? d * 0.7 : d, v]) }
    found.sort((a, b) => a[0] - b[0])
    const keep = found.slice(0, slots.length).map((f) => f[1])
    // cars that already have a slot keep it, so loops never jump between vehicles
    for (const s of slots) if (s.car && !keep.includes(s.car)) { s.car = null; s.wait = 0.2 }
    for (const v of keep) if (!slots.some((s) => s.car === v)) { const s = slots.find((x) => !x.car && !(x.wait > 0)); if (s) { s.car = v; s.last = null; s.fresh = true } }
  }

  _move(s, dt, ref, max, hf) {
    const o = spatial(this.L, s.car.pos, ref, max, hf, this.sp)
    const v = s.last === null || s.last === undefined ? 0 : clamp((o.d - s.last) / dt, -70, 70)
    s.last = o.d; s.vr = s.fresh ? v : (s.vr || 0) + (v - (s.vr || 0)) * Math.min(1, dt * 7)
    s.doppler = clamp(343 / (343 + s.vr), 0.84, 1.2)
    return o
  }

  _traffic(dt, game, mine, now) {
    const w = this.world, list = game.vehicles?.list || [], { traffic, sirens } = this.slots
    this._nearest(list, traffic, (v) => v !== mine && v.driver && !v.wrecked && !isHeli(v), 75)
    for (const s of traffic) {
      s.wait = Math.max(0, (s.wait || 0) - dt)
      if (!s.car) { s.mute(now); continue }
      const v = s.car, sp = Math.abs(v.speed || 0), cls = engineOf(v), p = PROFILES[cls]
      if (s.fresh) { s.engine.set(cls); s.box ||= new Gearbox(p); s.box.set(p); s.sp = sp }
      const acc = clamp((sp - s.sp) / dt / 5, 0, 1); s.sp = sp
      s.th = (s.th || 0) + (acc * 0.8 + 0.15 - (s.th || 0)) * Math.min(1, dt * 4)
      const guess = s.box.update(dt, v.speed || 0, v.def?.topSpeed || 48, s.th, true, false), rpm = revsOf(v, p) || guess, o = this._move(s, dt, 5, 75, 34), wall = this._behind(v.pos, o.d)
      if (wall) { o.gain *= 1 - wall * 0.4; o.lp = Math.min(o.lp, 20000 * Math.pow(0.03, wall)) }
      // other people's tyres are heard as well
      const slide = tyresOf(v, sp); s.cry = Math.max(0, (s.cry || 0) - dt)
      if (slide.bite > 0.35 && s.cry <= 0) { s.cry = 0.3 + Math.random() * 0.4; this.play(slide.bite > 0.7 && sp > 9 ? 'skid' : 'car/chirp', { pos: v.pos, volume: slide.bite * 0.8, pitch: HEAVY.has(cls) ? 0.74 : 0.95 + Math.random() * 0.1 }); if (slide.bite > 0.7) s.cry += 0.7 }
      s.engine.update(rpm, s.th, 1, now, s.doppler, { sick: sickOf(v) }); s.tyres.update(sp, this.wet, cls === 'outboard', now)
      s.place(o, BIKES.has(cls) || HEAVY.has(cls) || cls === 'outboard' ? 1.8 : 1.5, now); s.fresh = false
      if (HEAVY.has(cls) && !v.body) { this._beeper(s, dt, (v.speed || 0) < -0.4, v.pos); if (sp > 2) s.rolled = true; else if (s.rolled && sp < 0.5) { s.rolled = false; this.play('airBrake', { pos: v.pos, volume: 0.8 }) } }
    }
    const air = this.choppers ||= [w.chopper]
    this._nearest(list, air, (v) => v !== mine && isHeli(v) && !v.wrecked && v.driver, 420)
    const h = w.chopper
    h.wait = Math.max(0, (h.wait || 0) - dt)
    if (h.car) { if (h.fresh) h.spool = 1; const o = this._move(h, dt, 22, 420, 130); this._spin(h, h.car, clamp(Math.abs(h.car.speed || 0) / 30, 0.2, 1), dt, now, h.doppler); h.place(o, 1.2, now); h.fresh = false } else h.mute(now)
    this._nearest(list, sirens, (v) => v.sirenOn && !v.wrecked, 200)
    for (const s of sirens) {
      s.wait = Math.max(0, (s.wait || 0) - dt)
      if (!s.car) { s.mute(now); continue }
      if (s.fresh || !(s.look > game.time)) { const k = serviceOf(s.car); s.look = (game.time || 0) + 3 + Math.random() * 4; s.set(k === 'ambulance' ? 'hilo' : k === 'fire' ? 'motor' : (game.player?.wanted || 0) > 2 && Math.random() < 0.55 ? 'yelp' : 'wail') }
      const o = this._move(s, dt, 9, 200, 70)
      s.rate.to(s.tune * s.doppler, now, 0.08)
      s.place(o, s.car === mine ? 0.1 : 0.24, now); s.fresh = false
    }
  }

  // runs on a timer: keeps the sequencer ahead and hushes the loops if the game stops updating
  _tick() {
    if (!this.ctx) return
    const hidden = typeof document !== 'undefined' && document.hidden
    if (hidden && !this.comms) { if (this.ctx.state === 'running') { this.ctx.suspend(); this.slept = true } return }
    if (hidden !== this.away) { this.away = hidden; this.mix.away(hidden) }
    if (this.slept) { this.slept = false; this.ctx.resume?.()?.catch?.(() => {}) }
    if (this.ctx.state !== 'running') return
    // wire up the world loops while still in the menu
    if (warm && !this.world) this._build()
    if (this.live && ++this.stale > 16) this.hush()
    if (!this.live && this.loops.size) this._serveLoops(this.ctx.currentTime)
    this.dial.sync()
    this.sequence(hidden ? 1.6 : 0.5) // hidden tabs get one tick a second
  }

  // the group call of a room; null until the first gesture has opened the sound
  openComms() { return this.ctx && this.mix ? (this.comms ||= new Comms(this.ctx, this.mix)) : null }
  closeComms() { this.comms?.close(); this.comms = null }

  sequence(ahead) { this.dial.tick(ahead); this.score?.tick(ahead); this.club?.tick(ahead) }

  hush() {
    this.live = false
    this.dial.powered = false
    if (!this.ctx) return
    this.dial.sync()
    this.mix.worldGain.to(0, this.ctx.currentTime, 0.12)
    this.score?.stop()
    this.club?.update(9, 0, 0, 0, this.ctx.currentTime)
  }

  stopAll() {
    this.hush()
    for (const l of [...this.loops.values()]) l.handle.stop()
    this.bubbles = null; this.under = false; this.env = 'street'; this.beds.length = 0; this.spots = []; this.clubNear = null; this.setTalking(false); this._place(); this.score?.reset(); this.me = null
    const w = this.world
    if (!w) return
    const now = this.ctx.currentTime
    w.car = null; w.engine.level.to(0, now, 0.1); w.road.silence(now); w.amb.silence(now); w.sky.silence(now); w.heli.mute(now)
    for (const s of [...w.traffic, ...w.sirens, w.chopper]) { s.car = null; s.wait = 0.2; s.mute(now) }
  }

  next(d = 1) { this.dial.step(d); this._tuned() }
  tune(i) { this.dial.tune(i); this._tuned() }
  _tuned() {
    this.dialled = true; this.dial.held = false
    if (this.dial.service) return
    if (!this.dial.powered || !this.ctx) return
    this.play('tune')
    this.dial.sync(0.26)
  }
}

// quality: the name of the graphics preset, which sets how much memory sounds may take
export function createAudio(quality) {
  let sys = null
  try { sys = new AudioSystem(); sys.prepare(quality) } catch (e) { sys = null }
  const safe = (fn) => (...a) => { if (!sys) return undefined; try { return fn(...a) } catch (e) { return undefined } }
  // the listeners go away once sound is confirmed running; some browsers refuse the first gesture
  const unlock = safe(() => {
    sys.unlock()
    if (sys.failed || sys.running) for (const n of ['pointerdown', 'keydown', 'touchend']) globalThis.removeEventListener?.(n, unlock, true)
  })
  for (const n of ['pointerdown', 'keydown', 'touchend']) globalThis.addEventListener?.(n, unlock, { capture: true, passive: true })
  return {
    init: unlock,
    // returns a handle { set({ pos, volume, pitch }), stop() } when opts.loop is true
    play: (name, opts) => { let h; if (sys) try { h = sys.play(name, opts) } catch (e) { h = undefined } return h || (opts?.loop ? IDLE : undefined) },
    setEnvironment: safe((name, opts) => sys.setEnvironment(name, opts)),
    // take back a sound started a moment ago and play a better one instead
    swap: safe((old, name, opts) => sys.swap(old, name, opts)),
    // speech is on screen: music and street step back
    setTalking: safe((on) => sys.setTalking(!!on)),
    // 'scene', 'tension', 'chase', 'finale' or null; and the special day the radio joins in with
    setMood: safe((name) => sys.setMood(name)),
    setDay: safe((id) => sys.setDay(id)),
    openComms: safe(() => sys.openComms()),
    closeComms: safe(() => sys.closeComms()),
    clubTime: safe(() => sys.club?.time),
    get environment() { return !sys ? 'street' : sys.under ? 'underwater' : sys.env },
    update: safe((dt, game) => sys.update(dt, game)),
    setVolumes: safe((v) => sys.setVolumes(v)),
    setListener: safe((p, f, u) => sys.setListener(p, f, u)),
    stopAll: safe(() => sys.stopAll()),
    radio: {
      on: safe(() => { sys.dial.powered = true; sys.dial.sync() }),
      off: safe(() => { sys.dial.powered = false; sys.dial.sync() }),
      next: safe(() => sys.next(1)),
      previous: safe(() => sys.next(-1)),
      // 0 to stations.length - 1; anything else is off
      tune: safe((i) => sys.tune(i)),
      stations: STATIONS.map((s) => s.name),
      get service() { return sys?.dial.service ?? null },
      setLabels: safe((l) => { sys.dial.labels = l }),
      get stationName() { return sys ? sys.dial.stationName : null },
      get playing() { return !!sys?.dial.player },
    },
    get state() { return sys?.ctx?.state ?? 'locked' },
    get system() { return sys },
  }
}
