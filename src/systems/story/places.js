// Where things happen. A place in the script is one of
//   [x, z]                     open ground at or near this point (snapped to the map of walkable ground)
//   { x, z, y?, yaw? }         exactly there; without y on the ground
//   { door: id, out, side }    in front of a building's door; yaw looks away from it
//   { in: id, at: 'counter' }  a named spot inside a building; or p: [x, z] in the room's own metres, y for a storey
//   { kerb: [x, z] }           a stopping place at the side of the street
//   { berth: n } / { pad: n }  a mooring / a helicopter pad
import { MASK } from '../../world/Nav.js'
import { spotOn } from './cinema.js'

// the door list arrives with interiors' own file, which can land after the first refresh
const doorsIn = async (I) => { for (let k = 0; k < 150 && !I.byId.size; k++) await new Promise((r) => setTimeout(r, 100)) }

export async function resolve(game, kit, p, r1 = 10) {
  if (typeof p === 'function') p = p(game)
  if (!p) return null
  const I = game.interiors, R = game.roads
  if (Array.isArray(p)) {
    const n = game.nav, y0 = p[2] ?? n.heightAt(p[0], p[1])
    let c = n.isOpen(p[0], p[1], MASK.land) && !(Math.abs(n.heightAt(p[0], p[1]) - y0) > 5) ? { x: p[0], y: n.heightAt(p[0], p[1]), z: p[1] } : null
    for (let k = 0; k < 8 && !c; k++) { const q = n.findNear(p[0], p[1], 0, r1 * (1 + k), k < 4 ? MASK.walk : MASK.land, Math.random, 50); if (q && (y0 == null || Math.abs(q.y - y0) < 5)) c = q }
    c ||= { x: p[0], y: y0 ?? 4, z: p[1] }
    return { x: c.x, y: kit.floor(c.x, c.z, c.y), z: c.z, yaw: p[3] || 0 }
  }
  if (p.door) {
    await doorsIn(I)
    const q = I.byId.get(p.door)
    if (!q) return null
    const [x, y, z, yaw] = q.at, s = spotOn({ x, y, z, yaw }, p.side || 0, p.out ?? 1.5)
    return { x: s.x, y: game.world.ready(s.x, s.z, 4) ? kit.floor(s.x, s.z, y + 0.3) : y, z: s.z, yaw: yaw + (p.turn || 0) }
  }
  if (p.in) {
    await doorsIn(I)
    const q = I.byId.get(p.in)
    if (!q) return null
    const yaw = q.at[3] + Math.PI
    if (p.at) { const a = (await I.load(p.in))?.[p.at]?.[p.n || 0]; if (a) return { x: a.x, y: a.y, z: a.z, yaw: a.yaw } }
    const s = spotOn({ x: q.at[0], y: q.cellY + (p.y || 0), z: q.at[2], yaw }, p.p?.[0] || 0, p.p?.[1] ?? 1.6)
    return { ...s, yaw: yaw + (p.turn || 0) }
  }
  if (p.kerb) { const k = kit.kerbBy(p.kerb[0], p.kerb[1], 160); return k ? { ...k } : resolve(game, kit, p.kerb) }
  if (p.berth !== undefined) { const b = R.berths[p.berth]; return { x: b.x, y: 0, z: b.z, yaw: b.yaw, water: true } }
  if (p.pad !== undefined) { const b = R.helipads[p.pad]; return { x: b.x, y: b.y, z: b.z, yaw: p.yaw || 0, fixed: true } }
  return { x: p.x, y: p.y ?? kit.floor(p.x, p.z, game.nav.heightAt(p.x, p.z) ?? 4), z: p.z, yaw: p.yaw || 0, water: p.water, fixed: p.fixed || p.y > 20 }
}

// a free place for one person between r0 and r1 metres from a point, on its level and not next to a player
export function around(game, c, r0, r1, away = 0) {
  for (let k = 0; k < 16; k++) {
    const q = game.nav.findNear(c.x, c.z, r0, r1, MASK.walk, Math.random, 40)
    if (!q || q.y < 0.2 || Math.abs(q.y - c.y) > 4) continue
    if (away && game.playerList().some((p) => Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < away)) continue
    return q
  }
  return null
}
