// What marks the course besides the coloured cylinder: rings in the air, pairs of buoys on the water, a chequered line.
import * as THREE from 'three'

const mats = {}
const mat = (k, o) => (mats[k] ||= new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...o }))
let ringG, buoyG, poleG
const _hit = {}, _n = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)

function buoy(m) {
  buoyG ||= new THREE.CylinderGeometry(0.55, 1.1, 1.5, 14); poleG ||= new THREE.CylinderGeometry(0.3, 0.3, 2.6, 8)
  const g = new THREE.Group(), a = new THREE.Mesh(buoyG, m), b = new THREE.Mesh(poleG, m)
  a.position.y = 0.4; b.position.y = 2.2
  g.add(a, b); g.scale.setScalar(1.7)
  return g
}

export class Gates {
  constructor(game, kind) {
    this.game = game; this.kind = kind
    this.group = new THREE.Group()
    const now = mat('now', { color: 0xff3df0 }), next = mat('next', { color: 0x3ec8ff, transparent: true, opacity: 0.55 })
    this.sets = [now, next].map((m) => {
      const g = new THREE.Group()
      if (kind === 'heli') { ringG ||= new THREE.TorusGeometry(10, 0.55, 10, 44); g.add(new THREE.Mesh(ringG, m)) } else if (kind === 'boat') for (const s of [1, -1]) { const b = buoy(m); b.position.x = s * 14; g.add(b) }
      g.visible = false
      this.group.add(g)
      return g
    })
    game.scene.add(this.group)
  }

  // the gate to pass now and the one after it
  set(a, b) {
    ;[a, b].forEach((p, i) => {
      const g = this.sets[i]
      g.visible = !!p && this.kind !== 'car'
      if (g.visible) { g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw }
    })
  }

  // a chequered line across the road
  line(p, width = 11) {
    const g = this.game.world.ground(p.x, p.z, p.y + 1.5, 4, _hit)
    if (!g || this.strip) return
    const c = document.createElement('canvas'), n = 18
    c.width = n * 8; c.height = 24
    const x = c.getContext('2d')
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { x.fillStyle = (i + j) % 2 ? '#15151a' : '#f2f2ee'; x.fillRect(i * 8, j * 8, 8, 8) }
    const tex = new THREE.CanvasTexture(c)
    tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace
    this.strip = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
    this.strip.position.set(p.x, g.y + 0.03, p.z)
    this.strip.quaternion.setFromUnitVectors(UP, _n.copy(g.normal || UP)).multiply(_q.setFromAxisAngle(UP, p.yaw))
    this.strip.receiveShadow = true
    this.group.add(this.strip)
  }

  remove() {
    this.group.removeFromParent()
    if (this.strip) { this.strip.geometry.dispose(); this.strip.material.map.dispose(); this.strip.material.dispose() }
  }
}
