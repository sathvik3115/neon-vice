// The races. Car tracks are waypoints on the road graph and follow its lanes, so racers and traffic go the same way;
// boat tracks are lines over open water; the helicopter run is a string of rings.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export const TRACKS = [
  { id: 'neon', kind: 'car', loop: true, laps: 2, prize: 900, cars: ['pico', 'regent', 'mimo', 'lumiere', 'mirto', 'bolita', 'amsel', 'stallion'], top: 31, way: [[652, 1000], [705, 740], [500, 760], [490, 950], [430, 1240], [560, 1335]] },
  { id: 'causeway', kind: 'car', loop: true, laps: 1, prize: 2200, cars: ['stallion', 'riptide', 'kestrel', 'cascabel', 'gavilan', 'raijin', 'cometa', 'vortex'], top: 38, way: [[-400, 560], [-425, 330], [-100, 255], [500, 215], [590, 400], [420, 640], [100, 700], [-300, 690]] },
  { id: 'havana', kind: 'car', loop: true, laps: 2, prize: 1200, cars: ['regent', 'stallion', 'riptide', 'bahia', 'linden', 'falke', 'amsel', 'silencio'], top: 32, way: [[-600, 50], [-790, 150], [-740, 445], [-430, 412], [-437, 150]] },
  { id: 'downtown', kind: 'car', loop: true, laps: 2, prize: 1500, cars: ['stallion', 'riptide', 'belmonte', 'bavaro', 'baron', 'kurfurst', 'montara', 'alameda'], top: 35, way: [[-200, -978], [-100, -970], [20, -1220], [100, -1560], [-200, -1570], [-350, -1550], [-455, -1300], [-455, -1050]] },
  { id: 'points', kind: 'car', loop: true, laps: 2, prize: 1500, cars: ['riptide', 'kestrel', 'belmonte', 'berkshire', 'velada', 'serenata', 'gaviota', 'mosquito'], top: 36, way: [[955, -1080], [920, -1400], [780, -1520], [640, -1470], [730, -1230], [700, -1040], [610, -900], [850, -897]] },
  { id: 'docks', kind: 'car', loop: true, laps: 2, prize: 1300, cars: ['palmetto', 'stallion', 'riptide', 'cordillera', 'cascabel', 'gavilan'], top: 33, way: [[-405, 850], [-354, 1090], [-300, 1240], [-480, 1215], [-560, 1100], [-490, 900]] },
  { id: 'coast', kind: 'car', loop: false, prize: 1800, cars: ['kestrel', 'belmonte', 'navaja', 'tramonto', 'torero', 'octavo', 'maranta', 'tempesta', 'condor'], top: 40, way: [[480, 1335], [650, 1000], [860, 400], [900, 100], [920, -400], [960, -1000], [940, -1450]] },
  { id: 'cross', kind: 'car', loop: false, prize: 2600, cars: ['navaja', 'phantasma', 'picador', 'furia', 'norrsken', 'venado', 'banderilla', 'estocada', 'bolshoi', 'orbita'], top: 42, way: [[780, -1525], [920, -1380], [830, -1180], [200, -1325], [-300, -1424], [-455, -1300], [-455, -1050], [-298, -700], [-437, 100], [-412, 600], [-490, 900], [-560, 1181]] },
  { id: 'trophy', kind: 'car', loop: true, laps: 2, prize: 4200, cars: ['pampero', 'saeta', 'grillo', 'solista', 'saphir', 'pampero', 'saeta', 'asteria'], top: 46, way: [[500, 215], [590, 400], [420, 640], [100, 700], [-300, 690], [-400, 560], [-425, 330], [-100, 255]] },
  { id: 'bay', kind: 'boat', loop: true, laps: 1, prize: 1600, cars: ['squall'], top: 28, sign: [600, -935], way: [[470, -950], [300, -930], [100, -890], [70, -700], [130, -560], [220, -470], [60, -430], [-100, -580], [-10, -800], [60, -1000], [220, -1060], [400, -1020], [530, -1010]] },
  { id: 'reef', kind: 'boat', loop: false, prize: 2000, cars: ['squall'], top: 29, sign: [205, 1150], way: [[108, 1282], [200, 1460], [380, 1560], [620, 1600], [850, 1580], [1030, 1590], [1090, 1450], [1110, 1290], [1190, 1050], [1340, 820], [1390, 400]] },
  { id: 'sky', kind: 'heli', loop: false, prize: 1500, cars: ['dragonfly'], pad: [-60, 4.66, 201, 3.6], sign: [-60, 222], way: [[-140, 60, 30], [-190, -90, 34], [0, -300, 46], [230, -460, 42], [430, -600, 52], [660, -690, 34], [840, -770, 44], [905, -930, 48], [800, -1060, 46], [620, -1130, 28], [430, -1230, 34], [250, -1290, 45], [110, -1322, 34], [-60, -1328, 30], [-230, -1415, 40], [-300, -1330, 54], [-330, -1190, 68], [-399, -1249, 94]] },
]
export const byId = (id) => TRACKS.find(t => t.id === id)

const GAP = { car: 150, boat: 190 }

// s and bend for every point of a line; a closed line gets its bends across the seam too
function measure(p, loop) {
  const n = p.length
  p[0].s = 0
  for (let i = 1; i < n; i++) p[i].s = p[i - 1].s + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)
  for (let i = 0; i < n; i++) {
    const a = p[i - 1] || (loop ? p[n - 2] : null), b = p[i + 1] || (loop ? p[1] : null)
    p[i].c = a && b ? Math.abs(wrap(Math.atan2(b.x - p[i].x, b.z - p[i].z) - Math.atan2(p[i].x - a.x, p[i].z - a.z))) / Math.max(2, (Math.hypot(b.x - p[i].x, b.z - p[i].z) + Math.hypot(p[i].x - a.x, p[i].z - a.z)) / 2) : 0
  }
  return p[n - 1].s
}

function roadLine(roads, T) {
  const w = T.way.slice(), pts = []
  const a = roads.nearestLane(w[0][0], w[0][1], Math.atan2(w[1][0] - w[0][0], w[1][1] - w[0][1]), null, 60, true)
  if (!a) return null
  const p0 = roads.pointAt(a.lane, a.s, {})
  let from = { x: p0.x, z: p0.z, yaw: p0.yaw }
  if (T.loop) w.push([p0.x, p0.z, p0.yaw])
  for (let i = 1; i < w.length; i++) {
    // the lane that points along the track, not the one across the road
    const u = w[i - 1], v = w[i + 1] || w[i], to = { x: w[i][0], z: w[i][1], yaw: w[i][2] ?? Math.atan2(v[0] - u[0], v[1] - u[1]) }
    const r = roads.route(from, to)
    if (!r) return null
    const q = roads.routePoints(r, 4)
    for (let k = pts.length ? 1 : 0; k < q.length; k++) { const e = pts[pts.length - 1]; if (!e || Math.hypot(q[k].x - e.x, q[k].z - e.z) > 0.8) pts.push(q[k]) }
    const e = roads.pointAt(roads.lanes[r.lanes[r.lanes.length - 1]], r.end, {})
    from = { x: e.x, z: e.z, yaw: e.yaw }
  }
  return pts
}

// a soft curve through the waypoints
function seaLine(T) {
  const w = T.way, n = w.length, pts = [], P = (i) => (T.loop ? w[(i + n) % n] : w[Math.max(0, Math.min(n - 1, i))])
  for (let i = 0; i < (T.loop ? n : n - 1); i++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], m = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 8))
    for (let k = 0; k < m; k++) {
      const t = k / m, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)
      pts.push({ x: f(0), y: 0, z: f(1) })
    }
  }
  const e = T.loop ? { ...pts[0] } : { x: w[n - 1][0], y: 0, z: w[n - 1][1] }
  pts.push(e)
  return pts
}

// Works a track out once: { pts, length (one lap), start (s of the line), gates: [{ x, y, z, yaw, s }], total }
export function build(game, T) {
  if (T.line !== undefined) return T.line
  const roads = game.roads
  if (T.kind === 'heli') {
    const w = T.way, gates = w.map(([x, z, y], i) => { const a = w[i - 1] || [T.pad[0], T.pad[2], y], b = w[i + 1] || [x + x - a[0], z + z - a[1]]; return { x, y, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) } })
    let total = Math.hypot(w[0][0] - T.pad[0], w[0][1] - T.pad[2])
    for (let i = 1; i < w.length; i++) total += Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1])
    return (T.line = { pts: w.map(([x, z, y]) => ({ x, y, z })), length: total, start: 0, gates, total, laps: 1 })
  }
  const pts = T.kind === 'boat' ? seaLine(T) : roadLine(roads, T)
  if (!pts || pts.length < 4) return (T.line = null)
  const length = measure(pts, T.loop), start = T.loop ? 0 : 60, run = T.loop ? length : length - start - (T.kind === 'boat' ? 60 : 130)
  const n = Math.max(3, Math.round(run / GAP[T.kind])), gates = []
  for (let i = 1; i <= n; i++) gates.push(at(pts, (start + run * i / n) % (T.loop ? length : 1e9) || 0, {}))
  if (T.loop) gates[n - 1] = at(pts, 0, {})
  return (T.line = { pts, length, start, gates, total: T.loop ? length * T.laps : run, laps: T.loop ? T.laps : 1 })
}

export function at(p, s, out = {}) {
  let lo = 1, hi = p.length - 1
  while (lo < hi) { const m = (lo + hi) >> 1; if (p[m].s < s) lo = m + 1; else hi = m }
  const a = p[lo - 1], b = p[lo], d = b.s - a.s || 1, t = Math.max(0, Math.min(1, (s - a.s) / d))
  out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; out.s = s
  out.yaw = Math.atan2(b.x - a.x, b.z - a.z)
  return out
}

// What the racers drive: a stretch before the line, every lap, a stretch behind the finish. zero: s of the start line.
export function runway(T) {
  const L = T.line
  if (!T.loop) return { pts: L.pts, zero: L.start, end: L.length }
  const pts = [], add = (from, to, s0) => { for (const p of L.pts) if (p.s >= from && p.s < to) pts.push({ x: p.x, y: p.y, z: p.z, c: p.c, s: p.s + s0 }) }
  add(L.length - 80, L.length, 80 - L.length)
  for (let i = 0; i < L.laps; i++) add(0, L.length, 80 + i * L.length)
  add(0, 160, 80 + L.laps * L.length)
  return { pts, zero: 80, end: pts[pts.length - 1].s }
}

// pole position first, two abreast where the road allows it
export function grid(T, n) {
  const L = T.line, out = [], boat = T.kind === 'boat'
  if (T.pad) return Array.from({ length: n }, (_, i) => ({ x: T.pad[0] + i * 16, y: T.pad[1], z: T.pad[2], yaw: T.pad[3], s: 0 }))
  for (let i = 0; i < n; i++) {
    const back = boat ? 6 + Math.floor(i / 3) * 16 : 7 + i * 7.5
    let s = L.start - back
    if (s < 0) s += T.loop ? L.length : 0
    const p = at(L.pts, Math.max(0, s), {}), o = boat ? ((i % 3) - 1) * 9 : i % 2 ? 1.25 : -1.25
    p.x += Math.cos(p.yaw) * o; p.z -= Math.sin(p.yaw) * o
    out.push(p)
  }
  return out
}
