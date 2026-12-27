// Damage of vehicles on plain numbers (src/physics/injury.js): stages by speed change, place, angle, repeated knocks, parts
// that act on driving, fire as a chance. node tools/physics/damage.test.mjs
import { readFileSync } from 'fs'
import { Injury, PARTS, loss, specFor, stage } from '../../src/physics/injury.js'

let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note ? '  ' + note : '')) }
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const cars = JSON.parse(readFileSync(new URL('../../public/cars/cars.json', import.meta.url)))
const spec = (id) => specFor(cars.find(c => c.id === id))
const saloon = spec('regent')
const many = (f, n = 400) => { let s = 0; for (let i = 0; i < n; i++) s += f(rng(1000 + i * 77)); return s / n }
const front = (I, dv, x = 0) => I.blow(x, 0.6, saloon.length / 2, 0, 0, -1, dv)

// ---- stages of the contract
for (const [dv, st] of [[1, 0], [3, 1], [7, 2], [12, 3], [18, 4]]) ok(`${dv} m/s is step ${st}`, stage(dv) === st && front(new Injury(saloon, rng(5)), dv).stage === st)
{
  const I = new Injury(saloon, rng(1)); front(I, 1.4)
  ok('1.4 m/s leaves nothing', !I.any)
  const small = many(r => { const I = new Injury(saloon, r); front(I, 4); return PARTS.reduce((s, p) => s + I[p], 0) })
  ok('4 m/s: dents only, no part suffers', small === 0, `parts ${small.toFixed(3)}`)
  const mid = many(r => { const I = new Injury(saloon, r); front(I, 8); return I.engine })
  ok('8 m/s: the engine keeps running', mid < 0.1, `engine ${mid.toFixed(3)}`)
  const rad = many(r => { const I = new Injury(saloon, r); front(I, 14); return I.radiator > 0.3 ? 1 : 0 })
  ok('14 m/s: radiator leaks nearly always', rad > 0.9, `${Math.round(rad * 100)} %`)
  const dead14 = many(r => { const I = new Injury(saloon, r); front(I, 14); return I.dead ? 1 : 0 }), dead19 = many(r => { const I = new Injury(saloon, r); front(I, 19); return I.dead ? 1 : 0 }), dead23 = many(r => { const I = new Injury(saloon, r); front(I, 23); return I.dead ? 1 : 0 })
  ok('engine dead: hardly at 14, likely above 17, surely at 23', dead14 < 0.05 && dead19 > 0.5 && dead23 > 0.97, [dead14, dead19, dead23].map(v => Math.round(v * 100) + ' %').join(' '))
}
// ---- 20 light knocks do not kill, and hurt less than one hard one
{
  const I = new Injury(saloon, rng(3)); let hp = 1000
  for (let i = 0; i < 20; i++) hp -= front(I, 2).hp
  ok('20 knocks of 2 m/s', hp > 950 && !I.dead && I.drive.power === 1 && I.zone[0] < 0.25, `hp ${hp.toFixed(0)}, dent ${I.zone[0].toFixed(2)}`)
  const J = new Injury(saloon, rng(3)); let h2 = 1000
  for (let i = 0; i < 20; i++) h2 -= front(J, 3.5).hp
  ok('20 knocks of 3.5 m/s: worn, still runs', h2 > 400 && h2 < 900 && !J.dead, `hp ${h2.toFixed(0)}`)
  ok('one of 14 costs more than eight of 4', loss(14) > 8 * loss(4), `${loss(14).toFixed(0)} against ${(8 * loss(4)).toFixed(0)}`)
}
// ---- place
{
  const side = many(r => { const I = new Injury(saloon, r); I.blow(saloon.width / 2, 0.6, 0, -1, 0, 0, 12); return I.radiator + I.engine })
  ok('a door hit spares radiator and engine', side === 0)
  const rear = many(r => { const I = new Injury(saloon, r); I.blow(0, 0.6, -saloon.length / 2, 0, 0, 1, 16); return I.tank })
  ok('a blow from behind reaches the tank', rear > 0.15, rear.toFixed(2))
  const corner = many(r => { const I = new Injury(saloon, r); front(I, 12, 0.8); return I.susp[0] + (I.bent[0] ? 1 : 0) }), other = many(r => { const I = new Injury(saloon, r); front(I, 12, 0.8); return I.susp[1] })
  ok('off centre: the wheel on that side suffers', corner > 0.6 && other < corner / 4, `${corner.toFixed(2)} against ${other.toFixed(2)}`)
  const I = new Injury(saloon, rng(9)); front(I, 9, 0.85)
  ok('corner dent is stored for the corner', I.zone[5] > I.zone[6] && I.zone[5] > 0.2, `${I.zone[5].toFixed(2)}`)
  const land = new Injury(saloon, rng(4)); land.blow(0, 0, 0, 0, 1, 0, 9)
  ok('landing wears all four springs, no dent in the roof', land.susp.every(u => u > 0) && land.zone[4] === 0, land.susp.map(u => u.toFixed(2)).join(' '))
  const roof = new Injury(saloon, rng(4)); roof.blow(0, 1.4, 0, 0, -1, 0, 7)
  ok('roof blow breaks glass', roof.zone[4] > 0.2 && roof.glass.some(g => g > 0))
  const rearEngine = cars.filter(c => c.engine && c.engine[2] < 0 && c.kind === 'car').map(c => c.id)
  if (rearEngine.length) { const s = spec(rearEngine[0]), v = many(r => { const I = new Injury(s, r); I.blow(0, 0.6, s.length / 2, 0, 0, -1, 17); return I.engine }); ok(`engine behind (${rearEngine[0]}): the nose does not protect or lose it`, v < 0.05, v.toFixed(2)) }
}
// ---- strength: a truck laughs at what bends a compact
{
  const t = spec('firetruck'), a = new Injury(t, rng(2)), b = new Injury(spec('pico'), rng(2))
  const ha = a.blow(0, 0.8, t.length / 2, 0, 0, -1, 8).hp, hb = b.blow(0, 0.6, 2, 0, 0, -1, 8).hp
  ok('a fire engine takes 8 m/s better than a compact', ha < hb * 0.6, `${ha.toFixed(0)} against ${hb.toFixed(0)}`)
}
// ---- what it means for driving
{
  const I = new Injury(saloon, rng(1)), D = I.drive
  ok('a whole car has neutral numbers', D.power === 1 && D.pull === 0 && D.play === 0 && D.lock === 1 && D.drag === 0 && D.grip.every(v => v === 1) && D.brake.every(v => v === 1) && D.toe.every(v => v === 0))
  I.flat(0)
  ok('front left flat pulls left', D.pull > 0.2 && D.grip[0] < 0.7, `pull ${D.pull.toFixed(2)}`)
  I.reset(); I.flat(1); ok('front right flat pulls right', D.pull < -0.2)
  I.reset(); I.engine = 0.5; I.act(); ok('half an engine: less power', D.power > 0.5 && D.power < 0.85, D.power.toFixed(2))
  I.engine = 1; I.act(); ok('dead engine: none', D.power === 0 && I.dead)
  I.reset(); I.brakes = 0.8; I.act(); ok('worn brakes', D.brake[0] < 0.5)
  I.reset(); ok('repair makes it whole', !I.any && D.power === 1 && D === I.drive)
}
// ---- fire is a chance
{
  const J = new Injury(saloon, rng(1)); J.tank = 0.8
  ok('a torn tank burns sometimes', J.risk(14) > 0.05 && J.risk(14) < 0.5, J.risk(14).toFixed(2))
  ok('no fire from a dented wing', new Injury(saloon).risk(14) === 0)
  const f = many(r => { const I = new Injury(saloon, r); const o = front(I, 16); return r() < I.risk(o.hard) ? 1 : 0 }, 2000)
  ok('16 m/s head on: fire is rare', f < 0.05, `${(f * 100).toFixed(1)} %`)
}
{ const I = new Injury(saloon, rng(2)); front(I, 17, 0.8); I.mend('wheels'); ok('a garage mends by part', I.susp.every(v => !v) && I.zone[0] > 0 && I.radiator > 0); for (const p of [...PARTS, 'body']) I.mend(p); ok('all parts mended is whole', !I.any) }
// ---- the wire
{
  const I = new Injury(saloon, rng(8)); front(I, 16, 0.7); I.flat(3)
  const J = new Injury(saloon); J.unpack(I.pack())
  ok('what is sent arrives', JSON.stringify(J.pack()) === JSON.stringify(I.pack()) && Math.abs(J.drive.pull - I.drive.pull) < 0.05, `${JSON.stringify(I.pack()).length} characters`)
}
for (const c of cars) { const s = specFor(c), I = new Injury(s, rng(7)); for (const n of [[0, 0, -1], [1, 0, 0], [0, 1, 0], [0, -1, 0], [-0.7, 0, 0.7]]) I.blow(0.3, 0.5, 0.5, ...n, 15); if (I.pack().some(v => !Number.isFinite(v))) ok(c.id + ' numbers', false) }
ok('every vehicle of cars.json takes blows from all sides', true, `${cars.length}`)
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
