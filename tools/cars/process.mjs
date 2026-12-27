import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { MeshoptSimplifier } from 'meshoptimizer'
import { loadObj, loadTexture } from './source.mjs'
import { nearestTone, toneU } from './palette.mjs'
import * as G from './geo.mjs'
import { cutParts, revealOpen } from './parts.mjs'
import { autoParts, autoPicture } from './auto.mjs'

const MIN_ALTITUDE = 1.5e-4

function rawTris(pack, i, role, box) {
  const m = loadObj(pack, i), out = []
  for (let k = 0; k < m.idx.length; k += 3) {
    const v = [0, 1, 2].map(j => {
      const o = m.idx[k + j]
      return G.vert([m.v[3 * o + 1], m.v[3 * o + 2], m.v[3 * o]], [m.vn[3 * o + 1], m.vn[3 * o + 2], m.vn[3 * o]], m.vt ? [m.vt[2 * o], m.vt[2 * o + 1]] : [0, 0])
    })
    if (box && v.some(q => q.p[0] < box.mn[0] || q.p[0] > box.mx[0] || q.p[2] < box.mn[2] || q.p[2] > box.mx[2])) continue
    const t = { v, role, k: k / 3, vi: [m.idx[k], m.idx[k + 1], m.idx[k + 2]] }
    const a = G.areaVec(t), A = G.len(a), L = Math.max(...[0, 1, 2].map(j => G.len(G.sub(v[j].p, v[(j + 1) % 3].p))))
    if (L > 14 || A / (L || 1) < MIN_ALTITUDE) continue
    if (G.dot(a, G.smoothNormal(t)) < 0) { t.v = [v[0], v[2], v[1]]; t.vi = [t.vi[0], t.vi[2], t.vi[1]] }
    out.push(t)
  }
  return out
}

function transform(tris, f, r) {
  for (const t of tris) t.v = t.v.map(v => G.vert(f(v.p), r(v.n), v.uv))
}

// long axis of the body seen from above, for cars that stand askew in their scene
function heading(tris) {
  let x = 0, z = 0, n = 0, a = 0, b = 0, c = 0
  for (const t of tris) for (const v of t.v) { x += v.p[0]; z += v.p[2]; n++ }
  x /= n; z /= n
  for (const t of tris) for (const v of t.v) { const dx = v.p[0] - x, dz = v.p[2] - z; a += dx * dx; b += dx * dz; c += dz * dz }
  const h = Math.atan2(2 * b, c - a) / 2, d = [Math.sin(h), 0, Math.cos(h)] // (sin, cos) of the angle from z
  return (Math.abs(d[2]) > Math.abs(d[0]) ? d[2] : d[0]) < 0 ? d.map(q => -q) : d
}

// the car stands along z: two axles, a wheel on either side of each
function findAxles(comps, B, simple) {
  const cand = []
  for (const c of comps) {
    const b = G.bounds(c), h = b.s[1]
    if (c.length > (simple ? 18 : 60) && b.c[1] < B.mn[1] + B.s[1] * 0.45 && Math.abs(b.s[2] / h - 1) < 0.14 && b.s[0] < h * 0.75 && b.s[0] > h * 0.12 && h > B.s[1] * (simple ? 0.12 : 0.3) && h < B.s[1] * 0.75 && Math.abs(b.c[0] - B.c[0]) > B.s[0] * 0.26 && Math.abs(b.c[0] - B.c[0]) < B.s[0] * 0.56) cand.push({ c, b, h, tyre: c[0].role === 'tyre' ? 1 : 0 })
  }
  const best = (z, s) => cand.filter(q => Math.abs(q.b.c[2] - z) < q.h * 0.3 && Math.sign(q.b.c[0] - B.c[0]) === s).sort((a, b) => b.tyre - a.tyre || b.h - a.h)[0]
  let out = null, bs = -1
  for (const f of cand) for (const r of cand) {
    const d = (f.b.c[2] - r.b.c[2]) / B.s[2]
    if (d < (simple ? 0.36 : 0.42) || d > 0.78) continue
    const l = [best(f.b.c[2], 1), best(f.b.c[2], -1), best(r.b.c[2], 1), best(r.b.c[2], -1)], s = l.filter(Boolean).length * 10 + l.reduce((n, q) => n + (q ? q.h / B.s[1] + q.tyre : 0), 0)
    if (l.every(Boolean) && s > bs) { bs = s; out = l }
  }
  if (!out) throw new Error('no axles among ' + cand.length + ' candidates')
  return out
}

function findWheels(comps) {
  const cand = []
  for (const c of comps) {
    const b = G.bounds(c), h = b.s[1], w = Math.min(b.s[0], b.s[2]), l = Math.max(b.s[0], b.s[2])
    if (c.length > 60 && b.mn[1] < 0.6 && Math.abs(l / h - 1) < 0.12 && w < h * 0.65 && w > h * 0.2) cand.push({ c, b, h })
  }
  cand.sort((a, b) => b.h - a.h)
  const out = []
  for (const q of cand) if (!out.some(o => Math.hypot(o.b.c[0] - q.b.c[0], o.b.c[2] - q.b.c[2]) < q.h * 0.7)) out.push(q)
  if (out.length < 4) throw new Error('found only ' + out.length + ' wheels')
  return out.slice(0, 4)
}

const flipTri = t => { t.v = [t.v[0], t.v[2], t.v[1]].map(v => G.vert(v.p, v.n.map(x => -x), v.uv)) }
function orient(tris, groups = []) {
  const edges = new Map(), adj = tris.map(() => [])
  tris.forEach((t, i) => { const k = t.v.map(v => G.posKey(v.p)); for (let j = 0; j < 3; j++) { const a = k[j], b = k[(j + 1) % 3], e = a < b ? a + '|' + b : b + '|' + a; if (!edges.has(e)) edges.set(e, []); edges.get(e).push([i, a < b]) } })
  for (const l of edges.values()) if (l.length === 2 && l[0][0] !== l[1][0]) { const same = l[0][1] === l[1][1]; adj[l[0][0]].push([l[1][0], same]); adj[l[1][0]].push([l[0][0], same]) }
  const sign = new Int8Array(tris.length)
  let flips = 0
  for (let i = 0; i < tris.length; i++) {
    if (sign[i]) continue
    const set = [i]; sign[i] = 1; let keep = 0
    for (let q = 0; q < set.length; q++) { keep += sign[set[q]] * G.len(G.areaVec(tris[set[q]])); for (const [j, bad] of adj[set[q]]) if (!sign[j]) { sign[j] = bad ? -sign[set[q]] : sign[set[q]]; set.push(j) } }
    const s = keep >= 0 ? 1 : -1
    for (const j of set) if (sign[j] !== s) { flipTri(tris[j]); flips++ }
    groups.push(set.map(j => tris[j]))
  }
  return flips
}

function visibility(tris, rays, groups = null) {
  const mk = list => {
    const p = new Float32Array(list.length * 9)
    list.forEach((t, i) => t.v.forEach((v, j) => p.set(v.p, i * 9 + j * 3)))
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return new MeshBVH(g)
  }
  const all = mk(tris), solid = mk(tris.filter(t => t.group !== 'glass'))
  const dirs = Array.from({ length: rays }, (_, i) => { const y = 1 - 2 * (i + 0.5) / rays, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)) })
  const ray = new THREE.Ray(), r2 = new THREE.Ray(), fn = new THREE.Vector3()
  const blocked = bvh => {
    r2.copy(ray)
    for (let i = 0, d = 0; i < 6; i++) {
      const h = bvh.raycastFirst(r2, THREE.DoubleSide)
      if (!h) return false
      const p = bvh.geometry.attributes.position.array, k = bvh.geometry.index.getX(h.faceIndex * 3) * 3, V = j => [p[k + j * 3], p[k + j * 3 + 1], p[k + j * 3 + 2]]
      const a = V(0), f = G.cross(G.sub(V(1), a), G.sub(V(2), a))
      d += h.distance
      if (d > 0.035 || fn.set(...f).dot(ray.direction) > 0) return true
      d += 1e-4; r2.origin.copy(ray.origin).addScaledVector(ray.direction, d)
    }
    return true
  }
  const measure = (t, at) => {
    const n = G.norm(G.areaVec(t)), c = at || G.centroid(t)
    let ext = 0, inn = 0, tot = 0
    ray.origin.set(c[0] + n[0] * 0.004, c[1] + n[1] * 0.004, c[2] + n[2] * 0.004)
    for (const d of dirs) {
      if (d.x * n[0] + d.y * n[1] + d.z * n[2] < 0.08) continue
      tot++; ray.direction.copy(d)
      if (!blocked(all)) { ext++; inn++ } else if (!blocked(solid)) inn++
    }
    t.ext = ext / tot; t.inn = inn / tot
  }
  // a piece that is seen from its back only was wound the wrong way round in the file
  for (const g of groups || []) {
    const l = [...g].sort((a, b) => G.len(G.areaVec(b)) - G.len(G.areaVec(a))).slice(0, 40)
    let front = 0, back = 0, all = 0
    for (const t of l) {
      const A = G.len(G.areaVec(t)), turned = { v: [t.v[0], t.v[2], t.v[1]] }
      measure(t); front += t.ext * A; measure(turned); back += turned.ext * A; all += A
    }
    if (all > 2e-4 && back / all > 0.12 && back > front * 1.7) g.forEach(flipTri)
  }
  for (const t of tris) {
    measure(t)
    if (t.ext > 0.015 || t.role === 'fixed' || t.group !== 'trim') continue
    if (t.role === 'body' && G.len(G.areaVec(t)) > 4e-4) {
      const c = G.centroid(t); let ext = t.ext, inn = t.inn
      for (const v of t.v) { measure(t, G.mix(c, v.p, 0.8)); ext = Math.max(ext, t.ext); inn = Math.max(inn, t.inn) }
      t.ext = ext; t.inn = inn
      if (ext > 0.05) continue
    }
    const old = { v: t.v, ext: t.ext, inn: t.inn }
    t.v = [t.v[0], t.v[2], t.v[1]].map(v => G.vert(v.p, v.n.map(x => -x), v.uv))
    measure(t)
    if (t.ext < 0.12) Object.assign(t, old); else t.flipped = true
  }
}

const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
function sample(tex, t) {
  const [a, b, c] = t.v.map(v => v.uv), acc = [0, 0, 0]; let n = 0
  for (const [x, y] of [[1 / 3, 1 / 3], [.6, .2], [.2, .6], [.2, .2], [.45, .45], [.1, .45], [.45, .1]]) {
    const s = tex(a[0] + (b[0] - a[0]) * x + (c[0] - a[0]) * y, a[1] + (b[1] - a[1]) * x + (c[1] - a[1]) * y)
    for (let k = 0; k < 3; k++) acc[k] += s[k]; n++
  }
  return acc.map(x => x / n)
}

const cls = t => t.group === 'paint' ? 'paint' : t.tone
function absorb(tris, minArea) {
  const edges = new Map(), key = t => t.v.map(v => G.posKey(v.p))
  tris.forEach((t, i) => { const k = key(t); for (let j = 0; j < 3; j++) { const e = [k[j], k[(j + 1) % 3]].sort().join('|'); if (!edges.has(e)) edges.set(e, []); edges.get(e).push([i, G.len(G.sub(t.v[j].p, t.v[(j + 1) % 3].p))]) } })
  const adj = tris.map(() => [])
  for (const l of edges.values()) for (const a of l) for (const b of l) if (a[0] !== b[0]) adj[a[0]].push(b)
  const area = tris.map(t => G.len(G.areaVec(t)) / 2)
  for (let pass = 0; pass < 3; pass++) {
    const seen = new Uint8Array(tris.length)
    for (let i = 0; i < tris.length; i++) {
      if (seen[i]) continue
      const c = cls(tris[i]), set = [i], border = {}; seen[i] = 1; let A = 0
      for (let q = 0; q < set.length; q++) { A += area[set[q]]; for (const [j, l] of adj[set[q]]) { if (cls(tris[j]) === c) { if (!seen[j]) { seen[j] = 1; set.push(j) } } else border[cls(tris[j])] = (border[cls(tris[j])] || 0) + l } }
      const best = Object.entries(border).sort((a, b) => b[1] - a[1])[0]
      if (A < minArea * (pass + 1) / 3 && best) for (const j of set) { tris[j].group = best[0] === 'paint' ? 'paint' : 'trim'; tris[j].tone = best[0] === 'paint' ? undefined : best[0] }
    }
  }
}

function isBadge(t, L, H, auto) {
  const b = t.comp
  if (auto && b && !t.fixed && t.group !== 'glass' && !t.group.startsWith('lights') && b.c[2] > L * 0.4 && Math.abs(b.c[0]) < 0.05 && b.s[0] > 0.18 && b.s[0] < 0.36 && b.s[1] > 0.06 && b.s[1] < 0.15 && b.c[1] > 0.3 * H) return true // rings
  if (!b || t.fixed || t.group === 'glass' || t.group.startsWith('lights')) return false
  const m = Math.max(...b.s), end = Math.abs(b.c[2]) > L * 0.4
  return end && b.c[1] > 0.3 * H && ((m < 0.26 && Math.abs(b.c[0]) < 0.55) || (m < 0.36 && Math.abs(b.s[0] - b.s[1]) < 0.09 && Math.abs(b.c[0]) < 0.04) || (b.c[2] < 0 && m < 0.2 && b.s[1] < 0.06 && Math.abs(b.c[0]) < 0.85))
}

const painted = (b, tris) => { let on = 0, all = 0; for (const t of tris) { if (t.role !== 'body' && t.role !== 'detail' || t.ext < 0.05) continue; const c = G.centroid(t); if (c[2] * b.c[2] > 0 && Math.abs(c[2]) > Math.abs(b.c[2]) - 0.35 && Math.abs(c[0] - b.c[0]) < b.s[0] / 2 + 0.12 && Math.abs(c[1] - b.c[1]) < b.s[1] / 2 + 0.12) { const A = G.len(G.areaVec(t)); all += A; if (t.group === 'paint') on += A } } return on > all * 0.55 }
function patches(badges, auto, tris) {
  const out = [], sets = []
  for (const b of new Set(badges.map(t => t.comp))) {
    if (b.s[0] < 0.07 || b.s[1] < 0.05) continue
    const hit = sets.find(s => Math.abs(s.c[0] - b.c[0]) < (s.s[0] + b.s[0]) / 2 && Math.abs(s.c[1] - b.c[1]) < (s.s[1] + b.s[1]) / 2 && s.c[2] * b.c[2] > 0)
    if (!hit) { sets.push(structuredClone(b)); continue }
    for (let k = 0; k < 3; k++) { hit.mn[k] = Math.min(hit.mn[k], b.mn[k]); hit.mx[k] = Math.max(hit.mx[k], b.mx[k]); hit.s[k] = hit.mx[k] - hit.mn[k]; hit.c[k] = (hit.mx[k] + hit.mn[k]) / 2 }
  }
  for (const b of sets) out.push(...G.box([b.c[0], b.c[1], b.c[2] - Math.sign(b.c[2]) * 0.006], [b.s[0], b.s[1], Math.max(0.012, b.s[2] - 0.012)], { ...(b.c[2] < 0 && b.s[0] > 0.24 && b.s[0] > b.s[1] * 1.4 ? { group: 'trim', tone: 'plate' } : auto && painted(b, tris) ? { group: 'paint' } : { group: 'trim', tone: 'plastic' }), fixed: true, role: 'fixed', ext: 1, inn: 1 }))
  return out
}

// an emblem that is part of a grille goes; a plain round cap closes the place
function emblem(tris, { at: [x, y, z = 1], r: [rx, ry], cap, tone = 'chrome' }, L) {
  const inside = t => { const c = G.centroid(t); return c[2] * z > L * 0.38 && Math.abs(c[0] - x) < rx && Math.abs(c[1] - y) < ry && t.group !== 'glass' && !t.group.startsWith('lights') }
  const gone = tris.filter(inside), face = gone.length ? Math.max(...gone.map(t => G.centroid(t)[2] * z)) * z : L * 0.45 * z, out = tris.filter(t => !inside(t))
  if (cap) for (let k = 0; k < 14; k++) { const P = i => G.vert([x + cap * Math.cos(i * Math.PI / 7), y + cap * Math.sin(i * Math.PI / 7), face], [0, 0, z]), v = [G.vert([x, y, face + 0.012 * z], [0, 0, z]), P(k), P(k + 1)]; out.push({ v: z > 0 ? v : [v[0], v[2], v[1]], ...(tone === 'paint' ? { group: 'paint' } : { group: 'trim', tone }), fixed: true, role: 'fixed', ext: 1, inn: 1 }) }
  return out
}

// body colours follow the picture, not the triangles: those across a border are divided
function divide(tris, kind, depth) {
  const out = []
  for (const t of tris) {
    let todo = [t]
    for (let d = 0; d < depth && todo.length; d++) {
      const next = []
      for (const q of todo) {
        const [a, b, c] = q.v, m = G.mix, U = [a, b, c].map(v => v.uv), mid = [0, 1].map(k => (U[0][k] + U[1][k] + U[2][k]) / 3), k0 = kind(...mid), e = Math.max(G.len(G.sub(a.p, b.p)), G.len(G.sub(b.p, c.p)), G.len(G.sub(a.p, c.p)))
        if (e < 0.025 || [...U.map(u => m(mid, u, 0.86)), ...[[0, 1], [1, 2], [2, 0]].map(([i, j]) => m(mid, m(U[i], U[j], 0.5), 0.86))].every(u => kind(...u) === k0)) { out.push(q); continue }
        const h = (x, y) => G.vert(m(x.p, y.p, 0.5), G.norm(m(x.n, y.n, 0.5)), m(x.uv, y.uv, 0.5)), ab = h(a, b), bc = h(b, c), ca = h(c, a)
        for (const v of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) next.push({ ...q, v })
      }
      todo = next
    }
    out.push(...todo)
  }
  return out
}

function carveLens(tris, b) {
  const front = b.c[2] > 0, sg = Math.sign(b.c[0]), z = front ? [0, 9] : [-9, 0], from = front ? ['lights_front'] : ['lights_rear']
  const test = (n, c) => c[1] >= b.mn[1] - 0.01 && c[1] <= b.mx[1] + 0.01 && c[0] >= b.mn[0] - 0.01 && c[0] <= b.mx[0] + 0.01 && Math.abs(c[2] - b.c[2]) <= b.s[2]
  if (!front || b.s[0] < 0.12 || b.s[1] < 0.06 || Math.abs(sg) < 0.5) return tris
  for (const t of tris) if (t.lens === b) t.tone = 'lampglass'
  const x = sg > 0 ? b.mx[0] : b.mn[0], w = b.s[0] * 0.13, W = b.s[0] - w
  tris = G.carve(tris, { view: 'front', poly: [[x + sg, 0], [x + sg, 3], [x - sg * w, 3], [x - sg * w, 0]], z, from, test, set: { tone: 'amber' } })
  const n = W > b.s[1] * 1.45 ? 2 : 1, r = Math.min(b.s[1] * 0.36, W / n * 0.42), pts = t => { const s = t.v.map(v => v.p); return s }
  const lens = tris.filter(t => t.lens === b).flatMap(pts)
  for (let i = 0; i < n; i++) {
    const cx = (sg > 0 ? b.mn[0] : b.mn[0] + w) + W * (i + 0.5) / n
    const ys = lens.filter(p => Math.abs(p[0] - cx) < W / n * 0.45).map(p => p[1])
    const cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : b.c[1]
    const poly = Array.from({ length: 14 }, (_, k) => [cx + r * Math.cos(k * Math.PI / 7), cy + r * Math.sin(k * Math.PI / 7)])
    tris = G.carve(tris, { view: 'front', poly, z, from, test: (nn, c) => test(nn, c), set: { tone: 'headlamp' } })
  }
  return tris
}

export async function processCar(cfg, donors) {
  const { pack, body, detail, shared, roles } = cfg
  const bodyTris = rawTris(pack, body, 'body', cfg.near && { mn: [cfg.near[0] - (cfg.near[2] || 9), -99, cfg.near[1] - (cfg.near[3] || 9)], mx: [cfg.near[0] + (cfg.near[2] || 9), 99, cfg.near[1] + (cfg.near[3] || 9)] })
  const bb = G.bounds(bodyTris), m = 0.6, box = cfg.whole ? null : { mn: bb.mn.map(x => x - m), mx: bb.mx.map(x => x + m) } // whole: the file holds this car only and stands straight
  let tris = [
    ...rawTris(pack, body, 'body', box),
    ...(detail != null ? rawTris(pack, detail, 'detail', box) : []),
    ...(cfg.extra || []).flatMap(i => rawTris(pack, i, 'extra', box)),
    ...shared.flatMap(i => rawTris(pack, i, roles[i] || 'border', box)),
  ]

  let dir = null
  if (cfg.whole) dir = [0, 0, 1]
  else if (cfg.auto) {
    dir = heading(bodyTris)
    const d = dir, turn = p => [p[0] * d[2] - p[2] * d[0], p[1], p[0] * d[0] + p[2] * d[2]]
    transform(tris, turn, turn)
    // a neighbour's wheel or lamp may have come along
    const b = G.bounds(tris.filter(t => t.role === 'body'))
    tris = tris.filter(t => { const c = G.centroid(t); return Math.abs(c[0] - b.c[0]) < b.s[0] / 2 + 0.5 && Math.abs(c[2] - b.c[2]) < b.s[2] / 2 + 0.5 })
    dir = [0, 0, 1]
  }
  let comps = [], byRole = new Map()
  for (const t of tris) { if (!byRole.has(t.role)) byRole.set(t.role, []); byRole.get(t.role).push(t) }
  for (const [, l] of byRole) comps.push(...G.split(l))
  let W = cfg.auto ? findAxles(comps, G.bounds(tris.filter(t => t.role === 'body')), cfg.bodyWheels) : findWheels(comps)
  const near = W.slice(1).sort((a, b) => Math.hypot(a.b.c[0] - W[0].b.c[0], a.b.c[2] - W[0].b.c[2]) - Math.hypot(b.b.c[0] - W[0].b.c[0], b.b.c[2] - W[0].b.c[2]))
  const pA = [W[0], near[0]], pB = [near[1], near[2]]
  const mid = p => [(p[0].b.c[0] + p[1].b.c[0]) / 2, 0, (p[0].b.c[2] + p[1].b.c[2]) / 2]
  dir ??= G.norm(G.sub(mid(pA), mid(pB)))
  if ((Math.abs(dir[2]) > Math.abs(dir[0]) ? dir[2] : dir[0]) < 0) dir = dir.map(x => -x)
  if (cfg.flip) dir = dir.map(x => -x)
  const rot = p => [p[0] * dir[2] - p[2] * dir[0], p[1], p[0] * dir[0] + p[2] * dir[2]]
  transform(tris, rot, rot)
  const bodyB = G.bounds(cfg.whole === 'all' ? tris : tris.filter(t => t.role === 'body')), scale = cfg.length / bodyB.s[2]
  W = W.map(w => G.bounds(w.c))
  const off = [W.reduce((s, w) => s + w.c[0], 0) / 4, Math.min(...W.map(w => w.mn[1])), bodyB.c[2]]
  const fin = p => [(p[0] - off[0]) * scale, (p[1] - off[1]) * scale, (p[2] - off[2]) * scale]
  transform(tris, fin, n => G.norm(n))
  W = W.map(w => ({ c: fin(w.c), r: w.s[1] * scale / 2, w: w.s[0] * scale }))
  const zs = W.map(w => w.c[2]).sort((a, b) => a - b), zm = (zs[1] + zs[2]) / 2
  const wheels = {}
  for (const w of W) wheels[(w.c[2] > zm ? 'f' : 'r') + (w.c[0] > 0 ? 'l' : 'r')] = w
  if (Object.keys(wheels).length !== 4) throw new Error('wheel layout')

  if (cfg.sameWheels) for (const k of ['l', 'r']) { wheels['r' + k].r = wheels['f' + k].r; wheels['r' + k].c[1] = wheels['f' + k].c[1] }
  const wheelTris = { fl: [], fr: [], rl: [], rr: [] }
  const rest = [], more = []
  for (const c of comps) {
    const b = G.bounds(c)
    let used = false
    if (c[0].role !== 'body' || cfg.pickup || cfg.bodyWheels) for (const k in wheels) {
      const w = wheels[k], dy = b.c[1] - w.c[1], dz = b.c[2] - w.c[2]
      if (Math.abs(b.c[0] - w.c[0]) < w.w * 0.75 && b.s[0] < w.w * 1.3 && Math.hypot(dy, dz) < w.r * 0.95 && b.s[1] < w.r * 2.05 && b.s[2] < w.r * 2.05) {
        used = true
        if (Math.hypot(dy, dz) < w.r * 0.13) wheelTris[k].push(...c)
        else for (const t of c) { t.caliper = true; rest.push(t) }
        break
      }
    }
    // further axles of lorries and coaches
    if (!used && cfg.bodyWheels && c.length > 30 && Math.abs(b.s[1] / wheels.rl.r / 2 - 1) < 0.25 && Math.abs(b.s[2] / b.s[1] - 1) < 0.2 && Math.abs(b.c[1] - wheels.rl.c[1]) < 0.2 && Math.abs(b.c[0]) > wheels.rl.c[0] * 0.6) { more.push({ c: b.c, tris: c }); continue }
    if (!used) { if (cfg.lone && c.length < cfg.lone(b)) continue; c.forEach(t => { t.comp = b; t.compTris = c.length }); rest.push(...c) }
  }
  tris = rest

  const all = G.bounds(tris.filter(t => t.role === 'body')), H = all.mx[1], L = cfg.length
  let found = null
  if (cfg.auto) {
    found = autoParts(cfg, tris.filter(t => t.role === 'body'), tris.filter(t => t.role === 'glass'), wheels, H)
    if (process.env.CARS_LOOK) await autoPicture(process.env.CARS_LOOK + cfg.id + '.jpg', found, `${cfg.id} ${pack}:${body} L${cfg.length}`)
    if (process.env.CARS_LOOK_ONLY) return { found, wheels, H }
    cfg = { ...cfg, parts: { ...found.parts, ...cfg.parts } }
  }
  for (const t of tris) {
    if (t.role !== 'glass') { t.group = 'trim'; continue }
    const b = t.comp || G.bounds([t]), big = b.s[0] * b.s[1] + b.s[1] * b.s[2] + b.s[0] * b.s[2]
    const lens = Math.abs(b.c[2]) > L * 0.33 && b.mx[1] < H * 0.8 && big < 0.6 && !(cfg.notLens && cfg.notLens(b))
    t.group = lens ? (b.c[2] > 0 ? 'lights_front' : 'lights_rear') : 'glass'
    t.tone = b.c[2] > 0 ? 'headlamp' : 'taillamp'
    t.lens = lens && b
  }
  if (process.env.NOSE) return { cfg, H, raw: tris }
  const lenses = new Set(tris.filter(t => t.lens).map(t => t.lens))
  for (const b of lenses) tris = carveLens(tris, b)
  if (cfg.pickup) tris = donors.pickup(tris, { L, H })
  const pieces = [], flips = orient(tris.filter(t => t.role === 'body' || t.role === 'detail'), pieces)
  visibility(tris, 72, cfg.auto && !cfg.keep && pieces)

  const bt = cfg.bodyTex && await loadTexture(cfg.bodyTex), dt = cfg.detailTex && await loadTexture(cfg.detailTex)
  if (bt && cfg.fine) { const kind = (u, v) => { const c = bt(u, v); return c[0] > 70 && c[0] - c[1] > 40 ? 2 : lum(c) > (cfg.paintLum || 95) ? 1 : 0 }, mine = t => t.role === 'body' && t.group === 'trim' && !t.fixed && t.ext > 0.015; tris = [...tris.filter(t => !mine(t)), ...divide(tris.filter(mine), kind, cfg.fine)] }
  const wl = Object.values(wheels)
  for (const t of tris) {
    if (t.group !== 'trim' || t.fixed) continue
    const c = G.centroid(t), n = G.smoothNormal(t), ext = t.ext > 0.015
    const arch = wl.some(w => { const d = [0, w.c[1] - c[1], w.c[2] - c[2]], l = Math.hypot(d[1], d[2]); return l < w.r * 1.35 && l > 0.01 && (n[1] * d[1] + n[2] * d[2]) / l > 0.5 && Math.abs(c[0]) < Math.abs(w.c[0]) + w.w * 0.65 })
    const under = n[1] < -0.55 && c[1] < 0.3 * H
    if (t.role === 'body') {
      if (!ext) t.tone = 'cabin'
      else if (arch || under) t.tone = 'plastic'
      else if (bt) {
        const s = sample(bt, t), mx = Math.max(...s), mn = Math.min(...s)
        const isRed = s[0] > 60 && s[0] - s[1] > 45 && s[0] - s[2] > 35 && Math.abs(c[2]) > L * 0.4
        if (cfg.second) { if (s[0] > 70 && s[0] - s[1] > 40) t.group = 'paint'; else t.tone = lum(s) > 95 ? cfg.second : lum(s) < 40 ? 'plastic' : 'dark' }
        else if (isRed) t.tone = 'red'
        else if (cfg.forcePaint?.(c, n) || lum(s) > (cfg.paintLum || 95) || (mx - mn > 28 && s[2] > s[0])) t.group = 'paint'
        else t.tone = lum(s) < 40 ? 'plastic' : 'dark'
      } else if (t.ext < 0.24 && Math.abs(c[2]) > L * 0.38 && c[1] < H * 0.48) t.tone = 'plastic'
      else t.group = 'paint'
      if (t.group === 'paint' && t.comp) { const s = t.comp.s, sorted = [...s].sort((a, b) => a - b); if (sorted[2] < 0.05 || (sorted[1] < 0.035 && sorted[2] < 0.8)) { t.group = 'trim'; t.tone = 'plastic' } }
    } else if (t.role === 'detail' && dt) t.tone = ext ? nearestTone(sample(dt, t)) : 'cabin'
    else t.tone = ext ? 'plastic' : 'cabin'
    if (t.caliper) t.tone = 'grey'
    const cb = t.comp
    if (cb && ext && Math.abs(cb.c[0]) > 0.7 && cb.s[0] < 0.025 && Math.max(...cb.s) < 0.32 && c[1] < 0.75 * H && c[1] > 0.25 * H) t.group = 'paint'
    if (cb && (t.role === 'tyre' || t.role === 'border') && Math.abs(cb.c[0]) < 0.05 && cb.s[0] > 0.25 && cb.s[0] < 0.62 && cb.s[1] > 0.07 && cb.s[1] < 0.24) t.tone = 'plate'
    for (const r of cfg.retone || []) if (ext && t.comp && r.test(t.comp, c, n, t)) { t.group = r.group || 'trim'; t.tone = r.tone; t.fixed = true }
  }
  absorb(tris.filter(t => t.role === 'body' && t.ext > 0.015 && !t.fixed), 0.012)
  const before = tris.length
  const badges = tris.filter(t => isBadge(t, L, H, cfg.auto))
  tris = tris.filter(t => !badges.includes(t)).concat(patches(badges.filter(t => !(cfg.openGrille || (cfg.auto && t.comp.s[0] > t.comp.s[1] * 1.7)) || t.comp.c[2] < 0), cfg.auto, tris))
  for (const e of cfg.emblem || []) tris = emblem(tris, e, L)
  for (const [z0, z1, y0, y1] of cfg.drop || []) tris = tris.filter(t => !(t.group !== 'glass' && Math.abs(G.centroid(t)[0]) > 0.6 && (t.comp ? Math.max(...t.comp.s) < 0.45 : true) && t.v.every(v => v.p[2] > z0 && v.p[2] < z1 && v.p[1] > y0 && v.p[1] < y1)))
  for (const r of cfg.regions || []) tris = G.carve(tris, r)
  // lamps that are no glass of their own in the file: outlines seen from behind or from the front, for the left side
  for (const [end, list] of [[-1, cfg.rear], [1, cfg.front]]) for (const q of list || []) for (const s of [1, -1]) {
    const poly = q.length === 3 && !Array.isArray(q[0]) ? Array.from({ length: 16 }, (_, k) => [q[0] + q[2] * Math.cos(k * Math.PI / 8), q[1] + q[2] * Math.sin(k * Math.PI / 8)]) : q
    tris = G.carve(tris, { view: 'front', poly: poly.map(([x, y]) => [x * s, y]), z: end < 0 ? [-9, -L * 0.3] : [L * 0.24, 9], from: ['paint', 'trim'], test: (n, c) => n[2] * end > -0.35, set: { group: end < 0 ? 'lights_rear' : 'lights_front', tone: end < 0 ? 'taillamp' : 'headlamp', fixed: true, ext: 1 } })
  }
  if (cfg.stretch) tris = stretch(tris, wheels, wheelTris, cfg.stretch)
  let info = {}
  if (cfg.parts) {
    ({ tris, info } = cutParts(tris, cfg.parts))
    revealOpen(tris, info)
  }
  tris = tris.filter(t => t.group === 'glass' || t.group.startsWith('lights') || t.fixed || t.inn > 0.012)
  return { cfg, tris, wheels, wheelTris, H, before, flips, parts: info, found, more }
}

// pulls the car apart at a cross-section and extrudes the slice between the halves
function stretch(tris, wheels, wheelTris, { z: [z0, z1], by }) {
  const f = z => (z >= z1 ? z + by / 2 : z <= z0 ? z - by / 2 : -by / 2 + z0 + (z - z0) / (z1 - z0) * (z1 - z0 + by)), P = p => [p[0], p[1], f(p[2])], seen = new Set()
  let out = []
  for (const t of tris) { const [a, b] = G.clip(t, p => p[2] - z1); out.push(...a); for (const q of b) { const [c, d] = G.clip(q, p => p[2] - z0); out.push(...c, ...d) } }
  const S = l => l.map(t => { if (t.comp && !seen.has(t.comp)) { seen.add(t.comp); const c = t.comp; c.mn = P(c.mn); c.mx = P(c.mx); c.c = c.mn.map((a, k) => (a + c.mx[k]) / 2); c.s = c.mn.map((a, k) => c.mx[k] - a) } return { ...t, v: t.v.map(v => G.vert(P(v.p), v.n, v.uv)) } })
  out = S(out)
  for (const k in wheels) { wheelTris[k] = S(wheelTris[k]); wheels[k].c = P(wheels[k].c) }
  return out
}

export function wheelMesh(res, key, rimTone = 'rim') {
  const w = res.wheels[key], out = []
  const comps = G.split(res.wheelTris[key])
  const sgn = w.c[0] > 0 ? 1 : -1
  for (const c of comps) {
    const b = G.bounds(c), R = Math.max(b.s[1], b.s[2]) / 2
    const outerness = (b.c[0] - w.c[0]) * sgn
    for (const t of c) {
      const cc = G.centroid(t), rr = Math.hypot(cc[1] - w.c[1], cc[2] - w.c[2])
      let tone
      if (t.role === 'tyre' || (R > w.r * 0.97 && rr > w.r * 0.72)) tone = 'rubber'
      else tone = R > w.r * 0.55 ? (outerness > -w.w * 0.05 ? rimTone : 'rimdark') : R > w.r * 0.35 ? 'grey' : 'silver'
      out.push({ v: t.v.map(v => G.vert([(v.p[0] - w.c[0]) * sgn, v.p[1] - w.c[1], (v.p[2] - w.c[2]) * sgn], [v.n[0] * sgn, v.n[1], v.n[2] * sgn], v.uv)), tone, group: 'tyre' })
    }
  }
  return out
}

export function toMesh(tris, locked, target, { normalWeight = 0.4, maxError = 0.02, flags = [] } = {}) {
  const map = new Map(), pos = [], nor = [], uv = [], col = [], lock = [], idx = []
  for (const t of tris) {
    const u = t.zone !== undefined ? (t.zone + 0.5) / 8 : t.tone ? toneU(t.tone) : 0, w = t.ch !== undefined ? (t.ch + 0.5) / 32 : 0.5 / 32, flat = t.color || null
    for (const v of t.v) {
      const c = v.c || flat
      const pk = G.posKey(v.p), k = pk + '|' + v.n.map(x => Math.round(x * 50)).join() + '|' + u + '|' + w + '|' + (c ? c.join() : '')
      let i = map.get(k)
      if (i === undefined) { i = map.size; map.set(k, i); pos.push(...v.p.map(x => +x.toFixed(4))); nor.push(...v.n); uv.push(u, w); col.push(...(c || [1, 1, 1])); lock.push(locked && locked.has(pk) ? 1 : 0) }
      idx.push(i)
    }
  }
  const P = new Float32Array(pos), A = new Float32Array(map.size * 4)
  for (let i = 0; i < map.size; i++) { A.set([nor[3 * i], nor[3 * i + 1], nor[3 * i + 2], uv[2 * i] * 40 + uv[2 * i + 1] * 1280], 4 * i) }
  let I = new Uint32Array(idx)
  if (I.length > target * 3) {
    let e = 0.002, best = I
    while (true) {
      const [r] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 4, [normalWeight, normalWeight, normalWeight, 1], new Uint8Array(lock), target * 3, e, flags)
      best = r; if (r.length <= target * 3 * 1.05 || e >= maxError) break; e *= 1.6
    }
    I = best
  }
  const re = new Map(), o = { pos: [], nor: [], uv: [], col: [], idx: [], hasColor: tris.some(t => t.color) }
  for (const i of I) {
    if (!re.has(i)) { re.set(i, re.size); o.pos.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); o.nor.push(nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]); o.uv.push(uv[2 * i], uv[2 * i + 1]); o.col.push(col[3 * i], col[3 * i + 1], col[3 * i + 2]) }
    o.idx.push(re.get(i))
  }
  return o
}
