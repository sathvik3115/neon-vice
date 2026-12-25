// Helpers for atlas.mjs: cell masks, tidying, outlines and simplification. A mask is a Uint8Array of w * h.
export const grow = (m, w, h, r) => spread(m, w, h, r, 1)
export const shrink = (m, w, h, r) => spread(m, w, h, r, 0)
// distance-free box passes repeated on both axes; r in cells
function spread(m, w, h, r, v) {
  const a = new Uint8Array(m.length), b = new Uint8Array(m.length)
  for (let y = 0; y < h; y++) { let last = -1e9; const o = y * w; for (let x = 0; x < w; x++) { if (m[o + x] === v) last = x; a[o + x] = x - last <= r ? v : 1 - v } last = 1e9; for (let x = w - 1; x >= 0; x--) { if (m[o + x] === v) last = x; if (last - x <= r) a[o + x] = v } }
  for (let x = 0; x < w; x++) { let last = -1e9; for (let y = 0; y < h; y++) { const o = y * w + x; if (a[o] === v) last = y; b[o] = y - last <= r ? v : 1 - v } last = 1e9; for (let y = h - 1; y >= 0; y--) { const o = y * w + x; if (a[o] === v) last = y; if (last - y <= r) b[o] = v } }
  return b
}
export const open = (m, w, h, r) => grow(shrink(m, w, h, r), w, h, r)
export const close = (m, w, h, r) => shrink(grow(m, w, h, r), w, h, r)

// Fills areas of `v` smaller than `min` cells with the other value.
export function drop(m, w, h, min, v = 1) {
  const seen = new Uint8Array(m.length), st = new Int32Array(m.length), list = []
  for (let s = 0; s < m.length; s++) {
    if (seen[s] || m[s] !== v) continue
    let k = 0; list.length = 0
    st[k++] = s; seen[s] = 1
    while (k) {
      const c = st[--k], x = c % w
      if (list.length < min) list.push(c)
      if (x && m[c - 1] === v && !seen[c - 1]) { seen[c - 1] = 1; st[k++] = c - 1 }
      if (x < w - 1 && m[c + 1] === v && !seen[c + 1]) { seen[c + 1] = 1; st[k++] = c + 1 }
      if (c >= w && m[c - w] === v && !seen[c - w]) { seen[c - w] = 1; st[k++] = c - w }
      if (c + w < m.length && m[c + w] === v && !seen[c + w]) { seen[c + w] = 1; st[k++] = c + w }
    }
    if (list.length < min) for (const c of list) m[c] = 1 - v
  }
  return m
}

// Outlines along the cell edges, solid on the left. Holes come out as rings of their own (even-odd fill).
export function rings(m, w, h) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1
  const W = w + 1, next = new Map(), out = []
  const put = (a, b) => { const l = next.get(a); if (l === undefined) next.set(a, b); else if (typeof l === 'number') next.set(a, [l, b]); else l.push(b) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!at(x, y)) continue
    const p = y * W + x
    if (!at(x, y - 1)) put(p, p + 1)
    if (!at(x + 1, y)) put(p + 1, p + 1 + W)
    if (!at(x, y + 1)) put(p + W + 1, p + W)
    if (!at(x - 1, y)) put(p + W, p)
  }
  const take = (a, d) => {
    const l = next.get(a)
    if (l === undefined) return -1
    if (typeof l === 'number') { next.delete(a); return l }
    // where two corners touch: keep turning to the same side, so shapes stay apart
    const want = d === 1 ? W : d === W ? -1 : d === -1 ? -W : 1
    let i = l.findIndex((b) => b - a === want); if (i < 0) i = 0
    const b = l.splice(i, 1)[0]
    if (l.length === 1) next.set(a, l[0])
    return b
  }
  for (const start of [...next.keys()]) {
    while (next.has(start)) {
      const r = []
      let a = start, d = 0
      for (;;) {
        const b = take(a, d)
        if (b < 0) break
        if (b - a !== d) r.push([a % W, Math.floor(a / W)])
        d = b - a; a = b
        if (a === start) break
      }
      if (r.length > 2) out.push(r)
    }
  }
  return out
}

export const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2 }

// Douglas-Peucker on a closed ring
export function simple(r, tol) {
  if (r.length < 5) return r
  let far = 0, d = 0
  for (let i = 1; i < r.length; i++) { const q = (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2; if (q > d) { d = q; far = i } }
  const a = line(r.slice(0, far + 1), tol), b = line([...r.slice(far), r[0]], tol)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}
export function line(p, tol) {
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1
  const st = [[0, p.length - 1]]
  while (st.length) {
    const [i, j] = st.pop(), ax = p[i][0], ay = p[i][1], bx = p[j][0] - ax, by = p[j][1] - ay, l2 = bx * bx + by * by || 1e-9
    let best = -1, bd = tol * tol
    for (let k = i + 1; k < j; k++) { const t = Math.max(0, Math.min(1, ((p[k][0] - ax) * bx + (p[k][1] - ay) * by) / l2)), d = (p[k][0] - ax - bx * t) ** 2 + (p[k][1] - ay - by * t) ** 2; if (d > bd) { bd = d; best = k } }
    if (best > 0) { keep[best] = 1; st.push([i, best], [best, j]) }
  }
  return p.filter((_, i) => keep[i])
}

// Rounds off the corners of a natural outline (Chaikin, once or twice); used when drawing, too.
export function round(r, n = 1) {
  for (; n > 0; n--) { const o = []; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]) } r = o }
  return r
}
