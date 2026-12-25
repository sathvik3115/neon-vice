// Audition page for src/audio, and the offline checks run by src/audio/check.mjs (window.__audioCheck).
import { AudioSystem, createAudio } from '../../src/audio/Audio.js'
import { PUBLIC_NAMES, SOUNDS, bank } from '../../src/audio/oneshots.js'
import { PROFILES } from '../../src/audio/engine.js'
import { STATIONS, StationPlayer, compose, SONG_BARS } from '../../src/audio/radio.js'
import { createMixer } from '../../src/audio/mixer.js'

const TOP = { compact: 47, sedan: 45, suv: 42, van: 39, muscle: 53, sport: 56, hyper: 62 }

// a stand-in for the Game object, holding only what the audio module reads
function fakeGame() {
  const player = { alive: true, wanted: 0, vehicle: null, pos: { x: 0, y: 0, z: 0 } }
  const g = { player, camera: { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 2, 6, 1] } }, carControl: { throttle: 0, steer: 0, handbrake: false }, vehicles: { list: [] }, nav: { sea: 999, surfAt(x) { return x > this.sea ? 255 : 1 } }, sky: { night: 0 } }
  g.car = (cls, over = {}) => ({ speed: 0, slip: 0, grounded: true, wrecked: false, sirenOn: false, surf: 1, driver: player, def: { class: cls, topSpeed: TOP[cls] }, pos: { x: 0, y: 0, z: 0 }, ...over })
  return g
}

// ---- page -----------------------------------------------------------------
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const audio = createAudio(), game = fakeGame(), S = { speed: 0, throttle: 0, slip: 0, distance: 0, auto: false }
window.__audio = audio
window.__fake = game
const card = (title, ...kids) => el('section', {}, el('h2', { textContent: title }), ...kids)
const slider = (name, min, max, value, step, fn) => {
  const out = el('output', { textContent: value }), i = el('input', { type: 'range', min, max, step, value })
  i.oninput = () => { out.textContent = i.value; fn(+i.value) }
  return el('label', {}, name, i, out)
}
const toggle = (name, fn) => { const b = el('button', { textContent: name }); b.onclick = () => fn(b.classList.toggle('on')); return b }
const button = (name, fn) => el('button', { textContent: name, onclick: fn })

const shots = el('div')
for (const n of PUBLIC_NAMES) {
  if (n === 'step') for (const [i, s] of ['concrete', 'road', 'pavement', 'grass', 'sand', 'dirt', '', 'tarmac'].entries()) { if (s) shots.append(button('step ' + s, () => fire('step', { surf: i, volume: 0.6 }))) }
  else shots.append(button(n, () => fire(n)))
}
const fire = (n, o = {}) => audio.play(n, S.distance ? { ...o, pos: { x: S.distance * 0.5, y: 2, z: 6 - S.distance * 0.866 } } : o)
let burst = null
const cls = el('select'); for (const c in PROFILES) cls.append(el('option', { value: c, textContent: c }))
cls.value = 'sport'
const seat = toggle('In car', (on) => { game.player.vehicle = on ? game.car(cls.value) : null })
cls.onchange = () => { if (game.player.vehicle) game.player.vehicle = game.car(cls.value) }
const station = el('strong'), meter = el('i')
const cop = game.car('sedan', { driver: {}, sirenOn: true, pos: { x: 40, y: 0, z: -30 } })
const traffic = [0, 1, 2].map((i) => game.car(['sedan', 'van', 'sport'][i], { driver: {}, speed: 14 + i * 4, pos: { x: 0, y: 0, z: 0 }, phase: i * 2.1 }))
const report = el('pre')
document.getElementById('app').append(
  card('One-shots', slider('Distance m', 0, 300, 0, 5, (v) => { S.distance = v }), shots, toggle('Hold SMG fire', (on) => { clearInterval(burst); if (on) burst = setInterval(() => fire('smg'), 82) })),
  card('Car', cls, ' ', seat, toggle('Drive itself', (on) => { S.auto = on }), toggle('Handbrake', (on) => { game.carControl.handbrake = on }), toggle('Off road', (on) => { if (game.player.vehicle) game.player.vehicle.surf = on ? 3 : 1 }),
    slider('Speed m/s', -15, 62, 0, 1, (v) => { S.speed = v }), slider('Throttle', -1, 1, 0, 0.05, (v) => { S.throttle = v }), slider('Slip m/s', 0, 16, 0, 0.5, (v) => { S.slip = v })),
  card('World', toggle('Beach', (on) => { game.nav.sea = on ? 12 : 999 }), toggle('Night', (on) => { game.sky.night = on ? 1 : 0 }), toggle('Police siren', (on) => { game.vehicles.list = game.vehicles.list.filter((v) => v !== cop).concat(on ? cop : []) }), toggle('Traffic', (on) => { game.vehicles.list = game.vehicles.list.filter((v) => !traffic.includes(v)).concat(on ? traffic : []) }),
    button('stopAll', () => { audio.stopAll(); running = false }), button('Resume updates', () => { running = true }), slider('Wanted', 0, 5, 0, 1, (v) => { game.player.wanted = v })),
  card('Radio (plays while in car)', el('p', {}, 'Station: ', station), button('Next station', () => audio.radio.next()), toggle('Radio without car', (on) => { running = !on; if (on) { audio.stopAll(); audio.radio.on() } else audio.radio.off() })),
  card('Volume', slider('Master', 0, 1, 0.8, 0.05, (v) => audio.setVolumes({ master: v })), slider('Effects', 0, 1, 0.9, 0.05, (v) => audio.setVolumes({ sfx: v })), slider('Music', 0, 1, 0.6, 0.05, (v) => audio.setVolumes({ music: v })), el('div', { id: 'meter' }, meter)),
  el('section', { className: 'wide' }, el('h2', { textContent: 'Offline checks' }), button('Run checks', async () => { report.textContent = 'Rendering...'; report.textContent = (await check()).text }), report),
)
let running = true, last = performance.now(), T = 0, an = null
const frame = () => {
  requestAnimationFrame(frame)
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt
  const v = game.player.vehicle
  if (v) {
    if (S.auto) { const c = T % 22; game.carControl.throttle = c < 14 ? 1 : c < 16 ? 0 : -1; v.speed += c < 14 ? 8 * (1 - (v.speed / v.def.topSpeed) ** 1.5) * dt : -(c < 16 ? 2 : 11) * dt; v.speed = Math.max(0, v.speed); v.slip = c > 9 && c < 11 ? 9 : 0 } else { v.speed = S.speed; v.slip = S.slip; game.carControl.throttle = S.throttle }
  }
  const a = T * 0.5; cop.pos.x = Math.sin(a) * 60; cop.pos.z = Math.cos(a) * 45
  for (const c of traffic) { c.pos.x = ((T * c.speed + c.phase * 40) % 160) - 80; c.pos.z = -4 - c.phase }
  if (running) audio.update(dt, game)
  station.textContent = audio.radio.stationName ?? 'Radio off'
  const sys = audio.system
  if (sys?.ctx) { if (!an) { an = sys.ctx.createAnalyser(); sys.mix.master.connect(an); an.buf = new Float32Array(2048) } an.getFloatTimeDomainData(an.buf); meter.style.width = Math.max(...an.buf.map(Math.abs)) * 100 + '%' }
}
frame()

// ---- offline checks -----------------------------------------------------------
const R = 48000
function stats(buf) {
  let peak = 0, bad = 0, sum = 0, jump = 0
  const n = buf.length, win = 2400, e = new Float64Array(Math.ceil(n / win))
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c)
    let hp = 0, px = 0, prev = 0
    for (let i = 0; i < n; i++) {
      const x = d[i]
      if (!Number.isFinite(x)) { bad++; continue }
      const a = Math.abs(x); if (a > peak) peak = a
      jump = Math.max(jump, Math.abs(x - prev)); prev = x
      // rough loudness weighting: roll off lows below about 150 Hz
      hp = 0.981 * (hp + x - px); px = x
      e[(i / win) | 0] += hp * hp; sum += hp * hp
    }
  }
  const dB = (v) => 10 * Math.log10(v + 1e-12), ch = buf.numberOfChannels
  return { peak, bad, jump, rms: dB(sum / n / ch), loud: dB(Math.max(...e) / win / ch) }
}
function centroid(buf, from = 0, n = 8192) {
  const d = buf.getChannelData(0).slice(from, from + n)
  let num = 0, den = 0
  for (let k = 1; k < 96; k++) { const f = 60 * Math.pow(2, k / 11.5); if (f > 20000) break; let re = 0, im = 0; const w = (2 * Math.PI * f) / R; for (let i = 0; i < d.length; i++) { re += d[i] * Math.cos(w * i); im += d[i] * Math.sin(w * i) } const p = Math.hypot(re, im); num += p * f; den += p }
  return num / (den || 1)
}

// one sound through the whole system, fired once the compressors have settled
const LEAD = 0.25
async function single(seconds, fn) {
  const c = new OfflineAudioContext(2, Math.ceil((seconds + LEAD) * R), R), sys = new AudioSystem()
  sys.offline = true; sys.vol = { master: 1, sfx: 1, music: 1 }; sys.prepare(); await sys.bank.ready; sys.open(c)
  c.suspend(LEAD).then(() => { fn(sys); c.resume() })
  return c.startRendering()
}

// runs a scripted match through the whole system inside an OfflineAudioContext
async function scene(seconds, script, { volumes = { master: 1, sfx: 1, music: 1 }, radio = 0 } = {}) {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * R), R), sys = new AudioSystem()
  sys.offline = true; sys.vol = volumes; sys.prepare(); sys.open(c); sys.dial.pos = radio
  await sys.bank.ready
  const g = fakeGame(), STEP = 1 / 40
  const tick = (t) => { script(sys, g, t, STEP); sys.dial.tick(0.3) }
  for (let k = 1; k * STEP < seconds; k++) { const at = k * STEP; c.suspend(at).then(() => { try { tick(at) } catch (e) { sys.error = e } c.resume() }) }
  tick(0)
  const buf = await c.startRendering()
  if (sys.error) throw sys.error
  buf.sys = sys
  return buf
}

const GROUPS = ['shots', 'distance', 'radio', 'engines', 'world', 'mix', 'safety']
// runs the named groups; check.mjs gives each its own page so they render side by side
async function check(groups = GROUPS, onBuffer = async () => {}) {
  const want = (g) => groups.includes(g)
  const lines = [], fails = []
  const f = (v, n = 1) => v.toFixed(n).padStart(6)
  const row = async (name, buf, { min = 0.05, max = 1, note = '' } = {}) => {
    const s = stats(buf), ok = !s.bad && s.peak < max && s.peak > min
    if (!ok) fails.push(name)
    lines.push(`${ok ? 'pass' : 'FAIL'}  ${name.padEnd(30)} peak ${s.peak.toFixed(3)}  loudest 50 ms ${f(s.loud)} dB  average ${f(s.rms)} dB${note ? '  ' + note : ''}`)
    await onBuffer(name, buf)
    return s
  }
  const that = (name, ok, note = '') => { if (!ok) fails.push(name); lines.push(`${ok ? 'pass' : 'FAIL'}  ${name}${note ? ': ' + note : ''}`) }
  const head = (h) => lines.push('', h)

  const b = await bank().ready
  if (want('shots')) {
  that('every sound rendered', Object.keys(SOUNDS).every((n) => b.get(n)?.length === SOUNDS[n].n) && !b.error, `${[...b.values()].flat().length} buffers, ${(([...b.values()].flat().reduce((s, x) => s + x.length * x.numberOfChannels * 4, 0)) / 1e6).toFixed(1)} MB${b.error ? ' ' + b.error : ''}`)

  head('One-shots, centred, all volumes at 1, through the master chain')
  for (const n of PUBLIC_NAMES) {
    const surfs = n === 'step' ? [0, 1, 2, 3, 4, 5, 7] : [null]
    for (const s of surfs) {
      const id = n === 'step' ? { 0: 'hard', 1: 'tarmac', 2: 'pave', 3: 'grass', 4: 'sand', 5: 'dirt', 7: 'tarmac' }[s] : n
      await row(n + (s === null ? '' : ` surf ${s}`), await single((SOUNDS[n] || SOUNDS['step:' + id]).dur + 0.4, (sys) => sys.play(n, s === null ? undefined : { surf: s })))
    }
  }
  }

  if (want('distance')) {
  head('Distance: rifle, door and pan')
  // the same take at every distance, so only the distance differs
  const at = async (name, d, x = 0) => single(0.6, (sys) => { const rnd = Math.random; Math.random = () => 0.5; try { sys.play(name, { pos: { x: x * d, y: 0, z: x ? 0 : -d } }) } finally { Math.random = rnd } })
  const near = await at('rifle', 10), mid = await at('rifle', 90), far = await at('rifle', 220), out = await at('door', 130)
  const sn = stats(near), sm = stats(mid), sf = stats(far)
  that('rifle fades with distance', sn.peak > sm.peak * 2 && sm.peak > sf.peak * 1.5 && sf.peak > 0.004, `peaks ${[sn, sm, sf].map((s) => s.peak.toFixed(3)).join(' / ')} at 10, 90, 220 m`)
  const ce = [near, mid, far].map((x) => centroid(x, R * LEAD)); that('distant shots lose highs', ce[0] > ce[1] * 1.15 && ce[1] > ce[2] * 1.15, `spectral centre ${ce.map((x) => Math.round(x)).join(' / ')} Hz`)
  that('door is silent at 130 m', stats(out).peak < 1e-4)
  const right = await at('pistol', 20, 1), e = [0, 1].map((c) => right.getChannelData(c).reduce((s, x) => s + x * x, 0)); that('sound on the right pans right', e[1] > e[0] * 3, `energy ratio ${(e[1] / e[0]).toFixed(1)}`)
  }

  if (want('radio')) {
  head('Radio, 10 s from each chorus, music volume 1')
  for (const [i, st] of STATIONS.entries()) for (const [part, bar] of [['chorus', 12], ['intro', SONG_BARS]]) {
    const c = new OfflineAudioContext(2, R * 10, R), m = createMixer(c), p = new StationPlayer(c, m.radio, st, { bar })
    p.fade(1, 0.01); p.run(10)
    await row(`${st.name} ${part}`, await c.startRendering(), { note: `${p.song.bpm} bpm` })
    if (part === 'chorus') { const songs = Array.from({ length: 12 }, (_, k) => compose(st, k)), u = new Set(songs.map((s) => JSON.stringify([s.root, s.prog, s.lead]))); that(`${st.name} writes different songs`, u.size === 12, `12 of 12 unique, ${(SONG_BARS * 240 / st.bpm / 60).toFixed(1)} min each`) }
  }
  }

  if (want('engines')) {
  head('Engines: full throttle from rest, lift off, brake (10 s)')
  for (const k in PROFILES) {
    let car = null
    const top = []
    const buf = await scene(10, (sys, g, t, dt) => {
      if (!car) { car = g.car(k, { driver: null }); g.player.vehicle = car; car.driver = g.player }
      g.carControl.throttle = t < 0.8 ? 0 : t < 7.4 ? 1 : t < 8.4 ? 0 : -1
      car.speed = Math.max(0, car.speed + (t < 0.8 ? 0 : t < 7.4 ? 9.5 * (1 - (car.speed / TOP[k]) ** 1.5) : t < 8.4 ? -2 : -14) * dt)
      sys.update(dt, g); top.push([sys.world.box.gear, Math.round(sys.world.box.rpm)])
    }, { radio: 3 })
    await row('engine ' + k, buf, { note: `gear ${Math.max(...top.map((x) => x[0])) + 1} of ${PROFILES[k].gears.length}, up to ${Math.max(...top.map((x) => x[1]))} rpm` })
  }
  let sk = null
  await row('tyre screech', await scene(3, (sys, g, t, dt) => { if (!sk) { sk = g.car('sport', { speed: 20 }); sk.driver = g.player; g.player.vehicle = sk } sk.slip = t > 0.5 && t < 2 ? 10 : 0; sys.update(dt, g) }, { radio: 3 }))
  }

  if (want('world')) {
  head('World loops')
  await row('ambience city', await scene(6, (sys, g, t, dt) => sys.update(dt, g)), { min: 0.004 })
  await row('ambience beach at night', await scene(8, (sys, g, t, dt) => { g.nav.sea = 10; g.sky.night = 1; sys.update(dt, g) }), { min: 0.02 })
  const beach = await scene(8, (sys, g, t, dt) => { g.nav.sea = 10; sys.world && (sys.world.amb.gull = Math.min(sys.world.amb.gull, 2)); sys.update(dt, g) }); await row('ambience beach by day', beach, { min: 0.02 })
  let pol = null
  await row('siren passing by', await scene(6, (sys, g, t, dt) => { pol ||= g.car('sedan', { driver: {}, sirenOn: true, speed: 20 }); g.vehicles.list = [pol]; pol.pos.x = -60 + t * 20; pol.pos.z = -4; sys.update(dt, g) }))
  }

  if (want('mix')) {
  head('Whole mix')
  let mine = null, cops = null, most = 0
  const war = await scene(9, (sys, g, t, dt) => {
    if (!mine) { mine = g.car('hyper'); mine.driver = g.player; g.player.vehicle = mine; g.player.wanted = 5; cops = [0, 1, 2, 3].map((i) => g.car('sedan', { driver: {}, sirenOn: true, speed: 20, pos: { x: i * 6 - 9, y: 0, z: -8 - i * 3 } })); g.vehicles.list = [mine, ...cops] }
    g.carControl.throttle = 1; mine.speed = Math.min(60, t * 9); mine.slip = 9
    const i = Math.round(t * 40)
    if (t > 1) { if (i % 3 === 0) sys.play('smg', { pos: { x: 2, y: 1, z: 0 } }); if (i % 4 === 0) sys.play('rifle', { pos: { x: -6, y: 1, z: -9 } }); if (i % 10 === 0) sys.play('shotgun', { pos: { x: 5, y: 1, z: 2 } }); if (i % 5 === 0) sys.play('crash', { pos: { x: 0, y: 0, z: 0 } }); if (i % 40 === 0) sys.play('explosion', { pos: { x: 0, y: 0, z: -6 } }) }
    sys.update(dt, g); most = Math.max(most, sys.voices.length)
  })
  await row('gunfight, sirens, explosions', war)
  that('no more than 24 one-shots at once', most <= 24, `peak ${most}`)
  let quiet = null
  const stop = await scene(5, (sys, g, t, dt) => { quiet ||= g.car('muscle', { speed: 20 }); quiet.driver = g.player; g.player.vehicle = quiet; g.vehicles.list = [g.car('sedan', { sirenOn: true, driver: {}, pos: { x: 5, y: 0, z: 0 } })]; if (t < 2) sys.update(dt, g); else if (t < 2.03) sys.stopAll() })
  const tail = new AudioBuffer({ length: R, numberOfChannels: 2, sampleRate: R }); for (const c of [0, 1]) tail.copyToChannel(stop.getChannelData(c).slice(R * 4), c)
  that('stopAll silences everything', stats(tail).peak < 0.001 && stats(stop).peak > 0.05, `peak ${stats(tail).peak.toExponential(1)} two seconds later`)
  let n = 0
  await single(0.2, (sys) => { for (let i = 0; i < 12; i++) sys.play('pistol'); n = sys.voices.length }); that('identical sounds in the same instant play once', n === 1, `${n} voice`)
  }

  if (want('safety')) {
  head('Interface safety')
  const keep = [globalThis.AudioContext, globalThis.OfflineAudioContext]
  let threw = null
  const poke = (a) => { a.play('pistol'); a.play('nope'); a.play('toString'); a.play('step', { surf: 99, volume: NaN }); a.play('door', { pos: null }); a.play(); a.update(0.016, fakeGame()); a.update(0.016, null); a.update(); a.setVolumes({ master: 0.5 }); a.setVolumes(); a.setListener({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }); a.radio.on(); a.radio.next(); a.radio.off(); a.stopAll(); void a.radio.stationName }
  try { poke(createAudio()); globalThis.AudioContext = undefined; globalThis.OfflineAudioContext = undefined; const a = createAudio(); poke(a); a.init(); poke(a) } catch (err) { threw = err } finally { [globalThis.AudioContext, globalThis.OfflineAudioContext] = keep }
  that('no throw before a gesture or without Web Audio', !threw, threw ? String(threw) : '')
  const dial = createAudio(), seen = Array.from({ length: 4 }, () => { dial.radio.next(); return dial.radio.stationName })
  that('dial cycles three stations and off', new Set(seen).size === 4 && seen.includes(null), seen.map((s) => s ?? 'off').join(', '))

  }

  return { lines, fails, text: lines.join('\n') }
}
window.__audioCheck = check
window.__audioGroups = GROUPS
