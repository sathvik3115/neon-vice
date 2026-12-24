import * as THREE from 'three'
import { ANIM, TEAM } from './Protocol.js'

const INTERP_SPEED = 10

const TEAM_COLORS = {
  [TEAM.NONE]: 0x888888,
  [TEAM.A]: 0x1a9fd8,
  [TEAM.B]: 0xe8192c,
}

export class RemotePlayer {
  constructor(scene, id, team = TEAM.NONE) {
    this.id   = id
    this.team = team
    this.hp   = 100
    this.alive = true

    // Target state (from network)
    this._targetPos = new THREE.Vector3()
    this._targetRy  = 0

    // Visual
    const color = TEAM_COLORS[team] ?? 0x888888
    const geo  = new THREE.CapsuleGeometry(0.4, 1.2, 4, 8)
    const mat  = new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
    this.mesh  = new THREE.Mesh(geo, mat)
    this.mesh.castShadow = true
    scene.add(this.mesh)

    // Nametag (sprite label above head)
    this._label = this._makeLabel(id)
    this.mesh.add(this._label)
    this._label.position.set(0, 1.4, 0)
  }

  applyState(state) {
    this._targetPos.set(state.x, state.y, state.z)
    this._targetRy  = state.ry
    this.hp   = state.hp
    this.alive = state.hp > 0
    if (!this.alive) this.mesh.rotation.x = Math.PI / 2
    else this.mesh.rotation.x = 0
  }

  update(dt) {
    // Interpolate towards server state
    this.mesh.position.lerp(this._targetPos, Math.min(INTERP_SPEED * dt, 1))
    let d = this._targetRy - this.mesh.rotation.y
    while (d >  Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    this.mesh.rotation.y += d * Math.min(INTERP_SPEED * dt, 1)
  }

  destroy(scene) {
    scene.remove(this.mesh)
    this.mesh.geometry.dispose()
  }

  _makeLabel(id) {
    const canvas = document.createElement('canvas')
    canvas.width  = 256
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'rgba(0,0,0,0.5)'
    ctx.fillRect(0, 0, 256, 64)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 28px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(id.slice(0, 8), 128, 32)
    const tex = new THREE.CanvasTexture(canvas)
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false })
    const sprite = new THREE.Sprite(mat)
    sprite.scale.set(1.5, 0.4, 1)
    return sprite
  }
}
