// People as bodies, without a browser: node tools/physics/people.test.mjs
// The ragdoll on floor, slope and stairs, against walls and vehicles; blows by the change of speed.
import { Ragdoll, ragdollWorld, COM } from '../../src/chars/Ragdoll.js'
import { kick, degree, struck, harm, boxes } from '../../src/physics/people.js'
let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')) }
const r2 = (v) => +v.toFixed(2)

// ---- a world of formulas: height(x, z) with its slope, and walls { x, dir } or { z, dir }
const world = (height, walls = []) => ({
  ground(x, z, y, drop, out = {}) { const h = height(x, z); if (h > y || h < y - drop) return null; const e = 0.01, a = (height(x + e, z) - height(x - e, z)) / (2 * e), b = (height(x, z + e) - height(x, z - e)) / (2 * e), l = Math.hypot(a, 1, b); out.y = h; out.normal = Math.abs(a) > 3 || Math.abs(b) > 3 ? { x: 0, y: 1, z: 0 } : { x: -a / l, y: 1 / l, z: -b / l }; return out },
  raycast(o, d, far, out = {}) { let best = null; for (const w of walls) { const k = w.x !== undefined ? 'x' : 'z', n = Math.sign(o[k] - w[k]) || 1, t = (w[k] - o[k]) / (d[k] || 1e-9); if (t > 0 && t < far && (!best || t < best.t)) best = { t, k, n } } if (!best) return null; out.distance = best.t; out.point = { x: o.x + d.x * best.t, y: o.y, z: o.z + d.z * best.t }; out.normal = { x: 0, y: 0, z: 0, [best.k]: best.n }; return out },
})
const L = { up: 0.29, fore: 0.26, thigh: 0.42, shin: 0.41 }, dims = { shX: 0.19, hipX: 0.1, b: 0 }
// somebody upright, facing +z, soles at `y`
function stand(x, y, z, vx = 0, vy = 0, vz = 0) {
  const r = new Ragdoll(dims, 1, L), hip = y + 0.035 + L.thigh + L.shin + 0.125, at = [[0, 0, 0], [0, 0.25, 0], [0, 0.59, -0.012]]
  at[3] = [dims.shX, 0.445, -0.01]; at[4] = [dims.shX, 0.445 - L.up, -0.01]; at[5] = [-dims.shX, 0.445, -0.01]; at[6] = [-dims.shX, 0.445 - L.up, -0.01]; at[7] = [dims.hipX, -0.035, 0]; at[8] = [dims.hipX, -0.035 - L.thigh, 0]; at[9] = [-dims.hipX, -0.035, 0]; at[10] = [-dims.hipX, -0.035 - L.thigh, 0]
  for (let i = 0; i < 11; i++) { r.X.set([x + at[i][0] + COM[i][0], hip + at[i][1] + COM[i][1], z + at[i][2] + COM[i][2]], i * 3); r.Q.set([0, 0, 0, 1], i * 4); const f = 0.6 + 0.5 * Math.min(1.2, (hip + at[i][1] - y) / 1.5); r.V.set([vx * f, vy, vz * f], i * 3) }
  for (const i of [7, 9]) { r.V[i * 3 + 1] -= 0.4; r.V[i * 3 + 2] += 0.7 } // knees give way, as in Humanoid.ragdoll
  return r
}
// lowest point of any part above the ground it lies on, and the deepest one under it
function gap(r, height) { let low = 9, deep = 0; for (const c of r.contacts) { const k = c.i * 3, q = c.i * 4, [a, b, d, w] = r.Q.slice(q, q + 4), tx = 2 * (b * c.z - d * c.y), ty = 2 * (d * c.x - a * c.z), tz = 2 * (a * c.y - b * c.x), X = r.X[k] + c.x + w * tx + b * tz - d * ty, Y = r.X[k + 1] + c.y + w * ty + d * tx - a * tz, Z = r.X[k + 2] + c.z + w * tz + a * ty - b * tx, e = 0.01, sx = (height(X + e, Z) - height(X - e, Z)) / 0.02, sz = (height(X, Z + e) - height(X, Z - e)) / 0.02, h = (Y - height(X, Z)) / Math.hypot(1, Math.min(3, Math.abs(sx)), Math.min(3, Math.abs(sz))) - c.r; low = Math.min(low, h); deep = Math.min(deep, h) } return { low: r2(low), deep: r2(deep) } }
function run(r, height, { walls = [], cars = null, secs = 6, each } = {}) {
  ragdollWorld(world(height, walls), cars); const g = (x, z, y) => { const h = height(x, z); return h <= y ? h : null }
  r.start(g, height(r.X[0], r.X[2])); let top = 0, spin = 0, t = 0, jerk = 0, was = 0
  for (; t < secs && !r.settled; t += 1 / 60) { each?.(1 / 60, r); r.step(1 / 60); top = Math.max(top, r.X[1]); const v = Math.hypot(r.V[0], r.V[1], r.V[2]); jerk = Math.max(jerk, v); was = v }
  return { x: r2(r.X[0]), y: r2(r.X[1]), z: r2(r.X[2]), t: r2(t), top: r2(top), fast: r2(jerk), still: r.settled, ...gap(r, height) }
}
const flat = () => 0
let e
// ---- floor
e = run(stand(0, 0, 0, 0, 0, 2), flat); ok('pushed over on the flat: lies still, neither floating nor sunk', e.still && e.y < 0.3 && Math.abs(e.low) < 0.02 && e.deep > -0.03, JSON.stringify(e))
{ const a = run(stand(0, 0, 0, 0, 0.5, 5), flat), b = run(stand(0, 0, 0, 0, 0.5, 10), flat); ok('keeps its speed: twice as fast slides about four times as far', b.z / a.z > 2.4 && b.z / a.z < 5 && a.z > 1.2 && b.z > 5, `${a.z} m at 5 m/s, ${b.z} m at 10 m/s`) }
for (const h of [1, 3, 8]) { e = run(stand(0, h, 0, 0, 0, 1), flat); ok(`falls ${h} m`, e.still && Math.abs(e.low) < 0.03 && e.deep > -0.04 && e.fast < Math.sqrt(2 * 9.81 * (h + 1)) * 1.15, JSON.stringify(e)) }
// ---- slope
for (const deg of [10, 20, 30]) { const k = Math.tan(deg * Math.PI / 180), s = (x, z) => -z * k; e = run(stand(0, 0, 0, 0, 0, 2), s, { secs: 8 }); ok(`slope of ${deg} degrees: lies on it`, Math.abs(e.low) < 0.03 && e.deep > -0.05 && (deg > 25 || e.still), JSON.stringify(e)) }
{ const steep = (x, z) => (z < 8 ? -z * 1 : -8); e = run(stand(0, 0, 1, 0, 0, 2), steep, { secs: 9 }); ok('45 degrees: slides to the foot of it', e.z > 6 && Math.abs(e.low) < 0.04, JSON.stringify(e)) }
{ const st = (x, z) => -0.17 * Math.max(0, Math.min(12, Math.floor(z / 0.29))); e = run(stand(0, 0, -0.2, 0, 0, 3), st, { secs: 8, each: (dt, r) => { if (process.env.V && Math.round(r.t * 60) % 20 === 0) console.log(r2(r.t), r2(r.X[0]), r2(r.X[1]), r2(r.X[2]), Array.from(r.floor, r2).join(' ')) } }); ok('down the stairs: stays on the steps', e.still && e.low > -0.09 && e.low < 0.05, JSON.stringify(e)) }
// ---- walls
for (const v of [4, 9, 16]) { let far = -9; const r = stand(0, 0, 0, 0, 1, v); e = run(r, flat, { walls: [{ z: 1.2 }], each: () => { for (let i = 0; i < 3; i++) far = Math.max(far, r.X[i * 3 + 2]) } }); ok(`thrown at a wall at ${v} m/s: stays before it`, far < 1.2 && e.still && e.low > -0.04, `closest ${r2(1.2 - far)} m ` + JSON.stringify(e)) }
// ---- vehicles
const car = (def, z, v) => ({ kind: def.kind || 'car', def, pos: { x: def.x || 0, y: 0, z }, vel: { x: 0, y: 0, z: v }, quat: { x: 0, y: 0, z: 0, w: 1 } })
// as they are in the game, where vehicles are drawn a little larger than people
const SALOON = { length: 6.16, width: 2.55, bodyWidth: 2.2, height: 1.78, mass: 1780 }, VAN = { length: 6.7, width: 2.5, height: 2.9, mass: 2600, class: 'van' }
function hit(def, v, brake = 7, x = 0) {
  const c = car(def, -def.length / 2 - 0.25, v); c.pos.x = x; const r = stand(0, 0, 0); let on = 0, away = 0
  const e = run(r, flat, { secs: 9, cars: (a, b, d, n, out) => boxes([c], a, b, d, n, out), each: (dt) => { c.pos.z += c.vel.z * dt; c.vel.z = Math.max(0, c.vel.z - brake * dt); if (!on && r.t > 0.45) on = r.X[1] } })
  return { ...e, car: r2(c.pos.z + def.length / 2), air: r2(on), felt: r2(r.hitCar) }
}
{ const a = hit(SALOON, 4), b = hit(SALOON, 8), c = hit(SALOON, 14); ok('saloon at 14, 29 and 50 km/h: carried and thrown further each time', a.z < b.z && b.z < c.z && c.z > 6 && c.z < 34, [a, b, c].map((q) => q.z + ' m').join(', ')); for (const [q, n] of [[a, 14], [b, 29], [c, 50]]) ok(`  at ${n} km/h: lies still and whole on the ground or the bonnet`, q.still && (Math.abs(q.low) < 0.03 || q.y > 0.6) && q.deep > -0.05, JSON.stringify(q)) }
{ const f = (v) => { let turn = false; const c = car(SALOON, SALOON.length / 2 + 0.25, -v), r = stand(0.1, 0, 0); c.quat = { x: 0, y: 1, z: 0, w: 0 }; run(r, flat, { secs: 7, cars: (a, b, d, n, out) => boxes([c], a, b, d, n, out), each: (dt) => { c.pos.z += c.vel.z * dt; c.vel.z = Math.min(0, c.vel.z + 7 * dt); if (1 - 2 * (r.Q[4] ** 2 + r.Q[6] ** 2) < -0.5) turn = true } }); return turn }; ok('facing the car: no somersault at 18 and 29 km/h', !f(5) && !f(8)) }
{ // sixty people at each speed, turned any way, anywhere before the bonnet: how high the hips get, how often a somersault
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, line = []
  for (const v of [5, 8, 11, 14, 20]) { const top = [], far = []; let flips = 0, bad = 0
    for (let k = 0; k < 60; k++) { const a = rnd() * 6.283, c = car(SALOON, 0, 0), r = stand(0, 0, 0, 0, 0, 0), dx = (rnd() - 0.5) * 1.6; for (const i of [3, 5]) r.V[i * 3 + 2] += (rnd() - 0.5) * 4
      const s = Math.sin(a), q = Math.cos(a), d = SALOON.length / 2 + 0.25; c.quat = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }; c.pos.x = -s * d + q * dx; c.pos.z = -q * d - s * dx; c.vel.x = s * v; c.vel.z = q * v; let sp = v, up = false
      const e = run(r, flat, { secs: 8, cars: (x, y, z, n, out) => boxes([c], x, y, z, n, out), each: (dt) => { c.pos.x += c.vel.x * dt; c.pos.z += c.vel.z * dt; sp = Math.max(0, sp - 7 * dt); c.vel.x = s * sp; c.vel.z = q * sp; if (r.t < 1.5 && 1 - 2 * (r.Q[4] ** 2 + r.Q[6] ** 2) < -0.7) up = true } }); top.push(e.top); far.push(Math.hypot(e.x, e.z)); if (up) flips++; if (e.deep < -0.05 || !e.still) bad++ }
    top.sort((x, y) => x - y); far.sort((x, y) => x - y); line.push({ v, mid: top[30], high: top[56], most: top[59], far: r2(far[30]), flips, bad }) }
  for (const l of line) console.log('    ', JSON.stringify(l))
  ok('hips stay below 1.5 m at 18 and 29 km/h, below 2.2 m at 50', line[0].most < 1.5 && line[1].high < 1.5 && line[3].high < 2.2); ok('  thrown further with speed, all lie still and whole', line.every((l, i) => !i || l.far > line[i - 1].far) && line.every((l) => l.bad < 2)) }
{ const a = hit(VAN, 8), b = hit(SALOON, 8); ok('a van pushes flat, a saloon scoops up', b.air > a.air, `hips after 0.45 s: van ${a.air} m, saloon ${b.air} m`); ok('  van: lies on the ground', a.still && a.deep > -0.05, JSON.stringify(a)) }
{ const a = hit(SALOON, 8, 7, 1.0); ok('clipped by the corner: lies whole on the ground', a.still && a.still && a.deep > -0.05, JSON.stringify(a)) }
{ const c = car(SALOON, 0, 0), r = stand(0, 0.8, 1.6, 0, 0, 0); let lay = 0; const e = run(r, flat, { secs: 14, cars: (a, b, d, n, out) => boxes([c], a, b, d, n, out), each: (dt, r) => { if (r.t > 0) c.pos.z += c.vel.z * dt } }); lay = e.y; c.vel.z = -5; for (let i = 0; i < 300; i++) { c.pos.z += c.vel.z / 60; r.step(1 / 60) } const g = gap(r, flat); ok('lies on a bonnet; the car drives off: falls to the ground', lay > 0.6 && r.X[1] < 0.35 && Math.abs(g.low) < 0.03, `${lay} m, then ${r2(r.X[1])} m`) }
{ let worst = 0, stuck = 0; for (let k = 0; k < 40; k++) { const c = car(SALOON, 0, 0), r = stand((k % 7) * 0.2 - 0.6, k % 2 ? 0.75 : 1.45, k % 2 ? 1.6 : -0.3, (k % 5) - 2, 0, (k % 3) - 1); run(r, flat, { secs: 9, cars: (a, b, d, n, out) => boxes([c], a, b, d, n, out) }); let t = 0; while (t < 12 && (r.offCar() || !r.settled)) { r.step(1 / 60); t += 1 / 60 } worst = Math.max(worst, t); if (t >= 12 || r.X[1] > 0.6) stuck++ } ok('left on a bonnet or a roof, 40 times: always gets off', !stuck, `longest ${r2(worst)} s, stuck ${stuck}`) }
{ const P = { length: 8.2, width: 11.17, bodyWidth: 1.3, height: 2.4, mass: 1050 }, go = (x) => { const c = car({ ...P, kind: 'plane', x }, -P.length / 2 - 0.3, 6), r = stand(0, 0, 0); const e = run(r, flat, { secs: 6, cars: (a, b, d, n, out) => boxes([c], a, b, d, n, out), each: (dt) => { c.pos.z += 6 * dt; if (c.pos.z > 0) c.vel.z = 0 } }); return e.felt = r.hitCar }
  ok('an aeroplane: its body strikes, its wing passes over', go(0) > 3 && go(3.5) === 0, `${r2(go(0))} and ${r2(go(3.5))} m/s`) }
// ---- blows by numbers
ok('mass counts: bicycle, motorcycle and car at 6 m/s', degree(kick(95, 3)) < degree(kick(260, 6)) && kick(95, 6) < kick(260, 6) && kick(260, 6) < kick(1500, 6), [95, 260, 1500].map((m) => r2(kick(m, 6))).join(', '))
{ const a = { ...struck(1500, 0.92, 2.35, 0.3, 2.3, 0, 8) }, b = { ...struck(1500, 0.92, 2.35, 0.9, 0.4, 0, 8) }, c = { ...struck(1500, 0.92, 2.35, 0, 2.3, 0, 8, 0, 5) }
  ok('met by the front: thrown; brushed by the side: stumbles at most', a.face === 'front' && a.degree === 3 && b.face === 'side' && b.degree <= 1, JSON.stringify([a, b])); ok('running away from it softens the blow', c.dv < a.dv * 0.5, `${r2(c.dv)} instead of ${r2(a.dv)}`) }
ok('harm: a nudge nothing, 50 km/h seldom survived, players tougher', harm(1.5) === 0 && harm(15) >= 90 && harm(15, true) < 60, [1.5, 5, 10, 15].map((v) => `${Math.round(harm(v))}/${Math.round(harm(v, true))}`).join(', '))
{ const far = [1 / 30, 1 / 60, 1 / 240, 1 / 5000].map((dt) => { const r = stand(0, 0, 0, 0, 0.4, 4); ragdollWorld(world(flat)); r.start(() => 0, 0); for (let t = 0; t < 3; t += dt) r.step(dt); return r2(r.X[2]) }); ok('the same fall at 30, 60, 240 frames and in slow motion', Math.max(...far) - Math.min(...far) < 0.6, far.join(', ') + ' m') }
// ---- cost
{ const r = stand(0, 0, 0, 0, 0, 4), c = car(SALOON, -3, 0); ragdollWorld(world(flat), (a, b, d, n, out) => boxes([c], a, b, d, n, out)); r.start(() => 0, 0); const t = performance.now(); for (let i = 0; i < 60; i++) r.step(1 / 60); const ms = (performance.now() - t) / 60; ok('cost of one body with a car beside it', ms < 0.6, r2(ms) + ' ms a frame') }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
