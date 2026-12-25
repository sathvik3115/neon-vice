// Lanes that are shut for a while. Road works register here; cars ask what is ahead of them.
// add({ id, lane, s0, s1, mode }): mode 'merge' = the lane to the left takes over, 'shuttle' = both directions share the
// other lane in turn. A shuttle's `phase` says who may go: 0 the shut lane, 1 the open one, -1 nobody.
const _o = {}, _p = {}
const MARGIN = 9

export class Closures {
  constructor(traffic) { this.t = traffic; this.map = new Map(); this.list = new Map() }
  get size() { return this.list.size }
  clear() { this.map.clear(); this.list.clear() }

  // the lane that carries the traffic past a closure: { lane, s0, s1, sep, mode } or null when there is none
  static other(roads, lane, s0, s1) {
    const l = roads.lanes[lane], mid = roads.pointAt(l, (s0 + s1) / 2, _p), mx = mid.x, mz = mid.z
    if (l.left >= 0) { const o = roads.lanes[l.left]; if (o.dead) return null; const q = roads.project(o, mx, mz, _o), sep = Math.abs(q.d); return sep > 3 && sep < 6 ? { lane: o, mode: 'merge', sep } : null }
    const back = roads.edges[l.edge].lanes.map(i => roads.lanes[i]).filter(o => o.dir !== l.dir)
    if (back.length !== 1 || roads.edges[l.edge].lanes.length !== 2 || back[0].dead) return null
    const o = back[0], q = roads.project(o, mx, mz, _o), sep = Math.abs(q.d)
    if (sep < 3 || sep > 6.5) return null
    const a = roads.pointAt(l, s1, _p), b0 = roads.project(o, a.x, a.z, _o).s, b = roads.pointAt(l, s0, _p), b1 = roads.project(o, b.x, b.z, _o).s
    return b1 > b0 ? { lane: o, mode: 'shuttle', sep, s0: b0, s1: b1 } : null
  }

  add(c) {
    const R = this.t.roads, o = Closures.other(R, c.lane, c.s0, c.s1)
    if (!o) return null
    const W = { ...c, mode: o.mode, phase: o.mode === 'shuttle' ? 1 : 0, sep: o.sep, open: o.lane.id }
    this.list.set(c.id, W)
    const put = (lane, e) => { let l = this.map.get(lane); if (!l) this.map.set(lane, l = []); l.push({ W, id: c.id, ...e }) }
    if (o.mode === 'merge') {
      const a = R.pointAt(R.lanes[c.lane], c.s0, _p), s0 = R.project(o.lane, a.x, a.z, _o).s
      put(c.lane, { kind: 'merge', s0: c.s0, s1: c.s1 }); put(o.lane.id, { kind: 'slow', s0: s0 - 6, s1: s0 + c.s1 - c.s0 })
    } else {
      put(c.lane, { kind: 'shut', s0: c.s0, s1: c.s1, dir: 0, sep: o.sep, hold: c.s0 - 5 })
      put(o.lane.id, { kind: 'open', s0: o.s0, s1: o.s1, dir: 1, hold: o.s0 - MARGIN })
    }
    return W
  }

  remove(id) { this.list.delete(id); for (const [k, l] of this.map) { const q = l.filter(e => e.id !== id); if (q.length) this.map.set(k, q); else this.map.delete(k) } }

  // may a car be put on, or move over to, this stretch?
  shut(lane, a, b) { const l = this.map.get(lane); if (l) for (const e of l) if (e.kind !== 'slow' && b > (e.hold ?? e.s0) - 3 && a < e.s1 + 4) return true; return false }

  // is this point inside the fenced-off strip (cars at the kerb beside it included)?
  covers(x, z, pad = 0) {
    for (const W of this.list.values()) { const l = this.t.roads.lanes[W.lane], q = this.t.roads.project(l, x, z, _o); if (q.s > W.s0 - 4 - pad && q.s < W.s1 + 4 + pad && q.d > -2 && q.d < 6) return W }
    return null
  }
}
