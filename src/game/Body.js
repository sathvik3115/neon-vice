import * as THREE from 'three'
import { resolveCapsule } from '../world/Collision.js'

const GRAVITY = 24
const _move = new THREE.Vector3()

// Kinematic capsule: feet at pos, driven by a wish velocity on the XZ plane.
export class Body {
  constructor(radius = 0.34, height = 1.78) {
    this.pos = new THREE.Vector3()
    this.vel = new THREE.Vector3()
    this.radius = radius
    this.height = height
    this.grounded = false
    this.swimming = false
    this.airTime = 0
    this.landSpeed = 0
  }

  // wish: desired horizontal velocity; returns landing speed (m/s) on the frame the body lands, else 0
  step(world, dt, wishX, wishZ, jump) {
    const accel = this.grounded ? 42 : 9
    const k = Math.min(1, accel * dt / Math.max(0.001, Math.hypot(wishX - this.vel.x, wishZ - this.vel.z)))
    this.vel.x += (wishX - this.vel.x) * k
    this.vel.z += (wishZ - this.vel.z) * k

    this.swimming = this.pos.y < -1.15
    if (this.swimming) {
      this.vel.y += (-1.2 - this.pos.y) * 30 * dt - this.vel.y * 6 * dt
      this.vel.x *= 0.6; this.vel.z *= 0.6
    } else if (this.grounded) {
      this.vel.y = jump ? 6.4 : -2
      if (jump) this.grounded = false
    } else {
      this.vel.y = Math.max(this.vel.y - GRAVITY * dt, -55)
    }

    const wasGrounded = this.grounded
    const preVy = this.vel.y
    const dist = this.vel.length() * dt
    const steps = Math.min(6, Math.max(1, Math.ceil(dist / (this.radius * 0.6))))
    let grounded = false
    for (let i = 0; i < steps; i++) {
      this.pos.addScaledVector(this.vel, dt / steps)
      const r = resolveCapsule(world, this.pos, this.radius, this.height)
      if (r.hit) {
        this.pos.x += r.dx; this.pos.y += r.dy; this.pos.z += r.dz
        if (r.grounded) grounded = true
        else {
          // slide: remove velocity into the surface
          const vn = this.vel.x * r.nx + this.vel.y * r.ny + this.vel.z * r.nz
          if (vn < 0) { this.vel.x -= r.nx * vn; this.vel.y -= r.ny * vn; this.vel.z -= r.nz * vn }
        }
      }
    }
    // stay glued to slopes and steps when walking down them
    if (!grounded && wasGrounded && preVy <= 0 && !jump && !this.swimming) {
      _move.copy(this.pos)
      this.pos.y -= 0.32
      const r = resolveCapsule(world, this.pos, this.radius, this.height)
      if (r.hit && r.grounded) { this.pos.x += r.dx; this.pos.y += r.dy; this.pos.z += r.dz; grounded = true } else this.pos.copy(_move)
    }
    let landed = 0
    if (grounded && !wasGrounded) { landed = -Math.min(0, preVy); this.landSpeed = landed }
    this.grounded = grounded
    this.airTime = grounded || this.swimming ? 0 : this.airTime + dt
    if (this.pos.y < -60) { this.pos.y = 40; this.vel.set(0, 0, 0) }
    return landed
  }
}
