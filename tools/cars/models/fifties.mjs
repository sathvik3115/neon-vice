// Cars of the 1950s pack, cut out by ../fifties.py. One object per material in the whole pack: PAINTS names what each is.
import * as K from './kit.mjs'
import { read } from './bikepack.mjs'
import { inside } from './service.mjs'
import { toMesh } from '../process.mjs'
const { G, CH, detail, lampMat } = K
const TYRE = new Set([10, 31, 69, 41]), RIM = { 11: 'chrome', 13: 'rim', 34: 'rim', 50: 'rim', 42: 'rim', 8: 'dark' }
const TONE = { 0: 'iron', 1: 'chrome', 3: 'chrome', 4: 'chrome', 5: 'chrome', 6: 'iron', 7: 'dark', 8: 'dark', 9: 'dark', 12: 'cream', 14: 'plastic', 15: 'plastic', 17: 'silver', 19: 'iron', 20: 'silver', 21: 'plate', 26: 'iron', 27: 'plate', 28: 'silver', 29: 'plastic', 30: 'chrome', 36: 'iron', 37: 'iron', 45: 'plate', 64: 'chrome', 53: 'silver', 35: 'iron', 39: 'plastic', 40: 'plastic', 43: 'steel', 60: 'iron', 61: 'plastic' }
const SEAT = new Set([18, 25, 33, 34, 68, 72, 79]), CABIN = new Set([32, 52, 62, 66, 24, 74, 78, 80])

export function fifties(cfg) {
  const S = cfg.src, raw = read(cfg.id).filter(t => !S.drop?.includes(t.obj) && !S.cut?.(G.centroid(t), t.obj))
  for (const t of raw) t.v = t.v.map(v => G.vert(v.p, v.n))
  const byObj = new Map()
  for (const t of raw) byObj.has(t.obj) ? byObj.get(t.obj).push(t) : byObj.set(t.obj, [t])
  let pieces = [...byObj.values()].flatMap(l => G.split(l)).map(tris => ({ tris, obj: tris[0].obj, b: G.bounds(tris) })).filter(p => Math.max(...p.b.s) > 0.02)
    // letters standing on the paint: no names of real makers
    .filter(p => !(S.paint.includes(p.obj) && Math.max(...p.b.s) < 0.14 && Math.abs(p.b.c[2]) > 1.6))
    // badges and lettering on other parts: small pieces of an object within a box, [object, x0, x1, y0, y1, z0, z1]
    .filter(p => !S.badge?.some(([o, ...c]) => o === p.obj && Math.max(...p.b.s) < 0.3 && [0, 1, 2].every(k => p.b.c[k] > c[2 * k] && p.b.c[k] < c[2 * k + 1])))
  // wheels: round the four biggest tyres
  const tyres = pieces.filter(p => TYRE.has(p.obj) && p.b.s[1] > 0.5 && Math.abs(p.b.c[1] - p.b.s[1] / 2) < 0.08 && Math.abs(p.b.c[0]) > 0.4), at = {}
  for (const p of tyres) { const k = (p.b.c[2] > 0 || S.trailer && p.b.c[2] > -9 ? 'f' : 'r') + (p.b.c[0] > 0 ? 'l' : 'r'); if (!at[k] || p.b.s[1] > at[k].s[1]) at[k] = p.b }
  const R = Math.max(...Object.values(at).map(b => b.s[1])) / 2, wheel = {}
  for (const k in at) {
    const c = [at[k].c[0], at[k].c[1], at[k].c[2]], w = at[k].s[0] / 2 + 0.07, on = p => (TYRE.has(p.obj) || RIM[p.obj]) && Math.abs(p.b.c[0] - c[0]) < w && Math.hypot(p.b.c[1] - c[1], p.b.c[2] - c[2]) < 0.12 && p.b.s[1] < R * 2.1
    if (k[1] === 'l') {
      const l = pieces.filter(on).flatMap(p => p.tris)
      inside(l, { loose: true, trust: () => false, eps: 0.0015 })
      const all = K.smooth(l.filter(t => t.near !== 0 && (TYRE.has(t.obj) || t.v.every(v => Math.hypot(v.p[1] - c[1], v.p[2] - c[2]) < R * 0.9))).map(t => ({ v: t.v.map(v => G.vert(G.sub(v.p, c), v.n)), ...detail(TYRE.has(t.obj) ? 'rubber' : RIM[t.obj], { group: 'tyre' }) })), 0.6)
      const rub = G.bounds(all.filter(t => t.tone === 'rubber')), h = rub.s[0] / 2, q = R * (S.rim || 0.62), m = detail('rubber', { group: 'tyre' }), wall = S.whitewall === false ? 'rubber' : 'cream'
      wheel[k] = [toMesh(K.lathe([[-h * 0.8, q, 'rubber'], [-h, q + (R - q) * 0.4, 'rubber'], [-h * 0.8, R * 0.985, 'rubber'], [0, R, 'rubber'], [h * 0.8, R * 0.985, 'rubber'], [h, q + (R - q) * 0.62, wall], [h * 0.92, q + (R - q) * 0.12, 'rubber'], [h * 0.8, q]].map(p => p), 28, m, { crease: 0.4 }), null, 9999), toMesh(all.filter(t => t.tone !== 'rubber'), null, 1100, { maxError: 0.06, flags: ['Prune'] })]
    }
    pieces = pieces.filter(p => !on(p))
  }
  const join = ([a, b]) => ({ pos: [...a.pos, ...b.pos], nor: [...a.nor, ...b.nor], uv: [...a.uv, ...b.uv], col: [...a.col, ...b.col], idx: [...a.idx, ...b.idx.map(i => i + a.pos.length / 3)] })
  // lids and doors are loose panels in the paint
  const skin = pieces.filter(p => S.paint.includes(p.obj) || S.second?.[p.obj]), panels = {}, big = (a, b) => !b || a.b.s[0] * a.b.s[2] * a.b.s[1] > b.b.s[0] * b.b.s[2] * b.b.s[1]
  const doors = skin.filter(p => Math.abs(p.b.c[0]) > 0.6 && p.b.s[2] > 0.8 && p.b.s[2] < 1.55 && p.b.s[1] > 0.5 && p.b.s[0] < 0.55 && p.b.c[2] < 1.05 && p.b.c[2] > -1.25)
  for (const s of [1, -1]) {
    const mine = doors.filter(p => p.b.c[0] * s > 0).sort((a, b) => b.tris.length - a.tris.length), rows = []
    for (const p of mine) if (!rows.some(q => Math.abs(q.b.c[2] - p.b.c[2]) < 0.45)) rows.push(p)
    rows.sort((a, b) => b.b.c[2] - a.b.c[2]).slice(0, 2).forEach((p, i) => { panels['door_' + 'fr'[i] + (s > 0 ? 'l' : 'r')] = p })
  }
  if (panels.door_rl && !panels.door_rr) delete panels.door_rl
  if (panels.door_rr && !panels.door_rl) delete panels.door_rr
  for (const p of skin) if (Math.abs(p.b.c[0]) < 0.08 && p.b.s[0] > 1.05 && p.b.s[2] > 0.5) { if (p.b.c[2] > 0.95 && p.b.s[2] > 0.9 && p.b.s[2] < 1.9 && p.b.s[1] < 0.55 && p.b.mx[1] > S.top && big(p, panels.bonnet)) panels.bonnet = p; if (p.b.c[2] < -1.5 && p.b.s[2] < 1.45 && p.b.s[1] < 0.75 && big(p, panels.boot)) panels.boot = p }
  if (S.noLids) for (const k of S.noLids) delete panels[k]
  const parts = {}, holds = (q, p, e) => [0, 1, 2].every(k => p.b.mn[k] > q.b.mn[k] - e[k] && p.b.mx[k] < q.b.mx[k] + e[k])
  for (const [n, q] of Object.entries(panels)) {
    const { mn, mx, c } = q.b, s = Math.sign(c[0]), door = n.startsWith('door'), edge = (k, v) => { let y = 0, m = 0; for (const t of q.tris) for (const u of t.v) if (Math.abs(u.p[2] - v) < 0.12) { y += u.p[k]; m++ } return y / (m || 1) }
    parts[n] = door ? { pivot: [s * (Math.max(Math.abs(mn[0]), Math.abs(mx[0])) - 0.07), c[1], mx[2] - 0.01], axis: [0, 1, 0], angle: -s * 1.15 } : n === 'bonnet' ? { pivot: [0, edge(1, mn[2]), mn[2]], axis: [1, 0, 0], angle: -0.85 } : { pivot: [0, edge(1, mx[2]), mx[2]], axis: [1, 0, 0], angle: 1.0 }
    // everything that lies within a panel goes with it: handles, glass, trim
    for (const p of pieces) if (!p.part && holds(q, p, door ? [0.08, S.glassUp ?? 0.45, 0.05] : [0.03, 0.12, 0.05]) && (!door || p.b.mn[1] > mn[1] - 0.05) && (door ? p.b.s[2] < q.b.s[2] * 1.1 && p.b.s[0] < 0.5 : ![7, 8, 9, 19].includes(p.obj))) p.part = n
    q.part = n
  }
  const all = pieces.flatMap(p => { for (const t of p.tris) if (p.part) t.part = p.part; return p.tris })
  // gone for good: what cannot be seen even with everything open and through the windows
  const both = t => t.obj === 84 || !!S.second?.[t.obj] || !!S.lens?.includes(t.obj) // glass and wood are wound either way in the source, the rest is right
  const loose = { loose: true, trust: both, eps: 0.002 }
  inside(all.filter(t => t.obj === 84), loose)
  const open = all.filter(t => !t.part && t.obj !== 84); inside(open, loose)
  for (const t of all) if (t.part && t.obj !== 84) t.keep = 1
  const doorTris = all.filter(t => t.keep); inside(doorTris, loose)
  for (const t of all) if (t.near === 0 && S.paint.includes(t.obj)) t.near = undefined // skin stays whole: it is thinned anyway
  // chassis and engine: only what shows from outside, or lies in the engine bay
  const under = all.filter(t => t.near !== 0 && [7, 8, 9, 19].includes(t.obj))
  inside(all.filter(t => t.near !== 0), { loose: true, trust: both, eps: 0.002, only: new Set(under.filter(t => { const c = G.centroid(t); return !(panels.bonnet && c[2] > 0.95 && c[1] > 0.45 && Math.abs(c[0]) < 0.6) })) })
  let tris = all.filter(t => t.near !== 0 || t.obj === 84).map(t => {
    const c = G.centroid(t), l = c[0] > 0, o = t.obj, base = { v: t.v, obj: o, ...(t.part ? { part: t.part } : {}) }
    if (o === 84) return { ...base, ...K.glassMat() }
    if (o === 100) return { ...base, ...(c[2] > 0 ? lampMat(l ? CH.hl : CH.hr, 'headlamp') : lampMat(l ? CH.rvl : CH.rvr, 'reverse')) }
    if (o === 101) return { ...base, ...(c[2] > 0 ? lampMat(l ? CH.ifl : CH.ifr, 'amber') : lampMat(c[1] < (S.blink ?? 0) ? (l ? CH.irl : CH.irr) : l ? CH.tl : CH.tr, 'taillamp')) }
    if (S.lamp?.[o]) return { ...base, ...S.lamp[o](c, l) }
    if (S.paint.includes(o)) return { ...base, ...detail(null, { group: 'paint' }), role: 'body' }
    const tone = S.second?.[o] || S.tone?.[o] || (SEAT.has(o) ? S.seat || 'seat' : CABIN.has(o) ? 'cabin' : TONE[o] || 'dark')
    return { ...base, ...detail(tone, S.second?.[o] ? { mark: 1, stay: false } : {}) }
  })
  // panes face outwards: wound the other way round they mirror the sky
  if (cfg.fresh) for (const t of tris) if (t.obj === 84) { const n = G.areaVec(t), c = G.centroid(t); if (Math.abs(n[0]) > Math.abs(n[2]) ? n[0] * c[0] < 0 : n[2] * c[2] < 0) t.v = [t.v[0], t.v[2], t.v[1]].map(v => G.vert(v.p, v.n.map(x => -x))) }
  tris = K.smooth(tris, 0.62)
  tris.push(...(S.add?.() || []))
  for (const t of tris) if (t.group === 'glass') delete t.zone
  for (const p of G.split(tris)) { const b = G.bounds(p); for (const t of p) { t.comp = b; t.compTris = p.length; t.near = undefined } }
  inside(tris)
  const r3 = x => +x.toFixed(3), pos = {}, fl = at.fl || at.rl, rl = at.rl || at.fl
  for (const [k, b] of [['fl', fl], ['rl', rl]]) { pos[k] = [r3(b.c[0]), r3(R), r3(b.c[2])]; pos[k[0] + 'r'] = [-pos[k][0], pos[k][1], pos[k][2]] }
  if (S.trailer) { pos.fl[2] = r3(pos.fl[2] + 0.001); pos.rl[2] = r3(pos.rl[2] - 0.001) }
  const mf = join(wheel.fl || wheel.rl), mr = wheel.rl ? join(wheel.rl) : mf
  const nodes = ['fl', 'fr', 'rl', 'rr'].filter(k => !S.trailer || k[0] === 'r').map(k => ({ name: 'wheel_' + k, pos: pos[k], rotY: k[1] === 'r', items: [{ group: 'tyre', mesh: k[0] === 'f' ? mf : mr }] }))
  const b = G.bounds(tris), xs = tris.filter(t => t.role === 'body').map(t => Math.abs(G.centroid(t)[0])).sort((p, q) => p - q), half = xs[Math.floor(xs.length * 0.97)] || b.s[0] / 2
  const def = { length: r3(b.s[2]), width: r3(b.s[0]), height: r3(b.mx[1]), bodyWidth: r3(half * 2), wheelRadius: r3(R), wheelBase: r3(Math.max(0.5, pos.fl[2] - pos.rl[2])), track: r3(pos.fl[0] * 2), wheels: pos, seats: S.seats, doorSide: [r3(b.s[0] / 2 + 0.45), r3(S.seats[0][2] + 0.1)], engine: S.engine || [0, 0.75, 1.75] }
  if (process.env.SHOW) console.log(cfg.id, Object.entries(panels).map(([n, q]) => `${n} ${q.b.c.map(r3)} s ${q.b.s.map(r3)}`).join(' | '), 'wheels', JSON.stringify(pos), R)
  return { tris, parts, nodes, def }
}
