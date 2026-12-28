// A person's drive across the city: only keys, real frames, traffic on, as fast as the target says. Then the same over grass.
//   node tools/physics/tour.mjs <address> [km/h] [name]   works on the live site as well
import { intel } from '../cars/shot.mjs'
const [url, kmh = '90', name = 'tour'] = process.argv.slice(2), OUT = new URL('../preview/out/', import.meta.url).pathname
const b = await intel(), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message))
await p.addInitScript(() => localStorage.setItem('nv.settings', JSON.stringify({ quality: 'medium' })))
await p.goto(url + '?solo=freeroam&pos=676,1000&hour=14&god=1'); for (let i = 0; i < 300; i++) { await p.waitForTimeout(200); if (await p.evaluate(() => window.__nv?.game?.state === 'playing').catch(() => 0)) break }
await p.waitForTimeout(4000)
await p.evaluate(async ([kmh]) => {
  const g = __nv.game, me = g.player; g.wanted.crime = () => {}; const l = g.roads.nearestLane(676, 1000, null, null, 200), q = g.roads.pointAt(l.lane, l.s, {})
  for (const v of [...g.vehicles.list]) if (Math.hypot(v.pos.x - q.x, v.pos.z - q.z) < 25) g.vehicles.remove(v)
  const v = window.V = g.vehicles.spawn('regent', q.x, q.y + 0.1, q.z, q.yaw); v.locked = v.hotwire = false; v.fuel = 1; v.mission = true; v.enter(me, 0); g.local.entry.phase = null
  let line = [], at = { x: q.x, z: q.z, yaw: q.yaw }
  for (const [x, z] of [[650, 480], [500, 215], [-100, 255], [-425, 330], [-300, -300], [-300, -900]]) { const r = g.roads.route(at, { x, z }); if (!r) continue; line.push(...g.roads.routePoints(r, 4)); const e = line[line.length - 1]; at = { x: e.x, z: e.z } }
  const D = window.D = { n: 0, off: [], hp0: v.hp, dist: 0, top: 0, hits: 0, keys: 0, way: [], fell: null, t: 0, i: 0, cam: [], sp: [], far: 0 }; g.events.on('vehicleImpact', (e) => { if (e.vehicle === v && e.impact > 2) D.hits++ })
  const fire = (code, down) => { if (!!D[code] === down) return; D[code] = down; D.keys++; window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true })) }
  D.stop = () => { D.done = true; for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) fire(c, false) }
  let last = performance.now(), px = v.pos.x, pz = v.pos.z, stuck = 0
  const tick = (now) => { if (D.done) return; requestAnimationFrame(tick); const dt = (now - last) / 1000; last = now; D.t += dt; D.n++
    while (D.i < line.length - 1 && Math.hypot(line[D.i + 1].x - v.pos.x, line[D.i + 1].z - v.pos.z) < Math.hypot(line[D.i].x - v.pos.x, line[D.i].z - v.pos.z) + 0.5) D.i++
    const s = Math.abs(v.speed), n = line[D.i]; D.off.push(Math.hypot(n.x - v.pos.x, n.z - v.pos.z)); D.dist += Math.hypot(v.pos.x - px, v.pos.z - pz); px = v.pos.x; pz = v.pos.z; D.top = Math.max(D.top, s)
    const a = line[Math.min(line.length - 1, D.i + Math.round(2 + s * 0.16))], c = line[Math.min(line.length - 1, D.i + Math.round(4 + s * 0.45))], w = (t) => Math.atan2(Math.sin(t), Math.cos(t)), e = w(Math.atan2(a.x - v.pos.x, a.z - v.pos.z) - v.yaw), bend = Math.abs(w(Math.atan2(c.x - v.pos.x, c.z - v.pos.z) - v.yaw))
    // a car ahead in the way: brake, as anybody would
    let want = Math.min(kmh / 3.6, 7 + 12 / (0.12 + bend)); for (const o of g.vehicles.list) if (o !== v) { const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, f = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw), r = Math.abs(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)); if (f > 0 && f < 6 + s * 0.9 && r < 1.9) want = Math.min(want, Math.max(0, o.vel.length() + (f - 6) * 0.6)) }
    fire('KeyA', e > 0.045); fire('KeyD', e < -0.045); fire('KeyW', s < want); fire('KeyS', s > want + 3)
    // held up for a while: back a little and round it on the left, as a person does; never put into place by hand
    stuck = s < 0.5 ? stuck + dt : 0; if (stuck > 4) { D.far++; stuck = 0; D.round = D.t + 4.5 }
    if (D.round > D.t) { const back = D.round - D.t > 3; fire('KeyW', !back); fire('KeyS', back); fire('KeyA', !back && D.round - D.t > 1.9); fire('KeyD', !back && D.round - D.t < 1.2) }
    // under the city, or out of the car though nobody asked for it
    D.way.push([+v.pos.x.toFixed(1), +v.pos.y.toFixed(1), +v.pos.z.toFixed(1), +(v.speed * 3.6).toFixed(0), +v.rb.R[4].toFixed(2), v.motion?.mode]); if (D.way.length > 90) D.way.shift()
    if (!D.fell && (v.pos.y < 1.5 || g.player.pos.y < 1.5 || g.player.vehicle !== v)) D.fell = { t: +D.t.toFixed(1), out: g.player.vehicle !== v, sunk: v.sunk, wrecked: v.wrecked, me: g.player.pos.toArray().map((c) => +c.toFixed(1)), way: D.way.filter((w, i) => i % 9 === 0 || i > 84).map((w) => w.join(' ')) }
    const cam = g.camera.position, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); D.cam.push((v.pos.x - cam.x) * fx + (v.pos.z - cam.z) * fz); D.sp.push(v.speed) }
  requestAnimationFrame(tick)
}, [+kmh])
for (let i = 0; i < 4; i++) { await p.waitForTimeout(11000); await p.screenshot({ path: `${OUT}${name}-${i}.png` }) }
const r = await p.evaluate(() => { const g = __nv.game; D.stop(); const o = [...D.off].sort((a, b) => a - b), q = (k) => +o[Math.floor(o.length * k)].toFixed(2), jerk = D.cam.slice(2).map((c, i) => Math.abs(c - 2 * D.cam[i + 1] + D.cam[i])).sort((a, b) => a - b); return { seconds: +D.t.toFixed(0), metres: Math.round(D.dist), top: Math.round(D.top * 3.6), offLine: { half: q(0.5), p90: q(0.9), worst: q(0.999) }, crashes: D.hits, stuck: D.far, hp: Math.round(V.hp), fire: +(V.dmg.fire || 0).toFixed(0), judderCm: { half: +(jerk[jerk.length >> 1] * 100).toFixed(2), p99: +(jerk[Math.floor(jerk.length * 0.99)] * 100).toFixed(2) }, keys: D.keys, fell: D.fell, fps: Math.round(D.n / D.t) } })
console.log(name, kmh, JSON.stringify(r), errs.length ? 'ERRORS ' + [...new Set(errs)].slice(0, 3) : ''); await b.close()
