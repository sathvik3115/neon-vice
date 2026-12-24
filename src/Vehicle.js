import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { CAR_COLORS } from './Utils.js'

const MAX_SPEED    = 30    // units/s
const ACCEL        = 18
const BRAKE        = 30
const FRICTION     = 8
const TURN_SPEED   = 1.6   // rad/s at max turn
const TURN_GRIP    = 0.92  // how much lateral velocity is killed per frame
const ENTRY_DIST   = 4.0

const CAR_MODELS = [
  { id: 0, url: '/vehicles/car_24.obj',  name: 'Infernus',  color: CAR_COLORS[0] },
  { id: 1, url: '/vehicles/car_43.obj',  name: 'Banshee',   color: CAR_COLORS[1] },
  { id: 2, url: '/vehicles/car_49.obj',  name: 'Cheetah',   color: CAR_COLORS[2] },
  { id: 3, url: '/vehicles/car_63.obj',  name: 'Admiral',   color: CAR_COLORS[3] },
  { id: 4, url: '/vehicles/car_72.obj',  name: 'Sentinel',  color: CAR_COLORS[4] },
  { id: 5, url: '/vehicles/car_79.obj',  name: 'Comet',     color: CAR_COLORS[5] },
]

export class VehicleManager {
  constructor(scene) {
    this.scene    = scene
    this.vehicles = []
    this._loader  = new OBJLoader()
    this._nextId  = 0
  }

  // Spawn n vehicles at given positions
  spawnAll(world, positions) {
    for (let i = 0; i < positions.length; i++) {
      const def = CAR_MODELS[i % CAR_MODELS.length]
      const v = new Vehicle(this._nextId++, def, this.scene, this._loader, world)
      v.setPosition(positions[i])
      this.vehicles.push(v)
    }
  }

  update(dt, input, player) {
    for (const v of this.vehicles) v.update(dt, input, player)
  }

  nearest(pos) {
    let best = null, bestD = Infinity
    for (const v of this.vehicles) {
      const d = pos.distanceTo(v.pos)
      if (d < bestD) { bestD = d; best = v }
    }
    return bestD < ENTRY_DIST ? best : null
  }

  byId(id) { return this.vehicles.find(v => v.id === id) ?? null }
}

export class Vehicle {
  constructor(id, def, scene, loader, world) {
    this.id      = id
    this.def     = def
    this.scene   = scene
    this.world   = world
    this.pos     = new THREE.Vector3()
    this.yaw     = 0
    this.speed   = 0     // forward speed
    this.alive   = true
    this.driver  = null  // Player or null
    this._mesh   = null
    this._mat    = new THREE.MeshStandardMaterial({
      color: def.color, roughness: 0.3, metalness: 0.7,
    })

    // Build a placeholder box while OBJ loads
    this._buildPlaceholder(scene)
    this._loadMesh(loader)
  }

  _buildPlaceholder(scene) {
    const geo = new THREE.BoxGeometry(2, 1, 4.5)
    this._mesh = new THREE.Mesh(geo, this._mat)
    this._mesh.castShadow = true
    scene.add(this._mesh)
  }

  _loadMesh(loader) {
    loader.load(this.def.url, (obj) => {
      obj.traverse(c => {
        if (c.isMesh) {
          c.material = this._mat
          c.castShadow = true
        }
      })
      // Auto-scale to reasonable car size (~4.5m long)
      const box = new THREE.Box3().setFromObject(obj)
      const size = box.getSize(new THREE.Vector3())
      const scale = 4.5 / Math.max(size.x, size.y, size.z)
      obj.scale.setScalar(scale)

      this.scene.remove(this._mesh)
      this._mesh.geometry.dispose()
      this._mesh = obj
      this._mesh.position.copy(this.pos)
      this._mesh.rotation.y = this.yaw
      this.scene.add(this._mesh)
    }, undefined, (err) => {
      console.warn(`[Vehicle] Failed to load ${this.def.url}:`, err.message)
      // Keep placeholder box
    })
  }

  setPosition(pos) {
    this.pos.copy(pos)
    if (this._mesh) this._mesh.position.copy(pos)
  }

  update(dt, input, player) {
    if (this.driver !== player) return

    const fwd   = input.forward  ? 1 : 0
    const back  = input.backward ? 1 : 0
    const left  = input.left     ? 1 : 0
    const right = input.right    ? 1 : 0

    // Throttle / brake
    if (fwd)  this.speed = Math.min(this.speed + ACCEL * dt, MAX_SPEED)
    if (back) this.speed = this.speed > 0
                ? Math.max(0, this.speed - BRAKE * dt)
                : Math.max(-MAX_SPEED * 0.5, this.speed - ACCEL * 0.6 * dt)
    if (!fwd && !back) {
      this.speed *= Math.pow(FRICTION / 100, dt)
      if (Math.abs(this.speed) < 0.05) this.speed = 0
    }

    // Steering (only when moving)
    const turnFactor = Math.min(Math.abs(this.speed) / 5, 1)
    if (left)  this.yaw += TURN_SPEED * turnFactor * dt * Math.sign(this.speed)
    if (right) this.yaw -= TURN_SPEED * turnFactor * dt * Math.sign(this.speed)

    // Move forward in yaw direction
    const sinYaw = Math.sin(this.yaw)
    const cosYaw = Math.cos(this.yaw)
    this.pos.x += sinYaw * this.speed * dt
    this.pos.z += cosYaw * this.speed * dt

    // Ground snap
    const gy = this.world.groundY(this.pos.x, this.pos.z)
    if (gy !== null) this.pos.y = gy + 0.5
    else this.pos.y = Math.max(this.pos.y - 9.8 * dt, -100)

    if (this._mesh) {
      this._mesh.position.copy(this.pos)
      this._mesh.rotation.y = this.yaw
    }

    // Carry driver
    if (this.driver) {
      this.driver.pos.copy(this.pos)
      this.driver.pos.y += 1.0
      this.driver.mesh.position.copy(this.driver.pos)
      this.driver.mesh.rotation.y = this.yaw
    }
  }

  enter(player, camCtrl) {
    this.driver = player
    player.inVehicle = this
    player.mesh.visible = false
    camCtrl._arm.onFoot = camCtrl._arm.inVehicle ?? 8
  }

  exit(player, camCtrl) {
    this.driver = null
    player.inVehicle = null
    player.pos.copy(this.pos)
    player.pos.x += Math.sin(this.yaw + Math.PI / 2) * 2.5
    player.mesh.visible = true
    this.speed = 0
    camCtrl._arm.onFoot = 5
  }

  toState() {
    return {
      id: this.id,
      x: this.pos.x, y: this.pos.y, z: this.pos.z,
      ry: this.yaw, speed: this.speed,
      driverId: this.driver?.id ?? null,
    }
  }
}
