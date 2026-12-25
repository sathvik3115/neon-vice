// Road graph to junctions, lanes and turns.
import { dist, length, resample, smooth } from './graph.mjs'
import { cell } from './mask.mjs'

const SETBACK = 4.2 // crossing plus stop line, measured from the corner
const at = (pts, s) => { let acc = 0; for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); if (acc + d >= s || i === pts.length - 1) { const t = d ? Math.min(1, (s - acc) / d) : 0; return { p: [0, 1, 2].map(k => pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * t), i } } acc += d } return { p: pts[0], i: 0 } }
export const tangent = (pts, s) => { const L = length(pts), a = at(pts, Math.max(0, s - 1.5)).p, b = at(pts, Math.min(L, s + 1.5)).p, d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[2] - a[2]) / d] }
const toLine = (x, z, pts, lim) => {
  let best = 1e9, acc = 0
  for (let i = 1; i < pts.length && acc < lim; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][2], bx = pts[i][0], bz = pts[i][2], l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2))
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t)); acc += Math.sqrt(l2)
  }
  return best
}

// which edges are one carriageway of a divided road, and which way traffic runs on them
export function markOneWay(g, log) {
  const E = [...g.edges.values()]
  for (const e of E) {
    const L = length(e.pts), step = 8
    // the loop at the end of a cul-de-sac runs anticlockwise
    if (e.a === e.b && L < 130) { let area = 0; e.pts.forEach((p, i) => { const q = e.pts[(i + 1) % e.pts.length]; area += p[0] * q[2] - q[0] * p[2] }); e.oneWay = area < 0 ? 1 : -1; e.loop = 1; continue }
    let left = 0, right = 0, n = 0
    for (let s = 12; s < L - 12; s += step) {
      const p = at(e.pts, s).p, t = tangent(e.pts, s)
      n++
      for (const f of E) {
        if (f === e || f.w > 13 || f.a === f.b) continue
        let hit = 0
        for (let i = 1; i < f.pts.length; i++) {
          const q = f.pts[i], dx = q[0] - p[0], dz = q[2] - p[2], along = dx * t[0] + dz * t[1]
          if (Math.abs(along) > 4 || Math.abs(q[1] - p[1]) > 2) continue
          const side = dx * -t[1] + dz * t[0], gap = Math.abs(side) - (e.w + f.w) / 2
          if (gap < 0.5 || gap > 17) continue
          const u = tangent(f.pts, Math.min(length(f.pts) - 1, i * length(f.pts) / f.pts.length))
          if (Math.abs(u[0] * t[0] + u[1] * t[1]) < 0.94) continue
          hit = side > 0 ? 1 : -1
          break
        }
        if (hit > 0) { right++; break } else if (hit < 0) { left++; break }
      }
    }
    const best = Math.max(left, right)
    if (e.w > 13 || !n || (best * step < 40 && !(L < 75 && best / n > 0.6)) || (best / n < 0.45 && best * step < 130)) { e.oneWay = 0; continue }
    // the other carriageway must be on the driver's left
    e.oneWay = left >= right ? 1 : -1
    log('one-way', e.id, Math.round(L) + 'm', (best / n).toFixed(2), Math.round(e.pts[0][0]), Math.round(e.pts[0][2]), Math.round(e.pts.at(-1)[0]), Math.round(e.pts.at(-1)[2]), 'dir', e.oneWay)
  }
}

// a gap in a median with no side street is not a junction
export function dropMedianGaps(g, log) {
  let n = 0
  const out = (e, v) => { const p = g.from(e, v), i = Math.min(p.length - 1, 6), d = dist(p[0], p[i]) || 1; return [(p[i][0] - p[0][0]) / d, (p[i][2] - p[0][2]) / d, p] }
  // four one-way arms and nothing else: join each arm to the one that carries on in the same direction
  const split = (arms, link) => {
    const A = arms.map(({ e, v }) => ({ e, v, d: out(e, v) }))
    let best = null
    for (const [i, j, k, l] of [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]]) {
      const flow = (p, q) => {
        const inn = (x) => (x.e.oneWay > 0) === (x.e.b === x.v), u = p.d, w = q.d
        if (inn(p) === inn(q)) return -9
        const side = (w[2][3] ? [w[2][3][0] - u[2][3][0], w[2][3][2] - u[2][3][2]] : [0, 0]), sl = Math.hypot(...side) || 1
        return -(u[0] * w[0] + u[1] * w[1]) - (side[0] * u[0] + side[1] * u[1]) / sl
      }
      const s = flow(A[i], A[j]) + flow(A[k], A[l])
      if (!best || s > best.s) best = { s, pairs: [[A[i], A[j]], [A[k], A[l]]] }
    }
    if (best.s < 2.6) return false
    if (link) g.drop(link)
    for (const [p, q] of best.pairs) {
      const cut = (x) => { let i = 0, s = 0; while (i < x.d[2].length - 3 && s < 9) { s += dist(x.d[2][i], x.d[2][i + 1]); i++ } return x.d[2].slice(i) }
      const P = cut(p), Q = cut(q), far = (x) => x.e.a === x.v ? x.e.b : x.e.a
      const na = far(p), nb = far(q)
      g.drop(p.e); g.drop(q.e)
      for (const m of [na, nb]) g.nodes.set(m.id, m)
      g.edge(na, nb, resample([...[...P].reverse(), ...Q], 2))
    }
    n++
    return true
  }
  for (const v of [...g.nodes.values()]) if (v.e.size === 4 && [...v.e].every(e => e.oneWay && e.a !== e.b) && split([...v.e].map(e => ({ e, v })))) log('median gap', Math.round(v.x), Math.round(v.z))
  for (const e of [...g.edges.values()]) {
    if (e.oneWay || length(e.pts) > 32 || !g.edges.has(e.id) || e.a === e.b) continue
    const ends = [e.a, e.b].map(v => [...v.e].filter(o => o !== e))
    if (ends.some(l => l.length !== 2 || l.some(o => !o.oneWay))) continue
    if (split([...ends[0].map(o => ({ e: o, v: e.a })), ...ends[1].map(o => ({ e: o, v: e.b }))], e)) log('median gap', Math.round(e.a.x), Math.round(e.a.z))
  }
  return n
}

export function junctions(g, log) {
  const parent = new Map([...g.nodes.values()].map(n => [n, n]))
  const find = (n) => { while (parent.get(n) !== n) n = parent.get(n); return n }
  const edges = new Set(g.edges.values())
  const trims = () => {
    const at_ = new Map()
    for (const e of edges) for (const [n, end] of [[e.a, 0], [e.b, 1]]) { const j = find(n); if (!at_.has(j)) at_.set(j, []); at_.get(j).push({ e, end, pts: end ? [...e.pts].reverse() : e.pts }) }
    for (const list of at_.values()) for (const a of list) {
      const L = length(a.pts)
      let s = 0
      if (list.length > 1) for (s = 0; s < L * 0.9; s += 0.5) {
        const p = at(a.pts, s).p, t = tangent(a.pts, s), h = a.e.w / 2
        let ok = true
        for (const b of list) {
          if (b === a) continue
          // the two sides of a divided road start from one point where the median ends
          if (a.e.oneWay && b.e.oneWay) { const u = tangent(a.pts, 12), v = tangent(b.pts, 12); if (u[0] * v[0] + u[1] * v[1] > 0.7) continue }
          const need = b.e.w / 2 + 0.5
          for (const k of [-h, 0, h]) if (toLine(p[0] - t[1] * k, p[2] + t[0] * k, b.pts, 60) < need) { ok = false; break }
          if (!ok) break
        }
        if (ok) break
      }
      a.trim = list.length > 1 ? s + SETBACK : 0
      a.e.trim ??= [0, 0]; a.e.trim[a.end] = a.trim
    }
    return at_
  }
  const need = (e) => e.oneWay ? 3 : 8
  for (let round = 0; round < 12; round++) {
    trims()
    let worst = null
    for (const e of edges) { const a = find(e.a), b = find(e.b), room = length(e.pts) - e.trim[0] - e.trim[1]; if (a !== b && room < need(e) && (!worst || room < worst.room)) worst = { e, room, a, b } }
    if (!worst) break
    // merge every short link in one go
    for (const e of [...edges]) { const a = find(e.a), b = find(e.b), room = length(e.pts) - e.trim[0] - e.trim[1]; if (a !== b && room < need(e) && g.deg(e.a) > 1 && g.deg(e.b) > 1) { parent.set(a, b); edges.delete(e); log('merge', Math.round(length(e.pts)) + 'm w' + e.w.toFixed(0), 'one', e.oneWay, 'trim', e.trim.map(v => v.toFixed(0)).join('+'), 'to', Math.round(e.pts.at(-1)[0]), Math.round(e.pts.at(-1)[2]), 'from', Math.round(e.pts[0][0]), Math.round(e.pts[0][2])) } }
    for (const e of [...edges]) if (find(e.a) === find(e.b) && length(e.pts) < 70) edges.delete(e)
  }
  const at_ = trims()
  return { list: at_, edges }
}

const bezier = (p0, d0, p3, d1, k) => {
  const D = dist(p0, p3), c1 = [p0[0] + d0[0] * D * k, p0[2] + d0[1] * D * k], c2 = [p3[0] - d1[0] * D * k, p3[2] - d1[1] * D * k]
  const n = Math.max(4, Math.ceil(D / 1.5)), out = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t
    out.push([a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0], p0[1] + (p3[1] - p0[1]) * t, a * p0[2] + b * c1[1] + c * c2[1] + d * p3[2]])
  }
  return out
}

// drop points that a straight line already explains
export function thin(pts, tol) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
  const rec = (a, b) => {
    let w = -1, wd = tol
    for (let i = a + 1; i < b; i++) {
      const A = pts[a], B = pts[b], l = dist(A, B) || 1, t = dist(A, pts[i]) / l
      const d = Math.abs((B[0] - A[0]) * (pts[i][2] - A[2]) - (B[2] - A[2]) * (pts[i][0] - A[0])) / l
      const dy = Math.abs(A[1] + (B[1] - A[1]) * t - pts[i][1]) * 0.6
      if (Math.max(d, dy) > wd) { wd = Math.max(d, dy); w = i }
    }
    if (w > 0) { keep[w] = 1; rec(a, w); rec(w, b) } else if (dist(pts[a], pts[b]) > 45 && b - a > 1) { const m = (a + b) >> 1; keep[m] = 1; rec(a, m); rec(m, b) }
  }
  rec(0, pts.length - 1)
  return pts.filter((_, i) => keep[i])
}

export function buildLanes({ list, edges }, M, log, check) {
  const jid = new Map(), J = [], E = [], lanes = []
  for (const [n, ap] of list) {
    if (!ap.length) continue
    const j = { id: J.length, ap: [], x: 0, y: 0, z: 0 }
    jid.set(n, j); J.push(j)
  }
  const heightAt = (p) => { const c = cell(p[0], p[2]); return c >= 0 && M.m[c] && Math.abs(M.y[c] - p[1]) < 0.9 ? M.y[c] : p[1] }
  const jOf = new Map()
  for (const [n, ap] of list) for (const a of ap) jOf.set(a.e.id + ':' + a.end, jid.get(n))
  for (const e of edges) {
    const L = length(e.pts), s0 = e.trim[0], s1 = L - e.trim[1]
    if (s1 - s0 < 2.5) { log('too short', e.id, L.toFixed(0), Math.round(e.pts[0][0]), Math.round(e.pts[0][2])); continue }
    // centre line between the stop lines
    const mid = []
    for (let s = s0; s < s1; s += 3) mid.push(at(e.pts, s).p)
    mid.push(at(e.pts, s1).p)
    let c = smooth(resample(mid, 3), 10)
    const half = e.w / 2, one = e.oneWay
    const nl = e.loop ? 1 : one ? (e.w > 14.5 ? 3 : 2) : e.w >= 14.5 ? 2 : 1
    const park = !one && e.w >= 18.5 ? 1 : 0
    const rec = { id: E.length, j: [jOf.get(e.id + ':0').id, jOf.get(e.id + ':1').id], w: +e.w.toFixed(1), park, one: one ? 1 : 0, len: Math.round(length(c)), lanes: [], pts: c, src: e, ap: [-1, -1] }
    rec.lim = nl >= 2 && !one ? 16 : one ? 17 : rec.len < 60 ? 9 : 12.5
    E.push(rec)
    for (const dir of one ? [one] : [1, -1]) {
      const line = dir > 0 ? c : [...c].reverse()
      const lw = one ? (e.w - 1) / nl : nl === 1 ? 0 : Math.min(3.7, (half - (park ? 2.75 : 0.5)) / nl)
      for (let k = 0; k < nl; k++) {
        const off = one ? (k - (nl - 1) / 2) * lw : nl === 1 ? Math.min(1.95, half * 0.44) : lw * (k + 0.5) + 0.25
        let p = line.map((v, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], d = dist(a, b) || 1; const tx = (b[0] - a[0]) / d, tz = (b[2] - a[2]) / d; const q = [v[0] - tz * off, v[1], v[2] + tx * off]; q[1] = heightAt(q); return q })
        p = smooth(p, 2)
        const l = { id: lanes.length, e: rec.id, dir, k, n: nl, pts: p, j: dir > 0 ? rec.j[1] : rec.j[0], from: dir > 0 ? rec.j[0] : rec.j[1], next: [], lim: rec.lim }
        lanes.push(l); rec.lanes.push(l.id)
      }
    }
  }
  // approaches: one per edge end, with heading of traffic driving in
  for (const e of E) for (const end of [0, 1]) {
    const j = J[e.j[end]], pts = end ? e.pts : [...e.pts].reverse(), t = tangent(pts, length(pts))
    const inn = e.lanes.filter(id => lanes[id].j === j.id && (e.j[0] !== e.j[1] || (lanes[id].dir > 0) === !!end))
    e.ap[end] = j.ap.length
    const p = pts.at(-1)
    j.ap.push({ e: e.id, end, x: p[0], y: p[1], z: p[2], yaw: Math.atan2(t[0], t[1]), w: e.w, in: inn, lanesOut: e.lanes.filter(id => !inn.includes(id) && lanes[id].from === j.id) })
  }
  for (const j of J) { for (const a of j.ap) { j.x += a.x / j.ap.length; j.y += a.y / j.ap.length; j.z += a.z / j.ap.length } }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  const inMask = (x, z) => { const c = cell(x, z); return c >= 0 && M.m[c] === 1 }
  const roadCount = lanes.length
  let bad = 0
  for (const j of J) {
    for (const a of j.ap) for (const id of a.in) {
      const L = lanes[id], cand = []
      for (const b of j.ap) if (b !== a) for (const o of b.lanesOut) {
        const O = lanes[o]
        const d0 = tangent(L.pts, length(L.pts)), d1 = tangent(O.pts, 0)
        const p0 = L.pts.at(-1), p3 = O.pts[0]
        const turn = wrap(Math.atan2(d1[0], d1[1]) - Math.atan2(d0[0], d0[1])) // + is left
        const ahead = (p3[0] - p0[0]) * d0[0] + (p3[2] - p0[2]) * d0[1]
        if (Math.abs(turn) > 2.7 || ahead < 1 || (Math.abs(turn) > 0.8 && dist(p0, p3) < 5)) continue
        cand.push({ O, turn, kind: turn > 0.6 ? 'L' : turn < -0.6 ? 'R' : 'S', p0, d0, p3, d1, edge: b.e })
      }
      const kinds = new Set(cand.map(c => c.kind))
      for (const c of cand) {
        const last = L.k === L.n - 1, first = L.k === 0
        if (c.kind === 'R' && (!last || c.O.k !== c.O.n - 1)) continue
        if (c.kind === 'L' && (!first || (c.O.k !== 0 && L.n > 1))) continue
        if (c.kind === 'S') {
          if (L.n === c.O.n ? c.O.k !== L.k : L.n > c.O.n ? c.O.k !== Math.min(L.k, c.O.n - 1) : false) continue
        }
        let best = null
        for (const k of Math.abs(c.turn) < 0.6 ? [0.34] : [0.39, 0.46, 0.32, 0.54]) {
          const pts = bezier(c.p0, c.d0, c.p3, c.d1, k)
          let off = 0
          for (let i = 1; i < pts.length - 1; i++) { const t = tangent(pts, length(pts.slice(0, i + 1))); for (const s of [-1.15, 0, 1.15]) if (!inMask(pts[i][0] - t[1] * s, pts[i][2] + t[0] * s)) off++ }
          if (!best || off < best.off) best = { off, pts, n: pts.length * 3 }
          if (!off) break
        }
        best.pts.forEach(p => { p[1] = heightAt(p) })
        const T = { id: lanes.length, turn: c.kind, ang: c.turn, pts: smooth(best.pts, 1), j: j.id, from: j.id, next: [c.O.id], lim: 12.5, prev: L.id, ap: j.ap.indexOf(a), off: best.off / best.n }
        if (T.off > 0.12) { bad++; T.bad = true }
        lanes.push(T); L.next.push(T.id)
      }
      if (!L.next.length && kinds.size) log('lane without turn', id, [...kinds].join(''), Math.round(L.pts.at(-1)[0]), Math.round(L.pts.at(-1)[2]))
    }
  }
  // dead ends: turn round if there is any room, but ambient traffic does not go there
  for (const j of J) if (j.ap.length === 1) {
    const a = j.ap[0]
    j.dead = 1
    for (const id of a.in) {
      const L = lanes[id], o = a.lanesOut[a.lanesOut.length - 1], O = lanes[o]
      const p0 = L.pts.at(-1), p3 = O.pts[0], d0 = tangent(L.pts, length(L.pts)), l = [d0[1], -d0[0]], w = 4.2
      const q = (f, s) => [(p0[0] + p3[0]) / 2 + d0[0] * f + l[0] * s, p0[1], (p0[2] + p3[2]) / 2 + d0[1] * f + l[1] * s]
      const pts = smooth(resample([p0, q(3, -w), q(6, -w * 0.8), q(8, 0), q(6, w * 0.8), q(3, w), p3], 1.5), 4)
      const T = { id: lanes.length, turn: 'U', ang: Math.PI, pts, j: j.id, from: j.id, next: [O.id], lim: 5, prev: L.id, ap: 0, dead: 1 }
      lanes.push(T); L.next.push(T.id)
    }
  }
  check({ lanes })
  for (const l of lanes) if (l.wall > 0.6 || l.hole) l.dead = 1
  const beside = (l) => l.turn ? [] : E[l.e].lanes.filter(i => lanes[i].dir === l.dir && Math.abs(lanes[i].k - l.k) === 1)
  // a lane is dead if every way out of it ends in a cul-de-sac; repeat until nothing changes
  for (let again = true; again;) {
    again = false
    for (const l of lanes) if (!l.dead && [...l.next, ...beside(l)].every(n => lanes[n].dead)) { l.dead = 1; again = true }
  }
  // a junction needs lights when big roads meet, and marks which approaches have priority otherwise
  for (const j of J) {
    const ap = j.ap, arms = new Set(ap.map(a => a.e)).size
    let best = null
    for (const a of ap) for (const b of ap) if (a !== b) { const d = Math.abs(wrap(a.yaw - b.yaw)), s = (a.w + b.w) + d * 6; if (d > 2.2 && (!best || s > best.s)) best = { s, a, b } }
    const axis = best ? best.a.yaw : ap[0].yaw
    for (const a of ap) { const d = Math.abs(Math.sin(a.yaw - axis)); a.phase = d < 0.6 ? 0 : 1; a.pri = best && (a === best.a || a === best.b) ? 1 : 0 }
    const wide = ap.filter(a => a.w >= 15).length, pair = ap.filter(a => E[a.e].one).length
    const live = ap.filter(a => a.in.some(id => !lanes[id].dead)).length
    const crosses = ap.some(a => a.phase === 0 && a.in.length) && ap.some(a => a.phase === 1 && a.in.length)
    j.lit = crosses && live >= 3 && (ap.length >= 4 || wide >= 2 || pair >= 2) ? 1 : 0
    // a divided road counts as one priority road
    if (pair) for (const a of ap) if (E[a.e].one) a.pri = 1
  }
  // pedestrian crossings just behind each stop line
  const crossings = []
  for (const j of J) if (j.ap.length >= 3 && j.ap.some(a => !E[a.e].one)) j.ap.forEach((a, i) => { if (a.w <= 26 && E[a.e].lim < 17.5) crossings.push({ j: j.id, ap: i, x: a.x + Math.sin(a.yaw) * 1.9, y: a.y, z: a.z + Math.cos(a.yaw) * 1.9, yaw: a.yaw, w: a.w }) })
  log('lanes', roadCount, 'turns', lanes.length - roadCount, 'turns leaving the road', bad)
  return { J, E, lanes, crossings }
}
