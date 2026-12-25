// Skeleton pixels to a clean road graph: nodes { id, x, y, z, e:Set } and edges { id, a, b, pts:[[x, y, z]...], w }.
import { grid, cell } from './mask.mjs'

export const dist = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2])
export const length = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]); return l }

export function resample(pts, step) {
  const L = length(pts), n = Math.max(1, Math.round(L / step)), out = [pts[0].slice()]
  let i = 1, acc = 0
  for (let k = 1; k < n; k++) {
    const s = (L * k) / n
    while (i < pts.length - 1 && acc + dist(pts[i - 1], pts[i]) < s) { acc += dist(pts[i - 1], pts[i]); i++ }
    const d = dist(pts[i - 1], pts[i]) || 1, t = Math.min(1, (s - acc) / d)
    out.push([0, 1, 2].map(a => pts[i - 1][a] + (pts[i][a] - pts[i - 1][a]) * t))
  }
  out.push(pts[pts.length - 1].slice())
  return out
}

export function smooth(pts, passes) {
  let p = pts
  for (let k = 0; k < passes; k++) p = p.map((v, i) => i === 0 || i === p.length - 1 ? v : [0, 1, 2].map(a => (p[i - 1][a] + 2 * v[a] + p[i + 1][a]) / 4))
  return p
}

export class Graph {
  constructor() { this.nodes = new Map(); this.edges = new Map(); this.seq = 0 }
  node(x, y, z) { const n = { id: ++this.seq, x, y, z, e: new Set() }; this.nodes.set(n.id, n); return n }
  edge(a, b, pts, extra = {}) { const e = { id: ++this.seq, a, b, pts, ...extra }; this.edges.set(e.id, e); a.e.add(e); b.e.add(e); return e }
  drop(e) { this.edges.delete(e.id); e.a.e.delete(e); e.b.e.delete(e); for (const n of [e.a, e.b]) if (!n.e.size) this.nodes.delete(n.id) }
  deg(n) { let d = 0; for (const e of n.e) d += e.a === n && e.b === n ? 2 : 1; return d }

  static trace(pix, y) {
    const g = new Graph(), W = grid.w, on = new Set(pix)
    const N8 = [1, W + 1, W, W - 1, -1, -W - 1, -W, 1 - W]
    const nb = (i) => { const l = []; for (const o of N8) if (on.has(i + o)) { if (o === W + 1 || o === W - 1 || o === -W - 1 || o === 1 - W) { const dx = o === W + 1 || o === 1 - W ? 1 : -1, dz = o > 0 ? W : -W; if (on.has(i + dx) || on.has(i + dz)) continue } l.push(i + o) } return l }
    const P = (i) => [grid.x0 + (i % W) + 0.5, y[i], grid.z0 + Math.floor(i / W) + 0.5]
    const nodeOf = new Map()
    for (const i of pix) {
      if (nodeOf.has(i)) continue
      const n = nb(i).length
      if (n === 2) continue
      const p = P(i), nd = g.node(p[0], p[1], p[2])
      nodeOf.set(i, nd)
    }
    const used = new Set()
    const key = (a, b) => a + ':' + b
    for (const [i, nd] of nodeOf) for (const j0 of nb(i)) {
      if (used.has(key(i, j0))) continue
      const path = [i, j0]
      let prev = i, cur = j0
      while (!nodeOf.has(cur)) { const nx = nb(cur).filter(k => k !== prev); if (!nx.length) break; prev = cur; cur = nx[0]; path.push(cur) }
      used.add(key(i, j0)); used.add(key(cur, prev))
      if (nodeOf.has(cur)) g.edge(nd, nodeOf.get(cur), path.map(P))
    }
    for (const n of [...g.nodes.values()]) if (!n.e.size) g.nodes.delete(n.id)
    return g
  }

  // points of e running away from node n
  from(e, n) { return e.a === n ? e.pts : [...e.pts].reverse() }

  contract(e) {
    const { a, b } = e
    this.drop(e)
    if (a === b) return
    if (!this.nodes.has(a.id)) this.nodes.set(a.id, a)
    a.x = (a.x + b.x) / 2; a.y = (a.y + b.y) / 2; a.z = (a.z + b.z) / 2
    for (const o of [...b.e]) { if (o.a === b) o.a = a; if (o.b === b) o.b = a; a.e.add(o) }
    b.e.clear(); this.nodes.delete(b.id)
    for (const o of a.e) { const p = [a.x, a.y, a.z]; if (o.a === a) o.pts[0] = p.slice(); if (o.b === a) o.pts[o.pts.length - 1] = p.slice() }
    if (!a.e.size) this.nodes.delete(a.id)
  }

  // fuse nodes that only join two edges
  fuse() {
    for (const n of [...this.nodes.values()]) {
      if (n.e.size !== 2 || this.deg(n) !== 2) continue
      const [p, q] = [...n.e]
      const A = this.from(p, n), B = this.from(q, n)
      const na = p.a === n ? p.b : p.a, nb = q.a === n ? q.b : q.a
      const pts = [...[...A].reverse(), ...B.slice(1)].map(v => v.slice())
      this.drop(p); this.drop(q)
      this.nodes.delete(n.id)
      if (!this.nodes.has(na.id)) this.nodes.set(na.id, na)
      if (!this.nodes.has(nb.id)) this.nodes.set(nb.id, nb)
      this.edge(na, nb, pts)
    }
  }

  prune(min) {
    for (let again = true; again;) {
      again = false
      for (const e of [...this.edges.values()]) {
        const la = this.deg(e.a) === 1, lb = this.deg(e.b) === 1
        if (!la && !lb) continue
        if (length(e.pts) < min(e)) { this.drop(e); again = true }
      }
      this.fuse()
    }
  }
}
export { cell, grid }

const dirAt = (pts) => { let i = 1; while (i < pts.length - 1 && dist(pts[0], pts[i]) < 12) i++; const d = dist(pts[0], pts[i]) || 1; return [(pts[0][0] - pts[i][0]) / d, (pts[0][2] - pts[i][2]) / d] }

// Join road ends across small gaps in the paint (texture seams, streets passing under a deck, kerb strips).
export function joinGaps(g, log, paint = () => {}) {
  const leaves = () => [...g.nodes.values()].filter(n => g.deg(n) === 1)
  const line = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 2)); return Array.from({ length: n + 1 }, (_, i) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * i / n)) }
  // a wide road that just stops leaves a hook towards one of its corners: cut it off
  for (const n of leaves()) {
    const e = [...n.e][0], L = length(e.pts), cut = Math.min(L * 0.3, e.w * 0.6)
    let p = e.a === n ? e.pts : [...e.pts].reverse(), s = 0
    while (p.length > 2 && s < cut) { s += dist(p[0], p[1]); p = p.slice(1) }
    e.pts = e.a === n ? p : [...p].reverse()
    n.x = p[0][0]; n.y = p[0][1]; n.z = p[0][2]
  }
  // end to end
  const L = leaves(), pairs = []
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], d = Math.hypot(a.x - b.x, a.z - b.z)
    if (d > 80 || d < 0.5 || Math.abs(a.y - b.y) > 2.5) continue
    const ea = [...a.e][0], eb = [...b.e][0]
    const da = dirAt(g.from(ea, a)), db = dirAt(g.from(eb, b)), u = [(b.x - a.x) / d, (b.z - a.z) / d]
    const ca = da[0] * u[0] + da[1] * u[1], cb = -(db[0] * u[0] + db[1] * u[1])
    const near = d < 27
    if (ca < (near ? 0.45 : 0.85) || cb < (near ? 0.45 : 0.85)) continue
    pairs.push([d, a, b, d * (1 + 8 * (2 - ca - cb))])
  }
  pairs.sort((p, q) => p[3] - q[3])
  for (const [d, a, b] of pairs) {
    if (g.deg(a) !== 1 || g.deg(b) !== 1) continue
    log('join ends', d.toFixed(0) + 'm', Math.round(a.x), Math.round(a.z), '->', Math.round(b.x), Math.round(b.z))
    const jw = Math.min([...a.e][0].w, [...b.e][0].w)
    g.edge(a, b, line([a.x, a.y, a.z], [b.x, b.y, b.z]))
    paint([a.x, a.y, a.z], [b.x, b.y, b.z], jw)
  }
  // end to the side of another road
  for (const n of leaves()) {
    const own = [...n.e][0], dn = dirAt(g.from(own, n))
    let best = null
    for (const e of g.edges.values()) {
      if (e === own) continue
      e.pts.forEach((p, i) => {
        const dx = p[0] - n.x, dz = p[2] - n.z, d = Math.hypot(dx, dz)
        if (d > 42 || Math.abs(p[1] - n.y) > 2) return
        const c = (dx * dn[0] + dz * dn[1]) / (d || 1)
        if (c < 0.6) return
        const score = d * (1.8 - c)
        if (!best || score < best.score) best = { score, d, e, i, p }
      })
    }
    if (!best) continue
    log('join side', best.d.toFixed(0) + 'm', Math.round(n.x), Math.round(n.z), '->', Math.round(best.p[0]), Math.round(best.p[2]))
    const { e, i, p } = best
    let node = i === 0 ? e.a : i === e.pts.length - 1 ? e.b : null
    if (!node) {
      const { a, b, pts } = e
      node = g.node(...p)
      g.edge(a, node, pts.slice(0, i + 1)); g.edge(node, b, pts.slice(i))
      g.drop(e)
      if (!g.nodes.has(node.id)) g.nodes.set(node.id, node)
    }
    g.edge(n, node, line([n.x, n.y, n.z], [node.x, node.y, node.z]))
    paint([n.x, n.y, n.z], [node.x, node.y, node.z], own.w)
  }
  g.fuse()
}

// where a yard or lay-by widens the road, the centre line bulges towards it: draw it straight through
export function straighten(e, widthAt) {
  const p = e.pts, ok = p.map((v, i) => i < 5 || i > p.length - 6 || widthAt(v) < e.w * 1.14 + 0.4)
  for (let i = 0; i < p.length; i++) {
    if (ok[i]) continue
    let j = i; while (!ok[j]) j++
    const a = p[i - 1], b = p[j], run = dist(a, b)
    if (run < 60 && run > 1) for (let k = i; k < j; k++) { const t = (k - i + 1) / (j - i + 1); p[k] = [0, 1, 2].map(q => a[q] + (b[q] - a[q]) * t) }
    i = j
  }
}

export function components(g) {
  const seen = new Map(); let k = 0
  for (const n of g.nodes.values()) {
    if (seen.has(n)) continue
    const st = [n]; seen.set(n, k)
    while (st.length) for (const e of st.pop().e) for (const m of [e.a, e.b]) if (!seen.has(m)) { seen.set(m, k); st.push(m) }
    k++
  }
  return seen
}
