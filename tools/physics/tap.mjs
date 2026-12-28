// How much a short tap on a steering key does at speed: heading after 100, 200 and 400 ms. PORT=... tools/slot.sh node tools/physics/tap.mjs
import { open } from './play.mjs'
const o = await open({ pos: '-1175,780', quality: 'low', hour: 14 })
const r = await o.ev(() => { const g = __nv.game, out = []; g.traffic.update = () => {}; g.wanted.crime = () => {}; for (const v of [...g.vehicles.list]) g.vehicles.remove(v)
  const p = g.player.pos, v = g.vehicles.spawn('regent', p.x + 3, p.y + 0.2, p.z, Math.PI); v.mission = true; v.locked = v.hotwire = false; v.fuel = 1; v.enter(g.player, 0); g.local.entry.phase = null; fast(0.6); const I = __nv.input
  for (const kmh of [60, 100, 140]) for (const ms of [100, 200, 400]) { I.down.clear(); const s = kmh / 3.6; v.motion.put(-1175, p.y + 0.05, 780, 0); v.settled = v.onWorld = v.active = true; const c = v.motion.car; v.vel.set(0, 0, s); c.body.V[2] = s; v.motion._write(); v.speed = s; c.join(s); I.down.add('up'); fast(0.2); const at = v.speed * 3.6; const y0 = v.yaw, x0 = v.pos.x; I.down.add('left'); fast(ms / 1000); I.down.delete('left'); fast(0.6); out.push([kmh, ms, +(Math.abs(Math.atan2(Math.sin(v.yaw - y0), Math.cos(v.yaw - y0))) * 57.3).toFixed(1), Math.round(at)]) } return out })
console.log(r.map(([k, m, d, at]) => `${k} (${at}) km/h ${m} ms: ${d} deg`).join('\n')); await o.done()
