// Damage of vehicles on plain numbers (src/physics/injury.js): stages by speed change, place, angle, repeated knocks, parts
// that act on driving, one crash as one blow. node tools/physics/damage.test.mjs
import { readFileSync } from 'fs'
import { Crash, DARK, Injury, LIGHT, PARTS, SCRATCHED, loss, specFor, stage } from '../../src/physics/injury.js'

let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note ? '  ' + note : '')) }
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const cars = JSON.parse(readFileSync(new URL('../../public/cars/cars.json', import.meta.url)))
const spec = (id) => specFor(cars.find(c => c.id === id))
const saloon = spec('regent')
const many = (f, n = 400) => { let s = 0; for (let i = 0; i < n; i++) s += f(rng(1000 + i * 77)); return s / n }
const front = (I, dv, x = 0, tough = 1) => I.blow(x, 0.6, saloon.length / 2, 0, 0, -1, dv, tough)

// ---- steps. Owner's wish of 28 December 2026: tough and fun; it replaces the stages of docs/PHYSICS.md
for (const [dv, st] of [[1, 0], [3, 1], [7, 2], [12, 3], [26, 4]]) ok(`${dv} m/s is step ${st}`, stage(dv) === st && front(new Injury(saloon, rng(5)), dv).stage === st)
{
  const I = new Injury(saloon, rng(1)); front(I, 1.4)
  ok('1.4 m/s leaves nothing', !I.any)
  const parts = (dv, n = 1) => many(r => { const I = new Injury(saloon, r); for (let i = 0; i < n; i++) front(I, dv, 0, 1); return PARTS.reduce((s, p) => s + I[p], 0) + I.susp.reduce((s, x) => s + x, 0) })
  ok('9 m/s fifty times: dents only, no part suffers', parts(9, 50) === 0)
  const once = many(r => { const I = new Injury(saloon, r); front(I, 18); return I.engine + (I.drive.power < 1 || I.drive.topGear < 9 ? 1 : 0) })
  ok('18 m/s: the engine does not notice', once === 0)
  ok('no blow alone kills the engine or starts a fire', many(r => { const I = new Injury(saloon, r); front(I, 45); return I.dead ? 1 : 0 }) === 0)
}
// ---- light knocks never add up to a wreck, hard ones do
{
  const go = (dv, n) => { const I = new Injury(saloon, rng(3)); let hp = 1000; for (let i = 0; i < n; i++) hp = Math.max(0, hp - front(I, dv, 0, hp / 1000).hp); return [hp, I] }
  const [a, I] = go(2, 20); ok('20 knocks of 2 m/s', a > 990 && !I.dead && I.drive.power === 1 && I.zone[0] < 0.1, `hp ${a.toFixed(0)}, dent ${I.zone[0].toFixed(2)}`)
  const [b, J] = go(9, 200); ok('200 knocks of 9 m/s: scratched, nothing more', b > SCRATCHED - 1 && J.drive.power === 1 && J.zone[0] < 0.21, `hp ${b.toFixed(0)}, dent ${J.zone[0].toFixed(2)}`)
  const [c, K] = go(17.6, 5), [d] = go(17.6, 8); ok('60 km/h into a wall: five smoke, eight end it', c < LIGHT && c > DARK && K.drive.power === 1 && d === 0, `hp ${c.toFixed(0)} and ${d.toFixed(0)}`)
  const [e, L] = go(17.6, 7); ok('under a quarter the engine gets weaker', e < DARK && L.drive.power < 0.95 && L.drive.power > 0.3, `hp ${e.toFixed(0)}, power ${L.drive.power.toFixed(2)}`)
  ok('one of 14 costs more than eight of 4', loss(14) > 5 * loss(4), `${loss(14).toFixed(0)} against ${(8 * loss(4)).toFixed(0)}`)
  ok('a car of the game loses more, one rammed by a player also at 5 m/s', new Injury(saloon, rng(1)).blow(0, 0.6, 2, 0, 0, -1, 15, 1, {}, 0, { share: 1.4 }).hp > loss(15) * 1.3 && new Injury(saloon, rng(1)).blow(0, 0.6, 2, 0, 0, -1, 5, 1, {}, 0, { ram: true }).hp > 40)
}
// ---- one crash is one blow, whatever it consists of
{
  const C = new Crash(), sum = (l) => { let t = 0, s = 0; C.reset(); for (const [dt, dv] of l) { t += dt; const a = C.add(t, dv); if (a) s += loss(a) - loss(C.from) } return s }
  const whole = sum([[0, 18]]), split = sum([[0, 6], [0.016, 6], [0.016, 6]]), after = sum([[0, 18], [0.2, 7], [0.15, 9], [0.2, 5]])
  ok('in pieces it costs no more', split <= whole && split > whole * 0.7, `${split.toFixed(0)} against ${whole.toFixed(0)}`); ok('the bounces after it are part of it', after === whole)
  ok('the next crash counts again', sum([[0, 18], [2, 18]]) > whole * 1.99); ok('rubbing for ten seconds is no crash', sum(Array.from({ length: 600 }, () => [0.0167, 0.3])) < 60)
}
// ---- place
{
  const side = many(r => { const I = new Injury(saloon, r); I.blow(saloon.width / 2, 0.6, 0, -1, 0, 0, 12); return I.radiator + I.engine })
  ok('a door hit spares radiator and engine', side === 0)
  const rear = many(r => { const I = new Injury(saloon, r); I.blow(0, 0.6, -saloon.length / 2, 0, 0, 1, 24); return I.tank })
  ok('a hard blow from behind reaches the tank', rear > 0.1, rear.toFixed(2))
  const corner = many(r => { const I = new Injury(saloon, r); front(I, 22, 0.8, 0.4); return I.susp[0] }), other = many(r => { const I = new Injury(saloon, r); front(I, 22, 0.8, 0.4); return I.susp[1] })
  ok('off centre, a worn car: the wheel on that side suffers', corner > 0.15 && other < corner / 4, `${corner.toFixed(2)} against ${other.toFixed(2)}`)
  const I = new Injury(saloon, rng(9)); front(I, 15, 0.85)
  ok('corner dent is stored for the corner', I.zone[5] > I.zone[6] && I.zone[5] > 0.2, `${I.zone[5].toFixed(2)}`)
  const land = new Injury(saloon, rng(4)); land.blow(0, 0, 0, 0, 1, 0, 16); const soft = !land.any; land.blow(0, 0, 0, 0, 1, 0, 34)
  ok('a landing is nothing, a fall of 20 m wears all four springs, no dent in the roof', soft && land.susp.every(u => u > 0) && land.zone[4] === 0, land.susp.map(u => u.toFixed(2)).join(' '))
  const roof = new Injury(saloon, rng(4)); roof.blow(0, 1.4, 0, 0, -1, 0, 14)
  ok('roof blow breaks glass', roof.zone[4] > 0.2 && roof.glass.some(g => g > 0))
  const rearEngine = cars.filter(c => c.engine && c.engine[2] < 0 && c.kind === 'car').map(c => c.id)
  if (rearEngine.length) { const s = spec(rearEngine[0]), v = many(r => { const I = new Injury(s, r); I.blow(0, 0.6, s.length / 2, 0, 0, -1, 17); return I.engine }); ok(`engine behind (${rearEngine[0]}): the nose does not protect or lose it`, v < 0.05, v.toFixed(2)) }
}
// ---- strength: a truck laughs at what bends a compact
{
  const t = spec('firetruck'), a = new Injury(t, rng(2)), b = new Injury(spec('pico'), rng(2))
  const ha = a.blow(0, 0.8, t.length / 2, 0, 0, -1, 24).hp, hb = b.blow(0, 0.6, 2, 0, 0, -1, 24).hp
  ok('a fire engine takes 24 m/s better than a compact', ha < hb * 0.6, `${ha.toFixed(0)} against ${hb.toFixed(0)}`)
}
// ---- what it means for driving
{
  const I = new Injury(saloon, rng(1)), D = I.drive
  ok('a whole car has neutral numbers', D.power === 1 && D.pull === 0 && D.play === 0 && D.lock === 1 && D.drag === 0 && D.grip.every(v => v === 1) && D.brake.every(v => v === 1) && D.toe.every(v => v === 0))
  I.flat(0)
  ok('front left flat pulls left', D.pull > 0.2 && D.grip[0] < 0.7, `pull ${D.pull.toFixed(2)}`)
  I.reset(); I.flat(1); ok('front right flat pulls right', D.pull < -0.2)
  I.reset(); I.engine = 0.5; I.act(); ok('half an engine: less power', D.power > 0.5 && D.power < 0.8, D.power.toFixed(2))
  I.engine = 1; I.act(); ok('dead engine: none', D.power === 0 && I.dead)
  I.reset(); I.brakes = 0.8; I.act(); ok('worn brakes still brake', D.brake[0] < 0.8 && D.brake[0] > 0.6)
  I.reset(); ok('repair makes it whole', !I.any && D.power === 1 && D === I.drive)
}
{ const I = new Injury(saloon, rng(2)); front(I, 24, 0.8, 0.5); I.mend('wheels'); ok('a garage mends by part', I.susp.every(v => !v) && I.zone[0] > 0 && I.radiator > 0); for (const p of [...PARTS, 'body']) I.mend(p); ok('all parts mended is whole', !I.any) }
// ---- the wire
{
  const I = new Injury(saloon, rng(8)); front(I, 16, 0.7); I.flat(3)
  const J = new Injury(saloon); J.unpack(I.pack())
  ok('what is sent arrives', JSON.stringify(J.pack()) === JSON.stringify(I.pack()) && Math.abs(J.drive.pull - I.drive.pull) < 0.05, `${JSON.stringify(I.pack()).length} characters`)
}
for (const c of cars) { const s = specFor(c), I = new Injury(s, rng(7)); for (const n of [[0, 0, -1], [1, 0, 0], [0, 1, 0], [0, -1, 0], [-0.7, 0, 0.7]]) I.blow(0.3, 0.5, 0.5, ...n, 15); if (I.pack().some(v => !Number.isFinite(v))) ok(c.id + ' numbers', false) }
ok('every vehicle of cars.json takes blows from all sides', true, `${cars.length}`)
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
