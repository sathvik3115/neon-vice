import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import * as G from './geo.mjs'

const AX = { side: [2, 1, 0], front: [0, 1, 2], top: [0, 2, 1] }
const inPoly = (poly, a, b) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const p = poly[i], q = poly[j]; if ((p[1] > b) !== (q[1] > b) && a < (q[0] - p[0]) * (b - p[1]) / (q[1] - p[1]) + p[0]) c = !c }
  return c
}
const segHit = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0 }

// splits triangles along any simple polygon; triangles away from the outline stay whole
export function cutPoly(tris, view, poly, accept, mark) {
  const [a, b] = AX[view], P = v => [v.p[a], v.p[b]]
  const ears = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(...p)), []).map(f => f.map(i => poly[i]))
  const out = []
  for (const t of tris) {
    if (!accept(t)) { out.push(t); continue }
    const q = t.v.map(P), ins = q.map(p => inPoly(poly, ...p))
    let cross = ins[0] !== ins[1] || ins[1] !== ins[2]
    if (!cross) for (let i = 0; i < 3 && !cross; i++) for (let j = 0; j < poly.length && !cross; j++) cross = segHit(q[i], q[(i + 1) % 3], poly[j], poly[(j + 1) % poly.length])
    if (!cross) { out.push(ins[0] ? mark(t) : t); continue }
    let rest = [t]
    for (const e of ears) {
      const s = Math.sign((e[1][0] - e[0][0]) * (e[2][1] - e[0][1]) - (e[2][0] - e[0][0]) * (e[1][1] - e[0][1])), next = []
      for (const r of rest) {
        let cur = [r]
        for (let i = 0; i < 3 && cur.length; i++) {
          const p = e[i], o = e[(i + 1) % 3], dx = o[0] - p[0], dy = o[1] - p[1], l = Math.hypot(dx, dy), d = x => s * (dx * (x[b] - p[1]) - dy * (x[a] - p[0])) / l
          const keep = []
          for (const c of cur) { const [i1, o1] = G.clip(c, d); keep.push(...i1); next.push(...o1) }
          cur = keep
        }
        for (const c of cur) out.push(mark(c))
      }
      rest = next
    }
    out.push(...rest)
  }
  return out.filter(t => G.len(G.areaVec(t)) > 1e-8)
}

const F2 = o => fixed(o)
const fixed = o => ({ fixed: true, ext: 1, inn: 1, role: 'fixed', ...o })
function quad(a, b, c, d, face, extra) {
  const n = G.norm(G.cross(G.sub(b, a), G.sub(d, a))), s = G.dot(n, face) < 0, N = s ? n.map(x => -x) : n
  const V = [a, b, c, d].map(p => G.vert(p, N)), T = s ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]]
  return T.map(f => ({ v: f.map(i => V[i]), ...extra }))
}

function outline(poly, step) {
  const out = []
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); for (let k = 0; k < n; k++) out.push(G.mix([...p, 0], [...q, 0], k / n).slice(0, 2)) })
  return out
}

// follows the part's cut edge in 3D: outline points lifted onto the skin
function rim(skin, view, poly, step = 0.14) {
  const [a, b, d] = AX[view], pts = [], edges = new Map()
  for (const t of skin) { const k = t.v.map(v => G.posKey(v.p)); for (let j = 0; j < 3; j++) { const e = [k[j], k[(j + 1) % 3]].sort().join('|'), h = edges.get(e); if (h) h.n++; else edges.set(e, { n: 1, p: t.v[j].p, q: t.v[(j + 1) % 3].p }) } }
  for (const e of edges.values()) if (e.n === 1) for (let k = 0; k <= 4; k++) pts.push(G.mix(e.p, e.q, k / 4))
  return outline(poly, step).map(o => {
    let best = null, bd = 0.06
    for (const p of pts) { const l = Math.hypot(p[a] - o[0], p[b] - o[1]); if (l < bd) { bd = l; best = p } }
    if (!best) return null
    const r = []; r[a] = o[0]; r[b] = o[1]; r[d] = best[d]
    return r
  })
}

function rimWalls(R, dir, centre, extra, inward) {
  const out = []
  for (let i = 0; i < R.length; i++) {
    const p = R[i], q = R[(i + 1) % R.length]
    if (!p || !q || G.len(G.sub(p, q)) > 0.4) continue
    const m = G.mix(p, q, 0.5), dp = dir(p), dq = dir(q), away = G.sub(m, centre)
    out.push(...quad(p, q, G.mix(q, dq, 1), G.mix(p, dp, 1), inward ? away.map(x => -x) : away, extra))
  }
  return out
}

function innerSkin(skin, shift, extra) {
  return skin.map(t => { const v = [t.v[0], t.v[2], t.v[1]].map(v => G.vert(shift(v.p, v.n), v.n.map(x => -x))); return { v, ...extra } })
}

function engine(c, s, extra) {
  const lid = process.env.PALETTE === '30' ? 'red' : 'iron' // the files from before stay as they are
  const T = (o, d, tone) => G.box([c[0] + o[0] * s[0], c[1] + o[1] * s[1], c[2] + o[2] * s[2]], [d[0] * s[0], d[1] * s[1], d[2] * s[2]], { ...extra, tone })
  return [...T([0, 0, 0], [0.52, 0.62, 0.62], 'grey'), ...T([0, 0.4, 0], [0.3, 0.22, 0.5], 'silver'), ...T([0.2, 0.36, 0], [0.09, 0.16, 0.54], lid), ...T([-0.2, 0.36, 0], [0.09, 0.16, 0.54], lid),
    ...T([0.37, 0.05, -0.18], [0.16, 0.42, 0.3], 'plastic'), ...T([-0.37, 0.1, 0.12], [0.17, 0.34, 0.24], 'chrome'), ...T([0, 0.05, 0.42], [0.72, 0.6, 0.08], 'plastic')]
}

export function cutParts(tris, defs, { narrow = false, least = 0.55 } = {}) {
  const info = {}
  // narrow: a box inside is nowhere wider than the skin around it
  const room = (most, y0, y1, z0, z1) => {
    if (!narrow) return most
    const bins = new Map()
    for (const t of tris) if ((t.group === 'paint' || t.group.startsWith('lights') || t.group === 'glass') && !t.fixed) { const y = t.v.map(v => v.p[1]); if (Math.min(...y) > y1 || Math.max(...y) < y0) continue; for (const v of [G.centroid(t), ...t.v.map(v => v.p)]) if (v[2] > z0 - 0.02 && v[2] < z1 && v[1] > y0 && v[1] < y1) { const k = Math.round(v[2] / 0.12) + ',' + Math.round(v[1] / 0.15); bins.set(k, Math.max(bins.get(k) || 0, Math.abs(v[0]))) } }
    return Math.max(most * least, Math.min(most, ...[...bins.values()].map(x => x - 0.035)))
  }
  const partOf = []
  for (const [key, def] of Object.entries(defs)) for (const side of def.kind === 'door' ? def.sides || [1, -1] : [0]) {
    const name = side ? key + (side > 0 ? 'l' : 'r') : key
    partOf.push([name, def, side])
  }
  for (const [name, def, side] of partOf) {
    const { view, poly } = def, [a, b] = AX[view], pb = { a: [Math.min(...poly.map(p => p[0])), Math.max(...poly.map(p => p[0]))], b: [Math.min(...poly.map(p => p[1])), Math.max(...poly.map(p => p[1]))] }
    let deep = () => true
    if (def.kind === 'door') {
      const bins = new Map(), bin = y => Math.round(y / 0.06)
      for (const t of tris) if (t.group === 'paint' || t.group === 'glass') { const c = G.centroid(t); if (c[0] * side > 0 && inPoly(poly, c[2], c[1]) && !(t.comp && t.comp.s[2] < 0.5)) { const k = bin(c[1]); bins.set(k, [...(bins.get(k) || []), c[0] * side]) } }
      const sk = new Map([...bins].map(([k, l]) => [k, l.sort((x, y) => x - y)[Math.floor(l.length * 0.6)]]))
      const at = y => { for (let d = 0; d < 12; d++) for (const s of [d, -d]) { const v = sk.get(bin(y) + s); if (v != null) return v } return 0.8 }
      deep = t => { const c = G.centroid(t); return c[0] * side > at(c[1]) - (def.depth || 0.14) }
    } else if (def.kind === 'bonnet' || view === 'top') {
      const cell = new Map(), key = (x, z) => Math.round(x / 0.1) + ',' + Math.round(z / 0.1)
      for (const t of tris) if (t.role === 'body' && t.ext > 0.015 && G.smoothNormal(t)[1] > 0.1) for (const p of [G.centroid(t), ...t.v.map(v => v.p)]) { const k = key(p[0], p[2]); cell.set(k, Math.max(cell.get(k) ?? -9, p[1])) }
      const top = (x, z) => { let m = -9; for (const i of [-0.1, 0, 0.1]) for (const j of [-0.1, 0, 0.1]) m = Math.max(m, cell.get(key(x + i, z + j)) ?? -9); return m }
      deep = t => { const c = G.centroid(t); if (c[1] < top(c[0], c[2]) - 0.16) return false; return (t.role !== 'body' && t.role !== 'glass') ? t.ext > 0.05 && G.smoothNormal(t)[1] > 0.1 && c[1] > 0.4 : t.ext > 0.015 && G.smoothNormal(t)[1] > 0.12 }
    } else deep = t => { const c = G.centroid(t); return c[2] < def.z[1] + 0.3 && (def.hatch || t.ext > 0.015) }
    const from = t => !t.part && !t.stay && !t.group.startsWith('lights') && (t.group !== 'glass' || def.kind === 'door' || def.hatch || def.glass)
    const small = t => t.comp && Math.max(...t.comp.s) < 0.62 && (def.kind !== 'boot' || t.comp.c[2] < def.z?.[1] || !def.z)
    for (const t of tris) if (from(t) && small(t) && t.group !== 'glass' && (side === 0 || t.comp.c[0] * side > 0.5) && deep(t) && !t.done) { t.part = inPoly(poly, t.comp.c[a], t.comp.c[b]) && (def.kind !== 'bonnet' || t.comp.mn[2] > pb.b[0] + (Math.abs(t.comp.c[0]) < 0.5 ? 0.16 : 0.3)) ? name : undefined; if (!t.part && !def.hatch) t.near = true }
    const accept = t => from(t) && !small(t) && deep(t) && (side === 0 || t.v[0].p[0] * side > 0.2)
    if (def.z) {
      const pre = []
      for (const t of tris) if (accept(t)) { const [i, o] = G.clip(t, p => def.z[1] - p[2]); pre.push(...i, ...o.map(x => ({ ...x, skip: name }))) } else pre.push(t)
      tris = pre
    }
    tris = cutPoly(tris, view, poly, t => accept(t) && t.skip !== name, t => ({ ...t, part: name }))

    const mine = tris.filter(t => t.part === name), skin = mine.filter(t => t.ext > 0.015 && t.role !== 'detail' && !(t.comp && small(t)))
    if (!skin.length) throw new Error(`${name}: nothing inside its outline`)
    const B = G.bounds(skin), C = B.c, R = rim(skin.filter(t => t.group !== 'glass'), view, poly)
    const paint = skin.filter(t => t.group === 'paint'), P = o => fixed({ part: name, ...o }), F = o => fixed(o)
    let pivot, axis, angle = def.open * Math.PI / 180, bay
    if (def.kind === 'door') {
      const inw = p => [p[0] - side * (p[1] > B.mn[1] + (B.s[1] * 0.62) ? 0.045 : 0.1), p[1], p[2]]
      tris.push(...rimWalls(R, inw, C, P({ group: 'paint', jamb: 1 }), false), ...rimWalls(R, inw, C, F({ group: 'paint', jamb: 1 }), true))
      tris.push(...innerSkin(paint, p => [p[0] - side * 0.07, p[1], p[2]], P({ group: 'trim', tone: 'cabin', lining: 1 })))
      const front = Math.max(...poly.filter(p => p[1] < B.mn[1] + B.s[1] * 0.6).map(p => p[0]))
      pivot = def.pivot ? [side * (B.s[0] / 2 + Math.abs(C[0]) - 0.05), def.pivot[1], def.pivot[0]] : [side * (Math.max(...skin.map(t => side * G.centroid(t)[0])) - 0.04), B.mn[1] + B.s[1] * 0.4, front - 0.03]
      axis = def.axis === 'x' ? [1, 0, 0] : [0, 1, 0]
      if (def.axis !== 'x') angle *= -side
    } else {
      tris.push(...innerSkin(paint, (p, n) => [p[0] * 0.985, p[1] - n[1] * 0.03, p[2] - n[2] * 0.03], P({ group: 'trim', tone: 'dark', lining: 1 })))
      if (def.kind === 'bonnet' || view === 'top') {
        const isEngine = (def.bay || 'engine') === 'engine', floor = B.mn[1] - (isEngine ? 0.22 : 0.18), tone = isEngine ? 'plastic' : 'cabin'
        const inset = p => [p[0] * 0.97, p[1] - 0.012, C[2] + (p[2] - C[2]) * 0.97], ring = R.map((p, i) => p || (() => { const o = outline(poly, 0.14)[i]; return [o[0], B.mn[1], o[1]] })()).map(inset)
        tris.push(...rimWalls(ring, p => [p[0], floor, p[2]], C, F({ group: 'trim', tone, bay: 1 }), true))
        const small = poly.map(([x, z]) => [x * 0.93, C[2] + (z - C[2]) * 0.93])
        tris = tris.filter(t => { if (t.part || t.fixed || t.group.startsWith('lights') || t.group === 'glass' || (narrow && t.role === 'body' && t.ext > 0.06)) return true; const c = G.centroid(t); return !(c[1] > floor + 0.01 && inPoly(small, c[0], c[2]) && t.v.every(v => Math.abs(v.p[0]) < B.s[0] * 0.6)) })
        const cz = [0, floor, C[2]]
        ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; tris.push(...quad([p[0], floor, p[2]], [q[0], floor, q[2]], cz, cz, [0, 1, 0], F({ group: 'trim', tone, bay: 1 })).filter(t => G.len(G.areaVec(t)) > 1e-6)) })
        tris.push(...rimWalls(R, p => [p[0], p[1] - 0.03, p[2]], C, P({ group: 'paint', jamb: 1 }), false))
        const top = Math.min(...ring.map(p => p[1])) - 0.03
        if (isEngine) { bay = [0, (floor + top) / 2 + 0.02, C[2]]; tris.push(...engine([0, floor + 0.14, C[2]], [B.s[0] * 0.78, 0.26, B.s[2] * 0.66], F({ group: 'trim', bay: 1 }))) }
        const front = def.hinge === 'front'
        pivot = def.pivot || [0, 0, front ? B.mx[2] : B.mn[2]]
        if (!def.pivot) { const near = skin.flatMap(t => t.v.map(v => v.p)).filter(p => Math.abs(p[2] - pivot[2]) < 0.1); pivot[1] = near.reduce((s, p) => s + p[1], 0) / near.length }
        axis = [1, 0, 0]; angle *= view === 'top' && def.kind === 'boot' ? 1 : front ? 1 : -1
      } else {
        pivot = def.pivot; axis = [1, 0, 0]
        if (def.hatch && !def.bare) {
          const y = B.mn[1] - 0.015, z0 = B.mn[2] + 0.1, z1 = def.z[1] + 0.35, w = room(B.s[0] / 2 + 0.12, y - 0.04, y + 0.36, z0, z1)
          for (const [a, b, c, d, n] of [[[-w, y, z0], [w, y, z0], [w, y - 0.02, z1], [-w, y - 0.02, z1], [0, 1, 0]], [[-w, y, z1], [w, y, z1], [w * 0.92, y + 0.36, z1 + 0.1], [-w * 0.92, y + 0.36, z1 + 0.1], [0, 0, -1]]]) tris.push(...quad(a, b, c, d, n, F({ group: 'trim', tone: 'cabin', bay: 1 })))
        }
        if (!def.hatch) {
          tris = tris.filter(t => { if (t.part || t.fixed || t.group.startsWith('lights') || t.group === 'glass' || (narrow && t.role === 'body' && t.ext > 0.06)) return true; const c = G.centroid(t); return !(Math.abs(c[0]) < B.s[0] * 0.42 && c[1] > B.mn[1] - 0.1 && c[2] > B.mn[2] + 0.1 && c[2] < def.z[1] - 0.03) })
          const isEngine = def.bay === 'engine', tone = isEngine ? 'plastic' : 'cabin', w = room(B.s[0] / 2 * 0.86, B.mn[1] - 0.12, pivot[1], B.mn[2] + 0.1, def.z[1]), z0 = B.mn[2] + 0.1, z1 = def.z[1] - 0.02, y0 = B.mn[1] - 0.12, y1 = pivot[1] - 0.05, yr = B.mn[1] - 0.01
          const q = (p, face) => tris.push(...quad(...p, face, F({ group: 'trim', tone, bay: 1 })))
          q([[-w, y0, z0], [w, y0, z0], [w, y0, z1], [-w, y0, z1]], [0, 1, 0])
          q([[-w, y0, z1], [w, y0, z1], [w, y1, z1], [-w, y1, z1]], [0, 0, -1])
          for (const s of [1, -1]) q([[s * w, y0, z0], [s * w, y0, z1], [s * w, y1, z1], [s * w, yr + 0.1, z0]], [-s, 0, 0])
          q([[-w, y0, z0], [w, y0, z0], [w, yr, z0], [-w, yr, z0]], [0, 0, 1])
          if (isEngine) { bay = [0, y0 + 0.15, (z0 + z1) / 2]; tris.push(...engine(bay, [w * 1.7, 0.24, (z1 - z0) * 0.8], F({ group: 'trim', bay: 1 }))) }
        }
      }
    }
    info[name] = { pivot, axis, angle, ...(bay ? { bay } : {}) }
  }
  const doors = partOf.filter(([, d, side]) => d.kind === 'door' && side > 0)
  if (doors.length) {
    const pts = doors.flatMap(([, d]) => d.poly), y = Math.min(...pts.map(p => p[1])) + 0.02, low = pts.filter(p => p[1] < y + 0.35)
    const z1 = Math.max(...low.map(p => p[0])) + 0.12, z0 = Math.min(...low.map(p => p[0])) - 0.12, outer = Math.abs(info[doors[0][0]].pivot[0]) - 0.02
    let w = outer
    if (narrow) { // no wider than the sill at any place along the doors
      const bins = new Map()
      for (const t of tris) if (t.group === 'paint' && !t.fixed) { const c = G.centroid(t), lo = Math.min(...t.v.map(v => v.p[1])), hi = Math.max(...t.v.map(v => v.p[1])); if (lo > y + 0.1 || hi < y - 0.02) continue; for (const v of [c, ...t.v.map(v => v.p)]) if (v[2] > z0 && v[2] < z1) { const k = Math.round(v[2] / 0.2); bins.set(k, Math.max(bins.get(k) || 0, Math.abs(v[0]))) } }
      w = Math.max(0.5, Math.min(outer, ...[...bins.values()].map(x => x - 0.03)))
    }
    const T = o => F2({ group: 'trim', tone: 'cabin', bay: 1, ...o })
    tris.push(...quad([-w, y, z0], [w, y, z0], [w, y, z1], [-w, y, z1], [0, 1, 0], T()), ...quad([-w, y, z1], [w, y, z1], [w, y + 0.42, z1 + 0.06], [-w, y + 0.42, z1 + 0.06], [0, 0, -1], T()), ...quad([-w, y, z0], [w, y, z0], [w, y + 0.3, z0 - 0.05], [-w, y + 0.3, z0 - 0.05], [0, 0, 1], T()), ...G.box([0, y + 0.07, (z0 + z1) / 2], [0.2, 0.14, z1 - z0 - 0.1], T({ tone: 'dark' })))
  }
  // loose slivers left by the cuts
  const drop = new Set()
  for (const name of [undefined, ...Object.keys(info)]) for (const c of G.split(tris.filter(t => t.part === name && !t.fixed && t.group !== 'glass' && !t.group.startsWith('lights')))) {
    if (c[0].comp && c.length === c[0].compTris) continue
    const area = c.reduce((s, t) => s + G.len(G.areaVec(t)) / 2, 0), long = narrow ? Math.hypot(...G.bounds(c).s) : 0
    if (area < (name ? 0.014 : 0.0035) && (!narrow || area / long < 0.006)) for (const t of c) drop.add(t) // narrow: only what is a splinter
  }
  return { tris: tris.filter(t => !drop.has(t)), info }
}

// keeps faces that only show once a part is open
export function revealOpen(tris, info) {
  const N = 40, dirs = Array.from({ length: N }, (_, i) => { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)] })
  const bvh = list => { const p = new Float32Array(list.length * 9); list.forEach((t, i) => t.v.forEach((v, j) => p.set(v.p, i * 9 + j * 3))); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return new MeshBVH(g) }
  const ray = new THREE.Ray()
  for (const set of [undefined, ...Object.keys(info)]) {
    const mine = tris.filter(t => t.part === set), solid = mine.filter(t => t.group !== 'glass')
    if (!solid.length) continue
    const tree = bvh(solid)
    const see = (t, s) => { const n = G.norm(G.areaVec(t)).map(x => x * s), c = G.centroid(t); let k = 0, m = 0; ray.origin.set(c[0] + n[0] * 0.006, c[1] + n[1] * 0.006, c[2] + n[2] * 0.006); for (const d of dirs) { if (G.dot(d, n) < 0.08 || d[1] < -0.35) continue; m++; ray.direction.set(...d); if (!tree.raycastFirst(ray, THREE.DoubleSide)) k++ } return m ? k / m : 0 }
    for (const t of mine) {
      if (t.inn > 0.012 || t.fixed || t.group === 'glass') continue
      const f = see(t, 1), b = see(t, -1)
      if (Math.max(f, b) < 0.12) continue
      if (b > f * 1.5) t.v = [t.v[0], t.v[2], t.v[1]].map(v => G.vert(v.p, v.n.map(x => -x), v.uv))
      t.inn = 1; t.late = true
    }
  }
}
