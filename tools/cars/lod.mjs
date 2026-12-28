import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { MeshoptSimplifier } from 'meshoptimizer'
import { CH } from './lamps.mjs'
import { toneU } from './palette.mjs'
import * as G from './geo.mjs'

// Distance levels: one opaque mesh per level. uv.x is the palette tone, uv.y the channel (paint, lamp or glass zone).
export const LOD_TRIS = { lod1: { paint: 2300, glass: 170, lamps: 260, mark: 420, trim: 650 }, lod2: { paint: 420, glass: 60, lamps: 60, mark: 60, trim: 110 } }
const kindOf = t => (t.ch === CH.paint ? 'paint' : t.ch === CH.tinted ? 'mark' : t.ch >= CH.glass ? 'glass' : t.ch > 0 ? 'lamps' : t.mark ? 'mark' : 'trim')

const wheelDisc = (c, r, w, n, extra, hub = 'grey', turn = 1) => {
  const out = [], s = (Math.sign(c[0]) || 1) * turn, P = (k, rr, x) => [c[0] + s * x, c[1] + rr * Math.cos(k * 2 * Math.PI / n), c[2] + rr * Math.sin(k * 2 * Math.PI / n)]
  const tri = (a, b, d, m, tone) => { let v = [a, b, d]; const f = G.norm(G.cross(G.sub(b, a), G.sub(d, a))); const flip = G.dot(f, m) < 0; if (flip) v = [a, d, b]; out.push({ v: v.map(p => G.vert(p, m)), tone, ch: 0, ...extra }) }
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) * 2 * Math.PI / n, m = [0, Math.cos(a), Math.sin(a)]
    tri(P(k, r, w / 2), P(k + 1, r, w / 2), P(k + 1, r, -w / 2), m, 'rubber'); tri(P(k, r, w / 2), P(k + 1, r, -w / 2), P(k, r, -w / 2), m, 'rubber')
    if (n > 8) { tri(P(k, r, w / 2), P(k + 1, r, w / 2), P(k + 1, r * 0.66, w / 2), [s, 0, 0], 'rubber'); tri(P(k, r, w / 2), P(k + 1, r * 0.66, w / 2), P(k, r * 0.66, w / 2), [s, 0, 0], 'rubber') }
    if (k > 0 && k < n - 1) tri(P(0, r * (n > 8 ? 0.66 : 1), w / 2 - 0.005), P(k, r * (n > 8 ? 0.66 : 1), w / 2 - 0.005), P(k + 1, r * (n > 8 ? 0.66 : 1), w / 2 - 0.005), [s, 0, 0], n > 8 ? hub : 'dark')
  }
  return out
}

// each material is thinned on its own so that windows and lamps never lose out to panels
function reduce(tris, targets, far, keep, limit, prune, mid, joined) {
  const out = new Map()
  // joined: paint and what borders on it are thinned as one sheet
  for (const kind of joined ? ['paint', 'glass', 'lamps'] : ['paint', 'glass', 'lamps', 'mark', 'trim']) {
    const l = tris.filter(t => kindOf(t) === kind || (joined && kind === 'paint' && ['mark', 'trim'].includes(kindOf(t))))
    if (!l.length) continue
    for (const { part, mesh: m } of thin(l, joined && kind === 'paint' ? targets.paint + targets.trim + targets.mark : targets[kind], far, kind === 'trim' && keep ? 'mark' : kind, limit, (prune && kind === 'trim') || (joined === 'light' && kind === 'paint') || undefined, prune, mid)) {
      if (!out.has(part)) out.set(part, { pos: [], nor: [], uv: [], idx: [] })
      const o = out.get(part), b = o.pos.length / 3
      for (const k of ['pos', 'nor', 'uv']) for (const x of m[k]) o[k].push(x)
      for (const i of m.idx) o.idx.push(i + b)
    }
  }
  return [...out].map(([part, mesh]) => ({ part, mesh }))
}

function thin(tris, target, far, kind, limit = 0.4, prune = kind === 'trim', loose = false, mid = 0) {
  const map = new Map(), pos = [], att = [], meta = [], idx = []
  const parts = [...new Set(tris.map(t => t.part || ''))].sort()
  for (const t of tris) {
    const u = toneU(t.tone), w = (t.ch + 0.5) / 32, p = parts.indexOf(t.part || '')
    for (const v of t.v) {
      const n = v.n, k = G.posKey(v.p) + '|' + n.map(x => Math.round(x * (far ? 1.2 : loose ? 0.7 : 2))).join() + '|' + u + '|' + w + '|' + p
      let i = map.get(k)
      if (i === undefined) { i = map.size; map.set(k, i); pos.push(...v.p); att.push(...n, u * 25, w * 60, p * 2); meta.push([n, u, w, p]) }
      idx.push(i)
    }
  }
  const P = new Float32Array(pos), A = new Float32Array(att), k = far ? 0.12 : 0.3
  let I = new Uint32Array(idx), flat = false
  if (I.length > target * 3) {
    let e = 0.01, best = I
    while (true) {
      best = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 6, [k, k, k, far ? 0.4 : 1, far ? 0.4 : 1, 0.2], null, target * 3, e, prune ? ['Prune'] : [])[0]
      if (best.length <= target * 3 * 1.08 || e > (far ? limit : mid || (kind === 'trim' || prune ? 0.12 : 0.05))) break
      e *= 1.5
    }
    I = best
    // hundreds of loose pieces do not get simpler one by one: melted together they do
    if (far && loose && I.length > target * 3 * 1.4) { flat = true; I = MeshoptSimplifier.simplifySloppy(I, P, 3, null, target * 3, 0.1)[0] }
  }
  const out = new Map(parts.map(p => [p, { re: new Map(), pos: [], nor: [], uv: [], idx: [] }]))
  for (let t = 0; t < I.length; t += 3) {
    const o = out.get(parts[meta[I[t]][3]])
    if (flat) { // one tone per triangle, whatever melted together
      for (let j = 0; j < 3; j++) { const i = I[t + j]; o.idx.push(o.pos.length / 3); o.re.set('f' + o.idx.length, 0); o.pos.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); o.nor.push(...meta[i][0]); o.uv.push(meta[I[t]][1], meta[I[t]][2]) }
      continue
    }
    for (let j = 0; j < 3; j++) {
      const i = I[t + j]
      if (!o.re.has(i)) { o.re.set(i, o.re.size); o.pos.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); o.nor.push(...meta[i][0]); o.uv.push(meta[i][1], meta[i][2]) }
      o.idx.push(o.re.get(i))
    }
  }
  return [...out].filter(([, o]) => o.idx.length).map(([part, o]) => ({ part, mesh: { pos: o.pos, nor: o.nor, uv: o.uv, idx: o.idx } }))
}

// clean shell around the body: rings of rays towards the centre line, coloured by what each cell sees
function hull(src, { stations = 15, half = 8 } = {}) {
  const solid = src.filter(t => kindOf(t) !== 'lamps' && !(t.comp && Math.max(...t.comp.s) < 0.62)).map(t => (['silver', 'chrome', 'checker', 'plate', 'grey'].includes(t.tone) && t.ch === 0 ? { ...t, tone: 'white', ch: CH.paint } : t)), B = G.bounds(solid)
  const pos = new Float32Array(solid.length * 9)
  solid.forEach((t, i) => t.v.forEach((v, j) => pos.set(v.p, i * 9 + j * 3)))
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const order = new MeshBVH(g, { indirect: true }), ray = new THREE.Ray()
  const hit = (z, a, cy) => { const d = [Math.sin(a), -Math.cos(a)]; ray.origin.set(d[0] * 4, cy + d[1] * 4, z); ray.direction.set(-d[0], -d[1], 0); const h = order.raycastFirst(ray, THREE.DoubleSide); return h && h.distance < 4 ? { p: [h.point.x, h.point.y, z], t: solid[h.faceIndex] } : null }
  const zs = Array.from({ length: stations }, (_, i) => { const u = i / (stations - 1) * 2 - 1, e = Math.sign(u) * (1 - (1 - Math.abs(u)) ** 1.25); return B.c[2] + e * (B.s[2] / 2 - 0.03) })
  const angle = j => Math.PI * (0.13 + 0.87 * j / half), rings = [], cys = []
  for (const z of zs) {
    let top = -1e9, low = 1e9
    for (let k = 0; k < 7; k++) for (const s of [1, -1]) { ray.origin.set(0.12 * k, s > 0 ? 6 : -3, z); ray.direction.set(0, -s, 0); const h = order.raycastFirst(ray, THREE.DoubleSide); if (h) { top = Math.max(top, h.point.y); low = Math.min(low, h.point.y) } }
    if (top < low) { top = B.mx[1]; low = B.mn[1] }
    const cy = low + (top - low) * 0.42, r = []
    for (let j = 0; j <= half; j++) r.push(hit(z, angle(j), cy)?.p || [0.02, cy, z])
    rings.push(r); cys.push(cy)
  }
  const out = [], face = (a, b, c, d, t) => {
    for (const f of [[a, b, c], [a, c, d]]) { const n = G.cross(G.sub(f[1], f[0]), G.sub(f[2], f[0])); if (G.len(n) < 1e-5) continue; const N = G.norm(n); out.push({ v: f.map(p => G.vert(p, N)), tone: t.tone, ch: t.ch, part: t.part }) }
  }
  const M = p => [-p[0], p[1], p[2]], none = { tone: 'plastic', ch: 0 }
  for (let i = 0; i < stations - 1; i++) for (let j = 0; j < half; j++) {
    const a = rings[i][j], b = rings[i][j + 1], c = rings[i + 1][j + 1], d = rings[i + 1][j]
    const zc = (zs[i] + zs[i + 1]) / 2, ac = (angle(j) + angle(j + 1)) / 2, cy = (cys[i] + cys[i + 1]) / 2
    const votes = new Map()
    for (const [u, v] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { const h = hit(zc + u * (zs[i + 1] - zs[i]), ac + v * (angle(1) - angle(0)), cy); if (h) { const k = h.t.tone + h.t.ch; const o = votes.get(k) || { n: 0, t: h.t }; o.n += h.t.ch > 0 && h.t.ch < 15 ? 2 : 1; votes.set(k, o) } }
    const t = [...votes.values()].sort((x, y) => y.n - x.n)[0]?.t || none, m = { ...t, ch: mirrorCh(t.ch) }
    face(a, b, c, d, { ...t, part: undefined }); face(M(a), M(d), M(c), M(b), { ...m, part: undefined })
  }
  for (const [i, s] of [[0, -1], [stations - 1, 1]]) {
    const r = rings[i], loop = [...r, ...r.slice(1, -1).reverse().map(M)], c = [0, cys[i], zs[i]]
    loop.forEach((p, k) => { const q = loop[(k + 1) % loop.length]; face(...(s > 0 ? [p, q] : [q, p]), c, c, none) })
  }
  return smoothed(out)
}
// one small box per lamp channel, pushed clear of the hull
function lampFaces(src) {
  const by = new Map(), out = []
  for (const t of src) if (kindOf(t) === 'lamps') { if (!by.has(t.ch)) by.set(t.ch, []); by.get(t.ch).push(t) }
  for (const [ch, l] of by) {
    if (ch === CH.rvl || ch === CH.rvr) continue
    const b = G.bounds(l), end = ch <= CH.irr || ch === CH.brake, dir = Math.sign(b.c[2]) || 1
    const s = b.s.map((x, i) => Math.max(x, i === 2 && end ? 0.04 : 0.08)), c = [...b.c]
    if (end) {
      let a = 0; const m = [0, 0]
      for (const t of l) { const w = G.len(G.areaVec(t)), q = G.centroid(t); a += w; m[0] += q[0] * w; m[1] += q[1] * w }
      if (ch !== CH.brake) for (const [i, lim] of [[0, 0.34], [1, 0.2]]) if (s[i] > lim) { s[i] = lim; c[i] = m[i] / a }
      s[2] = Math.min(s[2], 0.16); c[2] = (dir > 0 ? b.mx[2] : b.mn[2]) + dir * (0.05 - s[2] / 2) }
    out.push(...G.box(c, s, { tone: l[0].tone, ch }))
  }
  return out
}
const PAIR = { 1: 2, 3: 4, 5: 6, 7: 8, 9: 10, 18: 19 }
const mirrorCh = c => PAIR[c] ?? +(Object.entries(PAIR).find(([, v]) => v === c)?.[0] ?? c)
function smoothed(tris) {
  const acc = new Map()
  for (const t of tris) { const a = G.areaVec(t); for (const v of t.v) { const k = G.posKey(v.p); (acc.get(k) || acc.set(k, []).get(k)).push(a) } }
  for (const t of tris) { const f = G.norm(G.areaVec(t)); t.v = t.v.map(v => { let n = [0, 0, 0]; for (const a of acc.get(G.posKey(v.p))) if (G.dot(G.norm(a), f) > 0.55) n = n.map((x, i) => x + a[i]); return G.vert(v.p, G.norm(n)) }) }
  return tris
}
function plain(tris) {
  const o = { pos: [], nor: [], uv: [], idx: [] }, map = new Map()
  for (const t of tris) for (const v of t.v) {
    const u = toneU(t.tone), w = (t.ch + 0.5) / 32, k = G.posKey(v.p) + v.n.map(x => x.toFixed(2)) + u + '|' + w
    let i = map.get(k)
    if (i === undefined) { i = map.size; map.set(k, i); o.pos.push(...v.p); o.nor.push(...v.n); o.uv.push(u, w) }
    o.idx.push(i)
  }
  return o
}

export function lodMeshes(cfg, tris, nodes, def) {
  const list = [], src = []
  for (const t of tris) {
    if (t.cover || t.group === 'decal' || t.jamb || t.lining || t.bay || t.late || (t.ext !== undefined && t.ext < 0.03 && !(cfg.wide && G.len(G.areaVec(t)) > 0.5)) || t.near === 0) continue
    const c = { v: t.v, part: t.part, comp: t.comp, mark: t.mark, letter: t.mark && t.stay }
    if (t.sill) { const n = G.smoothNormal(t); c.tone = 'glass'; c.ch = CH.glass + (Math.abs(n[0]) > 0.55 ? (n[0] > 0 ? 2 : 3) : n[2] > 0 ? 0 : 1) } else if (t.far && t.far !== 'paint') { c.tone = t.far; c.ch = CH.tinted; c.mark = 1 } else if (t.group === 'paint') { const dark = t.color && t.color[0] < 0.2; c.tone = dark && !t.far ? 'plastic' : 'white'; c.ch = dark && !t.far ? 0 : CH.paint } else if (t.group === 'glass') { c.tone = 'glass'; c.ch = CH.glass + (t.zone ?? 4) } else { c.tone = t.tone; c.ch = t.ch || 0 }
    src.push(c)
  }
  const covers = tris.filter(t => t.cover).map(t => ({ v: t.v, tone: t.group === 'paint' ? 'white' : t.tone, ch: t.group === 'paint' ? CH.paint : 0 })) // small sheets over the place of a badge would vanish in thinning
  const extra = (cfg.lodExtra || []).map(t => t.group === 'paint' ? { v: t.v, tone: 'white', ch: CH.paint, comp: t.comp } : { v: t.v, tone: t.tone, ch: t.ch || 0, comp: t.comp })
  const bike = cfg.kind === 'bike'
  const paint = G.bounds(tris.filter(t => t.group === 'paint' && !t.part || t.group === 'glass')), gl = tris.filter(t => t.group === 'glass')
  const core = []
  if ((cfg.kind || 'car') === 'car' && gl.length) {
    const g = G.bounds(gl), y0 = paint.mn[1] + 0.12
    const zf = paint.mx[2] - 0.3, nose = tris.filter(t => t.group === 'paint' && Math.abs(G.centroid(t)[0]) < 0.35 && Math.abs(G.centroid(t)[2] - zf) < 0.25)
    if (nose.length) { const top = Math.min(...nose.filter(t => G.centroid(t)[1] > paint.c[1] * 0.75).map(t => Math.min(...t.v.map(v => v.p[1])))) - 0.03, lo = paint.mn[1] + 0.08; if (top > lo && top < 9) core.push(...G.box([0, (top + lo) / 2, zf], [paint.s[0] * 0.72, top - lo, 0.02], { tone: 'plastic', ch: 0 })) }
    core.push(...G.box([0, (y0 + g.mn[1]) / 2, g.c[2]], [paint.s[0] * 0.66, g.mn[1] - y0, g.s[2] * 0.72], { tone: 'cabin', ch: 0 }))
  }
  for (const [name, big, far] of [['lod1', bike ? 0.06 : 0.12, false], ['lod2', cfg.prune ? 0.17 : 0.22, true]]) {
    let body = src.filter(t => (!t.comp || Math.max(...t.comp.s) > big || t.ch) && !(far && t.letter))
    if (far) body = body.map(t => (t.ch === 0 && ['silver', 'chrome', 'grey', 'dark', 'cabin'].includes(t.tone) ? { ...t, tone: ['silver', 'chrome'].includes(t.tone) ? 'silver' : 'plastic' } : t))
    const wheels = []
    for (const nd of nodes) {
      if (!nd.name.startsWith('wheel_')) continue
      const p = def.quad ? nd.pos : def.wheels[nd.name.slice(6)] || nd.pos, m = nd.items[0].mesh.pos
      let r = 0, w0 = 1e9, w1 = -1e9
      for (let i = 0; i < m.length; i += 3) { r = Math.max(r, Math.hypot(m[i + 1], m[i + 2])); w0 = Math.min(w0, m[i]); w1 = Math.max(w1, m[i]) }
      for (const x of bike && !def.quad ? [1e-6, -1e-6] : [p[0] + (nd.rotY ? -1 : 1) * (w0 + w1) / 2]) wheels.push(...wheelDisc([x, p[1], p[2]], r, w1 - w0, far ? 7 : 12, {}, bike && !cfg.prune ? 'dark' : 'grey'))
    }
    if (def.quad) for (const nd of nodes) if (nd.name.startsWith('wheel_')) { const p = nd.pos, r = p[1]; wheels.push(...wheelDisc(p, r * 1.02, 0.2, far ? 7 : 12, {}, 'dark', -1)) }
    if (bike && far && (!cfg.prune || cfg.src.plate)) {
      const h = nodes.find(n => n.name === 'steer').pos, a = def.wheels.f, N = [0, 0.5, 0.86], P = (p, x) => G.vert([x, p[1], p[2] + 0.02], N), q = [[P(h, -0.1), P(a, -0.1), P(a, 0.1)], [P(h, -0.1), P(a, 0.1), P(h, 0.1)]]
      for (const v of q) wheels.push({ v, tone: 'silver', ch: 0 }, { v: [v[0], v[2], v[1]].map(p => G.vert(p.p, [0, -0.5, -0.86])), tone: 'grey', ch: 0 })
    }
    const target = { ...LOD_TRIS[name], ...cfg.lodTris?.[name] }
    if (far && (cfg.far || 'hull') === 'hull') { list.push({ part: '', group: name, mesh: plain([...hull([...body, ...extra], cfg.hull), ...wheels, ...lampFaces(src)]) }); continue }
    const pool = [...body, ...extra.filter(t => !t.comp || Math.max(...t.comp.s) > (far ? cfg.prune ? 0.12 : 0.2 : 0.05) || t.ch)]
    const all = reduce(!far && cfg.pre ? cfg.pre(pool) : pool, target, far, bike, cfg.farError, cfg.prune || undefined, cfg.midError, !far && !!(cfg.auto || cfg.neat) && (cfg.light ? 'light' : true))
    const shell = all.find(m => m.part === '') || (all.push({ part: '', mesh: { pos: [], nor: [], uv: [], idx: [] } }), all[all.length - 1])
    for (const t of [...wheels, ...core, ...covers]) for (const v of t.v) { shell.mesh.idx.push(shell.mesh.pos.length / 3); shell.mesh.pos.push(...v.p); shell.mesh.nor.push(...v.n); shell.mesh.uv.push(toneU(t.tone), (t.ch + 0.5) / 32) }
    for (const m of all) list.push({ part: m.part, group: name, mesh: m.mesh })
  }
  return { list }
}
