// What the game adds to a model definition so that every kind of vehicle can be driven, hit and boarded the same way.
import { getCarDef } from '../../vehicles/CarModels.js'

const cache = new Map()
const HEAVY = { truck: 1, bus: 1 }
export const BEACONS = new Set(['police', 'ambulance', 'firetruck', 'swat', 'airone'])

export function defOf(id) {
  const raw = getCarDef(id)
  if (!raw) return null
  const known = cache.get(id)
  if (known?.raw === raw) return known.def
  const d = { ...raw, kind: raw.kind || 'car' }
  const w = d.wheels || {}
  d.heavy = !!HEAVY[d.kind] || d.mass > 3000 && d.kind === 'car'
  d.bodyWidth ??= d.width
  // an aeroplane is as wide as its body for whoever walks, boards, shoots or drives past it; `span` is from wingtip to wingtip
  if (d.kind === 'plane') { d.span = d.width; d.width = d.bodyWidth }
  d.wheelRadius ||= 0.4
  // four points the vehicle stands on, front left, front right, rear left, rear right
  if (w.fl) d.feet = [w.fl, w.fr, w.rl, w.rr]
  else if (w.f) { d.wheelBase = w.f[2] - w.r[2]; d.track = 0.3; d.feet = [[0.15, 0, w.f[2]], [-0.15, 0, w.f[2]], [0.15, 0, w.r[2]], [-0.15, 0, w.r[2]]] } else {
    const z = d.kind === 'heli' ? 1.15 : d.length * 0.36, x = d.kind === 'heli' ? 0.95 : d.bodyWidth * 0.3
    d.wheelBase = z * 2; d.track = x * 2
    d.feet = [[x, 0, z], [-x, 0, z], [x, 0, -z], [-x, 0, -z]]
  }
  d.radius = d.kind === 'car' && !d.service ? Math.max(0.7, d.width * 0.46) : d.kind === 'bike' ? 0.42 : d.kind === 'heli' ? 1.25 : d.bodyWidth * 0.5 + 0.05
  // spheres along the body: ends and as many between them as the length asks for
  const reach = d.kind === 'heli' ? 2.2 : d.kind === 'plane' ? 2.9 : d.length / 2 - d.radius, n = Math.max(2, Math.ceil(reach * 2 / (d.radius * 1.9)))
  d.balls = d.kind === 'bike' ? [-reach, reach] : Array.from({ length: n + 1 }, (_, i) => -reach + reach * 2 * i / n)
  if (d.kind === 'car' && !d.service) d.balls = [-reach, 0, reach]
  d.stop = d.kind === 'bus' ? 0.8 : d.kind === 'truck' ? 0.85 : 1      // strength of the brakes; the tyres have their own say
  d.tough = d.mass > 6000 ? 0.42 : d.mass > 3000 ? 0.6 : 1
  d.partNames = Object.keys(d.parts || {})
  cache.set(id, { raw, def: d })
  return d
}

// name of the door beside a seat; side 1 left, -1 right
export function doorFor(def, seat, side) {
  const names = def.partNames, s = side > 0 ? 'l' : 'r'
  if (def.kind === 'bus') return seat === 0 || (def.seats[seat]?.[2] ?? 0) > def.length * 0.1 ? 'door_fr' : 'door_rr'
  if (seat >= 2 && names.includes('door_r' + s) && def.service !== 'ambulance' && def.service !== 'swat') return 'door_r' + s
  return names.includes('door_f' + s) ? 'door_f' + s : null
}
