// From the crash to the damage, without a browser: real cars in the real solver, blows counted as game/vehicles/Damage.js does.
// node tools/physics/crash.test.mjs
import { Lab, defOf, f, DEG } from './lab.mjs'
import { Hurt } from './hurt.mjs'
let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')); return yes }
const table = []
for (const [id, list] of [['regent', [20, 40, 60, 100]], ['pico', [40, 60]], ['firetruck', [40, 60]]]) for (const kmh of list) {
  const L = new Lab(); L.floor(-60, -60, 60, 60); L.box(0, 0, 20, 30, 6, 2)
  const c = L.car(id, 0, 0, 10 - (id === 'firetruck' ? 3 : 0)), h = new Hurt(L, c); L.run(0.3); c.body.vz = kmh / 3.6
  L.run(3); const worst = h
  table.push([id, kmh + ' km/h wall', f(worst.dv), Math.round(h.hp), h.I.dead ? 'dead' : 'runs ' + f(h.I.drive.power), f(h.I.radiator), [...new Set(h.blows)].join('+')])
}
for (const deg of [30, 60]) { const L = new Lab(); L.floor(-60, -60, 60, 60); L.box(0, 0, 20, 60, 6, 2); const c = L.car('regent', 0, 0, 10, (90 - deg) * DEG), h = new Hurt(L, c); L.run(0.3); const v = 60 / 3.6; c.body.vz = v * Math.cos((90 - deg) * DEG); c.body.vx = v * Math.sin((90 - deg) * DEG); L.run(3); table.push(['regent', `60 km/h, wall at ${deg} degrees`, f(h.dv), Math.round(h.hp), h.I.dead ? 'dead' : 'runs ' + f(h.I.drive.power), f(h.I.radiator), [...new Set(h.blows)].join('+')]) }
const two = (a, b, va, vb, side = 0) => { const L = new Lab(); L.floor(-60, -60, 60, 60); const A = L.car(a, 0, 0, -9), B = L.car(b, side, 0, 9, side ? Math.PI / 2 : Math.PI), ha = new Hurt(L, A), hb = new Hurt(L, B, 5); L.run(0.3); A.body.vz = va; if (!side) B.body.vz = -vb; L.run(3); return [ha, hb] }
{ const [a, b] = two('regent', 'regent', 14, 14); table.push(['regent', 'head on, both 50 km/h', f(a.dv), Math.round(a.hp), a.I.dead ? 'dead' : 'runs', f(a.I.radiator), '']); ok('two equal cars suffer alike', Math.abs(a.dv - b.dv) < 2, `${f(a.dv)} and ${f(b.dv)}`) }
{ const [a, b] = two('pico', 'firetruck', 11, 11); table.push(['pico', 'head on with a fire engine, 40 km/h', f(a.dv), Math.round(a.hp), a.I.dead ? 'dead' : 'runs', '', '']); table.push(['firetruck', 'the same crash', f(b.dv), Math.round(b.hp), b.I.dead ? 'dead' : 'runs', '', '']); ok('small against heavy: the small one pays', a.dv > 5 * b.dv && a.hp < b.hp - 20, `${f(a.dv)} against ${f(b.dv)} m/s, hp ${Math.round(a.hp)} and ${Math.round(b.hp)}`) }
{ // twenty light knocks against a wall
  const L = new Lab(); L.floor(-60, -60, 60, 60); L.box(0, 0, 20, 30, 6, 2); const c = L.car('regent', 0, 0, 14.5), h = new Hurt(L, c); L.run(0.3)
  for (let i = 0; i < 20; i++) { c.put(0, 0, 14.5, 0); c.body.V.fill(0); c.body.vz = 2.2; L.run(1.2) }
  ok('20 knocks at 8 km/h: scratched, runs', h.hp > 850 && !h.I.dead && h.I.drive.power > 0.95, `hp ${Math.round(h.hp)}, dent ${f(h.I.zone[0])}`)
}
for (const y of [1, 3, 8, 20]) { const L = new Lab(); L.floor(-60, -60, 60, 60); const c = L.car('regent', 0, y, 0), h = new Hurt(L, c); L.run(4); table.push(['regent', `fall of ${y} m`, f(h.dv), Math.round(h.hp), h.I.dead ? 'dead' : 'runs ' + f(h.I.drive.power), '', [...new Set(h.blows)].join('+') + ' springs ' + h.I.susp.map(u => f(u)).join(' ')]) }
{ const L = new Lab(); L.floor(-200, -200, 200, 200); const c = L.car('regent'), h = new Hurt(L, c); L.run(0.5); c.ctl.throttle = 1; L.run(6); c.ctl.steer = 1; L.run(4); c.ctl.throttle = -1; L.run(4); ok('plain driving, braking and steering costs nothing', h.hp === 1000 && !h.I.any, `hp ${h.hp}`) }
console.table(table.map(([a, b, c, d, e, g, z]) => ({ car: a, what: b, 'delta-v': c, hp: d, engine: e, radiator: g, where: z })))
const fall = (m) => table.find(t => t[1] === `fall of ${m} m`)
ok('jumps cost nothing, 20 m does', fall(1)[3] === 1000 && fall(3)[3] === 1000 && fall(8)[3] > 950 && fall(20)[3] < 930, [1, 3, 8, 20].map(m => fall(m)[3]).join(' '))
const at = (w) => table.find(t => t[0] === 'regent' && t[1].startsWith(w))
ok('20 km/h: scratches', at('20 ')[3] > 980); ok('40 km/h: a dent', at('40 ')[3] > 950 && at('40 ')[4] === 'runs 1'); ok('100 km/h: a quarter gone, drives on', at('100 ')[3] > 650 && at('100 ')[3] < 800 && at('100 ')[4] === 'runs 1')
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
