// The way to where the player wants to go: along the roads, with what is left of it, the time it takes and the next turn.
const AGAIN = 2.6, BUSY = 1.25     // seconds between two looks; time on the road is longer than the bare limit says
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

export class Way {
  constructor(state) { this.state = state; this.clear() }
  clear() { this.pts = null; this.path = null; this.goal = null; this.left = 0; this.time = 0; this.turn = null; this.next = 0; this.version = (this.version || 0) + 1 }

  // what we are on the way to: the player's own waypoint first, then what the mission or job asks for
  target(g) {
    if (g.waypoint) return { x: g.waypoint.x, z: g.waypoint.z, own: true }
    const v = g.guide?.view
    if (v?.at && !v.path && v.line !== false) return { x: v.at.x, z: v.at.z }
    const m = g.mission?.target
    return m && Number.isFinite(m.x + m.z) ? { x: m.x, z: m.z } : null
  }

  // ten times a second
  update(g, me, now) {
    const t = this.target(g)
    if (!t) { if (this.goal) this.clear(); return }
    const moved = !this.goal || Math.hypot(t.x - this.goal.x, t.z - this.goal.z) > 6 || t.own !== this.goal.own
    if (moved || now > this.next) this._find(g, me, t, now)
    this._along(me, now)
  }

  _find(g, me, t, now) {
    this.next = now + AGAIN * 1000
    this.goal = t
    const v = g.player?.vehicle, free = v && (v.kind === 'boat' || v.kind === 'heli' || v.kind === 'plane')
    const r = free ? null : plan(g, { x: me.x, z: me.z, yaw: v && Math.abs(v.speed) > 3 ? v.yaw : null }, t)
    const pts = r ? r.pts : [{ x: me.x, z: me.z }, { x: t.x, z: t.z }]
    this.turns = r?.turns || []
    this.pts = pts
    this.at = new Float32Array(pts.length)
    for (let i = 1; i < pts.length; i++) this.at[i] = this.at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)
    this.total = this.at[pts.length - 1]
    this.pace = r ? r.time / Math.max(1, this.total) : 1 / 28
    this.i = 1
    const p = this.path = new Path2D()
    p.moveTo(pts[0].x, pts[0].z)
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i].x, pts[i].z)
    this.version++
  }

  // how far along we are; off the line means looking for a new way soon
  _along(me, now) {
    const P = this.pts, A = this.at
    if (!P) return
    let best = 1e9, s = 0
    for (let i = Math.max(1, this.i - 4); i < Math.min(P.length, this.i + 40); i++) {
      const a = P[i - 1], b = P[i], bx = b.x - a.x, bz = b.z - a.z, t = Math.max(0, Math.min(1, ((me.x - a.x) * bx + (me.z - a.z) * bz) / (bx * bx + bz * bz || 1)))
      const d = Math.hypot(me.x - a.x - bx * t, me.z - a.z - bz * t)
      if (d < best) { best = d; s = A[i - 1] + (A[i] - A[i - 1]) * t; this.near = i }
    }
    this.i = this.near || 1
    if (best > 40) this.next = Math.min(this.next, now + 500)
    this.done = s
    this.left = Math.max(0, this.total - s) + (best > 25 ? best : 0)
    this.time = this.left * this.pace
    this.turn = null
    for (const q of this.turns) if (q.s > s + 4) { this.turn = { dir: q.dir, name: q.name, m: q.s - s }; break }
  }
}

// from one spot to another by road: points, turns, seconds
export function plan(g, from, to) {
  const R = g.roads
  let r = R?.route?.(from, to)
  if (!r) return null
  // on foot, or from a spot on the map, one may as well start on the other side of the road
  if (from.yaw === undefined || from.yaw === null) {
    const q = R.route({ x: from.x, z: from.z, y: from.y, yaw: R.pointAt(R.lanes[r.lanes[0]], r.start, {}).yaw + Math.PI }, to)
    if (q && q.time < r.time) r = q
  }
  const turns = []
  let s = Math.hypot(...((p) => [p.x - from.x, p.z - from.z])(R.pointAt(R.lanes[r.lanes[0]], r.start, {}))) - r.start
  r.lanes.forEach((id, i) => {
    const l = R.lanes[id]
    if (l.turn && l.turn !== 'S') {
      const a = R.pointAt(l, 0, {}).yaw, b = R.pointAt(l, l.length, {}).yaw, n = R.lanes[r.lanes[i + 1]]
      if (l.turn === 'U' || angle(a, b) > 0.6) turns.push({ s: s + l.length * 0.35, dir: l.turn, edge: n?.edge })
    }
    s += l.length
  })
  const names = g.ui.minimap.map.tiles.atlas
  for (const q of turns) q.name = names?.names[names.streets[q.edge]?.name] || ''
  return { pts: [{ x: from.x, z: from.z }, ...R.routePoints(r, 10), { x: to.x, z: to.z }], turns, time: r.time * BUSY, length: r.length }
}
