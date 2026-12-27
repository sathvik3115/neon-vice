// The three shared files without a browser: node tools/physics/base.test.mjs
import assert from 'node:assert/strict'
import { Clock, STEP } from '../../src/physics/clock.js'
import { MATERIALS, MATERIAL_NAMES, frictionOf, bounceOf, tyreGrip, ofSurface } from '../../src/physics/materials.js'
import { Contacts } from '../../src/physics/contacts.js'

const run = (rate, seconds) => { const c = new Clock(); let n = 0, before = 0, after = 0; c.add({ before: () => before++, step: (h) => { assert.equal(h, STEP); n++ }, after: (a) => { assert(a >= 0 && a < 1); after++ } }); for (let i = 0; i < rate * seconds; i++) c.update(1 / rate); assert.equal(before, rate * seconds); assert.equal(after, before); return n }
for (const r of [30, 48, 60, 90, 144]) assert(Math.abs(run(r, 10) - 600) <= 1, 'steps at ' + r + ' Hz: ' + run(r, 10))
{ const c = new Clock(); let n = 0; const off = c.add({ step: () => n++ }); c.update(2); assert.equal(n, 4); assert(c.left < STEP); c.update(NaN); assert(Number.isFinite(c.left)); off(); c.update(0.1); assert.equal(n, 4) }
{ const c = new Clock(), seen = []; c.add({ order: 2, step: () => seen.push('b') }); c.add({ order: 1, step: () => seen.push('a') }); c.update(STEP); assert.deepEqual(seen, ['a', 'b']) }

assert.deepEqual([...MATERIAL_NAMES].sort(), 'wood metal sheet glass concrete stone plastic rubber dirt sand asphalt grass water plants cloth card flesh'.split(' ').sort())
for (const [k, m] of Object.entries(MATERIALS)) { assert(m.density > 0 && m.friction > 0 && m.friction <= 1 && m.bounce >= 0 && m.bounce < 1 && m.strength > 0 && m.sound && m.breaks, k); assert(m.tyre.length === 3) }
for (let s = 0; s < 8; s++) assert(MATERIALS[ofSurface(s)] && tyreGrip(s, 1) > 0 && tyreGrip(s, 0) > 0)
assert(frictionOf('rubber', 'asphalt') > frictionOf('plastic', 'metal')); assert.equal(bounceOf('wood', 'metal'), bounceOf('metal', 'wood')); assert(frictionOf('nothing', 'wood') > 0)

{
  const C = new Contacts(), got = [], hits = [], a = { id: 1, im: 0.1, mat: 'wood', hx: 1, hy: 0.5, hz: 0.5 }, b = { id: 2, im: 0.5, mat: 'glass', hx: 0.2, hy: 0.2, hz: 0.2 }
  const off = C.on((e) => got.push({ ...e, pos: { ...e.pos } })); C.on((e) => { hits.push(e.kind); if (hits.length === 1) C.emit({ kind: 'shatter', a: b, pos: { x: 5, y: 0, z: 0 } }) }, ['hit'])
  C.add(a, b, 'wood', 'glass', 0, 0, 0, 0, 1, 0, 4, 0.2, 10); C.add(a, b, 'wood', 'glass', 1, 0, 0, 0, 1, 0, 6, 0.2, 10)      // two points of one pair
  C.add(a, null, 'wood', 'asphalt', 0, 0, 0, 0, 1, 0, 0.1, 3, 2); C.add(b, null, 'glass', 'grass', 0, 0, 0, 0, 1, 0, 0.1, 0, 1)
  C.flush()
  assert.deepEqual(got.map(e => e.kind), ['hit', 'scrape', 'touch', 'shatter'])
  const h = got[0]; assert.equal(h.impulse, 20); assert.equal(h.speed, 6); assert.equal(h.pos.x, 1); assert.equal(h.dvA, 2); assert.equal(h.dvB, 10); assert.equal(h.energy, 60); assert.equal(h.sizeA, 2); assert.equal(got[1].held, true); assert.equal(got[3].matA, 'glass')
  assert.equal(C.count.hit, 1); assert.deepEqual(hits, ['hit'])
  off(); C.emit({ kind: 'splash', pos: { x: 1, y: 2, z: 3 } }); assert.equal(got.length, 4); assert.equal(C.count.splash, 1)
  for (let i = 0; i < 300; i++) C.add({ id: i + 10, im: 1 }, null, 'wood', 'asphalt', 0, 0, 0, 0, 1, 0, 2, 0, 1)
  C.flush(); assert(C.lost > 0 && C.n === 0)
}
console.log('base: clock, materials and contacts pass')
