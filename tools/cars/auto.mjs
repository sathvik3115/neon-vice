// Finds the shut lines of a car of assets-rr by itself. Every panel of these bodies is a piece of its own in the file, and panels
// meet in sharp grooves; so triangles are joined over soft edges and shared vertices only, the panels for doors, bonnet and boot are
// picked by place, and their outlines go to parts.mjs in the form of parts.config.mjs. cfg.auto: { doors: 2 | 4, mid: true (engine
// behind the seats), hatch, no: ['boot'], seeds: { door_f: [[z, y]], door_r, bonnet: [[x, z]], boot: [[x, y]] }, open: {} }
import fs from 'node:fs'
import sharp from 'sharp'
import * as G from './geo.mjs'

const S = 200 // points a metre
const VIEW = { side: [2, 1, 0], top: [0, 2, 1], rear: [0, 1, 2] }

export function panels(tris, soft = 38, near = 250) {
  const N = tris.map(t => G.norm(G.areaVec(t))), edges = new Map(), up = tris.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, lim = Math.cos(soft * Math.PI / 180)
  const q = p => Math.round(p[0] * 2500) + ',' + Math.round(p[1] * 2500) + ',' + Math.round(p[2] * 2500)
  tris.forEach((t, i) => { const k = t.v.map(v => q(v.p)); for (let j = 0; j < 3; j++) { const a = k[j], b = k[(j + 1) % 3], e = a < b ? a + '|' + b : b + '|' + a, x = t.vi[j], y = t.vi[(j + 1) % 3]; if (a === b) continue; (edges.get(e) || edges.set(e, []).get(e)).push([i, Math.min(x, y), Math.max(x, y)]) } })
  for (const l of edges.values()) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
    const [i, x, y] = l[a], [j, u, w] = l[b]
    if (Math.abs(G.dot(N[i], N[j])) > lim && ((x === u && y === w) || Math.abs(tris[i].k - tris[j].k) < near)) up[find(i)] = find(j)
  }
  return tris.map((_, i) => find(i))
}

function canvas(view, lo, hi) {
  const [a, b, d] = VIEW[view], w = Math.ceil((hi[a] - lo[a]) * S) + 20, h = Math.ceil((hi[b] - lo[b]) * S) + 20
  return { a, b, d, w, h, x: p => (p[a] - lo[a]) * S + 10, y: p => (p[b] - lo[b]) * S + 10, back: (x, y) => [(x - 10) / S + lo[a], (y - 10) / S + lo[b]] }
}
function fill(C, t, put) {
  const X = t.v.map(v => C.x(v.p)), Y = t.v.map(v => C.y(v.p)), D = t.v.map(v => v.p[C.d]), A = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])
  if (Math.abs(A) < 0.01) return
  for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(C.h - 1, Math.ceil(Math.max(...Y))); y++) for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(C.w - 1, Math.ceil(Math.max(...X))); x++) {
    const p = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / A, q = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / A
    if (p > -0.02 && q > -0.02 && p + q < 1.02) put(y * C.w + x, D[0] + p * (D[1] - D[0]) + q * (D[2] - D[0]))
  }
}
const grow = (m, w, h, r, on = 1) => { // square brush, in two strokes
  for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = m.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (o[y * w + x] === on) for (let k = -r; k <= r; k++) { const X = x + k * dx, Y = y + k * dy; if (X >= 0 && Y >= 0 && X < w && Y < h) m[Y * w + X] = on } }
  return m
}
function solid(m, w, h) { // largest piece without holes
  const lab = new Int32Array(w * h), size = [0]
  const flood = (s, v, id) => { const st = [s]; let n = 0; lab[s] = id; while (st.length) { const p = st.pop(), x = p % w; n++; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && !lab[q] && m[q] === v) { lab[q] = id; st.push(q) } } return n }
  for (let i = 0; i < w * h; i++) if (m[i] === 1 && !lab[i]) { size.push(0); size[size.length - 1] = flood(i, 1, size.length - 1) }
  const best = size.indexOf(Math.max(...size)), o = new Uint8Array(w * h).fill(1); for (let i = 0; i < w * h; i++) m[i] = lab[i] === best && best ? 1 : 0
  lab.fill(0); flood(0, 0, 1); for (let i = 0; i < w * h; i++) if (lab[i] === 1) o[i] = 0
  return o
}
function contour(m, w, h, tol) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x], K = (x, y) => y * 5000 + x, next = new Map(), add = (p, q) => (next.get(p) || next.set(p, []).get(p)).push(q)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) { if (!at(x, y - 1)) add(K(x, y), K(x + 1, y)); if (!at(x + 1, y)) add(K(x + 1, y), K(x + 1, y + 1)); if (!at(x, y + 1)) add(K(x + 1, y + 1), K(x, y + 1)); if (!at(x - 1, y)) add(K(x, y + 1), K(x, y)) }
  let best = []
  while (next.size) { const s = next.keys().next().value, l = []; let p = s; do { l.push([p % 5000 - 0.5, Math.floor(p / 5000) - 0.5]); const n = next.get(p), r = n.pop(); if (!n.length) next.delete(p); p = r } while (p !== s && next.has(p)); if (l.length > best.length) best = l }
  const thin = (l, i, j, out) => { let d = 0, n = -1; const [ax, ay] = l[i], [bx, by] = l[j], L = Math.hypot(bx - ax, by - ay) || 1; for (let c = i + 1; c < j; c++) { const e = Math.abs((bx - ax) * (l[c][1] - ay) - (by - ay) * (l[c][0] - ax)) / L; if (e > d) { d = e; n = c } } if (d > tol) { thin(l, i, n, out); thin(l, n, j, out) } else out.push(l[j]) }
  const far = best.reduce((b, p, i) => (Math.hypot(p[0] - best[0][0], p[1] - best[0][1]) > Math.hypot(best[b][0] - best[0][0], best[b][1] - best[0][1]) ? i : b), 0), out = [best[0]], q = [...best, best[0]]
  thin(q, 0, far, out); thin(q, far, q.length - 1, out); out.pop()
  return out
}

export function autoParts(cfg, body, glass, wheels, H) {
  const A = cfg.auto, lab = panels(body, A.soft, A.near), all = G.bounds(body), lo = all.mn, hi = all.mx, views = {}, info = {}, area = {}, box = {}
  body.forEach((t, i) => { const l = lab[i], b = box[l] ??= { mn: [9, 9, 9], mx: [-9, -9, -9] }; area[l] = (area[l] || 0) + G.len(G.areaVec(t)) / 2; for (const v of t.v) for (let k = 0; k < 3; k++) { b.mn[k] = Math.min(b.mn[k], v.p[k]); b.mx[k] = Math.max(b.mx[k], v.p[k]) } })
  for (const [v, sg] of [['side', 1], ['top', 1], ['rear', -1]]) {
    const C = canvas(v, lo, hi), Z = new Float32Array(C.w * C.h).fill(-1e9), I = new Int32Array(C.w * C.h).fill(-1)
    body.forEach((t, i) => fill(C, t, (p, d) => { if (d * sg > Z[p]) { Z[p] = d * sg; I[p] = lab[i] } }))
    const seen = {}; for (const l of I) if (l >= 0) seen[l] = (seen[l] || 0) + 1 / S / S
    views[v] = { C, I, seen, at: (p, q) => { const x = Math.round((p - lo[C.a]) * S + 10), y = Math.round((q - lo[C.b]) * S + 10); return x < 0 || y < 0 || x >= C.w || y >= C.h ? -1 : I[y * C.w + x] } }
  }
  const mid = b => b.mn.map((x, k) => (x + b.mx[k]) / 2), size = b => b.mx.map((x, k) => x - b.mn[k]), zf = wheels.fl.c[2], zr = wheels.rl.c[2], wr = wheels.fl.r
  const mask = (view, labels, extra = [], close = 3, out = 1, zone = null) => {
    const C = views[view].C, m = new Uint8Array(C.w * C.h), set = new Set(labels), side = view === 'side'
    body.forEach((t, i) => { if (set.has(lab[i]) && (!side || G.centroid(t)[0] > 0)) fill(C, t, p => { m[p] = 1 }) })
    for (const t of extra) if (!side || G.centroid(t)[0] > 0) fill(C, t, p => { if (zone) { const z = C.back(p % C.w, 0)[0]; if (z < zone[0] || z > zone[1]) return } m[p] = 1 })
    if (!side) for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) { const [px] = C.back(x, 0), o = Math.round(C.x([-px, 0, 0])); if (m[y * C.w + x] && o >= 0 && o < C.w) m[y * C.w + o] = 1 }
    grow(m, C.w, C.h, close); for (let i = 0; i < m.length; i++) m[i] ^= 1; grow(m, C.w, C.h, close - out); for (let i = 0; i < m.length; i++) m[i] ^= 1
    const poly = contour(solid(m, C.w, C.h), C.w, C.h, 1.6).map(([x, y]) => C.back(x, y).map(q => +q.toFixed(4)))
    return poly
  }
  const seeds = (n, v) => A.seeds?.[n]?.map(([p, q]) => views[v].at(p, q)).filter(l => l >= 0)
  const out = {}, skip = new Set(A.no || []), panes = [...new Set(glass.map(t => t.comp))].filter(Boolean)
  // ---- doors: panels between the wheels, from the front
  const side = Object.keys(views.side.seen).map(Number).filter(l => views.side.seen[l] > 0.16 && box[l].mx[2] < zf - wr * 0.35 && box[l].mn[2] > zr - wr * 0.55 && size(box[l])[1] > 0.3 && size(box[l])[2] > 0.45 && size(box[l])[2] < 1.9).sort((a, b) => mid(box[b])[2] - mid(box[a])[2])
  const doorF = seeds('door_f', 'side') || side.filter(l => size(box[l])[2] > (A.doors === 4 ? 0.7 : 0.8)).slice(0, 1)
  const door = (labels, name) => {
    const b = G.bounds(body.filter((t, i) => labels.includes(lab[i]) && G.centroid(t)[0] > 0)), belt = b.mx[1]
    const win = panes.filter(c => c.c[0] > 0.25 && c.s[2] > 0.18 && (A.doors === 4 ? c.mx[2] > b.mn[2] + 0.2 && c.mn[2] < b.mx[2] - 0.2 : c.c[2] > b.mn[2] - 0.12 && c.c[2] < b.mx[2] + 0.1) && c.c[1] > belt - 0.15 && c.s[0] < 0.6)
    out[name] = { kind: 'door', view: 'side', poly: mask('side', labels, glass.filter(t => win.includes(t.comp)), 5, 1, A.doors === 4 ? (name === 'door_f' ? [b.mn[2] + 0.02, 9] : [-9, info.door_f.mn[2] - 0.01]) : null), open: 66, ...(A.scissor ? { axis: 'x', pivot: [b.mx[2] - 0.08, b.c[1]], open: 60 } : {}), ...A.open?.[name] }
    info[name] = b
  }
  if (doorF.length && !skip.has('door_f')) door(doorF, 'door_f')
  if (A.doors === 4 && out.door_f && !skip.has('door_r')) { const f = info.door_f, r = seeds('door_r', 'side') || side.filter(l => !doorF.includes(l) && mid(box[l])[2] < f.c[2] - 0.4 && box[l].mx[2] < f.mn[2] + 0.25).slice(0, 1); if (r.length) door(r, 'door_r') }
  // ---- lids seen from above
  const lids = (from, to) => { const l = Object.keys(views.top.seen).map(Number).filter(l => views.top.seen[l] > 0.1 && mid(box[l])[2] > from && mid(box[l])[2] < to && Math.abs(mid(box[l])[0]) < 0.5 && size(box[l])[2] > 0.35 && size(box[l])[2] < 2.1).sort((a, b) => views.top.seen[b] - views.top.seen[a]); if (!l.length) return []; const m = box[l[0]]; return l.filter(k => Math.min(box[k].mx[2], m.mx[2]) - Math.max(box[k].mn[2], m.mn[2]) > 0.6 * Math.max(size(box[k])[2], size(m)[2])) }
  const nose = glass.filter(t => t.comp && Math.abs(t.comp.c[0]) < 0.1 && t.comp.s[0] > 0.7 && t.comp.c[2] > 0).reduce((z, t) => Math.max(z, t.comp.mx[2]), 0.6)
  if (!skip.has('bonnet')) {
    const l = seeds('bonnet', 'top') || lids(nose + 0.12, hi[2] - 0.15)
    if (l.length) { out.bonnet = { kind: 'bonnet', view: 'top', poly: mask('top', l, [], 5, 1), open: 52, ...(A.mid ? { bay: 'boot' } : {}), ...A.open?.bonnet }; info.bonnet = G.bounds(body.filter((t, i) => l.includes(lab[i]))) }
  }
  if (!skip.has('boot')) {
    if (A.mid || A.lid) {
      const l = seeds('boot', 'top') || lids(zr - 0.75, zr + 0.75)
      if (l.length) { const b = G.bounds(body.filter((t, i) => l.includes(lab[i]))), top = body.filter((t, i) => l.includes(lab[i])).flatMap(t => t.v.map(v => v.p)).filter(p => p[2] > b.mx[2] - 0.12); out.boot = { kind: 'boot', view: 'top', poly: mask('top', l, [], 5, 1), pivot: [0, Math.max(...top.map(p => p[1])) + 0.01, b.mx[2]], open: 45, glass: true, ...(A.mid ? { bay: 'engine' } : {}), ...A.open?.boot }; info.boot = b }
    } else {
      const R = views.rear, c = Object.keys(R.seen).map(Number).filter(l => R.seen[l] > 0.08 && Math.abs(mid(box[l])[0]) < 0.08 && size(box[l])[0] > 0.6 && box[l].mx[2] < zr + 0.35 && mid(box[l])[1] > 0.38 * H && size(box[l])[1] > 0.12).sort((a, b) => R.seen[b] - R.seen[a])
      const l = seeds('boot', 'rear') || c.slice(0, 1)
      if (l.length) {
        const mine = body.filter((t, i) => l.includes(lab[i])), b = G.bounds(mine), hatch = A.hatch ?? b.mx[1] > 0.88 * H, back = hatch ? glass.filter(t => t.comp && Math.abs(t.comp.c[0]) < 0.1 && t.comp.c[2] < 0 && t.comp.mn[1] > b.mn[1] - 0.05 && t.comp.s[0] > 0.6) : [], B = back.length ? G.bounds([...mine, ...back]) : b
        const edge = [...mine, ...back].flatMap(t => t.v.map(v => v.p)).filter(p => p[2] > B.mx[2] - 0.05 && Math.abs(p[0]) < 0.4), y = edge.length ? Math.max(...edge.map(p => p[1])) : B.mx[1]
        out.boot = { kind: 'boot', view: 'front', poly: mask('rear', l, back, 5, 1), z: [-9, B.mx[2] + 0.004], pivot: [0, y - 0.02, B.mx[2] - 0.01], open: hatch ? 70 : 60, ...(hatch ? { hatch: true } : {}), ...A.open?.boot }; info.boot = B
      }
    }
  }
  return { parts: out, info, views, lab }
}

// the panels in colour with the outlines found, front to the right: side, top, rear
export async function autoPicture(file, { parts, views }, title) {
  const K = 0.5, lay = [], hue = l => { const h = Math.imul(l + 7, 0x9e3779b1) >>> 0; return [90 + (h & 127), 90 + ((h >> 8) & 127), 90 + ((h >> 16) & 127)] }
  for (const v of ['side', 'top', 'rear']) {
    const { C, I } = views[v], turn = v === 'top', w = Math.round((turn ? C.h : C.w) * K), h = Math.round((turn ? C.w : C.h) * K), d = Buffer.alloc(w * h * 3, 238)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = Math.round((turn ? y : x) / K), Y = Math.round((turn ? x : h - 1 - y) / K), l = I[Y * C.w + X]; if (l >= 0) d.set(hue(l), 3 * (y * w + x)) }
    const P = Object.entries(parts).filter(([, p]) => ({ door: 'side', bonnet: 'top' }[p.kind] || (p.view === 'top' ? 'top' : 'rear')) === v), pt = ([a, b]) => { const q = [0, 0, 0]; q[C.a] = a; q[C.b] = b; const x = C.x(q) * K, y = C.y(q) * K; return turn ? `${y.toFixed(1)},${x.toFixed(1)}` : `${x.toFixed(1)},${(h - y).toFixed(1)}` }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${P.map(([n, p]) => `<polygon points="${p.poly.map(pt).join(' ')}" fill="${n === 'door_r' ? 'rgba(0,80,255,.35)' : 'rgba(255,0,0,.35)'}" stroke="#000" stroke-width="1.5"/>`).join('')}</svg>`
    lay.push({ input: await sharp(await sharp(d, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer()).composite([{ input: Buffer.from(svg) }]).png().toBuffer(), w, h })
  }
  const W = lay[0].w + lay[2].w, Hh = Math.max(lay[0].h + lay[1].h, lay[2].h)
  await sharp({ create: { width: W, height: Hh, channels: 3, background: '#eee' } }).composite([{ input: lay[0].input, left: 0, top: 0 }, { input: lay[1].input, left: 0, top: lay[0].h }, { input: lay[2].input, left: lay[0].w, top: 0 }, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="20"><text x="4" y="14" font-size="14" fill="#c00">${title}</text></svg>`), left: lay[0].w - 200, top: lay[0].h + 4 }]).jpeg({ quality: 85 }).toFile(file)
}
