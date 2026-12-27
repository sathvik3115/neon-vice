// The one who sits in a machine of a site or a road work while people are at work there. Host only; what the arms do is
// decided in src/game/vehicles/machine.js by everybody.
import { CREW, hire, letGo } from './crew.js'

let n = 0
export function operate(game, v, on, dist) {
  if (!v || !game.vehicles.byId.has(v.id)) return
  const a = v._op
  if (a) {
    if (!a.alive || a.vehicle !== v) { v._op = null; v._opGone = game.time; if (a.alive) letGo(game, a); return }   // thrown out, or worse
    if (on && dist < 210) return
    v.removeOccupant(a); v._op = null; v.rotor = 0
    if (dist > 120) game.npcs.remove(a); else letGo(game, a)
    return
  }
  if (!on || dist > 150 || v.driver || v.wrecked || v.locked || game.time - (v._opGone ?? -1e9) < 400 || !game.room('sites', 4)) return
  const m = v._op = hire(game, CREW, n++, v.pos.x, v.pos.y + 0.3, v.pos.z, v.yaw)
  v.enter(m, 0)
}

// the same place always has the same machines, but not every place the same; sites are small, a shut lane is long
const OTHERS = { burrow: ['mole', 'terrier'], ramhorn: ['terrier', 'mole'], flatfoot: ['flatfoot', 'barrel'], lane: ['burrow', 'backhoe', 'mole'] }
export const machineFor = (id, key) => { const l = OTHERS[id]; if (!l) return id; let h = 7; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return l[h % l.length] }
