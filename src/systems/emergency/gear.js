// What everybody sees of the work: the stretcher under a patient, the hose, the water and the steam.
import * as THREE from 'three'

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0)
const R = Math.random
const LINKS = 18

export class Gear {
  constructor(game) { this.game = game; this.beds = new Map(); this.hoses = new Map(); this.burn = new Map() }

  // ---- stretcher
  bed(id, on) {
    const old = this.beds.get(id)
    if (!on) { if (old) { this.game.scene.remove(old); this.beds.delete(id) } return }
    if (old) return
    if (!this.bedGeo) {
      this.bedGeo = [new THREE.BoxGeometry(0.62, 0.07, 1.95), new THREE.CylinderGeometry(0.02, 0.02, 2.5, 6).rotateX(Math.PI / 2)]
      this.bedMat = [new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.7, roughness: 0.4 })]
    }
    const g = new THREE.Group()
    g.add(new THREE.Mesh(this.bedGeo[0], this.bedMat[0]))
    for (const s of [-1, 1]) { const m = new THREE.Mesh(this.bedGeo[1], this.bedMat[1]); m.position.x = s * 0.32; g.add(m) }
    this.game.scene.add(g)
    this.beds.set(id, g)
  }

  // ---- hose: { n: npc, v: engine, w: wreck }
  hose(m) {
    const old = this.hoses.get(m.i)
    if (!m.on) { if (old) { old.snd?.stop?.(); this.game.scene.remove(old.mesh); old.mesh.dispose(); this.hoses.delete(m.i) } return }
    if (old) { old.spray = !!m.sp; old.w = m.w; return }
    this.hoseGeo ||= new THREE.CylinderGeometry(0.045, 0.045, 1, 6).rotateX(Math.PI / 2)
    this.hoseMat ||= new THREE.MeshStandardMaterial({ color: 0xc9b27a, roughness: 0.95 })
    const mesh = new THREE.InstancedMesh(this.hoseGeo, this.hoseMat, LINKS)
    mesh.frustumCulled = false
    this.game.scene.add(mesh)
    this.hoses.set(m.i, { i: m.i, v: m.v, w: m.w, spray: !!m.sp, mesh, snd: null })
  }

  // a burning vehicle or a pool of burning petrol
  source(id) { return this.game.vehicles.byId.get(id) || this.game.combat?.fires.byId.get(id) || null }

  // the fire is out
  out(id) {
    const v = this.source(id)
    this.burn.delete(id)
    if (!v) return
    v.wreckT = 60
    v.dmg.fire = 0
    if (!v.wrecked) v.hp = Math.max(v.hp, 300)
    for (let i = 0; i < 26; i++) this.game.fx.particle(v.pos.x + (R() - 0.5) * 2, v.pos.y + 0.6 + R() * 0.8, v.pos.z + (R() - 0.5) * 3, (R() - 0.5) * 0.7, 1 + R(), (R() - 0.5) * 0.7, 1.6 + R() * 1.4, 0.7, 0xe8edf2, 0.5, -0.4, 1.1)
  }

  // keep it burning until the engine has done its work
  keep(id, on) { if (on) this.burn.set(id, this.game.time + 9); else this.burn.delete(id) }

  update(dt) {
    const g = this.game
    for (const [id, until] of this.burn) { const v = this.source(id); if (!v || g.time > until) this.burn.delete(id); else if (v.wrecked) v.wreckT = Math.min(v.wreckT, 9) }
    for (const [id, bed] of this.beds) {
      const n = g.npcs.byId.get(id)
      if (!n) { this.bed(id, false); continue }
      bed.position.set(n.pos.x, n.pos.y + 0.02, n.pos.z)
      bed.rotation.y = n.yaw
    }
    for (const h of [...this.hoses.values()]) {
      const n = g.npcs.byId.get(h.i), v = g.vehicles.byId.get(h.v), w = this.source(h.w)
      if (!n?.alive || !v) { this.hose({ i: h.i }); continue }
      n.vis.boneWorld('handR', _a)
      if (!Number.isFinite(_a.x) || _a.distanceToSquared(n.pos) > 9) _a.set(n.pos.x + Math.sin(n.yaw) * 0.4, n.pos.y + 1.05, n.pos.z + Math.cos(n.yaw) * 0.4)
      _b.set(-v.def.width / 2, 0.8, -v.halfLen * 0.45).applyQuaternion(v.quat).add(v.pos)
      // from the pump down to the street, along it, and up to the hands
      const px = _b.x, py = _b.y, pz = _b.z, fy = n.pos.y + 0.06
      _c.copy(_b)
      for (let i = 1; i <= LINKS; i++) {
        const u = i / LINKS, bow = Math.sin(u * Math.PI) * 1.6 + Math.sin(u * 9) * 0.2, dx = _a.x - px, dz = _a.z - pz, l = Math.hypot(dx, dz) || 1
        const lift = u < 0.2 ? (1 - u / 0.2) ** 2 : u > 0.84 ? ((u - 0.84) / 0.16) ** 2 : 0
        const x = px + dx * u + dz / l * bow, z = pz + dz * u - dx / l * bow, y = fy + (u < 0.5 ? py - fy : _a.y - fy) * lift
        _b.set(x - _c.x, y - _c.y, z - _c.z)
        const len = _b.length() || 0.01
        _q.setFromUnitVectors(FWD, _b.multiplyScalar(1 / len))
        h.mesh.setMatrixAt(i - 1, _m.compose(_s2.set((x + _c.x) / 2, (y + _c.y) / 2, (z + _c.z) / 2), _q, _s.set(1, 1, len * 1.06)))
        _c.set(x, y, z)
      }
      h.mesh.instanceMatrix.needsUpdate = true
      if (h.spray && w) {
        _b.set(w.pos.x - _a.x, w.pos.y + 0.9 - _a.y, w.pos.z - _a.z)
        const d = _b.length() || 1, t = d / 13
        for (let i = 0; i < 4; i++) {
          const j = 0.7, f = R() * dt * 13
          g.fx.particle(_a.x + _b.x / d * f, _a.y + _b.y / d * f, _a.z + _b.z / d * f, _b.x / t + (R() - 0.5) * j, _b.y / t + 4.5 * t + (R() - 0.5) * j, _b.z / t + (R() - 0.5) * j, t * 1.05, 0.13 + R() * 0.08, 0xd9efff, 0.75, 9, 0.35)
        }
        if (R() < dt * 16) g.fx.particle(w.pos.x + (R() - 0.5) * 1.6, w.pos.y + 0.9, w.pos.z + (R() - 0.5) * 2.4, (R() - 0.5) * 0.5, 1.4 + R(), (R() - 0.5) * 0.5, 1.5, 0.6, 0xe4e8ec, 0.4, -0.3, 1)
        if (!h.snd?.playing) h.snd = g.audio?.play('spray', { loop: true, pos: n.pos, volume: 0.8 }) || h.snd
      } else if (h.snd) { h.snd.stop?.(); h.snd = null }
    }
  }

  clear() { for (const id of [...this.beds.keys()]) this.bed(id, false); for (const i of [...this.hoses.keys()]) this.hose({ i }); this.burn.clear() }
}
const FWD = new THREE.Vector3(0, 0, 1), _s2 = new THREE.Vector3()
