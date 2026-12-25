import * as THREE from 'three'

const _target = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _want = new THREE.Vector3()
const _hit = {}
const _fwd = new THREE.Vector3()

export class CameraRig {
  constructor(camera) {
    this.camera = camera
    this.yaw = Math.PI
    this.pitch = 0.18
    this.dist = 3.7
    this.sens = 0.0023
    this.invertY = false
    this.baseFov = 70
    this.shake = 0
    this.idle = 0
    this.aimDir = new THREE.Vector3(0, 0, 1)
    this.aimOrigin = new THREE.Vector3()
  }

  // mode: 'foot' | 'aim' | 'car'; target is feet / car origin
  update(dt, world, input, target, mode, opts = {}) {
    const look = Math.abs(input.lookDX) + Math.abs(input.lookDY)
    this.yaw -= input.lookDX * this.sens * (mode === 'aim' ? 0.6 : 1)
    this.pitch = THREE.MathUtils.clamp(this.pitch + input.lookDY * this.sens * (this.invertY ? -1 : 1) * (mode === 'aim' ? 0.6 : 1), -1.15, 1.25)
    this.idle = look > 0 ? 0 : this.idle + dt

    let dist = 3.7, height = 1.72, side = 0, fov = this.baseFov
    if (mode === 'aim') { dist = 2.0; height = 1.72; side = 0.62; fov = this.baseFov - 9 }
    if (mode === 'car') {
      const sp = opts.speed || 0
      dist = (opts.length || 5) * 0.82 + 2.4 + Math.min(2.6, sp * 0.05); height = 0.95 + (opts.height || 1.5) * 0.5; fov = this.baseFov + Math.min(12, sp * 0.26)
      // drift back behind the car when the player is not steering the camera
      if (this.idle > 1.1 && sp > 2 && opts.yaw !== undefined) {
        let d = (opts.yaw + Math.PI + (opts.reverse ? Math.PI : 0)) - this.yaw
        d = Math.atan2(Math.sin(d), Math.cos(d))
        this.yaw += d * Math.min(1, dt * 2.2)
        this.pitch += (0.13 - this.pitch) * Math.min(1, dt * 1.5)
      }
      if (opts.lookBack) dist = -dist
    }
    this.dist += (Math.abs(dist) - this.dist) * Math.min(1, dt * 9)
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 8)
    this.camera.updateProjectionMatrix()

    const cp = Math.cos(this.pitch), sp2 = Math.sin(this.pitch)
    // camera sits opposite the view direction
    _fwd.set(-Math.sin(this.yaw) * cp, -sp2, -Math.cos(this.yaw) * cp)
    if (mode === 'car' && opts.lookBack) _fwd.x = -_fwd.x, _fwd.z = -_fwd.z
    _target.set(target.x, target.y + height, target.z)
    if (side) { _target.x += -Math.cos(this.yaw) * -side; _target.z += Math.sin(this.yaw) * -side }
    _dir.copy(_fwd).negate()
    let d = this.dist
    if (world) {
      const h = world.raycast(_target, _dir, this.dist + 0.3, _hit)
      if (h) d = Math.max(0.35, h.distance - 0.3)
    }
    _want.copy(_target).addScaledVector(_dir, d)
    if (_want.y < 0.25) _want.y = 0.25
    this.camera.position.copy(_want)
    if (this.shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake
      this.camera.position.y += (Math.random() - 0.5) * this.shake
      this.shake *= Math.exp(-dt * 9)
    }
    _want.copy(this.camera.position).add(_fwd)
    this.camera.lookAt(_want)
    this.aimDir.copy(_fwd)
    this.aimOrigin.copy(this.camera.position)
  }

  // yaw of the view direction on the ground plane (0 = +Z)
  get viewYaw() { return this.yaw + Math.PI }
}
