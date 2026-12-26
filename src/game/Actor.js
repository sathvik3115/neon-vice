import * as THREE from 'three'
import { Humanoid, randomLook, SEAT } from '../chars/Humanoid.js'
import { CHAR_SCALE } from './Scale.js'

const _v = new THREE.Vector3()
const _local = new THREE.Vector3()
const _gr = {}

export const TEAM_COLOR = { 1: 0xff3d7f, 2: 0x19d3ff } // ui: Flamingos pink, Kingfishers cyan, as in every menu

// Anything humanoid in the world: local player, remote players, pedestrians, enemies, police.
export class Actor {
  constructor(game, { id, kind = 'civilian', look, team = 0, name = '', seed = 0 }) {
    this.game = game
    this.id = id
    this.kind = kind
    this.team = team
    this.name = name
    this.isPlayer = kind === 'player'
    this.look = look || randomLook(seed, kind === 'enemy' ? 'gang_a' : kind)
    Humanoid.stage = [game.renderer.three, game.scene, game.camera, () => game.renderer.post?.scene || game.renderer.plain?.target || null] // people: shaders are built beside the game
    this.vis = new Humanoid({ ...this.look, height: (this.look.height ?? 1.8) * CHAR_SCALE })
    if (team && this.isPlayer) this.vis.setTeamColor(TEAM_COLOR[team])
    // lets deaths and knock-downs fall as a ragdoll onto the real floor
    this.vis.setGround?.((x, z, y) => { const hit = game.world.ground(x, z, y + 1.2, 3.5, _gr); return hit ? hit.y : null })
    game.scene.add(this.vis.root)
    this.pos = new THREE.Vector3()
    this.vel = new THREE.Vector3()
    this.yaw = 0
    this.hp = 100
    this.maxHp = 100
    this.armor = 0
    this.alive = true
    this.weapon = null
    this.aiming = false
    this.aimPitch = 0
    this.grounded = true
    this.crouch = false
    this.emote = null
    this.vehicle = null
    this.seat = 0
    this.steer = 0
    this.deadT = 0
    this.lastHitBy = null
    this.remote = false
    this.net = null
  }

  // seconds the reload takes
  playReload() { return this.vis.reload() }
  playFire() { this.vis.fire() }

  damage(amount, from = null, dir = null, zone = 'torso') {
    if (!this.alive) return false
    if (zone === 'head') amount *= 2.2
    else if (zone === 'legs') amount *= 0.75
    if (this.armor > 0) { const a = Math.min(this.armor, amount * 0.7); this.armor -= a; amount -= a }
    this.hp -= amount
    this.lastHitBy = from
    if (dir) { _local.copy(dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -this.yaw); this.vis.hit(_local) }
    if (this.hp <= 0) { this.kill(dir); return true }
    return false
  }

  kill(dir = null) {
    if (!this.alive) return
    this.hp = 0
    this.alive = false
    this.deadT = 0
    if (dir) { _local.copy(dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -this.yaw); this.vis.die(_local) } else this.vis.die()
    if (this.vehicle) this.vehicle.removeOccupant(this)
  }

  revive(hp = 100) {
    this.hp = hp
    this.maxHp = Math.max(this.maxHp, hp)
    this.alive = true
    this.vis.revive()
    this.vis.snap()
  }

  // push simulation state into the animated model
  updateVisual(dt, cam) {
    const v = this.vis
    if (this.vehicle) {
      const car = this.vehicle
      const seat = car.def.seats[Math.min(this.seat, car.def.seats.length - 1)]
      _v.set(seat[0], seat[1] - SEAT.hipHeight * v.scale, seat[2])
      v.root.position.copy(_v).applyQuaternion(car.quat).add(car.pos)
      v.root.quaternion.copy(car.quat)
      v.setState({ inVehicle: this.seat === 0 ? 'driver' : 'passenger', steer: this.seat === 0 ? -car.steer : 0, speed: 0, strafe: 0, grounded: true, aiming: false, weapon: null, dead: !this.alive })
    } else {
      v.root.position.copy(this.pos)
      v.root.rotation.set(0, this.yaw, 0)
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
      const fwd = this.vel.x * s + this.vel.z * c
      const side = this.vel.x * c - this.vel.z * s
      v.setState({
        inVehicle: null, speed: fwd, strafe: side, grounded: this.grounded, vy: this.vel.y, crouch: this.crouch,
        aiming: this.aiming, aimPitch: this.aimPitch, weapon: this.weapon, dead: !this.alive, emote: this.emote,
      })
    }
    if (cam) {
      // a zoomed view counts as standing closer; a little slack keeps people from switching back and forth
      const d = _v.copy(v.root.position).sub(cam.position).lengthSq() * this.game.zoom, [a, b] = this.game.quality.body, up = v.lod
      // people: whoever just walks or stands joins the crowd early (src/chars/people/Crowd.js)
      const c = this.game.crowdFrom && !this.weapon && this.alive && !this.vehicle && !this.isPlayer && !this.sit && !this.downT && !v.ragdollActive ? Math.min(b, this.game.crowdFrom) : b
      const n = Math.min(a, c) * (up > 0 ? 0.94 : 1), f = c * (up > 1 ? 0.95 : 1)
      v.setLOD(d < n * n ? 0 : d < f * f ? 1 : 2)
      v.root.visible = d < 260 * 260
    }
    if (v.root.visible) v.update(dt)
    if (!this.alive) this.deadT += dt
  }

  // remote entities chase the last network state
  applyNet(s) { this.net = s }
  interpolate(dt) {
    const n = this.net
    if (!n) return
    const k = Math.min(1, dt * 12)
    const px = this.pos.x, pz = this.pos.z, py = this.pos.y
    if (this.pos.distanceToSquared(n.p) > 64) this.pos.copy(n.p)
    else this.pos.lerp(n.p, k)
    this.vel.set((this.pos.x - px) / dt, (this.pos.y - py) / dt, (this.pos.z - pz) / dt)
    if (n.v) this.vel.lerp(n.v, 0.7)
    let d = n.yaw - this.yaw
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.yaw += d * k
  }

  headPos(out) { return this.vis.boneWorld('head', out) }
  chestPos(out) { return out.set(this.pos.x, this.pos.y + 1.2 * CHAR_SCALE, this.pos.z) }

  dispose() { this.vis.dispose() }
}
