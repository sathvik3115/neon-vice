// The rebuilt service vehicles of ~/Downloads/neon-vice-vehicles, brought into the parts, lamps and palette of the game.
import os from 'node:os'
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { readModel, linear } from '../glb.mjs'
import { toMesh } from '../process.mjs'
import { TONES } from '../palette.mjs'
import { CH } from '../lamps.mjs'
import * as G from '../geo.mjs'

const DIR = process.env.SERVICE_DIR || os.homedir() + '/Downloads/neon-vice-vehicles/final/'
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const near = (c, names) => names.reduce((b, n) => { const t = rgb(TONES[n][0]), d = Math.hypot(...t.map((x, i) => x - c[i])); return d < b[1] ? [n, d] : b }, [null, 1e9])[0]
const PLASTIC = ['plastic', 'coal', 'dark', 'iron', 'grey', 'stone', 'white', 'teal', 'navy', 'red', 'amber', 'yellow', 'orange', 'cream', 'cabin'], METAL = ['plastic', 'iron', 'steel', 'silver', 'orange', 'yellow', 'red', 'white']
const LAMP = { lamp_head: ['hl', 'headlamp'], lamp_tail: ['tl', 'taillamp'], lamp_reverse: ['rvl', 'reverse'], lamp_brake: ['brake', 'taillamp'], lamp_marker: ['sign', 'amber'], lamp_work: ['none', 'headlamp'], beacon_red: ['red', 'red'], beacon_blue: ['blue', 'blue'], beacon_amber: ['red', 'amber'] }
const right = { hl: 'hr', tl: 'tr', rvl: 'rvr' }

// what nobody can see from outside: seats, floors and the back of panels are left out of the distance versions
export function inside(tris, { loose = false, eps = 0.004, only = null, trust = false, views: sides = 40 } = {}) {
  const pos = new Float32Array(tris.length * 9), g = new THREE.BufferGeometry(), ray = new THREE.Ray()
  tris.forEach((t, i) => t.v.forEach((v, j) => pos.set(v.p, i * 9 + j * 3)))
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const bvh = new MeshBVH(g, { indirect: true }), dirs = Array.from({ length: sides }, (_, i) => { const y = 1 - 2 * (i + 0.5) / sides, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)] })
  const views = (c, n, enough) => {
    let k = 0
    for (const d of dirs) {
      if (G.dot(d, n) < 0.15 || d[1] < -0.35) continue
      ray.origin.set(...c.map((x, i) => x + n[i] * eps)); ray.direction.set(...d)
      if (!bvh.raycastFirst(ray, THREE.DoubleSide) && ++k >= enough) break
    }
    return k
  }
  for (const t of only || tris) {
    const c = G.centroid(t)
    if (!loose) { const n = G.smoothNormal(t); if (!views(c, n, 1) && !t.v.some(v => views(v.p.map((x, i) => x * 0.86 + c[i] * 0.14), n, 1))) t.near = 0; continue }
    // loose triangles without trustworthy normals: the side that is seen is the front
    const n = G.norm(G.areaVec(t)), m = n.map(x => -x)
    let a = views(c, n, 99), b = views(c, m, 99)
    // a big triangle may be covered in the middle and show at its corners
    if (!a || !b) for (const v of t.v) { const p = v.p.map((x, i) => x * 0.86 + c[i] * 0.14); a += views(p, n, 99); b += views(p, m, 99) }
    if (!a && !b) t.near = 0
    else if (trust && !trust(t) ? !a : b > a) t.v = [t.v[0], t.v[2], t.v[1]]
  }
}

export async function service(cfg) {
  const S = cfg.src, m = await readModel(DIR + S.file + '.glb'), all = m.tris.flatMap(t => t.v.map(v => v.p[2])), z0 = -(all.reduce((a, b) => Math.min(a, b), 9) + all.reduce((a, b) => Math.max(a, b), -99)) / 2
  const base = Object.fromEntries(Object.entries(S.paint).map(([k, v]) => [k, linear(v[0])])), wheels = {}, tris = [], name = n => S.rename?.[n] ?? n
  const moving = Object.fromEntries(Object.entries(m.nodes).filter(([n, x]) => !/^(wheel_[fmrt]|trailer)/.test(n) && !S.still?.includes(n)))
  for (const t of m.tris) {
    const w = t.chain.find(n => /^wheel_[fmrt]\d?[lr]/.test(n)), k = t.mat, o = { fixed: true, stay: true, role: 'detail' }
    for (const v of t.v) v.p[2] += z0
    const c = G.centroid(t), l = c[0] > 0
    if (k === 'decal' || k === 'sign') { o.group = 'decal'; o.uv = true } else if (k === 'glass') o.group = 'glass'
    else if (LAMP[k] || k === 'lamp_left' || k === 'lamp_right') {
      const [ch, tone] = LAMP[k] || [(c[2] > 0 ? 'if' : 'ir') + (l ? 'l' : 'r'), 'amber']
      Object.assign(o, { group: 'lights_x', tone, ch: CH[l ? ch : right[ch] ?? ch] })
    } else if (k.startsWith('paint')) {
      const [, tone] = S.paint[k], tinted = S.tint === k
      // shading that was baked into the colours stays, as a shade of the paint
      const shade = v => Math.round(Math.min(1, G.len(v.lin) / G.len(base[k])) * 24) / 24
      if (S.tint && !tinted && !S.mix) Object.assign(o, { group: 'trim', tone, mark: 1, stay: false })
      else { for (const v of t.v) { const a = shade(v); v.c = (tinted ? [1, 1, 1] : base[k]).map(x => +(x * a).toFixed(3)) } Object.assign(o, { group: 'paint', role: 'body', color: tinted ? [1, 1, 1] : base[k], far: tinted ? 'paint' : tone }) }
    } else Object.assign(o, { group: 'trim', tone: k === 'chrome' ? 'chrome' : k === 'rubber' || k === 'tyre' ? 'rubber' : k === 'glass_far' ? 'glass' : near(t.rgb, k === 'metal' ? METAL : PLASTIC) })
    if (w) { (wheels[w] ??= []).push({ ...o, group: 'tyre', v: t.v, tone: o.tone || 'grey' }); continue }
    const part = t.chain.find(n => moving[n])
    tris.push({ v: t.v, ...o, ...(part ? { part: name(part) } : {}) })
  }
  // round lenses were modelled facing into the body
  for (const p of G.split(tris.filter(t => t.ch))) {
    const n = [0, 1, 2].map(k => p.reduce((s, t) => s + G.smoothNormal(t)[k], 0) / p.length), c = G.bounds(p).c, k = Math.abs(n[2]) > Math.abs(n[0]) ? 2 : 0
    if (Math.abs(n[k]) > 0.3 && n[k] * c[k] < 0) for (const t of p) t.v = [t.v[0], t.v[2], t.v[1]].map(v => ({ ...v, n: v.n.map(x => -x) }))
  }
  const solid = tris.filter(t => t.group !== 'decal')
  for (const p of G.split(solid)) { const b = G.bounds(p); for (const t of p) { t.comp = b; t.compTris = p.length } }
  inside(solid)
  const parts = {}
  for (const [n, x] of Object.entries(moving)) {
    if (!tris.some(t => t.part === name(n))) continue
    let angle = x.angle ?? 0
    // barn doors open away from the body
    if (/^door_(rl|rr|tl|tr)$/.test(n) && !S.sideDoors) angle = Math.abs(angle) * (x.pivot[0] > 0 ? -1 : 1)
    parts[name(n)] = { pivot: [x.pivot[0], x.pivot[1], x.pivot[2] + z0], axis: x.axis || [1, 0, 0], angle, ...(x.scale ? { scale: x.scale } : {}), ...(S.pairs?.[name(n)] ? { pair: S.pairs[name(n)] } : {}) }
  }
  const at = n => { const p = m.nodes[n].pivot; return [p[0], p[1], p[2] + z0] }, local = n => { const c = at(n); return wheels[n].map(t => ({ ...t, v: t.v.map(v => G.vert(v.p.map((x, i) => x - c[i]), v.n, v.uv)) })) }
  const shapes = {}, nodes = [], pos = {}, map = { fl: 'wheel_fl', fr: 'wheel_fr', rl: S.rear?.[0] || 'wheel_rl', rr: S.rear?.[1] || 'wheel_rr' }
  const shape = n => { const l = n.replace(/r$/, 'l'), k = wheels[l].length; return shapes[k] ??= toMesh(local(l), null, cfg.tyre || 900, { maxError: 0.05 }) }
  const add = (key, n) => nodes.push({ name: 'wheel_' + key, pos: at(n).map(x => +x.toFixed(3)), rotY: n.endsWith('r'), items: [{ group: 'tyre', mesh: shape(n) }] })
  for (const [k, n] of Object.entries(map)) { add(k, n); pos[k] = at(n).map(x => +x.toFixed(3)) }
  const more = Object.keys(wheels).filter(n => !Object.values(map).includes(n)), pairs = [...new Set(more.map(n => n.slice(0, -1)))]
  for (const n of more) add('x' + pairs.indexOf(n.slice(0, -1)) + n.slice(-1), n)
  const b = G.bounds(tris), xs = tris.filter(t => t.role === 'body').map(t => Math.abs(G.centroid(t)[0])).sort((p, q) => p - q), r3 = x => +x.toFixed(3), half = xs[Math.floor(xs.length * 0.97)]
  const seats = [...m.info.seats, ...(S.seats || [])].map((s, i) => [s[0], r3(s[1]), r3(s[2] + z0)])
  const def = { length: r3(b.s[2]), width: r3(b.s[0]), height: r3(b.mx[1]), bodyWidth: r3(half * 2), wheelRadius: m.info.wheelRadius, wheelBase: r3(pos.fl[2] - pos.rl[2]), track: r3(pos.fl[0] * 2), wheels: pos, seats, doorSide: [(S.bus ? -1 : 1) * r3(half + 0.45), r3(seats[0][2] + 0.1)], engine: S.engine.map((x, i) => r3(i === 2 ? x + z0 : x)), ...(S.bed ? { bed: S.bed.map(p => [p[0], p[1], r3(p[2] + z0)]) } : {}), ...(S.plain ? { plain: S.plain } : {}) }
  return { tris, parts, nodes, def, livery: m.livery }
}
