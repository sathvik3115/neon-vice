// Young trees and small palms break when a car runs them down; the thick ones stop it (their trunks stay part of the city).
// The plants are drawn all at once by systems/plants.js: one that falls is taken out of that list and goes on as a thing
// with the middle model of its kind.
import * as THREE from 'three'
import { Body, CYL } from '../../physics/solver.js'
import { NUM } from '../plants/data.js'

export const TREES = 3e6
const THIN = 0.15, UPTO = 120, OFF = 170

export class Trees {
  constructor(props) { this.P = props; this.game = props.game; this.up = new Map(); this.base = null; this.t = 5; this.felled = 0; this.mat = null }

  _load() {
    const D = this.game.plants?.data
    if (!D) return false
    // numbers in the order of the file: the same on every machine
    this.base = new Map(); let n = TREES
    for (const [key, p] of D.places) { this.base.set(key, n); n += p.n }
    this.kinds = D.kinds.map((k) => (k.trunk?.length && k.trunk[0][3] < THIN ? k : null))
    return n < 4e6
  }

  update() {
    if ((this.t -= 1) > 0) return
    this.t = 12
    const F = this.game.plants
    if (!F?.tiles?.size || !this.base && !this._load()) return
    const l = this.game.playerList(), far = (p) => { let b = 1e9; for (const q of l) b = Math.min(b, Math.hypot(Math.max(p.box.min.x - q.pos.x, 0, q.pos.x - p.box.max.x), Math.max(p.box.min.z - q.pos.z, 0, q.pos.z - p.box.max.z))); return b }
    for (const [key, u] of this.up) if (F.tiles.get(key) !== u.p || far(u.p) > OFF) { this.lower(key); return }
    let best = null, bd = UPTO
    for (const [key, p] of F.tiles) { if (this.up.has(key) || !p.collider) continue; const d = far(p); if (d < bd) { bd = d; best = key } }
    if (best && this.game.room('props')) { this.raise(best); this.t = 1 }
  }

  raise(key) {
    const p = this.game.plants.tiles.get(key), C = p.collider, u = { p, list: [] }, P = p.P
    this.up.set(key, u)
    C.fix ||= new Uint8Array(C.geometry.attributes.position.count)
    let v = 0
    for (let i = 0; i < p.n; i++) {
      const q = i * NUM, all = this.game.plants.data.kinds[P[q + 10]]
      if (!P[q + 11] || !all.trunk?.length) continue
      const from = v
      v += (all.trunk.length + 1) * 6
      if (!this.kinds[P[q + 10]] || all.trunk[0][3] * P[q + 4] > THIN * 1.25) continue
      C.fix.fill(1, from, v)
      const t = { u, i, q, from, n: v - from, size: P[q + 4], out: false, prop: null }
      u.list.push(t)
      this._stand(t, this.base.get(key) + i)
    }
  }

  _stand(t, id) {
    const G = this.P, P = t.u.p.P, q = t.q, k = this.kinds[P[q + 10]], m = G.mods.get(id)
    if (m && !m.s) { t.prop = null; this._hide(t, true); return }
    const s = t.size, tall = P[q + 9], r = Math.max(0.06, k.trunk[0][3] * s), H = tall / 2, crown = Math.min(1.6, (k.r || 1.5) * s * 0.55)
    const p = G._make(id, 'fix_tree', 0, 0, 0, 0)
    // it falls onto its crown: contact points at the foot and round the leaves
    const pts = []
    for (let a = 0; a < 4; a++) pts.push(Math.cos(a * 1.571) * r, -H, Math.sin(a * 1.571) * r)
    for (let a = 0; a < 6; a++) pts.push(Math.cos(a * 1.047) * crown, H * 0.45, Math.sin(a * 1.047) * crown)
    pts.push(0, H, 0)
    const mass = 26 + 900 * r * r * tall * 1.6, root = 2300 * Math.pow(r / 0.11, 2.2)
    p.K = { ...p.K, h: [r, H, r], mass, root }
    const b = p.body = new Body({ shape: CYL, h: [r, H, r], mass, mat: 'wood', pts, friction: 0.8, floats: true })
    b.prop = p
    b.place(P[q], P[q + 1] + H, P[q + 2], P[q + 3])
    p.fix = { tree: t }; p.chunk = this; p.home = { kind: 'fix_tree', x: b.x, y: b.y, z: b.z, yaw: P[q + 3] }
    t.prop = p
    if (m) { G._apply(p, m.s); b.turn(); b.keep(); this.lift(p) }
    G._settle(p)
  }

  lower(key) {
    const u = this.up.get(key)
    if (!u) return
    this.up.delete(key)
    for (const t of u.list) { if (t.prop && !t.prop.gone) this.P.remove(t.prop, true); if (t.out) this._hide(t, false) }
    if (u.p.collider) u.p.collider.fix = null
  }

  // out of the common picture and out of the solid city, or back
  _hide(t, on) {
    if (t.out === on) return
    t.out = on
    const p = t.u.p, c = p.collider?.geometry.attributes.position.array
    p.P[t.q + 4] = on ? 1e-4 : t.size
    if (c) for (let v = t.from; v < t.from + t.n; v++) c[v * 3 + 1] += on ? -1000 : 1000
    this.game.plants.version++
  }

  lift(p) {
    const t = p.fix.tree
    if (p.mesh) return
    this._hide(t, true)
    const F = this.game.plants, g = F.data.geometry, A = g.attributes, k = this.kinds[t.u.p.P[t.q + 10]], [from, n] = k.at[Math.min(1, k.mesh.length - 1)], s = t.size, H = p.body.hy
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), L = new Float32Array(n)
    for (let i = 0; i < n; i++) { const v = g.index.array[from + i]; for (let c = 0; c < 3; c++) { P[i * 3 + c] = A.position.array[v * 3 + c] * s; N[i * 3 + c] = A.normal.array[v * 4 + c] / 127 } P[i * 3 + 1] -= H; U[i * 2] = A.uv.array[v * 2]; U[i * 2 + 1] = A.uv.array[v * 2 + 1]; L[i] = A.layer.array[v] }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setAttribute('layer', new THREE.BufferAttribute(L, 1))
    this.mat ||= this.P.fixtures.sheetMaterial(F.uArr, 0.4, 'plants')
    const m = new THREE.Mesh(geo, this.mat)
    m.castShadow = this.game.quality.shadows > 0; m.receiveShadow = true; m.name = 'loose-tree'
    p.mesh = m; p.dispose = () => geo.dispose(); p.K.solid = false
    this.game.scene.add(m)
    this.P._pose(p)
  }
  broke(p) { this.felled++; const b = p.body; this.P.debris.splinter(b.x, b.y + b.hy * 0.4, b.z, 0.8, 0.5, 0.8, 14, 0.12, b.vx, 1, b.vz, [0x4f7a35, 0x6a9146, 0x3f6329], 2) }

  _of(id) { for (const u of this.up.values()) for (const t of u.list) if (this.base.get(u.p.key) + t.i === id) return t; return null }
  home(id) { const t = this._of(id), P = t?.u.p.P; return t ? { kind: 'fix_tree', x: P[t.q], y: P[t.q + 1], z: P[t.q + 2] } : null }
  reset(id) {
    const t = this._of(id)
    this.P.mods.delete(id)
    if (!t) return false
    if (t.prop && !t.prop.gone) this.P.remove(t.prop, true)
    this._hide(t, false)
    this._stand(t, id)
    return true
  }
  stop() { for (const key of [...this.up.keys()]) this.lower(key); this.mat?.dispose(); this.mat = null }
}
