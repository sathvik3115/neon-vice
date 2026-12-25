import * as THREE from 'three'
import * as G from '../geo.mjs'
import { CH } from '../lamps.mjs'

// skin: sheet metal that doors can be cut from. detail: finished pieces that are never cut.
export const skin = o => ({ role: 'body', ext: 1, inn: 1, group: 'paint', ...o })
export const detail = (tone, o) => ({ role: 'detail', fixed: true, stay: true, ext: 1, inn: 1, group: 'trim', tone, ...o })
export const painted = o => detail(null, { group: 'paint', ...o })
export const lampMat = (ch, tone, o) => detail(tone, { group: 'lights_x', ch, ...o })
export const glassMat = (zone, o) => detail(null, { group: 'glass', zone, ...o })

export const comp = tris => { if (tris.length) { const b = G.bounds(tris); for (const t of tris) t.comp = b, t.compTris = tris.length } return tris }
const flip = t => ({ ...t, v: [t.v[0], t.v[2], t.v[1]].map(v => G.vert(v.p, v.n.map(x => -x), v.uv)) })
const face = (a, b, c, mat) => { const n = G.norm(G.cross(G.sub(b, a), G.sub(c, a))); return { v: [a, b, c].map(p => G.vert(p, n)), ...mat } }
const solidArea = t => G.len(G.areaVec(t)) > 1e-9

export function smooth(tris, crease = 0.75) {
  const acc = new Map()
  for (const t of tris) { const a = G.areaVec(t); for (const v of t.v) { const k = G.posKey(v.p); if (!acc.has(k)) acc.set(k, []); acc.get(k).push(a) } }
  for (const t of tris) { const f = G.norm(G.areaVec(t)); t.v = t.v.map(v => { let n = [0, 0, 0]; for (const a of acc.get(G.posKey(v.p))) if (G.dot(G.norm(a), f) > crease) n = G.sub(n, a.map(x => -x)); return G.vert(v.p, G.norm(n), v.uv) }) }
  return tris
}
function outward(tris) {
  const c = G.bounds(tris).c
  return tris.reduce((s, t) => s + G.dot(G.sub(G.centroid(t), c), G.areaVec(t)), 0) < 0 ? tris.map(flip) : tris
}

export function loft(rings, mat, { closed = true, caps = [1, 1], crease = 0.75 } = {}) {
  const out = [], n = rings[0].length, m = closed ? n : n - 1
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < m; j++) {
    const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j]
    if (G.len(G.sub(a, c)) < G.len(G.sub(b, d))) out.push(face(a, b, c, mat), face(a, c, d, mat)); else out.push(face(a, b, d, mat), face(b, c, d, mat))
  }
  const cap = (r, s) => { const c = [0, 1, 2].map(k => r.reduce((q, p) => q + p[k], 0) / r.length); r.forEach((p, j) => { const q = r[(j + 1) % n]; out.push(s ? face(q, p, c, mat) : face(p, q, c, mat)) }) }
  if (caps[0]) cap(rings[0], true)
  if (caps[1]) cap(rings[rings.length - 1], false)
  return smooth(outward(out.filter(solidArea)), crease)
}

// cross-section of a body at z: bottom y0, belt yb, roof y1, half widths w0 / wb / w1, corner radii r (roof) and rb (sill)
export function section({ z, y0, y1, w0, wb, w1, yb, r = 0.12, rb = 0.05, crown = 0.02, n = 4 }) {
  wb ??= w0; w1 ??= wb; yb ??= (y0 + y1) / 2
  r = Math.min(r, (y1 - yb) * 0.9, w1 * 0.8); rb = Math.min(rb, (yb - y0) * 0.9)
  const h = [[w0 - rb, y0]]
  for (let i = 1; i <= 2; i++) { const a = i * Math.PI / 4; h.push([w0 - rb + rb * Math.sin(a), y0 + rb - rb * Math.cos(a)]) }
  h.push([wb, yb])
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; h.push([w1 - r + r * Math.cos(a), y1 - crown - r + r * Math.sin(a)]) }
  h.push([(w1 - r) * 0.5, y1 - crown * 0.25], [0, y1])
  return [[0, y0], ...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, z])
}
export const body = (stations, mat = skin(), o = {}) => {
  const last = {}
  return loft(stations.map(s => section(Object.assign(last, s))), mat, o)
}

export function ellipse(c, a, b, n, axis = 'z', p = 2) {
  return Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2, q = v => Math.sign(v) * Math.abs(v) ** (2 / p), x = a * q(Math.sin(t)), y = b * q(Math.cos(t)); return axis === 'z' ? [c[0] + x, c[1] + y, c[2]] : axis === 'y' ? [c[0] + x, c[1], c[2] + y] : [c[0], c[1] + y, c[2] + x] })
}

export function lathe(profile, seg, mat, { c = [0, 0, 0], axis = 'x', crease = 0.8, dir = 1 } = {}) {
  const at = (x, r, k) => { const a = k / seg * Math.PI * 2, u = r * Math.cos(a), w = r * Math.sin(a), d = x * dir; return axis === 'x' ? [c[0] + d, c[1] + u, c[2] + w] : axis === 'y' ? [c[0] + u, c[1] + d, c[2] + w] : [c[0] + u, c[1] + w, c[2] + d] }
  const out = []
  for (let i = 0; i + 1 < profile.length; i++) {
    const [x0, r0, tone] = profile[i], [x1, r1] = profile[i + 1], m = tone ? { ...mat, tone } : mat
    // profile runs so that its left-hand side (x increasing with the axis) is outside
    for (let k = 0; k < seg; k++) {
      const a = at(x0, r0, k), b = at(x1, r1, k), d = at(x1, r1, k + 1), e = at(x0, r0, k + 1)
      const N = (() => { const ang = (k + 0.5) / seg * Math.PI * 2, nr = x1 - x0, nx = r0 - r1; return axis === 'x' ? [nx * dir, nr * Math.cos(ang), nr * Math.sin(ang)] : axis === 'y' ? [nr * Math.cos(ang), nx * dir, nr * Math.sin(ang)] : [nr * Math.cos(ang), nr * Math.sin(ang), nx * dir] })()
      for (const f of [[a, b, d], [a, d, e]]) { const t = face(...f, m); if (solidArea(t)) out.push(G.dot(G.areaVec(t), N) < 0 ? flip(t) : t) }
    }
  }
  return smooth(out, crease)
}

function frame(d) { const n = G.norm(d), u = G.norm(G.cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)); return [u, G.cross(n, u)] }
const ringAt = (p, [u, w], r, n) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return p.map((x, i) => x + r * (u[i] * Math.cos(a) + w[i] * Math.sin(a))) })
export const cyl = (a, b, r0, r1, n, mat, caps = [1, 1]) => { const f = frame(G.sub(b, a)); return comp(loft([ringAt(a, f, r0, n), ringAt(b, f, r1, n)], mat, { caps, crease: 0.7 })) }
export function tube(path, r, n, mat) {
  const dirs = path.map((p, i) => G.norm(G.sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])))
  let [u, w] = frame(dirs[0])
  const rings = path.map((p, i) => { const d = dirs[i]; u = G.norm(G.sub(u, d.map(x => x * G.dot(u, d)))); w = G.cross(d, u); return ringAt(p, [u, w], Array.isArray(r) ? r[i] : r, n) })
  return comp(loft(rings, mat, { crease: 0.5 }))
}
export function curve(pts, n = 4) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal')
  return c.getPoints((pts.length - 1) * n).map(v => v.toArray())
}
export function blob(c, s, mat, n = 12, m = 7, p = 2) {
  const rings = Array.from({ length: m }, (_, i) => { const a = (i + 0.5) / m * Math.PI, k = Math.sin(a) ** (2 / p); return ellipse([c[0], c[1], c[2] - s[2] / 2 * Math.cos(a)], s[0] / 2 * k, s[1] / 2 * k, n, 'z', p) })
  return comp(loft(rings, mat, { crease: 0.3 }))
}
export const box = (c, s, mat) => comp(G.box(c, s, mat))
// box with bevelled edges along z
export function rbox(c, s, r, mat, bevel = r) {
  const R = (z, k) => { const a = s[0] / 2 - k, b = s[1] / 2 - k, q = Math.max(0.001, r - k); return [[a - q, -b], [a, -b + q], [a, b - q], [a - q, b], [-a + q, b], [-a, b - q], [-a, -b + q], [-a + q, -b]].map(([x, y]) => [c[0] + x, c[1] + y, z]) }
  return comp(loft([R(c[2] - s[2] / 2, bevel), R(c[2] - s[2] / 2 + bevel, 0), R(c[2] + s[2] / 2 - bevel, 0), R(c[2] + s[2] / 2, bevel)], mat, { crease: 0.8 }))
}
const AX = { side: [2, 1, 0], front: [0, 1, 2], top: [0, 2, 1] }
// polygon in a view plane pushed out between two depths
export function prism(view, poly, d0, d1, mat) {
  const [a, b, d] = AX[view], P = (p, q) => { const r = []; r[a] = p[0]; r[b] = p[1]; r[d] = q; return r }, out = []
  const ears = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(...p)), []), n = [0, 0, 0]; n[d] = Math.sign(d1 - d0)
  for (const e of ears) { const t = face(...e.map(i => P(poly[i], d1)), mat); out.push(G.dot(G.areaVec(t), n) < 0 ? flip(t) : t); const q = face(...e.map(i => P(poly[i], d0)), mat); out.push(G.dot(G.areaVec(q), n) > 0 ? flip(q) : q) }
  let area = 0
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1] })
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], N = []; N[a] = (q[1] - p[1]) * Math.sign(area); N[b] = -(q[0] - p[0]) * Math.sign(area); N[d] = 0; for (const f of [[P(p, d0), P(q, d0), P(q, d1)], [P(p, d0), P(q, d1), P(p, d1)]]) { const t = face(...f, mat); out.push(G.dot(G.areaVec(t), N) < 0 ? flip(t) : t) } })
  return comp(out)
}
export function quad(a, b, c, d, toward, mat) { return [face(a, b, c, mat), face(a, c, d, mat)].filter(solidArea).map(t => (G.dot(G.areaVec(t), toward) < 0 ? flip(t) : t)) }

export const move = (tris, d) => comp(tris.map(t => ({ ...t, v: t.v.map(v => G.vert(v.p.map((x, i) => x + d[i]), v.n, v.uv)) })))
export function rotX(tris, a, c = [0, 0, 0]) {
  const C = Math.cos(a), S = Math.sin(a), R = p => [p[0], p[1] * C - p[2] * S, p[1] * S + p[2] * C]
  return comp(tris.map(t => ({ ...t, v: t.v.map(v => G.vert(R(G.sub(v.p, c)).map((x, i) => x + c[i]), R(v.n), v.uv)) })))
}
const SWAP = { [CH.hl]: CH.hr, [CH.tl]: CH.tr, [CH.ifl]: CH.ifr, [CH.irl]: CH.irr, [CH.rvl]: CH.rvr }
export const mirrored = tris => comp(tris.map(t => ({ ...t, ...(t.ch ? { ch: SWAP[t.ch] ?? t.ch } : {}), ...(t.part ? { part: t.part.replace(/l$/, 'r') } : {}), ...(t.zone === 2 ? { zone: 3 } : {}), v: [t.v[0], t.v[2], t.v[1]].map(v => G.vert([-v.p[0], v.p[1], v.p[2]], [-v.n[0], v.n[1], v.n[2]], v.uv)) })))
export const both = tris => [...tris, ...mirrored(tris)]

export function grow(poly, d) {
  const n = poly.length
  let area = 0
  poly.forEach((p, i) => { const q = poly[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1] })
  const s = Math.sign(area), nrm = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [s * (q[1] - p[1]) / l, -s * (q[0] - p[0]) / l] }
  return poly.map((p, i) => { const a = nrm(poly[(i + n - 1) % n], p), b = nrm(p, poly[(i + 1) % n]), k = 1 + a[0] * b[0] + a[1] * b[1]; return [p[0] + d * (a[0] + b[0]) / k, p[1] + d * (a[1] + b[1]) / k] })
}
export const sideOut = (n, c) => Math.abs(n[0]) > 0.45 && n[0] * c[0] > 0
export const frontOut = (n, c) => n[2] > 0.25
export const rearOut = (n, c) => n[2] < -0.35
// window with a rubber surround, set into the skin (convex outline)
export function pane(tris, view, poly, { frame = 0.03, test, z, zone, tone = 'plastic' } = {}) {
  if (frame) tris = G.carve(tris, { view, poly: grow(poly, frame), test, z, from: ['paint'], set: { group: 'trim', tone, sill: 1 } })
  return G.carve(tris, { view, poly, test: (n, c) => !test || test(n, c), z, from: frame ? ['trim'] : ['paint'], set: { group: 'glass', tone: undefined, zone } })
}
export const stripe = (tris, view, poly, tone, test, z) => G.carve(tris, { view, poly, test, z, from: ['paint'], set: { group: 'trim', tone, mark: 1 } })
export const recolour = (tris, view, poly, color, test, z) => G.carve(tris, { view, poly, test, z, from: ['paint'], set: { color } })
export const slab = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]

// inner skins, so that the far side is not see-through behind glass or an open door
export const lining = (tris, test, inset = 0.035, tone = 'cabin') => tris.filter(t => (t.group === 'paint' || t.sill) && !t.part && test(G.centroid(t))).map(t => ({ ...detail(tone, { lining: 1 }), v: [t.v[0], t.v[2], t.v[1]].map(v => G.vert(G.sub(v.p, v.n.map(x => x * inset)), v.n.map(x => -x))) }))

export function arch(tris, { z, y, r, x, depth = 0.45, y0 = 0.3, lip = 'plastic', lipR = 0.03 }) {
  const circle = Array.from({ length: 20 }, (_, k) => [z + r * Math.cos(k * Math.PI / 10), y + r * Math.sin(k * Math.PI / 10)])
  tris = G.carve(tris, { view: 'side', poly: circle, from: ['paint', 'trim'], test: (n, c) => Math.abs(c[0]) > x - depth, set: { gone: 1 } }).filter(t => !t.gone)
  const a0 = Math.asin(Math.max(-1, Math.min(1, (y0 - y) / r))), N = 14, arc = Array.from({ length: N + 1 }, (_, i) => a0 + (Math.PI - 2 * a0) * i / N), out = []
  for (let i = 0; i < N; i++) {
    const P = (a, X, k = r) => [X, y + k * Math.sin(a), z + k * Math.cos(a)], a = arc[i], b = arc[i + 1], m = (a + b) / 2
    out.push(...quad(P(a, x), P(b, x), P(b, x - depth), P(a, x - depth), [0, -Math.sin(m), -Math.cos(m)], detail('plastic')))
    out.push(...quad(P(a, x - depth), P(b, x - depth), [x - depth, y, z], [x - depth, y, z], [1, 0, 0], detail('plastic')))
  }
  if (lip) out.push(...tube(arc.map(a => [x + 0.005, y + (r + 0.005) * Math.sin(a), z + (r + 0.005) * Math.cos(a)]), lipR, 5, lip === 'paint' ? painted() : detail(lip)))
  return [...tris, ...both(comp(out))]
}

// ---- wheels: built for the left side, outer face at +x
export function roadWheel({ r, w, rim = 0.62, seg = 22, holes = 8, tone = 'rim', hub = 'grey', dish = 0.05 }) {
  const m = detail('rubber', { group: 'tyre' }), h = w / 2, q = r * rim, e = Math.min(0.035, w * 0.2)
  const out = lathe([[-h, q * 0.9], [-h, r - e], [-h + e, r], [h - e, r], [h, r - e], [h, q + 0.012, tone], [h - 0.012, q, tone], [h - 0.03, q * 0.92, tone], [h - 0.03 - dish, q * 0.72, tone], [h - 0.02 - dish, q * 0.42, hub], [h - 0.01, q * 0.34, hub], [h + 0.004, q * 0.2, hub], [h + 0.004, 0]].map(([x, y, t], i, a) => (i < a.length - 1 && !t ? [x, y, 'rubber'] : [x, y, t])), seg, m)
  out.push(...lathe([[-h, 0, 'dark'], [-h, q * 0.9, 'dark']].reverse(), seg, m))
  for (let k = 0; k < holes; k++) { const a = (k + 0.5) / holes * Math.PI * 2, c = [h - 0.022 - dish * 0.9, q * 0.57 * Math.cos(a), q * 0.57 * Math.sin(a)]; out.push(...cyl([c[0] - 0.02, c[1], c[2]], [c[0] + 0.012, c[1], c[2]], q * 0.085, q * 0.085, 6, detail('plastic', { group: 'tyre' }), [0, 1])) }
  return out
}
export function bikeWheel({ r, w, spokes = 0, blades = 3, tone = 'rim', seg = 24, disc = true }) {
  const m = detail('rubber', { group: 'tyre' }), h = w / 2, q = r * 0.76, out = lathe([[-h * 0.62, q, tone], [-h * 0.75, q + 0.012, 'rubber'], [-h, q + (r - q) * 0.45, 'rubber'], [-h * 0.62, r - 0.012, 'rubber'], [0, r, 'rubber'], [h * 0.62, r - 0.012, 'rubber'], [h, q + (r - q) * 0.45, 'rubber'], [h * 0.75, q + 0.012, tone], [h * 0.62, q, tone], [h * 0.3, q - 0.022, tone], [-h * 0.3, q - 0.022, tone], [-h * 0.62, q]], seg, m, { crease: 0.6 })
  out.push(...cyl([-h * 0.7, 0, 0], [h * 0.7, 0, 0], r * 0.14, r * 0.14, 10, detail(tone, { group: 'tyre' })))
  if (blades) for (let k = 0; k < blades; k++) { const b = box([0, q * 0.55, 0], [w * 0.28, q * 0.92, r * 0.17], detail(tone, { group: 'tyre' })); out.push(...rotX(b, k / blades * Math.PI * 2)) }
  for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2, s = k % 2 ? 1 : -1, p = [s * h * 0.55, r * 0.12 * Math.cos(a + 0.5 * s), r * 0.12 * Math.sin(a + 0.5 * s)], z = [0, (q - 0.02) * Math.cos(a), (q - 0.02) * Math.sin(a)]; out.push(...cyl(p, z, 0.0035, 0.0035, 3, detail('chrome', { group: 'tyre' }), [0, 0])) }
  if (disc) for (const s of [1, -1]) out.push(...lathe([[-0.003, r * 0.24], [-0.003, r * 0.46], [0.003, r * 0.46], [0.003, r * 0.24]], 18, detail('silver', { group: 'tyre' }), { c: [s * h * 0.95, 0, 0] }))
  return out
}

// ---- lettering, 5 by 7 dots, drawn as merged horizontal bars
const FONT = { A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 11110 10001 10001 10001 11110', C: '01111 10000 10000 10000 10000 10000 01111', D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 11110 10000 10000 10000 11111', F: '11111 10000 11110 10000 10000 10000 10000', G: '01111 10000 10000 10011 10001 10001 01111', H: '10001 10001 11111 10001 10001 10001 10001', I: '01110 00100 00100 00100 00100 00100 01110', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111', M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 01110 00001 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001', Y: '10001 10001 01010 00100 00100 00100 00100', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00110 01000 10000 11111', 7: '11111 00001 00010 00100 00100 00100 00100' }
// c: centre, u: reading direction, up: letter up, n: facing
export function text(str, c, u, up, n, height, tone, o) {
  const s = height / 7, W = str.length * 6 - 1, out = [], P = (x, y) => c.map((q, i) => q + n[i] * 0.012 + u[i] * (x - W / 2) * s + up[i] * (3.5 - y) * s)
  ;[...str].forEach((ch, k) => (FONT[ch] || '').split(' ').forEach((row, y) => { for (let i = 0; i < 5; i++) if (row[i] === '1') { let j = i; while (row[j + 1] === '1') j++; out.push(...quad(P(k * 6 + i, y), P(k * 6 + j + 1, y), P(k * 6 + j + 1, y + 1), P(k * 6 + i, y + 1), n, detail(tone, { mark: 1, ...o }))); i = j } }))
  return out
}
export const sideText = (str, x, y, z, h, tone, o) => [1, -1].flatMap(s => text(str, [s * x, y, z], [0, 0, -s], [0, 1, 0], [s, 0, 0], h, tone, o))

export const beacon = (c, s, ch) => box(c, s, lampMat(ch, ch === CH.red ? 'red' : 'blue'))
export const roundLamp = (c, r, dir, ch, tone, o) => [...cyl(c, [c[0], c[1], c[2] + dir * 0.03], r, r * 0.92, 12, lampMat(ch, tone, o), [0, 1]), ...lathe([[0, r * 1.18], [0.022, r * 1.12], [0.022, r]], 12, detail('chrome'), { c, axis: 'z', dir })]
export const seat = (x, y, z, w = 0.52, tone = 'seat') => [...rbox([x, y, z], [w, 0.14, 0.5], 0.04, detail(tone)), ...rotX(rbox([x, y + 0.36, z - 0.27], [w, 0.62, 0.12], 0.04, detail(tone)), -0.14, [x, y, z - 0.27])]
export const helm = (x, y, z, r = 0.2, tilt = 0.9) => rotX([...tube(Array.from({ length: 13 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y, z + r * Math.sin(i * Math.PI / 6)]), 0.014, 5, detail('plastic')), ...box([x, y, z], [r * 1.9, 0.012, 0.03], detail('plastic'))], tilt, [x, y, z])
export const four = (f, r, x, xr, y, yr, wf, wr) => { const pos = { fl: [x, y, f], fr: [-x, y, f], rl: [xr, yr, r], rr: [-xr, yr, r] }; return { pos, nodes: (W, toMesh) => ['fl', 'fr', 'rl', 'rr'].map(k => ({ name: 'wheel_' + k, pos: pos[k], rotY: k[1] === 'r', items: [{ group: 'tyre', mesh: k[0] === 'f' ? W[0] : W[1] }] })) } }
export { G, CH }
