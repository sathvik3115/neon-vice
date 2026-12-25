// Where the stands go: straight stretches of wide pavement near places people visit, and along the promenade.
import { hashSeed, rng } from '../../chars/looks.js'
import { G } from '../peds/grid.js'
import { PLAN } from './goods.js'

const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const walk = (k) => k === G.pave || k === G.other || k === G.dirt
const deep = (g, x, z, dx, dz) => { let d = 0; while (d < 8 && walk(g.baseAt(x + dx * (d + 1), z + dz * (d + 1)))) d++; return d }

// a cart needs its back to the road (or the sand), a metre behind it for the vendor and room in front for a queue
function stand(g, x, z, prom) {
  if (!walk(g.baseAt(x, z))) return null
  const h = g.nav.heightAt(x, z)
  if (h === null || h < 0.3) return null
  for (const [dx, dz] of DIR) {
    let k = 0, back = 9
    for (let d = 1; d <= 5; d++) { k = g.baseAt(x - dx * d, z - dz * d); if (!walk(k)) { back = d; break } }
    if (back > 4 || back < 2 || !(prom ? k === G.sand || k === G.grass : g.isRoad(k))) continue
    const cx = x + dx * (2.4 - back), cz = z + dz * (2.4 - back), front = deep(g, cx, cz, dx, dz)
    if (front < 3 || deep(g, cx, cz, dz, dx) < 4 || deep(g, cx, cz, -dz, -dx) < 3) continue
    let flat = true
    for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -1]]) { const q = g.nav.heightAt(cx + dz * a + dx * b, cz + dx * a + dz * b); if (q === null || Math.abs(q - h) > 0.35) flat = false }
    if (flat) return { x: cx, z: cz, yaw: Math.atan2(dx, dz), room: front }
  }
  return null
}

export function* sites(g, doors) {
  const out = []
  for (const [zone, kinds, how] of PLAN) {
    const r = rng(hashSeed('stands:' + zone)), near = doors.filter(d => d.type !== 'home' && g.nav.zoneAt(d.x, d.z) === zone), box = BOX[zone]
    if (!box) continue
    for (let i = 0; i < kinds.length; i++) {
      const cands = []
      for (let k = 0; k < 1400 && cands.length < 5; k++) {
        if (k % 60 === 59) yield
        let x, z
        const from = how !== 'match' && near.length && k < 700 && (how !== 'prom' || i % 2) ? near[Math.floor(r() * near.length)] : null
        if (from) { const a = r() * 6.28, l = 8 + r() * 75; x = from.x + Math.sin(a) * l; z = from.z + Math.cos(a) * l } else { x = box[0] + r() * (box[2] - box[0]); z = box[1] + r() * (box[3] - box[1]) }
        if (out.some(o => Math.hypot(o.x - x, o.z - z) < (how === 'match' ? 22 : o.kind === kinds[i] ? 130 : 48))) continue
        const s = stand(g, x, z, how === 'prom' && !from && k < 1100)
        if (s && !cands.some(c => Math.hypot(c.x - s.x, c.z - s.z) < 6)) cands.push(s)
      }
      if (cands.length) out.push({ id: out.length, kind: kinds[i], zone, match: how === 'match', cands, x: cands[0].x, z: cands[0].z })
    }
  }
  return out
}
const BOX = {
  'Marlin Memorial Stadium': [-1200, -1790, -620, -1370], 'Bayside International': [-1430, 60, -790, 1520], Neonport: [-880, 860, -150, 1380], 'Little Havana': [-860, 60, -400, 860], 'Little Haiti': [-960, -660, -310, 60], Downtown: [-700, -1870, 190, -660],
  'Coral Island': [270, -1490, 540, -1060], 'Palm Links': [120, -910, 560, 30], 'Neon Point': [540, -1590, 1060, -110], 'Flamingo Beach': [370, -110, 1100, 690], 'Ocean Beach': [540, 690, 800, 1450],
}
