import * as THREE from 'three'
import { Body } from './Body.js'
import { Inventory, WEAPONS, rayCapsule, rayBox, spreadDir } from './Weapons.js'
import { SURF } from '../world/World.js'
import { CHAR_SCALE } from './Scale.js'

const _dir = new THREE.Vector3(), _start = new THREE.Vector3(), _end = new THREE.Vector3(), _muz = new THREE.Vector3()
const _c = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3()
const _hit = {}
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

// The locally controlled avatar: movement, weapons, vehicles, pickups.
export class LocalPlayer {
  constructor(game, actor) {
    this.game = game
    this.actor = actor
    actor.isLocal = true
    this.body = new Body(0.34 * CHAR_SCALE, 1.78 * CHAR_SCALE)
    this.inv = new Inventory()
    this.cash = 0
    this.kills = 0
    this.deaths = 0
    this.aimHold = 0
    this.spread = 0
    this.stepT = 0
    this.respawnT = -1
    this.spectate = null
    this.eliminated = false
    this.carrying = null
    this.exitLock = 0
  }

  teleport(x, y, z, yaw = 0) {
    const a = this.actor
    if (a.vehicle) a.vehicle.removeOccupant(a)
    this.body.pos.set(x, y, z)
    this.body.vel.set(0, 0, 0)
    this.body.grounded = false
    a.pos.copy(this.body.pos)
    a.yaw = yaw
    this.game.cam.yaw = yaw - Math.PI
    this.game.cam.pitch = 0.16
    a.vis.snap()
  }

  giveLoadout(list) {
    this.inv = new Inventory()
    for (const id of list) this.inv.give(id)
    this.actor.weapon = WEAPONS[this.inv.current].model
  }

  update(dt, input) {
    const g = this.game, a = this.actor
    this.exitLock = Math.max(0, this.exitLock - dt)
    if (!a.alive) { this._dead(dt, input); return }
    if (input.pressed.has('enterExit')) this._enterExit()
    if (a.vehicle) this._drive(dt, input)
    else this._foot(dt, input)
    this._pickups()
  }

  _dead(dt, input) {
    const g = this.game
    g.carControl.throttle = 0; g.carControl.steer = 0
    let target = this.actor.pos
    if (this.eliminated) {
      const mates = g.playerList().filter(p => p.alive && p !== this.actor && (!this.actor.team || p.team === this.actor.team))
      const any = mates.length ? mates : g.playerList().filter(p => p.alive && p !== this.actor)
      if (any.length) { if (!this.spectate || !this.spectate.alive) this.spectate = any[0]; target = this.spectate.pos }
    }
    g.cam.update(dt, g.world, input, target, 'foot')
  }

  _foot(dt, input) {
    const g = this.game, a = this.actor, b = this.body, cam = g.cam, inv = this.inv
    const w = inv.def
    // weapon selection
    if (input.pressed.has('nextWeapon')) inv.cycle(1)
    if (input.pressed.has('prevWeapon')) inv.cycle(-1)
    for (let s = 1; s <= 5; s++) if (input.pressed.has('slot' + s)) inv.selectSlot(s - 1)
    a.weapon = w.model

    const firing = input.fire && inv.reloading <= 0
    if (firing || input.aim) this.aimHold = w.melee ? 0.25 : 0.7
    else this.aimHold = Math.max(0, this.aimHold - dt)
    const aiming = (input.aim || this.aimHold > 0) && !w.melee
    const mode = input.aim && !w.melee ? 'aim' : 'foot'
    cam.update(dt, g.world, input, b.pos, mode)

    const h = cam.viewYaw
    const fx = Math.sin(h), fz = Math.cos(h)
    const rx = -fz, rz = fx
    let wx = fx * input.moveY + rx * input.moveX, wz = fz * input.moveY + rz * input.moveX
    const mag = Math.min(1, Math.hypot(wx, wz))
    a.crouch = input.crouch && b.grounded
    const sprint = input.sprint && !aiming && input.moveY > 0.3 && !a.crouch
    const speed = a.crouch ? 1.9 : aiming ? 2.7 : sprint ? 7.3 : 4.5
    if (mag > 0.01) { wx *= speed; wz *= speed }
    const ready = g.world.ready(b.pos.x, b.pos.z, 28)
    if (ready) {
      const landed = b.step(g.world, dt, wx, wz, input.pressed.has('jump') || (input.jump && g.input.touch?.active && b.grounded))
      if (landed > 13) { g.hurtLocal((landed - 13) * 7.5, null, null, 'legs', 'fall'); g.audio?.play('land', { volume: 1 }) } else if (landed > 3) g.audio?.play('land', { volume: 0.5 })
    }
    a.pos.copy(b.pos)
    a.vel.copy(b.vel)
    a.grounded = b.grounded || b.swimming

    if (aiming || firing) a.yaw += angDiff(h, a.yaw) * Math.min(1, dt * 18)
    else if (mag > 0.05) a.yaw += angDiff(Math.atan2(wx, wz), a.yaw) * Math.min(1, dt * 11)
    a.aiming = aiming
    a.aimPitch = -cam.pitch + 0.1

    // footsteps
    const hs = Math.hypot(b.vel.x, b.vel.z)
    if (b.grounded && hs > 1) {
      this.stepT -= dt * (hs / 4.5)
      if (this.stepT <= 0) {
        this.stepT = 0.36
        const gr = g.world.ground(b.pos.x, b.pos.z, b.pos.y + 0.5, 1.5, _hit)
        g.audio?.play('step', { surf: gr ? gr.surf : 0, volume: 0.35 + Math.min(0.4, hs * 0.05) })
      }
    }
    if (b.swimming && Math.random() < dt * 3) g.fx.splash(_v.set(b.pos.x, 0, b.pos.z))

    // weapons
    inv.cooldown = Math.max(0, inv.cooldown - dt)
    this.spread = Math.max(0, this.spread - dt * 1.8)
    if (inv.reloading > 0) {
      inv.reloading -= dt
      if (inv.reloading <= 0) inv.finishReload()
    } else {
      if (input.pressed.has('reload') && inv.canReload()) this._reload()
      if (input.fire && inv.cooldown <= 0 && (w.auto || input.pressed.has('fireEdge') || !this._wasFire)) {
        if (w.melee) this._melee(w)
        else if (inv.ammo.clip > 0) this._shoot(w)
        else if (inv.canReload()) this._reload()
        else if (!this._wasFire) { g.audio?.play('empty'); inv.cooldown = 0.3 }
      }
    }
    this._wasFire = input.fire
  }

  _reload() {
    const dur = this.actor.playReload() || 1.4
    this.inv.reloading = dur
    this.game.audio?.play('reload')
  }

  _melee(w) {
    const g = this.game, a = this.actor
    this.inv.cooldown = w.rate
    a.vis.punch()
    g.audio?.play('punch')
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw)
    let best = null, bd = w.range
    for (const t of g.targets()) {
      if (t === a || !t.alive || t.vehicle) continue
      const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, d = Math.hypot(dx, dz)
      if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.45 && Math.abs(t.pos.y - a.pos.y) < 1.5) { bd = d; best = t }
    }
    if (best && g.canHurt(a, best)) {
      _dir.set(fx, 0, fz)
      g.hurt(best, w.dmg, { by: a, dir: _dir, zone: 'torso', weapon: 'fist' })
      g.fx.blood(best.chestPos(_c), _dir)
      g.ui.hud.hitmarker(!best.alive)
    }
  }

  _shoot(w) {
    const g = this.game, a = this.actor, cam = g.cam, inv = this.inv
    inv.cooldown = w.rate
    inv.ammo.clip--
    a.playFire()
    const moving = Math.hypot(a.vel.x, a.vel.z)
    const base = w.spread * (a.aiming && g.input.aim ? 0.55 : 1) * (a.crouch ? 0.7 : 1) + this.spread + moving * 0.0035
    this.spread = Math.min(0.06, this.spread + w.kick * 1.6)
    cam.pitch -= w.kick * (0.6 + Math.random() * 0.6)
    cam.yaw += (Math.random() - 0.5) * w.kick
    cam.shake = Math.max(cam.shake, w.kick * 1.4)
    a.vis.muzzleWorld(_muz)
    g.fx.muzzle(_muz)
    g.audio?.play(w.sound, { pos: _muz })
    // start the ray level with the player so nothing between camera and avatar is hit
    a.chestPos(_c)
    const t0 = Math.max(0, _c.sub(cam.aimOrigin).dot(cam.aimDir) - 0.1)
    let anyHit = false, kill = false
    const pellets = w.pellets || 1
    for (let i = 0; i < pellets; i++) {
      spreadDir(cam.aimDir, base, _dir)
      this._assist(_dir, t0, w.range)
      _start.copy(cam.aimOrigin).addScaledVector(_dir, t0)
      const res = g.traceShot(_start, _dir, w.range, a)
      _end.copy(_start).addScaledVector(_dir, res.dist)
      if (i < 3) g.fx.tracer(_muz, _end)
      if (res.actor) {
        g.fx.blood(_end, _dir)
        if (g.canHurt(a, res.actor)) {
          const falloff = THREE.MathUtils.clamp(1.15 - res.dist / w.range, 0.35, 1)
          g.hurt(res.actor, w.dmg * falloff, { by: a, dir: _dir, zone: res.zone, weapon: w.id })
          anyHit = true
          if (!res.actor.alive) kill = true
        }
      } else if (res.vehicle) {
        g.fx.spark(_end, _n.copy(_dir).negate())
        g.hurtVehicle(res.vehicle, w.dmg * 1.4, a)
        anyHit = true
      } else if (res.world) g.fx.impact(_end, res.normal, res.surf)
      else if (_end.y < 0.2 && _dir.y < 0) g.fx.splash(_end.set(_end.x, 0, _end.z))
    }
    if (anyHit) g.ui.hud.hitmarker(kill)
    g.onLocalShot(_muz, _end, w)
  }

  // gentle aim assist on touch screens: bend the shot towards a hostile close to the crosshair
  _assist(dir, t0, range) {
    const g = this.game
    if (!g.input.touch?.active) return
    let best = null, bc = 0.985
    for (const t of g.targets()) {
      if (t === this.actor || !t.alive || !g.canHurt(this.actor, t)) continue
      t.chestPos(_c)
      _v.subVectors(_c, g.cam.aimOrigin)
      const d = _v.length()
      if (d > range || d < t0) continue
      const c = _v.dot(dir) / d
      if (c > bc) { bc = c; best = _v.clone().multiplyScalar(1 / d) }
    }
    if (best) dir.lerp(best, 0.75).normalize()
  }

  _enterExit() {
    const g = this.game, a = this.actor
    if (this.exitLock > 0) return
    if (a.vehicle) {
      const car = a.vehicle
      car.exitPoint(a.seat, _v)
      // other side if the door is blocked
      _c.set(car.pos.x, car.pos.y + 1, car.pos.z)
      _dir.subVectors(_v, _c); const len = _dir.length(); _dir.multiplyScalar(1 / len)
      if (g.world.raycast(_c, _dir, len + 0.3, _hit)) car.exitPoint(a.seat + 1, _v)
      const sp = Math.abs(car.speed)
      car.removeOccupant(a)
      this.teleportKeepCam(_v.x, _v.y + 0.2, _v.z, car.yaw)
      this.body.vel.copy(car.vel).multiplyScalar(0.6)
      if (sp > 9) g.hurtLocal((sp - 9) * 3, null, null, 'legs', 'fall')
      g.audio?.play('door', { pos: car.pos })
      g.net?.sendExit(car)
      g.onExitVehicle?.(car)
      this.exitLock = 0.4
      return
    }
    const car = g.vehicles.nearest(a.pos, 3)
    if (!car) return
    let seat = 0
    if (car.driver) {
      if (car.driver.isPlayer && car.driver.team === a.team && a.team) seat = car.freeSeat()
      else return
      if (seat < 0) return
    }
    car.enter(a, seat)
    if (seat === 0) car.owner = g.net?.id ?? null
    g.audio?.play('door', { pos: car.pos })
    g.net?.sendEnter(car, seat)
    g.onEnterVehicle?.(car)
    this.exitLock = 0.4
    this.inv.reloading = 0
  }

  teleportKeepCam(x, y, z, yaw) {
    this.body.pos.set(x, y, z)
    this.body.vel.set(0, 0, 0)
    this.body.grounded = false
    this.actor.pos.copy(this.body.pos)
    this.actor.yaw = yaw
    this.actor.vis.snap()
  }

  _drive(dt, input) {
    const g = this.game, a = this.actor, car = a.vehicle
    const ctl = g.carControl
    if (a.seat === 0) {
      ctl.throttle = input.moveY
      ctl.steer = -input.moveX
      ctl.handbrake = input.jump
      if (input.pressed.has('horn')) g.audio?.play('horn', { pos: car.pos })
      if (car.beacon && input.pressed.has('lights')) car.sirenOn = !car.sirenOn
      if (input.pressed.has('radio')) g.audio?.radio?.next()
    }
    a.pos.copy(car.pos)
    a.vel.copy(car.vel)
    this.body.pos.copy(car.pos)
    a.yaw = car.yaw
    g.cam.update(dt, g.world, input, car.pos, 'car', { speed: Math.abs(car.speed), yaw: car.yaw, reverse: car.speed < -1, length: car.def.length, height: car.def.height, lookBack: input.lookBack })
    if (car.wrecked || car.sunk) { this.exitLock = 0; this._enterExit() }
  }

  _pickups() {
    const g = this.game, a = this.actor
    if (a.vehicle) return
    for (const p of g.pickups.list) {
      if (!p.active) continue
      const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z
      if (dx * dx + dz * dz < 1.7 && Math.abs(p.pos.y - a.pos.y) < 2) g.pickups.tryCollect(p, a)
    }
  }
}

// which surface is the player on, for audio
export function surfName(s) { return s === SURF.grass ? 'grass' : s === SURF.sand ? 'sand' : s === SURF.dirt ? 'dirt' : 'hard' }
