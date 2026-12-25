// carrying and throwing, the burning building, how long a gang fight lasts
import { open } from './lib.mjs'
const o = await open({ quality: 'low', hour: 14, w: 800, h: 450 })
await o.sleep(4000)
console.log('hands', JSON.stringify(await o.ev(async () => {
  const g = window.__nv.game, I = window.__nv.input, H = g.props?.hands || g.systems.get('props').hands, P = H.props, a = g.player, w = (ms) => new Promise(r => setTimeout(r, ms)), out = {}
  const p = P.spawn('crate', a.pos.x + Math.sin(a.yaw), a.pos.y + 0.5, a.pos.z + Math.cos(a.yaw)); await w(1200)
  H.take(a, p); await w(300)
  const ammo = () => { const i = g.local.inv.ammo; return i.clip }
  out.held = [g.local.handsFull, a.weapon, ammo(), g.local.inv.current]
  I.down.add('nextWeapon'); await w(100); I.down.delete('nextWeapon'); out.weaponKept = g.local.inv.current
  const at = a.pos.clone(); g.cam.yaw = 0
  I.down.add('up'); I.down.add('sprint'); await w(1000); out.speed = +Math.hypot(a.vel.x, a.vel.z).toFixed(1); I.down.delete('up'); I.down.delete('sprint'); await w(500)
  const poll = I.poll; let fire = true
  I.poll = function () { const s = poll.call(this); if (fire) s.fire = true; return s }
  await w(250); out.thrown = [g.local.handsFull, p.held === null, ammo()]
  fire = false; await w(200); out.after = [g.local.handsFull, ammo()]
  I.poll = poll
  return out
})))
if (process.argv[2] === 'gang') { console.log('gang', JSON.stringify(await o.ev(async () => {
  const g = window.__nv.game, G = g.gangs, p = g.player.pos, l = []
  for (const [f, k, dz] of [['sharks', 'vipers', 8], ['vipers', 'sharks', -8]]) for (let i = 0; i < 3; i++) { const c = g.nav.findNear(p.x + 14 + i * 2, p.z + dz, 0, 6, 6) || p, n = G.member(f, c.x, c.y, c.z, 0); l.push(n); G.fight(n, k, 20) }
  const t0 = g.time, log = []
  for (let i = 0; i < 80; i++) { await new Promise(r => setTimeout(r, 1000)); for (const n of l) n.hp = 90; const on = l.filter(n => n.alive && n.war?.size).length; log.push(on); if (!on) break }
  return { secs: Math.round(g.time - t0), alive: l.filter(n => n.alive).length, log: log.join('') }
}))); await o.browser.close(); process.exit() }
console.log('fire', JSON.stringify(await o.ev(async () => {
  const g = window.__nv.game, E = g.worldEvents, out = {}
  const p0 = g.player.pos; g.local.teleport(+(window.__x ||= 560), (g.nav.heightAt(560, 860) ?? 6) + 1, 860, 0); await new Promise(r => setTimeout(r, 5000)); let s = null; for (let i = 0; i < 45 && !s; i++) { { const q = g.player.pos, a = i * 2.4, r = 20 + i * 6; s = E.play('fire', { x: q.x + Math.sin(a) * r, z: q.z + Math.cos(a) * r }) } await new Promise(r => setTimeout(r, 150)) }
  await new Promise(r => setTimeout(r, 1500))
  const sc = E.scenes.find(x => x.flame !== undefined)
  out.scene = !!sc; out.fires = g.combat.fires.list.map(f => [f.id, +f.size, Math.round(f.life), f.called])
  if (!sc) return { ...out, bays: (() => { let n = 0; g.roads.eachBay(g.player.pos.x, g.player.pos.z, 150, () => n++); return n })(), err: [...(E.errors || [])] }
  g.local.teleport(sc.pos.x + 12, sc.pos.y + 1, sc.pos.z + 12, 0)
  const t0 = performance.now()
  g.debug.god = true
  for (let i = 0; i < 72 && !sc.done; i++) { if (i % 6 === 0) (window.__log ||= []).push([i, +sc.wreck.wreckT.toFixed(0), sc.wreck.dmg.fire ? 1 : 0, sc.flame ? +(sc.flame.life - sc.flame.t).toFixed(0) : null, sc.flame?.called ? 1 : 0, sc.flame?.out ? 1 : 0, g.emergency.units?.length ?? -1].join('/')); await new Promise(r => setTimeout(r, 1000)) }
  return { ...out, done: sc.done, phase: sc.phase, flameOut: !!sc.flame?.out, secs: Math.round((performance.now() - t0) / 1000), log: window.__log, jobs: g.emergency.jobs?.length, called: sc.flame?.called }
})))
console.log(o.logs.slice(0, 8).join('\n'))
await o.browser.close()
