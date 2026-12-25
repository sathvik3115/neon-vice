// The main beach street, Ocean Drive, as a line down its middle from north to south, and closing streets to traffic.
const LINE = [[702.8, 760], [700.6, 783.9], [699.1, 807.8], [696.6, 831.7], [693.3, 855.5], [689.1, 879.1], [684.5, 902.6], [679.8, 926.2], [675.1, 949.7], [670.8, 973.3], [667, 997], [663.4, 1020.7], [658.8, 1044.3], [654, 1066]]

// a point `d` metres east of the middle at height z on the map; the kerbs lie at 9 metres, the lawn starts at 15
export function od(z, d = 0) {
  let i = 0
  while (i < LINE.length - 2 && LINE[i + 1][1] < z) i++
  const [x0, z0] = LINE[i], [x1, z1] = LINE[i + 1], l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, k = (z - z0) / uz
  return { x: x0 + ux * k + uz * d, z: z - ux * d, yaw: Math.atan2(ux, uz) }
}

// lanes shut by somebody: traffic looks at lane.dead when it picks a way or a place to appear
const shut = new WeakMap()
// a closed street takes the turns that only lead into it along
export function withTurns(g, ids) {
  const set = new Set(ids), L = g.roads.lanes
  for (const l of L) if (l.turn && !set.has(l.id) && l.next.length && l.next.every((n) => set.has(n))) set.add(l.id)
  return [...set].map((i) => L[i])
}
export function closeLanes(g, lanes, why) {
  for (const l of lanes) { let s = shut.get(l); if (!s) shut.set(l, s = { was: l.dead, by: new Set() }); s.by.add(why); l.dead = true }
  g.events.emit('roadClosed', { why, lanes: lanes.map((l) => l.id), on: true })
}
export function openLanes(g, lanes, why) {
  for (const l of lanes) { const s = shut.get(l); if (!s) continue; s.by.delete(why); if (!s.by.size) { l.dead = s.was; shut.delete(l) } }
  g.events.emit('roadClosed', { why, lanes: lanes.map((l) => l.id), on: false })
}
// traffic that is still on them leaves when nobody is looking
export function sweep(g, lanes) {
  const T = g.traffic, set = new Set(lanes)
  if (!T?.agents) return
  for (const a of [...T.agents]) if (set.has(a.lane) && !T.seen?.(a.v.pos.x, a.v.pos.y + 1, a.v.pos.z)) T.remove(a)
}
