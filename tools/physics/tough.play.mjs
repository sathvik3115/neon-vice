// A careless player with real key presses in real traffic: what does each crash cost, when does it smoke, steam, burn.
//   PORT=3134 node tools/physics/tough.play.mjs [seconds] [car]     (dev server with NO_HMR=1, tools/slot.sh)
import { open } from './play.mjs'
const SECS = +(process.argv[2] || 180), ID = process.argv[3] || 'regent'
const o = await open({ quality: 'low', pos: '676,1000', hour: 13 }); await o.sleep(5000)
await o.ev(async (ID) => {
  const g = __nv.game, p = g.player.pos, r = g.roads.nearestLane(p.x, p.z, null, p.y, 80), q = g.roads.pointAt(r.lane, r.s ?? 0, {}), v = window.ME = g.vehicles.spawn(ID, q.x, q.y + 0.1, q.z, q.yaw ?? 0); v.settled = v.active = true; v.mission = true
  v.enter(g.player, 0); window.LOG = []; window.T0 = g.time
  let hp = v.hp, sum = 0, last = null; const now = () => +(g.time - T0).toFixed(2), imp = v.dmg.impact.bind(v.dmg)
  v.dmg.impact = (pt, dv, push, by) => { const was = v.hp, k = imp(pt, dv, push, by), t = now(), e = v.dmg.constructor; if (!last || t - last.t1 > 0.7) { last = { t, t1: t, n: 0, dv: 0, blows: [], hp0: Math.round(was), hp: 0, kmh: Math.round(window.VMAX || 0), zones: '' }; LOG.push(last) } last.t1 = t; last.n++; last.dv += dv; if (k) { last.blows.push(+k.toFixed(0)); last.at = [t] } last.hp = Math.round(v.hp); return k }
  Object.defineProperty(v, 'hp', { get: () => hp, set: (x) => { if (x < hp - 0.5) { const w = (new Error().stack.split('\n')[2] || '').trim().replace(/\(.*\/|\?.*$/g, ' '); window.WHO ??= {}; WHO[w] = Math.round((WHO[w] || 0) + hp - x) } hp = x } })
  window.FIRST = {}; const vs = []
  window.watch = setInterval(() => { vs.push(Math.abs(v.speed) * 3.6); if (vs.length > 12) vs.shift(); window.VMAX = Math.max(...vs); const t = now(), d = v.dmg, f = (k, yes) => { if (yes && !(k in FIRST)) FIRST[k] = `${t.toFixed(0)} s, hp ${Math.round(hp)}, engine ${d.inj.engine.toFixed(2)}, radiator ${d.inj.radiator.toFixed(2)}, heat ${v.temp.toFixed(2)}` }
    f('light smoke', d.smoky !== undefined ? d.smoky > 0 : hp < 400); f('dark smoke', d.smoky !== undefined ? d.smoky > 1 : hp < 260); f('steam', v.temp >= 0.8); f('boiled', v.boiled); f('flames', d.fire > 0); f('engine dead', d.dead); f('spark set', d.spark > 0); f('wheel lost', d.wheelsOff); f('flat tyre', d.tyres); f('power below 90 %', d.power < 0.9); f('steering play', d.drive.play > 0.02 || Math.abs(d.drive.pull) > 0.05); f('wreck', v.wrecked) }, 60)
}, ID)
const K = o.page.keyboard, down = new Set(), key = async (k, on) => { if (on === down.has(k)) return; on ? down.add(k) : down.delete(k); await K[on ? 'down' : 'up'](k) }
let still = 0, back = 0, end = false, tries = 0, side = 1, km = 0; const t0 = Date.now()
while (Date.now() - t0 < SECS * 1000 && !end) {
  const s = await o.ev(() => { const g = __nv.game, v = ME, p = v.pos, f = v.forward(p.clone()), w = Math.min(26, 9 + Math.abs(v.speed) * 0.8), r = g.roads.nearestLane(p.x + f.x * w, p.z + f.z * w, v.yaw, p.y, 60) || g.roads.nearestLane(p.x, p.z, null, p.y, 120), q = r && g.roads.pointAt(r.lane, r.s ?? 0, {}); const dx = q ? q.x - p.x : f.x, dz = q ? q.z - p.z : f.z; return { turn: Math.atan2(Math.sin(Math.atan2(dx, dz) - v.yaw), Math.cos(Math.atan2(dx, dz) - v.yaw)), sp: v.speed, dead: v.dmg.dead || v.wrecked || v.dmg.fire > 0, in: v.driver === g.player } })
  if (s.dead || !s.in) { if (!end) await o.sleep(4000); end = true }
  km += Math.abs(s.sp) * 0.12 / 1000
  // stuck: back with the wheel over, each time longer and the other way; in the end somebody lifts it onto the road
  if (back > 0) back--; else if (Math.abs(s.sp) < 1.5) { if (++still > 6) { back = 12 + tries * 6; still = 0; side = -side; if (++tries > 4) { tries = 0; back = 0; await o.ev(() => { const g = __nv.game, v = ME, l = g.roads.lanes.filter(l => !l.turn && l.length > 60 && Math.hypot(g.roads.pointAt(l, 5, {}).x - v.pos.x, g.roads.pointAt(l, 5, {}).z - v.pos.z) < 260), q = g.roads.pointAt(l[Math.floor(Math.random() * l.length)], 5, {}); v.motion.put(q.x, q.y + 0.1, q.z, q.yaw ?? 0) }) } } } else { still = 0; if (Math.abs(s.sp) > 6) tries = 0 }
  await key('KeyW', !back); await key('KeyS', back > 0)
  const turn = back ? side : s.turn; await key('KeyA', turn > 0.09); await key('KeyD', turn < -0.09); await o.sleep(90)
}
for (const k of [...down]) await key(k, false)
const r = await o.ev(() => ({ LOG, FIRST, WHO: window.WHO, T: __nv.game.time - T0, hp: ME.hp, d: ME.dmg.inj.drive, z: [...ME.dmg.z].map(x => +x.toFixed(2)) }))
console.log(`${ID}: ${r.T.toFixed(0)} s of play, ${km.toFixed(1)} km, hp ${Math.round(r.hp)} at the end`)
for (const l of r.LOG.filter(l => l.blows.length)) console.log(`  ${l.t.toFixed(1).padStart(6)} s  ${String(l.kmh).padStart(3)} km/h before, ${l.n} contacts over ${(l.t1 - l.t).toFixed(2)} s, sum ${l.dv.toFixed(1)} m/s, counted ${l.blows.length} times (${l.blows.join('+')})  hp ${l.hp0} -> ${l.hp}`)
console.log('hp taken by', JSON.stringify(r.WHO)); for (const k in r.FIRST) console.log(`  first ${k}: ${r.FIRST[k]}`)
console.log('dents', r.z.join(' '))
await o.shot('tough-play'); await o.done()
