export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const len = a => Math.hypot(a[0], a[1], a[2])
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)

export const vert = (p, n, uv = [0, 0]) => ({ p, n, uv })
export const centroid = t => [0, 1, 2].map(k => (t.v[0].p[k] + t.v[1].p[k] + t.v[2].p[k]) / 3)
export const areaVec = t => cross(sub(t.v[1].p, t.v[0].p), sub(t.v[2].p, t.v[0].p))
export const smoothNormal = t => norm([0, 1, 2].map(k => t.v[0].n[k] + t.v[1].n[k] + t.v[2].n[k]))

export function bounds(tris) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
  for (const t of tris) for (const v of t.v) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v.p[k]); mx[k] = Math.max(mx[k], v.p[k]) }
  return { mn, mx, c: mn.map((a, k) => (a + mx[k]) / 2), s: mn.map((a, k) => mx[k] - a) }
}

export const posKey = p => p[0].toFixed(4) + ',' + p[1].toFixed(4) + ',' + p[2].toFixed(4)

export function split(tris) {
  const parent = new Map()
  const find = k => { let r = k; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(k) !== r) { const n = parent.get(k); parent.set(k, r); k = n } return r }
  for (const t of tris) {
    const k = t.v.map(v => posKey(v.p))
    for (const q of k) if (!parent.has(q)) parent.set(q, q)
    parent.set(find(k[1]), find(k[0])); parent.set(find(k[2]), find(k[0]))
  }
  const out = new Map()
  for (const t of tris) { const r = find(posKey(t.v[0].p)); if (!out.has(r)) out.set(r, []); out.get(r).push(t) }
  return [...out.values()]
}

export function clip(tri, d) {
  const inside = [], outside = []
  const s = tri.v.map(v => d(v.p))
  if (s.every(x => x >= -1e-5)) return [[tri], []]
  if (s.every(x => x <= 1e-5)) return [[], [tri]]
  const a = [], b = []
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, vi = tri.v[i], vj = tri.v[j]
    if (s[i] >= 0) a.push(vi)
    if (s[i] <= 0) b.push(vi)
    if (s[i] * s[j] < 0) {
      const t = s[i] / (s[i] - s[j]), m = vert(mix(vi.p, vj.p, t), norm(mix(vi.n, vj.n, t)), mix(vi.uv, vj.uv, t))
      a.push(m); b.push(m)
    }
  }
  const fan = (p, o) => { for (let i = 2; i < p.length; i++) o.push({ ...tri, v: [p[0], p[i - 1], p[i]] }) }
  fan(a, inside); fan(b, outside)
  return [inside, outside]
}

export function carve(tris, region) {
  const [a, b] = { side: [2, 1], front: [0, 1], top: [0, 2] }[region.view]
  const poly = region.poly, n = poly.length
  let area = 0
  for (let i = 0; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1] }
  const sg = Math.sign(area)
  const planes = poly.map((p, i) => { const q = poly[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return x => sg * (dx * (x[b] - p[1]) - dy * (x[a] - p[0])) / l })
  if (region.z) planes.push(x => x[2] - region.z[0], x => region.z[1] - x[2])
  const out = [], hit = []
  for (const t of tris) {
    if (region.from && !region.from.includes(t.group)) { out.push(t); continue }
    if (region.test && !region.test(smoothNormal(t), centroid(t))) { out.push(t); continue }
    let cur = [t], rest = []
    for (const d of planes) { const nx = []; for (const c of cur) { const [i, o] = clip(c, d); nx.push(...i); rest.push(...o) } cur = nx; if (!cur.length) break }
    if (!cur.length) { out.push(t); continue }
    out.push(...rest); for (const c of cur) hit.push({ ...c, ...region.set })
  }
  return out.concat(hit)
}

export function box(c, s, extra) {
  const out = []
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = sg
    const q = (i, j) => { const p = [...c]; p[ax] += sg * s[ax] / 2; p[u] += i * s[u] / 2; p[w] += j * s[w] / 2; return vert(p, n) }
    const [A, B, C, D] = sg > 0 ? [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)] : [q(-1, -1), q(-1, 1), q(1, 1), q(1, -1)]
    out.push({ v: [A, B, C], ...extra }, { v: [A, C, D], ...extra })
  }
  return out
}
