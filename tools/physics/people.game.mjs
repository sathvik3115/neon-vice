// People hit, falling and getting up in the real game.
//   PORT=3134 node tools/physics/people.game.mjs [hit|fall|rise|bike|slope|cost ...]   (dev server with NO_HMR=1, through tools/slot.sh)
import { open, ok, failed } from './play.mjs'
const want = process.argv.slice(2), on = (n) => !want.length || want.includes(n)
const o = await open({ quality: 'low', pos: '676,1000' }); await o.sleep(4000)
await o.ev(async () => {
  const g = __nv.game, T = g.traffic; window.R = (await import('/src/chars/Ragdoll.js')); T.update = () => {}; for (const v of [...g.vehicles.list]) g.vehicles.remove(v)
  // a straight and quiet piece of road
  window.road = async (len = 90) => { let best = null; for (const l of g.roads.lanes) { if (l.turn || l.length < len) continue; const p = g.roads.pointAt(l, 4, {}), d = Math.hypot(p.x - 676, p.z - 1000); if (!best || d < best.d) best = { d, l } } const p = g.roads.pointAt(best.l, 6, {}); g.local.teleport(p.x + Math.cos(p.yaw) * 7, p.y + 0.6, p.z - Math.sin(p.yaw) * 7, p.yaw); for (let i = 0; i < 80 && !g.world.ready(p.x, p.z, 70); i++) await new Promise(r => setTimeout(r, 150)); fast(0.5); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw } }
  window.V3 = g.player.pos.clone()
  window.at = (p, far, side = 0) => { const x = p.x + Math.sin(p.yaw) * far + Math.cos(p.yaw) * side, z = p.z + Math.cos(p.yaw) * far - Math.sin(p.yaw) * side; return { x, y: g.world.ground(x, z, p.y + 3, 12)?.y ?? p.y, z, yaw: p.yaw } }
  window.clear = () => { for (const n of [...g.npcs.list]) g.npcs.remove?.(n); for (const v of [...g.vehicles.list]) g.vehicles.remove(v) }
  window.man = (q, yaw = 0) => { const n = g.npcs.spawn('ped', q.x, q.y, q.z, { yaw }) ; n.brain = (a) => a.vel.set(0, 0, 0); n.pos.set(q.x, q.y, q.z); n.yaw = yaw; return n }
  // lowest and deepest point of a body against the real ground
  window.lies = (n) => { const r = n.vis.rag; if (!r) return null; let low = 9, deep = 0; r.contacts.forEach((c, e) => { const k = c.i * 3, q = c.i * 4, [a, b, d, w] = r.Q.slice(q, q + 4), tx = 2 * (b * c.z - d * c.y), ty = 2 * (d * c.x - a * c.z), tz = 2 * (a * c.y - b * c.x), x = r.X[k] + c.x + w * tx + b * tz - d * ty, y = r.X[k + 1] + c.y + w * ty + d * tx - a * tz, z = r.X[k + 2] + c.z + w * tz + a * ty - b * tx, h = g.world.ground(x, z, y + 0.5, 8, {}); if (!h) return; const s = (y - h.y) * h.normal.y - c.r; low = Math.min(low, s); deep = Math.min(deep, s) }); return { low: +low.toFixed(2), deep: +deep.toFixed(2), hips: +(r.X[1] - (g.world.ground(r.X[0], r.X[2], r.X[1] + 0.3, 8, {})?.y ?? 0)).toFixed(2) } }
})
if (on('hit')) {
  const r = await o.ev(async () => { const g = __nv.game, p = await road(), out = []
    for (const [id, v] of [['regent', 2], ['regent', 4], ['regent', 8], ['regent', 14], ['razor', 6]]) { clear(); fast(0.2); const s = at(p, 0), c = g.vehicles.spawn(id, s.x, s.y + 0.1, s.z, p.yaw); c.settled = c.active = c.mission = true; fast(0.8); const q = at(p, c.halfLen + 1.6), n = man(q, p.yaw + 3.14); fast(0.1); let top = 0, spd = 0, stag = false, down = false, t = 0; const hp = n.hp, x0 = n.pos.x, z0 = n.pos.z
      window.each = (dt) => { t += dt; if (t < 0.25 + 1.6 / v) c.vel.set(Math.sin(p.yaw) * v, c.vel.y, Math.cos(p.yaw) * v); else { const s = Math.hypot(c.vel.x, c.vel.z), k = Math.max(0, s - 7 * dt) / (s || 1); c.vel.x *= k; c.vel.z *= k } if (n.vis.lay?.type === 'stagger') stag = true; if (n.vis.ragdollActive) { down = true; const V = n.vis.rag.V; spd = Math.max(spd, Math.hypot(V[0], V[2])); top = Math.max(top, n.vis.rag.X[1] - q.y) } }
      fast(3.5); window.each = null; out.push({ id, v, stag, down, lost: Math.round(hp - n.hp), alive: n.alive, far: +Math.hypot((down ? n.vis.rag.X[0] : n.pos.x) - x0, (down ? n.vis.rag.X[2] : n.pos.z) - z0).toFixed(1), spd: +spd.toFixed(1), top: +top.toFixed(2), ...(down ? lies(n) : {}) }) }
    clear(); return out })
  for (const q of r) console.log('   ', JSON.stringify(q))
  const [a, b, c, d, m] = r
  ok('2 m/s: stumbles, unhurt', a.stag && !a.down && a.lost === 0); ok('4 m/s: knocked down, alive', b.down && b.alive && b.lost > 0 && b.lost < 40); ok('8 m/s: further and worse', c.down && c.far > b.far && c.lost > b.lost); ok('14 m/s: thrown', d.down && d.far > c.far && d.spd > 8)
  ok('motorcycle at 6 m/s: down, less hurt than by a car of that speed', m.down && m.lost < 36); ok('all lie on the ground', r.filter(q => q.down).every(q => Math.abs(q.low) < 0.05 && q.deep > -0.08 || q.hips > 0.5))
}
if (on('rise')) {
  // knocked over forwards and backwards on the flat, and left on a bonnet: back on their feet, where they lay, facing sensibly
  const r = await o.ev(async () => { const g = __nv.game, p = await road(), out = []
    for (const [name, push, car] of [['back', -1], ['front', 1], ['bonnet', 0, 1]]) { clear(); fast(0.2); const q = at(p, 4); let c = null, y = q.y; if (car) { c = g.vehicles.spawn('regent', q.x, q.y + 0.1, q.z, p.yaw); c.settled = c.active = c.mission = true; fast(0.8) }
      const f = car ? at(p, 4 + c.halfLen * 0.7) : q, n = man(f, p.yaw); fast(0.15); if (car) { n.vis.root.position.set(f.x, q.y + 0.9, f.z); n.vis.root.updateMatrixWorld(true) }
      g.knockDown(n, { x: Math.sin(p.yaw) * push * 3, y: 0.3, z: Math.cos(p.yaw) * push * 3 }); let low = 9, jump = 0, was = null, up = 0, t = 0, lay = 0, down = null, prev = null
      window.each = (dt) => { t += dt; const h = n.vis.boneWorld('hips', V3); if (prev) jump = Math.max(jump, Math.hypot(h.x - prev.x, h.y - prev.y, h.z - prev.z)); prev = { x: h.x, y: h.y, z: h.z }; if (n.vis.ragdollActive) { lay = h.y - q.y; down = { ...prev } } else if (!up && !n.downT) up = t }
      fast(9); window.each = null; out.push({ name, up: +up.toFixed(1), lay: +lay.toFixed(2), jump: +jump.toFixed(2), moved: down && +Math.hypot(n.pos.x - down.x, n.pos.z - down.z).toFixed(2), hips: +(prev.y - n.pos.y).toFixed(2), onBack: n.vis.onBack }) }
    clear(); return out })
  for (const q of r) console.log('   ', JSON.stringify(q))
  ok('get up from the back and from the front', r[0].onBack === true && r[1].onBack === false && r.every(q => q.up > 1 && q.hips > 0.75), r.map(q => q.up + ' s').join(', '))
  ok('no jump of the hips from one frame to the next, and up where they lay', r.every(q => q.jump < 0.2 && q.moved < 0.5), r.map(q => `${q.jump}/${q.moved}`).join(', '))
}
await o.done(failed())
