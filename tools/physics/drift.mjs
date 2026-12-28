// Random play on foot with the game's own keys; after every burst all keys are let go for 3 s. Whoever still moves then is drifting: PORT=... tools/slot.sh node tools/physics/drift.mjs 676,1000 1 45
import { open } from './play.mjs'
const [pos = '676,1000', seed = '1', secs = '55'] = process.argv.slice(2)
const o = await open({ quality: 'low', pos, hour: 13 }); await o.sleep(3000)
const t0 = Date.now(); let n = 0, all = []
while (Date.now() - t0 < +secs * 1000) {
  const r = await o.ev(([seed, n, home]) => {
    const g = __nv.game, I = __nv.input, L = g.local, M = L.mover, b = L.body; g.debug.god = true; g.wanted.clear?.(g.player)
    let s = seed * 7919 + n * 104729; const R = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), out = [], P = L.pressLog = []
    const key = (k, on) => on ? I.down.add(k) : I.down.delete(k), log = []
    for (let i = 0; i < 6; i++) {
      I.down.clear(); const a = ['up', 'up', 'up', 'left', 'right', 'down'][(R() * 6) | 0], b2 = R() < 0.4 ? ['left', 'right'][(R() * 2) | 0] : null, sp = R() < 0.75
      key(a, 1); if (b2) key(b2, 1); if (sp) key('sprint', 1); fast(0.4 + R() * 1.4)
      const w = ['jump', 'jump', 'jump', 'crouch', 'kick', 'interact', 'none'][(R() * 7) | 0]
      if (w === 'crouch') { key('crouch', 1); fast(0.3 + R()); key('crouch', 0) } else if (w === 'jump') { key('jump', 1); fast(0.1); key('jump', 0) } else if (w !== 'none') I.pressed.add(w)
      if (R() < 0.12) { const v = g.camera.position.clone().set((R() - 0.5) * 12, 2.5, (R() - 0.5) * 12); M.ragdoll?.(v); log.push('rag') }
      if (R() < 0.12) { M.stagger(g.camera.position.clone().set(R() - 0.5, 0, R() - 0.5).normalize(), 0.5); log.push('stag') }
      log.push([a, b2, sp ? 'S' : '', w].join('')); fast(R() * 0.8)
    }
    if (b.pos.y < 0.5) L.teleport(...home); I.down.clear(); if (g.modal?.isOpen) g.modal.close(); fast(3.2)
    const p0 = b.pos.clone(), v0 = Math.hypot(b.vel.x, b.vel.z); fast(1.5)
    const d = Math.hypot(b.pos.x - p0.x, b.pos.z - p0.z), info = { n, d: +d.toFixed(2), v: +v0.toFixed(2), state: M.state, gr: b.grounded, sliding: b.sliding, thin: b.thin, ny: +b.normal.y.toFixed(2), at: b.pos.toArray().map((x) => +x.toFixed(2)), veh: !!g.player.vehicle, air: +b.airTime.toFixed(1), stag: +M.staggerT.toFixed(2), log: log.join(' ') }
    if (g.player.vehicle) L.entry.leave(true)
    return info
  }, [+seed, n, [+pos.split(",")[0], 6, +pos.split(",")[1], 0]]).catch((e) => ({ err: String(e).slice(0, 200) }))
  n++; all.push(r); if (r.err || r.d > 0.15 && !r.veh) console.log(JSON.stringify(r))
}
console.log(pos, 'rounds', n, 'drifting', all.filter((r) => r.d > 0.15 && !r.veh).length, 'states', JSON.stringify(all.reduce((a, r) => (a[r.state] = (a[r.state] || 0) + 1, a), {})))
await o.done(all.some((r) => r.d > 0.15 && !r.veh) ? 1 : 0)
