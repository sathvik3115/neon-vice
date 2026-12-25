// Builds public/world/roads.json, the lane graph of every public road.
// usage: node tools/map/roads.mjs      (needs tools/map/.cache/texnames.json from build.mjs)
import { buildMask, distance, skeleton, cell, paint } from './roads/mask.mjs'
import { Graph, length, joinGaps, straighten, components, resample, smooth } from './roads/graph.mjs'
import { markOneWay, dropMedianGaps, junctions, buildLanes } from './roads/lanes.mjs'
import { parking } from './roads/parking.mjs'
import { assign } from './roads/signals.mjs'
import { save } from './roads/save.mjs'
import { overlay } from './roads/overlay.mjs'
import { buildWorld, checkLanes } from './roads/check.mjs'
import { manifest } from './roads/world.mjs'
const t0 = Date.now()
const M = buildMask()
const D = distance(M.m)
const pix = skeleton(M.m)
console.log('mask', M.m.reduce((a, b) => a + b, 0), 'skeleton', pix.length, Date.now() - t0, 'ms')
const g = Graph.trace(pix, M.y)
console.log('raw', g.nodes.size, g.edges.size)
const widthAt = (p) => { const c = cell(p[0], p[2]); return c < 0 ? 0 : D[c] * 2 }
const log = (...a) => { if (process.env.V) console.log(' ', ...a) }
const setWidths = () => { for (const e of g.edges.values()) { const w = e.pts.map(widthAt).filter(v => v > 3).sort((a, b) => a - b); e.w = w.length ? w[Math.floor(w.length * 0.4)] : 10; const lo = w.length ? w[Math.floor(w.length * 0.12)] : 10; if (lo < 15 && e.w > 15) { log('narrow', lo.toFixed(0), 'of', e.w.toFixed(0), Math.round(e.pts[0][0]), Math.round(e.pts[0][2])); e.w = lo } } }
const keepMain = () => {
  const comp = components(g), len = new Map()
  for (const e of g.edges.values()) { const c = comp.get(e.a); len.set(c, (len.get(c) || 0) + length(e.pts)) }
  const main = [...len].sort((a, b) => b[1] - a[1])[0][0]
  for (const [c, l] of len) if (c !== main) log('component dropped', Math.round(l) + 'm')
  for (const e of [...g.edges.values()]) if (comp.get(e.a) !== main) g.drop(e)
}
g.fuse()
g.prune((e) => { const n = g.deg(e.a) === 1 ? e.b : e.a; return Math.max(16, widthAt([n.x, 0, n.z]) * 1.25) })
setWidths()
joinGaps(g, log, (a, b, w) => paint(M, a, b, Math.round(w / 2)))
keepMain()
setWidths()
for (const e of g.edges.values()) { e.pts = resample(e.pts, 2); straighten(e, widthAt); e.pts = smooth(e.pts, 6) }
for (const n of g.nodes.values()) if (g.deg(n) === 1) log('dead end', Math.round(n.x), Math.round(n.z), [...n.e].map(e => Math.round(length(e.pts)) + 'm').join())
markOneWay(g, () => {})
for (let i = 0; i < 6 && dropMedianGaps(g, log); i++) { setWidths(); markOneWay(g, () => {}) }
markOneWay(g, log)
const W = buildWorld()
const R = buildLanes(junctions(g, log), M, log, (r) => checkLanes(r, W, log))
R.signals = assign(R.J, log)
console.log('junctions', R.J.length, 'edges', R.E.length, 'km', (R.E.reduce((a, e) => a + e.len, 0) / 1000).toFixed(1))
for (const l of R.lanes) if (l.bad) log('off road', l.turn, l.off.toFixed(2), 'j' + l.j, Math.round(l.pts[0][0]), Math.round(l.pts[0][2]))
// every lane traffic uses must be reachable from every other
{
  const live = R.lanes.filter(l => !l.dead), rev = new Map(live.map(l => [l.id, []]))
  const out = (l) => [...l.next, ...(l.turn ? [] : R.E[l.e].lanes.filter(i => R.lanes[i].dir === l.dir && Math.abs(R.lanes[i].k - l.k) === 1))].filter(n => !R.lanes[n].dead)
  for (const l of live) for (const n of out(l)) rev.get(n).push(l.id)
  const reach = (s, nx) => { const seen = new Set([s]), st = [s]; while (st.length) for (const n of nx(st.pop())) if (!seen.has(n)) { seen.add(n); st.push(n) } return seen }
  let best = null
  for (const s of live.filter(l => !l.turn).slice(0, 40)) { const f = reach(s.id, i => out(R.lanes[i])), b = reach(s.id, i => rev.get(i)); const c = [...f].filter(i => b.has(i)); if (!best || c.length > best.length) best = c }
  const ok = new Set(best); let cut = 0
  for (const l of live) if (!ok.has(l.id)) { l.dead = 1; cut++; if (!l.turn) log('not reachable both ways', l.id, Math.round(l.pts[0][0]), Math.round(l.pts[0][2]), '->', Math.round(l.pts.at(-1)[0]), Math.round(l.pts.at(-1)[2])) }
  console.log('live lanes', R.lanes.filter(l => !l.dead && !l.turn).length, 'of', R.lanes.filter(l => !l.turn).length, ', cut', cut, ', lit junctions', R.J.filter(j => j.lit).length, ', crossings', R.crossings.length)
}
R.parking = parking(R, W)
save(R, new URL('../../public/world/roads.json', import.meta.url).pathname)
if (process.env.OVERLAY !== '0') {
const b = manifest.map
await Promise.all([  overlay(R, 'all', b.minX + 300, b.minZ, b.maxX - 300, b.maxZ - 300, 0.8),
  overlay(R, 'oceanbeach', 180, 640, 760, 1400, 2),
  overlay(R, 'downtown', -520, -1750, 140, -900, 2),
  overlay(R, 'havana', -820, 0, -340, 720, 2.2),
  overlay(R, 'port', -900, 640, -240, 1300, 2),
  overlay(R, 'vicepoint', 540, -1560, 1020, -800, 2),
  overlay(R, 'washington', 520, -320, 960, 700, 1.6),
  overlay(R, 'haiti', -700, -600, -260, 60, 2.2),
  overlay(R, 'airport', -1440, 40, -780, 860, 1.8),
  overlay(R, 'islands', 240, -1420, 760, -960, 2.4),
])
}
