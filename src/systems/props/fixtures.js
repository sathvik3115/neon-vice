// What stands loose in the baked city: lamp posts, signals, signs, poles, bollards, fences (public/world/fixtures.json, made by
// tools/physics/fixtures.mjs). As long as nothing happens they stay part of the city and cost a body in the lookup grid.
// Hit hard enough to bend or break, a piece is taken out of the drawn and the solid city (its corners sink away) and goes on
// as a thing with the very same triangles. The list is the same for everybody, so the numbers are too.
import * as THREE from 'three'
import { fetchAsset } from '../../core/assets.js'
import { Body } from '../../physics/solver.js'
import { knee } from './bent.js'
import { TREES, Trees } from './trees.js'

export const FIRST = 2.2e6
const LIST = ['fix_lamp', 'fix_signal', 'fix_sign', 'fix_pole', 'fix_stub', 'fix_fence', 'fix_rail'], PANEL = 2.4
const UPTO = 135, OFF = 185, SINK = 1000
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export class Fixtures {
  constructor(props) {
    this.P = props; this.game = props.game
    this.up = new Map()          // tile key -> { t: loaded tile, list: [run] }
    this.first = null; this.t = 0
    this.mats = new Map()
    this.count = { bent: 0, broken: 0 }
    this.trees = new Trees(props)
    this.load().catch((e) => console.warn('[fixtures]', e?.message || e))
  }

  async load() {
    const W = this.game.world, d = await fetchAsset(`world/fixtures.json?v=${W.manifest.v}`, { as: 'json' })
    if (d.v !== W.manifest.v) throw new Error('made for another city, left out')
    let id = FIRST
    this.first = new Map()
    for (const key in d.tiles) for (const e of d.tiles[key]) { e.id = id; e.n = e[0] > 4 ? Math.max(1, Math.round(e[10][1] / PANEL)) : 1; id += e.n; this.first.set(e.id, key) }
    this.tiles = d.tiles; this.last = id
  }

  stop() { this.trees.stop(); for (const key of [...this.up.keys()]) this.lower(key); for (const m of this.mats.values()) m.dispose(); this.mats.clear() }

  // the tiles near the players, one more or one less at a time
  update() {
    this.trees.update()
    if (!this.tiles || (this.t -= 1) > 0) return
    this.t = 12
    const W = this.game.world, l = this.game.playerList()
    const far = (t) => { let b = 1e9; for (const p of l) b = Math.min(b, W._dist(t.def, p.pos.x, p.pos.z)); return b }
    for (const [key, u] of this.up) if (W.tiles.get(key) !== u.t || far(u.t) > OFF) { this.lower(key); return }
    let best = null, bd = UPTO
    for (const key in this.tiles) { const t = W.tiles.get(key); if (!t?.collider || this.up.has(key)) continue; const d = far(t); if (d < bd) { bd = d; best = key } }
    if (best && this.game.room('props')) { this.raise(best); this.t = 1 }
  }

  raise(key) {
    const t = this.game.world.tiles.get(key), u = { t, list: [] }, C = t.collider
    // where the corners of each sheet begin in the solid city
    u.at = []
    let v = 0
    for (const [strip, p] of t.drawn.parts) { u.at.push({ strip, slot: p.slot, solid: v }); v += p.slot.nv }
    C.fix ||= new Uint8Array(C.geometry.attributes.position.count)
    this.up.set(key, u)
    for (const e of this.tiles[key]) {
      for (const r of e[8]) for (let i = 1; i < r.length; i += 2) C.fix.fill(1, u.at[r[0]].solid + r[i], u.at[r[0]].solid + r[i] + r[i + 1])
      const run = { e, u, props: [], out: false, geo: null }
      u.list.push(run)
      for (let k = 0; k < e.n; k++) this._stand(run, k)
      if (run.props.some((p, k) => !p || p.changed)) this._out(run)
    }
  }

  lower(key) {
    const u = this.up.get(key)
    if (!u) return
    this.up.delete(key)
    const there = this.game.world.tiles.get(key) === u.t
    for (const run of u.list) { for (const p of run.props) if (p && !p.gone) this.P.remove(p, true); if (run.out && there) this._sink(run, 1) }
    if (there && u.t.collider) u.t.collider.fix = null
  }

  // one piece, or one panel of a fence, as a thing standing on its foot
  _stand(run, k) {
    const P = this.P, e = run.e, kind = LIST[e[0]], id = e.id + k, top = e[2] + e[5], floor = Math.min(e[9], top - 0.3), H = (top - floor) / 2, y = (top + floor) / 2, wood = !!e[7], Q = e[10]
    const m = P.mods.get(id)
    if (m && !m.s) { run.props[k] = null; return null }
    const p = P._make(id, kind, 0, 0, 0, 0)
    let x, z, yaw = 0, h, mass, root, mat, ns = 0
    if (e[0] > 4) {
      const a = Q[0] * Math.PI / 180, len = Q[1] / e.n, off = (k + 0.5) * len - Q[1] / 2
      x = e[1] + Math.cos(a) * off; z = e[3] + Math.sin(a) * off; yaw = -a
      h = [len / 2, H, Math.max(0.04, Q[2] / 2)]; mat = wood ? 'wood' : 'metal'
      mass = len * H * 2 * (wood ? 11 : 9) + 6; root = (wood ? 210 : 260) * len * Math.sqrt(H * 2); if (wood) ns = root
    } else {
      x = Q[0]; z = Q[1]
      const r = clamp(Q[2] / 2, 0.05, 0.4), K = p.K, thick = clamp(r / 0.2, 0.75, 1.3)
      h = [r, H, r]; mat = wood ? 'wood' : 'metal'; mass = K.mass * clamp(H / K.h[1], 0.4, 2.2) * thick; root = K.root * thick * Math.sqrt(clamp(H / K.h[1], 0.4, 2))
      if (e[0] === 4 && r > 0.17) { mat = 'concrete'; mass = 8 * r * H * r * 2000; root = ns = 2600 * r / 0.2 }
      if (e[0] === 3 && !wood) root *= 0.7
    }
    p.K = { ...p.K, h, mass, root, mat, ns, solid: false }
    const b = p.body = new Body({ shape: p.K.shape, h, mass, mat })
    b.prop = p; b.ns = ns
    b.place(x, y, z, yaw)
    p.fix = { run, k }; p.chunk = this
    p.home = { kind, x, y, z, yaw }
    if (m) { P._apply(p, m.s); p.changed = true; b.turn(); b.keep() }
    P._settle(p)
    run.props[k] = p
    return p
  }

  // ---- out of the city ------------------------------------------------------------------------------------------------
  lift(p) { if (!p.fix || p.mesh) return; if (p.fix.tree) this.trees.lift(p); else this._out(p.fix.run) }
  broke(p) { this.count.broken++; if (p.fix.tree) this.trees.broke(p); else this._dark(p) }

  _out(run) {
    if (run.out) return
    run.geo ||= this._cut(run)
    run.out = true
    this._sink(run, -1)
    run.props.forEach((p, k) => { if (p && !p.gone) this._mesh(run, p, k) })
  }

  // the triangles of a piece as they stand in the drawn city, by sheet
  _cut(run) {
    const B = this.game.world.batches, out = []
    for (const r of run.e[8]) {
      const { strip, slot } = run.u.at[r[0]], g = B.sheets[strip].arena.mesh.geometry, A = g.attributes, ix = g.index.array, own = new Uint8Array(slot.nv)
      for (let i = 1; i < r.length; i += 2) own.fill(1, r[i], r[i] + r[i + 1])
      const pos = [], nrm = [], uv = [], layer = []
      for (let i = slot.i; i < slot.i + slot.ni; i++) {
        const v = ix[i]
        if (!own[v - slot.v]) continue
        pos.push(A.position.array[v * 3], A.position.array[v * 3 + 1], A.position.array[v * 3 + 2]); nrm.push(A.normal.array[v * 4] / 127, A.normal.array[v * 4 + 1] / 127, A.normal.array[v * 4 + 2] / 127)
        uv.push(A.uv.array[v * 2], A.uv.array[v * 2 + 1]); layer.push(A.layer.array[v])
      }
      if (pos.length) out.push({ strip, pos, nrm, uv, layer })
    }
    return out
  }

  // way -1: down out of sight, 1: back up. In the drawn city, in what casts its shadow and in what is solid
  _sink(run, way) {
    const { t, at } = run.u, W = this.game.world, B = W.batches, y = way * SINK, seen = new Set(), key = (a, i) => Math.round(a[i] * 64) + ',' + Math.round((a[i + 1] + (a[i + 1] < -500 ? SINK : 0)) * 64) + ',' + Math.round(a[i + 2] * 64)
    for (const r of run.e[8]) {
      const { strip, slot, solid } = at[r[0]], arena = B.sheets[strip].arena, a = arena.mesh.geometry.attributes.position, c = t.collider?.geometry.attributes.position.array
      for (let i = 1; i < r.length; i += 2) {
        const from = slot.v + r[i], n = r[i + 1]
        for (let v = from; v < from + n; v++) { seen.add(key(a.array, v * 3)); a.array[v * 3 + 1] += y }
        arena._send(a, from * 3, n * 3)
        if (c) for (let v = solid + r[i]; v < solid + r[i] + n; v++) c[v * 3 + 1] += y
      }
    }
    const S = t.drawn.shade, s = S?.pos
    if (s) { const live = t.drawn.slot, a = live && B.shadeArena.mesh.geometry.attributes.position; let lo = 1e9, hi = -1; for (let i = 0; i < s.length; i += 3) if (seen.has(key(s, i))) { s[i + 1] += y; if (a) { a.array[(live.v * 3) + i + 1] += y; lo = Math.min(lo, i); hi = Math.max(hi, i + 3) } } if (a && hi > 0) B.shadeArena._send(a, live.v * 3 + lo, hi - lo) }
  }

  _mesh(run, p, k) {
    const e = run.e, b = p.body, g = new THREE.Group(), fence = e[0] > 4, h = p.home, s = Math.sin(h.yaw), c = Math.cos(h.yaw)
    const a = fence ? e[10][0] * Math.PI / 180 : 0, len = fence ? e[10][1] / e.n : 0, from = k * len - (fence ? e[10][1] / 2 : 0)
    for (const q of run.geo) {
      const part = fence && e.n > 1 ? clip(q, Math.cos(a), Math.sin(a), e[1] * Math.cos(a) + e[3] * Math.sin(a) + from, len, !k, k === e.n - 1) : q
      if (!part.pos.length) continue
      const n = part.pos.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), L = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        const x = part.pos[i * 3] - h.x, z = part.pos[i * 3 + 2] - h.z, u = part.nrm[i * 3], w = part.nrm[i * 3 + 2]
        P[i * 3] = x * c - z * s; P[i * 3 + 1] = part.pos[i * 3 + 1] - h.y; P[i * 3 + 2] = x * s + z * c
        N[i * 3] = u * c - w * s; N[i * 3 + 1] = part.nrm[i * 3 + 1]; N[i * 3 + 2] = u * s + w * c; L[i] = part.layer[i]
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(part.uv), 2)); geo.setAttribute('layer', new THREE.BufferAttribute(L, 1))
      const m = new THREE.Mesh(geo, this._mat(part.strip))
      m.castShadow = this.game.quality.shadows > 0; m.receiveShadow = true; m.userData.base = P.slice()
      g.add(m)
    }
    g.name = 'loose-' + p.kind
    p.mesh = g
    p.dispose = () => g.traverse((o) => o.geometry?.dispose())
    p.K.solid = true
    this.game.scene.add(g)
    this.shape(p)
    this.P._pose(p)
  }

  // the knee of a post that leans but still stands
  shape(p) {
    const b = p.body, lean = Math.acos(clamp(b.R[4], -1, 1))
    if (!p.mesh || p.fix.tree || p.fix.run.e[0] > 4 || !(b.root > 0) || lean < 0.03) return
    const x = -b.R[3], z = -b.R[5], l = Math.hypot(x, z) || 1
    for (const m of p.mesh.children) knee(m.geometry, m.userData.base, b.hy, x / l, z / l, lean)
  }

  // lit by the sun and the sky like everything that moves, with the picture of its sheet of the city
  _mat(strip) {
    let m = this.mats.get(strip)
    if (m) return m
    const S = this.game.world.strips[strip]
    this.mats.set(strip, m = this.sheetMaterial(S.material.userData.uArr, S.def.cutout ? 0.45 : 0, 'city-' + strip))
    return m
  }
  // uArr: the uniform that holds a stack of pictures; each corner says which one with `layer`
  sheetMaterial(uArr, cut, name) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: cut })
    m.name = 'loose-' + name
    m.onBeforeCompile = (s) => {
      s.uniforms.uArr = uArr
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer;\nvarying vec3 vSheet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = vec3( uv, layer );')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray uArr;\nvarying vec3 vSheet;').replace('#include <map_fragment>', 'vec4 sheet = texture( uArr, vec3( vSheet.xy, floor( vSheet.z + 0.5 ) ) );\ndiffuseColor *= sheet;')
    }
    m.customProgramCacheKey = () => 'nv-loose-city'
    return m
  }

  // ---- back to how it was ---------------------------------------------------------------------------------------------
  home(id) { if (id >= TREES) return this.trees.home(id); const key = this._run(id); return key ? { kind: LIST[key.e[0]], x: key.e[1], y: key.e[2], z: key.e[3] } : null }
  _run(id) { for (const u of this.up.values()) for (const r of u.list) if (id >= r.e.id && id < r.e.id + r.e.n) return r; return null }
  // all of a fence at once
  reset(id) {
    if (id >= TREES) return this.trees.reset(id)
    const run = this._run(id), P = this.P
    if (!run) { P.mods.delete(id); return false }
    for (let k = 0; k < run.e.n; k++) { const p = P.byId.get(run.e.id + k); if (p) P.remove(p, true); P.mods.delete(run.e.id + k) }
    if (run.out) { this._sink(run, 1); run.out = false }
    for (let k = 0; k < run.e.n; k++) this._stand(run, k)
    this._dark(run.props[0], false)
    return true
  }

  // a lamp that has gone over gives no light
  _dark(p, off = true) {
    if (!p || p.kind !== 'fix_lamp' && p.kind !== 'fix_signal') return
    this.game.events.emit('lampBroken', { x: p.home.x, y: p.home.y + p.body.hy, z: p.home.z, off })
  }

  stats() { let n = 0, out = 0; for (const u of this.up.values()) for (const r of u.list) { n += r.props.length; if (r.out) out++ } let young = 0; for (const u of this.trees.up.values()) young += u.list.length; return { tiles: this.up.size, standing: n, out, young, felled: this.trees.felled, ...this.count } }
}

// triangles of `q` between two upright planes across (dx, dz), `len` apart; the ends of a run stay open
function clip(q, dx, dz, from, len, first, last) {
  const out = { strip: q.strip, pos: [], nrm: [], uv: [], layer: [] }
  const along = (v) => v[0] * dx + v[2] * dz
  const cut = (poly, at, side) => {
    const l = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], u = (along(a) - at) * side, w = (along(b) - at) * side
      if (u >= 0) l.push(a)
      if (u >= 0 !== w >= 0) { const t = u / (u - w); l.push(a.map((v, k) => (k === 8 ? v : v + (b[k] - v) * t))) }
    }
    return l
  }
  for (let i = 0; i < q.layer.length; i += 3) {
    let poly = [0, 1, 2].map((k) => { const v = i + k; return [q.pos[v * 3], q.pos[v * 3 + 1], q.pos[v * 3 + 2], q.nrm[v * 3], q.nrm[v * 3 + 1], q.nrm[v * 3 + 2], q.uv[v * 2], q.uv[v * 2 + 1], q.layer[v]] })
    if (!first) poly = cut(poly, from, 1)
    if (!last && poly.length) poly = cut(poly, from + len, -1)
    for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) { out.pos.push(v[0], v[1], v[2]); out.nrm.push(v[3], v[4], v[5]); out.uv.push(v[6], v[7]); out.layer.push(v[8]) }
  }
  return out
}
