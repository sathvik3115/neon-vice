// All lamps of sites and road works: small glowing boxes in one instanced mesh, pools of light on the ground in another.
import * as THREE from 'three'

const CAP = 220, POOLS = 40
const OFF = new THREE.Color(0x2a2c30)
const COL = { flood: new THREE.Color(0xfff3cf), amber: new THREE.Color(0xffa41c), red: new THREE.Color(0xff2a1a), green: new THREE.Color(0x2aff62), window: new THREE.Color(0xffd98a), go: new THREE.Color(0x2aff62), wait: new THREE.Color(0xff2a1a) }
const DAY = { amber: new THREE.Color(0xb8781a), red: new THREE.Color(0x7a1f18), window: new THREE.Color(0x3a4650), flood: new THREE.Color(0xd9d6cc), go: new THREE.Color(0x1c3a26), wait: new THREE.Color(0x3a1c1a) }
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)

export class Lamps {
  constructor(game) {
    this.game = game; this.list = []; this.pools = []; this.dirty = true; this.t = 0; this.key = -1
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), CAP)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3)
    this.mesh.name = 'works-lamps'; this.mesh.count = 0
    const c = document.createElement('canvas'); c.width = c.height = 64
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,236,190,.9)'); g.addColorStop(0.45, 'rgba(255,220,160,.42)'); g.addColorStop(1, 'rgba(255,210,150,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64)
    this.pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), POOLS)
    this.pool.name = 'works-pools'; this.pool.count = 0; this.pool.visible = false
  }
  start() { const r = this.game.renderer; r.instances.add(this.game.scene, this.mesh, { far: 420 }); r.instances.add(this.game.scene, this.pool, { far: 220 }); this.on = true; this.dirty = true }
  stop() { if (!this.on) return; this.on = false; for (const m of [this.mesh, this.pool]) this.game.renderer.instances.remove(m); this.list.length = 0; this.pools.length = 0 }

  // l: { kind, x, y, z, w, h, d, yaw }; `is` may switch a signal lamp: returns true while it burns
  add(owner, l) { l.owner = owner; (l.kind === 'pool' ? this.pools : this.list).push(l); this.dirty = true; return l }
  drop(owner) { this.list = this.list.filter(l => l.owner !== owner); this.pools = this.pools.filter(l => l.owner !== owner); this.dirty = true }
  touch() { this.key = -1 }

  update(dt) {
    this.t += dt
    const night = this.game.sky.night
    if (this.dirty) {
      this.dirty = false; this.key = -1
      const put = (m, l, i) => m.setMatrixAt(i, _m.compose(_p.set(l.x, l.y, l.z), _q.setFromAxisAngle(UP, l.yaw || 0), _s.set(l.w, l.h, l.d)))
      this.mesh.count = Math.min(CAP, this.list.length); this.pool.count = Math.min(POOLS, this.pools.length)
      for (let i = 0; i < this.mesh.count; i++) put(this.mesh, this.list[i], i)
      for (let i = 0; i < this.pool.count; i++) put(this.pool, this.pools[i], i)
      this.mesh.instanceMatrix.needsUpdate = this.pool.instanceMatrix.needsUpdate = true
    }
    const on = night > 0.35, blink = this.t % 1.1 < 0.55, key = (on ? 2 : 0) + (blink ? 1 : 0)
    this.pool.visible = on; this.pool.material.opacity = Math.min(0.55, (night - 0.35) * 1.4)
    if (key === this.key) return
    this.key = key
    for (let i = 0; i < this.mesh.count; i++) {
      const l = this.list[i], k = l.kind
      let c = on ? COL[k] : DAY[k]
      if (k === 'amber') c = (i & 1 ? blink : !blink) ? COL.amber : on ? OFF : DAY.amber
      else if (k === 'red') c = blink || !on ? (on ? COL.red : DAY.red) : OFF
      else if (l.is) c = l.is() ? COL[k] : DAY[k]
      this.mesh.setColorAt(i, c)
    }
    this.mesh.instanceColor.needsUpdate = true
  }
}
