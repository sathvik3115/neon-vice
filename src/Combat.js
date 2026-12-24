import * as THREE from 'three'

const BULLET_DAMAGE  = 15
const HEADSHOT_MULT  = 2.5
const RANGE          = 300

export class Combat {
  constructor(scene, world) {
    this.scene    = scene
    this.world    = world
    this._ray     = new THREE.Raycaster()
    this._ray.firstHitOnly = true
    this._sfxPool = []
    this._muzzleFlash = this._buildMuzzle()
  }

  // Returns hit info { type:'player'|'world', id?, damage } or null
  shoot(fromPos, camCtrl, remotePlayers, net, localPlayer) {
    if (!localPlayer.shoot()) return null

    // Ray from camera center in view direction
    const cam = camCtrl.camera
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize()
    this._ray.set(cam.position, dir)
    this._ray.far = RANGE

    // Check remote players first
    const targetMeshes = Object.values(remotePlayers).map(rp => rp.mesh)
    const playerHits = this._ray.intersectObjects(targetMeshes, true)

    let hit = null

    if (playerHits.length > 0) {
      const h = playerHits[0]
      // Determine who was hit
      const hitPlayer = Object.values(remotePlayers).find(rp => {
        return rp.mesh === h.object || rp.mesh.getObjectById(h.object.id)
      })
      if (hitPlayer) {
        const isHead = h.point.y - hitPlayer.mesh.position.y > 1.2
        const dmg = isHead ? Math.round(BULLET_DAMAGE * HEADSHOT_MULT) : BULLET_DAMAGE
        hit = { type: 'player', id: hitPlayer.id, damage: dmg, point: h.point }
        net?.sendShoot(dir, hitPlayer.id, dmg)
      }
    }

    if (!hit) {
      const worldHits = this._ray.intersectObjects(this.world.collidables, false)
      if (worldHits.length > 0) {
        hit = { type: 'world', point: worldHits[0].point }
        this._spawnDecal(worldHits[0].point, worldHits[0].face?.normal)
      }
      net?.sendShoot(dir, null, 0)
    }

    this._showMuzzle(localPlayer.mesh.position)
    return hit
  }

  _spawnDecal(pos, normal) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x111111, depthWrite: false, transparent: true, opacity: 0.8 })
    )
    mesh.position.copy(pos)
    if (normal) {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
      mesh.quaternion.copy(q)
    }
    mesh.position.addScaledVector(normal ?? new THREE.Vector3(0, 1, 0), 0.01)
    this.scene.add(mesh)
    // Auto-remove after 10s
    setTimeout(() => { this.scene.remove(mesh); mesh.geometry.dispose() }, 10000)
  }

  _buildMuzzle() {
    const geo = new THREE.SphereGeometry(0.15, 6, 6)
    const mat = new THREE.MeshBasicMaterial({ color: 0xffee44 })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.visible = false
    this.scene.add(mesh)
    return mesh
  }

  _showMuzzle(pos) {
    this._muzzleFlash.position.copy(pos)
    this._muzzleFlash.position.y += 1.0
    this._muzzleFlash.visible = true
    setTimeout(() => { this._muzzleFlash.visible = false }, 60)
  }
}
