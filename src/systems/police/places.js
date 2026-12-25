// Police stations and hospitals: the buildings that carry those signs in the city model.
import { MASK } from '../../world/Nav.js'
import { addStrings, t } from '../../ui/i18n.js'

addStrings('en', { 'police.station': 'Police station', 'police.hospital': 'Hospital' })
addStrings('nl', { 'police.station': 'Politiebureau', 'police.hospital': 'Ziekenhuis' })

const STATIONS = [
  { id: 'washington', name: 'Washington Beach', x: 799, z: 245 },
  { id: 'vicepoint', name: 'Vice Point', x: 914, z: -747 },
  { id: 'downtown', name: 'Downtown', x: -287, z: -1019 },
  { id: 'havana', name: 'Little Havana', x: -456, z: 456 },
]
const HOSPITALS = [
  { id: 'oceanbeach', name: 'Ocean Beach', x: 263, z: 748 },
  { id: 'santamaria', name: 'Vice Point', x: 883, z: -940 },
  { id: 'schuman', name: 'Downtown', x: -409, z: -1365 },
  { id: 'westhaven', name: 'Little Havana', x: -476, z: 238 },
]

// a spot on open ground close to the door, facing the street
function settle(game, p) {
  const nav = game.nav, near = game.roads?.nearestLane(p.x, p.z, null, null, 120), road = near && game.roads.pointAt(near.lane, near.s)
  // within reach of the street, not in a fenced yard
  const open = (x, z) => { const w = road && nav.path(road.x, road.z, x, z, 1500); return !road || (!!w && w.length * 6 < Math.hypot(road.x - x, road.z - z) * 2.2 + 25) }
  let best = null, tries = 0
  for (let r = 0; r <= 65 && !best && tries < 30; r += r < 12 ? 1 : 2.5) for (let a = 0; a < 16; a++) {
    const x = p.x + Math.sin(a * Math.PI / 8) * r, z = p.z + Math.cos(a * Math.PI / 8) * r
    if (nav.isOpen(x, z, MASK.pave) && Math.abs((nav.heightAt(x, z) ?? 99) - (road?.y ?? 4)) < 3 && ++tries && open(x, z)) { best = { x, z }; break }
    if (!r) break
  }
  const o = best || p
  p.at = { x: o.x, y: nav.heightAt(o.x, o.z) ?? 10, z: o.z, yaw: 0 }
  const l = game.roads?.nearestLane(o.x, o.z, null, null, 90)
  if (l) {
    const q = game.roads.pointAt(l.lane, l.s)
    p.at.yaw = Math.atan2(q.x - o.x, q.z - o.z)
    p.road = { x: q.x, y: q.y, z: q.z, yaw: q.yaw }
  }
  return p
}

export class Places {
  constructor(game) {
    this.game = game
    const P = (game.places ??= {})
    P.stations = STATIONS.map(s => ({ ...s, kind: 'policeStation' }))
    P.hospitals = HOSPITALS.map(s => ({ ...s, kind: 'hospital' }))
    this.all = [...P.stations, ...P.hospitals]
    this.blips = (list) => { for (const p of this.all) list.push({ x: p.x, z: p.z, kind: p.kind, label: t(p.kind === 'hospital' ? 'police.hospital' : 'police.station') }) }
  }
  ready() {
    if (this.done || !this.game.roads) return
    this.done = true
    for (const p of this.all) settle(this.game, p)
  }
  nearest(list, x, z) {
    this.ready()
    let best = null, bd = 1e9
    for (const p of this.game.places[list]) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p } }
    return best
  }
}
