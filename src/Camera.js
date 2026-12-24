import * as THREE from 'three'
import { clamp } from './Utils.js'

const PITCH_MIN = -0.4
const PITCH_MAX =  1.0
const SENS_X = 0.002
const SENS_Y = 0.002
const SPRING_K = 10 // how fast camera catches up

export class CameraController {
  constructor(camera) {
    this.camera = camera
    this.yaw   = 0
    this.pitch = 0.3
    this._arm = { onFoot: 5, inVehicle: 8 }
    this._height = { onFoot: 1.5, inVehicle: 2.5 }
    this._current = new THREE.Vector3()
  }

  get armLength() { return this._arm.onFoot }
  get heightOffset() { return this._height.onFoot }

  // forward direction the player/vehicle should face (XZ plane)
  get forwardDir() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
  }

  // right direction (XZ plane)
  get rightDir() {
    return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
  }

  applyMouseDelta(dx, dy) {
    this.yaw   -= dx * SENS_X
    this.pitch  = clamp(this.pitch - dy * SENS_Y, PITCH_MIN, PITCH_MAX)
  }

  update(dt, targetPos, inVehicle = false) {
    const arm    = inVehicle ? this._arm.inVehicle    : this._arm.onFoot
    const height = inVehicle ? this._height.inVehicle : this._height.onFoot

    // Desired camera position: behind + above target
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * arm * Math.cos(this.pitch),
      arm * Math.sin(this.pitch) + height,
      Math.cos(this.yaw) * arm * Math.cos(this.pitch),
    )

    const desired = targetPos.clone().add(offset)

    // Spring follow
    const k = SPRING_K * dt
    this._current.lerp(desired, Math.min(k, 1))
    this.camera.position.copy(this._current)

    // Look at target's eye level
    const lookAt = targetPos.clone()
    lookAt.y += height * 0.5
    this.camera.lookAt(lookAt)
  }

  snapTo(pos) {
    this._current.copy(pos)
  }
}
