// The street map: reads public/world/atlas.json (made by tools/map/atlas.mjs) and draws any part of it at any scale.
// No DOM in here: the tile worker uses it as well as the page.

export const SEA = '#111a4d'
const INK = {
  shallow: '#1a3a78', glow: ['rgba(60,150,230,.10)', 'rgba(70,175,240,.13)', 'rgba(90,205,250,.17)'], coast: '#4fdcf2',
  land: '#302a5a', sand: '#c3a095', grass: '#28605c', fairway: '#35806a', green: '#55b083', dirt: '#544463', pave: '#3d3770', tarmac: '#403c6e', runway: '#625d94', path: '#9b7f8c', pool: '#38cdf0', pier: '#6f6799',
  wall: '#231d49', shade: 'rgba(14,10,40,.42)', low: '#4b4386', mid: '#574e9a', high: '#675db0', edge: 'rgba(160,148,240,.34)',
  casing: '#1a1540', road: [null, '#8982bd', '#c0b8e6', '#f6d5a4'], deck: '#0b0f33', 
}
const ORDER = ['sand', 'grass', 'fairway', 'green', 'dirt', 'pave', 'tarmac', 'path', 'pool']

export function decode(d) {
  const q = 1 / d.q
  const ring = (c, from = 0) => { const n = (c.length - from) >> 1, p = new Float32Array(n * 2); let x = 0, z = 0; for (let i = 0; i < n; i++) { x += c[from + i * 2]; z += c[from + i * 2 + 1]; p[i * 2] = d.x + x * q; p[i * 2 + 1] = d.z + z * q } return p }
  const box = (p) => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); e = Math.max(e, p[i + 1]) } return [a, b, c, e] }
  const A = { minX: d.x, minZ: d.z, maxX: d.x + d.w, maxZ: d.z + d.h, areas: {}, names: d.n, districts: d.d, places: d.p }
  for (const k in d.areas) A.areas[k] = d.areas[k].map((c) => { const p = ring(c); return { p, box: box(p) } })
  // holes follow the building they are in: they are drawn with it, even-odd
  A.buildings = []
  for (const c of d.b) {
    const p = ring(c, 1)
    if (c[0] < 0) { const last = A.buildings[A.buildings.length - 1]; if (last) (last.holes ||= []).push(p); continue }
    A.buildings.push({ up: c[0], p, box: box(p) })
  }
  A.streets = d.e.map(([name, cls, width, bridge, c]) => { const p = ring(c); return { name, cls, width, bridge: !!bridge, p, box: box(p) } })
  A.lines = d.l.map(([name, cls, c]) => ({ name, cls, p: ring(c) }))
  return A
}

const trace = (g, p, closed = true) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); if (closed) g.closePath() }
// a natural outline: through the middles of the sides, with the corners as handles
function soft(g, p) {
  const n = p.length
  if (n < 8) return trace(g, p)
  g.moveTo((p[n - 2] + p[0]) / 2, (p[n - 1] + p[1]) / 2)
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, ax = p[(i - 2 + n) % n], az = p[(i - 1 + n) % n]
    // long straight sides stay straight and keep their corner
    if (Math.hypot(p[i] - ax, p[i + 1] - az) > 34 || Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) > 34) { g.lineTo(p[i], p[i + 1]); g.lineTo((p[i] + p[j]) / 2, (p[i + 1] + p[j + 1]) / 2) } else g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[j]) / 2, (p[i + 1] + p[j + 1]) / 2)
  }
  g.closePath()
}

export const landPath = (A) => { const p = new Path2D(); for (const a of A.areas.land) soft(p, a.p); return p }
const lie = (q, b, m) => q[0] < b[2] + m && q[2] > b[0] - m && q[1] < b[3] + m && q[3] > b[1] - m

// Draws the square from (x, z), `size` metres wide, on a canvas of `px` points. The context must be fresh.
export function paint(g, A, x, z, size, px) {
  const k = px / size, view = [x, z, x + size, z + size], T = 1 / k // T: one point in metres
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.fillStyle = SEA
  g.fillRect(0, 0, px, px)
  g.setTransform(k, 0, 0, k, -x * k, -z * k)
  g.lineJoin = g.lineCap = 'round'
  const fill = (name, colour, round = true) => {
    g.beginPath()
    let any = false
    for (const a of A.areas[name] || []) if (lie(a.box, view, 4)) { round ? soft(g, a.p) : trace(g, a.p); any = true }
    if (any) { g.fillStyle = colour; g.fill('evenodd') }
    return any
  }

  fill('shallow', INK.shallow)
  // depth: bands of light along the coast
  g.beginPath()
  let coast = false
  for (const a of A.areas.land) if (lie(a.box, view, 70)) { soft(g, a.p); coast = true }
  if (coast) [120, 70, 32].forEach((w, i) => { g.strokeStyle = INK.glow[i]; g.lineWidth = w; g.stroke() })
  fill('pier', INK.pier, false)
  if (fill('land', INK.land)) { g.strokeStyle = INK.coast; g.lineWidth = Math.max(1.5 * T, 0.7); g.stroke() }
  for (const n of ORDER) if (A.areas[n]) {
    if (!fill(n, INK[n], n !== 'pool' && n !== 'tarmac' && n !== 'pave')) continue
    if (n === 'sand') { // a wet edge
      g.save(); g.clip('evenodd'); g.strokeStyle = 'rgba(255,226,196,.22)'; g.lineWidth = 10; g.stroke(); g.restore()
    }
  }
  if (fill('runway', INK.runway, false) && k > 0.4) { g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(T, 0.6); g.stroke() }

  const S = A.streets.filter((s) => lie(s.box, view, s.width + 8))
  const wide = (s) => Math.max(s.width * (s.cls === 3 ? 0.86 : 0.8), (s.cls === 3 ? 3.4 : s.cls === 2 ? 2.4 : 1.5) * T)
  const edge = Math.max(1.6, 1.1 * T)
  const lay = (list, w, colour, cap = 'round') => { for (const s of list) { g.beginPath(); trace(g, s.p, false); g.lineCap = cap; g.lineWidth = w(s); g.strokeStyle = colour(s); g.stroke() } g.lineCap = 'round' }
  // streets on the ground, then houses, then the bridges over the water
  const ground = S.filter((s) => !s.bridge).sort((a, b) => a.cls - b.cls)
  const decks = S.filter((s) => s.bridge).sort((a, b) => a.cls - b.cls)
  const casing = (s) => wide(s) + edge * 2, ink = (s) => INK.road[s.cls]
  lay(decks, (s) => casing(s) + edge * 3, () => INK.deck, 'butt')
  lay(ground, casing, () => INK.casing)
  lay(decks, casing, () => INK.casing, 'butt')
  lay(decks, (s) => casing(s) - edge * 0.7, () => '#8f86cc', 'butt')
  for (const c of [1, 2, 3]) lay(S.filter((s) => s.cls === c), wide, ink)
  if (k >= 2) { // the middle of the road
    g.setLineDash([5, 7]); g.strokeStyle = 'rgba(40,30,80,.4)'; g.lineWidth = 0.45
    for (const s of S) if (s.width >= 10) { g.beginPath(); trace(g, s.p, false); g.stroke() }
    g.setLineDash([])
  }

  if (k < 0.2) return
  const near = A.buildings.filter((b) => lie(b.box, view, 14))
  const lift = k >= 0.9 // from here on houses get a side
  if (lift) {
    g.fillStyle = INK.shade
    for (const b of near) { const d = Math.min(9, 1.2 + b.up * 0.11); g.save(); g.translate(d, d); g.beginPath(); trace(g, b.p); for (const q of b.holes || []) trace(g, q); g.fill('evenodd'); g.restore() }
  }
  for (const b of near) {
    g.beginPath(); trace(g, b.p); for (const q of b.holes || []) trace(g, q)
    g.fillStyle = b.up > 34 ? INK.high : b.up > 13 ? INK.mid : INK.low
    g.fill('evenodd')
    if (lift) { g.strokeStyle = INK.edge; g.lineWidth = Math.max(T, 0.35); g.stroke() }
  }
}
