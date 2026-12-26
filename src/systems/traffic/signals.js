// Lights the traffic signals that hang over the streets of the city: three lamps per head, drawn as one instanced mesh.
// Big crossings where the city has none get masts of our own.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const MAX = 120, MASTS = 48, ARM = 3.6, TOP = 5.7, RANGE = 230, GAP = 0.39
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0)
// red hangs on the driver's left
const LAMPS = ['red', 'amber', 'green']
const ON = { red: 0xff2a18, amber: 0xffa21a, green: 0x2bff86 }, OFF = { red: 0x2c0a08, amber: 0x2a1c06, green: 0x062414 }

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
// pole at the kerb, arm over the road, a plate with three hoods like the ones the city has; faces +Z
function mastGeometry() {
  const parts = [new THREE.CylinderGeometry(0.09, 0.14, TOP + 0.2, 8).translate(0, TOP / 2 + 0.1, 0), new THREE.CylinderGeometry(0.06, 0.08, ARM + 0.7, 6).rotateZ(Math.PI / 2).translate(-ARM / 2 - 0.2, TOP, 0), box(1.24, 0.46, 0.1, -ARM, TOP, 0.12), box(0.5, 0.16, 0.5, 0, 0.08, 0)]
  for (const k of [-1, 0, 1]) parts.push(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 10, 1, true).rotateX(Math.PI / 2).translate(-ARM + k * GAP, TOP, 0.26))
  return mergeGeometries(parts.map(g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g }))
}

export class Signals {
  constructor(game, roads) {
    this.game = game; this.roads = roads; this.near = []; this.t = 0
    // masts of our own: right-hand kerb at the far side would hide behind buildings, so they stand at the stop line
    this.masts = []
    this.heads = roads.signals.slice()
    for (const j of roads.junctions) if (j.masts) for (const a of j.approaches) {
      if (!a.lanesIn.length) continue
      const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), off = a.width / 2 + 0.75
      const m = { x: a.x - fz * off + fx * 3.6, z: a.z + fx * off + fz * 3.6, y: a.y, yaw: a.yaw + Math.PI }
      this.masts.push(m)
      // the arm points to the left as the drivers see it
      this.heads.push({ junction: j.id, approach: a.id, x: m.x + fz * ARM - fx * 0.2, y: m.y + TOP, z: m.z - fx * ARM - fz * 0.2, yaw: m.yaw, mast: m })
    }
  }

  start() {
    if (!this.mesh) {
      this.mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.135, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX * 3)
      this.mesh.frustumCulled = false
      this.mesh.name = 'signals'
      this.mesh.setColorAt(0, _c.set(0))
    }
    if (!this.pole && this.masts.length) {
      this.pole = new THREE.InstancedMesh(mastGeometry(), new THREE.MeshLambertMaterial({ color: 0x8b8d88, side: THREE.DoubleSide }), MASTS)
      this.pole.frustumCulled = false
      this.pole.castShadow = true
      this.pole.name = 'signal-masts'
    }
    if (this.pole) { this.pole.count = 0; this.game.scene.add(this.pole) }
    this.mesh.count = 0
    this.near.length = 0
    this.game.scene.add(this.mesh)
    this.t = 0
  }

  stop() { this.mesh?.removeFromParent(); this.pole?.removeFromParent(); this.near.length = 0 }

  update(dt) {
    if ((this.t -= dt) <= 0) { this.t = 1; this._collect() }
    let dirty = false
    for (let i = 0; i < this.near.length; i++) {
      const n = this.near[i], st = this.roads.lightState(n.h.junction, n.h.approach)
      if (st === n.st) continue
      n.st = st; dirty = true
      for (let k = 0; k < 3; k++) { const on = st === LAMPS[k]; this.mesh.setColorAt(i * 3 + k, _c.set((on ? ON : OFF)[LAMPS[k]]).multiplyScalar(on ? 3 : 1)) /* gfx: lit lamps are brighter than 1 so bloom finds them */ }
    }
    if (dirty) this.mesh.instanceColor.needsUpdate = true
  }

  _collect() {
    const f = this.game._focus ?? this.game.camera.position, list = []
    for (const h of this.heads) if ((h.x - f.x) ** 2 + (h.z - f.z) ** 2 < RANGE * RANGE && list.length < MAX) list.push(h)
    if (list.length === this.near.length && list.every((h, i) => this.near[i].h === h)) return
    this.near = list.map((h) => ({ h, st: null }))
    let n = 0
    for (const h of list) {
      const m = h.mast
      if (!m || n >= MASTS) continue
      if (!m.set) { m.set = true; const g = this.game.nav.heightAt(m.x, m.z), dy = g !== null && Math.abs(g - m.y) < 0.8 ? g - m.y : 0.1; m.y += dy; h.y += dy }
      this.pole.setMatrixAt(n++, _m.compose(_p.set(m.x, m.y, m.z), _q.setFromAxisAngle(UP, m.yaw), _s))
    }
    if (this.pole) { this.pole.count = n; this.pole.instanceMatrix.needsUpdate = true }
    list.forEach((h, i) => {
      _q.setFromAxisAngle(UP, h.yaw)
      const nx = Math.sin(h.yaw), nz = Math.cos(h.yaw)
      // facing the lamps, red is the left one: that is -x of a disc that looks along the head's yaw
      for (let k = 0; k < 3; k++) { const o = (k - 1) * GAP; this.mesh.setMatrixAt(i * 3 + k, _m.compose(_p.set(h.x + nz * o + nx * 0.06, h.y, h.z - nx * o + nz * 0.06), _q, _s)) }
    })
    this.mesh.count = list.length * 3
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
