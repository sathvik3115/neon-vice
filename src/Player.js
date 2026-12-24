import * as THREE from 'three'
import { clamp } from './Utils.js'
import { ANIM } from './Protocol.js'

const WALK_SPEED  = 6
const RUN_SPEED   = 12
const GRAVITY     = -20
const JUMP_VEL    = 8
const MAX_HP      = 100

export class Player {
  constructor(scene, world) {
    this.scene  = scene
    this.world  = world
    this.pos    = new THREE.Vector3()
    this.vel    = new THREE.Vector3()
    this.yaw    = 0   // synced from camera
    this.hp     = MAX_HP
    this.alive  = true
    this.grounded = false
    this.anim   = ANIM.IDLE
    this.ammo   = 60
    this.inVehicle = null   // Vehicle instance or null
    this.id     = null      // assigned by NetManager
    this.team   = 0

    // Visual mesh (capsule placeholder)
    const geo  = new THREE.CapsuleGeometry(0.4, 1.2, 4, 8)
    const mat  = new THREE.MeshStandardMaterial({ color: 0x00bfff, roughness: 0.6 })
    this.mesh  = new THREE.Mesh(geo, mat)
    this.mesh.castShadow = true
    this.mesh.visible = false // hidden until spawn
    scene.add(this.mesh)

    // Weapon visual
    this._gunMesh = this._buildGun()
    this.mesh.add(this._gunMesh)
    this._gunMesh.position.set(0.35, 0.3, -0.5)

    this._collideDir = new THREE.Vector3()
    this._shootCooldown = 0
  }

  spawn(pos) {
    this.pos.copy(pos)
    this.vel.set(0, 0, 0)
    this.hp = MAX_HP
    this.alive = true
    this.mesh.visible = true
    this.mesh.position.copy(this.pos)
  }

  update(dt, input, camCtrl) {
    if (!this.alive || this.inVehicle) return

    this._shootCooldown = Math.max(0, this._shootCooldown - dt)
    input.flush()

    // Apply mouse look to camera
    camCtrl.applyMouseDelta(input.mouse.dx, input.mouse.dy)
    this.yaw = camCtrl.yaw

    // Movement direction (camera-relative)
    const fwd  = camCtrl.forwardDir
    const rgt  = camCtrl.rightDir
    const moveDir = new THREE.Vector3()
    if (input.forward)  moveDir.addScaledVector(fwd, 1)
    if (input.backward) moveDir.addScaledVector(fwd, -1)
    if (input.left)     moveDir.addScaledVector(rgt, -1)
    if (input.right)    moveDir.addScaledVector(rgt, 1)

    const speed = input.run ? RUN_SPEED : WALK_SPEED
    const moving = moveDir.lengthSq() > 0
    if (moving) {
      moveDir.normalize()
      // Horizontal wall collision
      this._collideDir.copy(moveDir)
      if (!this.world.wouldCollide(this.pos, this._collideDir)) {
        this.vel.x = moveDir.x * speed
        this.vel.z = moveDir.z * speed
      } else {
        // Try sliding along each axis separately
        this._collideDir.set(moveDir.x, 0, 0).normalize()
        this.vel.x = this.world.wouldCollide(this.pos, this._collideDir) ? 0 : moveDir.x * speed
        this._collideDir.set(0, 0, moveDir.z).normalize()
        this.vel.z = this.world.wouldCollide(this.pos, this._collideDir) ? 0 : moveDir.z * speed
      }

      // Face movement direction smoothly
      const targetYaw = Math.atan2(-moveDir.x, -moveDir.z)
      let d = targetYaw - this.mesh.rotation.y
      while (d >  Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      this.mesh.rotation.y += d * Math.min(dt * 12, 1)

      this.anim = input.run ? ANIM.RUN : ANIM.WALK
    } else {
      this.vel.x *= Math.pow(0.1, dt)
      this.vel.z *= Math.pow(0.1, dt)
      this.anim = ANIM.IDLE
    }

    // Gravity + jump
    if (this.grounded && input.jump) {
      this.vel.y = JUMP_VEL
      this.grounded = false
    }
    if (!this.grounded) {
      this.vel.y += GRAVITY * dt
    }

    // Integrate position
    this.pos.x += this.vel.x * dt
    this.pos.z += this.vel.z * dt
    this.pos.y += this.vel.y * dt

    // Ground snap
    const gy = this.world.groundY(this.pos.x, this.pos.z)
    const floorY = gy !== null ? gy + 1.2 : -200
    if (this.pos.y <= floorY) {
      this.pos.y = floorY
      this.vel.y = 0
      this.grounded = true
    } else {
      this.grounded = false
    }

    this.mesh.position.copy(this.pos)
    camCtrl.update(dt, this.pos, false)
  }

  takeDamage(amount, shooterId) {
    if (!this.alive) return
    this.hp = clamp(this.hp - amount, 0, MAX_HP)
    if (this.hp <= 0) this.die()
  }

  die() {
    this.alive = false
    this.anim = ANIM.DEAD
    this.mesh.rotation.x = Math.PI / 2 // fall over
  }

  respawn(pos) {
    this.hp = MAX_HP
    this.alive = true
    this.anim = ANIM.IDLE
    this.mesh.rotation.x = 0
    this.spawn(pos)
  }

  get canShoot() { return this.alive && this._shootCooldown <= 0 && this.ammo > 0 && !this.inVehicle }

  shoot() {
    if (!this.canShoot) return false
    this._shootCooldown = 0.25
    this.ammo--
    return true
  }

  // Serialise for network
  toState() {
    return {
      x: this.pos.x, y: this.pos.y, z: this.pos.z,
      ry: this.mesh.rotation.y,
      hp: this.hp, anim: this.anim, ammo: this.ammo,
      vehicleId: this.inVehicle?.id ?? null,
    }
  }

  _buildGun() {
    const g = new THREE.Group()
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.1, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.3, metalness: 0.8 })
    )
    g.add(body)
    return g
  }
}
