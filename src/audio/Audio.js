// Neon Vice sound system. Everything is synthesised at run time: no files, no requests.
import { SOUNDS, STEP_OF, bank } from './oneshots.js'
import { createMixer, street } from './mixer.js'
import { EngineVoice, Emitter, Gearbox, PROFILES, RoadNoise, SirenVoice, WARM as CARS } from './engine.js'
import { Ambience, crickets } from './ambience.js'
import { Radio, WARM as MUSIC } from './radio.js'
import { clamp, gain, filter, panner } from './dsp.js'

const MAX_VOICES = 24, TRAFFIC = 3, SIRENS = 3
let warmed = false, warm = false
const profile = (car) => (PROFILES[car.def?.class] ? car.def.class : 'sedan')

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

export class AudioSystem {
  constructor() {
    this.ctx = null; this.mix = null; this.failed = false; this.offline = false
    this.vol = { master: 0.8, sfx: 0.9, music: 0.6 }
    this.L = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0 }
    this.voices = []; this.last = new Map(); this.variant = new Map(); this.sp = {}
    this.live = false; this.stale = 0; this.unlockAt = 0
    this.dial = new Radio()
    this.bank = null
  }

  // builds every buffer in the background while the menu is up, so nothing stalls mid-game
  prepare() {
    if (!this.bank && typeof OfflineAudioContext !== 'undefined') {
      this.bank = bank()
      const jobs = [street, ...MUSIC, ...CARS, crickets]
      const step = () => { const j = jobs.shift(); if (!j) { warm = true; return } try { j() } catch (e) { /* built on demand instead */ } setTimeout(step, 40) }
      if (!warmed) { warmed = true; setTimeout(step, 60) }
    }
    return this.bank?.ready
  }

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
    this.dial.attach(ctx, this.mix.radio)
  }

  get running() { return !!this.ctx && (this.offline || this.ctx.state === 'running') }
  get ready() { return !!this.ctx && (this.running || performance.now() - this.unlockAt < 700) }

  play(name, opts) {
    if (!this.ready) return
    const o = opts || {}, id = name === 'step' ? STEP_OF[o.surf] || STEP_OF[0] : name
    const d = Object.hasOwn(SOUNDS, id) ? SOUNDS[id] : null, bufs = this.bank?.get(id)
    if (!d || !bufs?.length) return
    const vol = clamp(Number.isFinite(o.volume) ? o.volume : 1, 0, 1), pos = o.pos && Number.isFinite(o.pos.x) && Number.isFinite(o.pos.z) ? o.pos : null
    const s = pos ? spatial(this.L, pos, d.ref || 7, d.max || 120, d.hf || 45, this.sp) : null
    const loud = d.level * vol * (s ? s.gain : 1)
    if (loud < 0.0012) return
    const now = this.ctx.currentTime, ms = now * 1000, prev = this.last.get(id)
    if (prev && ms - prev.at < (d.gap ?? 22) && loud < prev.loud * 1.5) return
    if (!this._room(id, d, now)) return
    this.last.set(id, { at: ms, loud })

    const c = this.ctx, src = c.createBufferSource()
    let v = Math.floor(Math.random() * bufs.length)
    if (bufs.length > 1 && v === this.variant.get(id)) v = (v + 1) % bufs.length
    this.variant.set(id, v)
    src.buffer = bufs[v]
    const loose = d.ui || d.music ? 0 : 0.035
    const rate = clamp(Number.isFinite(o.pitch) ? o.pitch : 1, 0.25, 4) * (1 + (Math.random() - 0.5) * 2 * loose)
    src.playbackRate.value = rate
    const bus = d.music ? this.mix.music : d.ui ? this.mix.ui : this.mix.sfx
    const amp = gain(c, loud)
    let head = src
    // light impacts are duller than hard ones
    const lp = Math.min(s ? s.lp : 20000, d.soft ? 900 + 17000 * vol * vol : 20000)
    if (lp < 17000) { const f = filter(c, 'lowpass', lp, 0.5); head.connect(f); head = f }
    head.connect(amp)
    if (s) { amp.connect(panner(c, s.pan, bus)) } else amp.connect(bus)
    if (d.send) amp.connect(gain(c, d.send * (s ? 1 + Math.min(1.6, s.d / 60) : 1), this.mix.send))
    src.start(now)
    const voice = { id, src, amp, prio: d.prio ?? 1, at: now }
    this.voices.push(voice)
    src.onended = () => { const i = this.voices.indexOf(voice); if (i >= 0) this.voices.splice(i, 1); amp.disconnect() }
    if (d.duck && loud > 0.12) this.mix.duck(d.duck * Math.min(1, loud / d.level + 0.25), d.hold || 0.22)
  }

  // make space for one more voice: oldest copy of the same sound first, then oldest of least importance
  _room(id, d, now) {
    const same = this.voices.filter((v) => v.id === id)
    if (same.length >= (d.cap ?? 5)) this._steal(same[0], now)
    if (this.voices.length < MAX_VOICES) return true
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
    for (const k of ['master', 'sfx', 'music']) if (Number.isFinite(v[k])) this.vol[k] = clamp(v[k], 0, 1)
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
    const c = this.ctx, out = this.mix.world
    this.world = {
      engine: new EngineVoice(c, out), box: new Gearbox(PROFILES.sedan), road: new RoadNoise(c, out), car: null, lastSpeed: 0, throttle: 0,
      amb: new Ambience(c, out, { playGull: (pos) => this.play('gull', { pos, volume: 0.5 + Math.random() * 0.5 }) }),
      traffic: Array.from({ length: TRAFFIC }, () => { const e = new Emitter(c, out); e.engine = new EngineVoice(c, e.input, { full: false }); e.rpm = 900; return e }),
      sirens: Array.from({ length: SIRENS }, (_, i) => new SirenVoice(c, out, i)),
    }
  }

  update(dt, game) {
    if (!game) return
    const m = game.camera?.matrixWorld?.elements
    if (m && Number.isFinite(m[12])) { const L = this.L; L.x = m[12]; L.y = m[13]; L.z = m[14]; L.fx = -m[8]; L.fy = -m[9]; L.fz = -m[10]; L.rx = m[0]; L.ry = m[1]; L.rz = m[2] }
    const p = game.player, car = p?.vehicle || null
    this.dial.powered = !!car && car.driver === p && !car.wrecked && p.alive !== false
    this.stale = 0; this.live = true
    if (!this.running) return
    this._build()
    const now = this.ctx.currentTime, w = this.world
    dt = clamp(dt || 0, 0.001, 0.1)
    this.mix.worldGain.to(1, now, 0.12)
    this._playerCar(dt, game, car, p, now)
    this._traffic(dt, game, car, now)
    w.amb.update(dt, game, this.L, now, !!car)
    this.dial.sync()
  }

  _playerCar(dt, game, car, p, now) {
    const w = this.world
    if (car !== w.car) {
      w.car = car
      if (car) {
        w.engine.set(profile(car)); w.box.set(PROFILES[w.engine.cls]); w.lastSpeed = car.speed || 0; w.throttle = 0
        if (!car.wrecked && Math.abs(car.speed || 0) < 2) this.play('ignition')
      }
    }
    if (!car) { w.engine.level.to(0, now, 0.12); w.road.silence(now); return }
    const speed = Number.isFinite(car.speed) ? car.speed : 0, ctl = game.carControl || {}
    const acc = (speed - w.lastSpeed) / dt; w.lastSpeed = speed
    const mine = car.driver === p, grounded = car.grounded !== false
    // passengers and remote drivers have no pedal data, so infer it from acceleration
    const pedal = mine ? clamp(ctl.throttle || 0, -1, 1) : clamp(acc / 6, 0, 1)
    w.throttle += (pedal - w.throttle) * Math.min(1, dt * 11)
    const was = w.box.load || 0, handbrake = mine && !!ctl.handbrake
    const rpm = w.box.update(dt, speed, car.def?.topSpeed || 50, w.throttle, grounded, handbrake && Math.abs(speed) < 6)
    const hot = w.engine.cls === 'sport' || w.engine.cls === 'hyper' || w.engine.cls === 'muscle'
    if (hot && rpm > w.box.p.red * 0.6 && ((w.box.shifted === 1 && was > 0.7) || (was > 0.55 && pedal < 0.1 && Math.random() < dt * 14))) this.play('pop', { volume: 0.4 + Math.random() * 0.6 })
    const load = w.box.load
    w.engine.update(rpm, load, car.wrecked ? 0 : 1, now)
    const soft = car.surf === 3 || car.surf === 4 || car.surf === 5
    w.road.update(speed, Number.isFinite(car.slip) ? car.slip : 0, grounded, handbrake, soft, now)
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
    const w = this.world, list = game.vehicles?.list || []
    this._nearest(list, w.traffic, (v) => v !== mine && v.driver && !v.wrecked, 75)
    for (const s of w.traffic) {
      s.wait = Math.max(0, (s.wait || 0) - dt)
      if (!s.car) { s.mute(now); continue }
      const v = s.car, sp = Math.abs(v.speed || 0), cls = profile(v), p = PROFILES[cls]
      if (s.fresh) { s.engine.set(cls); s.box ||= new Gearbox(p); s.box.set(p); s.sp = sp }
      const acc = clamp((sp - s.sp) / dt / 5, 0, 1); s.sp = sp
      s.th = (s.th || 0) + (acc * 0.8 + 0.15 - (s.th || 0)) * Math.min(1, dt * 4)
      const rpm = s.box.update(dt, v.speed || 0, v.def?.topSpeed || 48, s.th, true, false), o = this._move(s, dt, 5, 75, 34)
      s.engine.update(rpm, s.th, 1, now, s.doppler)
      s.place(o, 0.8, now); s.fresh = false
    }
    this._nearest(list, w.sirens, (v) => v.sirenOn && !v.wrecked, 200)
    for (const s of w.sirens) {
      s.wait = Math.max(0, (s.wait || 0) - dt)
      if (!s.car) { s.mute(now); continue }
      const o = this._move(s, dt, 9, 200, 70)
      s.rate.to(s.tune * s.doppler, now, 0.08)
      s.place(o, s.car === mine ? 0.1 : 0.26, now); s.fresh = false
    }
  }

  // runs on a timer: keeps the sequencer ahead and hushes the loops if the game stops updating
  _tick() {
    if (!this.ctx) return
    const hidden = typeof document !== 'undefined' && document.hidden
    if (hidden) { if (this.ctx.state === 'running') { this.ctx.suspend(); this.slept = true } return }
    if (this.slept) { this.slept = false; this.ctx.resume?.()?.catch?.(() => {}) }
    if (this.ctx.state !== 'running') return
    // wire up the world loops while still in the menu
    if (warm && !this.world) this._build()
    if (this.live && ++this.stale > 16) this.hush()
    this.dial.sync()
    this.dial.tick(0.5)
  }

  hush() {
    this.live = false
    this.dial.powered = false
    if (!this.ctx) return
    this.dial.sync()
    this.mix.worldGain.to(0, this.ctx.currentTime, 0.12)
  }

  stopAll() {
    this.hush()
    const w = this.world
    if (!w) return
    const now = this.ctx.currentTime
    w.car = null; w.engine.level.to(0, now, 0.1); w.road.silence(now); w.amb.silence(now)
    for (const s of [...w.traffic, ...w.sirens]) { s.car = null; s.wait = 0.2; s.mute(now) }
  }

  next() {
    this.dial.pos = (this.dial.pos + 1) % 4
    if (!this.dial.powered || !this.ctx) return
    this.play('tune')
    this.dial.sync(0.26)
  }
}

export function createAudio() {
  let sys = null
  try { sys = new AudioSystem(); sys.prepare() } catch (e) { sys = null }
  const safe = (fn) => (...a) => { if (!sys) return undefined; try { return fn(...a) } catch (e) { return undefined } }
  // the listeners go away once sound is confirmed running; some browsers refuse the first gesture
  const unlock = safe(() => {
    sys.unlock()
    if (sys.failed || sys.running) for (const n of ['pointerdown', 'keydown', 'touchend']) globalThis.removeEventListener?.(n, unlock, true)
  })
  for (const n of ['pointerdown', 'keydown', 'touchend']) globalThis.addEventListener?.(n, unlock, { capture: true, passive: true })
  return {
    init: unlock,
    play: safe((name, opts) => sys.play(name, opts)),
    update: safe((dt, game) => sys.update(dt, game)),
    setVolumes: safe((v) => sys.setVolumes(v)),
    setListener: safe((p, f, u) => sys.setListener(p, f, u)),
    stopAll: safe(() => sys.stopAll()),
    radio: {
      on: safe(() => { sys.dial.powered = true; sys.dial.sync() }),
      off: safe(() => { sys.dial.powered = false; sys.dial.sync() }),
      next: safe(() => sys.next()),
      get stationName() { return sys ? sys.dial.stationName : null },
      get playing() { return !!sys?.dial.player },
    },
    get state() { return sys?.ctx?.state ?? 'locked' },
    get system() { return sys },
  }
}
