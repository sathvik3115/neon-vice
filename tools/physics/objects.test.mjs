// Every kind of thing, dropped, struck, laid on a slope, piled and thrown into water, without a browser. Uses the real table
// of kinds (sizes, weights, materials, strengths). node tools/physics/objects.test.mjs
import { readFileSync } from 'node:fs'
import { Lab, f, speedOf } from './lab.mjs'
import { Body, BALL, BOX, CYL } from '../../src/physics/solver.js'
import { MATERIALS } from '../../src/physics/materials.js'
import { Strength, plant, uproot } from '../../src/systems/props/strength.js'
let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')); return yes }
// the table is read as text: the file itself needs a browser for its models
const src = readFileSync(new URL('../../src/systems/props/kinds.js', import.meta.url), 'utf8'), KINDS = {}
for (const m of src.matchAll(/^(?:\s{2}(\w+): \{|KINDS\.(\w+) = \{) (?:shape: (\w+), )?h: \[([\d.,\s]+)\], mass: ([\d.]+), mat: '(\w+)',(?: floats: false,)?(?: root: ([\d.]+),)?(?: ns: ([\d.]+),)?/gm)) KINDS[m[1] || m[2]] = { shape: { CYL, BALL }[m[3]] ?? BOX, h: m[4].split(',').map(Number), mass: +m[5], mat: m[6], root: +m[7] || 0, ns: +m[8] || 0 }
KINDS.stone = { shape: BOX, h: [0.2, 0.2, 0.2], mass: 150, mat: 'concrete', root: 0, ns: 1200 }
ok('kinds read from the table', Object.keys(KINDS).length > 30, Object.keys(KINDS).length)
for (const k in KINDS) ok(k + ' has a material of the table', !!MATERIALS[KINDS[k].mat])

function world(build = (L) => L.floor(-40, -40, 40, 40)) {
  const L = new Lab(); build(L)
  L.S = new Strength(L.solver); L.gave = []
  L.make = (k, x, y, z, over = {}) => { const K = { ...KINDS[k], ...over }, b = new Body({ ...K, floats: K.mat !== 'metal' && K.mat !== 'glass' && K.mass / (8 * K.h[0] * K.h[1] * K.h[2] * (K.shape === CYL ? 0.785 : 1)) < 900 }); b.place(x, y, z, over.yaw || 0); b.prop = { K, k }; b.ns = K.ns * 0.85; L.solver.add(b); return b }
  L.go = (secs, each) => L.run(secs, (i) => { L.S.tell((b, what, J) => { if (what === 'wake') return L.wake(b); L.gave.push([b.prop.k, what, J]); if (what === 'break') { b.gone = true; L.solver.drop(b); L.sleepers = L.sleepers.filter(s => s !== b) } else if (what === 'loose') { uproot(b); L.wake(b) } }); for (const b of [...L.solver.awake]) if (b.still > 0.35) { L.solver.drop(b); b.asleep = true; b.V.fill(0); L.sleepers.push(b) } return each?.(i) })
  return L
}
// ---- dropped from 1 m and 6 m
const rows = []
for (const k in KINDS) {
  const K = KINDS[k], r = { kind: k, mat: K.mat, kg: K.mass }
  for (const y of [1, 6]) {
    const L = world(), b = L.make(k, 0, y + K.h[1], 0, { yaw: 0.4 }); let peak = 0
    L.go(7, () => { if (!b.gone) peak = Math.max(peak, b.y - K.h[1]) })
    r['from ' + y + ' m'] = b.gone ? 'breaks' : b.asleep ? 'lies still' : 'moves ' + f(speedOf(b))
    r['sound ' + y] = L.events.filter(e => e.kind === 'hit').length
    if (y === 1) { r.ok = (b.gone ? K.mat === 'glass' : b.asleep) && b.y > -0.02; r.y = f(b.y) }
    else r.ok &&= b.gone || b.asleep && b.y > -0.02
  }
  rows.push(r)
}
console.table(rows)
ok('dropped 1 m: only glass breaks, all come to rest above the ground', rows.every(r => r.ok), rows.filter(r => !r.ok).map(r => r.kind).join(' '))
ok('dropped 6 m: wood, card and glass give way', ['crate', 'chair', 'box', 'bottle', 'fruit'].every(k => rows.find(r => r.kind === k)['from 6 m'] === 'breaks'))
ok('dropped 6 m: metal and plastic do not', ['barrel', 'cone', 'trolley', 'hydrant'].every(k => rows.find(r => r.kind === k)['from 6 m'] === 'lies still'))
ok('every blow is told once or a few times, never in a stream', rows.every(r => r['sound 1'] < 14 && r['sound 1'] > 0), Math.max(...rows.map(r => r['sound 1'])))
// ---- the same speed of fall for a can and a dumpster: weight does not matter, 9.81 does
{ const t = (k) => { const L = world(), b = L.make(k, 0, 4 + KINDS[k].h[1], 0); let hit = 0; L.go(2, () => { if (!hit && L.events.length) hit = L.time }); return hit }; const a = t('can'), b = t('dumpster'), w = Math.sqrt(8 / 9.81); ok('4 m take 0.90 s, for a can as for a dumpster', Math.abs(a - w) < 0.05 && Math.abs(b - w) < 0.05, `${f(a)} ${f(b)} against ${f(w)}`) }
// ---- slope: what stays and what goes
{ const on = (k, deg) => { const L = world(L => L.slope(deg)), K = KINDS[k], b = L.make(k, 0, K.h[1] + 0.02 + K.h[2] * Math.tan(deg * Math.PI / 180), 0); L.go(5); return Math.hypot(b.x, b.z) }
  ok('crate: holds at 15 degrees, slides at 38', on('crate', 15) < 0.4 && on('crate', 38) > 2, `${f(on('crate', 15))} m, ${f(on('crate', 38))} m`)
  ok('ball rolls off at 5 degrees', on('ball', 5) > 1.5, f(on('ball', 5)) + ' m') }
// ---- a pile stays a pile and goes to sleep
{ const L = world(), l = []; for (let y = 0; y < 5; y++) l.push(L.make('crate', 0, 0.34 + y * 0.67, 0, { ns: 0 })); L.go(6); const top = Math.max(...l.map(b => b.y)); ok('five crates on top of each other stand', top > 2.9 && l.every(b => b.asleep), `top at ${f(top)} m`)
  const lone = l[0]; const c = L.make('barrel', 0, 0.5, -4); c.vz = 9; L.go(5); ok('a barrel knocks the pile over, all rest again', Math.max(...l.map(b => b.y)) < 2.6 && L.solver.awake.length === 0, `top at ${f(Math.max(...l.map(b => b.y)))} m, awake ${L.solver.awake.length}`) }
{ const L = world(), l = []; for (let i = 0; i < 24; i++) l.push(L.make(['crate', 'barrel', 'box', 'sack', 'cone', 'pallet'][i % 6], (i % 3) * 0.3, 0.6 + i * 0.5, (i % 2) * 0.3, { ns: 0 })); const t0 = performance.now(); L.go(9); const ms = (performance.now() - t0) / 540; ok('a heap of 24 comes to rest, none below the ground', l.every(b => b.asleep && b.y > 0), `${l.filter(b => !b.asleep).length} awake, ${f(ms)} ms a step`) }
// ---- water
{ const float = (k) => { const L = world(L => L.floor(-40, -40, 40, 40, -6)), b = L.make(k, 0, 1.5, 0, { ns: 0 }); L.solver.water = 0; L.go(9); return [b.y, L.events.some(e => e.kind === 'splash')] }
  for (const [k, want] of [['crate', 1], ['barrel', 1], ['ball', 1], ['hydrant', 0], ['stone', 0], ['bottle', 0]]) { const [y, s] = float(k); ok(`${k} ${want ? 'swims' : 'sinks'}`, (want ? y > -0.6 : y < -4) && s, `${f(y)} m${s ? ', splash' : ''}`) } }
// ---- struck by a barrel at 9 m/s
for (const [k, want] of [['chair', 'break'], ['crate', 'any'], ['sign', 'any'], ['meter', 'any'], ['hydrant', 'stands'], ['bench', 'any']]) {
  const L = world(), K = KINDS[k], b = L.make(k, 0, K.h[1], 0); L.solver.drop(b); b.asleep = true; if (K.root) plant(b, K.root); L.sleepers.push(b)
  const c = L.make('barrel', 0, 0.45, -3); c.vz = 9; L.go(3); const how = b.gone ? 'break' : b.root > 0 ? 'stands' : 'loose'
  ok(`${k} struck by a barrel at 9 m/s`, want === 'any' || how === want, how + ' ' + L.gave.map(g => g[1] + ' ' + Math.round(g[2])).slice(0, 3).join(', '))
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
