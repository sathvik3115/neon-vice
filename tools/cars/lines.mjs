// Clean borders between the colours of a body. The picture of the pack is turned into a few classes, small lettering is taken out,
// the class fields are smoothed over the painted area only, and triangles are cut where two classes meet. Every cut lies on the
// line itself, so both sides share it, and export.mjs thins them together.
import * as G from './geo.mjs'

const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
const len2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

// cuts every triangle along the zero line of f, given at its corners; `side` tells the pieces apart
export function cutLine(tris, f, set) {
  const out = []
  for (const t of tris) {
    const s = t.v.map(v => { const x = f(v, t); return Math.abs(x) < 1e-6 ? 1e-6 : x })
    if (s.every(x => x > 0) || s.every(x => x < 0)) { set(t, s[0] > 0); out.push(t); continue }
    const a = [], b = []
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3, p = t.v[i], q = t.v[j]
      ;(s[i] > 0 ? a : b).push(p)
      if (s[i] * s[j] < 0) { const k = s[i] / (s[i] - s[j]), m = G.vert(G.mix(p.p, q.p, k), G.norm(G.mix(p.n, q.n, k)), G.mix(p.uv, q.uv, k)); a.push(m); b.push(m) }
    }
    for (const [l, on] of [[a, true], [b, false]]) for (let i = 2; i < l.length; i++) { const n = { ...t, v: [l[0], l[i - 1], l[i]] }; if (G.len(G.areaVec(n)) > 2e-9) { set(n, on); out.push(n) } }
  }
  return out
}

// halves the edges of triangles the test wants finer; an edge is judged by its own two ends, so neighbours agree about it
export function finer(tris, want, depth) {
  let todo = tris, done = []
  for (let d = 0; d < depth && todo.length; d++) {
    const next = []
    for (const t of todo) {
      const [a, b, c] = t.v, h = (x, y) => G.vert(G.mix(x.p, y.p, 0.5), G.norm(G.mix(x.n, y.n, 0.5)), G.mix(x.uv, y.uv, 0.5)), w = [want(a, b), want(b, c), want(c, a)], n = w.filter(Boolean).length
      if (!n) { done.push(t); continue }
      const put = l => next.push({ ...t, v: l }), k = n === 1 ? w.indexOf(true) : n === 2 ? w.indexOf(false) : 0, [p, q, r] = [0, 1, 2].map(i => t.v[(k + i) % 3])
      if (n === 1) { const m = h(p, q); put([p, m, r]); put([m, q, r]) } else if (n === 2) { const m = h(q, r), o = h(r, p); put([o, m, r]); put([p, q, m]); put([p, m, o]) } else { const x = h(a, b), y = h(b, c), z = h(c, a); put([a, x, z]); put([x, b, y]); put([z, y, c]); put([x, y, z]) }
    }
    todo = next
  }
  return done.concat(todo)
}

// classes: [name, (rgb) => bool] in order; the first that fits counts. Returns the triangles with t.cls.
export function colourLines(tris, tex, classes, { lettering = 0.006, soft = 0.012, step = 0.03 } = {}) {
  let area = 0, flat = 0, lo = [1e9, 1e9], hi = [-1e9, -1e9]
  for (const t of tris) { const [a, b, c] = t.v.map(v => v.uv); area += G.len(G.areaVec(t)); flat += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); for (const u of [a, b, c]) for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], u[k]); hi[k] = Math.max(hi[k], u[k]) } }
  const size = 1024, W = Math.max(8, Math.ceil((hi[0] - lo[0]) * size) + 8), H = Math.max(8, Math.ceil((hi[1] - lo[1]) * size) + 8), metre = Math.sqrt(flat / area) * size // points a metre
  if (W * H > 6e7) throw new Error('uv range ' + W + 'x' + H)
  const X = u => (u[0] - lo[0]) * size + 4, Y = u => (u[1] - lo[1]) * size + 4, on = new Uint8Array(W * H), cls = new Uint8Array(W * H).fill(255)
  for (const t of tris) {
    const x = t.v.map(v => X(v.uv)), y = t.v.map(v => Y(v.uv)), A = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
    if (Math.abs(A) < 1e-9) continue
    const e = 0.6 / Math.sqrt(Math.abs(A) + 1)
    for (let j = Math.max(0, Math.floor(Math.min(...y))); j <= Math.min(H - 1, Math.ceil(Math.max(...y))); j++) for (let i = Math.max(0, Math.floor(Math.min(...x))); i <= Math.min(W - 1, Math.ceil(Math.max(...x))); i++) { const p = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / A, q = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / A; if (p > -e && q > -e && p + q < 1 + e) on[j * W + i] = 1 }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (on[j * W + i]) { const c = tex((i - 4 + 0.5) / size + lo[0], (j - 4 + 0.5) / size + lo[1]), k = classes.findIndex(q => q[1](c)); cls[j * W + i] = k < 0 ? classes.length - 1 : k }
  // islands smaller than `lettering` square metres take the colour around them
  if (lettering) {
    const seen = new Uint8Array(W * H), most = lettering * metre * metre
    for (let s = 0; s < W * H; s++) {
      if (!on[s] || seen[s]) continue
      const k = cls[s], st = [s], all = [s], rim = new Map(); seen[s] = 1; let edge = 0
      while (st.length) { const p = st.pop(); for (const q of [p - 1, p + 1, p - W, p + W]) { if (q < 0 || q >= W * H || !on[q]) { edge++; continue } if (cls[q] === k) { if (!seen[q]) { seen[q] = 1; st.push(q); all.push(q) } } else rim.set(cls[q], (rim.get(cls[q]) || 0) + 1) } }
      const best = [...rim].sort((a, b) => b[1] - a[1])[0]
      if (all.length < most && best && best[1] > edge) for (const p of all) cls[p] = best[0]
    }
  }
  const r = Math.max(1, Math.round(soft * metre)), F = classes.map((_, k) => {
    let a = new Float32Array(W * H), w = new Float32Array(W * H)
    for (let i = 0; i < W * H; i++) if (on[i]) { w[i] = 1; a[i] = cls[i] === k ? 1 : 0 }
    const blur = m => { for (const [n, o, S, T] of [[H, W, W, 1], [W, H, 1, W]]) { const c = new Float32Array(m.length); for (let j = 0; j < n; j++) { let sum = 0; for (let i = -r; i <= r; i++) if (i >= 0 && i < o) sum += m[j * S + i * T]; for (let i = 0; i < o; i++) { c[j * S + i * T] = sum; if (i + r + 1 < o) sum += m[j * S + (i + r + 1) * T]; if (i - r >= 0) sum -= m[j * S + (i - r) * T] } } m = c } return m }
    for (let n = 0; n < 2; n++) { a = blur(a); w = blur(w) }
    return a.map((x, i) => (w[i] > 0 ? x / w[i] : 0))
  })
  const at = (f, u) => { const x = Math.min(W - 2, Math.max(0, X(u) - 0.5)), y = Math.min(H - 2, Math.max(0, Y(u) - 0.5)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = j * W + i; return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + W] * (1 - a) + f[k + W + 1] * a) * b }
  const best = u => { let k = 0, m = -1; F.forEach((f, i) => { const x = at(f, u); if (x > m) { m = x; k = i } }); return k }
  const want = (p, q) => { const L = G.len(G.sub(p.p, q.p)); if (L < step) return false; const k = best(p.uv), n = Math.min(24, Math.ceil(len2(p.uv, q.uv) * size / Math.max(2, r))); for (let i = 1; i <= n; i++) if (best(G.mix(p.uv, q.uv, i / n)) !== k) return true; return false }
  let todo = finer(tris, want, 9), out = []
  classes.slice(0, -1).forEach((c, k) => {
    const next = []
    for (const t of cutLine(todo, v => { let o = 0; for (let j = k + 1; j < F.length; j++) o = Math.max(o, at(F[j], v.uv)); return at(F[k], v.uv) - o }, (t, on) => { t.cls = on ? c[0] : null })) (t.cls ? out : next).push(t)
    todo = next
  })
  for (const t of todo) t.cls = classes[classes.length - 1][0]
  return out.concat(todo)
}

export const paintClasses = (limit = 95, second) => {
  const red = c => c[0] > 70 && c[0] - c[1] > 40, light = c => lum(c) > limit || (Math.max(...c) - Math.min(...c) > 28 && c[2] > c[0])
  return second ? [['paint', red], [second, light], ['plastic', () => true]] : [['paint', c => light(c) && !(c[0] > 60 && c[0] - c[1] > 45 && c[0] - c[2] > 35)], ['red', red], ['plastic', () => true]]
}
