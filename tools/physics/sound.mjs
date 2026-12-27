// Sound of contacts, without a browser: node tools/physics/sound.mjs [part,part]   parts: takes tell pairs cars flood held lab memory pictures
// Writes tools/preview/out/physics-sound.txt, pictures physics-sound-*.png, and the section "Sound" of docs/PHYSICS-RESULTS.md.
// Nobody has listened to any of this: it measures that sounds differ, follow force and speed, and do not flood.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { ACTIONS, FAMILIES, MATTER, drawPad } from '../../src/audio/matter.js'
import { Impacts, crashOf, familyOf, heldFor, loudOf, voicesFor } from '../../src/audio/impacts.js'
import { Contacts, contacts as shared } from '../../src/physics/contacts.js'
import { MATERIAL_NAMES, MATERIALS } from '../../src/physics/materials.js'
import { slim } from '../../src/audio/slim.js'
import { apart, features, rms } from './listen.mjs'
import { Pic, heat } from './png.mjs'
import { fft, ear } from './listen.mjs'

const want = (p) => !process.argv[2] || process.argv[2].split(',').includes(p), OUT = 'tools/preview/out/', lines = [], fails = [], facts = []
mkdirSync(OUT, { recursive: true })
let n = 0
const that = (name, ok, note = '') => { n++; if (!ok) fails.push(name); lines.push(`${ok ? 'pass' : 'FAIL'}  ${name}${note ? ': ' + note : ''}`) }
const head = (h) => lines.push('', h)
const seedOf = (name, v) => { let s = 17 + v * 7919; for (const c of name) s = (s * 31 + c.charCodeAt(0)) | 0; return s }
const cache = new Map()
const takes = (id, d = MATTER[id]) => { const k = id + d.rate + d.n; if (!cache.has(k)) cache.set(k, Array.from({ length: d.n }, (_, v) => drawPad(id, seedOf(id, v), d.rate))); return cache.get(k) }
const corr = (a, b) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i] } return ab / Math.sqrt(aa * bb || 1) }
const t0 = performance.now()

if (want('takes')) {
  head('Every sound and its takes')
  let bad = [], same = [], few = [], cutoff = [], seams = [], slow = 0
  for (const [id, d] of Object.entries(MATTER)) {
    // the quickest of three: how long it takes, not how busy the machine is
    let quick = 1e9; for (let i = 0; i < 3; i++) { const a = performance.now(); drawPad(id, seedOf(id, i), d.rate); quick = Math.min(quick, performance.now() - a) }
    slow = Math.max(slow, quick); const T = takes(id)
    if (T.some((x) => x.some((v) => !Number.isFinite(v)) || rms(x) < 0.002)) bad.push(id)
    if (d.loop) { let worst = 0; const x = T[0]; for (let i = 1; i < x.length; i++) worst = Math.max(worst, Math.abs(x[i] - x[i - 1])); if (Math.abs(x[0] - x[x.length - 1]) > worst + 0.002) seams.push(id); continue }
    if (slim(d).n < 4) few.push(id)
    for (let i = 0; i < T.length; i++) for (let j = 0; j < i; j++) if (corr(T[i], T[j]) > 0.97) same.push(`${id} ${i}=${j}`)
    if (Math.abs(T[0][T[0].length - 1]) > 0.01) cutoff.push(id)
  }
  const ones = Object.values(MATTER).filter((d) => !d.loop).length
  that('all sounds come out', !bad.length, bad.length ? bad.join(', ') : `${Object.keys(MATTER).length} sounds, ${ones} blows and ${Object.keys(MATTER).length - ones} held`)
  that('at least four takes of every blow, on a small machine too', !few.length, few.join(', '))
  that('no two takes are the same', !same.length, same.slice(0, 6).join(', '))
  that('none is cut off', !cutoff.length, cutoff.join(', ')); that('held ones loop without a click', !seams.length, seams.join(', '))
  that('drawing one take', slow < 60, `${slow.toFixed(0)} ms at worst, in a worker`)
}

if (want('tell')) {
  head('Can the materials be told apart? Each take is given to the family whose average it is nearest to.')
  const rows = []
  for (const act of ['touch', 'hit', 'heavy']) {
    const S = FAMILIES.filter((f) => f !== 'car' && ACTIONS[f].includes(act)), all = {}
    for (const f of S) all[f] = Array.from({ length: 8 }, (_, v) => features(drawPad(`${f}/${act}`, 1000 + v * 131, MATTER[`${f}/${act}`].rate), MATTER[`${f}/${act}`].rate))
    const mean = (l) => { const m = { ...l[0], bands: l[0].bands.map((_, i) => l.reduce((s, x) => s + x.bands[i], 0) / l.length) }; for (const k of ['c', 'width', 'secs', 'flat', 'turns']) m[k] = l.reduce((s, x) => s + x[k], 0) / l.length; return m }
    let ok = 0, tot = 0; const mix = {}
    for (const f of S) for (let v = 0; v < 8; v++) {
      const M = Object.fromEntries(S.map((g) => [g, mean(g === f ? all[g].filter((_, i) => i !== v) : all[g])])), best = S.map((g) => [apart(all[f][v], M[g]), g]).sort((a, b) => a[0] - b[0])[0][1]
      tot++; if (best === f) ok++; else mix[`${f} as ${best}`] = (mix[`${f} as ${best}`] || 0) + 1
    }
    const wrong = Object.entries(mix).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`)
    that(`${act}: takes recognised by their numbers`, ok / tot >= 0.85, `${ok} of ${tot}${wrong.length ? '; taken for another: ' + wrong.join(', ') : ''}`)
    rows.push([act, `${ok} of ${tot}`])
    if (act === 'hit') { lines.push('      family     centre Hz   90% within s   tonality'); for (const f of S) { const m = mean(all[f]); lines.push(`      ${f.padEnd(10)} ${String(Math.round(80 * 2 ** (m.c / 3))).padStart(8)} ${m.secs.toFixed(3).padStart(12)} ${(-m.flat).toFixed(1).padStart(12)}`) } }
  }
  facts.push(`Takes recognised as their own material by numbers alone: ${rows.map(([a, b]) => `${a} ${b}`).join(', ')}.`)
}

// a thing of one stuff against the ground or another thing
const body = (mat, size, mass) => ({ id: 1, mass, im: 1 / mass, hx: size / 2, hy: size / 2, hz: size / 2, mat })
const event = (o) => { const e = { kind: 'hit', a: null, b: null, matA: 'wood', matB: 'concrete', pos: { x: 1, y: 0, z: 1 }, normal: { x: 0, y: 1, z: 0 }, speed: 0, slide: 0, impulse: 0, energy: 0, dvA: 0, dvB: 0, sizeA: 0, sizeB: 0, id: 5, held: false, ...o }; return e }
const drop = (mat, m, size, v, on = 'concrete') => event({ a: body(mat, size, m), matA: mat, matB: on, speed: v, impulse: m * v, energy: 0.5 * m * v * v, sizeA: size, dvA: v })

if (want('pairs')) {
  head('Which sound for which pair: a 3 kg piece of 0.4 m at 3 m/s on every ground, first voice then second')
  const grounds = ['concrete', 'asphalt', 'wood', 'sheet', 'grass', 'sand', 'dirt', 'water'], firsts = new Set(), whole = new Map(), missing = []
  lines.push('      ' + 'thing'.padEnd(10) + grounds.map((g) => g.padEnd(24)).join(''))
  for (const m of MATERIAL_NAMES) {
    const cells = grounds.map((g) => { const l = voicesFor(drop(m, 3, 0.4, 3, g)).map((v) => [...v]); if (!l.length || l.some((v) => !MATTER[v[0]])) missing.push(`${m} on ${g}`); if (l[0]) firsts.add(l[0][0]); whole.set(`${m} on ${g}`, l.map((v) => `${v[0]}@${Math.round(v[3] / 500)}`).join('+')); return l.map((v) => v[0]).join(' ') })
    lines.push('      ' + m.padEnd(10) + cells.map((c) => c.padEnd(24)).join(''))
  }
  that('every pair has its sounds', !missing.length, missing.join(', ') || `${whole.size} pairs`)
  that('pairs do not share one sound', new Set(whole.values()).size > whole.size * 0.6, `${new Set(whole.values()).size} different mixtures among ${whole.size} pairs, ${firsts.size} different first voices`)
  facts.push(`${new Set(whole.values()).size} different mixtures for ${whole.size} pairs of materials (before: 4 sounds for all things).`)
  head('Force: a wooden crate of 12 kg on concrete')
  let up = true, was = 0; const tiers = []
  for (const v of [0.3, 1, 2, 4, 6, 9]) { const l = voicesFor(drop('wood', 12, 0.66, v)), loud = Math.max(...l.map((q) => q[1])); if (loud < was) up = false; was = loud; tiers.push(l[0][0]); lines.push(`      ${String(v).padStart(4)} m/s  ${(20 * Math.log10(loud)).toFixed(1).padStart(6)} dB  ${l.map((q) => q[0] + (q[4] ? ` after ${q[4].toFixed(2)} s` : '')).join(', ')}`) }
  that('louder with force, and light, middle and heavy layers', up && new Set(tiers).size === 3, [...new Set(tiers)].join(' > '))
  const p = [0.15, 0.4, 1, 2.5].map((s) => voicesFor(drop('wood', 3, s, 3))[0][2]); that('smaller is higher', p.every((x, i) => !i || x < p[i - 1]), p.map((x) => x.toFixed(2)).join(' > '))
  const c = ['concrete', 'wood', 'rubber', 'sand'].map((g) => voicesFor(drop('sheet', 3, 0.4, 3, g))[0][3]); that('duller on something soft', c.every((x, i) => !i || x < c[i - 1]), c.map((x) => Math.round(x) + ' Hz').join(' > ') + ' on concrete, wood, rubber, sand')
  const rod = { ...body('metal', 0.05, 13), hy: 1.25, hx: 0.05, hz: 0.05 }, drum = { ...body('metal', 0.6, 26), hx: 0.29, hy: 0.44, hz: 0.29 }, lump = body('metal', 0.3, 120)
  that('metal by its shape', familyOf('metal', rod) === 'pipe' && familyOf('metal', drum) === 'sheet' && familyOf('metal', lump) === 'metal', 'sign post pipe, drum sheet, lump metal')
  for (const [kind, mats] of [['break', ['wood', 'concrete', 'stone', 'plastic', 'metal', 'sheet', 'plants', 'cloth', 'card']], ['shatter', ['glass']], ['crumple', ['sheet', 'card']], ['topple', ['wood', 'metal', 'plastic', 'concrete', 'card']]]) lines.push(`      ${kind.padEnd(8)} ${mats.map((m) => `${m}: ${voicesFor(event({ kind, a: body(m, 0.8, 10), matA: m, sizeA: 0.8, energy: 60, speed: 4 })).map((v) => v[0]).join(' ')}`).join('; ')}`)
}

const rig = (quality = 'high') => { const log = [], live = new Map(), im = new Impacts({ play: (name, o) => { if (o.loop) { live.set(o.key, name); log.push({ t: im.t, name, loop: 1, ...o }); return { set: (p) => log.push({ t: im.t, name, set: 1, ...p }), stop: () => { live.delete(o.key); log.push({ t: im.t, name, stop: 1 }) } } } log.push({ t: im.t, name, ...o }) }, ears: () => ({ x: 0, y: 2, z: 6 }), quality: () => quality }); return { im, log, live } }

if (want('cars')) {
  head('Cars: a saloon of 1780 kg')
  const car = { kind: 'car', def: { mass: 1780, kind: 'car' }, quat: { x: 0, y: 0, z: 0, w: 1 } }, A = { id: 9, car, mass: 1780, im: 1 / 1780 }
  const into = (dv, matB, o = {}) => event({ a: A, matA: 'sheet', matB, normal: { x: 0, y: 0, z: 1 }, speed: dv, impulse: 1780 * dv, energy: 0.5 * 1780 * dv * dv, dvA: dv, sizeA: 5, ...o })
  const mains = [], louds = []
  for (const dv of [0.5, 2, 6, 11, 18]) { const l = voicesFor(into(dv, 'concrete')); mains.push(l[0][0]); louds.push(l[0][1]); lines.push(`      wall at ${String(dv).padStart(4)} m/s  ${l.map((v) => `${v[0]} ${(20 * Math.log10(v[1])).toFixed(0)} dB`).join(', ')}`) }
  that('five steps of a crash, louder each time', new Set(mains).size === 5 && louds.every((x, i) => !i || x >= louds[i - 1]), mains.join(' > '))
  const at = {}; for (const [m, o] of [['concrete', {}], ['wood', { b: body('wood', 3, 400), sizeB: 3 }], ['metal', { b: { ...body('metal', 0.1, 60), hy: 3 }, sizeB: 6 }], ['plants', {}], ['glass', {}], ['water', {}], ['sheet', { b: { id: 10, mass: 7400, car: { def: { mass: 7400 } } }, dvB: 1.5 }], ['flesh', { b: { id: 11, mass: 80, actor: {} }, dvA: 0.4, energy: 800, speed: 9 }]]) at[m] = voicesFor(into(6, m, o)).map((v) => v[0]).join(' ')
  for (const m in at) lines.push(`      at 6 m/s into ${m.padEnd(9)} ${at[m]}`)
  that('what is hit is heard', new Set(Object.values(at)).size === Object.keys(at).length)
  const roof = voicesFor(into(3, 'asphalt', { normal: { x: 0, y: 1, z: 0 }, a: { ...A, car: { ...car, quat: { x: 0, y: 0, z: 1, w: 0 } } } }))[0][0], floor = voicesFor(into(3, 'asphalt', { normal: { x: 0, y: 1, z: 0 } }))[0][0]
  that('floor and roof', roof === 'car/roof' && floor === 'car/under', `${floor}, upside down ${roof}`)
  { // a car dropped from two metres in the lab: thump of the springs, once through one way only
    const { Lab } = await import('./lab.mjs'), hear = (mine) => { const L = new Lab(); L.floor(-60, -60, 60, 60, 0, 1); const c = L.car('regent', 0, 2, 0), r = rig(); r.im.mine = () => (mine ? c : null); L.contacts.on(r.im.hear); L.run(2, () => r.im.update(1 / 60)); return { n: r.log.filter((x) => x.name === 'car/stop').length, all: [...new Set(r.log.map((x) => x.name))], ends: c.wheels.reduce((s, w) => s + w.stop, 0) } }, other = hear(false), own = hear(true)
    that('a hard landing: springs of other cars through the contact, those of the own car not twice', other.ends > 0 && other.n > 0 && own.n === 0 && !other.all.some((k) => k.startsWith('rubber')), `${other.ends} springs at their end, ${other.n} heard, own car ${own.n}; ${other.all.join(' ')}`) }
  const bike = voicesFor(into(4, 'concrete', { a: { id: 3, mass: 200, car: { kind: 'bike', def: { mass: 200, kind: 'bike' }, quat: car.quat } } }))[0][0]; that('a motorcycle is not a saloon', bike === 'car/frame', bike)
  const struck = (kind, mass, v) => { const J = (80 * mass) / (80 + mass) * v; return voicesFor(into(J / mass, 'flesh', { a: { id: 4, mass, car: { kind, def: { mass, kind }, quat: car.quat } }, b: { id: 12, mass: 80, actor: {} }, normal: { x: 1, y: 0, z: 0 }, speed: v, impulse: J, energy: 0.5 * J * v, sizeB: 1.8 })).map((q) => [...q]) }
  const slow = struck('car', 1780, 4), fast = struck('car', 1780, 16), two = struck('bike', 210, 12), body1 = (l) => l.find((q) => q[0].startsWith('flesh/')); that('a person who is struck is heard as a person, louder when faster, by a motorcycle too', [slow, fast, two].every(body1) && body1(fast)[1] > body1(slow)[1] && two.some((q) => q[0] === 'car/frame'), [slow, fast, two].map((l) => l.map((q) => q[0]).join(' ')).join(' | '))
  const small = voicesFor(into(9, 'concrete'))[0][2], big = voicesFor(into(9, 'concrete', { a: { ...A, car: { ...car, def: { mass: 11500 } } } }))[0][2]; that('a fire engine is deeper', big < small * 0.8, `${big.toFixed(2)} against ${small.toFixed(2)}`)
}


if (want('flood')) {
  head('Pile-up: 60 things and 8 cars, 1400 contacts in two seconds')
  for (const q of ['low', 'high']) {
    const { im, log } = rig(q), C = new Contacts(); C.on(im.hear)
    let sent = 0; const mats = ['wood', 'metal', 'glass', 'plastic', 'card', 'rubber', 'sheet', 'concrete'], cars = Array.from({ length: 8 }, (_, i) => ({ ...body('sheet', 4, 1500), id: 500 + i, car: { def: { mass: 1500 }, quat: { x: 0, y: 0, z: 0, w: 1 } } })), things = Array.from({ length: 60 }, (_, i) => ({ ...body(mats[i % 8], 0.5, 8), id: 100 + i }))
    let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let f = 0; f < 120; f++) {
      for (let k = 0; k < 12; k++) { const a = R() < 0.25 ? cars[Math.floor(R() * 8)] : things[Math.floor(R() * 60)], b = R() < 0.4 ? things[Math.floor(R() * 60)] : null; if (a === b) continue; const v = 1 + R() * 7; C.add(a, b, a.mat, b ? b.mat : 'asphalt', R() * 20 - 10, 0.5, R() * 20 - 10, 0, 1, 0, v, 0, a.mass * v * 0.6); sent++ }
      C.flush(); im.update(1 / 60)
    }
    const shots = log.filter((e) => !e.loop && !e.set && !e.stop); let most = 0; for (const e of shots) most = Math.max(most, shots.filter((x) => x.t >= e.t && x.t < e.t + 0.1).length)
    const cap = { low: 9, high: 16 }[q]
    that(`${q}: the flood is held back`, shots.length <= (cap * 2 + 7) * 2.2 && most <= 13, `${sent} contacts, ${shots.length} sounds in 2 s, at most ${most} in a tenth of a second`)
    const cars1 = shots.filter((e) => e.name.startsWith('car/')).length; that(`${q}: the big ones come through`, cars1 >= shots.length * 0.25, `${cars1} of ${shots.length} are cars, ${new Set(shots.map((e) => e.name)).size} different sounds`)
    if (q === 'high') facts.push(`Pile-up of ${sent} contacts in 2 s: ${shots.length} sounds, at most ${most} started within 0.1 s, ${new Set(shots.map((e) => e.name)).size} different ones.`)
  }
  const { im, log } = rig(), a = body('wood', 0.6, 12)
  for (let f = 0; f < 60; f++) { im.hear(event({ ...drop('wood', 12, 0.66, 3), a, id: 77 })); im.update(1 / 60) }
  const times = [...new Set(log.map((e) => e.t.toFixed(3)))]; that('the same pair takes a breath', times.length <= 8 && times.length >= 3, `${times.length} blows heard of 60 in a second`)
  const r2 = rig(); r2.im.hear(event({ ...drop('wood', 12, 0.66, 2), a, id: 78 })); r2.im.update(1 / 60); r2.im.hear(event({ ...drop('wood', 12, 0.66, 9), a, id: 78 })); r2.im.update(1 / 60); that('a much harder one is let through at once', new Set(r2.log.map((e) => e.t)).size === 2)
}

if (want('held')) {
  head('Dragging and rolling')
  for (const [m, g, mass] of [['wood', 'concrete', 12], ['sheet', 'asphalt', 13], ['metal', 'concrete', 70], ['plastic', 'asphalt', 3], ['card', 'concrete', 2.5], ['rubber', 'asphalt', 8], ['wood', 'sand', 12], ['metal', 'grass', 20], ['glass', 'concrete', 1], ['flesh', 'asphalt', 80]]) {
    const h = [1, 3, 8].map((v) => heldFor(event({ kind: 'scrape', held: true, a: body(m, 0.6, mass), matA: m, matB: g, slide: v, impulse: (mass * 9.81) / 60, sizeA: 0.6 })))
    that(`${m} over ${g} follows the speed`, h.every(Boolean) && h[0][1] < h[1][1] && h[1][1] < h[2][1] && h[0][2] < h[2][2], `${h[0][0]}  ${h.map((x) => `${(20 * Math.log10(x[1])).toFixed(0)} dB x${x[2].toFixed(2)}`).join(', ')} at 1, 3, 8 m/s`)
  }
  const { im, log, live } = rig(), a = body('wood', 0.6, 12); let during = 0, loudest = 1, after = 1
  for (let f = 0; f < 90; f++) { if (f < 45) im.hear(event({ kind: 'scrape', held: true, a, matA: 'wood', matB: 'concrete', slide: 4 - f / 15, impulse: 2, sizeA: 0.6, id: 3 })); im.update(1 / 60); if (f === 30) during = live.size; if (f === 44) loudest = im.held.get(3).loud; if (f === 56) after = (im.held.get(3)?.loud || 0) / loudest }
  const end = log.find((e) => e.stop); that('it starts once and stops when nothing rubs', during === 1 && !live.size && log.filter((e) => e.loop).length === 1 && after < 0.1, `down to ${(after * 100).toFixed(0)} % 0.2 s after the last contact, voice free after ${(end.t - 44 / 60).toFixed(2)} s`)
  const r = rig(); for (let f = 0; f < 30; f++) { for (let i = 0; i < 20; i++) r.im.hear(event({ kind: 'scrape', held: true, a: { ...a, id: 200 + i }, matA: 'wood', matB: 'concrete', slide: 2 + i * 0.2, impulse: 2, sizeA: 0.6, id: 200 + i })); r.im.update(1 / 60) } that('twenty at once keep to six', r.live.size === 6, `${r.live.size} held`)
}

if (want('lab')) {
  head('The real solver (lab.mjs) with this listener: what is heard')
  const { Lab } = await import('./lab.mjs'), listen = (L, at = { x: 3, y: 1.6, z: -8 }) => { const r = rig(); r.im.ears = () => at; L.contacts.on(r.im.hear); return { ...r, run: (secs) => L.run(secs, () => r.im.update(1 / 60)), said: () => { const m = {}; for (const e of r.log) if (!e.set && !e.stop) m[e.name] = (m[e.name] || 0) + 1; return m } } }
  const show = (o) => Object.entries(o).map(([k, v]) => (v > 1 ? `${k} x${v}` : k)).join(', '), mains = []
  for (const [id, kmh] of [['regent', 5], ['regent', 12], ['regent', 25], ['regent', 40], ['regent', 90], ['firetruck', 40], ['razor', 40]]) {
    const L = new Lab(); L.floor(-60, -60, 60, 60); L.box(0, 0, 20, 60, 6, 2); const c = L.car(id, 0, 0, 0); L.run(0.4); const start = 19 - c.def.length / 2 - 0.6 - kmh / 36; c.put(0, 0, start, 0); const r = listen(L); r.run(0.1); r.log.length = 0; const v = kmh / 3.6; c.join?.(v); c.body.vz = v
    r.run(2.5); const said = r.said(), first = r.log.find((e) => /^car\//.test(e.name))?.name; mains.push(first); lines.push(`      ${id} into a wall at ${kmh} km/h: ${show(said)}`)
  }
  that('a wall at 5, 12, 25, 40 and 90 km/h sounds different each time', new Set(mains.slice(0, 5)).size >= 4, mains.slice(0, 5).join(' > ')); that('a crash is not a machine gun', !lines.slice(-9).some((l) => /car\/(hit|crash|wreck) x[3-9]/.test(l)))
  { const L = new Lab(); L.floor(-60, -60, 60, 60); const A = L.car('regent', 0, 0, -8), B = L.car('gravelback', 0, 0, 8, Math.PI), r = listen(L); L.run(0.3); A.body.vz = 12; B.body.vz = -8; r.run(3); lines.push(`      head on with a lorry: ${show(r.said())}`); that('two cars, two voices', Object.keys(r.said()).filter((k) => k.startsWith('car/')).length >= 2) }
  const got = {}
  for (const [m, h, mass, o] of [['wood', [0.33, 0.33, 0.33], 12], ['sheet', [0.29, 0.44, 0.29], 26], ['metal', [0.05, 1.25, 0.05], 13], ['metal', [0.15, 0.15, 0.15], 60], ['glass', [0.05, 0.15, 0.05], 0.6], ['plastic', [0.2, 0.36, 0.2], 2.2], ['rubber', [0.32, 0.12, 0.32], 9], ['card', [0.29, 0.21, 0.23], 2.5], ['cloth', [0.27, 0.27, 0.25], 5], ['concrete', [0.4, 0.2, 0.2], 60], ['stone', [0.15, 0.12, 0.15], 9]]) {
    const L = new Lab(); L.floor(-60, -60, 60, 60, 0, 1); const r = listen(L, { x: 1, y: 1.6, z: 3 }), b = L.thing({ h, mass, mat: m }, 0, 2.2, 0, 0.4); b.wx = 1.5; b.wz = 1; b.vx = 1.5; r.run(3.5); const said = r.said(), k = `${m} ${mass} kg`; got[k] = r.log.find((e) => !e.set && !e.stop)?.name; lines.push(`      ${k.padEnd(15)} dropped 2 m on tar: ${show(said)}`)
    const blows = r.log.filter((e) => !e.loop && !e.set && !e.stop && !e.name.startsWith('asphalt')).length; if (blows > 14) fails.push(k + ' chatters'), lines.push(`FAIL  ${k} chatters: ${blows} blows`)
  }
  that('every dropped thing starts with its own stuff', new Set(Object.values(got)).size >= 9, Object.values(got).join(', '))
  { const L = new Lab(); L.floor(-60, -60, 60, 60, 0, 1); const r = listen(L, { x: 1, y: 1.6, z: 3 }), b = L.thing({ h: [0.33, 0.33, 0.33], mass: 12, mat: 'wood' }, 0, 0.34, -3, 0); L.run(0.3); r.log.length = 0; b.asleep = false; b.vz = 7; r.run(3); const held = r.log.filter((e) => e.loop).map((e) => e.name); lines.push(`      crate pushed along tar at 7 m/s: ${show(r.said())}`); that('a sliding crate scrapes and comes to rest in silence', held.includes('wood/scrape') && r.live.size === 0, `${held.length} start${held.length === 1 ? '' : 's'}`) }
  facts.push(`In the lab with the real solver a saloon into a wall at 5, 12, 25, 40 and 90 km/h starts with ${mains.slice(0, 5).join(', ')}.`)
}

if (want('memory')) {
  head('Memory if every one of these sounds were loaded')
  const mb = (f) => Object.values(MATTER).reduce((s, d) => { const q = f(d); return s + q.dur * q.rate * 4 * q.n }, 0) / 1e6
  const full = mb((d) => d), lean = mb(slim); lines.push(`      ${full.toFixed(1)} MB, on a small machine ${lean.toFixed(1)} MB; the bank keeps at most 42 and 25 MB and drops what is not heard`)
  const car = Object.entries(MATTER).filter(([k]) => k.startsWith('car/')).reduce((s, [, d]) => s + d.dur * d.rate * 4 * d.n, 0) / 1e6; lines.push(`      bodywork alone ${car.toFixed(1)} MB`)
}

if (want('pictures')) {
  head('Pictures')
  // one row per family: waveform and what is in it over time
  const page = (name, ids, cols) => {
    const W = 380, H = 112, rows = Math.ceil(ids.length / cols), P = new Pic(cols * W + 10, rows * H + 34)
    P.text(name, 10, 8, [255, 220, 120], 3)
    ids.forEach((id, k) => {
      const d = MATTER[id], x = takes(id)[0], X = (k % cols) * W + 10, Y = Math.floor(k / cols) * H + 34, w = 170, h = 80, span = Math.min(d.dur, 1)
      P.text(`${id} ${d.dur}s`, X, Y, [230, 230, 245], 2); P.rect(X, Y + 14, w, h, [24, 21, 48]); P.rect(X + w + 6, Y + 14, w, h, [24, 21, 48])
      const m = Math.floor(span * d.rate); for (let i = 0; i < w; i++) { let lo = 0, hi = 0; for (let j = Math.floor((i / w) * m); j < ((i + 1) / w) * m; j++) { lo = Math.min(lo, x[j] || 0); hi = Math.max(hi, x[j] || 0) } for (let y = Math.round((1 - hi) * h / 2); y <= Math.round((1 - lo) * h / 2); y++) P.put(X + i, Y + 14 + Math.min(h - 1, y), [120, 220, 240]) }
      const N = 512, G = []; let top = 1e-9
      for (let i = 0; i < w; i++) { const s = Math.floor((i / w) * m) - N / 4, re = new Float64Array(N), im = new Float64Array(N); for (let j = 0; j < N; j++) re[j] = (x[s + j] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N)); fft(re, im); const c = []; for (let y = 0; y < h; y++) { const f = 80 * Math.pow(12000 / 80, 1 - y / h), b = Math.max(1, Math.min(N / 2 - 1, Math.round((f * N) / d.rate))), v = (re[b] ** 2 + im[b] ** 2) * ear(f); c.push(v); top = Math.max(top, v) } G.push(c) }
      G.forEach((c, i) => c.forEach((v, y) => P.put(X + w + 6 + i, Y + 14 + y, heat(1 + Math.log10(v / top + 1e-6) / 4.6))))
    })
    P.save(`${OUT}physics-sound-${name.replace(/ /g, '-')}.png`); lines.push(`      ${OUT}physics-sound-${name.replace(/ /g, '-')}.png`)
  }
  const fam = FAMILIES.filter((f) => f !== 'car')
  page('hits', fam.map((f) => `${f}/hit`).filter((k) => MATTER[k]), 3); page('heavy', fam.map((f) => `${f}/heavy`).filter((k) => MATTER[k]), 3)
  page('breaking', Object.keys(MATTER).filter((k) => /\/(break|shatter|crumple|crack)$/.test(k)), 3); page('dragging', Object.keys(MATTER).filter((k) => /\/(scrape|slide)$/.test(k) && !k.startsWith('car')), 3)
  page('car', Object.keys(MATTER).filter((k) => k.startsWith('car/')), 3)
}

lines.unshift(`Sound of contacts: ${fails.length ? fails.length + ' FAILED (' + fails.join('; ') + ')' : 'all passed'}, ${n} checks, ${((performance.now() - t0) / 1000).toFixed(0)} s. Measured only: nobody has listened to it.`)
console.log(lines.join('\n'))
if (!process.argv[2]) {
  writeFileSync(OUT + 'physics-sound.txt', lines.join('\n') + '\n')
  // own section of the shared results
  const F = 'docs/PHYSICS-RESULTS.md', A = '<!-- sound -->', B = '<!-- /sound -->', text = `${A}\n## Sound (tools/physics/sound.mjs)\n\n${n} checks, ${fails.length} failed. Nobody has listened to these sounds; the numbers say that they differ, follow force and speed, and do not flood.\n\n${facts.map((x) => '- ' + x).join('\n')}\n${B}`
  let doc = existsSync(F) ? readFileSync(F, 'utf8') : '# Results of the physics tests\n'
  doc = doc.includes(A) ? doc.slice(0, doc.indexOf(A)) + text + doc.slice(doc.indexOf(B) + B.length) : doc.trimEnd() + '\n\n' + text + '\n'
  writeFileSync(F, doc)
}
process.exitCode = fails.length ? 1 : 0
