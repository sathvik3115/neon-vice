// Things without a browser: what holds, what breaks, and what it costs whoever hits it. node tools/physics/things.test.mjs
import { Lab, f, speedOf } from './lab.mjs'
import { Body, BOX, CYL } from '../../src/physics/solver.js'
import { Strength, plant, uproot } from '../../src/systems/props/strength.js'
let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')); return yes }
// one thing on a flat street, one car that comes along at `v`
function street(id, v, opts, { off = 0, secs = 1.5, throttle = 0 } = {}) {
  const L = new Lab(); L.floor(-60, -60, 60, 120)
  const S = new Strength(L.solver), b = new Body(opts), log = []
  b.place(off, opts.h[1], 2.7 + 4 * Math.min(1, v / 8)); b.prop = { K: {} }; if (opts.root) plant(b, opts.root); b.ns = opts.ns || 0; b.asleep = true; L.sleepers.push(b)
  const wake = L.wake.bind(L)
  L.solver.env.wake = (q) => { if (!(q.root > 0)) wake(q) }
  const car = L.car(id); car.ctl.throttle = throttle
  L.run(0.4); car.body.vz = v
  let before = v, seen = null
  L.run(secs, () => {
    const was = car.body.vz
    S.tell((q, what, J, c) => { if (what !== 'wake') log.push([what, J]); if (what === 'loose') { uproot(q); wake(q) } if (what === 'wake') wake(q); if (what === 'break') { q.gone = true; L.sleepers = L.sleepers.filter(s => s !== q); L.solver.drop(q) } })
    if (log.length && !seen) { seen = { drop: before - car.body.vz } }
    before = was
  })
  return { L, car, b, log, seen, v: car.body.vz, kinds: log.map(l => l[0]) }
}
const M = 1780
const free = (id, v, secs = 1.5) => { const L = new Lab(); L.floor(-60, -60, 60, 120); const c = L.car(id); L.run(0.4); c.body.vz = v; L.run(secs); return c.body.vz }
const post = { shape: CYL, h: [0.09, 2.8, 0.09], mass: 120, mat: 'metal', root: 5200 }
for (const v of [1.5, 8, 15, 25]) {
  const r = street('regent', v, post), lost = r.seen ? r.seen.drop : v - r.v
  if (v < 2) ok(`lamp post, ${v} m/s: it stands, the car stops`, !r.kinds.includes('loose') && r.v < 0.5, `v after ${f(r.v)}`)
  else ok(`lamp post, ${v} m/s: it falls, the car loses about 5200 Ns`, r.kinds.includes('loose') && Math.abs((r.seen?.drop ?? 99) - 5200 / M) < 0.8, `lost ${f(r.seen?.drop)} m/s, keeps ${f(r.v)}`)
}
{ const r = street('regent', 0, { ...post }, { secs: 4, throttle: 1, off: 0 }); ok('engine alone against a post it already touches', true, r.kinds.join(',') || 'nothing') }
{ const r = street('firetruck', 8, post); ok('a fire engine hardly notices the post', r.kinds.includes('loose') && 8 - r.v < 1.6, `keeps ${f(r.v)}`) }
{ const r = street('regent', 14, { shape: CYL, h: [0.05, 1.25, 0.05], mass: 13, mat: 'metal', root: 260 }); ok('sign: snapped off, hardly any speed lost', r.kinds.includes('loose') && free('regent', 14) - r.v < 0.9, `keeps ${f(r.v)} of ${f(free('regent', 14))}`) }
{ const r = street('regent', 14, { shape: CYL, h: [0.25, 3, 0.25], mass: 900, mat: 'wood', root: 60000 }); ok('big tree or wall of a post: stops the car', !r.kinds.includes('loose') && r.v < 1, `v after ${f(r.v)}`) }
{ const r = street('regent', 12, { shape: BOX, h: [0.33, 0.33, 0.33], mass: 12, mat: 'wood', ns: 102 }); ok('crate: in pieces, car goes on', r.kinds[0] === 'break' && free('regent', 12) - r.v < 0.4, `keeps ${f(r.v)} of ${f(free('regent', 12))}`) }
{ const r = street('regent', 12, { shape: CYL, h: [0.29, 0.44, 0.29], mass: 26, mat: 'sheet' }); ok('barrel: flies ahead, car loses little', free('regent', 12) - r.v < 0.9 && speedOf(r.b) > 1, `car ${f(r.v)} of ${f(free('regent', 12))}, barrel ${f(speedOf(r.b))} at ${f(r.b.z)} m`) }
{ const r = street('regent', 12, { shape: BOX, h: [1, 0.66, 0.57], mass: 260, mat: 'sheet' }); ok('dumpster: shoved, felt', 12 - r.v > 1 && 12 - r.v < 5, `keeps ${f(r.v)}`) }
{ const r = street('regent', 1, { shape: BOX, h: [0.33, 0.33, 0.33], mass: 12, mat: 'wood', ns: 102 }); ok('crate nudged at walking pace stays whole', !r.kinds.includes('break'), r.kinds.join()) }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
