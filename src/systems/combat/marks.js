// Bullet holes on walls and the brass on the ground. Both are fixed pools: the oldest is used again.
import * as THREE from 'three'

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), Z = new THREE.Vector3(0, 0, 1)
let map = null
function picture() {
  if (map) return map
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')
  x.translate(32, 32)
  // chipped rim, dark middle, soot
  let g = x.createRadialGradient(0, 0, 5, 0, 0, 31)
  g.addColorStop(0, 'rgba(20,18,16,.75)'); g.addColorStop(0.45, 'rgba(40,36,32,.3)'); g.addColorStop(1, 'rgba(40,36,32,0)')
  x.fillStyle = g; x.fillRect(-32, -32, 64, 64)
  x.fillStyle = 'rgba(214,206,192,.85)'; x.beginPath()
  for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, r = 11 + (i * 53 % 7); x.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
  x.fill()
  g = x.createRadialGradient(0, 0, 0, 0, 0, 10)
  g.addColorStop(0, 'rgba(5,5,6,1)'); g.addColorStop(0.7, 'rgba(18,16,15,1)'); g.addColorStop(1, 'rgba(60,54,48,.4)')
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, 10, 0, 7); x.fill()
  map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
  return map
}

export class Marks {
  constructor(game) {
    this.game = game
    const n = game.quality.name === 'low' ? 40 : 110
    this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: picture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n)
    this.brass = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.03, 6), new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.8, roughness: 0.35 }), 36)
    for (const m of [this.holes, this.brass]) { m.frustumCulled = false; m.count = 0; m.raycast = () => {}; game.scene.add(m) }
    this.holes.renderOrder = 2
    this.next = 0; this.cap = n
    this.shells = Array.from({ length: 36 }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, floor: 0, k: 1, rang: false, at: new THREE.Vector3() }))
    this.shell = 0; this.flying = 0
  }

  hole(x, y, z, nx, ny, nz, size = 1) {
    if (!(nx * nx + ny * ny + nz * nz > 0.5)) return
    const s = (0.075 + Math.random() * 0.035) * size
    _q.setFromUnitVectors(Z, _p.set(nx, ny, nz)).multiply(_q2.setFromAxisAngle(Z, Math.random() * 6.28))
    this.holes.setMatrixAt(this.next, _m.compose(_p.set(x + nx * 0.008, y + ny * 0.008, z + nz * 0.008), _q, _s.set(s, s, s)))
    this.next = (this.next + 1) % this.cap
    this.holes.count = Math.max(this.holes.count, this.next || this.cap)
    this.holes.instanceMatrix.needsUpdate = true
  }

  // out to the right of whoever fired
  eject(a, at, big = false) {
    const c = this.game.camera.position
    if ((at.x - c.x) ** 2 + (at.z - c.z) ** 2 > 400) return
    const s = this.shells[this.shell]; this.shell = (this.shell + 1) % 36
    const rx = -Math.cos(a.yaw), rz = Math.sin(a.yaw), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), v = 1.6 + Math.random()
    s.t = 0; s.x = at.x - fx * 0.3; s.y = at.y; s.z = at.z - fz * 0.3
    s.vx = rx * v + a.vel.x; s.vy = 1.8 + Math.random(); s.vz = rz * v + a.vel.z
    s.r = Math.random() * 6; s.w = 12 + Math.random() * 14; s.floor = a.vehicle ? a.vehicle.pos.y : a.pos.y; s.k = big ? 2 : 1; s.rang = false
    this.flying++
  }

  update(dt) {
    if (!this.flying) return
    this.flying = 0
    for (let i = 0; i < 36; i++) {
      const s = this.shells[i]
      if (s.t > 6) { if (s.t < 9) { s.t = 9; this.brass.setMatrixAt(i, _m.makeScale(0, 0, 0)) } continue }
      s.t += dt; this.flying++
      const lie = s.y <= s.floor + 0.01 && Math.abs(s.vy) < 0.4
      if (!lie) {
        s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.r += s.w * dt
        if (s.y < s.floor + 0.008) {
          s.y = s.floor + 0.008; s.vy = -s.vy * 0.35; s.vx *= 0.5; s.vz *= 0.5; s.w *= 0.5
          if (!s.rang) { s.rang = true; this.game.audio?.play('shell', { pos: s.at.set(s.x, s.y, s.z), volume: 0.25 }) }
        }
      } else if (s.lay === s.t) continue
      _q.setFromEuler(_e.set(lie ? Math.PI / 2 : s.r, s.r * 0.7, 0))
      this.brass.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(s.k, s.k, s.k)))
    }
    this.brass.count = 36
    this.brass.instanceMatrix.needsUpdate = true
  }

  dispose() { for (const m of [this.holes, this.brass]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose() } }
}
