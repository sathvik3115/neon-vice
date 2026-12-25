// Umbrellas over everybody who has one up, in one instanced mesh.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const MAX = 48, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _c = new THREE.Color()
const COLORS = [0xe8344a, 0x22242c, 0x12b5b0, 0xffc21f, 0x7a4dff, 0xff9ec4, 0x3a62a8, 0xffffff]

export class Umbrellas {
  constructor(game) { this.game = game; this.mesh = null }

  _make() {
    const top = new THREE.SphereGeometry(0.62, 8, 3, 0, Math.PI * 2, 0, 1.05).scale(1, 0.62, 1).translate(0, -0.3, 0).toNonIndexed()
    const stick = new THREE.CylinderGeometry(0.012, 0.012, 0.85, 5).translate(0, -0.35, 0).toNonIndexed()
    const paint = (g, r) => { const a = new Float32Array(g.attributes.position.count * 3).fill(r); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g }
    top.computeVertexNormals()
    const m = this.mesh = new THREE.InstancedMesh(mergeGeometries([paint(top, 1), paint(stick, 0.25)]), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), MAX)
    m.name = 'umbrellas'; m.frustumCulled = false; m.castShadow = true; m.count = 0
    m.setColorAt(0, _c.set(0xffffff))
    this.game.scene.add(m)
  }

  warm() { if (!this.mesh) { this._make(); this.mesh.setMatrixAt(0, _m.makeScale(0, 0, 0)); this.mesh.count = 1 } }

  update() {
    let n = 0
    for (const a of this.game.npcs.list) {
      if (!a.umbrella || !a.alive || a.vehicle || n >= MAX) continue
      if (!this.mesh) this._make()
      const s = Math.sin(a.yaw), c = Math.cos(a.yaw)
      // held in the right hand, a little in front
      _p.set(a.pos.x - c * 0.14 + s * 0.14, a.pos.y + 2.32, a.pos.z + s * 0.14 + c * 0.14)
      this.mesh.setMatrixAt(n, _m.compose(_p, _q.setFromEuler(_e.set(0.1, a.yaw, 0.04, 'YXZ')), _s))
      this.mesh.setColorAt(n++, _c.set(COLORS[(a.seed | 0) % COLORS.length]))
    }
    if (!this.mesh) return
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true }
  }

  stop() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.mesh = null } }
}
