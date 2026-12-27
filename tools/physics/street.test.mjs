// The real game: a car driven through what stands and lies in the street. Pictures in tools/preview/out/street-*.png
//   PORT=3134 node tools/physics/street.test.mjs   (dev server with NO_HMR=1, through tools/slot.sh)
import { open, ok, failed } from './play.mjs'
const o = await open({ quality: 'medium', size: [1280, 720], pos: '676,1000' }); await o.sleep(6500)
await o.ev(() => {
  const g = __nv.game, P = g.props
  window.heard = {}; window.log = []
  import('/src/physics/contacts.js').then((m) => m.contacts.on((e) => { const k = e.kind; heard[k] = (heard[k] || 0) + 1; if (k !== 'touch' && k !== 'scrape' && k !== 'roll') log.push([k, e.a?.prop?.kind || (e.a?.car ? 'car' : '-'), e.b?.prop?.kind || (e.b?.car ? 'car' : e.matB), +e.speed.toFixed(1), Math.round(e.impulse), +e.dvB.toFixed(2)]) }))
  g.traffic && (g.traffic.off = true)
  // a car `back` metres before a point, heading for it at `v` m/s
  window.aim = (x, z, yaw, back, v, id = 'regent') => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), px = x - fx * back, pz = z - fz * back, gr = g.world.ground(px, pz, 12, 30, {}), c = g.vehicles.spawn(id, px, (gr?.y ?? 4) + 0.05, pz, yaw, { color: 0xc03030 })
    c.settled = true; c.active = true; c.idle = 0; c.mission = true
    window.C = c; window.goV = v; window.goY = yaw
    return [px, gr?.y, pz]
  }
  window.go = () => { C.vel.set(Math.sin(goY) * goV, 0, Math.cos(goY) * goV); C.active = true; C.idle = 0 }
  window.st = () => ({ v: +Math.hypot(C.vel.x, C.vel.z).toFixed(2), hp: Math.round(C.hp), pos: C.pos.toArray().map(q => +q.toFixed(1)), up: +(C.body && 1) })
})
const run = async (secs) => o.ev((s) => fast(s), secs)
const clean = () => o.ev(() => { const g = __nv.game; g.vehicles.remove(C); log.length = 0; for (const k in heard) delete heard[k] })
const free = async (yaw, v, secs, x, z) => { await o.ev(([x, z, yaw, v]) => aim(x, z, yaw, 0, v), [x, z, yaw, v]); await run(0.6); await o.ev(() => go()); await run(secs); const r = await o.ev(() => st()); await clean(); return r }
// a straight, empty piece of road, and one thing standing in the middle of it
const road = await o.ev(() => { const g = __nv.game, L = g.roads, p = g.player.pos; let best = null; for (let i = 0; i < 400; i++) { const q = L.randomLanePoint(p.x, p.z, 5, 90, Math.random, 5); if (!q || q.lane.turn || q.s < 32 || q.lane.length - q.s < 45) continue; const y0 = g.world.ground(q.x, q.z, 12, 30, {})?.y; let flat = true; for (let d = -14; d < 40; d += 3) { const h = g.world.ground(q.x + Math.sin(q.yaw) * d, q.z + Math.cos(q.yaw) * d, 12, 30, {}); if (!h || Math.abs(h.y - y0) > 0.35) flat = false } if (flat) { best = [q.x, y0, q.z, q.yaw]; break } } return best })
console.log('     road at', JSON.stringify(road?.map(v => +v.toFixed(1))))
const [X, Y, Z, W] = road
const sweep = () => o.ev(() => { const g = __nv.game; for (const v of [...g.vehicles.list]) if (v !== window.C && v.pos.distanceTo(g.player.pos) < 160) { if (v.ai) g.traffic.drop(v.ai); g.vehicles.remove(v) } })
const cases = [['lamp', null, 14, 'break'], ['sign', 'sign', 12, 'loose'], ['hydrant', 'hydrant', 12, 'loose'], ['meter', 'meter', 10, 'loose'], ['meter, slowly', 'meter', 0.5, 'stands'], ['bench', 'bench', 12, 'any'], ['crate', 'crate', 12, 'gone'], ['crate, slowly', 'crate', 1.5, 'loose'], ['fruit', 'fruit', 12, 'gone'], ['chair', 'chair', 12, 'gone'], ['carton', 'carton', 12, 'any'], ['barrel', 'barrel', 14, 'loose'], ['dumpster', 'dumpster', 10, 'loose'], ['bus shelter', 'busstop', 16, 'loose'], ['kiosk', 'kiosk', 16, 'gone'], ['cone', 'cone', 12, 'loose'], ['trolley', 'trolley', 12, 'loose'], ['bottle', 'bottle', 6, 'any']]
for (const [name, kind, v, want] of cases) {
  await sweep()
  let id
  if (kind) id = await o.ev(([k, x, y, z]) => __nv.game.props.spawn(k, x, y + 0.02, z, {})?.id, [kind, X, Y, Z])
  else { const l = await o.ev(() => { const P = __nv.game.props, me = __nv.game.player.pos; let b = null, bd = 1e9; for (const p of P.byId.values()) if (p.kind === 'fix_signal' && p.body.root > 0) { const d = Math.hypot(p.body.x - me.x, p.body.z - me.z); if (d < bd) { bd = d; b = p } } return [b.id, b.body.x, b.body.z] }); id = l[0]; await o.ev(([x, z, yaw, v]) => aim(x, z, yaw, 7, v), [l[1], l[2], 1.9, v]) }
  await run(kind ? 1.5 : 0.5)
  if (kind) await o.ev(([x, z, yaw, v]) => aim(x, z, yaw, 6.5, v), [X, Z, W, v])
  await run(0.5)
  const root = await o.ev((id) => { const b = __nv.game.props.byId.get(id)?.body; log.length = 0; return b ? [b.root || 0, b.asleep] : null }, id)
  await o.ev(() => go()); await run(v < 2 ? 5 : 0.9)
  const r = await o.ev((id) => { const p = __nv.game.props.byId.get(id), i = log.findIndex((l) => l[0] === 'hit' && l[2] === 'car'); return { ...st(), thing: !p ? 'gone' : p.body.root > 0 ? 'stands' : 'loose', dent: p?.dent, log: log.slice(Math.max(0, i), i + 3), first: i < 0 ? null : log[i] } }, id)
  if (['bus shelter', 'crate', 'barrel', 'dumpster', 'kiosk', 'bench'].includes(name)) { await run(0.4); await o.view([X + Math.cos(W) * 6 + Math.sin(W) * 9, Y + 3, Z - Math.sin(W) * 6 + Math.cos(W) * 9], [X + Math.sin(W) * 4, Y + 0.6, Z + Math.cos(W) * 4]); await o.sleep(350); await o.shot('street-' + name.replace(/ /g, '-')) }
  ok(`${name} at ${v} m/s (holds ${Math.round(root?.[0] ?? 0)})`, want === 'any' || r.thing === want || want === 'break' && r.thing !== 'stands', `${r.thing}${r.dent ? ' dent ' + r.dent : ''}, blow cost the car ${r.first?.[5] ?? 0} m/s, hp ${r.hp}  ${JSON.stringify(r.log)}`)
  await clean()
  await o.ev((id) => { const P = __nv.game.props; for (const p of [...P.byId.values()]) if (p.id >= 5e7) P.remove(p) }, id)
}
console.log('physics', JSON.stringify(await o.ev(() => [__nv.game.physics.stats(), __nv.game.props.fixtures.stats(), __nv.game.props.stats().awake, __nv.game.props.stats().debris])))
await o.done(failed())
