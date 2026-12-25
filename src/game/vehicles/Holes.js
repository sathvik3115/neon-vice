// Bullet marks on one vehicle: a handful of small decals, the oldest is used again.
import * as THREE from 'three'

const MAX = 18
let shared = null
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1)

function kit() {
  if (shared) return shared
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')
  x.translate(32, 32)
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 30)
  g.addColorStop(0, 'rgba(4,4,5,1)'); g.addColorStop(0.3, 'rgba(6,6,7,1)'); g.addColorStop(0.36, 'rgba(190,190,195,.95)'); g.addColorStop(0.52, 'rgba(120,120,125,.7)'); g.addColorStop(0.7, 'rgba(30,30,32,.35)'); g.addColorStop(1, 'rgba(20,20,22,0)')
  x.fillStyle = g
  x.beginPath()
  for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI * 2, r = 24 + (i * 37 % 7); x.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
  x.fill()
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  return (shared = { geo: new THREE.PlaneGeometry(1, 1), mat: new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, metalness: 0.5, roughness: 0.5 }) })
}

export class Holes {
  constructor(body) {
    const k = kit()
    this.mesh = new THREE.InstancedMesh(k.geo, k.mat, MAX)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.mesh.raycast = () => {}
    this.next = 0
    body.add(this.mesh)
  }

  add(p, n, k = 1) {
    const size = (0.085 + Math.random() * 0.04) * k
    _q.setFromUnitVectors(Z, n)
    this.mesh.setMatrixAt(this.next, _m.compose(_p.copy(p).addScaledVector(n, 0.006), _q, _s.set(size, size, size)))
    this.next = (this.next + 1) % MAX
    this.mesh.count = Math.max(this.mesh.count, this.next || MAX)
    this.mesh.instanceMatrix.needsUpdate = true
  }

  clear() { this.mesh.count = 0; this.next = 0 }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose() }
}
