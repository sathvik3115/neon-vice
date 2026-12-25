// Who holds which part of the city. Plain data and arithmetic: no scene, no game.
//            id             x0     z0     x1     z1    first owner
const AREAS = [
  ['ocean-drive', 590, 690, 1100, 1120, 'sharks'], ['ocean-west', 120, 690, 590, 1120, 'sharks'], ['south-point', 120, 1120, 1100, 1520, 'dockers'],
  ['washington-s', 370, 290, 1100, 690, 'sharks'], ['washington-n', 370, -110, 1100, 290, 'diamonds'],
  ['vice-s', 540, -580, 1060, -110, 'diamonds'], ['vice-m', 540, -1050, 1060, -580, 'diamonds'], ['vice-n', 540, -1590, 1060, -1050, 'vipers'], ['prawn', 270, -1490, 540, -1060, 'diamonds'],
  ['havana-n', -860, 60, -400, 460, 'vipers'], ['havana-s', -860, 460, -400, 860, 'vipers'], ['haiti-n', -960, -660, -310, -300, 'saints'], ['haiti-s', -960, -300, -310, 60, 'vipers'],
  ['port-w', -880, 860, -520, 1380, 'dockers'], ['port-e', -520, 860, -150, 1380, 'dockers'],
  ['down-nw', -700, -1870, -260, -1260, 'saints'], ['down-ne', -260, -1870, 190, -1260, 'saints'], ['down-sw', -700, -1260, -260, -660, 'saints'], ['down-se', -260, -1260, 190, -660, 'sharks'],
]
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const REACH = 380   // across the bay counts as next door

export class Turf {
  constructor() {
    this.list = AREAS.map(([id, x0, z0, x1, z1, owner], i) => ({ i, id, x0, z0, x1, z1, first: owner, owner, s: 1, press: {}, next: [] }))
    this.byId = new Map(this.list.map(t => [t.id, t]))
    for (const a of this.list) for (const b of this.list) if (a !== b && Math.max(b.x0 - a.x1, a.x0 - b.x1, 0) + Math.max(b.z0 - a.z1, a.z0 - b.z1, 0) < REACH) a.next.push(b)
    this.version = 0
  }
  reset() { for (const t of this.list) { t.owner = t.first; t.s = 1; t.press = {} } this.version++ }
  at(x, z) { for (const t of this.list) if (x >= t.x0 && x < t.x1 && z >= t.z0 && z < t.z1) return t; return null }
  // metres to the edge of the area, seen from inside
  edge(t, x, z) { return Math.min(x - t.x0, t.x1 - x, z - t.z0, t.z1 - z) }
  count(f) { let n = 0; for (const t of this.list) if (t.owner === f) n++; return n }
  rivals(t) { return [...new Set(t.next.map(n => n.owner))].filter(f => f !== t.owner) }

  // f weakens the owner; returns the old owner when the area falls
  push(t, f, amount) {
    if (f === t.owner) { t.s = clamp(t.s + amount, 0, 1); return null }
    t.press[f] = (t.press[f] || 0) + amount
    t.s = clamp(t.s - amount, 0, 1)
    if (t.s > 0) return null
    let best = f, most = 0
    for (const k in t.press) if (t.press[k] > most) { most = t.press[k]; best = k }
    const old = t.owner
    this.set(t, best, 0.45)
    return old
  }
  set(t, owner, s) { if (t.owner !== owner) this.version++; t.owner = owner; t.s = s; t.press = {} }

  // [[owner, strength], ...] in the fixed order of the areas
  pack() { return this.list.map(t => [t.owner, +t.s.toFixed(2)]) }
  unpack(d, valid) { if (!Array.isArray(d)) return; d.forEach((v, i) => { const t = this.list[i]; if (t && Array.isArray(v) && valid.includes(v[0]) && Number.isFinite(v[1])) this.set(t, v[0], clamp(v[1], 0.05, 1)) }) }
}
