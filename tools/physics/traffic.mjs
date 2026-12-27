// Traffic near a player on real wheels: stands at busy corners for a while and counts what goes wrong.
//   PORT=3163 tools/slot.sh node tools/physics/traffic.mjs [seconds]
import { open, ok, failed } from './play.mjs'
const secs = +(process.argv[2] || 60), o = await open({ quality: 'medium' })
await o.sleep(4000)
for (const [x, z] of [[676, 1000], [420, 900], [-300, -900]]) {
  await o.ev(([x, z]) => { const g = __nv.game, r = g.roads.nearestLane(x, z, null, null, 400), q = g.roads.pointAt(r.lane, r.s, {}); g.local.teleport(q.x + Math.cos(q.yaw) * 7, q.y + 0.6, q.z - Math.sin(q.yaw) * 7, 0) }, [x, z]); await o.sleep(5000)
  const r = await o.ev((secs) => { const g = __nv.game, T = g.traffic, S = { frames: 0, real: 0, most: 0, hits: 0, recover: 0, off: 0, offN: 0, tip: 0, speed: 0, moving: 0, ms: 0, worst: 0, crash: 0 }, was = new Map()
    const un = g.events.on('vehicleImpact', () => S.hits++)
    window.each = () => { S.frames++; const P = g.physics.stats(); S.ms += P.ms; S.worst = Math.max(S.worst, P.ms); let n = 0; for (const a of T.agents) { if (a.state !== was.get(a)) { if (a.state === 'recover') S.recover++; if (a.state === 'crash') S.crash++; was.set(a, a.state) } if (!a.tyres) continue; n++; a.at(0, window._o ||= {}); const d = Math.abs(a._side(_o)); S.off = Math.max(S.off, d); S.offN += d; S.speed += a.speed; if (a.speed > 1) S.moving++; if (a.v.rb.R[4] < 0.8 && a.v.kind !== 'bike') S.tip++ } S.real += n; S.most = Math.max(S.most, n) }
    const t = fast(secs); window.each = null; un(); return { t, cars: T.agents.length, realAvg: +(S.real / S.frames).toFixed(1), most: S.most, impacts: S.hits, crash: S.crash, recover: S.recover, offAvg: +(S.offN / S.real).toFixed(2), offMax: +S.off.toFixed(2), tipped: S.tip, speed: +(S.speed / S.real).toFixed(1), moving: +(S.moving / S.real).toFixed(2), ms: +(S.ms / S.frames).toFixed(2), worst: S.worst, stats: T.stats() } }, secs)
  console.log(x, z, JSON.stringify(r)); await o.shot(`phys-traffic-${x}`)
}
await o.done()
