// Drawing of props: one instanced mesh per kind, grown when needed. A resting prop costs nothing here.
import * as THREE from 'three'
import { KINDS, geometryOf } from './kinds.js'
import { crumple } from './bent.js'
import { whenPacked } from './pack.js'

const _c = new THREE.Color()

export class Stock {
  constructor(game, mat) {
    this.game = game; this.mat = mat
    this.kinds = {}
    this.dirty = new Set()
    this.off = whenPacked((names) => this.redress(names))
    this.glass = new THREE.MeshLambertMaterial({ color: 0xb8dde4, transparent: true, opacity: 0.32, depthWrite: false, emissive: 0x16262a })
  }
  _mesh(k, cap, old) {
    // 'barrel~2': the second degree of dent of a barrel
    const [kind, dent] = k.split('~'), K = KINDS[kind], m = new THREE.InstancedMesh(old ? old.geometry : K.glass ? new THREE.BoxGeometry(2, 2, 2) : dent ? crumple(geometryOf(kind), K, +dent) : geometryOf(kind), K.glass ? this.glass : this.mat, cap)
    m.name = 'prop-' + k
    m.frustumCulled = false
    m.receiveShadow = !K.glass
    m.castShadow = !K.glass && !K.small && this.game.quality.shadows > 0
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.setColorAt(0, _c.set(0xffffff))
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); this.game.renderer.instances.remove(old); old.dispose() }
    this.game.renderer.instances.add(this.game.scene, m)
    return m
  }
  // the models of the prop pack have come in: what was drawn with others is drawn anew
  redress(names) {
    for (const k in KINDS) if (names.includes(k)) KINDS[k].ready = null // made for the vendors before the pack was there
    for (const k in this.kinds) {
      const s = this.kinds[k]
      const [kind, dent] = k.split('~')
      if (!names.includes(KINDS[kind].from || kind)) continue
      this.game.renderer.instances.remove(s.mesh)
      s.mesh.geometry.dispose(); s.mesh.geometry = dent ? crumple(geometryOf(kind), KINDS[kind], +dent) : geometryOf(kind)
      this.game.renderer.instances.add(this.game.scene, s.mesh)
    }
  }
  show(p) {
    if (p.slot >= 0 || p.K.city) return
    const look = p.look, s = this.kinds[look] || (this.kinds[look] = { mesh: this._mesh(look, p.dent ? 6 : KINDS[p.kind].max || 8), list: [] })
    if (s.list.length >= s.mesh.instanceMatrix.count) s.mesh = this._mesh(look, s.list.length * 2, s.mesh)
    p.slot = s.list.length
    s.list.push(p)
    s.mesh.setColorAt(p.slot, _c.set(p.tint)); s.mesh.instanceColor.needsUpdate = true
    this.write(p)
    s.mesh.count = s.list.length; s.mesh.visible = true
  }
  // drawn with another model from now on; was: what it looked like
  relook(p, was) { if (p.slot < 0) return; this.hide(p, was); this.show(p) }
  hide(p, look = p.look) {
    if (p.slot < 0) return
    const s = this.kinds[look], last = s.list.pop()
    if (last !== p) { s.list[p.slot] = last; last.slot = p.slot; s.mesh.setColorAt(last.slot, _c.set(last.tint)); s.mesh.instanceColor.needsUpdate = true; this.write(last) }
    p.slot = -1
    s.mesh.count = s.list.length; s.mesh.visible = s.list.length > 0
  }
  // alpha: share of the next step, for what is moving
  write(p, alpha = 1) {
    if (p.slot < 0) return
    const h = p.body, b = h.show(alpha, _s), R = matrix(b), mesh = this.kinds[p.look].mesh, a = mesh.instanceMatrix.array, o = p.slot * 16, g = p.kind === 'pane'
    const x = g ? h.hx : p.scale, y = g ? h.hy : p.scale, z = g ? h.hz : p.scale
    a[o] = R[0] * x; a[o + 1] = R[3] * x; a[o + 2] = R[6] * x; a[o + 3] = 0
    a[o + 4] = R[1] * y; a[o + 5] = R[4] * y; a[o + 6] = R[7] * y; a[o + 7] = 0
    a[o + 8] = R[2] * z; a[o + 9] = R[5] * z; a[o + 10] = R[8] * z; a[o + 11] = 0
    a[o + 12] = b.x; a[o + 13] = b.y; a[o + 14] = b.z; a[o + 15] = 1
    this.dirty.add(mesh)
  }
  flush() { for (const m of this.dirty) m.instanceMatrix.needsUpdate = true; this.dirty.clear() }
  dispose() {
    this.off()
    for (const k in this.kinds) { const m = this.kinds[k].mesh; this.game.renderer.instances.remove(m); m.geometry.dispose(); m.dispose() }
    this.kinds = {}
    this.glass.dispose()
  }
}

const _s = {}, _R = new Float64Array(9)
function matrix({ qx: x, qy: y, qz: z, qw: w }) {
  const R = _R
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y)
  R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x)
  R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y)
  return R
}
