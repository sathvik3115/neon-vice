// Looks at public/world/roads.json through the same class the game uses. ?x=&z=&s= sets the view (metres, pixels per metre).
import { Roads } from '../../src/world/Roads.js'

const $ = (id) => document.getElementById(id), c = $('c'), g = c.getContext('2d'), q = new URLSearchParams(location.search)
const R = new Roads(await (await fetch('/world/roads.json')).json())
const view = { x: +(q.get('x') ?? 0), z: +(q.get('z') ?? 0), s: +(q.get('s') ?? 0.35) }
const LIGHT = { green: '#2bff86', amber: '#ffb02e', red: '#ff4040' }
let ends = [], route = null, note = '', drag = null
const X = (x) => (x - view.x) * view.s + c.width / 2, Z = (z) => (z - view.z) * view.s + c.height / 2
const line = (x, z) => { g.beginPath(); for (let i = 0; i < x.length; i++) g[i ? 'lineTo' : 'moveTo'](X(x[i]), Z(z[i])); g.stroke() }

function draw(t) {
  if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight }
  R.clock = t / 1000
  g.fillStyle = '#12101c'; g.fillRect(0, 0, c.width, c.height)
  const near = view.s > 1.2
  for (const l of R.lanes) {
    if (l.dead && !$('dead').checked || l.turn && (!$('turns').checked || !near)) continue
    g.lineWidth = l.turn ? 1 : Math.max(1, view.s * 0.4)
    g.strokeStyle = l.dead ? '#663' : l.turn ? '#4a4470' : l.dir > 0 ? '#4fd8e8' : '#ff6fb1'
    line(l.x, l.z)
    if (near && !l.turn) { const p = R.pointAt(l, l.length / 2, {}), k = 7; g.beginPath(); for (const a of [2.6, 0, -2.6]) g[a === 2.6 ? 'moveTo' : 'lineTo'](X(p.x) + Math.sin(p.yaw + a) * k, Z(p.z) + Math.cos(p.yaw + a) * k); g.stroke() }
  }
  if (near && $('bays').checked) for (const b of R.bays) { g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(-b.yaw); g.strokeStyle = b.kind === 2 ? '#e8c04f' : '#7d76a0'; g.strokeRect(-1.1 * view.s, -2.6 * view.s, 2.2 * view.s, 5.2 * view.s); g.restore() }
  if (near && $('cross').checked) { g.strokeStyle = '#ffffff80'; g.lineWidth = 3 * view.s; g.setLineDash([view.s, view.s]); for (const k of R.crossings) { const a = Math.cos(k.yaw) * k.width / 2, b = Math.sin(k.yaw) * k.width / 2; g.beginPath(); g.moveTo(X(k.x - a), Z(k.z + b)); g.lineTo(X(k.x + a), Z(k.z - b)); g.stroke() } g.setLineDash([]) }
  for (const j of R.junctions) if (j.lit) for (const a of j.approaches) if (a.lanesIn.length) { g.fillStyle = LIGHT[R.lightState(j.id, a.id)]; g.beginPath(); g.arc(X(a.x), Z(a.z), Math.max(2, view.s * 1.6), 0, 7); g.fill() }
  if (route) { g.strokeStyle = '#fff'; g.lineWidth = 3; line(route.map(p => p.x), route.map(p => p.z)) }
  $('info').textContent = `${R.junctions.length} junctions, ${R.edges.length} streets, ${R.lanes.filter(l => !l.turn && !l.dead).length} lanes, ${R.bays.length} bays\n${note}`
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)

const world = (e) => ({ x: (e.clientX - c.width / 2) / view.s + view.x, z: (e.clientY - c.height / 2) / view.s + view.z })
c.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vz: view.z, moved: false }; c.setPointerCapture(e.pointerId) }
c.onpointermove = (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true; view.x = drag.vx - dx / view.s; view.z = drag.vz - dy / view.s }
c.onpointerup = (e) => {
  if (!drag?.moved) {
    const p = world(e), n = R.nearestLane(p.x, p.z)
    note = n ? `lane ${n.lane.id} at ${n.s.toFixed(0)} of ${n.lane.length.toFixed(0)} m, limit ${(n.lane.limit * 3.6).toFixed(0)} km/h` : 'no lane here'
    if (ends.length === 2) ends = []
    ends.push(p)
    route = null
    if (ends.length === 2) { const r = R.route(ends[0], ends[1]); route = r && R.routePoints(r, 4); note += route ? '\nroute found' : '\nno route' }
  }
  drag = null
}
c.onwheel = (e) => { e.preventDefault(); const a = world(e); view.s = Math.min(12, Math.max(0.15, view.s * Math.exp(-e.deltaY * 0.0012))); const b = world(e); view.x += a.x - b.x; view.z += a.z - b.z }
