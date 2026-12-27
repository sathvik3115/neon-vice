// From the crash to the damage, without a browser: real cars in the real solver, blows counted as game/vehicles/Damage.js does.
// node tools/physics/crash.test.mjs
import { Lab, defOf, f, DEG } from './lab.mjs'
import { Injury, specFor } from '../../src/physics/injury.js'
let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')); return yes }
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const SPAN = 0.12
// what Damage.impact does with the events of one car
class Hurt {
  constructor(L, car, seed = 3) {
    this.car = car; this.I = new Injury(specFor(defOf(car.id)), rng(seed)); this.hp = 1000; this.sum = this.done = 0; this.t = -9; this.blows = []; this.dv = 0
    L.contacts.on((e) => { const me = e.a === car.body ? 1 : e.b === car.body ? -1 : 0; if (!me) return; const dv = me > 0 ? e.dvA : e.dvB; if (dv >= 0.4) this.hit(L.time, e, dv, me) }, ['hit'])
  }
  hit(now, e, dv, sign) {
    if (now - this.t > SPAN) this.sum = this.done = 0
    this.t = now; this.sum += dv; this.dv = Math.max(this.dv, this.sum)
    const before = this.done, all = this.sum
    if (all < 1.5 || all < before * 1.06 + 0.2) return
    this.done = all
    const b = this.car.body, R = b.R, x = e.pos.x - b.x, y = e.pos.y - b.y + 0.5, z = e.pos.z - b.z, n = [e.normal.x * sign, e.normal.y * sign, e.normal.z * sign], loc = (a, c, d) => [R[0] * a + R[3] * c + R[6] * d, R[1] * a + R[4] * c + R[7] * d, R[2] * a + R[5] * c + R[8] * d]
    const p = loc(x, y, z), q = loc(...n), o = this.I.blow(...p, ...q, Math.max(1.51, before ? Math.sqrt(all * all - before * before) : all), this.hp / 1000)
    this.hp = Math.max(1, this.hp - o.hp); this.blows.push(o.zone)
  }
}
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
{ const [a, b] = two('pico', 'firetruck', 11, 11); table.push(['pico', 'head on with a fire engine, 40 km/h', f(a.dv), Math.round(a.hp), a.I.dead ? 'dead' : 'runs', '', '']); table.push(['firetruck', 'the same crash', f(b.dv), Math.round(b.hp), b.I.dead ? 'dead' : 'runs', '', '']); ok('small against heavy: the small one pays', a.dv > 5 * b.dv && a.hp < b.hp - 300, `${f(a.dv)} against ${f(b.dv)} m/s, hp ${Math.round(a.hp)} and ${Math.round(b.hp)}`) }
{ // twenty light knocks against a wall
  const L = new Lab(); L.floor(-60, -60, 60, 60); L.box(0, 0, 20, 30, 6, 2); const c = L.car('regent', 0, 0, 14.5), h = new Hurt(L, c); L.run(0.3)
  for (let i = 0; i < 20; i++) { c.put(0, 0, 14.5, 0); c.body.V.fill(0); c.body.vz = 2.2; L.run(1.2) }
  ok('20 knocks at 8 km/h: scratched, runs', h.hp > 850 && !h.I.dead && h.I.drive.power > 0.95, `hp ${Math.round(h.hp)}, dent ${f(h.I.zone[0])}`)
}
for (const y of [1, 3, 8, 20]) { const L = new Lab(); L.floor(-60, -60, 60, 60); const c = L.car('regent', 0, y, 0), h = new Hurt(L, c); L.run(4); table.push(['regent', `fall of ${y} m`, f(h.dv), Math.round(h.hp), h.I.dead ? 'dead' : 'runs ' + f(h.I.drive.power), '', [...new Set(h.blows)].join('+') + ' springs ' + h.I.susp.map(u => f(u)).join(' ')]) }
{ const L = new Lab(); L.floor(-200, -200, 200, 200); const c = L.car('regent'), h = new Hurt(L, c); L.run(0.5); c.ctl.throttle = 1; L.run(6); c.ctl.steer = 1; L.run(4); c.ctl.throttle = -1; L.run(4); ok('plain driving, braking and steering costs nothing', h.hp === 1000 && !h.I.any, `hp ${h.hp}`) }
console.table(table.map(([a, b, c, d, e, g, z]) => ({ car: a, what: b, 'delta-v': c, hp: d, engine: e, radiator: g, where: z })))
const fall = (m) => table.find(t => t[1] === `fall of ${m} m`)
ok('a jump of 1 m costs nothing, 3 m little, 8 m a lot, 20 m the car', fall(1)[3] === 1000 && fall(3)[3] > 850 && fall(8)[3] > 400 && fall(8)[3] < 850 && fall(20)[3] < 250, [1, 3, 8, 20].map(m => fall(m)[3]).join(' '))
const at = (w) => table.find(t => t[0] === 'regent' && t[1].startsWith(w))
ok('20 km/h: lamps and small dents', at('20 ')[3] > 880); ok('40 km/h: hurt, drives on', at('40 ')[3] > 500 && at('40 ')[3] < 900 && at('40 ')[4] !== 'dead'); ok('100 km/h: finished', at('100 ')[4] === 'dead')
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
