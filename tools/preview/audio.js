// Audition page for src/audio, and the offline checks run by src/audio/check.mjs (window.__audioCheck).
import { AudioSystem, BUDGET, createAudio } from '../../src/audio/Audio.js'
import { LATEST_NAMES, PUBLIC_NAMES, SOUNDS, ROUTE, bank } from '../../src/audio/oneshots.js'
import { NEW_NAMES } from '../../src/audio/more.js'
import { BARKS, barkClip } from '../../src/audio/voices.js'
import { PLACES } from '../../src/audio/places.js'
import { PROFILES, sirenLoop } from '../../src/audio/engine.js'
import { STATIONS, playerFor, compose, SONG_BARS } from '../../src/audio/radio.js'
import Soundscape from '../../src/systems/soundscape.js'
import { MOODS } from '../../src/audio/score.js'
import { Bank, LIMITS } from '../../src/audio/bank.js'
import { createMixer } from '../../src/audio/mixer.js'
import { contacts } from '../../src/physics/contacts.js'
import { BANDS, features, apart, fft, spectrum } from '../physics/listen.mjs'
// the checks compare every take, so nothing is thinned out or dropped here
bank().keep = true

const TOP = { compact: 47, sedan: 45, suv: 42, van: 39, muscle: 53, sport: 56, hyper: 62, bike: 58, diesel: 31, outboard: 27, truck: 31, bus: 27, boat: 27, heli: 48, cruiser: 40, bigrig: 32, vtwin: 47, twin: 43, single: 27, scooter: 27 }
const KINDS = ['bike', 'truck', 'bus', 'boat', 'heli']

// a stand-in for the Game object, holding only what the audio module reads
function fakeGame() {
  const player = { alive: true, wanted: 0, vehicle: null, pos: { x: 0, y: 0, z: 0 } }
  const g = { player, camera: { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 2, 6, 1] } }, carControl: { throttle: 0, steer: 0, handbrake: false }, vehicles: { list: [] }, nav: { sea: 999, surfAt(x) { return x > this.sea ? 255 : 1 } }, sky: { night: 0 }, npcs: { list: [] }, local: { breath: 1 },
    weather: { state: 'clear', rain: 0, wetness: 0, wind: { x: 0, y: 0, z: 0 } }, roof: 0, world: { raycast: (o, d, max, out) => (g.roof ? Object.assign(out || {}, { distance: g.roof }) : null) } }
  g.car = (cls, over = {}) => ({ speed: 0, slip: 0, grounded: true, wrecked: false, sirenOn: false, surf: 1, driver: player, def: { class: cls, kind: KINDS.includes(cls) ? cls : undefined, topSpeed: TOP[cls] }, pos: { x: 0, y: 0, z: 0 }, ...over })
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
let burst = null, voiceNo = 0
const handles = {}
const extra = el('div')
for (const n of NEW_NAMES) {
  if (n === 'bark' || n === 'glass' || n === 'metal') continue
  extra.append(button(n, () => fire(n)))
}
for (const [n, o] of [['glass', { size: 'small' }], ['glass', { size: 'large' }], ['metal', { weight: 'light' }], ['metal', { weight: 'heavy' }], ['raceStart', { step: 3 }], ['raceStart', { step: 0 }], ['step', { wet: true }], ['step', { surf: 6 }], ...KINDS.slice(0, 4).map((kind) => ['horn', { kind }])]) extra.append(button(n + ' ' + (o.wet ? 'wet' : o.surf === 6 ? 'water' : Object.values(o)[0]), () => fire(n, o)))
const latest = el('div'), beds = el('div')
for (const n of LATEST_NAMES) if (SOUNDS[n].loop) beds.append(toggle(n, (on) => { if (on) handles[n] = audio.play(n, { loop: true, pos: S.distance ? { x: S.distance * 0.5, y: 2, z: 6 - S.distance * 0.866 } : undefined }); else handles[n]?.stop() })); else latest.append(button(n, () => fire(n)))
const speech = el('div'); for (const kind in BARKS) speech.append(button(kind, () => fire('bark', { kind, voice: voiceNo })))
const held = el('div')
for (const n of ['fire', 'scrape', 'spray', 'elevator', 'crowd', 'club', 'bubbles']) held.append(toggle(n, (on) => { if (on) handles[n] = audio.play(n, { loop: true, pos: S.distance ? { x: S.distance * 0.5, y: 2, z: 6 - S.distance * 0.866 } : undefined }); else handles[n]?.stop() }))
const where = el('select'); for (const n in PLACES) if (n !== 'underwater') where.append(el('option', { value: n, textContent: n }))
where.onchange = () => audio.setEnvironment(where.value)
const people = (n) => { game.npcs.list = Array.from({ length: n }, (_, i) => ({ alive: true, pos: { x: Math.sin(i * 2.4) * (5 + i * 0.6), y: 0, z: 6 + Math.cos(i * 2.4) * (5 + i * 0.6) } })) }
const cls = el('select'); for (const c of [...Object.keys(PROFILES).filter((k) => k !== 'diesel' && k !== 'outboard' && k !== 'bike'), ...KINDS]) cls.append(el('option', { value: c, textContent: c }))
cls.value = 'sport'
const seat = toggle('In car', (on) => { game.player.vehicle = on ? game.car(cls.value) : null })
cls.onchange = () => { if (game.player.vehicle) game.player.vehicle = game.car(cls.value) }
const station = el('strong'), meter = el('i')
const cop = game.car('sedan', { driver: {}, sirenOn: true, pos: { x: 40, y: 0, z: -30 } })
const traffic = [0, 1, 2].map((i) => game.car(['sedan', 'van', 'sport'][i], { driver: {}, speed: 14 + i * 4, pos: { x: 0, y: 0, z: 0 }, phase: i * 2.1 }))
const bird = game.car('heli', { driver: {}, speed: 25, pos: { x: 0, y: 30, z: 0 } })
const report = el('pre')
document.getElementById('app').append(
  card('One-shots', slider('Distance m', 0, 300, 0, 5, (v) => { S.distance = v }), shots, toggle('Hold SMG fire', (on) => { clearInterval(burst); if (on) burst = setInterval(() => fire('smg'), 82) })),
  card('Places, props, movement and menus', extra),
  card('Combat, vehicles, services, city, jobs', latest),
  card('Beds and other held sounds', beds),
  card('Voices', slider('Voice', 0, 23, 0, 1, (v) => { voiceNo = v }), speech, el('p', { textContent: 'Even numbers are men, odd numbers are women.' })),
  card('Held sounds', held),
  card('Weather', slider('Rain', 0, 1, 0, 0.05, (v) => { game.weather.rain = v }), slider('Wetness', 0, 1, 0, 0.05, (v) => { game.weather.wetness = v }), slider('Wind m/s', 0, 22, 0, 1, (v) => { game.weather.wind.x = v }), toggle('Under a roof', (on) => { game.roof = on ? 3 : 0 }), button('Thunder near', () => audio.play('thunder', { pos: { x: 90, y: 200, z: -80 } })), button('Thunder far', () => audio.play('thunder', { pos: { x: 600, y: 200, z: -600 }, volume: 0.6 }))),
  card('Places', where, ' ', slider('Club depth', 0, 1, 1, 0.05, (v) => audio.setEnvironment(where.value, { depth: v })), toggle('Swim underwater', (on) => { game.player.vis = { state: { swim: on ? 2 : 0 } } }), slider('Breath', 0, 1, 1, 0.05, (v) => { game.local.breath = v }), slider('People near', 0, 40, 0, 1, people)),
  card('Car', cls, ' ', seat, toggle('Drive itself', (on) => { S.auto = on }), toggle('Handbrake', (on) => { game.carControl.handbrake = on }), toggle('Indicator', (on) => { if (game.player.vehicle) game.player.vehicle.indicator = on ? 1 : 0 }), toggle('Police radio', (on) => { if (game.player.vehicle) game.player.vehicle.beacon = on }), toggle('Off road', (on) => { if (game.player.vehicle) game.player.vehicle.surf = on ? 3 : 1 }),
    slider('Speed m/s', -15, 62, 0, 1, (v) => { S.speed = v }), slider('Throttle', -1, 1, 0, 0.05, (v) => { S.throttle = v }), slider('Slip m/s', 0, 16, 0, 0.5, (v) => { S.slip = v })),
  card('World', toggle('Beach', (on) => { game.nav.sea = on ? 12 : 999 }), toggle('Night', (on) => { game.sky.night = on ? 1 : 0 }), toggle('Police siren', (on) => { game.vehicles.list = game.vehicles.list.filter((v) => v !== cop).concat(on ? cop : []) }), toggle('Traffic', (on) => { game.vehicles.list = game.vehicles.list.filter((v) => !traffic.includes(v)).concat(on ? traffic : []) }),
    toggle('Helicopter', (on) => { game.vehicles.list = game.vehicles.list.filter((v) => v !== bird).concat(on ? bird : []) }),
    button('stopAll', () => { audio.stopAll(); running = false }), button('Resume updates', () => { running = true }), slider('Wanted', 0, 5, 0, 1, (v) => { game.player.wanted = v })),
  card('Radio (plays while in car)', el('p', {}, 'Station: ', station), button('Previous station', () => audio.radio.previous()), button('Next station', () => audio.radio.next()), toggle('Speech on screen', (on) => audio.setTalking(on)), toggle('Radio without car', (on) => { running = !on; if (on) { audio.stopAll(); audio.radio.on() } else audio.radio.off() })),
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
  const a = T * 0.5; cop.pos.x = Math.sin(a) * 60; cop.pos.z = Math.cos(a) * 45; bird.pos.x = Math.sin(a * 0.6) * 130; bird.pos.z = Math.cos(a * 0.6) * 130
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
async function single(seconds, fn, need = []) {
  const c = new OfflineAudioContext(2, Math.ceil((seconds + LEAD) * R), R), sys = new AudioSystem()
  sys.offline = true; sys.vol = { master: 1, sfx: 1, music: 1 }; sys.prepare(); await sys.bank.ready; await Promise.all(need.map((n) => sys.bank.want(n))); sys.open(c)
  c.suspend(LEAD).then(() => { fn(sys); c.resume() })
  return c.startRendering()
}

// runs a scripted match through the whole system inside an OfflineAudioContext
const OFF = STATIONS.length, QUIET = { radio: OFF }
async function scene(seconds, script, { volumes = { master: 1, sfx: 1, music: 1 }, radio = 0, need = [] } = {}) {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * R), R), sys = new AudioSystem()
  sys.offline = true; sys.vol = volumes; sys.prepare(); sys.open(c); sys.dial.pos = radio
  await sys.bank.ready; await Promise.all(need.map((n) => sys.bank.want(n)))
  const g = fakeGame(), STEP = 1 / 40
  const tick = (t) => { script(sys, g, t, STEP); sys.sequence(0.3) }
  for (let k = 1; k * STEP < seconds; k++) { const at = k * STEP; c.suspend(at).then(() => { try { tick(at) } catch (e) { sys.error = e } c.resume() }) }
  tick(0)
  const buf = await c.startRendering()
  if (sys.error) throw sys.error
  buf.sys = sys
  return buf
}

// a stretch of a longer render
const cut = (buf, a, b) => { const o = new AudioBuffer({ length: Math.round((b - a) * R), numberOfChannels: 2, sampleRate: R }); for (const c of [0, 1]) o.copyToChannel(buf.getChannelData(c).slice(Math.round(a * R), Math.round(b * R)), c); return o }
// average level in dB above and below a corner, to tell muffled from open
function split(buf, hz) {
  const d = buf.getChannelData(0), k = 1 - Math.exp((-2 * Math.PI * hz) / R); let a = 0, b = 0, lo = 0, hi = 0
  for (const x of d) { a += (x - a) * k; b += (a - b) * k; lo += b * b; hi += (x - b) ** 2 }
  return { lo: 10 * Math.log10(lo / d.length + 1e-12), hi: 10 * Math.log10(hi / d.length + 1e-12) }
}
// median pitch of a voice clip by autocorrelation
function pitchOf(buf) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, W = 960, all = []
  let top = 0; for (const x of d) top = Math.max(top, Math.abs(x))
  for (let i = 0; i + W * 2 < d.length; i += 480) {
    let e = 0; for (let j = 0; j < W; j++) e += d[i + j] ** 2
    if (Math.sqrt(e / W) < top * 0.12) continue
    let best = 0, lag = 0; const c = []
    for (let l = Math.floor(sr / 520); l < sr / 65; l++) { let s = 0, q = 0; for (let j = 0; j < W; j += 2) { s += d[i + j] * d[i + j + l]; q += d[i + j + l] ** 2 } c[l] = s / Math.sqrt((e / 2) * q + 1e-9); if (c[l] > best) { best = c[l]; lag = l } }
    // take the shortest lag that is nearly as good, to avoid landing an octave low
    for (let l = Math.floor(sr / 520); l < lag; l++) if (c[l] > best * 0.93 && c[l] >= (c[l - 1] || 0) && c[l] >= (c[l + 1] || 0)) { lag = l; break }
    if (best > 0.55) all.push(sr / lag)
  }
  return all.sort((a, b) => a - b)[all.length >> 1] || 0
}

const GROUPS = ['shots', 'more1', 'more2', 'more3', 'new1', 'new2', 'new3', 'voices', 'weather', 'places', 'held', 'music', 'distance', 'radio', 'engines', 'vehicles', 'world', 'service', 'rooms', 'scape', 'scape2', 'memory', 'mix', 'safety', 'touch', 'drive']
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
  that('every sound rendered', (await b.all(), Object.keys(SOUNDS).every((n) => b.get(n)?.length === (SOUNDS[n].n || 1))) && !b.error, `${[...b.values()].flat().length} buffers, ${(([...b.values()].flat().reduce((s, x) => s + x.length * x.numberOfChannels * 4, 0)) / 1e6).toFixed(1)} MB${b.error ? ' ' + b.error : ''}`)

  head('One-shots, centred, all volumes at 1, through the master chain')
  for (const n of PUBLIC_NAMES) {
    const surfs = n === 'step' ? [0, 1, 2, 3, 4, 5, 7] : [null]
    for (const s of surfs) {
      const id = n === 'step' ? { 0: 'hard', 1: 'tarmac', 2: 'pave', 3: 'grass', 4: 'sand', 5: 'dirt', 7: 'tarmac' }[s] : n
      await row(n + (s === null ? '' : ` surf ${s}`), await single((SOUNDS[n] || SOUNDS['step:' + id]).dur + 0.4, (sys) => sys.play(n, s === null ? undefined : { surf: s })))
    }
  }
  }

  const part = ['more1', 'more2', 'more3'].findIndex(want)
  if (part >= 0) {
    if (!part) head('Places, props, movement, animals, races and menus')
    const list = [...NEW_NAMES.filter((n) => !['bark', 'thunder', 'club', 'glass', 'metal'].includes(n)).map((n) => [n, {}]), ['glass', { size: 'small' }], ['glass', { size: 'large' }], ['metal', { weight: 'light' }], ['metal', { weight: 'heavy' }],
      ['raceStart', { step: 3 }], ['raceStart', { step: 0 }], ['step', { wet: true }], ['step', { surf: 6 }], ['horn', { kind: 'truck' }], ['horn', { kind: 'boat' }], ['horn', { kind: 'bike' }], ['heart', {}], ['slap', {}], ['indicatorOn', {}], ['indicatorOff', {}]]
    for (const [i, [n, o]] of list.entries()) {
      if (i % 3 !== part) continue
      const id = ROUTE[n] ? ROUTE[n](o) : n
      if (!SOUNDS[id]) { that(n, false, 'no such sound'); continue }
      await row([n, ...Object.values(o)].join(' '), await single(Math.min(SOUNDS[id].dur, 16) + 0.4, (sys) => sys.play(n, o), [id]), { min: 0.03 })
    }
  }

  const third = ['new1', 'new2', 'new3'].findIndex(want)
  if (third >= 0) {
    if (!third) head('Combat, vehicles, services, rooms, crowds, jobs')
    for (const [i, n] of LATEST_NAMES.entries()) {
      if (i % 3 !== third) continue
      const d = SOUNDS[n]
      await row(n, await single(Math.min(d.loop ? 1 : d.dur, 16) + 0.4, (sys) => sys.play(n), [n]), { min: d.level < 0.12 ? 0.004 : 0.02, note: d.loop ? 'loop' : d.n > 1 ? `${d.n} variants` : '' })
      if (d.loop) {
        // the seam: the step from the last sample to the first against the largest step inside
        const x = (await b.want(n))?.[0]; if (!x) { that(n, false, 'did not render: ' + (b.error?.message || b.error)); continue } let worst = 0, seam = 0
        for (let c = 0; c < x.numberOfChannels; c++) { const y = x.getChannelData(c); for (let k = 1; k < y.length; k++) worst = Math.max(worst, Math.abs(y[k] - y[k - 1])); seam = Math.max(seam, Math.abs(y[0] - y[y.length - 1])) }
        that(`${n} loops without a click`, seam <= worst * 1.05 + 0.002, `step ${seam.toFixed(4)} at the seam, ${worst.toFixed(4)} inside`)
      }
    }
  }

  if (want('voices')) {
    head('Voices')
    for (const kind in BARKS) { await Promise.all([0, 1, 2, 3].flatMap((v) => [0, 1].map((k) => barkClip(kind, v, k).ready))); await row('bark ' + kind, await single(BARKS[kind][2] + 0.4, (sys) => sys.play('bark', { kind, voice: 2 }))) }
    const f0 = []
    for (let v = 0; v < 24; v++) f0.push(pitchOf(await barkClip('chat', v, 0).ready))
    const men = f0.filter((_, i) => !(i & 1)).sort((a, z) => a - z), women = f0.filter((_, i) => i & 1).sort((a, z) => a - z), mid = (a) => a[a.length >> 1]
    that('women are pitched above men', mid(women) > mid(men) * 1.4 && women[2] > men[9], `men ${Math.round(men[0])} to ${Math.round(men[11])} Hz, women ${Math.round(women[0])} to ${Math.round(women[11])} Hz`)
    that('people do not share one voice', new Set(f0.map((x) => Math.round(x / 4))).size >= 12, `${new Set(f0.map((x) => Math.round(x / 4))).size} distinct pitches among 24`)
    let n = 0
    await single(0.2, (sys) => { for (let i = 0; i < 40; i++) sys.play('bark', { kind: 'chat', voice: i % 4, pos: { x: i, y: 0, z: 0 } }); n = sys.voices.length }); that('a crowd shouting stays within its voice limit', n <= 5, `${n} at once`)
  }

  if (want('weather')) {
    head('Weather')
    const sky = (o, secs = 4) => scene(secs, (sys, g, t, dt) => { Object.assign(g.weather, { rain: o.rain || 0, wetness: o.wet || 0 }); g.weather.wind.x = o.wind || 0; g.roof = o.roof || 0; if (o.car) { g.player.vehicle ||= g.car('sedan', { speed: o.speed || 0 }) } sys.update(dt, g) }, QUIET)
    const L = async (o) => { const x = cut(await sky(o), 2, 4); return { ...stats(x), ...split(x, 1800) } }
    await row('light rain', await sky({ rain: 0.3, wet: 0.5 }), { min: 0.02 }); await row('downpour and gale', await sky({ rain: 1, wet: 1, wind: 18 }))
    const [dry, light, hard, roof, car, windy] = await Promise.all([{}, { rain: 0.25 }, { rain: 1 }, { rain: 1, roof: 3 }, { rain: 1, car: 1 }, { wind: 16 }].map(L))
    that('rain follows its intensity', light.hi > dry.hi + 4 && hard.hi > light.hi + 4, `highs ${[dry, light, hard].map((x) => f(x.hi)).join(' / ')} dB dry, light, hard`)
    that('a roof dulls the rain', roof.hi < hard.hi - 5, `${f(roof.hi)} against ${f(hard.hi)} dB of highs`)
    that('rain is duller again in a car', car.hi < hard.hi - 6, `${f(car.hi)} dB of highs`)
    that('wind is heard', windy.rms > dry.rms + 4, `${f(windy.rms)} against ${f(dry.rms)} dB`)
    const [dryRoad, wetRoad] = await Promise.all([{ car: 1, speed: 26 }, { car: 1, speed: 26, wet: 1 }].map(L))
    that('tyres hiss on a wet road', wetRoad.hi > dryRoad.hi + 2, `${f(wetRoad.hi)} against ${f(dryRoad.hi)} dB of highs`)
    const claps = []
    for (const [n, pos] of [['near', { x: 90, y: 60, z: -80 }], ['near again', { x: 90, y: 60, z: -80 }], ['far', { x: 500, y: 200, z: -600 }]]) { const x = await single(9, (sys) => sys.play('thunder', { pos, volume: 1 })); claps.push(x); await row('thunder ' + n, x, { min: 0.03 }) }
    const [p, q] = claps.map((x) => x.getChannelData(0)); let pq = 0, pp = 0, qq = 0; for (let i = 0; i < p.length; i++) { pq += p[i] * q[i]; pp += p[i] * p[i]; qq += q[i] * q[i] }
    that('no two thunderclaps are the same', Math.abs(pq / Math.sqrt(pp * qq)) < 0.5, `correlation ${(pq / Math.sqrt(pp * qq)).toFixed(2)}`)
    that('thunder keeps rolling', stats(cut(claps[0], 4, 6)).rms > -55, `${f(stats(cut(claps[0], 4, 6)).rms)} dB four seconds in`)
    let ids = []
    await single(0.2, (sys) => { sys.wet = 1; sys.play('step', { surf: 1 }); ids = sys.voices.map((v) => v.id) }); that('steps splash when the ground is wet', ids.includes('step:wet'), ids.join(', '))
    await single(0.2, (sys) => { sys.wet = 1; sys.covered = true; sys.play('step', { surf: 1 }); ids = sys.voices.map((v) => v.id) }); that('steps stay dry under cover', !ids.includes('step:wet'), ids.join(', '))
  }

  if (want('places')) {
    head('Places')
    const shot = (env, d, name = 'rifle') => scene(2.6, (sys, g, t, dt) => { sys.setEnvironment(env); sys.spots = []; sys.update(dt, g); if (Math.abs(t - 1.2) < 0.012) { const rnd = Math.random; Math.random = () => 0.5; sys.play(name, { pos: { x: 0, y: 2, z: 6 - d } }); Math.random = rnd } }, { radio: OFF, volumes: { master: 1, sfx: 1, music: 0 } })
    const far = {}, close = {}
    for (const e of ['street', 'interior', 'hall', 'club']) { far[e] = split(cut(await shot(e, 70), 1.15, 2.2), 1500); if (e !== 'club') close[e] = split(cut(await shot(e, 4, 'door'), 1.45, 2.5), 300) }
    for (const e of ['interior', 'hall', 'club']) that(`${e}: a shot outside is muffled`, far[e].hi < far.street.hi - 10, `${f(far[e].hi)} against ${f(far.street.hi)} dB of highs in the street`)
    that('hall rings longer than a room', close.hall.hi > close.interior.hi + 3, `tail ${f(close.hall.hi)} against ${f(close.interior.hi)} dB`)
    let hearts = 0, bub = 0
    const water = await scene(6, (sys, g, t, dt) => { g.weather.rain = 1; g.local.breath = Math.max(0, 1 - t / 5); g.player.vis = { state: { swim: t > 1.5 ? 2 : 0 } }; sys.update(dt, g); if (sys.voices.some((v) => v.id === 'heart')) hearts++; if (sys.bubbles?.playing) bub++; if (t < 1.4 && hearts) hearts = -999 }, { ...QUIET, need: ['bubbles', 'heart'] })
    await row('going under, breath running out', water, { min: 0.02 })
    that('water swallows the highs', split(cut(water, 2.5, 4), 1500).hi < split(cut(water, 0.5, 1.4), 1500).hi - 12, `${f(split(cut(water, 2.5, 4), 1500).hi)} against ${f(split(cut(water, 0.5, 1.4), 1500).hi)} dB of highs`)
    that('bubbles below, heartbeat only when breath is low', bub > 60 && hearts > 10, `heart in ${hearts} of 240 ticks`)
    const door = await scene(9, (sys, g, t, dt) => { if (t === 0) sys.play('club', { loop: true, pos: { x: 0, y: 2, z: -6 } }); if (t > 4) sys.setEnvironment('club'); const rnd = Math.random; if (!sys.club?.player) Math.random = () => 0.28; try { sys.update(dt, g) } finally { Math.random = rnd } }, { radio: OFF, volumes: { master: 1, sfx: 0, music: 1 } })
    await row('walking into the club', door)
    const co = split(cut(door, 2, 4), 900), ci = split(cut(door, 7, 9), 900)
    const ho = split(cut(door, 2, 4), 2500).hi, hi = split(cut(door, 7, 9), 2500).hi
    that('club music opens up inside', hi > ho + 14 && ci.lo > co.lo, `highs ${f(ho)} dB outside, ${f(hi)} dB inside`)
  }

  if (want('held')) {
    head('Held sounds')
    for (const n of ['fire', 'scrape', 'spray', 'elevator', 'crowd']) {
      let h = null, was = false, id = ROUTE[n] ? ROUTE[n]({ loop: true }) : n
      const x = await scene(4, (sys, g, t, dt) => { if (t === 0) h = sys.play(n, { loop: true, pos: { x: 2, y: 1, z: 3 } }); sys.update(dt, g); if (t > 1 && t < 1.5) was = h.playing; if (Math.abs(t - 2) < 0.012) h.stop() }, { ...QUIET, need: [id] })
      const on = stats(cut(x, 1, 2)), off = stats(cut(x, 3, 4)); that(`${n} holds, then stops`, was && !h.playing && on.rms > off.rms + 3 && !on.bad, `${f(on.rms)} dB held, ${f(off.rms)} dB after`); await onBuffer('held ' + n, x)
    }
    let most = 0, left = -1
    await scene(2, (sys, g, t, dt) => { if (t === 0) for (let i = 0; i < 60; i++) sys.play('fire', { loop: true, pos: { x: i, y: 0, z: 0 } }); sys.update(dt, g); most = Math.max(most, [...sys.loops.values()].filter((l) => l.voice).length); if (t > 1.5) { sys.stopAll(); left = sys.loops.size } }, QUIET)
    that('sixty fires stay within the limit and stopAll clears them', most === 3 && left === 0, `${most} sounding, ${left} left`)
    let mixed = []
    await scene(2, (sys, g, t, dt) => { if (t === 0) { for (let i = 0; i < 60; i++) sys.play('fire', { loop: true, pos: { x: i / 4, y: 0, z: 0 } }); sys.play('scrape', { loop: true, pos: { x: 14, y: 0, z: 0 } }) } sys.update(dt, g); mixed = [...sys.loops.values()].filter((l) => l.voice).map((l) => l.id) }, { ...QUIET, need: ['scrape'] }); that('a big fire leaves room for other held sounds', mixed.includes('scrape') && mixed.filter((n) => n === 'fire').length === 3, mixed.join(', '))
    let same = false, pos = { x: 0, y: 0, z: 0 }
    await single(0.2, (sys) => { const a = sys.play('fire', { loop: true, pos }), z = sys.play('fire', { loop: true, pos }); same = a === z && sys.loops.size === 1; sys.play('rain', { loop: true, volume: 1 }); same &&= sys.loops.size === 1; sys.play('spray', { loop: true }); sys.play('spray', { loop: true, volume: 0 }); same &&= sys.loops.size === 1 }); that('asking twice for one place gives one loop, volume 0 ends it', same)
    const folk = async (n, cars) => split(cut(await scene(5, (sys, g, t, dt) => { if (t === 0) { g.npcs.list = Array.from({ length: n }, (_, i) => ({ alive: true, pos: { x: Math.sin(i) * (4 + i / 3), y: 0, z: 6 + Math.cos(i) * (4 + i / 3) } })); g.vehicles.list = Array.from({ length: cars }, (_, i) => g.car('sedan', { driver: null, speed: 14, pos: { x: Math.sin(i) * 45, y: 0, z: Math.cos(i) * 45 } })) } sys.update(dt, g) }, { ...QUIET, need: ['murmur'] }), 3, 5), 300)
    const none = await folk(0, 0), few = await folk(5, 0), many = await folk(30, 0), jam = await folk(0, 14)
    that('crowd murmur grows with the crowd', few.hi > none.hi + 1 && many.hi > few.hi + 3, `${[none, few, many].map((x) => f(x.hi)).join(' / ')} dB for 0, 5, 30 people`)
    that('traffic bed follows moving cars', jam.hi > none.hi + 4, `${f(jam.hi)} against ${f(none.hi)} dB`)
  }

  if (want('music')) {
    head('Music on foot')
    const run = async (o, secs = 9) => { let heat = 0, calls = [], player = false; const x = await scene(secs, (sys, g, t, dt) => { if (t === 0) { const real = sys.play.bind(sys); sys.play = (n, p) => { calls.push(n); return real(n, p) } } g.ui = { settings: { get: () => o.setting } }; if (o.car) { g.player.vehicle ||= g.car('sedan') } g.player.wanted = o.wanted && t > 1 && t < (o.until || 99) ? o.wanted : 0; if (o.shots && t > 1 && Math.round(t * 40) % 8 === 0) sys.play('smg', { pos: { x: 12, y: 1, z: 0 } }); sys.update(dt, g); heat = sys.score?.heat || 0; player ||= !!sys.score?.player }, { volumes: o.volumes, radio: OFF, need: ['chaseStart', 'chaseLost'] }); return { x, heat, calls, player } }
    const calm = await run({}), hot = await run({ wanted: 4 }), low = await run({ wanted: 1 }), off = await run({ wanted: 4, setting: false }), car = await run({ wanted: 4, car: 1 }), shot = await run({ shots: 1 }), lost = await run({ wanted: 3, until: 6 }), mute = await run({ wanted: 4, volumes: { master: 1, sfx: 1, music: 0 } })
    that('silent when nothing is wrong', !calm.player && !calm.calls.includes('chaseStart'))
    await row('four stars on foot', hot.x)
    const h = stats(cut(hot.x, 6, 9)).rms, l = stats(cut(low.x, 6, 9)).rms, c = stats(cut(calm.x, 6, 9)).rms
    that('tension rises with the stars', h > l + 2 && l > c + 1, `${[c, l, h].map((x) => f(x)).join(' / ')} dB for 0, 1, 4 stars`)
    that('chase stinger, and another when they lose you', hot.calls.filter((n) => n === 'chaseStart').length === 1 && !hot.calls.includes('chaseLost') && lost.calls.includes('chaseLost'), lost.calls.join(', '))
    that('gunfire near the player is enough', shot.player)
    that('dynamicMusic off keeps it silent', !off.player && !off.calls.includes('chaseStart'))
    that('the radio has the car to itself', !car.player)
    const moods = {}
    for (const m of Object.keys(MOODS)) {
      let name = null, at = -1, dial = null
      const x = await scene(13, (sys, g, t, dt) => { g.ui = { settings: { get: () => true } }; g.player.vehicle ||= g.car('sedan', { driver: g.player }); if (t === 0) sys.dial.pos = 0; if (t > 2 && t < 9) sys.setMood(m); else sys.setMood(null); sys.update(dt, g); if (t > 5 && t < 8) { name = sys.score.mood; dial = sys.dial.held } if (t > 12) at = sys.score.bed ? 1 : 0 }, { volumes: { master: 1, sfx: 0, music: 1 } })
      moods[m] = stats(cut(x, 5, 9)).rms
      await row('mood ' + m, cut(x, 5, 9), { min: 0.01 }); that(`${m} plays in a car, holds the radio back and ends`, name === m && dial === true && at === 0)
    }
    that('a chase is louder than a tail', moods.chase > moods.tension + 2 && moods.finale > moods.tension + 2, Object.entries(moods).map(([k, v]) => `${k} ${f(v)}`).join(', '))
    let turned = null
    await scene(5, (sys, g, t, dt) => { g.player.vehicle ||= g.car('sedan', { driver: g.player }); if (t === 0) sys.dial.pos = 0; sys.setMood('chase'); if (Math.abs(t - 3) < 0.012) { sys.dial.next?.(); sys._tuned() } sys.update(dt, g); if (t > 3.5) turned = sys.dial.held }, QUIET); that('turning the dial brings the radio back', turned === false)
    that('obeys the music volume', Math.abs(stats(cut(mute.x, 6, 9)).rms - c) < 1.5, `${f(stats(cut(mute.x, 6, 9)).rms)} dB with music at 0`)
  }

  if (want('vehicles')) {
    head('Bikes, trucks, boats and helicopters')
    const heard = (o, script) => { const calls = []; let car = null; return scene(o.secs || 6, (sys, g, t, dt) => { if (t === 0) { const real = sys.play.bind(sys); sys.play = (n, p) => { calls.push(n); return real(n, p) } } if (!car) { car = g.car(o.kind, { driver: null, ...o.car }); if (o.other) { car.driver = {}; g.vehicles.list = [car] } else { car.driver = g.player; g.player.vehicle = car } } script?.(car, g, t, dt, sys); sys.update(dt, g) }, { ...QUIET, need: ['heli:rotor', 'heli:turbine'] }).then((x) => ({ x, calls })) }
    const heli = await heard({ kind: 'heli', secs: 9 }, (c, g, t) => { g.carControl.throttle = t < 6 ? 0 : 1; c.speed = t < 6 ? 0 : (t - 6) * 6 })
    await row('helicopter, start up and lift', heli.x)
    that('rotor spools up', stats(cut(heli.x, 5, 6)).rms > stats(cut(heli.x, 0.3, 1)).rms + 5, `${f(stats(cut(heli.x, 0.3, 1)).rms)} to ${f(stats(cut(heli.x, 5, 6)).rms)} dB`)
    let rate = []
    await heard({ kind: 'heli', secs: 8, car: { speed: 20 } }, (c, g, t, dt, sys) => { g.carControl.throttle = t < 4 ? 0 : 1; const v = sys.world?.heli.r1?.v; if (t > 3.8 && !rate[0]) rate[0] = v; rate[1] = v }); that('rotor pitch follows the throttle', rate[1] > rate[0] * 1.1, `rate ${rate.map((x) => x?.toFixed(2)).join(' to ')}`)
    await row('helicopter overhead', (await heard({ kind: 'heli', other: 1, car: { speed: 30, pos: { x: -120, y: 30, z: 0 } } }, (c, g, t) => { c.pos.x = -120 + t * 40 })).x)
    await row('saloon passing', (await heard({ kind: 'sedan', other: 1, car: { speed: 25 } }, (c, g, t) => { c.pos.x = -75 + t * 25 })).x, { min: 0.03 })
    await row('motorcycle passing', (await heard({ kind: 'bike', other: 1, car: { speed: 25 } }, (c, g, t) => { c.pos.x = -75 + t * 25 })).x, { min: 0.03 })
    await row('boat passing', (await heard({ kind: 'boat', other: 1, car: { speed: 15 } }, (c, g, t) => { c.pos.x = -45 + t * 15 })).x, { min: 0.03 })
    const truck = await heard({ kind: 'truck', car: { speed: 14 } }, (c, g, t, dt) => { g.carControl.throttle = t < 1 ? 0.6 : -1; c.speed = t < 1 ? 14 : Math.max(-3, c.speed - 6 * dt) })
    await row('truck braking, then reversing', truck.x)
    that('air brakes and reversing beeper', truck.calls.includes('airBrake') && truck.calls.filter((n) => n === 'reverseBeep').length > 1, truck.calls.join(', '))
    const cab = await heard({ kind: 'sedan', secs: 12, car: { beacon: true, indicator: 1 } })
    that('indicator ticks, police radio chatters', cab.calls.filter((n) => n.startsWith('indicator')).length > 20 && cab.calls.some((n) => n === 'radio' || n === 'dispatch'), `${cab.calls.filter((n) => n.startsWith('indicator')).length} ticks in 12 s`)
    const sea = await heard({ kind: 'boat', car: { speed: 20 } }, (c, g) => { g.carControl.throttle = 0.8 }); that('hull slaps at speed', sea.calls.includes('slap'))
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
    const c = new OfflineAudioContext(2, R * 10, R), m = createMixer(c), p = playerFor(c, m.radio, st, { bar })
    p.fade(1, 0.01); p.run(10)
    await row(`${st.name} ${part}`, await c.startRendering(), { note: `${p.song.bpm} bpm` })
    if (part === 'chorus' && !st.talk) { const songs = Array.from({ length: 12 }, (_, k) => compose(st, k)), u = new Set(songs.map((s) => JSON.stringify([s.root, s.prog, s.lead]))); that(`${st.name} writes different songs`, u.size === 12, `12 of 12 unique, ${(SONG_BARS * 240 / st.bpm / 60).toFixed(1)} min each`) }
  }
  }

  if (want('engines')) {
  head('Engines: full throttle from rest, lift off, brake (10 s)')
  await Promise.all(Object.keys(PROFILES).map(async (k) => {
    let car = null
    const top = []
    const buf = await scene(10, (sys, g, t, dt) => {
      if (!car) { car = g.car(k, { driver: null }); g.player.vehicle = car; car.driver = g.player }
      g.carControl.throttle = t < 0.8 ? 0 : t < 7.4 ? 1 : t < 8.4 ? 0 : -1
      car.speed = Math.max(0, car.speed + (t < 0.8 ? 0 : t < 7.4 ? 9.5 * (1 - (car.speed / TOP[k]) ** 1.5) : t < 8.4 ? -2 : -14) * dt)
      sys.update(dt, g); top.push([sys.world.box.gear, Math.round(sys.world.box.rpm)])
    }, { radio: OFF })
    await row('engine ' + k, buf, { note: `gear ${Math.max(...top.map((x) => x[0])) + 1} of ${PROFILES[k].gears.length}, up to ${Math.max(...top.map((x) => x[1]))} rpm` })
  }))
  let sk = null
  await row('tyre screech', await scene(3, (sys, g, t, dt) => { if (!sk) { sk = g.car('sport', { speed: 20 }); sk.driver = g.player; g.player.vehicle = sk } sk.slip = t > 0.5 && t < 2 ? 10 : 0; sys.update(dt, g) }, { radio: OFF }))
  }

  if (want('drive')) {
    head('Cars by what the physics says')
    const wheel = (o = {}) => ({ load: 4300, travel: 0, contact: true, slipLong: 0, slipLat: 0, surf: 1, ...o })
    const ride = (o, secs = 2.4, each) => { let car = null, box = {}; return scene(secs, (sys, g, t, dt) => { if (!car) { car = g.car(o.cls || 'sedan', { speed: o.speed ?? 12, rpm: o.rpm ?? 2500, load: o.load ?? 0.8, gear: 2, hp: o.hp ?? 1000, wheels: [0, 1, 2, 3].map(() => wheel(o.wheel)) }); car.def.mass = o.mass || 1780; if (o.id) car.def.id = o.id; if (o.off) car.engineOn = () => 0; g.player.vehicle = car } g.carControl.throttle = o.load ?? 0.8; g.weather.wetness = o.wet || 0; each?.(car, t, sys, g); sys.update(dt, g); box.sys = sys }, { radio: OFF, need: ['car/spring', 'car/stop', 'car/chirp', 'car/clunk', 'car/stones', 'car/valve', 'car/rattle', 'car/lever', 'car/squeak'] }) }
    const kinds = Object.keys(PROFILES), F = {}
    await Promise.all(kinds.map(async (k) => { const p = PROFILES[k], x = cut(await ride({ cls: k, rpm: p.idle + (p.red - p.idle) * 0.45, speed: 0.6, load: 1 }), 1.2, 2.3); F[k] = features(x.getChannelData(0), R); await onBuffer('steady ' + k, x) }))
    const close = kinds.flatMap((a, i) => kinds.slice(0, i).map((b) => [apart(F[a], F[b]), a, b])).sort((a, b) => a[0] - b[0])
    that('no two kinds of engine are alike at the same share of their revs', close[0][0] > 0.55, `closest: ${close.slice(0, 3).map(([d, a, b]) => `${a} and ${b} ${d.toFixed(2)}`).join(', ')}`)
    // which revs explain the lines in the spectrum best: strong on every multiple of half a turn, nothing in between
    const beat = async (rpm) => { const x = cut(await ride({ cls: 'muscle', rpm, speed: 0.6 }), 1, 2.4).getChannelData(0), N = 65536, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < x.length && i < N; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length)); fft(re, im); const P = (hz) => { const k = Math.round((hz * N) / R); let m = 0; for (let j = k - 1; j <= k + 1; j++) m = Math.max(m, Math.hypot(re[j], im[j])); return m }; let best = [-1, 0]; for (let r = 1200; r < 6000; r += 10) { let on = 0, off = 0; for (let k = 3; k < 30; k++) { on += P((k * r) / 120); off += P(((k + 0.5) * r) / 120) } if (on - off > best[0]) best = [on - off, r] } return best[1] }
    const [a, b] = [await beat(2000), await beat(4000)]; that('the engine follows the revs of the physics', Math.abs(a / 2000 - 1) < 0.03 && Math.abs(b / 4000 - 1) < 0.03, `heard ${a} and ${b} at 2000 and 4000`)
    const dips = (x) => { const d = x.getChannelData(0), w = 960, e = []; for (let i = 0; i + w < d.length; i += w) { let s = 0; for (let j = 1; j < w; j++) s += (d[i + j] - d[i + j - 1]) ** 2; e.push(Math.sqrt(s / w)) } const m = [...e].sort((p, r) => p - r)[e.length >> 1]; return e.filter((v) => v < m * 0.6).length }
    let drops = 0; const well = dips(cut(await ride({ rpm: 3000, speed: 0.6 }, 6), 1, 6)), ill = dips(cut(await ride({ rpm: 3000, speed: 0.6, hp: 60 }, 6, (car, t, sys) => { const o = sys.world?.engine.off; if (o && o !== sys.seen) { sys.seen = o; drops++ } }), 1, 6)); that('a failing engine misses beats', ill > well + 4, `${ill} gaps against ${well} in five seconds, ${drops} set`)
    const hi = async (o) => split(cut(await ride({ speed: 18, load: 0.1, rpm: 2200, ...o }), 1.2, 2.3), 900).hi
    const [roll, slide, lawn, lock, damp, cobble] = await Promise.all([{}, { wheel: { slipLat: 7 } }, { wheel: { slipLat: 7, surf: 3 } }, { wheel: { slipLong: -1 } }, { wheel: { slipLat: 7 }, wet: 1 }, { wheel: { surf: 4 } }].map(hi))
    that('tyres cry when they slide and when they lock', slide > roll + 4 && lock > roll + 4, `${f(roll)} dB rolling, ${f(slide)} sliding, ${f(lock)} locked`)
    const cry = {}; for (const surf of [1, 3]) await ride({ speed: 18, wheel: { slipLat: 7, surf } }, 1.5, (car, t, sys) => { const w = sys.world?.road; if (w && t > 1.2) cry[surf] = [w.gScreech.v, w.gGravel.v] })
    that('on grass they swish instead of crying, on sand they are heard', cry[1][0] > 0.05 && cry[1][1] === 0 && cry[3][0] === 0 && cry[3][1] > 0.05 && cobble > roll + 1, `cry and swish ${cry[1].map((v) => v.toFixed(2)).join(' ')} on tar, ${cry[3].map((v) => v.toFixed(2)).join(' ')} on grass; ${f(cobble)} dB rolling on sand`)
    that('rain does not drown them', damp > roll + 3, `${f(damp)} dB sliding in the wet`)
    const said = async (o, each, secs = 2.4) => { const n = []; await ride(o, secs, (car, t, sys, g) => { if (!sys.spy) { sys.spy = 1; const real = sys.play.bind(sys); sys.play = (k, p) => { n.push(k); return real(k, p) } } each(car, t, g) }); return n }
    const bump = await said({}, (car, t) => { const on = t > 1 && t < 1.05; for (const w of car.wheels) { w.travel = on ? 0.09 : 0; w.load = on ? 21000 : 4300 } }), kerb = await said({}, (car, t) => { for (const w of car.wheels) w.travel = t > 1 && t < 1.08 ? 0.05 : 0 })
    that('springs, and what they stop against', bump.includes('car/stop') && kerb.includes('car/spring') && !kerb.includes('car/stop'), `${bump.join(' ')} | ${kerb.join(' ')}`)
    const count = await said({ wheel: { stop: 0 } }, (car, t) => { if (t > 1) car.wheels[0].stop = 1; for (const w of car.wheels) w.load = t > 1.5 ? 30000 : 4300 }); that('with a counter it is the counter that speaks, once', count.filter((n) => n === 'car/stop').length === 1, count.join(' '))
    const jump = await said({ speed: 16 }, (car, t) => { for (const w of car.wheels) { w.contact = t < 0.8 || t > 1.5; w.load = w.contact ? 4300 : 0 } }); that('landing: rubber catches up', jump.includes('car/chirp'), jump.join(' '))
    const gears = await said({ cls: 'truck', mass: 7400 }, (car, t) => { car.gear = t < 1.2 ? 2 : 3; car.load = t < 1.6 ? 1 : 0; g0(car) }), stop = await said({ speed: 0 }, (car, t, g) => { car.speed = 0; g.carControl.handbrake = t > 1 }); that('a lorry changes gear and lets off its turbo; a handbrake clicks', gears.includes('car/clunk') && gears.includes('car/valve') && stop.includes('car/lever'), `${gears.join(' ')} | ${stop.join(' ')}`)
    const dirt = await said({ speed: 20, wheel: { surf: 5 } }, () => {}, 4); that('stones on a dirt road', dirt.filter((n) => n === 'car/stones').length > 2, `${dirt.filter((n) => n === 'car/stones').length} in four seconds`)
    function g0(car) { car.rpm = 2000 }
  }

  if (want('touch')) {
    head('Contacts, from the event to the ear')
    const order = []
    await single(0.3, (sys) => { for (let i = 0; i < 80; i++) { sys.last.clear(); sys.play('wood/hit', { volume: 0.5 }); order.push(sys.variant.get('wood/hit')) } }, ['wood/hit']); that('a take never comes twice in a row', order.every((v, i) => !i || v !== order[i - 1]) && new Set(order).size >= 4, `${new Set(order).size} takes in 80 blows`)
    const at = { x: 3, y: 1, z: 0 }, one = (o, need = ['sheet/hit'], set = () => {}) => single(1, (sys) => { set(sys); sys.play(need[0], { pos: at, volume: 1, ...o }) }, need)
    const tone = (x) => features(x.getChannelData(0).slice(R * LEAD), R).centre
    const open = tone(await one({})), dull = tone(await one({ cut: 700 })); that('something soft on the other side takes the edge off', dull < open * 0.7, `centre ${dull.toFixed(0)} against ${open.toFixed(0)} Hz`)
    const wall = { x: 18, y: 1, z: -14 }, behind = (hit) => single(1, (sys) => { sys.rays = 5; sys.game = { world: { raycast: () => (hit ? { distance: 6 } : null) } }; const rnd = Math.random; Math.random = () => 0.5; sys.play('car/crash', { pos: wall }); Math.random = rnd }, ['car/crash']) // the same take both times
    // a crash is mostly low, so its centre says little: compare what is left above 1500 Hz with what is left below 400
    const parts = (x) => { const p = spectrum(x.getChannelData(0).slice(R * LEAD), R, false), sum = (a, b) => 10 * Math.log10(p.reduce((s, v, k) => (BANDS[k] >= a && BANDS[k] < b ? s + v : s), 1e-12)); return [sum(0, 400), sum(1500, 1e9)] }
    const x1 = parts(await behind(false)), x2 = parts(await behind(true)), low = x1[0] - x2[0], high = x1[1] - x2[1]; that('a crash behind a building is muffled', high > low + 8 && low > 2, `${high.toFixed(1)} dB less above 1500 Hz, ${low.toFixed(1)} dB less below 400`)
    const tail = async (env) => { const c = new OfflineAudioContext(1, R * 3, R), m = createMixer(c); m.place(PLACES[env], 0.001); const b = new AudioBuffer({ length: 480, sampleRate: R, numberOfChannels: 1 }), y = b.getChannelData(0); for (let i = 0; i < 480; i++) y[i] = Math.sin(i * 1.7) * Math.sin(i * 0.31); const n = c.createBufferSource(); n.buffer = b; n.connect(m.rooms); n.start(0.2); const d = (await c.startRendering()).getChannelData(0), w = 480, e = []; for (let i = 0; i + w < d.length; i += w) { let s = 0; for (let j = 0; j < w; j++) s += d[i + j] ** 2; e.push(s) } let sum = e.reduce((p, q) => p + q, 0), left = sum, k = 0; while (left > sum * 1e-3) left -= e[k++]; return k * w / R - 0.2 }
    const T = {}; for (const k of ['cafe', 'clothes', 'gym', 'bank', 'mall']) T[k] = await tail(k); that('rooms have echoes of their own', T.clothes < T.gym && T.cafe < T.bank && T.bank <= T.mall + 0.05 && new Set(Object.values(T).map((x) => x.toFixed(2))).size >= 4, Object.entries(T).map(([k, v]) => `${k} ${v.toFixed(2)} s`).join(', '))
    let ok = true; try { const c = new OfflineAudioContext(2, 4410, 44100), m = createMixer(c); m.place(PLACES.bank); m.place(PLACES.cafe) } catch (e) { ok = e.message } that('a sound card of 44.1 kHz is no trouble', ok === true, ok === true ? '' : ok)
    const ids = {}; await single(0.3, (sys) => { for (const m of ['metal', 'glass', 'wood', 'plants', 'gravel', 'sand']) { sys.voices.length = 0; sys.play('step', { mat: m }); ids[m] = sys.voices.map((v) => v.id).join('+') } sys.voices.length = 0; sys.litter = () => true; sys.last.clear(); sys.play('step', { surf: 2, pos: at }); ids.shards = sys.voices.map((v) => v.id).join('+') }, ['foot/metal', 'foot/glass', 'foot/leaves', 'foot/gravel', 'step:wood']); that('steps by material, and on broken glass', new Set(Object.values(ids)).size === 7 && ids.shards.includes('foot/glass') && ids.shards.includes('step:pave'), Object.entries(ids).map((x) => x.join(' ')).join(', '))
    const doors = {}; await scene(2, (sys, g, t, dt) => { if (t === 0) sys.setEnvironment('bank'); sys.update(dt, g); if (Math.abs(t - 0.5) < 0.012) { sys.voices.length = 0; sys.play('doorBuilding'); doors.bank = sys.voices.map((v) => v.id).join() ; sys.setEnvironment('policeStation') } if (Math.abs(t - 1) < 0.012) { sys.voices.length = 0; sys.play('doorBuilding'); doors.police = sys.voices.map((v) => v.id).join() } }, { ...QUIET, need: ['door/glass', 'door/metal'] }); that('doors by their place', doors.bank === 'door/glass' && doors.police === 'door/metal', JSON.stringify(doors))
    // the whole way: contacts.emit, soundscape, impacts, engine
    const g = fakeGame(), calls = []; g.time = 0; g.camera.position = { x: 0, y: 2, z: 6 }; g.events = { m: new Map(), on(n, fn) { (this.m.get(n) || this.m.set(n, []).get(n)).push(fn); return () => {} }, emit(n, e) { for (const fn of this.m.get(n) || []) fn(e) } }; g.audio = { play: (n, o) => { calls.push(n); return { set() {}, stop() { calls.push('-' + n) } } }, swap: (o, n) => { calls.push(`${o}>${n}`) }, setTalking() {}, setMood() {}, setDay() {} }; g.systems = { get: () => null }; g.interiors = null
    const S = new Soundscape(g); S.start(); const step = (n = 1) => { for (let i = 0; i < n; i++) { g.time += 1 / 60; for (const b of S.bangs.splice(0)) S._bang(b); S.impacts.update(1 / 60) } }, take = () => calls.splice(0)
    take(); const crate = { id: 1, im: 1 / 12, mass: 12, hx: 0.33, hy: 0.33, hz: 0.33, mat: 'wood' }; contacts.emit({ kind: 'hit', a: crate, matB: 'sand', speed: 4, impulse: 48, pos: { x: 1, y: 0, z: 2 } }); step(); const c1 = take()
    contacts.emit({ kind: 'shatter', a: null, matA: 'glass', sizeA: 1.2, energy: 40, pos: { x: 1, y: 0, z: 2 } }); step(); const c2 = take()
    const v = { id: 'v1', def: { mass: 1500, kind: 'car', length: 4 }, pos: { x: 2, y: 0, z: 1 }, quat: { x: 0, y: 0, z: 0, w: 1 }, speed: 9 }; g.events.emit('vehicleImpact', { vehicle: v, point: v.pos, normal: { x: 1, y: 0, z: 0 }, impact: 9 }); step(); const c3 = take()
    step(30); contacts.emit({ kind: 'hit', a: { id: 2, im: 1 / 1500, mass: 1500, car: v, mat: 'sheet' }, matB: 'concrete', speed: 9, impulse: 13500, normal: { x: 1, y: 0, z: 0 }, pos: v.pos }); g.events.emit('vehicleImpact', { vehicle: v, point: v.pos, normal: { x: 1, y: 0, z: 0 }, impact: 9 }); step(); const c4 = take(); S.stop()
    that('a crate in the sand', c1.includes('wood/hit') && c1.includes('sand/hit'), c1.join(' ')); that('a pane', c2.includes('glass/shatter'), c2.join(' ')); that('a car by the old event', c3.includes('car/crash'), c3.join(' ')); that('and once only when the physics told it too', c4.filter((n) => n === 'car/crash').length === 1, c4.join(' '))
    contacts.emit({ kind: 'hit', a: crate, matB: 'sand', speed: 4, impulse: 48 }); that('silent after stop', !calls.length)
    let peak = 0; const pile = await single(2.5, (sys) => { for (const n of ['car/wreck', 'car/crash', 'car/hit', 'glass/shatter', 'concrete/heavy', 'sheet/bits', 'plastic/bits', 'pipe/heavy']) sys.play(n, { pos: { x: 1, y: 1, z: 3 } }) }, ['car/wreck', 'car/crash', 'car/hit', 'glass/shatter', 'concrete/heavy', 'sheet/bits', 'plastic/bits', 'pipe/heavy']); peak = stats(pile).peak; that('eight crashes at once stay under the ceiling', peak < 1 && peak > 0.3, peak.toFixed(3))
  }

  if (want('world')) {
  head('World loops')
  await row('ambience city', await scene(6, (sys, g, t, dt) => sys.update(dt, g)), { min: 0.004 })
  await row('ambience beach at night', await scene(8, (sys, g, t, dt) => { g.nav.sea = 10; g.sky.night = 1; sys.update(dt, g) }), { min: 0.02 })
  const beach = await scene(8, (sys, g, t, dt) => { g.nav.sea = 10; sys.world && (sys.world.amb.gull = Math.min(sys.world.amb.gull, 2)); sys.update(dt, g) }); await row('ambience beach by day', beach, { min: 0.02 })
  let pol = null
  await row('siren passing by', await scene(6, (sys, g, t, dt) => { pol ||= g.car('sedan', { driver: {}, sirenOn: true, speed: 20 }); g.vehicles.list = [pol]; pol.pos.x = -60 + t * 20; pol.pos.z = -4; sys.update(dt, g) }))
  }

  if (want('service')) {
    head('Services and radio')
    const w = (await Promise.all(['wail', 'yelp', 'hilo', 'motor'].map(async (k) => { const x = sirenLoop(k), y = x.getChannelData(0); let worst = 0; for (let i = 1; i < y.length; i++) worst = Math.max(worst, Math.abs(y[i] - y[i - 1])); return [k, Math.abs(y[0] - y[y.length - 1]) <= worst * 1.1, x.duration] })))
    that('four sirens, each loops cleanly', w.every((x) => x[1]), w.map((x) => `${x[0]} ${x[2].toFixed(1)} s`).join(', '))
    const kinds = {}
    for (const id of ['police', 'ambulance', 'firetruck']) { let c0 = null; const x = await scene(5, (sys, g, t, dt) => { c0 ||= g.car('sedan', { driver: {}, sirenOn: true, beacon: true, carId: id, speed: 18 }); g.time = t; g.vehicles.list = [c0]; c0.pos.x = -45 + t * 18; c0.pos.z = -4; sys.update(dt, g); kinds[id] = sys.world.sirens.find((s) => s.car)?.kind ?? kinds[id] }, QUIET); await row(`${id} siren passing`, x) }
    that('every service has its own siren', kinds.police === 'wail' && kinds.ambulance === 'hilo' && kinds.firetruck === 'motor', JSON.stringify(kinds))
    const chat = async (wanted) => { const calls = []; let car = null, name = null, music = false; await scene(40, (sys, g, t, dt) => { if (t === 0) { const real = sys.play.bind(sys); sys.play = (n, p) => { calls.push(n); return real(n, p) } } if (!car) { car = g.car('sedan', { beacon: true, carId: 'police' }); car.driver = g.player; g.player.vehicle = car } g.player.wanted = wanted; sys.update(dt, g); name = sys.dial.stationName; music ||= !!sys.dial.player }, {}); return { n: calls.filter((x) => x === 'radio' || x === 'dispatch').length, name, music } }
    const calm = await chat(0), hunt = await chat(5)
    that('a squad car has the police channel, not music', !calm.music && calm.name === 'police', String(calm.name)); that('chatter grows with the wanted level', hunt.n > calm.n * 1.4, `${calm.n} calls in 40 s at none, ${hunt.n} at five`)
    let ids = []
    await single(0.3, (sys) => { sys.play('megaphone', { pos: { x: 0, y: 40, z: 0 } }); sys.play('spray', { loop: true, volume: 0.9 }); sys.play('spray', { loop: true, volume: 0.35, key: 'can' }); ids = [...sys.voices.map((v) => v.id), ...[...sys.loops.values()].map((l) => l.id)] }, ['heliSpeaker', 'hose']); that('orders from above use the loudspeaker, a hose is not a spray can', ['heliSpeaker', 'hose', 'spray'].every((n) => ids.includes(n)), ids.join(', '))
  }

  if (want('rooms')) {
    head('Rooms, shots and surfaces')
    const TYPES = ['bank', 'bar', 'cafe', 'clothes', 'diner', 'garage', 'gunshop', 'gym', 'hospital', 'hotel', 'office', 'policeStation', 'safehouse', 'supermarket', 'mall', 'mallSmall', 'fireStation']
    that('every place type has a preset', TYPES.every((n) => PLACES[n]?.indoors)); that('every bed and spot exists', TYPES.every((n) => [...(PLACES[n].bed || []), ...(PLACES[n].spots || [])].every(([k]) => k === 'bark' || SOUNDS[k])))
    for (const n of TYPES) { const x = await scene(6, (sys, g, t, dt) => { if (t === 0) sys.setEnvironment(n); sys.update(dt, g) }, { ...QUIET, need: (PLACES[n].bed || []).map((q) => q[0]) }); await row('room ' + n, cut(x, 1, 6), { min: 0.002 }) }
    const heard = async (env, name, o, need = []) => { let ids = []; await single(0.3, (sys) => { sys.setEnvironment(env); sys.play(name, o); ids = sys.voices.map((v) => v.id) }, need); return ids }
    const near = { x: 3, y: 0, z: 0 }, far = { x: 160, y: 0, z: 0 }, a = await heard('street', 'pistol', { pos: near }), z = await heard('street', 'pistol', { pos: far }), i = await heard('bank', 'pistol', { pos: near })
    that('a shot has a street, a distant and an indoor tail', a.includes('tail:open') && z.includes('tail:far') && i.includes('tail:room'), [a, z, i].map((x) => x.join('+')).join(' / '))
    that('floors differ by place', (await heard('bank', 'step', { surf: 0 })).includes('step:tile') && (await heard('hotel', 'step', { surf: 0 })).includes('step:carpet') && (await heard('bar', 'step', {})).includes('step:wood'))
    that('guns and blows have at least three takes', ['pistol', 'smg', 'shotgun', 'rifle', 'punch', 'knife', 'bat', 'block', 'grenadeBounce', 'molotov', 'explosion', 'shell'].every((n) => SOUNDS[n].n >= 3), ['pistol', 'smg', 'shotgun', 'rifle', 'punch', 'knife', 'bat', 'block'].map((n) => `${n} ${SOUNDS[n].n}`).join(', '))
    let left = []
    await single(0.3, (sys) => { sys.play('levelUp'); sys.swap('levelUp', 'jobLevel'); left = sys.voices.map((v) => v.id) }, ['jobLevel', 'levelUp']); that('swap replaces a sound that has just begun', !left.includes('levelUp') && left.includes('jobLevel'), left.join(', '))
    const street = split(cut(await scene(4, (sys, g, t, dt) => sys.update(dt, g), QUIET), 2, 4), 600), bank = split(cut(await scene(4, (sys, g, t, dt) => { if (t === 0) { sys.setEnvironment('bank'); for (const h of sys.beds) h.stop(); sys.spots = [] } sys.update(dt, g) }, QUIET), 2, 4), 600)
    that('the street bed ducks indoors', bank.hi < street.hi - 6, `${f(bank.hi)} against ${f(street.hi)} dB of highs`)
    let beat = [], muted = null
    await scene(6, (sys, g, t, dt) => { if (t === 0) { muted = sys.club?.time; sys.setEnvironment('club') } sys.update(dt, g); if (t > 3) beat.push([t, sys.club?.time]) }, QUIET)
    const span = (beat.at(-1)[1] - beat[0][1]) / (beat.at(-1)[0] - beat[0][0]); that('clubTime runs with the music', muted === undefined && span > 0.9 && span < 1.1 && beat.every((q, k) => !k || q[1] >= beat[k - 1][1] - 1e-6), `${span.toFixed(3)} s a second`)
  }

  if (want('scape')) {
    head('Soundscape: game events to sounds')
    // the real system against a small stand-in game with a real event list
    const play = async (secs, script) => { const calls = []; let S = null, G = null; const x = await scene(secs, (sys, g, t, dt) => {
      if (t === 0) {
        const real = sys.play.bind(sys), swap = sys.swap.bind(sys), map = {}
        sys.play = (n, p) => { calls.push(n); return real(n, p) }
        g.events = { on: (n, fn) => { (map[n] ||= []).push(fn); return () => { map[n] = map[n].filter((q) => q !== fn) } }, emit: (n, e) => { for (const fn of map[n] || []) fn(e) } }
        g.audio = { play: (n, p) => sys.play(n, p) || { set() {}, stop() {} }, swap: (o, n, p) => { calls.push('-' + o); return swap(o, n, p) }, setEnvironment: (n) => sys.setEnvironment(n), setTalking: (on) => sys.setTalking(on), radio: { setLabels() {} } }
        g.camera.position = { x: 0, y: 2, z: 6 }; g.npcs.byId = new Map(); g.ui = { hud: {}, settings: { get: () => true } }; g.interiors = { list: [], current: null }; g.systems = { get: () => null }; g.quality = { name: 'high' }; g.time = 0
        S = new Soundscape(g); S.start(); G = g
      }
      g.time = t; script(g, t, sys, S); S.update(dt); sys.update(dt, g) }, QUIET); G && (calls.left = [S, G]); S.stop(); return { x, calls, S } }
    const once = (t, at) => Math.abs(t - at) < 0.0124, V = (x, y, z) => ({ x, y, z })
    const e = await play(3, (g, t) => {
      const car = g.car('sedan', { id: 'c1', hp: 1000 }), E = (n, p) => g.events.emit(n, p)
      if (once(t, 0.25)) { g.audio.play('levelUp'); E('jobDone', { kind: 'taxi', level: 2, pay: 90 }) }
      if (once(t, 0.5)) { g.audio.play('collectible'); E('packageFound', { n: 3, of: 100 }) }
      if (once(t, 0.75)) { g.audio.play('levelUp'); E('jumpDone', {}) }
      if (once(t, 1)) { g.audio.play('missionPassed'); E('raceFinished', { pos: 1, of: 4, time: 80 }) }
      if (once(t, 1.25)) E('vehicleHotwired', { vehicle: car })
      if (once(t, 1.5)) { E('refuel', { vehicle: car }); E('fuelEmpty', { vehicle: car }) }
      if (once(t, 1.6)) E('vehicleLid', { vehicle: car, part: 'boot', open: true })
      if (once(t, 1.75)) E('vehicleLid', { vehicle: car, part: 'boot', open: false })
      if (once(t, 1.9)) E('melee', { by: g.player, target: { pos: V(1, 0, 1) }, weapon: 'knife', kind: 'hit' })
      if (once(t, 2)) E('playerDied', { actor: g.player })
      if (once(t, 2.1)) E('busted', { actor: { pos: V(4, 0, 0) } })
      if (once(t, 2.2)) E('robbed', { npc: { pos: V(3, 0, 0) }, place: 'x', alarm: true })
      if (once(t, 2.3)) E('worldEvent', { id: 'w1', kind: 'busker', at: V(9, 0, 0), phase: 'start' })
      if (once(t, 2.4)) E('worldEvent', { id: 'w2', kind: 'protest', at: V(-9, 0, 0), phase: 'joined' })
      if (once(t, 2.5)) E('interiorEntered', { id: 'b', type: 'bank' })
    })
    const need = ['jobLevel', 'packageFound', 'uniqueJump', 'raceWin', 'hotwire', 'ignition', 'fuelPump', 'sputter', 'lidOpen', 'lidShut', 'knife', 'wasted', 'cuffs', 'alarmBell', 'busker', 'chant', 'crowdCheer'], heard = need.filter((n) => e.calls.includes(n) || (n === 'packageFound' && e.calls.includes(n)))
    const audio = new Set(e.calls), missing = need.filter((n) => !audio.has(n)); void heard
    that('events reach their sounds', !missing.length, missing.length ? 'missing ' + missing.join(', ') : `${need.length} of ${need.length}`)
    that('no part of the system stumbled', !e.S.errors, [...(e.S.errors || [])].join('; '))
    await row('the lot together', e.x)
    // failing cars: thresholds, and nothing left behind
    let bad = null, held = [], after = -1
    const c = await play(6, (g, t, sys, S) => { g.carControl.throttle = 0.6; bad ||= g.car('sedan', { id: 'bad', hp: 200, dmg: { flat: 1, loose: 0 }, speed: 18, alarm: 0, driver: g.player }); g.player.vehicle = bad; g.vehicles.list = [bad]; if (t > 2 && t < 4) held = [...sys.loops.values()].map((l) => l.id); if (t > 4) { bad.hp = 1000; bad.dmg = { flat: 0, loose: 0 } } if (t > 5.5) after = [...sys.loops.values()].filter((l) => ['tyreFlap', 'engineKnock', 'scrape'].includes(l.id)).length })
    that('a flat tyre flaps and a dying engine knocks and misfires', held.includes('tyreFlap') && held.includes('engineKnock') && c.calls.includes('misfire'), held.join(', ')); that('a repaired car is quiet again', after === 0, `${after} left`)
    const talk = await play(8, (g, t, sys) => { g.ui.hud._subT = t > 3 && t < 6 ? 1 : 0; if (t === 0) sys.dial.pos = 0; g.player.vehicle ||= g.car('sedan', { driver: g.player }) }); void talk
    const loud = (p, q) => stats(cut(talk.x, p, q)).rms; that('subtitles duck the music', loud(4, 5.8) < loud(1.5, 2.9) - 3, `${f(loud(1.5, 2.9))} dB, ${f(loud(4, 5.8))} dB while talking`)
  }

  if (want('scape2')) {
    head('Soundscape: machines, seasons, storms and story')
    const play = async (secs, script) => { const calls = [], moods = []; let S = null, held = new Set(), left = null; await scene(secs, (sys, g, t, dt) => {
      if (t === 0) {
        const map = {}
        g.events = { on: (n, fn) => { (map[n] ||= []).push(fn); return () => {} }, emit: (n, e) => { for (const fn of map[n] || []) fn(e) } }
        g.audio = { play: (n, p) => { calls.push(n); const l = p?.loop; if (l) held.add(n); return { set() {}, stop() { if (l) held.delete(n) } } }, swap: (o, n) => { calls.push(n) }, setMood: (m) => moods.push(m), setDay: (d) => { g.dayTold = d }, setEnvironment() {}, setTalking() {}, radio: { setLabels() {} }, system: { world: { amb: { crowd: 2 } } } }
        g.camera.position = { x: 0, y: 2, z: 6 }; g.npcs.byId = new Map(); g.ui = { hud: {}, settings: { get: () => true } }; g.systems = { get: () => null }; g.quality = { name: 'high' }; g.sky.hour = 10
        g.interiors = { list: [{ type: 'policeStation', at: [60, 4, 60, 0] }, { type: 'hospital', at: [-90, 4, 0, 0] }], current: null, rooms: new Map(), fronts: { list: [] }, time: 0 }
        g.player.pos = { x: 0, y: 1, z: 6 }
        S = new Soundscape(g); S.start()
      }
      g.time = t; g.interiors.time = t; script(g, t, held); S.update(dt) }, QUIET); S.stop(); left = held.size; return { calls, moods, S, left } }
    const P = (x, z) => ({ x, y: 1, z }), on = {}, note = (held, k) => { for (const n of held) (on[k] ||= new Set()).add(n) }
    let v = {}
    const a = await play(16, (g, t, held) => {
      if (t === 0) {
        v = { truck: g.car('truck', { id: 1, carId: 'firetruck' }), whisk: g.car('van', { id: 2, carId: 'whisk', speed: 3, pos: P(8, 0) }), mix: g.car('truck', { id: 3, carId: 'tumbler', signal: 3, driver: null, pos: P(0, 9) }), back: g.car('truck', { id: 4, carId: 'gravelback', reverse: true, speed: 0.2, driver: null, pos: P(-8, 0) }), hot: g.car('sedan', { id: 5, pos: P(4, 4) }) }
        g.vehicles.list = Object.values(v)
        g.roadworks = { works: { list: new Map([['a', { id: 'a', kind: 'dig', noise: P(20, 0) }], ['b', { id: 'b', kind: 'pave', noise: P(-20, 0) }]]) } }
        g.npcs.list = [{ alive: true, emote: 'sweep', pos: P(22, 2) }]
        g.interiors.fronts.list = [{ id: 'f', kind: 'fire', at: [5, 0, 5], until: 4 }]
        g.weatherEvents = { stalls: { hot: [{ v: v.hot, why: 'heat' }] }, active: (k) => k === 'flood', depthAt: () => 0.2 }
      }
      if (t > 2) v.truck.sirenOn = true
      if (t > 5) { g.player.vehicle = v.hot; v.hot.speed = 12 }
      note(held, t < 14 ? 'day' : 'late'); if (t > 14) g.vehicles.list = []
    })
    const day = on.day || new Set(), miss = (set, l) => l.filter((n) => !set.has(n))
    const m1 = miss(day, ['compressor', 'tarMachine', 'jackhammer', 'sweeper', 'mixerDrum', 'steam', 'wading']); that('machines, water and steam are held', !m1.length, m1.join(', ') || [...day].join(', '))
    that('the hammer works in bursts', a.calls.filter((n) => n === 'jackhammer').length > 1, `${a.calls.filter((n) => n === 'jackhammer').length} bursts`)
    that('an engine starts its siren once, the bay door closes, a truck beeps backwards', a.calls.filter((n) => n === 'sirenStart').length === 1 && a.calls.includes('bayDoor') && a.calls.filter((n) => n === 'reverseBeep').length > 8)
    const b = await play(9, (g, t, held) => {
      const day = t < 3 ? 'marathon' : t < 6 ? 'holiday' : 'none'
      if (t === 0) { g.seasons = { is: (id) => id === g.day }; g.vendors = { near: () => ({ x: 0, y: 1, z: 0, manned: t < 99 }) }; g.npcs.list = [0, 1, 2, 3].map((i) => ({ alive: true, emote: 'clap', pos: P(i, 0) })); g.weatherEvents = { active: (k) => k === 'hurricane' && g.day === 'none' && g.time > 6, depthAt: () => 0, stalls: {} } }
      g.day = day
      const c = day === 'holiday' ? { x: 702, y: 6, z: 950 } : { x: 0, y: 2, z: 6 }; Object.assign(g.camera.position, c)
      if (Math.abs(t - 1) < 0.012) { g.events.emit('worldEvent', { id: 'season-carnival', kind: 'parade', at: P(5, 5), phase: 'start' }); g.events.emit('firework', { x: 30, y: 90, z: 0 }) }
      if (Math.abs(t - 2) < 0.012) g.events.emit('worldEvent', { id: 'season-carnival', kind: 'parade', at: P(5, 5), phase: 'end' })
      note(held, day); if (day === 'holiday') on.told = g.dayTold
    })
    that('marathon, food stand and carnival band', !miss(on.marathon, ['marathonCheer', 'queueTalk', 'carnivalBand']).length && !b.calls.includes('parade'), [...on.marathon].join(', ')); that('bells on the winter market, and the radio joins in', on.holiday.has('holidayBells') && on.told === 'holiday', [...on.holiday].join(', '))
    that('the storm siren sounds from the roofs', on.none?.has('stormSiren') && !on.none.has('carnivalBand')); that('people cheer the fireworks', b.calls.includes('crowdCheer') || b.calls.includes('crowdClap'))
    const c = await play(8, (g, t) => { const st = (k, id = 'x', state = 'play') => ({ on: true, cinema: { active: false }, run: { state, stage: { k }, m: { id } } }); g.story = t < 1 ? { on: true, cinema: { active: true } } : t < 2 ? st('tail') : t < 3 ? st('chase') : t < 4 ? st('kill', 'starfish') : t < 5 ? st('chase', 'x', 'failed') : t < 6 ? { on: true, cinema: { active: false }, run: null, view: { kind: ['tail', 'x'] } } : st('goto') })
    that('the story sets the music', c.moods.join() === [null, 'scene', 'tension', 'chase', 'finale', null, 'tension', null].slice(c.moods[0] === null ? 0 : 1).join(), c.moods.map(String).join(', '))
    that('nothing stumbles and nothing is left', ![a, b, c].some((q) => q.S.errors) && a.left + b.left + c.left === 0, [a, b, c].flatMap((q) => [...(q.S.errors || [])]).join('; ') || `${a.left + b.left + c.left} left`)
  }

  if (want('memory')) {
    head('Memory')
    for (const q of ['low', 'high']) {
      const B = new Bank(SOUNDS, ['pistol', 'uiPick', 'nope']); B.setLimit(q)
      await B.ready
      const warm = B.bytes, L = LIMITS[q]
      let over = 0
      // every sound there is, one after the other, with the clock a minute further each time
      for (const n of Object.keys(SOUNDS)) { await B.want(n); for (const [k, t] of B.used) B.used.set(k, t - 60); B.trim(new Set(['fire'])); over = Math.max(over, B.bytes) }
      const real = [...B.values()].flat().reduce((s, x) => s + x.length * x.numberOfChannels * 4, 0)
      that(`${q}: every sound used once stays within the budget`, over < L.budget + 3e6 && B.freed > 20, `${(warm / 1e6).toFixed(1)} MB warm, ${(over / 1e6).toFixed(1)} at most of ${L.budget / 1e6}, ${B.freed} dropped`)
      that(`${q}: the count matches what is held, busy and everyday sounds stay`, Math.abs(real - B.bytes) < 1 && B.has('fire') && B.has('pistol'))
      const gone = Object.keys(SOUNDS).find((n) => !B.has(n)); const again = await B.head(gone); that(`${q}: a dropped sound comes back`, again?.[0]?.length > 0, gone)
    }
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
  for (const q of ['low', 'medium']) {
    let top = 0, loops = 0, on = 0
    await scene(3, (sys, g, t, dt) => { g.quality = { name: q }; if (t === 0) for (let i = 0; i < 20; i++) sys.play(['fire', 'scrape', 'crowd', 'elevator', 'spray'][i % 5], { loop: true, pos: { x: i, y: 0, z: 0 } }); g.vehicles.list = [0, 1, 2, 3].map((i) => g.car('sedan', { driver: {}, sirenOn: true, pos: { x: i * 4, y: 0, z: -9 } })); for (const n of ['smg', 'pistol', 'rifle', 'crash', 'ricochet', 'glass', 'shotgun', 'thud', 'explosion']) sys.play(n, { pos: { x: 3, y: 0, z: 0 }, pitch: 0.4 }); sys.update(dt, g); const s = sys.stats(); top = Math.max(top, s.voices); loops = Math.max(loops, s.held); on = Math.max(on, sys.world.sirens.filter((x) => x.car).length) }, QUIET)
    const m = BUDGET[q]; that(`${q} quality keeps to its budget`, top <= m.voices && loops <= m.loops && on <= m.sirens, `${top} of ${m.voices} voices, ${loops} of ${m.loops} loops, ${on} of ${m.sirens} sirens`)
  }
  const boom = await scene(5, (sys, g, t, dt) => { sys.update(dt, g); if (t > 1 && Math.round(t * 40) % 6 === 0) { sys.play('explosion', { pos: { x: Math.sin(t * 9) * 4, y: 0, z: 0 } }); sys.play('molotov', { pos: { x: 2, y: 0, z: 0 } }); sys.play('explosionSmall', { pos: { x: -2, y: 0, z: 3 } }) } }, { ...QUIET, need: ['molotov'] })
  await row('explosions on top of each other', boom)
  let quiet = null
  const stop = await scene(5, (sys, g, t, dt) => { quiet ||= g.car('muscle', { speed: 20 }); quiet.driver = g.player; g.player.vehicle = quiet; g.vehicles.list = [g.car('sedan', { sirenOn: true, driver: {}, pos: { x: 5, y: 0, z: 0 } })]; if (t < 2) sys.update(dt, g); else if (t < 2.03) sys.stopAll() })
  const tail = new AudioBuffer({ length: R, numberOfChannels: 2, sampleRate: R }); for (const c of [0, 1]) tail.copyToChannel(stop.getChannelData(c).slice(R * 4), c)
  that('stopAll silences everything', stats(tail).peak < 0.001 && stats(stop).peak > 0.05, `peak ${stats(tail).peak.toExponential(1)} two seconds later`)
  let n = 0
  await single(0.2, (sys) => { for (let i = 0; i < 12; i++) sys.play('pistol'); n = sys.voices.filter((v) => v.id === 'pistol').length }); that('identical sounds in the same instant play once', n === 1, `${n} voice`)
  }

  if (want('safety')) {
  head('Interface safety')
  const keep = [globalThis.AudioContext, globalThis.OfflineAudioContext]
  let threw = null
  const poke = (a) => { a.play('pistol'); a.play('nope'); a.play('fire', { loop: true, pos: { x: NaN } }).stop(); a.play('nope', { loop: true }).set({ volume: 2 }); a.play('bark'); a.play('bark', { kind: 'x', voice: NaN, pos: {} }); a.play('thunder'); a.play('glass', { size: null }); a.setEnvironment('hall'); a.setEnvironment('nope'); a.setEnvironment(); a.setEnvironment('club', { depth: NaN }); void a.environment; a.update(0.016, { player: { vehicle: {} }, weather: {}, npcs: {}, vehicles: {}, events: {}, ui: {} }); a.play('toString'); a.play('step', { surf: 99, volume: NaN }); a.play('door', { pos: null }); a.play(); a.update(0.016, fakeGame()); a.update(0.016, null); a.update(); a.setVolumes({ master: 0.5 }); a.setVolumes(); a.setListener({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }); a.radio.on(); a.radio.next(); a.radio.previous(); a.radio.tune(2); a.radio.tune(); a.radio.setLabels({}); a.radio.setLabels(); a.radio.off(); a.swap('x', 'y'); a.swap(); a.setTalking(true); void a.clubTime(); a.setEnvironment('bank'); a.stopAll(); void a.radio.stationName }
  try { poke(createAudio()); globalThis.AudioContext = undefined; globalThis.OfflineAudioContext = undefined; const a = createAudio(); poke(a); a.init(); poke(a) } catch (err) { threw = err } finally { [globalThis.AudioContext, globalThis.OfflineAudioContext] = keep }
  that('no throw before a gesture or without Web Audio', !threw, threw ? String(threw) : '')
  const dial = createAudio(), seen = Array.from({ length: STATIONS.length + 1 }, () => { dial.radio.next(); return dial.radio.stationName })
  that('dial goes through every station and off', new Set(seen).size === STATIONS.length + 1 && seen.includes(null), seen.map((s) => s ?? 'off').join(', '))
  const back = Array.from({ length: STATIONS.length + 1 }, () => { dial.radio.previous(); return dial.radio.stationName }); that('and back again', back.at(-1) === seen.at(-1) && new Set(back).size === seen.length)

  }

  return { lines, fails, text: lines.join('\n') }
}
window.__audioCheck = check
window.__audioGroups = GROUPS
