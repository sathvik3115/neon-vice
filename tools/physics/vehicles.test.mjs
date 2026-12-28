// Every vehicle test of docs/PHYSICS.md without a browser: node tools/physics/vehicles.test.mjs [--write]
// --write puts the numbers into docs/PHYSICS-RESULTS.md, between the marks of this file.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { Lab, CARS, defOf, pos, upright, yawOf, speedOf, f, DEG } from './lab.mjs'
import { Clock } from '../../src/physics/clock.js'

const rows = []; let bad = 0, group = ''
const test = (name, yes, note) => { if (!yes) bad++; rows.push([group, name, yes, note]); console.log((yes ? 'ok   ' : 'FAIL ') + name.padEnd(52) + note) }
const at = (g) => { group = g; console.log('\n' + g) }
const go = (c, v) => { const b = c.body, y = yawOf(c); b.V[0] = Math.sin(y) * v; b.V[2] = Math.cos(y) * v; c.wheels.forEach(w => { w.spin = v / c.spec.r }); c.join(v) }
const tilt = (c) => Math.acos(Math.max(-1, Math.min(1, upright(c)))) / DEG
const lean = (c, deg) => { const b = c.body, s = c.spec, a = deg * DEG; b.qx = Math.sin(-a / 2); b.qy = b.qz = 0; b.qw = Math.cos(a / 2); b.x = 0; b.y = s.com * Math.cos(a) + s.comZ * Math.sin(a); b.z = -s.com * Math.sin(a) + s.comZ * Math.cos(a); b.turn(); b.keep() }
const hits = (L, k = 'hit') => L.events.filter(e => e.kind === k)
const ALL = CARS.filter(c => c.kind !== 'bike' && c.kind !== 'boat' && c.kind !== 'heli' && c.topSpeed > 20)
const MIX = ['pico', 'regent', 'palmetto', 'hauler', 'stallion', 'kestrel', 'navaja', 'mirage', 'gravelback', 'bayline']

at('Straight on')
for (const id of MIX) {
  const L = new Lab().floor(-300, -300, 300, 6000), c = L.car(id); L.run(1); const still = speedOf(c.body)
  c.ctl.throttle = 1; let t = 0; L.run(55, () => { if (!t && c.speed >= c.spec.wantTo) t = L.time - 1 })
  const top = c.speed, x = Math.abs(pos(c).x), want = c.spec.want
  test(`${id}: 0 to ${f(c.spec.wantTo * 3.6, 0)} km/h, top speed`, t && t < want * 1.55 + 0.6 && t > want * 0.8 && Math.abs(top / c.def.topSpeed - 1) < 0.05 && x < 0.5 && still < 0.01, `${f(t, 1)} s (cars.json ${f(want, 1)}), ${f(top * 3.6, 0)} km/h (${f(c.def.topSpeed * 3.6, 0)}), ${f(x)} m off line`)
}
for (const id of MIX) {
  const L = new Lab().floor(-300, -300, 300, 900), c = L.car(id), v = Math.min(27.78, c.def.topSpeed); L.run(0.5); go(c, v); const z = pos(c).z; c.ctl.throttle = -1
  const n = L.run(15, () => c.speed > 0.4), d = pos(c).z - z
  test(`${id}: ${f(v * 3.6, 0)} to 0 km/h`, d < v * v / 2 / 9 && d > v * v / 2 / 24 && Math.abs(yawOf(c)) < 0.06, `${f(d, 1)} m in ${f(n / 60, 1)} s`)
}
{ const L = new Lab().floor(-300, -300, 300, 900), c = L.car('regent'); c.wet = 1; L.run(0.5); go(c, 27.78); const z = pos(c).z; c.ctl.throttle = -1; L.run(15, () => c.speed > 0.4); const d = pos(c).z - z; test('regent: 100 to 0 km/h in the wet', d > 17 && d < 45, `${f(d, 1)} m`) }

{ // nobody is held back: every car and lorry of the game
  const slow = []; for (const { id } of ALL) { const L = new Lab().floor(-300, -300, 300, 9000), c = L.car(id); L.run(0.5); go(c, c.def.topSpeed * 0.85); c.ctl.throttle = 1; L.run(60); if (Math.abs(c.speed / c.def.topSpeed - 1) > 0.06) slow.push(`${id} ${f(c.speed, 0)} of ${c.def.topSpeed}`) }
  test(`top speed of all ${ALL.length} cars and lorries`, !slow.length, slow.join() || 'within 6 % of cars.json')
}

{ // few gears, and what the definition says goes before the class. Variants of three vehicles, and all such vehicles in the list
  const few = [], drove = (name, def, bike) => {
    const L = new Lab().floor(-300, -300, 300, 4000), c = L.car(def.id, 0, 0, 0, 0, def), s = c.spec, off = []; let most = 0, rev = 0
    if (s.gears !== (def.gears ?? s.gears) || s.drive !== (def.drive ?? s.drive)) off.push(`${s.gears} gears, ${s.drive}`)
    if (![...s.top, ...s.ratio, s.back, s.torque, s.drag, s.shift].every(v => Number.isFinite(v) && v > 0)) off.push('broken numbers')
    if (bike) c.ridden = true
    L.run(1); const rest = c.rpm; c.ctl.throttle = 1; L.run(45, () => { most = Math.max(most, c.gear); rev = Math.max(rev, c.rpm) })
    if (Math.abs(c.speed / def.topSpeed - 1) > 0.08) off.push(`${f(c.speed, 1)} of ${def.topSpeed} m/s`)
    if (most !== s.gears) off.push(`reached gear ${most} of ${s.gears}`)
    if (!(rev > s.red * 0.8 && rev < s.red * 1.12)) off.push(`${f(rev, 0)} rpm, red ${s.red}`)
    if (s.electric && rest > 5) off.push(`${f(rest, 0)} rpm at rest`)
    c.ctl.throttle = -1; L.run(25); const back = c.speed; if (!(back < -0.15 * def.topSpeed && back > -0.36 * def.topSpeed) || c.gear !== -1) off.push(`back ${f(back, 1)} m/s`)
    if (upright(c) < 0.9) off.push('fell'); if (off.length) few.push(`${name}: ${off.join(', ')}`)
  }
  let n = 0
  for (const id of ['regent', 'gravelback', 'razor']) for (const [gears, drive, motor] of [[1, 'rear', 'electric'], [1, 'rear', 'single'], [2, id === 'razor' ? 'rear' : 'all', 'diesel'], [3, id === 'razor' ? 'rear' : 'front', 'v8']]) { n++; drove(`${id} ${gears} ${motor}`, { ...defOf(id), gears, drive, motor }, id === 'razor') }
  for (const c of CARS) if (c.gears < 4 && !['boat', 'heli', 'plane', 'still'].includes(c.kind)) { n++; drove(c.id, defOf(c.id), c.kind === 'bike') }
  test(`${n} vehicles with one, two or three gears`, !few.length, few.join('; ') || 'all gears used, top speed within 8 %, revs up to red, reverse')
}

at('Slopes')
for (const id of ['regent', 'gravelback']) for (const deg of [8, 15, 25]) {
  const roll = (ctl, secs = 4) => { const L = new Lab().slope(deg), c = L.car(id); lean(c, deg); Object.assign(c.ctl, ctl); L.run(secs); return [pos(c).z / Math.cos(deg * DEG), speedOf(c.body)] }
  const free = roll({}), held = roll({ handbrake: true }), up = roll({ throttle: 1 })
  test(`${id}, ${deg} degrees: rolls back, held by the brake, starts uphill`, free[0] < -3 && Math.abs(held[0]) < 0.1 && held[1] < 0.03 && up[0] > (deg > 20 && id === 'gravelback' ? 4 : 8), `${f(free[0], 1)} m, ${f(held[0], 2)} m, ${f(up[0], 1)} m in 4 s`)
  const L = new Lab().slope(-deg), c = L.car(id), a = deg * DEG; lean(c, -deg); c.body.V[1] = -15 * Math.sin(a); c.body.V[2] = 15 * Math.cos(a); c.join(15); c.ctl.throttle = -1; const z = pos(c).z; L.run(20, () => c.speed > 0.5); c.ctl.throttle = 0; c.ctl.handbrake = true; const d = (pos(c).z - z) / Math.cos(a), p = pos(c).z; L.run(5)
  test(`${id}, ${deg} degrees: stops from 54 km/h downhill and stays`, d < 70 && Math.abs(pos(c).z - p) < 0.6, `${f(d, 1)} m, then ${f(Math.abs(pos(c).z - p), 2)} m`)
}

at('Edges')
{
  const cliff = () => new Lab().floor(-30, -40, 30, 0).floor(-90, -90, 90, 90, -9)
  let L = cliff(), c = L.car('regent'); c.put(0, 0, -0.45 - c.spec.comZ, 0); c.ctl.handbrake = true; L.run(5); test('front wheels over, centre 0.45 m before the edge: stays', tilt(c) < 16 && pos(c).y > -0.6, `leans ${f(tilt(c), 0)} degrees`)
  L = cliff(); c = L.car('regent'); c.put(0, 0, 0.3 - c.spec.comZ, 0); c.ctl.handbrake = true; L.run(5); test('front wheels over, centre 0.3 m past the edge: falls', pos(c).y < -4, `down to ${f(pos(c).y, 1)} m`)
  L = new Lab().floor(-20, -30, 20, 0).floor(-20, 0, 0.2, 6).floor(-50, -50, 50, 50, -8); c = L.car('regent'); c.put(0, 0, 0.5, 0); c.ctl.handbrake = true; L.run(5); test('one wheel over: stands on three', tilt(c) < 12 && pos(c).y > -0.3, `leans ${f(tilt(c), 1)} degrees`)
  L = new Lab().floor(-30, -30, 0, 30).floor(-50, -50, 50, 50, -8); c = L.car('regent'); c.put(-0.5, 0, 0, 0); c.ctl.handbrake = true; L.run(5); test('two left wheels over, centre 0.5 m inside: stays', tilt(c) < 20 && pos(c).y > -0.6, `leans ${f(tilt(c), 0)} degrees`)
  L = new Lab().floor(-30, -30, 0, 30).floor(-50, -50, 50, 50, -8); c = L.car('regent'); c.put(0.3, 0, 0, 0); c.ctl.handbrake = true; L.run(5); test('two left wheels over, centre past the edge: falls', pos(c).y < -4, `down to ${f(pos(c).y, 1)} m`)
  L = new Lab().floor(-30, -30, -0.6, 30).floor(-50, -50, 50, 50, -8); c = L.car('regent'); c.put(0, 0, 0, 0); c.ctl.handbrake = true; L.run(5); test('three wheels and the centre over: falls', pos(c).y < -4, `down to ${f(pos(c).y, 1)} m`)
  // creeping over: at which place of the centre of mass does it go?
  L = cliff(); c = L.car('regent'); c.put(0, 0, -6, 0); let when = null; L.run(30, () => { c.body.V[2] = Math.max(c.body.V[2], 0.5); if (when === null && c.body.R[5] < -0.33) { when = c.body.z; return false } })      // pushed on: by itself it would hang on its floor
  test('slowly past the centre: tips once the centre is over', when !== null && when > -0.25 && when < 1.1, `at ${f(when ?? 99)} m past the edge`)
}

at('Falls and bumps')
for (const h of [1, 3, 8, 20]) for (const id of ['regent', 'navaja', 'gravelback']) {
  const L = new Lab().floor(-50, -50, 50, 50), c = L.car(id, 0, h, 0); let low = 9, jump = 0, down = false; L.run(6, () => { const y = pos(c).y; low = Math.min(low, y); if (y < 0.05) down = true; if (down) jump = Math.max(jump, y) })
  const dv = Math.max(0, ...hits(L).map(e => e.dvA)); test(`${id} falls ${h} m`, low > -0.55 && speedOf(c.body) < 0.03 && upright(c) > 0.99 && jump < 1.2 && (h < 2 ? dv < 3 : h < 8 || dv > 6), `blow ${f(dv, 1)} m/s, lowest ${f(low)} m, bounces ${f(jump)} m`)
}
for (const [id, v] of [['regent', 8], ['regent', 20], ['kestrel', 14], ['bayline', 12]]) {
  const L = new Lab().floor(-20, -50, 20, 400); for (let i = 0; i < 6; i++) { const z = 20 + i * 9; L.quad([-8, 0, z], [-8, 0.1, z + 0.35], [8, 0.1, z + 0.35], [8, 0, z], 1).quad([-8, 0.1, z + 0.35], [-8, 0, z + 0.7], [8, 0, z + 0.7], [8, 0.1, z + 0.35], 1) }
  const c = L.car(id); L.run(0.3); go(c, v); let most = 0, x = 0; L.run(80 / v, () => { most = Math.max(most, tilt(c)); x = Math.max(x, Math.abs(pos(c).x)); c.ctl.throttle = Math.max(0, Math.min(1, (v - c.speed) * 0.5)) })
  test(`${id}: six speed bumps at ${f(v * 3.6, 0)} km/h`, most < (v > 15 ? 14 : 9) && x < 0.3 && c.on >= 2, `pitches ${f(most, 1)} degrees, ${f(x)} m off line`)
}
{ const L = new Lab().floor(-40, -40, 40, 10).floor(-40, 10, 40, 60, 0.15); L.quad([-40, 0, 10], [-40, 0.15, 10], [40, 0.15, 10], [40, 0, 10], 1); const c = L.car('regent'); L.run(0.3); go(c, 6); L.run(5, () => { c.ctl.throttle = 0.2 }); test('regent: up a kerb of 15 cm at 22 km/h', pos(c).z > 18 && Math.abs(pos(c).y - 0.15) < 0.08, `ends ${f(pos(c).z, 1)} m on, ${f(pos(c).y)} m up`) }

for (const id of ['regent', 'kestrel', 'stallion', 'palmetto', 'gravelback', 'marrow']) for (const [deg, high, v] of [[12, 2.2, 22], [18, 3.2, 22], [25, 3.5, 28]]) {
  const len = high / Math.tan(deg * DEG), L = new Lab().floor(-60, -60, 60, 600); L.quad([-4, 0, 30], [-4, high, 30 + len], [4, high, 30 + len], [4, 0, 30], 1)
  const c = L.car(id); c.ridden = true; L.run(0.3); go(c, v); c.ctl.throttle = 0.5; let air = 0, most = 0; L.run(8, () => { if (!c.on && pos(c).z > 30 + len) air += 1 / 60; most = Math.max(most, tilt(c)) })
  test(`${id}: jump off a ramp of ${deg} degrees at ${f(v * 3.6, 0)} km/h`, air > 0.6 && upright(c) > 0.97 && c.on >= 2 && c.speed > 5, `${f(air, 1)} s in the air, tilts ${f(most, 0)} degrees, drives on at ${f(c.speed * 3.6, 0)} km/h`)
}

// arcade before realism (29 December 2026): bends at 2 to 3 g, brakes at 1.3 to 2.2 g, and nobody rolls over from steering
at('Bends')
for (const id of [...MIX, 'police']) {
  let note = '', fine = true
  for (const v of [8, 14, 20, 28]) {
    const L = new Lab().floor(-700, -700, 700, 700), c = L.car(id); L.run(0.3); go(c, v); let up = 0, b = 0; L.run(6, () => { c.ctl.steer = 1; c.ctl.throttle = Math.max(-0.2, Math.min(1, (v - c.speed) * 0.5)); up = Math.max(up, tilt(c)); b = Math.max(b, Math.abs(c.beta) / DEG) })
    const s = speedOf(c.body); note += `${f(v * 3.6, 0)}: ${f(s * c.body.V[4] / 9.81)} g, slides ${f(b, 0)}; `; if (up > 14 || b > (c.spec.help < 0.4 ? 45 : 22) || s < v * 0.6) fine = false
  }
  test(`${id}: full lock at rising speed`, fine, note)
}
for (const id of ['regent', 'kestrel', 'stallion', 'hauler', 'gravelback']) {
  let L = new Lab().floor(-700, -700, 700, 700), c = L.car(id); L.run(0.3); go(c, 18); c.ctl.steer = 1; c.ctl.handbrake = true; L.run(1.2); const y = yawOf(c) / DEG; c.ctl.handbrake = false; c.ctl.steer = 0; c.ctl.throttle = 0.6; L.run(2)
  test(`${id}: handbrake turn at 65 km/h`, Math.abs(y) > 40 && Math.abs(c.beta) / DEG < 8 && upright(c) > 0.98, `${f(y, 0)} degrees in 1.2 s, steady ${f(c.beta / DEG, 0)}`)
  L = new Lab().floor(-700, -700, 700, 700); c = L.car(id); L.run(0.3); go(c, 26); let b = 0; for (let k = 0; k < 6; k++) { c.ctl.steer = k & 1 ? -1 : 1; L.run(0.7, () => { b = Math.max(b, Math.abs(c.beta) / DEG) }) } c.ctl.steer = 0; L.run(2)
  test(`${id}: slalom at 94 km/h`, b < 25 && Math.abs(c.beta) / DEG < 3 && Math.abs(c.body.V[4]) < 0.05, `slides ${f(b, 0)} degrees, straight again`)
}
{ // power slide of the muscle car out of a bend: loose, but it can be held
  const L = new Lab().floor(-700, -700, 700, 700), c = L.car('stallion'); L.run(0.3); go(c, 11); c.ctl.steer = 0.8; c.ctl.throttle = 1; let b = 0; L.run(3, () => { b = Math.max(b, Math.abs(c.beta) / DEG) }); c.ctl.steer = -0.3; L.run(1); c.ctl.steer = 0; L.run(1.5); test('stallion: power slide out of a slow bend', b > 6 && b < 50 && Math.abs(c.beta) / DEG < 6, `slides ${f(b, 0)} degrees`)
}

at('Walls')
for (const kmh of [20, 40, 60, 100, 200]) for (const a of [0, 45, 70]) {
  const L = new Lab().floor(-120, -120, 120, 120).box(0, 0, 30.02, 200, 6, 0.04), c = L.car('regent', 0, 0, 18, a * DEG); L.run(0.2); go(c, kmh / 3.6); let most = -99
  L.run(kmh < 30 ? 6 : 3, () => { const p = c.body; most = Math.max(most, p.gz + Math.abs(p.R[8]) * p.hz + Math.abs(p.R[6]) * p.hx) })
  const dv = Math.max(0, ...hits(L).map(e => e.dvA)), into = kmh / 3.6 * Math.cos(a * DEG), reached = hits(L).length + hits(L, 'scrape').length > 0
  test(`regent into a 4 cm wall, ${kmh} km/h at ${a} degrees`, !reached && kmh < 41 && a > 60 || reached && most < 30.35 && dv < into * 1.3 + 0.8 && upright(c) > 0.8 && (a < 60 || speedOf(c.body) > kmh / 3.6 * 0.4), `blow ${f(dv, 1)} of ${f(into, 1)} m/s, leaves with ${f(speedOf(c.body) * 3.6, 0)} km/h`)
}
{ const L = new Lab().floor(-60, -60, 60, 60).box(0.35, 0, 20, 0.2, 4, 0.2), c = L.car('regent'); L.run(0.2); go(c, 14); L.run(3); const dv = Math.max(0, ...hits(L).map(e => e.dvA)); test('regent into a thin post between its lamps, 50 km/h', dv > 8 && c.body.gz + c.body.hz < 20.6, `blow ${f(dv, 1)} m/s, turned ${f(yawOf(c) / DEG, 0)} degrees`) }

at('Car against car')
for (const [a, b, va, vb, n] of [['regent', 'regent', 15, 0, 'into the back of a standing one'], ['regent', 'regent', 15, -15, 'head on'], ['pico', 'gravelback', 15, -15, 'small and heavy head on'], ['gravelback', 'pico', 15, 0, 'heavy into a small standing one'], ['regent', 'regent', 30, -30, 'head on at 108 km/h each']]) {
  const L = new Lab().floor(-300, -300, 300, 300), c = L.car(a), d = L.car(b, 0, 0, 14, vb < 0 ? Math.PI : 0); L.run(0.2); go(c, va); if (vb) go(d, -vb); else d.ctl.handbrake = true
  const mc = c.spec.mass, md = d.spec.mass, p0 = mc * c.body.V[2] + md * d.body.V[2]; let p1 = null; L.run(3, () => { if (p1 === null && L.events.some(e => e.kind === 'hit' && e.b)) p1 = mc * c.body.V[2] + md * d.body.V[2] })
  const h = hits(L).filter(e => e.b), dc = Math.max(0, ...h.map(e => (e.a === c.body ? e.dvA : e.dvB))), dd = Math.max(0, ...h.map(e => (e.a === c.body ? e.dvB : e.dvA)))
  test(`${a} and ${b}, ${n}`, p1 !== null && Math.abs(p1 - p0) < (mc + md) * 1.2 && Math.abs(dc * mc - dd * md) < 200 && d.body.gz > c.body.gz, `change of speed ${f(dc, 1)} and ${f(dd, 1)} m/s, momentum kept to ${f(Math.abs(p1 - p0) / (mc + md))} m/s`)
}
{ const L = new Lab().floor(-300, -300, 300, 300), c = L.car('regent'), d = L.car('regent', 1.2, 0, 15, Math.PI / 2); L.run(0.2); go(c, 14); d.ctl.handbrake = true; L.run(3); test('regent into the side of another, off its middle', Math.abs(yawOf(d) - Math.PI / 2) > 0.25, `the other one is turned ${f(Math.abs(yawOf(d) / DEG - 90), 0)} degrees`) }
{ const L = new Lab().floor(-300, -300, 300, 300), c = L.car('regent'), d = L.car('palmetto', 0, 0, 5.4); d.ctl.handbrake = true; L.run(0.3); let most = 0; for (let k = 0; k < 20; k++) { go(c, 1.4); L.run(0.35); most = Math.max(most, ...L.events.splice(0).filter(e => e.kind === 'hit').map(e => e.dvB || 0)); c.body.V[2] = -0.8; L.run(0.25) } test('20 light knocks in a row', most < 1.6 && upright(d) > 0.99 && Math.abs(yawOf(d)) < 0.4, `hardest ${f(most)} m/s, pushed ${f(pos(d).z - 5.4)} m`) }

at('Turned over')
{ const L = new Lab().floor(-80, -80, 80, 80).box(9, 0, 0, 0.5, 0.35, 60), c = L.car('hauler'); L.run(0.2); c.body.V[0] = 28; let most = 0; L.run(5, () => { most = Math.max(most, tilt(c)) }); test('hauler slides sideways into a kerb of 35 cm at 100 km/h', most > 60, `rolls ${f(most, 0)} degrees`) }
for (const id of ['regent', 'hauler', 'navaja', 'gravelback', 'bayline']) for (const roll of [90, 180]) {
  const L = new Lab().floor(-50, -50, 50, 50), c = L.car(id), b = c.body, a = roll * DEG; b.qx = b.qy = 0; b.qz = Math.sin(a / 2); b.qw = Math.cos(a / 2); b.y = 2.5; b.turn(); b.keep(); L.run(4); const lies = tilt(c), quiet = speedOf(b) < 0.05
  if (lies < 20) { test(`${id} dropped on its side`, quiet, 'comes down on its wheels by itself'); continue }
  c.push = 4 + c.spec.mass / 4000; const n = L.run(8, () => c.push > 0); L.run(3); test(`${id} on its ${roll > 90 ? 'roof' : 'side'}: lies still, can be pushed back`, quiet && upright(c) > 0.97 && c.on === 4, `lies at ${f(lies, 0)} degrees, up again after ${f(n / 60, 1)} s`)
}

at('Motorcycles')
for (const id of CARS.filter(c => c.kind === 'bike').map(c => c.id)) {
  let L = new Lab().floor(-900, -900, 900, 6900), c = L.car(id); c.ridden = true; L.run(1); c.ctl.throttle = 1; let t = 0, up = 0; L.run(45, () => { if (!t && c.speed >= c.spec.wantTo) t = L.time - 1; up = Math.max(up, Math.asin(c.body.R[5]) / DEG) }); const top = c.speed, v0 = c.speed, z = pos(c).z; c.ctl.throttle = -1; let nose = 0; L.run(20, () => { nose = Math.min(nose, Math.asin(c.body.R[5]) / DEG); return c.speed > 0.5 })
  const d = pos(c).z - z; test(`${id}: sprint, top speed, brakes`, t > 0 && t < c.spec.want * 1.9 && top > c.def.topSpeed * 0.84 && up < 40 && nose > -25 && tilt(c) < 20 && d < v0 * v0 / 2 / 5, `${f(t, 1)} s to ${f(c.spec.wantTo * 3.6, 0)}, ${f(top * 3.6, 0)} km/h, front wheel up ${f(up, 0)} degrees, stops in ${f(d, 0)} m`)
  let note = '', fine = true
  // in the tightest circle the middle of the machine points 20 degrees off its way
  for (const v of [6, 14, 25]) { if (v > c.def.topSpeed) continue; L = new Lab().floor(-900, -900, 900, 900); c = L.car(id); c.ridden = true; L.run(0.5); go(c, v); c.ctl.steer = 1; let b = 0; L.run(6, () => { c.ctl.throttle = Math.max(-0.2, Math.min(1, (v - c.speed) * 0.5)); b = Math.max(b, Math.abs(c.beta) / DEG) }); note += `${f(v * 3.6, 0)}: leans ${f(Math.abs(c.lean) / DEG, 0)}, ${f(speedOf(c.body) * c.body.V[4] / 9.81)} g; `; if (b > 26 || c.speed < v * 0.75) fine = false }
  test(`${id}: bends`, fine, note)
  L = new Lab().floor(-900, -900, 900, 900); c = L.car(id); c.ridden = true; L.run(0.5); go(c, 15); c.fallen = true; c.ridden = false; c.body.V[5] = 1; L.run(9); if (!c.spec.quad) test(`${id}: fallen, slides and lies`, tilt(c) > 50 && speedOf(c.body) < 0.05, `at ${f(tilt(c), 0)} degrees after ${f(pos(c).z, 0)} m`)
}

at('Damaged')
{
  const act = (o) => ({ power: 1, topGear: 99, gearLoss: 0, pull: 0, play: 0, lock: 1, drag: 0, grip: [1, 1, 1, 1], brake: [1, 1, 1, 1], spring: [1, 1, 1, 1], damp: [1, 1, 1, 1], sag: [0, 0, 0, 0], toe: [0, 0, 0, 0], wobble: [0, 0, 0, 0], off: [0, 0, 0, 0], ...o })
  const run = (o, v = 20, ctl = {}) => { const L = new Lab().floor(-500, -500, 500, 900), c = L.car('regent'); c.act = act(o); L.run(0.5); go(c, v); Object.assign(c.ctl, ctl); const z = pos(c).z, x = pos(c).x; L.run(4, () => ctl.throttle >= 0 || c.speed > 0.4); return { x: pos(c).x - x, z: pos(c).z - z, v: c.speed, up: upright(c), lean: tilt(c) } }
  const pull = run({ pull: 0.6 }, 20, { throttle: 0.3 }), brake = run({ brake: [0.2, 0.2, 0.2, 0.2] }, 20, { throttle: -1 }), good = run({}, 20, { throttle: -1 }), off = run({ off: [1, 0, 0, 0], grip: [0.25, 1, 1, 1], drag: 1.1, pull: 0.8 }, 12, { throttle: 0.5 })
  test('bent steering pulls to one side', pull.x > 2, `${f(pull.x, 1)} m in 4 s`); test('bad brakes take longer', brake.z > good.z * 1.5, `${f(brake.z, 0)} m against ${f(good.z, 0)} m`); test('without a front wheel it hangs over and drags', off.lean > 1 && off.up > 0.9 && off.x > 1, `leans ${f(off.lean, 1)} degrees, pulls ${f(off.x, 1)} m`)
}

at('The clock')
{
  const end = {}
  for (const hz of [30, 60, 144]) { const L = new Lab().floor(-400, -400, 400, 900), c = L.car('regent'), k = new Clock(); k.add({ step: () => L.step(1) }); for (let i = 0; i < hz * 10; i++) { const t = L.time; c.ctl.throttle = t < 5 ? 1 : 0.4; c.ctl.steer = t > 5 && t < 7 ? 0.5 : 0; k.update(1 / hz) } end[hz] = pos(c) }
  const d = (a, b) => Math.hypot(end[a].x - end[b].x, end[a].z - end[b].z); test('ten seconds of driving at 30, 60 and 144 pictures a second', d(30, 60) < 2.5 && d(144, 60) < 2.5, `ends ${f(d(30, 60))} and ${f(d(144, 60))} m apart`)
}
{ const L = new Lab().floor(-300, -300, 300, 300, 0, 1, 12); for (let i = 0; i < 9; i++) L.car(MIX[i % 7], (i % 3) * 5, 0, Math.floor(i / 3) * 8); L.cars.forEach((c, i) => { c.ctl.throttle = 0.6; c.ctl.steer = i % 2 ? 0.7 : -0.7 }); L.run(1); const t = performance.now(); L.run(5); const ms = (performance.now() - t) / 300; test('nine cars driving in a heap', ms < 2.5, `${f(ms, 2)} ms a step (with the slow triangle search of the lab)`) }

console.log(`\n${rows.length - bad} of ${rows.length} pass`)
if (process.argv.includes('--write')) {
  const P = new URL('../../docs/PHYSICS-RESULTS.md', import.meta.url), a = '<!-- vehicles -->', b = '<!-- /vehicles -->', was = existsSync(P) ? readFileSync(P, 'utf8') : '# Physics: results of the tests\n\nWritten by the scripts in `tools/physics/`; do not edit by hand between the marks.\n'
  let out = `${a}\n## Vehicles (nv-move)\n\n\`node tools/physics/vehicles.test.mjs --write\`, without a browser: ${rows.length - bad} of ${rows.length} pass.\n`, g = ''
  for (const [gr, n, y, t] of rows) { if (gr !== g) { g = gr; out += `\n### ${g}\n\n| Test | | Result |\n|---|---|---|\n` } out += `| ${n} | ${y ? 'pass' : '**FAIL**'} | ${t.trim().replace(/;$/, '')} |\n` }
  out += b
  writeFileSync(P, was.includes(a) ? was.slice(0, was.indexOf(a)) + out + was.slice(was.indexOf(b) + b.length) : was.trimEnd() + '\n\n' + out + '\n')
}
process.exit(bad ? 1 : 0)
