// How much a car stands, as the owner wants it: tough and fun to crash. Real solver, real contacts, no browser.
//   node tools/physics/tough.test.mjs            INJURY=<old injury.js> node ... for the same table with another model
import { Lab, DEG } from './lab.mjs'
import { Hurt, OLD, rng } from './hurt.mjs'
let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')) }
const SEEDS = [3, 11, 29, 47, 83], rows = []
// the same crash over and over with one car: x metres off the middle, wall turned by deg
const crashes = (id, kmh, n, { seed = 3, off = 0, deg = 90, how } = {}) => {
  const L = new Lab(); L.floor(-60, -90, 60, 60); L.box(off * 9, 0, 20, off ? 17.6 : 60, 6, 2); const c = L.car(id, 0, 0, 8), h = new Hurt(L, c, seed, how), log = [], a = (90 - deg) * DEG, R = rng(seed)
  L.run(0.3)
  for (let i = 0; i < n; i++) { c.put(0, 0, deg < 90 ? 6 : 10, a + (R() - 0.5) * (off ? 0.06 : 0.2)); c.body.V.fill(0); c.body.W?.fill?.(0); const v = kmh / 3.6; c.body.vz = v * Math.cos(a); c.body.vx = v * Math.sin(a); L.run(1.7); log.push({ hp: Math.round(h.hp), smoke: h.smoke, power: +h.power.toFixed(2), steers: h.steers, wheels: h.wheels, dents: +h.dents.toFixed(2), counted: h.counted }) }
  return { h, log }
}
const first = (log, f) => { const i = log.findIndex(f); return i < 0 ? '-' : i + 1 }
const span = (l) => { const n = l.filter(x => x !== '-'); return !n.length ? '-' : (Math.min(...n) === Math.max(...n) ? n[0] : `${Math.min(...n)}-${Math.max(...n)}`) + (n.length < l.length ? ` (${n.length}/${l.length})` : '') }
const row = (name, id, kmh, n, o = {}) => {
  const runs = SEEDS.map(seed => crashes(id, kmh, n, { ...o, seed }).log), at = (f) => span(runs.map(l => first(l, f)))
  const r = { crash: name, 'hp after 1': runs[0][0].hp, 'after 4': runs[0][Math.min(3, n - 1)].hp, 'light smoke': at(l => l.smoke !== '-'), 'dark smoke': at(l => l.smoke === 'dark' || l.smoke === 'FLAMES'), 'power < 95 %': at(l => l.power < 0.95), 'steering off': at(l => !l.steers), 'wheel flat/lost': at(l => l.wheels !== 'ok'), flames: at(l => l.smoke === 'FLAMES'), 'dent 1/4': `${runs[0][0].dents}/${runs[0][Math.min(3, n - 1)].dents}` }
  rows.push(r); return runs
}
const all = (runs, f) => runs.every(l => l.every(f)), low = (runs, f) => Math.min(...runs.map(l => first(l, f)).map(x => (x === '-' ? 99 : x))), high = (runs, f) => Math.max(...runs.map(l => first(l, f)).map(x => (x === '-' ? 99 : x)))
const smokes = (l) => l.smoke !== '-', dark = (l) => l.smoke === 'dark' || l.smoke === 'FLAMES', burns = (l) => l.smoke === 'FLAMES'

const k20 = row('wall 20 km/h, 30 times', 'regent', 20, 30), k30 = row('wall 30 km/h, 30 times', 'regent', 30, 30), c30 = row('corner 30 km/h, 30 times', 'regent', 30, 30, { off: 1 })
const k40 = row('wall 40 km/h', 'regent', 40, 12), k60 = row('wall 60 km/h', 'regent', 60, 14), c60 = row('corner 60 km/h', 'regent', 60, 14, { off: 1 }), s60 = row('wall at 30 degrees, 60 km/h', 'regent', 60, 14, { deg: 30 }), k100 = row('wall 100 km/h', 'regent', 100, 8), c100 = row('corner 100 km/h', 'regent', 100, 8, { off: 1 }), k140 = row('wall 140 km/h', 'regent', 140, 6)
row('compact, wall 60 km/h', 'pico', 60, 14); row('fire engine, wall 60 km/h', 'firetruck', 60, 14); const npc = row('traffic saloon, wall 60 km/h', 'regent', 60, 14, { how: { share: 1.4 } })
console.log(OLD ? 'BEFORE' : 'NOW'); console.table(rows)
if (OLD) process.exit(0)
for (const [n, r] of [['20', k20], ['30', k30], ['30, on a corner', c30]]) ok(`1. thirty knocks at ${n} km/h: small dents, no smoke, everything works`, all(r, l => l.smoke === '-' && l.power === 1 && l.steers && l.wheels === 'ok' && l.dents <= 0.25), `hp ${r[0].at(-1).hp}, dent ${r[0].at(-1).dents}`)
ok('2. a wall at 60: dented, drives as before', [k60, c60].every(r => r.every(l => l[0].power === 1 && l[0].steers && l[0].wheels === 'ok' && l[0].dents > 0.15)), JSON.stringify(k60[0][0]))
ok('2. light smoke at the fourth of 60, the second of 100', low(k60, smokes) >= 4 && high(k60, smokes) <= 5 && low(k100, smokes) >= 2 && high(k100, smokes) <= 3, `${low(k60, smokes)} and ${low(k100, smokes)}`)
ok('3. dark smoke and less power only under a quarter', [k40, k60, c60, s60, k100, c100, k140].every(r => all(r, l => (l.power >= 0.95 || l.hp < 250) && (!dark(l) || l.hp < 250))))
ok('3. flames at eight to ten crashes of 60, never before the end', low(k60, burns) >= 8 && high(k60, burns) <= 10 && [k40, k60, c60, s60, k100, c100, k140].every(r => all(r, l => !burns(l) || l.hp <= 1)), `${low(k60, burns)} to ${high(k60, burns)}`)
ok('3. even at 140 km/h it takes three', low(k140, burns) >= 3, low(k140, burns))
ok('4. drives normally as long as it does not smoke', [k40, k60, c60, s60, k100, c100, k140].every(r => all(r, l => smokes(l) || (l.steers && l.wheels === 'ok' && l.power === 1))))
ok('4. a lost wheel only above 80 km/h', [k40, k60, c60, s60].every(r => all(r, l => !l.wheels.startsWith('lost'))))
ok('5. traffic stands less, but no paper', low(npc, burns) >= 5 && low(npc, burns) < low(k60, burns), `${low(npc, burns)} against ${low(k60, burns)}`)
ok('6. dents grow with every crash', k60.every(l => l[0].dents < l[1].dents && l[1].dents < l[2].dents && l[2].dents < l[3].dents && l[0].dents < 0.6), k60[0].slice(0, 6).map(l => l.dents).join(' '))
ok('one crash counts once', k60.every(l => l[0].counted === 1), k60.map(l => l[0].counted).join(' '))

// ---- what is no crash: corners, kerbs, landings, pushing against a wall
{ const L = new Lab(); L.floor(-300, -300, 300, 300); const c = L.car('regent'), h = new Hurt(L, c); L.run(0.4); c.ctl.throttle = 1; L.run(7); for (let i = 0; i < 6; i++) { c.ctl.steer = i % 2 ? 1 : -1; c.ctl.handbrake = i > 3; L.run(2) } c.ctl.throttle = -1; L.run(3); ok('full throttle, hard corners, handbrake, braking: nothing', h.hp === 1000 && !h.I.any, h.hp) }
for (const [k, y, a] of [[50, 0.15, 90], [90, 0.15, 90], [90, 0.15, 20], [50, 0.25, 90], [90, 0.25, 60]]) { const L = new Lab(); L.floor(-90, -90, 90, 90); L.box(0, 0, 40, 170, y, 60, 1); const c = L.car('regent', 0, 0, 2, (90 - a) * DEG), h = new Hurt(L, c); L.run(0.3); c.body.vz = k / 3.6 * Math.cos((90 - a) * DEG); c.body.vx = k / 3.6 * Math.sin((90 - a) * DEG); L.run(3); ok(`a kerb of ${y * 100} cm at ${k} km/h, ${a} degrees: nothing for driving`, h.hp >= 985 && h.steers && h.power === 1 && h.wheels === 'ok' && !h.I.susp.some(Boolean), Math.round(h.hp)) }
for (const [y, v] of [[1, 0], [2, 60], [3, 0], [3, 90], [5, 60]]) { const L = new Lab(); L.floor(-90, -90, 90, 300); const c = L.car('regent', 0, y, 0), h = new Hurt(L, c); c.body.vz = v / 3.6; L.run(3); ok(`landing from ${y} m at ${v} km/h: nothing`, h.hp === 1000 && !h.I.any, h.hp) }
{ const L = new Lab(); L.floor(-60, -60, 60, 60); L.box(0, 0, 20, 30, 6, 2); const c = L.car('regent', 0, 0, 14), h = new Hurt(L, c); c.ctl.throttle = 1; for (let i = 0; i < 20; i++) { c.ctl.steer = i % 3 - 1; L.run(1) } ok('twenty seconds of pushing against a wall', h.hp > 950 && !h.I.susp.some(Boolean), Math.round(h.hp)) }
// ---- chases: a player rams a car of the game
{ const L = new Lab(); L.floor(-60, -60, 60, 60); const a = L.car('regent', 0, 0, -8), b = L.car('stallion', 0, 0, 0), ha = new Hurt(L, a), hb = new Hurt(L, b, 5, { share: 1.4, ram: true }); L.run(0.3); let n = 0; while (hb.hp > 550 && n < 20) { a.put(0, 0, -8, 0); b.put(0, 0, 0, 0); a.body.V.fill(0); b.body.V.fill(0); a.body.vz = 11; L.run(1.3); n++ } ok('three to eight rams at 40 km/h take 45 % of a fleeing car, the own car hardly notices', n >= 3 && n <= 8 && ha.hp > 850, `${n} rams, own hp ${Math.round(ha.hp)}`) }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
