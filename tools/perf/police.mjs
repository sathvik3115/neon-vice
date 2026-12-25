// Far police and ambulances against other cars (how deep they pass through them), and a roadblock that is lifted while
// the player looks on. PART=rails,block
import { open } from './lib.mjs'
const o = await open({ pos: process.env.POS || '676,1000', hour: 13, extra: '&nocheck=1' })
const parts = (process.env.PART || 'rails,block').split(',')
await o.sleep(8000)
if (parts.includes('rails')) {
  await o.ev(async () => { const g = window.__nv.game, { RoadDriver } = await import('/src/systems/police/driver.js')
    const M = window.M = { frames: 0, deep: 0, worst: 0, pairs: {}, m: 0, stop: 0, arrived: 0 }, D = window.D = []
    g.player.wanted = 0
    const go = (d) => { const q = g.roads.randomLanePoint(g.player.pos.x, g.player.pos.z, 140, 250); if (q) d.go(q.x, q.z) }
    for (let i = 0; i < 6; i++) { let q = null; for (let k = 0; k < 40 && !q; k++) { const c = g.roads.randomLanePoint(g.player.pos.x, g.player.pos.z, 140, 220); if (c && g.vehicles.list.every(v => Math.hypot(v.pos.x - c.x, v.pos.z - c.z) > 12)) q = c } if (!q) continue
      const v = g.vehicles.spawn(i % 3 ? 'police' : 'ambulance', q.x, q.y, q.z, q.yaw), d = new RoadDriver(g, v, 27); d.siren = v.sirenOn = true; go(d); D.push(d) }
    const f = g.systems.update
    g.systems.update = function (dt) { for (const d of D) { if (d.arrived || d.jams > 4) { M.arrived++; d.jams = 0; go(d) } d.update(dt) }
      f.call(this, dt); M.frames++
      for (const d of D) if (d.far) { const v = d.v; M.m += v.speed * dt; if (v.speed < 1) M.stop += dt; let w = 0, who = null
        for (const o of g.vehicles.list) { if (o === v || Math.abs(o.pos.y - v.pos.y) > 2.5 || Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) > v.halfLen + o.halfLen) continue
          for (const a of v.def.balls) for (const b of o.def.balls) { const x = v.pos.x + Math.sin(v.yaw) * a - o.pos.x - Math.sin(o.yaw) * b, z = v.pos.z + Math.cos(v.yaw) * a - o.pos.z - Math.cos(o.yaw) * b, p = v.radius + o.radius - Math.hypot(x, z); if (p > w) { w = p; who = o } } }
        M.t = (M.t || 0) + dt; if (w > 0.5) { M.deep += dt; const k = v.id + ' ' + who.id; M.pairs[k] = Math.max(M.pairs[k] || 0, +w.toFixed(2)) } M.worst = Math.max(M.worst, w) } } })
  for (let i = 0; i < 4; i++) await o.sleep(12000)
  console.log('rails', JSON.stringify(await o.ev(() => { const M = window.M, p = Object.values(M.pairs); return { drivers: window.D.length, seconds: +M.t.toFixed(0), metres: Math.round(M.m), standing: +M.stop.toFixed(1), trips: M.arrived, passedThrough: p.length, deepSeconds: +M.deep.toFixed(1), worst: +M.worst.toFixed(2), all: p } })))
  await o.ev(() => { const g = window.__nv.game; for (const d of window.D) { d.free(); g.vehicles.remove(d.v) } window.D.length = 0 })
}
if (parts.includes('block')) {
  // drive down a long street with stars until a roadblock can be put ahead
  const ok = await o.ev(async () => { const g = window.__nv.game, r = g.roads, P = g.systems.get('police'), a = g.player
    const v = window.T = g.vehicles.spawn('regent', a.pos.x, a.pos.y, a.pos.z, 0); v.enter(a, 0); g.traffic.setting = 0.3
    let n = 0
    for (const l of r.lanes.filter(l => !l.turn && !l.dead && l.length > 240).sort((p, q) => Math.hypot(r.pointAt(p, 20, {}).x - a.pos.x, r.pointAt(p, 20, {}).z - a.pos.z) - Math.hypot(r.pointAt(q, 20, {}).x - a.pos.x, r.pointAt(q, 20, {}).z - a.pos.z)).slice(0, 8)) {
      const q = r.pointAt(l, 25, {}); v.place(q.x, q.y + 0.2, q.z, q.yaw); v.settled = true
      await new Promise(f => setTimeout(f, 2500))
      g.wanted.set(a, 3)
      for (let k = 0; k < 60; k++) { v.vel.set(Math.sin(q.yaw) * 14, 0, Math.cos(q.yaw) * 14); v.speed = 14; v.yaw = q.yaw; v.active = true; n++; if (P.blocks.place(a)) { const b = window.B = P.blocks.list.at(-1); window.CARS = b.units.map(u => ({ u, v: u.v, x: u.v.pos.x, z: u.v.pos.z })); return { lane: l.id, cars: b.units.length, n } } await new Promise(f => setTimeout(f, 30)) }
    }
    return { failed: n, stars: a.wanted } })
  console.log('block', JSON.stringify(ok))
  if (ok.cars) {
    // the player stops 45 m in front of it and watches
    await o.ev(() => { const g = window.__nv.game, b = window.B, v = window.T, y = Math.atan2(b.fx, b.fz); window.KEEP = setInterval(() => { v.place(b.x - b.fx * 45, b.y + 0.1, b.z - b.fz * 45, y); v.vel.set(0, 0, 0); v.speed = 0; g.player.hp = 100; if (!window.DONE) { g.wanted.set(g.player, 3); g.wanted.spotted(g.player) } }, 200); g.cam.yaw = y - Math.PI })
    const look = () => o.ev(() => { const g = window.__nv.game, b = window.B, c = g.camera; if (!window.EYE) { const r = g.renderer.render; g.renderer.render = function (...x) { const e = window.EYE; c.position.set(e[0], e[1], e[2]); c.lookAt(e[3], e[4], e[5]); c.updateMatrixWorld(true); return r.apply(this, x) } } window.EYE = [b.x - b.fx * 24 + b.fz * 6, b.y + 7, b.z - b.fz * 24 - b.fx * 6, b.x, b.y, b.z] })
    await look(); await o.sleep(process.env.EARLY ? 300 : 7000)
    const st = () => o.ev(() => window.CARS.map(({ u, v, x, z }) => { const g = window.__nv.game, b = window.B, off = (v.pos.x - b.x) * b.fx + (v.pos.z - b.z) * b.fz; return [g.vehicles.byId.has(v.id) ? 'there' : 'gone', 'moved ' + Math.hypot(v.pos.x - x, v.pos.z - z).toFixed(1), u.mode, u.gone ? 'disbanded' : 'crew ' + u.crew.map(n => n.alive ? n.cop?.mode + (n.vehicle ? '*' : '') : 'dead').join('/')].join(' ') }))
    console.log('standing', JSON.stringify(await st())); await o.shot(`w5-block-1${process.env.TAG || ''}.jpg`)
    const how = process.env.HOW || 'cleared'
    await o.ev((how) => { window.DONE = true; const g = window.__nv.game, a = g.player; if (how === 'cleared') { g.wanted.clear?.(a); a.wanted = 0 } else if (how === 'half') { for (const { u } of window.CARS.slice(0, 1)) for (const n of u.crew) n.damage ? n.damage(999, null) : 0; g.wanted.clear?.(a); a.wanted = 0 } else window.B.t = 80 }, how)
    for (let i = 0; i < (+process.env.N || 9); i++) { await o.sleep(4000); console.log('lifted +' + (i + 1) * 4, JSON.stringify(await st())); if (i === 4) await o.shot(`w5-block-2${process.env.TAG || ''}.jpg`) }
    if (process.env.HOW === 'half') {
      // look the other way from 70 m off: a car nobody can drive any more may go
      await o.ev(() => { clearInterval(window.KEEP); const g = window.__nv.game, b = window.B, v = window.T, y = Math.atan2(-b.fx, -b.fz); v.place(b.x - b.fx * 90, b.y + 0.3, b.z - b.fz * 90, y); g.cam.yaw += Math.PI; window.EYE = [b.x - b.fx * 86, b.y + 3, b.z - b.fz * 86, b.x - b.fx * 120, b.y, b.z - b.fz * 120] })
      await o.sleep(4000); console.log('unseen', JSON.stringify(await st()))
    }
    await o.shot(`w5-block-3${process.env.TAG || ''}.jpg`)
  }
}
console.log('broken', await o.ev(() => [...window.__nv.game.systems.broken].map(s => s.id).join())); console.log(o.logs.slice(0, 6).join('\n'))
await o.browser.close()
